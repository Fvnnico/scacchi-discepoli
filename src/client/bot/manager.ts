import type { GameView } from '../../shared/protocol.ts';
import type { Color } from '../../shared/variant.ts';
import { getBotLevel, type BotLevel } from './levels.ts';
import { GameSocket } from '../net.ts';
import { getBotConfig, saveBotConfig } from '../storage.ts';
import { botNeedsThinking, planBotTurn } from './turn.ts';
import { createWorkerTransport, UciEngine, type SearchEngine, type SearchOptions, type SearchResult } from './uci.ts';

const ENGINE_URL = '/stockfish/stockfish-19-lite-single.js';
const HANDOFF_TIMEOUT_MS = 4_000;

/** Motore di riserva se il Web Worker non parte: nessuna valutazione, il bot gioca mosse legali a caso. */
const fallbackEngine: SearchEngine = {
  search: async (_options: SearchOptions): Promise<SearchResult> => ({ move: null, scoreCp: null }),
};

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

type Listener = (thinking: boolean) => void;

/**
 * Il bot è un secondo giocatore: apre una propria connessione alla stessa stanza (dal browser di chi gioca),
 * entra nel posto libero e gioca con Stockfish in un Web Worker. Il server resta l'unica autorità: valida
 * mosse, carte, bozza e orologi del bot come per qualunque giocatore, e non fa alcun calcolo per lui.
 * Il gestore vive fuori dai componenti, così sopravvive al passaggio alla rivincita.
 */
class BotRunner {
  private socket: GameSocket | null = null;
  private engine: UciEngine | null = null;
  private engineBroken = false;
  private gameId: string | null = null;
  private level: BotLevel = getBotLevel(undefined);
  private color: Color | null = null;
  private pendingNext: string | null = null;
  private handoffTimer: number | null = null;
  private joining = false;
  private busyKey: string | null = null;
  private thinking = false;
  private generation = 0;
  private lastView: GameView | null = null;
  private retries = 0;
  private retryKey = '';
  private readonly listeners = new Set<Listener>();

  currentGame(): string | null {
    return this.gameId;
  }

