import { describe, expect, it } from 'vitest';
import { classic } from '../src/shared/classic.ts';
import { discepoli, discepoliFromFen } from '../src/shared/discepoli.ts';
import { initialExtraState } from '../src/shared/discepoli-types.ts';
import { replay } from '../src/shared/variant.ts';
import { capturedTrophies, materialValue } from '../src/client/material.ts';

describe('vassoio catture (classica)', () => {
  it('non ha trofei a inizio partita', () => {
    const game = replay(classic, [])!;
    const trofei = capturedTrophies(game.positions, game.plays, 0);
    expect(trofei.white).toEqual([]);
    expect(trofei.black).toEqual([]);
  });

  it('attribuisce la cattura al colore che muove', () => {
    // 1. e4 d5 2. exd5: il bianco cattura un pedone nero.
    const game = replay(classic, ['e2e4', 'd7d5', 'e4d5'])!;
    const trofei = capturedTrophies(game.positions, game.plays, 3);
    expect(trofei.white).toEqual(['pawn']);
    expect(trofei.black).toEqual([]);
    expect(materialValue(trofei.white)).toBe(1);
  });

  it('riconosce la presa al varco', () => {
    const game = replay(classic, ['e2e4', 'a7a6', 'e4e5', 'd7d5', 'e5d6'])!;
    const trofei = capturedTrophies(game.positions, game.plays, 5);
    expect(trofei.white).toEqual(['pawn']);
  });

  it('non registra l’arrocco come cattura', () => {
    const game = replay(classic, [
      'g1f3', 'g8f6', 'g2g3', 'g7g6', 'f1g2', 'f8g7', 'e1h1', 'e8h8',
    ])!;
    const trofei = capturedTrophies(game.positions, game.plays, 8);
    expect(trofei.white).toEqual([]);
    expect(trofei.black).toEqual([]);
  });

  it('a metà cronologia riflette solo le mosse già giocate', () => {
    const game = replay(classic, ['e2e4', 'd7d5', 'e4d5'])!;
    const primaDellaCattura = capturedTrophies(game.positions, game.plays, 2);
    expect(primaDellaCattura.white).toEqual([]);
  });
});

describe('vassoio catture (Discepoli)', () => {
  it('usa extra.capturedOwn, compresa una rinascita Ronin', () => {
    const extra = initialExtraState();
    extra.abilities.black.chosen = ['ronin'];
    extra.abilities.black.hand = ['ronin'];
    const position = discepoliFromFen('4k3/8/8/4n3/3P4/8/8/4K3 w - - 0 1', extra)!;
    const game = { positions: [position], plays: [] as ReturnType<typeof position.play>[] };
    const dopoCattura = position.play('d4e5')!;
    const storico = [position, dopoCattura.position];
    expect(capturedTrophies(storico, [dopoCattura], 1).white).toEqual(['knight']);

    const dopoRinascita = dopoCattura.position.playAction!({
      kind: 'ability',
      id: 'ronin',
      payload: { type: 'roleAndSquare', role: 'knight', square: 'd7' },
    })!;
    const storicoCompleto = [position, dopoCattura.position, dopoRinascita.position];
    expect(capturedTrophies(storicoCompleto, [dopoCattura, dopoRinascita], 2).white).toEqual([]);
    expect(game.positions.length).toBe(1);
  });

  it('parte vuoto come la variante classica', () => {
    const game = replay(discepoli, [])!;
    const trofei = capturedTrophies(game.positions, game.plays, 0);
    expect(trofei.white).toEqual([]);
    expect(trofei.black).toEqual([]);
  });
});
