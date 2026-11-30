import { ROLES } from 'chessops/types';
import type { Role } from 'chessops/types';
import type { WebSocket } from 'ws';
import { ABILITIES } from '../shared/abilities/index.ts';
import type { AbilityId, AbilityPayload } from '../shared/discepoli-types.ts';
import { EMOTE_COOLDOWN_MS, isEmoteId, type EmoteId } from '../shared/emotes.ts';
import { MAX_WS_PAYLOAD } from '../shared/protocol.ts';
import type { ClientMessage, GameView, ServerMessage } from '../shared/protocol.ts';
import type { Color } from '../shared/variant.ts';
import { opposite } from '../shared/variant.ts';
import { pickChaosModifier } from '../shared/caos.ts';
import { applyResultToSeries, type Game } from './game.ts';
import { newToken } from './ids.ts';
import { RateLimiter } from './limits.ts';
import type { Store } from './store.ts';

interface Client {
  ws: WebSocket;
  game: Game;
  color: Color | null;
  hello: boolean;
  alive: boolean;
  hits: RateLimiter;
  emoteHits: RateLimiter;
}

const send = (ws: WebSocket, message: ServerMessage) => {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(message));
};

const parseAbilityPayload = (value: unknown): AbilityPayload | null => {
  if (typeof value !== 'object' || value === null) return null;
  const p = value as Record<string, unknown>;
  switch (p.type) {
    case 'none':
      return { type: 'none' };
    case 'square':
      return typeof p.square === 'string' && p.square.length <= 2 ? { type: 'square', square: p.square } : null;
    case 'squarePair':
      return typeof p.a === 'string' && typeof p.b === 'string' && p.a.length <= 2 && p.b.length <= 2
        ? { type: 'squarePair', a: p.a, b: p.b }
        : null;
    case 'squares':
      return Array.isArray(p.squares) &&
        p.squares.length <= 3 &&
        p.squares.every((square) => typeof square === 'string' && square.length <= 2)
        ? { type: 'squares', squares: p.squares as string[] }
        : null;
    case 'file':
      return typeof p.file === 'string' && p.file.length === 1 ? { type: 'file', file: p.file } : null;
    case 'roleAndSquare':
      return typeof p.role === 'string' &&
        (ROLES as readonly string[]).includes(p.role) &&
        typeof p.square === 'string' &&
        p.square.length <= 2
        ? { type: 'roleAndSquare', role: p.role as Role, square: p.square }
        : null;
    default:
      return null;
  }
};

const parse = (raw: string): ClientMessage | null => {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const message = value as Record<string, unknown>;
  if (typeof message.t !== 'string') return null;
  switch (message.t) {
    case 'hello':
      return { t: 'hello', token: typeof message.token === 'string' ? message.token : undefined };
    case 'join':
      return typeof message.name === 'string' ? { t: 'join', name: message.name.slice(0, 64) } : null;
    case 'move':
      return typeof message.uci === 'string' && message.uci.length <= 5 ? { t: 'move', uci: message.uci } : null;
    case 'ability': {
      if (typeof message.id !== 'string' || !Object.hasOwn(ABILITIES, message.id)) return null;
      const payload = parseAbilityPayload(message.payload);
      return payload ? { t: 'ability', id: message.id as AbilityId, payload } : null;
    }
    case 'draftPick':
      return typeof message.id === 'string' && Object.hasOwn(ABILITIES, message.id)
        ? { t: 'draftPick', id: message.id as AbilityId }
        : null;
    case 'draw':
    case 'takeback':
    case 'rematch': {
      const a = message.a;
      if (a === 'offer' || a === 'accept' || a === 'decline') return { t: message.t, a };
      return null;
    }
    case 'resign':
      return { t: 'resign' };
    case 'claim':
      return { t: 'claim' };
    case 'emote':
      return isEmoteId(message.id) ? { t: 'emote', id: message.id } : null;
    case 'spectator_vote':
      return message.pick === 'white' || message.pick === 'black' ? { t: 'spectator_vote', pick: message.pick } : null;
    case 'ping':
      return { t: 'ping' };
    default:
      return null;
  }
};

