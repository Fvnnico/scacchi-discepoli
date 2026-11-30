import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { GAME_TTL_MS, Store } from '../src/server/store.ts';
import { fakeClock } from './helpers.ts';

const dirs: string[] = [];

const tempDir = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'scacchi-'));
  dirs.push(dir);
  return dir;
};

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('archivio delle partite', () => {
  it('salva su disco e ricarica le partite all avvio', () => {
    const dir = tempDir();
    const clock = fakeClock();
    const store = new Store({ dataDir: dir });
    const game = store.create({ createdAt: clock.now(), variant: 'classic', theme: 'classico', tcId: '5+3', visibility: 'private' });
    game.join('Anna', 'token-white', clock.now());
    game.join('Bruno', 'token-black', clock.now());
    game.move('white', 'e2e4', clock.now());
    game.move('black', 'e7e5', clock.now());
    store.flush();

    const reopened = new Store({ dataDir: dir });
    reopened.load();
    const restored = reopened.get(game.id)!;
    expect(restored).toBeDefined();
    expect(restored.sans).toEqual(['e4', 'e5']);
    expect(restored.seats.white?.name).toBe('Anna');
    expect(restored.seatOf('token-black')).toBe('black');
    expect(restored.status()).toBe('playing');
    expect(restored.clocks.white).toBe(game.clocks.white);
  });

  it('non si rompe se il file manca', () => {
    const store = new Store({ dataDir: tempDir() });
    expect(() => store.load()).not.toThrow();
    expect(store.size).toBe(0);
  });

  it('ignora le partite corrotte', () => {
    const dir = tempDir();
    const clock = fakeClock();
    const store = new Store({ dataDir: dir });
    const game = store.create({ createdAt: clock.now(), variant: 'classic', theme: 'classico', tcId: '5+3', visibility: 'private' });
    store.flush();
    const snapshot = game.snapshot();
    snapshot.moves = ['z9z9'];
    const broken = { version: 1, games: [snapshot] };
    require('node:fs').writeFileSync(join(dir, 'games.json'), JSON.stringify(broken));
    const reopened = new Store({ dataDir: dir });
    expect(() => reopened.load()).not.toThrow();
    expect(reopened.size).toBe(0);
  });

  it('cancella le partite vecchie', () => {
    const clock = fakeClock();
    const store = new Store();
    const old = store.create({ createdAt: clock.now(), variant: 'classic', theme: 'classico', tcId: '5+3', visibility: 'private' });
    clock.advance(GAME_TTL_MS);
    const fresh = store.create({ createdAt: clock.now(), variant: 'classic', theme: 'classico', tcId: '5+3', visibility: 'private' });
    clock.advance(1);
    expect(store.sweep(clock.now())).toEqual([old.id]);
    expect(store.get(fresh.id)).toBeDefined();
  });

  it('persiste le mutazioni su disco in modo asincrono con markDirty senza chiamare flush', async () => {
    const dir = tempDir();
    const clock = fakeClock();
    const store = new Store({ dataDir: dir, saveDebounceMs: 25 });
    const game = store.create({ createdAt: clock.now(), variant: 'classic', theme: 'classico', tcId: '5+3', visibility: 'private' });
    game.join('Anna', 'token-white', clock.now());
    game.join('Bruno', 'token-black', clock.now());
    game.move('white', 'e2e4', clock.now());
    store.markDirty();

    await new Promise((done) => setTimeout(done, 120));

    const reopened = new Store({ dataDir: dir });
    reopened.load();
    const restored = reopened.get(game.id);
    expect(restored).toBeDefined();
    expect(restored!.sans).toEqual(['e4']);
  });
});
