import { describe, expect, it } from 'vitest';
import { applyResultToSeries, Game } from '../src/server/game.ts';
import { fakeClock, newGame, play } from './helpers.ts';

describe('punteggio di serie nelle rivincite', () => {
  it('parte da nulla e si avvia al primo risultato', () => {
    const vuoto = { seriesOrder: null, seriesWins: {}, seriesDraws: 0 };
    const seats = { white: { name: 'Anna', token: 't1' }, black: { name: 'Bruno', token: 't2' } };
    const dopoVittoriaBianco = applyResultToSeries(vuoto, seats, { winner: 'white', reason: 'checkmate' });
    expect(dopoVittoriaBianco).toEqual({
      seriesOrder: ['Anna', 'Bruno'],
      seriesWins: { Anna: 1 },
      seriesDraws: 0,
    });
  });

  it('segue i nomi anche quando i colori si scambiano alla rivincita', () => {
    const dopoPrimaPartita = { seriesOrder: ['Anna', 'Bruno'] as [string, string], seriesWins: { Anna: 1 }, seriesDraws: 0 };
    // Nella rivincita Bruno gioca bianco e vince: il punto va comunque a Bruno, non al bianco.
    const seatsRivincita = { white: { name: 'Bruno', token: 't3' }, black: { name: 'Anna', token: 't4' } };
    const dopoSeconda = applyResultToSeries(dopoPrimaPartita, seatsRivincita, { winner: 'white', reason: 'resign' });
    expect(dopoSeconda).toEqual({ seriesOrder: ['Anna', 'Bruno'], seriesWins: { Anna: 1, Bruno: 1 }, seriesDraws: 0 });
  });

  it('conta le patte separatamente', () => {
    const stato = { seriesOrder: ['Anna', 'Bruno'] as [string, string], seriesWins: { Anna: 1 }, seriesDraws: 0 };
    const seats = { white: { name: 'Anna', token: 't1' }, black: { name: 'Bruno', token: 't2' } };
    const dopo = applyResultToSeries(stato, seats, { winner: null, reason: 'agreed' });
    expect(dopo).toEqual({ seriesOrder: ['Anna', 'Bruno'], seriesWins: { Anna: 1 }, seriesDraws: 1 });
  });

  it('ignora una stanza vuota chiusa automaticamente (non è una partita giocata)', () => {
    const stato = { seriesOrder: null, seriesWins: {}, seriesDraws: 0 };
    const seats = { white: { name: 'Anna', token: 't1' }, black: { name: 'Bruno', token: 't2' } };
    const dopo = applyResultToSeries(stato, seats, { winner: null, reason: 'abandoned' });
    expect(dopo).toEqual(stato);
  });

  it('conta invece un abbandono con vincitore (avversario disconnesso)', () => {
    const stato = { seriesOrder: null, seriesWins: {}, seriesDraws: 0 };
    const seats = { white: { name: 'Anna', token: 't1' }, black: { name: 'Bruno', token: 't2' } };
    const dopo = applyResultToSeries(stato, seats, { winner: 'black', reason: 'abandoned' });
    expect(dopo).toEqual({ seriesOrder: ['Anna', 'Bruno'], seriesWins: { Bruno: 1 }, seriesDraws: 0 });
  });

  it('Game.seriesView è assente finché non esiste ancora una serie', () => {
    const clock = fakeClock();
    const game = newGame('10+0', clock);
    expect(game.seriesView()).toBeUndefined();
    expect(game.viewFor('white', clock.now()).series).toBeUndefined();
  });

  it('Game.seriesView riporta nomi, vittorie e patte una volta avviata la serie', () => {
    const clock = fakeClock();
    const game = newGame('10+0', clock);
    game.seriesOrder = ['Anna', 'Bruno'];
    game.seriesWins = { Anna: 2, Bruno: 1 };
    game.seriesDraws = 1;
    expect(game.seriesView()).toEqual({ names: ['Anna', 'Bruno'], wins: [2, 1], draws: 1 });
    expect(game.viewFor('black', clock.now()).series).toEqual({ names: ['Anna', 'Bruno'], wins: [2, 1], draws: 1 });
  });

  it('un matto reale aggiorna correttamente lo stato da riportare nella rivincita', () => {
    const clock = fakeClock();
    const game = newGame('10+0', clock);
    play(game, ['f2f3', 'e7e5', 'g2g4', 'd8h4'], clock);
    expect(game.result).toEqual({ winner: 'black', reason: 'checkmate' });
    const next = applyResultToSeries(
      { seriesOrder: game.seriesOrder, seriesWins: game.seriesWins, seriesDraws: game.seriesDraws },
      game.seats,
      game.result!,
    );
    expect(next).toEqual({ seriesOrder: ['Anna', 'Bruno'], seriesWins: { Bruno: 1 }, seriesDraws: 0 });
  });

  it('a fine partita il punteggio mostrato conta già il risultato appena arrivato', () => {
    const clock = fakeClock();
    const game = newGame('10+0', clock);
    game.seriesOrder = ['Anna', 'Bruno'];
    game.seriesWins = { Anna: 1 };
    play(game, ['f2f3', 'e7e5', 'g2g4', 'd8h4'], clock);
    expect(game.seriesView()).toEqual({ names: ['Anna', 'Bruno'], wins: [1, 1], draws: 0 });
  });
});

describe('restituisce lo stato di serie nello snapshot', () => {
  it('va e torna da snapshot senza perdere il punteggio', () => {
    const clock = fakeClock();
    const game = newGame('10+0', clock);
    game.seriesOrder = ['Anna', 'Bruno'];
    game.seriesWins = { Anna: 1, Bruno: 2 };
    game.seriesDraws = 3;
    const restored = Game.restore(game.snapshot());
    expect(restored.seriesOrder).toEqual(['Anna', 'Bruno']);
    expect(restored.seriesWins).toEqual({ Anna: 1, Bruno: 2 });
    expect(restored.seriesDraws).toBe(3);
  });
});
