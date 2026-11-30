import { describe, expect, it } from 'vitest';
import { Game } from '../src/server/game.ts';
import { CHAOS_IDS, CHAOS_MODIFIERS, pickChaosModifier } from '../src/shared/caos.ts';
import type { ChaosId } from '../src/shared/caos.ts';
import { MAX_DRAWS_PER_PLAYER } from '../src/shared/discepoli-types.ts';
import type { AbilityId } from '../src/shared/discepoli-types.ts';
import { ABILITIES } from '../src/shared/abilities/index.ts';
import { fakeClock } from './helpers.ts';
import type { Clock } from './helpers.ts';

const ALL = Object.keys(ABILITIES) as AbilityId[];

const caosGame = (chaos: ChaosId | null, clock: Clock, opts: { avoid?: AbilityId[] } = {}): Game => {
  const game = new Game({ id: 'ccccccccc', variantId: 'discepoli', theme: 'discepoli', tcId: '10+0', createdAt: clock.now(), rng: () => 0, chaos });
  game.join('Anna', 'tw', clock.now());
  game.join('Bruno', 'tb', clock.now());
  const order = ['white', 'black', 'black', 'white', 'white', 'black'] as const;
  for (const color of order) {
    const pick = game.draftAvailable(color).find((id) => !opts.avoid?.includes(id))!;
    expect(game.draftPick(color, pick, clock.now())).toBeNull();
  }
  expect(game.status()).toBe('playing');
  return game;
};

const run = (game: Game, moves: string[], clock: Clock): void => {
  for (const uci of moves) {
    const error = game.move(game.turn, uci, clock.now());
    if (error) throw new Error(`Mossa ${uci} rifiutata: ${error}`);
  }
};

const used = (game: Game, color: 'white' | 'black'): number => game.position.extra!.abilities[color].drawsUsed;
const hand = (game: Game, color: 'white' | 'black'): AbilityId[] => game.position.extra!.abilities[color].hand;

describe('Caos: catalogo', () => {
  it('ha almeno 6 modificatori con nome e testo', () => {
    expect(CHAOS_MODIFIERS.length).toBeGreaterThanOrEqual(6);
    for (const m of CHAOS_MODIFIERS) {
      expect(m.name.length).toBeGreaterThan(0);
      expect(m.text.length).toBeGreaterThan(0);
    }
  });

  it('pickChaosModifier li raggiunge tutti ed è deterministico con rng iniettato', () => {
    const seen = new Set<ChaosId>();
    for (let i = 0; i < CHAOS_IDS.length; i += 1) seen.add(pickChaosModifier(() => (i + 0.5) / CHAOS_IDS.length));
    expect(seen.size).toBe(CHAOS_IDS.length);
    expect(pickChaosModifier(() => 0.9999999)).toBe(CHAOS_IDS[CHAOS_IDS.length - 1]);
    expect(pickChaosModifier(() => 0.3)).toBe(pickChaosModifier(() => 0.3));
  });

  it('la variante classica ignora il Caos', () => {
    const game = new Game({ id: 'aaaaaaaaa', variantId: 'classic', theme: 'classico', tcId: '10+0', createdAt: 0, chaos: 'doppioni' });
    expect(game.chaos).toBeNull();
  });
});

describe('Caos: scacco-doppio', () => {
  const check = ['e2e4', 'f7f6', 'd1h5']; // Dh5+

  it('uno scacco pesca 2 carte', () => {
    const clock = fakeClock();
    const game = caosGame('scacco-doppio', clock);
    run(game, check, clock);
    expect(used(game, 'white')).toBe(2);
    expect(hand(game, 'white')).toHaveLength(5);
    expect(game.draws[2]).toBe(ALL[0]);
    expect(game.drawsMore[2]).toHaveLength(1);
  });

  it('senza Caos lo stesso scacco pesca 1 carta', () => {
    const clock = fakeClock();
    const game = caosGame(null, clock);
    run(game, check, clock);
    expect(used(game, 'white')).toBe(1);
  });

  it('rispetta il massimo di pescate: a 4 usate ne pesca solo una', () => {
    const clock = fakeClock();
    const game = caosGame('scacco-doppio', clock);
    game.position.extra!.abilities.white.drawsUsed = MAX_DRAWS_PER_PLAYER - 1;
    run(game, check, clock);
    expect(used(game, 'white')).toBe(MAX_DRAWS_PER_PLAYER);
  });
});

describe('Caos: mano-piu-uno', () => {
  it('ognuno ha 4 carte e nessuna pescata usata', () => {
    const clock = fakeClock();
    const game = caosGame('mano-piu-uno', clock);
    for (const color of ['white', 'black'] as const) {
      expect(hand(game, color)).toHaveLength(4);
      expect(used(game, color)).toBe(0);
    }
    expect(game.bonusCards.white).toHaveLength(1);
  });
});

describe('Caos: doppioni', () => {
  it('permette di copiare la scelta avversaria ma non di ripetere la propria', () => {
    const clock = fakeClock();
    const game = new Game({ id: 'ccccccccc', variantId: 'discepoli', theme: 'discepoli', tcId: '10+0', createdAt: 0, chaos: 'doppioni' });
    game.join('A', 'tw', 0);
    game.join('B', 'tb', 0);
    expect(game.draftPick('white', 'rivolta', 0)).toBeNull();
    expect(game.draftAvailable('black')).toContain('rivolta');
    expect(game.draftPick('black', 'rivolta', 0)).toBeNull();
    expect(game.draftPick('black', 'ronin', 0)).toBeNull();
    expect(game.draftAvailable('white')).not.toContain('rivolta');
    expect(game.draftPick('white', 'rivolta', 0)).toBe('abilita_non_disponibile');
    expect(game.draftPick('white', 'ronin', 0)).toBeNull();
  });

  it('senza Caos i doppioni restano vietati', () => {
    const game = new Game({ id: 'ccccccccc', variantId: 'discepoli', theme: 'discepoli', tcId: '10+0', createdAt: 0 });
    game.join('A', 'tw', 0);
    game.join('B', 'tb', 0);
    game.draftPick('white', 'rivolta', 0);
    expect(game.draftPick('black', 'rivolta', 0)).toBe('abilita_non_disponibile');
  });
});

