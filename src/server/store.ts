import type { ChaosId } from '../shared/caos.ts';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { DraftMode, Visibility } from '../shared/protocol.ts';
import { Game, type GameSnapshot } from './game.ts';
import { newGameId } from './ids.ts';

export const GAME_TTL_MS = 3 * 24 * 60 * 60 * 1000;
const DEFAULT_SAVE_DEBOUNCE_MS = 2_000;

interface PersistedFile {
  version: 1;
  games: GameSnapshot[];
}

export interface StoreOptions {
  dataDir?: string;
  saveDebounceMs?: number;
}

export class Store {
  private readonly games = new Map<string, Game>();
  private saveTimer: NodeJS.Timeout | null = null;
  private writing = false;
  private writeQueued = false;

  private readonly options: StoreOptions;

  constructor(options: StoreOptions = {}) {
    this.options = options;
  }

  get size(): number {
    return this.games.size;
  }

  get(id: string): Game | undefined {
    return this.games.get(id);
  }

  all(): Game[] {
    return [...this.games.values()];
  }

  delete(id: string): boolean {
    const removed = this.games.delete(id);
    if (removed) this.save();
    return removed;
  }

  /** Segnala che almeno una partita è mutata e pianifica un salvataggio asincrono debounced. */
  markDirty(): void {
    this.save();
  }

  create(params: { createdAt: number; variant: string; theme: string; tcId: string; visibility: Visibility; chaos?: ChaosId | null; draftMode?: DraftMode }): Game {
    let id = newGameId();
    while (this.games.has(id)) id = newGameId();
    const game = new Game({
      id,
      variantId: params.variant,
      theme: params.theme,
      tcId: params.tcId,
      visibility: params.visibility,
      chaos: params.chaos ?? null,
      draftMode: params.draftMode,
      createdAt: params.createdAt,
    });
    this.games.set(id, game);
    this.save();
    return game;
  }

  /** Cancella le partite vecchie. Restituisce gli id tolti. */
  sweep(now: number): string[] {
    const removed: string[] = [];
    for (const [id, game] of this.games) {
      if (now - game.updatedAt > GAME_TTL_MS) {
        this.games.delete(id);
        removed.push(id);
      }
    }
    if (removed.length > 0) this.save();
    return removed;
  }

  load(): void {
    const dir = this.options.dataDir;
    if (!dir) return;
    let parsed: PersistedFile;
    try {
      parsed = JSON.parse(readFileSync(join(dir, 'games.json'), 'utf8')) as PersistedFile;
    } catch {
      return;
    }
    if (parsed?.version !== 1 || !Array.isArray(parsed.games)) return;
    for (const snapshot of parsed.games) {
      try {
        this.games.set(snapshot.id, Game.restore(snapshot));
      } catch {
        // una partita corrotta non deve impedire l'avvio
      }
    }
  }

  flush(): void {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this.writeQueued = false;
    this.writeSync();
  }

  private save(): void {
    if (!this.options.dataDir) return;
    if (this.saveTimer) return;
    const delay = this.options.saveDebounceMs ?? DEFAULT_SAVE_DEBOUNCE_MS;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      void this.writeAsync();
    }, delay);
    this.saveTimer.unref?.();
  }

  private serialize(): string {
    const data: PersistedFile = { version: 1, games: this.all().map((game) => game.snapshot()) };
    return JSON.stringify(data);
  }

  private writeSync(): void {
    const dir = this.options.dataDir;
    if (!dir) return;
    try {
      mkdirSync(dir, { recursive: true });
      const target = join(dir, 'games.json');
      const temp = `${target}.tmp`;
      writeFileSync(temp, this.serialize());
      renameSync(temp, target);
    } catch (error) {
      console.error('Impossibile salvare le partite:', error);
    }
  }

  private async writeAsync(): Promise<void> {
    const dir = this.options.dataDir;
    if (!dir) return;
    if (this.writing) {
      this.writeQueued = true;
      return;
    }
    this.writing = true;
    try {
      await mkdir(dir, { recursive: true });
      const target = join(dir, 'games.json');
      const temp = `${target}.tmp`;
      await writeFile(temp, this.serialize());
      await rename(temp, target);
    } catch (error) {
      console.error('Impossibile salvare le partite:', error);
    } finally {
      this.writing = false;
      if (this.writeQueued) {
        this.writeQueued = false;
        void this.writeAsync();
      }
    }
  }
}
