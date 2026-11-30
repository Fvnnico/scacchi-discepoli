/** Trasporto verso il motore: nel browser è un Web Worker, nei test un finto motore. */
export interface EngineTransport {
  postMessage(command: string): void;
  onmessage: ((line: string) => void) | null;
  onerror?: ((error: Error) => void) | null;
  terminate(): void;
}

export interface SearchOptions {
  fen: string;
  /** Limita la ricerca a queste mosse (UCI). */
  searchMoves?: readonly string[];
  depth?: number;
  movetimeMs?: number;
}

export interface SearchResult {
  /** Mossa migliore in UCI, null se il motore non ne ha trovate. */
  move: string | null;
  /** Valutazione in centesimi di pedone dal punto di vista di chi muove; i matti valgono ±30000. */
  scoreCp: number | null;
}

/** Interfaccia minima usata dall'euristica: così nei test si può sostituire il motore. */
export interface SearchEngine {
  search(options: SearchOptions): Promise<SearchResult>;
}

export interface UciTimeouts {
  readyMs?: number;
  searchMarginMs?: number;
}

export const MATE_SCORE = 30_000;
const DEFAULT_READY_TIMEOUT_MS = 10_000;
const DEFAULT_SEARCH_MARGIN_MS = 5_000;

/** Estrae la valutazione da una riga `info ... score cp|mate N ...`. */
export const parseScore = (line: string): number | null => {
  const match = /\bscore (cp|mate) (-?\d+)/.exec(line);
  if (!match) return null;
  const value = Number(match[2]);
  if (match[1] === 'cp') return value;
  return value > 0 ? MATE_SCORE - value : -MATE_SCORE - value;
};

export const parseBestMove = (line: string): string | null | undefined => {
  const match = /^bestmove\s+(\S+)/.exec(line);
  if (!match) return undefined;
  const move = match[1]!;
  return move === '(none)' || move === '0000' ? null : move;
};

interface Waiter {
  onLine(line: string): boolean;
  onError(error: Error): void;
}

/** Adattatore UCI: coda sequenziale di ricerche su un singolo motore. */
export class UciEngine implements SearchEngine {
  private readonly waiters = new Set<Waiter>();
  private queue: Promise<unknown> = Promise.resolve();
  private readyPromise: Promise<void> | null = null;
  private disposed = false;

  private readonly transport: EngineTransport;
  private readonly options: Record<string, string | number | boolean>;
  private readonly readyTimeoutMs: number;
  private readonly searchMarginMs: number;

  constructor(
    transport: EngineTransport,
    options: Record<string, string | number | boolean> = {},
    timeouts: UciTimeouts = {},
  ) {
    this.transport = transport;
    this.options = options;
    this.readyTimeoutMs = timeouts.readyMs ?? DEFAULT_READY_TIMEOUT_MS;
    this.searchMarginMs = timeouts.searchMarginMs ?? DEFAULT_SEARCH_MARGIN_MS;
    transport.onmessage = (line) => {
      for (const waiter of [...this.waiters]) if (waiter.onLine(line)) this.waiters.delete(waiter);
    };
    transport.onerror = (error) => {
      this.failAll(error);
    };
  }

  private failAll(error: Error): void {
    this.readyPromise = null;
    const pending = [...this.waiters];
    this.waiters.clear();
    for (const waiter of pending) waiter.onError(error);
  }

  private wait(predicate: (line: string) => boolean, timeoutMs: number, label: string): Promise<void> {
    return new Promise((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout> | null = null;
      const cleanup = () => {
        if (timer !== null) {
          clearTimeout(timer);
          timer = null;
        }
        this.waiters.delete(waiter);
      };
      const waiter: Waiter = {
        onLine: (line) => {
          if (!predicate(line)) return false;
          cleanup();
          resolve();
          return true;
        },
        onError: (error) => {
          cleanup();
          reject(error);
        },
      };
      this.waiters.add(waiter);
      timer = setTimeout(() => {
        cleanup();
        reject(new Error(`Timeout motore UCI (${label})`));
      }, timeoutMs);
    });
  }