describe('Caos: ronin-gratis', () => {
  it('ognuno riceve esattamente un Ronin extra', () => {
    const clock = fakeClock();
    const game = caosGame('ronin-gratis', clock, { avoid: ['ronin'] });
    for (const color of ['white', 'black'] as const) {
      expect(hand(game, color).filter((id) => id === 'ronin')).toHaveLength(1);
      expect(hand(game, color)).toHaveLength(4);
      expect(used(game, color)).toBe(0);
    }
  });
});

describe('Caos: santuario-zen', () => {
  const toA1 = ['a2a4', 'h7h6', 'a1a3', 'h6h5', 'a3a1'];

  it('muovere su un angolo ZEN pesca una carta', () => {
    const clock = fakeClock();
    const game = caosGame('santuario-zen', clock);
    run(game, toA1, clock);
    expect(used(game, 'white')).toBe(1);
  });

  it('una mossa qualunque non pesca', () => {
    const clock = fakeClock();
    const game = caosGame('santuario-zen', clock);
    run(game, toA1.slice(0, 4), clock);
    expect(used(game, 'white')).toBe(0);
  });
});

describe('Caos: primo-sangue', () => {
  it('solo la prima cattura di ciascuno pesca', () => {
    const clock = fakeClock();
    const game = caosGame('primo-sangue', clock);
    run(game, ['e2e4', 'd7d5', 'e4d5'], clock);
    expect(used(game, 'white')).toBe(1);
    run(game, ['d8d5'], clock);
    expect(used(game, 'black')).toBe(1);
    run(game, ['b1c3', 'd5d8', 'g1f3', 'e7e5', 'f3e5'], clock); // seconda cattura bianca
    expect(used(game, 'white')).toBe(1);
  });
});

describe('Caos: pioggia-di-carte', () => {
  const white = ['a2a3', 'b2b3', 'c2c3', 'd2d3', 'e2e3', 'g2g3', 'h2h3', 'g1f3', 'a1a2', 'b1d2'];
  const black = ['a7a6', 'b7b6', 'c7c6', 'd7d6', 'e7e6', 'g7g6', 'h7h6', 'g8f6', 'a8a7', 'b8d7'];

  it('alla 10ª mossa di ciascuno pesca una carta', () => {
    const clock = fakeClock();
    const game = caosGame('pioggia-di-carte', clock);
    const interleaved = white.flatMap((m, i) => [m, black[i]!]);
    run(game, interleaved.slice(0, 18), clock);
    expect(used(game, 'white')).toBe(0);
    run(game, interleaved.slice(18, 19), clock);
    expect(used(game, 'white')).toBe(1);
    expect(used(game, 'black')).toBe(0);
    run(game, interleaved.slice(19), clock);
    expect(used(game, 'black')).toBe(1);
  });
});

describe('Caos: invarianti', () => {
  it('nessun modificatore cambia la scacchiera rispetto alla partita normale', () => {
    const moves = ['e2e4', 'f7f6', 'd1h5', 'g7g6', 'h5g6'];
    const base = fakeClock();
    const normal = caosGame(null, base);
    run(normal, moves, base);
    for (const id of CHAOS_IDS) {
      const clock = fakeClock();
      const game = caosGame(id, clock);
      run(game, moves, clock);
      expect(game.position.fen).toBe(normal.position.fen);
      expect(used(game, 'white')).toBeLessThanOrEqual(MAX_DRAWS_PER_PLAYER);
    }
  });

  it('restore() ricostruisce mani e pescate identiche (replay deterministico)', () => {
    for (const id of CHAOS_IDS) {
      const clock = fakeClock();
      const game = caosGame(id, clock);
      run(game, ['e2e4', 'f7f6', 'd1h5', 'g7g6', 'h5g6'], clock);
      const restored = Game.restore(JSON.parse(JSON.stringify(game.snapshot())));
      expect(restored.chaos).toBe(id);
      expect(restored.position.fen).toBe(game.position.fen);
      expect(restored.position.extra).toEqual(game.position.extra);
    }
  });

  it('il takeback annulla anche le carte pescate dal Caos', () => {
    const clock = fakeClock();
    const game = caosGame('scacco-doppio', clock);
    run(game, ['e2e4', 'f7f6', 'd1h5'], clock);
    game.offerTakeback('white', clock.now());
    game.answerTakeback('black', true, clock.now());
    expect(used(game, 'white')).toBe(0);
    expect(game.drawsMore).toHaveLength(game.moves.length);
  });

  it('la vista espone il modificatore a tutti ma la mano solo al proprietario', () => {
    const clock = fakeClock();
    const game = caosGame('mano-piu-uno', clock);
    const mine = game.viewFor('white', clock.now());
    const theirs = game.viewFor('black', clock.now());
    const spectator = game.viewFor(null, clock.now());
    expect(mine.chaos).toBe('mano-piu-uno');
    expect(spectator.chaos).toBe('mano-piu-uno');
    expect(mine.extra!.abilities.white.hand).toHaveLength(4);
    expect(theirs.extra!.abilities.white.hand).toBeUndefined();
    expect(spectator.extra!.abilities.white.hand).toBeUndefined();
  });
});
