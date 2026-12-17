/** Trasporto verso il motore: nel browser è un Web Worker, nei test un finto motore. */
export interface EngineTransport {
  postMessage(command: string): void;
  onmessage: ((line: string) => void) | null;
  /** Il motore è andato in crash: le attese in corso vanno interrotte. */
  onerror?: (() => void) | null;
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

export const MATE_SCORE = 30_000;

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
  onLine: (line: string) => boolean;
  fail: (error: Error) => void;
}

/** Adattatore UCI: coda sequenziale di ricerche su un singolo motore. */
export class UciEngine implements SearchEngine {
  private readonly waiters = new Set<Waiter>();
  private queue: Promise<unknown> = Promise.resolve();
  private readyPromise: Promise<void> | null = null;
  private disposed = false;
  private crashed = false;

  private readonly transport: EngineTransport;
  private readonly options: Record<string, string | number | boolean>;

  constructor(transport: EngineTransport, options: Record<string, string | number | boolean> = {}) {
    this.transport = transport;
    this.options = options;
    transport.onmessage = (line) => {
      for (const waiter of [...this.waiters]) if (waiter.onLine(line)) this.waiters.delete(waiter);
    };
    transport.onerror = () => {
      this.crashed = true;
      for (const waiter of this.waiters) waiter.fail(new Error('motore in crash'));
      this.waiters.clear();
    };
  }

  private wait(predicate: (line: string) => boolean): Promise<void> {
    if (this.crashed) return Promise.reject(new Error('motore in crash'));
    return new Promise((resolve, reject) => {
      this.waiters.add({
        onLine: (line) => {
          if (!predicate(line)) return false;
          resolve();
          return true;
        },
        fail: reject,
      });
    });
  }

  /** Esegue l'handshake `uci`/`isready` e applica le opzioni; idempotente. */
  ready(): Promise<void> {
    this.readyPromise ??= (async () => {
      const uciok = this.wait((line) => line.trim() === 'uciok');
      this.transport.postMessage('uci');
      await uciok;
      for (const [name, value] of Object.entries(this.options)) {
        this.transport.postMessage(`setoption name ${name} value ${String(value)}`);
      }
      const readyok = this.wait((line) => line.trim() === 'readyok');
      this.transport.postMessage('isready');
      await readyok;
    })();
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
      let move: string | null | undefined;
      const done = this.wait((line) => {
        const parsed = parseScore(line);
        if (parsed !== null && !/\b(lowerbound|upperbound)\b/.test(line)) score = parsed;
        move = parseBestMove(line);
        return move !== undefined;
      });
      this.transport.postMessage(`position fen ${options.fen}`);
      const limits: string[] = [];
      if (options.depth) limits.push(`depth ${options.depth}`);
      if (options.movetimeMs) limits.push(`movetime ${Math.max(10, Math.round(options.movetimeMs))}`);
      if (limits.length === 0) limits.push('depth 8');
      const moves = options.searchMoves?.length ? ` searchmoves ${options.searchMoves.join(' ')}` : '';
      this.transport.postMessage(`go ${limits.join(' ')}${moves}`);
      await done;
      return { move: move ?? null, scoreCp: score };
    };
    const result = this.queue.then(run, run);
    this.queue = result.catch(() => undefined);
    return result;
  }

  /** Interrompe la ricerca in corso (il motore risponde comunque con una `bestmove`). */
  stop(): void {
    this.transport.postMessage('stop');
  }

  dispose(): void {
    this.disposed = true;
    this.transport.onmessage = null;
    this.waiters.clear();
    this.transport.terminate();
  }
}

/** Trasporto reale: il motore WASM gira in un Web Worker, quindi nessun carico sul server. */
export const createWorkerTransport = (url: string): EngineTransport => {
  const worker = new Worker(url);
  const transport: EngineTransport = {
    onmessage: null,
    postMessage: (command) => worker.postMessage(command),
    terminate: () => worker.terminate(),
  };
  worker.onmessage = (event: MessageEvent) => {
    const data: unknown = event.data;
    if (typeof data === 'string') transport.onmessage?.(data);
  };
  worker.onerror = () => transport.onerror?.();
  return transport;
};
