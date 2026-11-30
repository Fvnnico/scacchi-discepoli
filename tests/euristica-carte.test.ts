import { describe, expect, it } from 'vitest';
import { bestCardOption, chooseDraftPick, listCardOptions } from '../src/shared/bot/euristica-carte.ts';
import { discepoli, discepoliFromFen } from '../src/shared/discepoli.ts';
import { initialExtraState } from '../src/shared/discepoli-types.ts';
import type { AbilityId } from '../src/shared/discepoli-types.ts';
import { ABILITIES } from '../src/shared/abilities/index.ts';
import { classic } from '../src/shared/classic.ts';

const ALL = Object.keys(ABILITIES) as AbilityId[];

const withHand = (fen: string, hand: AbilityId[]) => {
  const extra = initialExtraState();
  extra.abilities.white.hand = [...hand];
  const pos = discepoliFromFen(fen, extra);
  if (!pos) throw new Error('FEN non valido');
  return pos;
};

describe('euristica carte: azioni legali', () => {
  it('senza carte in mano non propone nulla', () => {
    const pos = withHand('4k3/8/8/3p4/3R4/8/8/4K3 w - - 0 1', []);
    expect(listCardOptions(pos)).toEqual([]);
    expect(bestCardOption(pos)).toBeNull();
  });

  it('non propone nulla in Classica o a partita finita', () => {
    expect(listCardOptions(classic.initial())).toEqual([]);
    expect(listCardOptions(withHand('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', ['rivolta']))).toEqual([]);
  });

  it('al-patibolo su un pedone adiacente alla torre ha priorità sopra la soglia', () => {
    const pos = withHand('4k3/8/8/3p4/3R4/8/8/4K3 w - - 0 1', ['al-patibolo']);
    const best = bestCardOption(pos);
    expect(best?.id).toBe('al-patibolo');
    expect(best?.payload).toEqual({ type: 'square', square: 'd5' });
    expect(best!.reason).toContain('al-patibolo');
  });

  it('ogni opzione è giocabile con playAction e l elenco è ordinato per priorità', () => {
    const pos = withHand('r1bqkb1r/pppp1ppp/2n2n2/4p3/4P3/2N2N2/PPPP1PPP/R1BQKB1R w KQkq - 0 1', ALL);
    const options = listCardOptions(pos);
    expect(options.length).toBeGreaterThan(0);
    for (let i = 0; i < options.length; i += 1) {
      const option = options[i]!;
      expect(pos.playAction!({ kind: 'ability', id: option.id, payload: option.payload })).not.toBeNull();
      expect(option.priority).toBeGreaterThanOrEqual(0);
      expect(option.priority).toBeLessThanOrEqual(100);
      if (i > 0) expect(option.priority).toBeLessThanOrEqual(options[i - 1]!.priority);
    }
    expect(new Set(options.map((o) => o.id)).size).toBe(options.length);
  });

  it('non cambia la posizione di partenza (immutabile)', () => {
    const pos = withHand('4k3/8/8/3p4/3R4/8/8/4K3 w - - 0 1', ['al-patibolo']);
    const fen = pos.fen;
    listCardOptions(pos);
    expect(pos.fen).toBe(fen);
    expect(pos.extra!.abilities.white.hand).toEqual(['al-patibolo']);
  });

  it('dalla posizione iniziale con mano scelta funziona senza errori', () => {
    const pos = discepoli.initial().withChosenAbilities!('white', ['rivolta', 'ban-evasion', 'ronin']);
    const options = listCardOptions(pos);
    expect(options.map((o) => o.id)).toContain('rivolta');
  });
});

describe('euristica carte: bozza', () => {
  it('con rng fisso è deterministico e sceglie la carta più forte', () => {
    expect(chooseDraftPick(ALL, [], [], () => 0.5)).toBe('ban-evasion');
    expect(chooseDraftPick(ALL, [], [], () => 0.5)).toBe(chooseDraftPick(ALL, [], [], () => 0.5));
  });

  it('sceglie sempre tra le disponibili', () => {
    for (let i = 0; i < 50; i += 1) {
      const pool: AbilityId[] = ['ronin', 'governo-fantoccio', 'rivolta'];
      expect(pool).toContain(chooseDraftPick(pool, [], []));
    }
  });

  it('lancia con elenco vuoto', () => {
    expect(() => chooseDraftPick([], [], [])).toThrow();
  });

  it('una bozza completa 1-2-2-1 produce 3 carte distinte a testa', () => {
    const order = ['white', 'black', 'black', 'white', 'white', 'black'] as const;
    const picks = { white: [] as AbilityId[], black: [] as AbilityId[] };
    for (const color of order) {
      const taken = [...picks.white, ...picks.black];
      const available = ALL.filter((id) => !taken.includes(id));
      const other = color === 'white' ? 'black' : 'white';
      picks[color].push(chooseDraftPick(available, picks[color], picks[other], () => 0.5));
    }
    expect(new Set([...picks.white, ...picks.black]).size).toBe(6);
  });
});
