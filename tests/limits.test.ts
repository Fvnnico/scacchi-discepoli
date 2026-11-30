import { describe, expect, it } from 'vitest';
import { RateLimiter } from '../src/server/limits.ts';
import { EMOTE_COOLDOWN_MS } from '../src/shared/emotes.ts';

describe('RateLimiter', () => {
  it('permette fino a max eventi nella finestra, poi blocca', () => {
    const limiter = new RateLimiter(1_000, 2);
    expect(limiter.allow('a', 0)).toBe(true);
    expect(limiter.allow('a', 10)).toBe(true);
    expect(limiter.allow('a', 20)).toBe(false);
  });

  it('libera gli eventi scaduti fuori dalla finestra', () => {
    const limiter = new RateLimiter(1_000, 1);
    expect(limiter.allow('a', 0)).toBe(true);
    expect(limiter.allow('a', 999)).toBe(false);
    expect(limiter.allow('a', 1_000)).toBe(true);
  });

  it('tiene conteggi separati per chiave', () => {
    const limiter = new RateLimiter(1_000, 1);
    expect(limiter.allow('a', 0)).toBe(true);
    expect(limiter.allow('b', 0)).toBe(true);
    expect(limiter.allow('a', 1)).toBe(false);
    expect(limiter.allow('b', 1)).toBe(false);
  });

  it('il raffreddamento delle reazioni rapide è una per connessione a finestra fissa', () => {
    const limiter = new RateLimiter(EMOTE_COOLDOWN_MS, 1);
    expect(limiter.allow('emote', 0)).toBe(true);
    expect(limiter.allow('emote', EMOTE_COOLDOWN_MS - 1)).toBe(false);
    expect(limiter.allow('emote', EMOTE_COOLDOWN_MS)).toBe(true);
  });
});
