import { describe, expect, it } from 'vitest';
import { classicFromFen } from '../src/shared/classic.ts';
import { automaticOutcome, FIFTY_MOVE_PLIES, REPETITION_LIMIT } from '../src/shared/rules.ts';

describe('regole automatiche', () => {
  it('chiude la partita dopo 50 mosse senza prese né pedoni', () => {
    const fresh = classicFromFen(`4k3/8/8/8/8/8/8/4K3 w - - 0 1`)!;
    expect(fresh.halfmoves).toBe(0);
    expect(automaticOutcome(fresh, 1)).toEqual({ winner: null, reason: 'insufficient' });
    const long = classicFromFen('4k3/8/8/8/8/8/R7/4K3 w - - 100 1')!;
    expect(automaticOutcome(long, 1)).toEqual({ winner: null, reason: 'fifty' });
    const justUnder = classicFromFen('4k3/8/8/8/8/8/R7/4K3 w - - 99 1')!;
    expect(automaticOutcome(justUnder, 1)).toBeNull();
    expect(FIFTY_MOVE_PLIES).toBe(100);
  });

  it('chiude la partita alla terza ripetizione', () => {
    const position = classicFromFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1')!;
    expect(automaticOutcome(position, REPETITION_LIMIT - 1)).toBeNull();
    expect(automaticOutcome(position, REPETITION_LIMIT)).toEqual({ winner: null, reason: 'repetition' });
  });

  it('preferisce la fine della posizione alla ripetizione', () => {
    const mate = classicFromFen('4k3/8/4K3/8/8/8/8/7R w - - 0 1')!.play('h1h8')!.position;
    expect(automaticOutcome(mate, 5)).toEqual({ winner: 'white', reason: 'checkmate' });
  });
});
