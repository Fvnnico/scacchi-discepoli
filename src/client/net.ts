import type { ClientMessage, GameView } from '../shared/protocol.ts';
import type { EmoteId } from '../shared/emotes.ts';
import type { Color } from '../shared/variant.ts';

export type ConnectionStatus = 'connecting' | 'open' | 'closed';

export interface Handlers {
  onState(view: GameView): void;
  onJoined(token: string, color: Color): void;
  onMoveTo(id: string, token: string): void;
  onError(code: string): void;
  onStatus(status: ConnectionStatus): void;
  onGone(): void;
  onEmote(from: Color | 'spectator', id: EmoteId): void;
}

const MAX_BACKOFF = 4_000;
const PING_INTERVAL_MS = 20_000;
const PONG_TIMEOUT_MS = 10_000;

export class GameSocket {
  private ws: WebSocket | null = null;
  private token: string | null;
  private attempt = 0;
  private stopped = false;
  private retryTimer: number | null = null;
  private pingTimer: number | null = null;
  private pongTimer: number | null = null;
  private waitingForVisible = false;
  private readonly onVisibilityChange = () => {
    if (this.stopped || !this.waitingForVisible) return;
    if (typeof document !== 'undefined' && !document.hidden) {
      this.waitingForVisible = false;
      this.scheduleRetry();
    }
  };

  readonly gameId: string;
  private readonly handlers: Handlers;

  constructor(gameId: string, token: string | null, handlers: Handlers) {
    this.gameId = gameId;
    this.token = token;
    this.handlers = handlers;
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }
  }

  setToken(token: string): void {
    this.token = token;
  }

  connect(): void {
    if (this.stopped) return;
    this.handlers.onStatus('connecting');
    const secure = location.protocol === 'https:';
    const ws = new WebSocket(`${secure ? 'wss' : 'ws'}://${location.host}/ws?game=${this.gameId}`);
    this.ws = ws;
    ws.onopen = () => {
      this.attempt = 0;
      this.handlers.onStatus('open');
      this.send({ t: 'hello', token: this.token ?? undefined });
      this.pingTimer = window.setInterval(() => {
        if (this.ws !== ws || ws.readyState !== WebSocket.OPEN) return;
        this.send({ t: 'ping' });
        this.clearPongTimeout();
        this.pongTimer = window.setTimeout(() => {
          this.pongTimer = null;
          if (this.ws === ws) ws.close();
        }, PONG_TIMEOUT_MS);
      }, PING_INTERVAL_MS);
    };
    ws.onmessage = (event) => {
      let message: Record<string, unknown>;
      try {
        message = JSON.parse(String(event.data)) as Record<string, unknown>;
      } catch {
        return;
      }
      switch (message.t) {
        case 'pong':
          this.clearPongTimeout();
          return;
        case 'state':
          this.handlers.onState(message.game as GameView);
          return;
        case 'joined':
          this.token = String(message.token);
          this.handlers.onJoined(String(message.token), message.color as Color);
          return;
        case 'moveTo':
          this.handlers.onMoveTo(String(message.id), String(message.token));
          return;
        case 'error':
          this.handlers.onError(String(message.code));
          return;
        case 'emote':
          this.handlers.onEmote(message.from as Color | 'spectator', message.id as EmoteId);
          return;
        default:
          return;
      }
    };
    ws.onclose = (event) => {
      this.stopPing();
      if (this.stopped) return;
      this.handlers.onStatus('closed');
      if (event.code === 4004) {
        this.handlers.onGone();
        return;
      }
      this.scheduleRetry();
    };
    ws.onerror = () => ws.close();
  }

  private scheduleRetry(): void {
    if (this.retryTimer !== null || this.stopped) return;
    if (typeof document !== 'undefined' && document.hidden) {
      this.waitingForVisible = true;
      return;
    }
    const base = Math.min(MAX_BACKOFF, 400 * 2 ** this.attempt);
    const delay = Math.round(base * (0.75 + Math.random() * 0.5));
    this.attempt += 1;
    this.retryTimer = window.setTimeout(() => {
      this.retryTimer = null;
      this.connect();
    }, delay);
  }

  send(message: ClientMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(message));
  }

  private clearPongTimeout(): void {
    if (this.pongTimer !== null) {
      window.clearTimeout(this.pongTimer);
      this.pongTimer = null;
    }
  }

  private stopPing(): void {
    this.clearPongTimeout();
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  close(): void {
    this.stopped = true;
    this.waitingForVisible = false;
    this.stopPing();
    if (this.retryTimer !== null) window.clearTimeout(this.retryTimer);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }
    this.ws?.close();
  }
}
