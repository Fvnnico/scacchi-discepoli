import { describe, expect, it } from 'vitest';
import { computeIdentities } from '../src/client/pieceIdentity.ts';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const AFTER_NF3 = 'rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq - 1 1';
const AFTER_RG1 = 'rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKBR1 b KQkq - 1 1';

describe('identità pezzi a doppia variante', () => {
  it('il cavallo di g1 resta variante dopo g1-f3', () => {
    const id = computeIdentities([START, AFTER_NF3]);
    expect(id.get('f3')).toBe('variante');
    expect(id.get('b1')).toBe('standard');
    expect(id.has('g1')).toBe(false);
  });
  it('la torre di h1 resta variante dopo h1-g1', () => {
    const id = computeIdentities([START, AFTER_NF3, AFTER_RG1]);
    expect(id.get('g1')).toBe('variante');
  });
});
