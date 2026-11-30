import { pickChaosModifier } from '../shared/caos.ts';
import { createReadStream, existsSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGzip } from 'node:zlib';
import { WebSocketServer } from 'ws';
import type { CreateGameRequest, CreateGameResponse, LobbyResponse, LobbyRoom, Visibility } from '../shared/protocol.ts';
import { cleanName, escapeHtml } from '../shared/text.ts';
import { getTimeControl } from '../shared/timecontrols.ts';
import { getVariant } from '../shared/variants.ts';
import type { Color } from '../shared/variant.ts';
import type { Game } from './game.ts';
import { Hub } from './hub.ts';
import { newToken } from './ids.ts';
import { RateLimiter } from './limits.ts';
import type { Store } from './store.ts';

/** Estensioni testuali che vale la pena comprimere (i pezzi SVG HD pesano ~150 KB l'uno, ~50 KB compressi). */
const COMPRESSIBLE = new Set(['.svg', '.js', '.css', '.html', '.json', '.txt', '.wasm']);

export const MAX_GAMES = 5_000;
export const MAX_WS_PER_IP = 30;
const MAX_BODY = 4_096;
const MAX_LOBBY_ROOMS = 50;

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'SAMEORIGIN',
} as const;

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

export const clientDir = (): string =>
  process.env.STATIC_DIR ?? fileURLToPath(new URL('../client', import.meta.url));

const readBody = (req: IncomingMessage): Promise<string> =>
  new Promise((resolvePromise, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error('corpo_troppo_grande'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolvePromise(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });

const json = (res: ServerResponse, status: number, body: unknown): void => {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(text),
    'cache-control': 'no-store',
  });
  res.end(text);
};

const clientIp = (req: IncomingMessage, trustProxy: boolean): string => {
  if (trustProxy) {
    const forwarded = req.headers['x-forwarded-for'];
    const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
    if (raw) return raw.split(',')[0]!.trim();
  }
  return req.socket.remoteAddress ?? 'sconosciuto';
};

const pickColor = (choice: unknown): Color =>
  choice === 'white' ? 'white' : choice === 'black' ? 'black' : Math.random() < 0.5 ? 'white' : 'black';

const timeControlLabel = (game: Game): string => (game.tc.initialMs === null ? 'senza tempo' : game.tc.label);

export interface AppOptions {
  store: Store;
  now?: () => number;
  trustProxy?: boolean;
  maxWsPerIp?: number;
}

export interface App {
  server: Server;
  hub: Hub;
  listen(port: number, host?: string): Promise<number>;
  close(): Promise<void>;
}

const ASSET_EXTENSIONS = new Set(['.svg', '.png', '.js', '.css', '.wasm', '.ico', '.map', '.json', '.woff', '.woff2', '.jpg', '.jpeg', '.webp']);

