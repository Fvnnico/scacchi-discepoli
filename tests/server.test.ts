import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { createApp, type App } from '../src/server/http.ts';
import { Store } from '../src/server/store.ts';
import type { GameView, ServerMessage } from '../src/shared/protocol.ts';

const apps: App[] = [];

const startApp = async (): Promise<{ app: App; base: string; port: number }> => {
  const store = new Store();
  const app = createApp({ store });
  apps.push(app);
  const port = await app.listen(0, '127.0.0.1');
  return { app, base: `http://127.0.0.1:${port}`, port };
};

afterEach(async () => {
  for (const app of apps.splice(0)) await app.close();
});

interface Client {
  ws: WebSocket;
  send(message: unknown): void;
  states: GameView[];
  errors: string[];
  joined?: { token: string; color: string };
  moveTo?: { id: string; token: string };
  waitFor<T>(pick: (client: Client) => T | undefined, label: string): Promise<T>;
  close(): Promise<void>;
}

const openClient = (port: number, gameId: string): Promise<Client> =>
  new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?game=${gameId}`);
    const client: Client = {
      ws,
      send: (message) => ws.send(JSON.stringify(message)),
      states: [],
      errors: [],
      waitFor: async (pick, label) => {
        const deadline = Date.now() + 3_000;
        for (;;) {
          const value = pick(client);
          if (value !== undefined) return value;
          if (Date.now() > deadline) throw new Error(`In attesa di: ${label}`);
          await new Promise((done) => setTimeout(done, 20));
        }
      },
      close: () =>
        new Promise((done) => {
          if (ws.readyState === ws.CLOSED) return done();
          ws.once('close', () => done());
          ws.close();
        }),
    };
    ws.on('message', (raw) => {
      const message = JSON.parse(raw.toString()) as ServerMessage;
      if (message.t === 'state') client.states.push(message.game);
      if (message.t === 'joined') client.joined = { token: message.token, color: message.color };
      if (message.t === 'moveTo') client.moveTo = { id: message.id, token: message.token };
      if (message.t === 'error') client.errors.push(message.code);
    });
    ws.on('open', () => resolve(client));
    ws.on('error', reject);
  });

const latestState = (client: Client): GameView | undefined => client.states[client.states.length - 1];

const createGame = async (base: string, body: Record<string, unknown>) => {
  const response = await fetch(`${base}/api/partite`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: (await response.json()) as Record<string, string> };
};

describe('server HTTP e WebSocket', () => {
  it('risponde al controllo di salute', async () => {
    const { base } = await startApp();
    const response = await fetch(`${base}/health`);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: 'ok' });
  });

  it('rifiuta richieste di partita non valide', async () => {
    const { base } = await startApp();
    expect((await createGame(base, { name: 'Anna', color: 'white', tc: '99+99', variant: 'classic' })).status).toBe(400);
    expect((await createGame(base, { name: 'Anna', color: 'white', tc: '5+3', variant: 'boh' })).status).toBe(400);
    expect((await createGame(base, { name: '   ', color: 'white', tc: '5+3', variant: 'classic' })).status).toBe(400);
  });

  it('accetta la variante discepoli, ora disponibile', async () => {
    const { base } = await startApp();
    const created = await createGame(base, { name: 'Anna', color: 'white', tc: '5+3', variant: 'discepoli' });
    expect(created.status).toBe(200);
    expect(created.body).toMatchObject({ color: 'white' });
  });

  it('due giocatori giocano fino al matto e un terzo guarda', async () => {
    const { base, port } = await startApp();
    const created = await createGame(base, { name: '  Anna  ', color: 'white', tc: '5+3', variant: 'classic' });
    expect(created.status).toBe(200);
    const { id, token, color } = created.body as unknown as { id: string; token: string; color: string };
    expect(color).toBe('white');

    const white = await openClient(port, id);
    white.send({ t: 'hello', token });
    const start = await white.waitFor(latestState, 'stato iniziale');
    expect(start.you).toBe('white');
    expect(start.seats.white).toEqual({ name: 'Anna', connected: true });
    expect(start.openSeat).toBe('black');
    expect(JSON.stringify(start)).not.toContain(token);

    const black = await openClient(port, id);
    black.send({ t: 'hello' });
    const beforeJoin = await black.waitFor(latestState, 'stato da spettatore in attesa');
    expect(beforeJoin.you).toBeNull();
    expect(beforeJoin.openSeat).toBe('black');
    black.send({ t: 'join', name: 'Bruno' });
    const joined = await black.waitFor((client) => client.joined, 'iscrizione');
    expect(joined.color).toBe('black');

    await black.waitFor((client) => (latestState(client)?.status === 'playing' ? true : undefined), 'partita iniziata');
    const spectator = await openClient(port, id);
    spectator.send({ t: 'hello' });
    await spectator.waitFor((client) => (latestState(client)?.status === 'playing' ? true : undefined), 'spettatore');

    // il server non accetta mosse di chi non è in partita, né mosse illegali
    spectator.send({ t: 'move', uci: 'e2e4' });
    await spectator.waitFor((client) => (client.errors.length ? client.errors[0] : undefined), 'errore spettatore');
    expect(spectator.errors[0]).toBe('non_in_partita');

    black.send({ t: 'move', uci: 'e7e5' });
    await black.waitFor((client) => (client.errors.length ? client.errors[0] : undefined), 'errore turno');
    expect(black.errors[0]).toBe('non_e_il_tuo_turno');

    white.send({ t: 'move', uci: 'e2e5' });
    await white.waitFor((client) => (client.errors.length ? client.errors[0] : undefined), 'errore mossa illegale');
    expect(white.errors[0]).toBe('mossa_illegale');

    const moves: Array<[Client, string]> = [
      [white, 'f2f3'],
      [black, 'e7e5'],
      [white, 'g2g4'],
      [black, 'd8h4'],
    ];
    for (let index = 0; index < moves.length; index += 1) {
      const [actor, uci] = moves[index]!;
      actor.send({ t: 'move', uci });
      await white.waitFor((client) => (latestState(client)?.moves.length === index + 1 ? true : undefined), `mossa ${uci}`);
    }

    const ended = await white.waitFor(
      (client) => (latestState(client)?.status === 'ended' ? latestState(client) : undefined),
      'fine partita',
    );
    expect(ended.result).toEqual({ winner: 'black', reason: 'checkmate' });
    expect(ended.sans).toEqual(['f3', 'e5', 'g4', 'Qh4#']);
    const seen = await spectator.waitFor(
      (client) => (latestState(client)?.status === 'ended' ? latestState(client) : undefined),
      'spettatore vede il risultato',
    );
    expect(seen.result).toEqual({ winner: 'black', reason: 'checkmate' });
    expect(seen.you).toBeNull();

    await white.close();
    await black.close();
    await spectator.close();
  });

  it('riconosce il posto di chi torna con il suo token', async () => {
    const { base, port } = await startApp();
    const created = await createGame(base, { name: 'Anna', color: 'black', tc: '10+0', variant: 'classic' });
    const { id, token } = created.body as unknown as { id: string; token: string };

    const first = await openClient(port, id);
    first.send({ t: 'hello', token });
    const state = await first.waitFor(latestState, 'primo ingresso');
    expect(state.you).toBe('black');
    await first.close();

    const again = await openClient(port, id);
    again.send({ t: 'hello', token });
    const back = await again.waitFor(latestState, 'rientro');
    expect(back.you).toBe('black');
    expect(back.seats.black).toEqual({ name: 'Anna', connected: true });
    await again.close();

    const stranger = await openClient(port, id);
    stranger.send({ t: 'hello', token: 'token-inventato' });
    const asStranger = await stranger.waitFor(latestState, 'token sconosciuto');
    expect(asStranger.you).toBeNull();
    await stranger.close();
  });

  it('l avversario vede la disconnessione', async () => {
    const { base, port } = await startApp();
    const created = await createGame(base, { name: 'Anna', color: 'white', tc: '10+0', variant: 'classic' });
    const { id, token } = created.body as unknown as { id: string; token: string };
    const white = await openClient(port, id);
    white.send({ t: 'hello', token });
    await white.waitFor(latestState, 'bianco');
    const black = await openClient(port, id);
    black.send({ t: 'join', name: 'Bruno' });
    await black.waitFor((client) => client.joined, 'iscrizione');
    await white.waitFor((client) => (latestState(client)?.seats.black?.connected ? true : undefined), 'nero presente');
    await black.close();
    const alone = await white.waitFor(
      (client) => (latestState(client)?.seats.black?.connected === false ? true : undefined),
      'nero disconnesso',
    );
    expect(alone).toBe(true);
    const view = latestState(white)!;
    expect(view.claimInMs).not.toBeNull();
    await white.close();
  });

  it('organizza la rivincita con i colori invertiti', async () => {
    const { base, port } = await startApp();
    const created = await createGame(base, { name: 'Anna', color: 'white', tc: '5+3', variant: 'classic' });
    const { id, token } = created.body as unknown as { id: string; token: string };
    const white = await openClient(port, id);
    white.send({ t: 'hello', token });
    await white.waitFor(latestState, 'bianco');
    const black = await openClient(port, id);
    black.send({ t: 'join', name: 'Bruno' });
    const joined = await black.waitFor((client) => client.joined, 'iscrizione');

    white.send({ t: 'resign' });
    await white.waitFor((client) => (latestState(client)?.status === 'ended' ? true : undefined), 'fine partita');

    white.send({ t: 'rematch', a: 'offer' });
    const offered = await black.waitFor(
      (client) => (latestState(client)?.rematch.offeredBy === 'white' ? latestState(client) : undefined),
      'proposta di rivincita',
    );
    expect(offered.rematch.nextId).toBeTruthy();

    black.send({ t: 'rematch', a: 'accept' });
    const whiteMoved = await white.waitFor((client) => client.moveTo, 'passaggio del bianco');
    const blackMoved = await black.waitFor((client) => client.moveTo, 'passaggio del nero');
    expect(whiteMoved.id).toBe(blackMoved.id);

    const nextWhite = await openClient(port, whiteMoved.id);
    nextWhite.send({ t: 'hello', token: whiteMoved.token });
    const whiteSeat = await nextWhite.waitFor(latestState, 'nuova partita, bianco');
    expect(whiteSeat.you).toBe('black');
    expect(whiteSeat.seats.black?.name).toBe('Anna');
    expect(whiteSeat.seats.white?.name).toBe('Bruno');
    expect(joined.token).not.toBe(blackMoved.token);

    await white.close();
    await black.close();
    await nextWhite.close();
  });

  it('risponde 400 a un percorso con codifica malformata e 404 a un asset mancante', async () => {
    const { base } = await startApp();
    expect((await fetch(`${base}/%E0%A4%A`)).status).toBe(400);
    for (const path of ['/nope.svg', '/assets/nope.js', '/x.css', '/x.wasm', '/x.png', '/x.ico']) {
      expect((await fetch(`${base}${path}`)).status).toBe(404);
    }
  });

  it('la rivincita di una partita Caos resta in Modalità Caos', async () => {
    const { base, port } = await startApp();
    const created = await createGame(base, { name: 'Anna', color: 'white', tc: '10+0', variant: 'discepoli', chaos: true });
    const { id, token } = created.body as unknown as { id: string; token: string };
    const white = await openClient(port, id);
    white.send({ t: 'hello', token });
    await white.waitFor(latestState, 'bianco');
    const black = await openClient(port, id);
    black.send({ t: 'join', name: 'Bruno' });
    await black.waitFor((client) => client.joined, 'iscrizione');
    await white.waitFor((client) => (latestState(client)?.chaos ? true : undefined), 'partita Caos');

    for (let i = 0; i < 6; i += 1) {
      const draft = await white.waitFor(
        (client) => (latestState(client)?.draft?.index === i ? latestState(client)!.draft : undefined),
        `scelta ${i}`,
      );
      (draft.turn === 'white' ? white : black).send({ t: 'draftPick', id: draft.available[0] });
    }
    await white.waitFor((client) => (latestState(client)?.status === 'playing' ? true : undefined), 'partita avviata');
    white.send({ t: 'resign' });
    await white.waitFor((client) => (latestState(client)?.status === 'ended' ? true : undefined), 'fine partita');

    white.send({ t: 'rematch', a: 'offer' });
    await black.waitFor((client) => (latestState(client)?.rematch.offeredBy === 'white' ? true : undefined), 'proposta');
    black.send({ t: 'rematch', a: 'accept' });
    const moved = await white.waitFor((client) => client.moveTo, 'passaggio del bianco');
    const next = await openClient(port, moved.id);
    next.send({ t: 'hello', token: moved.token });
    const view = await next.waitFor(latestState, 'nuova partita');
    expect(view.chaos).toBeTruthy();

    await white.close();
    await black.close();
    await next.close();
  });

  it('chiude la connessione se il messaggio è troppo grande', async () => {
    const { base, port } = await startApp();
    const created = await createGame(base, { name: 'Anna', color: 'white', tc: '5+3', variant: 'classic' });
    const { id } = created.body as unknown as { id: string };
    const client = await openClient(port, id);
    const closed = new Promise<number>((done) => client.ws.once('close', (code) => done(code)));
    client.ws.send('x'.repeat(8_192));
    expect(await closed).toBeGreaterThan(0);
  });

  it('chiude la connessione a una partita inesistente', async () => {
    const { port } = await startApp();
    const client = await openClient(port, 'inesistente');
    const code = await new Promise<number>((done) => client.ws.once('close', (value) => done(value)));
    expect(code).toBe(4004);
  });

  it('mette in lobby solo le partite pubbliche, con la visibilita di default giusta per variante', async () => {
    const { base } = await startApp();
    const discepoli = await createGame(base, { name: 'Anna', color: 'white', tc: '5+3', variant: 'discepoli' });
    const classica = await createGame(base, { name: 'Bruno', color: 'white', tc: '5+3', variant: 'classic' });
    const classicaPubblica = await createGame(base, {
      name: 'Carla',
      color: 'white',
      tc: '5+3',
      variant: 'classic',
      visibility: 'public',
    });
    const discepoliPrivata = await createGame(base, {
      name: 'Dario',
      color: 'white',
      tc: '5+3',
      variant: 'discepoli',
      visibility: 'private',
    });

    const response = await fetch(`${base}/api/lobby`);
    expect(response.status).toBe(200);
    const lobby = (await response.json()) as { waiting: Array<{ id: string }>; playing: Array<{ id: string }> };
    const idsInLobby = lobby.waiting.map((room) => room.id);
    expect(idsInLobby).toContain((discepoli.body as unknown as { id: string }).id);
    expect(idsInLobby).toContain((classicaPubblica.body as unknown as { id: string }).id);
    expect(idsInLobby).not.toContain((classica.body as unknown as { id: string }).id);
    expect(idsInLobby).not.toContain((discepoliPrivata.body as unknown as { id: string }).id);
  });

  it('serve la pagina con le anteprime Open Graph e gli header di sicurezza', async () => {
    const { base } = await startApp();
    const created = await createGame(base, { name: 'Anna', color: 'white', tc: '5+3', variant: 'classic' });
    const { id } = created.body as unknown as { id: string };
    const response = await fetch(`${base}/partita/${id}`);
    expect(response.status).toBe(200);
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(response.headers.get('x-frame-options')).toBe('SAMEORIGIN');
    const html = await response.text();
    expect(html).toContain('Anna ti sfida a scacchi');
    expect(html).toContain(`/partita/${id}`);
  });

  it('non lascia partite fantasma in archivio o lobby se il nome del creatore non e valido (P0-2)', async () => {
    const store = new Store();
    const app = createApp({ store });
    apps.push(app);
    const port = await app.listen(0, '127.0.0.1');
    const base = `http://127.0.0.1:${port}`;

    const bad = await createGame(base, { name: '   ', color: 'white', tc: '5+3', variant: 'discepoli', visibility: 'public' });
    expect(bad.status).toBe(400);
    expect(bad.body.error).toBe('nome_non_valido');
    expect(store.size).toBe(0);

    const lobbyRes = await fetch(`${base}/api/lobby`);
    const lobby = (await lobbyRes.json()) as { waiting: unknown[]; playing: unknown[] };
    expect(lobby.waiting).toHaveLength(0);
    expect(lobby.playing).toHaveLength(0);
  });

  it('persiste su disco le mosse WebSocket senza attendere flush (P0-1)', async () => {
    const { mkdtempSync, rmSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const dir = mkdtempSync(join(tmpdir(), 'scacchi-srv-'));
    try {
      const store = new Store({ dataDir: dir, saveDebounceMs: 25 });
      const app = createApp({ store });
      apps.push(app);
      const port = await app.listen(0, '127.0.0.1');
      const base = `http://127.0.0.1:${port}`;

      const created = await createGame(base, { name: 'Anna', color: 'white', tc: '5+3', variant: 'classic' });
      const { id, token } = created.body as unknown as { id: string; token: string };
      const white = await openClient(port, id);
      white.send({ t: 'hello', token });
      await white.waitFor(latestState, 'bianco connesso');

      const black = await openClient(port, id);
      black.send({ t: 'hello' });
      black.send({ t: 'join', name: 'Bruno' });
      await black.waitFor((c) => (latestState(c)?.status === 'playing' ? true : undefined), 'partita attiva');

      white.send({ t: 'move', uci: 'e2e4' });
      await black.waitFor((c) => (latestState(c)?.sans.length === 1 ? true : undefined), 'e4 giocata');

      await new Promise((done) => setTimeout(done, 120));

      const reopened = new Store({ dataDir: dir });
      reopened.load();
      expect(reopened.get(id)?.sans).toEqual(['e4']);

      await white.close();
      await black.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('limita le connessioni WebSocket per IP e resiste a upgrade malformati (P0-4)', async () => {
    const store = new Store();
    const app = createApp({ store, maxWsPerIp: 2, trustProxy: false });
    apps.push(app);
    const port = await app.listen(0, '127.0.0.1');
    const base = `http://127.0.0.1:${port}`;
    const created = await createGame(base, { name: 'Anna', color: 'white', tc: '5+3', variant: 'classic' });
    const { id } = created.body as unknown as { id: string };

    const c1 = await openClient(port, id);
    const c2 = await openClient(port, id);

    // La terza connessione dallo stesso IP deve essere rifiutata con 429 (ignorando x-forwarded-for con trustProxy: false)
    const rejected = await new Promise<number>((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?game=${id}`, {
        headers: { 'x-forwarded-for': '203.0.113.99' },
      });
      ws.on('unexpected-response', (_req, res) => {
        ws.terminate();
        resolve(res.statusCode ?? 0);
      });
      ws.on('error', reject);
    });
    expect(rejected).toBe(429);

    await c1.close();
    await c2.close();

    // Richiesta upgrade con URL/Host malformati non deve far crashare il server
    const { createConnection } = await import('node:net');
    await new Promise<void>((resolve) => {
      const sock = createConnection(port, '127.0.0.1', () => {
        sock.write(
          'GET http://[invalid/ws HTTP/1.1\r\nHost: bad host:99999\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n',
        );
      });
      sock.on('close', () => resolve());
      sock.on('error', () => resolve());
    });

    // Il server è ancora vivo dopo l'upgrade malformato
    const health = await fetch(`${base}/health`);
    expect(health.status).toBe(200);
  });

  it('termina i socket zombie con pingAll e ripulisce i voti spettatori a stanza vuota (P1-1, P1-2)', async () => {
    const store = new Store();
    const app = createApp({ store });
    apps.push(app);
    const port = await app.listen(0, '127.0.0.1');
    const base = `http://127.0.0.1:${port}`;
    const created = await createGame(base, { name: 'Anna', color: 'white', tc: '5+3', variant: 'classic' });
    const { id } = created.body as unknown as { id: string };

    // Spettatore vota e poi chiude: un nuovo spettatore non deve vedere voti residui
    const spec1 = await openClient(port, id);
    spec1.send({ t: 'hello' });
    await spec1.waitFor(latestState, 'stato spettatore 1');
    spec1.send({ t: 'spectator_vote', pick: 'white' });
    await spec1.waitFor((c) => (latestState(c)?.predictions?.white === 1 ? true : undefined), 'voto registrato');
    await spec1.close();

    const spec2 = await openClient(port, id);
    spec2.send({ t: 'hello' });
    const s2 = await spec2.waitFor(latestState, 'stato spettatore 2');
    expect(s2.predictions).toBeUndefined();

    // Disabilita pong automatico sul client ws e chiama pingAll due volte: il socket zombie viene terminato
    const closed = new Promise<void>((resolve) => spec2.ws.once('close', () => resolve()));
    (spec2.ws as unknown as { pong: () => void }).pong = () => undefined;
    app.hub.pingAll();
    app.hub.pingAll();
    await closed;
  });

  it('serve gli asset statici con ETag, Cache-Control e risposta 304 Not Modified (P2-1)', async () => {
    const prevStatic = process.env.STATIC_DIR;
    process.env.STATIC_DIR = `${process.cwd()}/src/client/public`;
    try {
      const { base } = await startApp();
      const first = await fetch(`${base}/badges/prima-vittoria.svg`);
      expect(first.status).toBe(200);
      const etag = first.headers.get('etag');
      expect(etag).toBeTruthy();
      expect(first.headers.get('cache-control')).toContain('max-age=86400');

      const second = await fetch(`${base}/badges/prima-vittoria.svg`, {
        headers: { 'if-none-match': etag! },
      });
      expect(second.status).toBe(304);
    } finally {
      if (prevStatic === undefined) delete process.env.STATIC_DIR;
      else process.env.STATIC_DIR = prevStatic;
    }
  });
});