  isThinking(): boolean {
    return this.thinking;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private setThinking(value: boolean): void {
    if (this.thinking === value) return;
    this.thinking = value;
    for (const listener of this.listeners) listener(value);
  }

  /** Avvia il bot per la partita (se non già attivo): richiede una configurazione salvata per quell'id. */
  ensure(gameId: string): boolean {
    const config = getBotConfig(gameId);
    if (!config) return false;
    if (this.gameId === gameId && this.socket) return true;
    this.attach(gameId, config.level, config.token ?? null);
    return true;
  }

  /** Chiamato dalla pagina quando il giocatore passa alla partita di rivincita: il bot la raggiunge da solo. */
  handoff(previousId: string, nextId: string): void {
    if (this.gameId !== previousId) return;
    this.pendingNext = nextId;
    if (this.handoffTimer !== null) window.clearTimeout(this.handoffTimer);
    this.handoffTimer = window.setTimeout(() => {
      this.handoffTimer = null;
      // il bot non ha ricevuto il proprio invito: raggiunge la nuova partita entrando da zero
      if (this.pendingNext === nextId && this.gameId === previousId) {
        saveBotConfig(nextId, { level: this.level.id });
        this.attach(nextId, this.level.id, null);
      }
    }, HANDOFF_TIMEOUT_MS);
  }

  /** Vero se il bot sta aspettando di passare a questa partita. */
  isHandingOffTo(gameId: string): boolean {
    return this.pendingNext === gameId;
  }

  private attach(gameId: string, levelId: number, token: string | null): void {
    this.detach();
    this.gameId = gameId;
    this.level = getBotLevel(levelId);
    this.color = null;
    this.pendingNext = null;
    this.joining = false;
    this.busyKey = null;
    const generation = ++this.generation;
    const socket = new GameSocket(gameId, token, {
      onState: (view) => void this.onState(view, generation),
      onJoined: (newToken, color) => {
        if (generation !== this.generation) return;
        this.color = color;
        saveBotConfig(gameId, { level: this.level.id, token: newToken });
      },
      onMoveTo: (nextId, nextToken) => {
        if (generation !== this.generation) return;
        saveBotConfig(nextId, { level: this.level.id, token: nextToken });
        this.attach(nextId, this.level.id, nextToken);
      },
      onError: () => {
        if (generation !== this.generation) return;
        this.joining = false;
        // il server ha rifiutato l'azione del bot: riprova (al massimo 3 volte) con una semplice mossa legale
        const view = this.lastView;
        if (view && view.status === 'playing' && this.retries < 3) {
          this.retries += 1;
          this.busyKey = null;
          window.setTimeout(() => void this.onState(view, generation), 400);
        }
      },
      onStatus: () => undefined,
      onGone: () => this.stop(),
      onEmote: () => undefined,
    });
    this.socket = socket;
    socket.connect();
  }

  private detach(): void {
    this.generation += 1;
    this.setThinking(false);
    this.engine?.stop();
    if (this.handoffTimer !== null) window.clearTimeout(this.handoffTimer);
    this.handoffTimer = null;
    this.socket?.close();
    this.socket = null;
  }

  stop(): void {
    this.detach();
    this.gameId = null;
    this.pendingNext = null;
    this.engine?.dispose();
    this.engine = null;
  }

  private getEngine(): SearchEngine {
    if (this.engineBroken) return fallbackEngine;
    if (!this.engine) {
      try {
        this.engine = new UciEngine(createWorkerTransport(ENGINE_URL));
      } catch {
        this.engineBroken = true;
        return fallbackEngine;
      }
    }
    return this.engine;
  }

  private async onState(view: GameView, generation: number): Promise<void> {
    if (generation !== this.generation || !this.socket) return;
    const socket = this.socket;

    if (this.color === null && view.you !== null) this.color = view.you;
    if (view.you === null) {
      // posto libero: il bot entra (una volta sola per partita)
      if (view.status === 'waiting' && view.openSeat !== null && !this.joining) {
        this.joining = true;
        socket.send({ t: 'join', name: `Bot ${this.level.nome}`.slice(0, 20) });
      }
      return;
    }
    const color = view.you;
    this.color = color;
    this.lastView = view;
    const retryKey = `${view.status}:${view.moves.length}`;
    if (retryKey !== this.retryKey) {
      this.retryKey = retryKey;
      this.retries = 0;
    }

    const key = `${view.status}:${view.moves.length}:${view.draft?.index ?? ''}:${view.drawOffer ?? ''}:${view.takeback ?? ''}:${view.rematch.offeredBy ?? ''}`;
    if (this.busyKey === key) return;
    this.busyKey = key;

    const thinks = botNeedsThinking(view, color);
    if (thinks) this.setThinking(true);
    try {
      const started = Date.now();
      let reply;
      try {
        reply = await planBotTurn(view, color, this.getEngine(), this.level, Math.random, this.retries > 0);
      } catch {
        // se il motore si blocca, passa al motore di riserva e riprova una volta con mosse casuali
        this.engineBroken = true;
        this.engine?.dispose();
        this.engine = null;
        reply = await planBotTurn(view, color, fallbackEngine, this.level, Math.random, true);
      }
      if (generation !== this.generation) return;
      // un piccolo ritardo rende il bot meno istantaneo (e lascia vedere l'ultima mossa dell'avversario)
      const minimo = view.status === 'playing' ? 450 : 900;
      const resto = minimo - (Date.now() - started);
      if (resto > 0) await pause(resto);
      if (generation !== this.generation) return;
      if (reply) socket.send(reply);
    } finally {
      if (generation === this.generation) this.setThinking(false);
    }
  }
}

export const bot = new BotRunner();