export class Hub {
  private readonly rooms = new Map<string, Set<Client>>();
  private readonly spectatorVotes = new Map<string, Map<WebSocket, Color>>();

  private readonly store: Store;
  private readonly now: () => number;

  constructor(store: Store, now: () => number) {
    this.store = store;
    this.now = now;
  }

  handleConnection(ws: WebSocket, gameId: string): void {
    const game = this.store.get(gameId);
    if (!game) {
      ws.close(4004, 'partita_inesistente');
      return;
    }
    const client: Client = {
      ws,
      game,
      color: null,
      hello: false,
      alive: true,
      hits: new RateLimiter(10_000, 60),
      emoteHits: new RateLimiter(EMOTE_COOLDOWN_MS, 1),
    };
    let room = this.rooms.get(gameId);
    if (!room) {
      room = new Set();
      this.rooms.set(gameId, room);
    }
    room.add(client);
    const helloTimeout = setTimeout(() => {
      if (!client.hello) ws.close(4008, 'nessun_saluto');
    }, 10_000);
    helloTimeout.unref?.();

    ws.on('message', (data, isBinary) => {
      const text = isBinary ? '' : data.toString();
      if (!text) {
        ws.close(4009, 'messaggio_troppo_grande');
        return;
      }
      if (text.length > MAX_WS_PAYLOAD) {
        ws.close(4009, 'messaggio_troppo_grande');
        return;
      }
      if (!client.hits.allow('msg', this.now())) {
        ws.close(1008, 'troppi_messaggi');
        return;
      }
      const message = parse(text);
      if (!message) {
        send(ws, { t: 'error', code: 'messaggio_non_valido' });
        return;
      }
      try {
        this.dispatch(client, message);
      } catch (error) {
        console.error('Errore nel gestire un messaggio:', error);
        send(ws, { t: 'error', code: 'errore_interno' });
      }
    });

    ws.on('pong', () => {
      client.alive = true;
    });

    // un messaggio oltre il limite fa chiudere la connessione da ws: niente eccezioni non gestite
    ws.on('error', () => ws.terminate());

    ws.on('close', () => {
      clearTimeout(helloTimeout);
      room.delete(client);
      if (room.size === 0) {
        this.rooms.delete(gameId);
        this.spectatorVotes.delete(gameId);
      }
      if (client.color) {
        client.game.detach(client.color, this.now());
        this.broadcast(client.game);
      } else if (client.game.status() !== 'ended') {
        const votes = this.spectatorVotes.get(gameId);
        if (votes?.delete(ws)) this.broadcast(client.game);
      }
    });
  }

