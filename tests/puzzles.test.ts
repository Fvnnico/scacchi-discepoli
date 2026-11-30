import { describe, expect, it } from 'vitest';
import {
  PUZZLES,
  buildPuzzlePosition,
  dailyPuzzle,
  matchesPuzzleSolution,
  stormDeck,
} from '../src/shared/puzzles.ts';

describe('Enigmi dei Discepoli e Tempesta di Abilità', () => {
  it('ogni enigma nel dataset ha una soluzione 100% legale verificata sul motore Discepoli', () => {
    expect(PUZZLES.length).toBeGreaterThanOrEqual(25);
    const ids = new Set<string>();
    for (const puzzle of PUZZLES) {
      expect(ids.has(puzzle.id)).toBe(false);
      ids.add(puzzle.id);
      const pos = buildPuzzlePosition(puzzle);
      const played = pos.playAction!(puzzle.solution);
      expect(played, `Soluzione illegale per ${puzzle.id}`).not.toBeNull();
      expect(
        matchesPuzzleSolution(puzzle, puzzle.solution, played!.position),
        `La soluzione di ${puzzle.id} non soddisfa l'obiettivo (${puzzle.goal})`,
      ).toBe(true);
    }
  });

  it('dailyPuzzle è deterministico per data', () => {
    const a = dailyPuzzle('2026-11-30');
    const b = dailyPuzzle('2026-11-30');
    expect(a.id).toBe(b.id);
  });

  it('stormDeck contiene tutti gli enigmi in ordine mescolato deterministico per seed', () => {
    const d1 = stormDeck(42);
    const d2 = stormDeck(42);
    expect(d1.map((p) => p.id)).toEqual(d2.map((p) => p.id));
    expect(d1).toHaveLength(PUZZLES.length);
  });
});