  /** Esegue l'handshake `uci`/`isready` e applica le opzioni; idempotente. */
  ready(): Promise<void> {
    this.readyPromise ??= (async () => {
      const uciok = this.wait((line) => line.trim() === 'uciok', this.readyTimeoutMs, 'uciok');
      this.transport.postMessage('uci');
      await uciok;
      for (const [name, value] of Object.entries(this.options)) {
        this.transport.postMessage(`setoption name ${name} value ${String(value)}`);
      }
      const readyok = this.wait((line) => line.trim() === 'readyok', this.readyTimeoutMs, 'readyok');
      this.transport.postMessage('isready');
      await readyok;
    })().catch((error) => {
      this.readyPromise = null;
      throw error;
    });
    return this.readyPromise;
  }

  setOption(name: string, value: string | number | boolean): void {
    this.transport.postMessage(`setoption name ${name} value ${String(value)}`);
  }

  search(options: SearchOptions): Promise<SearchResult> {
    const run = async (): Promise<SearchResult> => {
      if (this.disposed) return { move: null, scoreCp: null };
      await this.ready();
      let score: number | null = null;
      const searchTimeoutMs = (options.movetimeMs ?? 2_000) + this.searchMarginMs;
      const done = new Promise<string | null>((resolve, reject) => {
        let timer: ReturnType<typeof setTimeout> | null = null;
        const cleanup = () => {
          if (timer !== null) {
            clearTimeout(timer);
            timer = null;
          }
          this.waiters.delete(waiter);
        };
        const waiter: Waiter = {
          onLine: (line) => {
            const parsed = parseScore(line);
            if (parsed !== null && !/\b(lowerbound|upperbound)\b/.test(line)) score = parsed;
            const move = parseBestMove(line);
            if (move === undefined) return false;
            cleanup();
            resolve(move);
            return true;
          },
          onError: (error) => {
            cleanup();
            reject(error);
          },
        };
        this.waiters.add(waiter);
        timer = setTimeout(() => {
          cleanup();
          try {
            this.stop();
          } catch {
            // ignora errori di postMessage su worker terminato
          }
          reject(new Error('Timeout motore UCI (bestmove)'));
        }, searchTimeoutMs);
      });
      this.transport.postMessage(`position fen ${options.fen}`);
      const limits: string[] = [];
      if (options.depth) limits.push(`depth ${options.depth}`);
      if (options.movetimeMs) limits.push(`movetime ${Math.max(10, Math.round(options.movetimeMs))}`);
      if (limits.length === 0) limits.push('depth 8');
      const moves = options.searchMoves?.length ? ` searchmoves ${options.searchMoves.join(' ')}` : '';
      this.transport.postMessage(`go ${limits.join(' ')}${moves}`);
      const move = await done;
      return { move, scoreCp: score };
    };
    const result = this.queue.then(run, run);
    this.queue = result.catch(() => undefined);
    return result;
  }

  /** Interrompe la ricerca in corso (il motore risponde comunque con una `bestmove`). */
  stop(): void {
    if (!this.disposed) this.transport.postMessage('stop');
  }

  dispose(): void {
    this.disposed = true;
    this.transport.onmessage = null;
    this.transport.onerror = null;
    this.failAll(new Error('Motore UCI chiuso'));
    this.transport.terminate();
  }
}

/** Trasporto reale: il motore WASM gira in un Web Worker, quindi nessun carico sul server. */
export const createWorkerTransport = (url: string): EngineTransport => {
  const worker = new Worker(url);
  const transport: EngineTransport = {
    onmessage: null,
    onerror: null,
    postMessage: (command) => worker.postMessage(command),
    terminate: () => worker.terminate(),
  };
  worker.onmessage = (event: MessageEvent) => {
    const data: unknown = event.data;
    if (typeof data === 'string') transport.onmessage?.(data);
  };
  worker.onerror = (event: ErrorEvent) => {
    transport.onerror?.(new Error(event.message || 'Errore nel Web Worker Stockfish'));
  };
  worker.onmessageerror = () => {
    transport.onerror?.(new Error('Errore di deserializzazione dal Web Worker Stockfish'));
  };
  return transport;
};