  private dispatch(client: Client, message: ClientMessage): void {
    const game = client.game;
    const now = this.now();
    switch (message.t) {
      case 'hello': {
        const color = game.seatOf(message.token);
        if (color) {
          if (client.color !== color) {
            if (client.color) game.detach(client.color, now);
            client.color = color;
            game.attach(color);
          }
        }
        client.hello = true;
        this.sendState(client);
        if (color) this.broadcast(game);
        return;
      }
      case 'ping':
        send(client.ws, { t: 'pong' });
        return;
      case 'join': {
        if (client.color) {
          send(client.ws, { t: 'error', code: 'gia_in_partita' });
          return;
        }
        const token = newToken();
        const color = game.join(message.name, token, now);
        if (!color) {
          send(client.ws, { t: 'error', code: game.openSeat() ? 'nome_non_valido' : 'posti_pieni' });
          return;
        }
        client.hello = true;
        client.color = color;
        game.attach(color);
        this.store.markDirty();
        send(client.ws, { t: 'joined', token, color });
        this.broadcast(game);
        return;
      }
      case 'spectator_vote': {
        if (client.color) {
          send(client.ws, { t: 'error', code: 'gia_in_partita' });
          return;
        }
        if (game.status() === 'ended') {
          send(client.ws, { t: 'error', code: 'partita_finita' });
          return;
        }
        let votes = this.spectatorVotes.get(game.id);
        if (!votes) {
          votes = new Map();
          this.spectatorVotes.set(game.id, votes);
        }
        votes.set(client.ws, message.pick);
        this.broadcast(game);
        return;
      }
      case 'emote': {
        this.handleEmote(client, message.id);
        return;
      }
      default:
        break;
    }

    const color = client.color;
    if (!color) {
      send(client.ws, { t: 'error', code: 'non_in_partita' });
      return;
    }

    let error: string | null = null;
    switch (message.t) {
      case 'move':
        error = game.move(color, message.uci, now);
        break;
      case 'ability':
        error = game.act(color, message.id, message.payload, now);
        break;
      case 'draftPick':
        error = game.draftPick(color, message.id, now);
        break;
      case 'resign':
        error = game.resign(color, now);
        break;
      case 'draw':
        error =
          message.a === 'offer'
            ? game.offerDraw(color, now)
            : game.answerDraw(color, message.a === 'accept', now);
        break;
      case 'takeback':
        error =
          message.a === 'offer'
            ? game.offerTakeback(color, now)
            : game.answerTakeback(color, message.a === 'accept', now);
        break;
      case 'rematch':
        this.handleRematch(client, message.a);
        return;
      case 'claim':
        error = game.claim(color, now);
        break;
      default:
        error = 'messaggio_non_valido';
    }
    if (error) send(client.ws, { t: 'error', code: error });
    else this.store.markDirty();
    this.broadcast(game);
  }

  private handleRematch(client: Client, answer: 'offer' | 'accept' | 'decline'): void {
    const game = client.game;
    const color = client.color;
    const now = this.now();
    if (!color) {
      send(client.ws, { t: 'error', code: 'non_in_partita' });
      return;
    }
    if (game.status() !== 'ended') {
      send(client.ws, { t: 'error', code: 'partita_non_attiva' });
      return;
    }
    if (answer === 'offer') {
      if (game.rematchOfferedBy && game.rematchOfferedBy !== color) {
        this.acceptRematch(game, color);
        return;
      }
      if (game.rematchId && game.rematchOfferedBy === color) {
        this.broadcast(game);
        return;
      }
      const next = this.store.create({
        createdAt: now,
        variant: game.variantId,
        theme: game.theme,
        tcId: game.tcId,
        visibility: game.visibility,
        // Rivincita Caos: modificatore sempre nuovo, così ogni partita della serie è fresca.
        chaos: game.chaos ? pickChaosModifier() : null,
        draftMode: game.draftMode,
      });
      const series = applyResultToSeries(
        {
          seriesOrder: game.seriesOrder,
          seriesWins: game.seriesWins,
          seriesDraws: game.seriesDraws,
          ...(game.seriesFirstColor ? { seriesFirstColor: game.seriesFirstColor } : {}),
        },
        game.seats,
        game.result!,
      );
      next.seriesOrder = series.seriesOrder;
      next.seriesWins = series.seriesWins;
      next.seriesDraws = series.seriesDraws;
      next.seriesFirstColor = series.seriesFirstColor ?? null;
      const token = newToken();
      next.seat(opposite(color), game.seats[color]!.name, token, now);
      game.rematchId = next.id;
      game.rematchOfferedBy = color;
      game.rematchToken = token;
      game.updatedAt = now;
      this.store.markDirty();
      this.broadcast(game);
      return;
    }
    if (answer === 'decline') {
      game.rematchOfferedBy = null;
      game.rematchId = null;
      game.rematchToken = null;
      game.updatedAt = now;
      this.store.markDirty();
      this.broadcast(game);
      return;
    }
    this.acceptRematch(game, color);
  }

