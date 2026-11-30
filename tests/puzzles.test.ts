import { describe, expect, it } from 'vitest';
import {
  PUZZLES,
  STORM_EXTRAS,
  STORM_POOL,
  createPuzzlePosition,
  dailyPuzzleIndex,
  evaluatePuzzleAction,
  getDailyPuzzle,
  localDateKey,
  sameAction,
} from '../src/shared/puzzles.ts';

describe('Dataset enigmi e Tempesta di Abilità', () => {
  it('contiene almeno 20 enigmi curati e almeno 35 mini-sfide per Tempesta con id univoci', () => {
    expect(PUZZLES.length).toBeGreaterThanOrEqual(20);
    expect(STORM_EXTRAS.length).toBeGreaterThanOrEqual(15);
    expect(STORM_POOL.length).toBeGreaterThanOrEqual(35);

    const ids = new Set(STORM_POOL.map((p) => p.id));
    expect(ids.size).toBe(STORM_POOL.length);
  });

  it('ogni singolo enigma in PUZZLES e STORM_POOL ha soluzione 100% legale che raggiunge il matto sul motore discepoli.ts', () => {
    for (const puzzle of STORM_POOL) {
      const pos = createPuzzlePosition(puzzle);
      expect(pos.turn, `turno iniziale di ${puzzle.id}`).toBe(puzzle.color);

      const res = evaluatePuzzleAction(puzzle, puzzle.solution);
      expect(res.legal, `${puzzle.id}: soluzione deve essere legale`).toBe(true);
      expect(res.checkmate, `${puzzle.id}: soluzione deve dare scacco matto`).toBe(true);
      expect(res.ok, `${puzzle.id}: soluzione deve risultare corretta`).toBe(true);
      expect(res.nextFen, `${puzzle.id}: deve produrre un FEN successivo`).toBeTruthy();
    }
  });

  it('seleziona l’Enigma del Giorno in modo deterministico dalla data YYYY-MM-DD', () => {
    const a = getDailyPuzzle('2026-11-30');
    const b = getDailyPuzzle('2026-11-30');
    expect(a.id).toBe(b.id);
    expect(dailyPuzzleIndex('2026-11-30')).toBe(dailyPuzzleIndex('2026-11-30'));

    // Su un arco di 14 giorni consecutivi devono apparire più enigmi distinti
    const seen = new Set<string>();
    for (let day = 1; day <= 14; day += 1) {
      const key = `2026-11-${String(day).padStart(2, '0')}`;
      seen.add(getDailyPuzzle(key).id);
    }
    expect(seen.size).toBeGreaterThan(5);
    expect(localDateKey(new Date(2026, 10, 30))).toBe('2026-11-30');
  });

  it('sameAction riconosce coppie simmetriche in governo-fantoccio e insiemi non ordinati in rivolta', () => {
    expect(
      sameAction(
        { kind: 'ability', id: 'governo-fantoccio', payload: { type: 'squarePair', a: 'a2', b: 'd8' } },
        { kind: 'ability', id: 'governo-fantoccio', payload: { type: 'squarePair', a: 'd8', b: 'a2' } },
      ),
    ).toBe(true);
    expect(
      sameAction(
        { kind: 'ability', id: 'rivolta', payload: { type: 'squares', squares: ['d6', 'e5'] } },
        { kind: 'ability', id: 'rivolta', payload: { type: 'squares', squares: ['e5', 'd6'] } },
      ),
    ).toBe(true);
    expect(
      sameAction(
        { kind: 'ability', id: 'ban-evasion', payload: { type: 'squares', squares: ['d2', 'c4', 'a5'] } },
        { kind: 'ability', id: 'ban-evasion', payload: { type: 'squares', squares: ['a5', 'c4', 'd2'] } },
      ),
    ).toBe(false);
  });
});
