import { describe, expect, it } from 'vitest';
import { applyResultToSeries, Game } from '../src/server/game.ts';
import { discepoliFromFen } from '../src/shared/discepoli.ts';
import type { AbilityId } from '../src/shared/discepoli-types.ts';
import type { Position } from '../src/shared/variant.ts';
import { fakeClock, newGame } from './helpers.ts';

const withHand = (fen: string, id: AbilityId): Position => discepoliFromFen(fen)!.withChosenAbilities!('white', [id]);

describe('QA round 1: promozione e capturedOwn', () => {
  it('un pedone che promuove non conta come pedone proprio catturato', () => {
    const position = discepoliFromFen('8/P6k/8/8/8/8/8/K7 w - - 0 1')!;
    const played = position.play('a7a8q')!;
    expect(played.position.extra!.capturedOwn.white).toEqual([]);
  });

  it('un pedone realmente catturato resta conteggiato', () => {
    const position = discepoliFromFen('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1')!;
    const afterCapture = position.play('e4d5')!;
    expect(afterCapture.position.extra!.capturedOwn.black).toEqual(['pawn']);
  });
});

describe('QA round 1: Comunicato in maiuscolo', () => {
  it('con due alfieri elimina un pedone per diagonale, ma non quelli coperti da un altro pezzo', () => {
    // b4 vede c5 (pedone) e a5; f4 vede e5 (pedone) e g5 (cavallo davanti al pedone h6)
    const position = withHand('4k3/8/7p/2p1p1n1/1B3B2/8/8/4K3 w - - 0 1', 'comunicato-in-maiuscolo');
    const played = position.playAction!({ kind: 'ability', id: 'comunicato-in-maiuscolo', payload: { type: 'none' } });
    expect(played!.label).toBe('Comunicato in maiuscolo — 2 pedoni eliminati');
    expect(played!.position.fen.split(' ')[0]).toBe('4k3/8/7p/6n1/1B3B2/8/8/4K3');
  });

  it('non si può giocare se gli alfieri non vedono pedoni avversari', () => {
    const position = discepoliFromFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR b KQkq - 0 1')!.withChosenAbilities!('black', [
      'comunicato-in-maiuscolo',
    ]);
    expect(position.playAction!({ kind: 'ability', id: 'comunicato-in-maiuscolo', payload: { type: 'none' } })).toBeNull();
  });
});

describe('QA round 1: bersagli legali', () => {
  it('Manda la mappa non propone il re avversario', () => {
    const position = withHand('k7/8/8/8/P7/8/8/R3K3 w - - 0 1', 'manda-la-mappa');
    expect(position.abilityTargets!('manda-la-mappa')).not.toContain('a8');
  });

  it('Manda la mappa non propone case che lasciano il proprio re sotto scacco (torre inchiodata)', () => {
    const pinned = withHand('4r1k1/8/8/8/8/8/4R3/4K3 w - - 0 1', 'manda-la-mappa');
    const targets = pinned.abilityTargets!('manda-la-mappa');
    expect(targets.length).toBeGreaterThan(0);
    expect(targets.every((square) => square.startsWith('e'))).toBe(true);
  });

  it('Ban evasion non propone case che lasciano il re sotto scacco (cavallo inchiodato)', () => {
    const pinned = withHand('4r1k1/8/8/8/8/8/4N3/4K3 w - - 0 1', 'ban-evasion');
    const targets = pinned.abilityTargets!('ban-evasion');
    expect(targets.every((square) => square.startsWith('e'))).toBe(true);
  });
});

describe('QA round 1: serie tra omonimi', () => {
  const seats = (a: string, b: string) => ({ white: { name: a, token: 't1' }, black: { name: b, token: 't2' } });

  it('Mario vs Mario tiene due contatori distinti seguendo lo scambio di colori', () => {
    const vuoto = { seriesOrder: null, seriesWins: {}, seriesDraws: 0 };
    // Partita 1: il primo giocatore (bianco) vince.
    const g1 = applyResultToSeries(vuoto, seats('Mario', 'Mario'), { winner: 'white', reason: 'checkmate' });
    // Partita 2: colori scambiati, il primo giocatore è nero e vince di nuovo.
    const g2 = applyResultToSeries(g1, seats('Mario', 'Mario'), { winner: 'black', reason: 'resign' });
    // Partita 3: il primo giocatore torna bianco, ma vince il secondo (nero).
    const g3 = applyResultToSeries(g2, seats('Mario', 'Mario'), { winner: 'black', reason: 'resign' });
    const [first, second] = g3.seriesOrder!;
    expect(first).not.toBe(second);
    expect(g3.seriesWins[first]).toBe(2);
    expect(g3.seriesWins[second]).toBe(1);
    expect(g3.seriesDraws).toBe(0);
  });

  it('la vista della serie mostra il nome senza suffissi interni e lo snapshot conserva il colore', () => {
    const clock = fakeClock();
    const game = newGame('10+0', clock);
    const next = applyResultToSeries(
      { seriesOrder: null, seriesWins: {}, seriesDraws: 0 },
      seats('Mario', 'Mario'),
      { winner: 'black', reason: 'resign' },
    );
    game.seriesOrder = next.seriesOrder;
    game.seriesWins = next.seriesWins;
    game.seriesDraws = next.seriesDraws;
    game.seriesFirstColor = next.seriesFirstColor ?? null;
    expect(game.seriesView()).toEqual({ names: ['Mario', 'Mario'], wins: [0, 1], draws: 0 });
    expect(Game.restore(game.snapshot()).seriesFirstColor).toBe('black');
  });
});

describe('QA round 1: annullamento mossa e orologi', () => {
  it("chi annulla la propria mossa perde l'incremento guadagnato e l'avversario non perde tempo", () => {
    const clock = fakeClock();
    const game = newGame('5+3', clock);
    game.attach('white');
    game.attach('black');
    clock.advance(1_000);
    expect(game.move('white', 'e2e4', clock.now())).toBeNull();
    expect(game.clockOf('white', clock.now())).toBe(5 * 60_000 - 1_000 + 3_000);
    clock.advance(10_000);
    expect(game.offerTakeback('white', clock.now())).toBeNull();
    expect(game.answerTakeback('black', true, clock.now())).toBeNull();
    expect(game.clockOf('white', clock.now())).toBe(5 * 60_000 - 1_000);
    expect(game.clockOf('black', clock.now())).toBe(5 * 60_000);
    clock.advance(2_000);
    expect(game.clockOf('white', clock.now())).toBe(5 * 60_000 - 3_000);
  });
});