  private acceptRematch(game: Game, color: Color): void {
    const now = this.now();
    const next = game.rematchId ? this.store.get(game.rematchId) : undefined;
    const offerer = game.rematchOfferedBy;
    const reply = this.socketOf(game, color);
    if (!next || !offerer || offerer === color) {
      game.rematchOfferedBy = null;
      game.rematchId = null;
      game.rematchToken = null;
      game.updatedAt = now;
      this.store.markDirty();
      if (reply) send(reply, { t: 'error', code: 'rivincita_non_disponibile' });
      this.broadcast(game);
      return;
    }
    const token = newToken();
    const seated = next.join(game.seats[color]!.name, token, now);
    if (!seated) {
      if (reply) send(reply, { t: 'error', code: 'rivincita_non_disponibile' });
      return;
    }
    this.store.markDirty();
    const offererColor = opposite(color);
    for (const client of this.rooms.get(game.id) ?? []) {
      const target = client.color === color ? token : client.color === offerer ? game.rematchToken : null;
      if (target) send(client.ws, { t: 'moveTo', id: next.id, token: target });
    }
  }

  /** Trasmette una reazione rapida agli altri in stanza, con un raffreddamento per connessione. */
  private handleEmote(client: Client, id: EmoteId): void {
    const from: Color | 'spectator' = client.color ?? 'spectator';
    if (!client.emoteHits.allow('emote', this.now())) {
      send(client.ws, { t: 'error', code: 'emote_troppo_presto' });
      return;
    }
    for (const other of this.rooms.get(client.game.id) ?? []) {
      if (other !== client) send(other.ws, { t: 'emote', from, id });
    }
  }

  private predictionsFor(game: Game, ws: WebSocket): { white: number; black: number; mine?: Color } | undefined {
    const votes = this.spectatorVotes.get(game.id);
    if (!votes || votes.size === 0) return undefined;
    let white = 0;
    let black = 0;
    for (const pick of votes.values()) {
      if (pick === 'white') white += 1;
      else black += 1;
    }
    const mine = votes.get(ws);
    return mine ? { white, black, mine } : { white, black };
  }

  private socketOf(game: Game, color: Color): WebSocket | null {
    for (const client of this.rooms.get(game.id) ?? []) if (client.color === color) return client.ws;
    return null;
  }

  private sendState(client: Client): void {
    const view = client.game.viewFor(client.color, this.now());
    const predictions = this.predictionsFor(client.game, client.ws);
    send(client.ws, { t: 'state', game: predictions ? { ...view, predictions } : view });
  }

  broadcast(game: Game): void {
    const room = this.rooms.get(game.id);
    if (!room || room.size === 0) return;
    const now = this.now();
    let spectatorView: GameView | null = null;
    for (const client of room) {
      const view = client.color ? game.viewFor(client.color, now) : (spectatorView ??= game.viewFor(null, now));
      const predictions = this.predictionsFor(game, client.ws);
      send(client.ws, { t: 'state', game: predictions ? { ...view, predictions } : view });
    }
  }

  /** Controlla gli orologi e manda lo stato aggiornato quando una partita cambia da sola. */
  tick(): void {
    const now = this.now();
    for (const game of this.store.all()) {
      if (game.status() === 'ended') continue;
      const changed = game.settle(now) || game.settleDraft(now) || game.settleAbandoned(now);
      if (changed) {
        this.store.markDirty();
        this.broadcast(game);
      }
    }
  }

  /** Verifica le connessioni vive e termina i socket zombie che non hanno risposto all'ultimo ping. */
  pingAll(): void {
    for (const room of this.rooms.values()) {
      for (const client of room) {
        if (!client.alive) {
          client.ws.terminate();
          continue;
        }
        client.alive = false;
        client.ws.ping();
      }
    }
  }

  /** Rimuove i dati in memoria (voti spettatori) delle partite scadute ed eliminate dallo store. */
  prune(removedGameIds: readonly string[]): void {
    for (const id of removedGameIds) this.spectatorVotes.delete(id);
  }

  closeAll(code = 1001, reason = 'server_chiuso'): void {
    for (const room of this.rooms.values()) for (const client of room) client.ws.close(code, reason);
  }
}