export const createApp = ({ store, now = Date.now, trustProxy: trustProxyOpt, maxWsPerIp = MAX_WS_PER_IP }: AppOptions): App => {
  const hub = new Hub(store, now);
  const createLimiter = new RateLimiter(60 * 60 * 1000, 30);
  const staticDir = clientDir();
  const trustProxy =
    trustProxyOpt ??
    (process.env.TRUST_PROXY === '1' || process.env.TRUST_PROXY === 'true' || Boolean(process.env.RAILWAY_ENVIRONMENT));
  const wsByIp = new Map<string, number>();

  let indexHtml: string | null = null;
  const getIndex = async (): Promise<string> => {
    if (indexHtml === null) indexHtml = await readFile(resolve(staticDir, 'index.html'), 'utf8');
    return indexHtml;
  };

  const origin = (req: IncomingMessage): string => {
    const rawProto = trustProxy
      ? (req.headers['x-forwarded-proto'] as string | undefined)?.split(',')[0]?.trim().toLowerCase()
      : undefined;
    const proto = rawProto === 'https' ? 'https' : 'http';
    const rawHost =
      (trustProxy ? (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim() : undefined) ??
      req.headers.host ??
      'localhost';
    try {
      return new URL(`${proto}://${rawHost}`).origin;
    } catch {
      return 'http://localhost';
    }
  };

  const renderIndex = async (req: IncomingMessage, gameId: string | null): Promise<string> => {
    const base = await getIndex();
    const game = gameId ? store.get(gameId) : undefined;
    const title = game ? gameTitle(game) : 'Scacchi dei Discepoli';
    const description = game
      ? game.variantId === 'discepoli'
        ? `Partita ai Discepoli, ${timeControlLabel(game)}. Apri il link, scrivi il nome e si gioca.`
        : `Partita classica, ${timeControlLabel(game)}. Apri il link, scrivi il nome e si gioca.`
      : 'Crea una partita, manda il link a un amico e giocate a scacchi, anche nella variante dei Discepoli.';
    const url = `${origin(req)}/partita/${gameId ?? ''}`;
    return base
      .replaceAll('__OG_TITLE__', escapeHtml(title))
      .replaceAll('__OG_DESCRIPTION__', escapeHtml(description))
      .replaceAll('__OG_IMAGE__', escapeHtml(`${origin(req)}/og.png`))
      .replaceAll('__OG_URL__', escapeHtml(url));
  };

  const gameTitle = (game: Game): string => {
    const creator = game.seats.white ?? game.seats.black;
    if (game.status() === 'waiting' && creator) return `${creator.name} ti sfida a scacchi`;
    if (game.seats.white && game.seats.black && game.status() !== 'waiting') {
      return `${game.seats.white.name} contro ${game.seats.black.name}`;
    }
    return creator ? `${creator.name} ti sfida a scacchi` : 'Scacchi dei Discepoli';
  };

  const CACHEABLE_PREFIXES = ['/pieces/', '/cards/', '/badges/', '/cursors/', '/emotes/', '/icons/', '/stockfish/'];

  const serveFile = async (req: IncomingMessage, res: ServerResponse, pathname: string): Promise<boolean> => {
    const target = resolve(staticDir, `.${pathname}`);
    if (!target.startsWith(staticDir + sep)) return false;
    if (!existsSync(target)) return false;
    const info = await stat(target);
    if (!info.isFile()) return false;
    const ext = extname(target).toLowerCase();
    const type = MIME[ext] ?? 'application/octet-stream';
    const immutable = pathname.startsWith('/assets/');
    const cacheableAsset = !immutable && CACHEABLE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
    const etag = `W/"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}"`;
    const cacheControl = immutable
      ? 'public, max-age=31536000, immutable'
      : cacheableAsset
        ? 'public, max-age=86400, stale-while-revalidate=604800'
        : 'no-cache';

    const ifNoneMatch = req.headers['if-none-match'];
    if (typeof ifNoneMatch === 'string' && ifNoneMatch.split(',').some((tag) => tag.trim() === etag)) {
      res.writeHead(304, {
        ...SECURITY_HEADERS,
        etag,
        'cache-control': cacheControl,
      });
      res.end();
      return true;
    }

    const gzip =
      COMPRESSIBLE.has(ext) && info.size > 1_024 && /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''));
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'content-type': type,
      etag,
      ...(gzip ? { 'content-encoding': 'gzip', vary: 'accept-encoding' } : { 'content-length': info.size }),
      'cache-control': cacheControl,
    });
    if (req.method === 'HEAD') {
      res.end();
      return true;
    }
    const stream = createReadStream(target);
    if (gzip) stream.pipe(createGzip()).pipe(res);
    else stream.pipe(res);
    return true;
  };

  const handleApi = async (req: IncomingMessage, res: ServerResponse, pathname: string): Promise<void> => {
    if (pathname === '/api/partite' && req.method === 'POST') {
      if (!createLimiter.allow(clientIp(req, trustProxy), now())) {
        json(res, 429, { error: 'troppe_partite' });
        return;
      }
      if (store.size >= MAX_GAMES) {
        json(res, 503, { error: 'troppe_partite' });
        return;
      }
      let body: CreateGameRequest;
      try {
        body = JSON.parse(await readBody(req)) as CreateGameRequest;
      } catch {
        json(res, 400, { error: 'richiesta_non_valida' });
        return;
      }
      const variant = getVariant(typeof body?.variant === 'string' ? body.variant : 'classic');
      const tc = getTimeControl(body?.tc);
      if (!variant || !tc) {
        json(res, 400, { error: 'richiesta_non_valida' });
        return;
      }
      const creatorName = typeof body.name === 'string' ? cleanName(body.name) : '';
      if (!creatorName) {
        json(res, 400, { error: 'nome_non_valido' });
        return;
      }
      const theme = variant.id === 'discepoli' ? 'discepoli' : 'classico';
      const defaultVisibility: Visibility = variant.id === 'discepoli' ? 'public' : 'private';
      const visibility: Visibility = body.visibility === 'public' || body.visibility === 'private' ? body.visibility : defaultVisibility;
      const game = store.create({
        createdAt: now(),
        variant: variant.id,
        theme,
        tcId: tc.id,
        visibility,
        chaos: body.chaos === true && variant.id === 'discepoli' ? pickChaosModifier() : null,
        draftMode: body.draftMode === 'pozzo' && variant.id === 'discepoli' ? 'pozzo' : 'classica',
      });
      const token = newToken();
      const color = game.seat(pickColor(body.color), creatorName, token, now());
      if (!color) {
        store.delete(game.id);
        json(res, 400, { error: 'nome_non_valido' });
        return;
      }
      const response: CreateGameResponse = { id: game.id, token, color };
      json(res, 200, response);
      return;
    }
    if (pathname === '/api/lobby' && req.method === 'GET') {
      const current = now();
      const waiting: LobbyRoom[] = [];
      const playing: LobbyRoom[] = [];
      for (const game of store.all()) {
        game.settleAbandoned(current);
        if (game.visibility !== 'public') continue;
        const status = game.status();
        if (status === 'waiting') waiting.push(game.lobbyRoom());
        else if (status === 'playing' || status === 'draft') playing.push(game.lobbyRoom());
      }
      waiting.sort((a, b) => b.createdAt - a.createdAt);
      playing.sort((a, b) => b.updatedAt - a.updatedAt);
      const response: LobbyResponse = {
        waiting: waiting.slice(0, MAX_LOBBY_ROOMS),
        playing: playing.slice(0, MAX_LOBBY_ROOMS),
      };
      json(res, 200, response);
      return;
    }
    json(res, 404, { error: 'non_trovato' });
  };

  const server = createServer((req, res) => {
    void (async () => {
      try {
        let url: URL;
        try {
          url = new URL(req.url ?? '/', origin(req));
        } catch {
          json(res, 400, { error: 'richiesta_non_valida' });
          return;
        }
        let pathname: string;
        try {
          pathname = decodeURIComponent(url.pathname);
        } catch {
          json(res, 400, { error: 'richiesta_non_valida' });
          return;
        }
        if (pathname === '/health') {
          json(res, 200, { status: 'ok', games: store.size });
          return;
        }
        if (pathname.startsWith('/api/')) {
          if (req.method !== 'GET' && req.method !== 'POST' && req.method !== 'HEAD') {
            json(res, 405, { error: 'metodo_non_ammesso' });
            return;
          }
          await handleApi(req, res, pathname);
          return;
        }
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          json(res, 405, { error: 'metodo_non_ammesso' });
          return;
        }
        if (extname(pathname) && (await serveFile(req, res, pathname))) return;
        // Un asset con estensione che non esiste è un 404 vero, non la pagina HTML dell'app.
        if (ASSET_EXTENSIONS.has(extname(pathname).toLowerCase())) {
          json(res, 404, { error: 'non_trovato' });
          return;
        }
        const match = /^\/partita\/([23456789a-z]{9})$/.exec(pathname);
        const html = await renderIndex(req, match ? match[1]! : null);
        res.writeHead(200, {
          ...SECURITY_HEADERS,
          'content-type': 'text/html; charset=utf-8',
          'content-length': Buffer.byteLength(html),
          'cache-control': 'no-cache',
        });
        res.end(req.method === 'HEAD' ? undefined : html);
      } catch (error) {
        console.error('Errore nella richiesta:', error);
        if (!res.headersSent) json(res, 500, { error: 'errore_interno' });
        else res.end();
      }
    })();
  });

  const wss = new WebSocketServer({ noServer: true, maxPayload: 4_096 });

  server.on('upgrade', (req, socket, head) => {
    let url: URL;
    try {
      url = new URL(req.url ?? '/', origin(req));
    } catch {
      socket.destroy();
      return;
    }
    if (url.pathname !== '/ws') {
      socket.destroy();
      return;
    }
    const ip = clientIp(req, trustProxy);
    const active = wsByIp.get(ip) ?? 0;
    if (active >= maxWsPerIp) {
      socket.end('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n');
      return;
    }
    const gameId = url.searchParams.get('game') ?? '';
    wss.handleUpgrade(req, socket, head, (ws) => {
      wsByIp.set(ip, (wsByIp.get(ip) ?? 0) + 1);
      ws.once('close', () => {
        const left = (wsByIp.get(ip) ?? 1) - 1;
        if (left <= 0) wsByIp.delete(ip);
        else wsByIp.set(ip, left);
      });
      hub.handleConnection(ws, gameId);
    });
  });

  const pinger = setInterval(() => hub.pingAll(), 25_000);
  pinger.unref?.();

  const ticker = setInterval(() => hub.tick(), 500);
  ticker.unref?.();

  const sweeper = setInterval(() => {
    const removed = store.sweep(now());
    if (removed.length > 0) hub.prune(removed);
  }, 60 * 60 * 1000);
  sweeper.unref?.();

  return {
    server,
    hub,
    listen: (port: number, host = '0.0.0.0') =>
      new Promise<number>((done) => {
        server.listen(port, host, () => done((server.address() as AddressInfo).port));
      }),
    close: async () => {
      clearInterval(pinger);
      clearInterval(ticker);
      clearInterval(sweeper);
      hub.closeAll();
      await new Promise<void>((done) => server.close(() => done()));
    },
  };
};
