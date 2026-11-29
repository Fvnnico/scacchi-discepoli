import { describe, expect, it } from 'vitest';
import { ABANDON_MS, Game } from '../src/server/game.ts';
import { classicFromFen } from '../src/shared/classic.ts';
import { fakeClock, newGame, play } from './helpers.ts';

const foolsMate = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];

describe('partita', () => {
  it('aspetta il secondo giocatore e poi comincia', () => {
    const clock = fakeClock();
    const game = new Game({ id: 'aaaaaaaaa', variantId: 'classic', theme: 'classico', tcId: '5+3', visibility: 'private', createdAt: clock.now() });
    expect(game.status()).toBe('waiting');
    expect(game.openSeat()).toBe('white');
    expect(game.join('Anna', 'token-white', clock.now())).toBe('white');
    expect(game.openSeat()).toBe('black');
    expect(game.join('Bruno', 'token-black', clock.now())).toBe('black');
    expect(game.status()).toBe('playing');
    expect(game.openSeat()).toBeNull();
    expect(game.join('Carla', 'token-altro', clock.now())).toBeNull();
  });

  it('rifiuta nomi vuoti', () => {
    const clock = fakeClock();
    const game = new Game({ id: 'aaaaaaaaa', variantId: 'classic', theme: 'classico', tcId: '5+3', visibility: 'private', createdAt: clock.now() });
    expect(game.join('   ', 'token-white', clock.now())).toBeNull();
  });

  it('gioca solo le mosse legali, e solo al proprio turno', () => {
    const clock = fakeClock();
    const game = newGame('10+0', clock);
    expect(game.move('black', 'e7e5', clock.now())).toBe('non_e_il_tuo_turno');
    expect(game.move('white', 'e2e5', clock.now())).toBe('mossa_illegale');
    expect(game.move('white', 'e2e4', clock.now())).toBeNull();
    expect(game.sans).toEqual(['e4']);
    expect(game.turn).toBe('black');
    expect(game.move('white', 'd2d4', clock.now())).toBe('non_e_il_tuo_turno');
  });

  it('chiude la partita per matto', () => {
    const clock = fakeClock();
    const game = newGame('10+0', clock);
    play(game, foolsMate, clock);
    expect(game.status()).toBe('ended');
    expect(game.result).toEqual({ winner: 'black', reason: 'checkmate' });
    expect(game.move('white', 'a2a3', clock.now())).toBe('partita_non_attiva');
  });

  it('chiude la partita per triplice ripetizione', () => {
    const clock = fakeClock();
    const game = newGame('10+0', clock);
    play(game, ['g1f3', 'g8f6', 'f3g1', 'f6g8'], clock);
    expect(game.result).toBeNull();
    play(game, ['g1f3', 'g8f6', 'f3g1', 'f6g8'], clock);
    expect(game.result).toEqual({ winner: null, reason: 'repetition' });
  });

  it('chiude la partita per la regola delle 50 mosse', () => {
    const clock = fakeClock();
    const game = newGame('10+0', clock);
    const position = classicFromFen('4k3/8/8/8/8/8/R7/4K3 w - - 99 1')!;
    game.positions = [position];
    expect(game.move('white', 'a2a3', clock.now())).toBeNull();
    expect(game.result).toEqual({ winner: null, reason: 'fifty' });
  });

  it('chiude la partita per tempo scaduto e conta l incremento', () => {
    const clock = fakeClock();
    const game = newGame('3+2', clock);
    clock.advance(60_000);
    expect(game.move('white', 'e2e4', clock.now())).toBeNull();
    expect(game.clocks.white).toBe(180_000 - 60_000 + 2_000);
    clock.advance(180_000);
    expect(game.settle(clock.now())).toBe(true);
    expect(game.result).toEqual({ winner: 'white', reason: 'timeout' });
    expect(game.clocks.black).toBe(0);
  });

  it('dichiara patta quando chi resta senza tempo non puo vincere', () => {
    const clock = fakeClock();
    const game = newGame('3+2', clock);
    game.positions = [classicFromFen('8/8/4k3/8/8/4K3/8/8 b - - 0 1')!];
    clock.advance(200_000);
    expect(game.settle(clock.now())).toBe(true);
    expect(game.result).toEqual({ winner: null, reason: 'timeout_insufficient' });
  });

  it('senza tempo nessuno perde per orologio', () => {
    const clock = fakeClock();
    const game = newGame('none', clock);
    expect(game.clocks.white).toBeNull();
    clock.advance(10 * 60_000);
    expect(game.settle(clock.now())).toBe(false);
    expect(game.result).toBeNull();
  });

  it('segna l abbandono', () => {
    const clock = fakeClock();
    const game = newGame('10+0', clock);
    expect(game.resign('black', clock.now())).toBeNull();
    expect(game.result).toEqual({ winner: 'white', reason: 'resign' });
  });

  it('gestisce proposta di patta accettata e rifiutata', () => {
    const clock = fakeClock();
    const game = newGame('10+0', clock);
    expect(game.answerDraw('black', true, clock.now())).toBe('nessuna_proposta');
    expect(game.offerDraw('white', clock.now())).toBeNull();
    expect(game.answerDraw('black', false, clock.now())).toBeNull();
    expect(game.drawOffer).toBeNull();
    game.offerDraw('white', clock.now());
    expect(game.answerDraw('black', true, clock.now())).toBeNull();
    expect(game.result).toEqual({ winner: null, reason: 'agreed' });
  });

  it('annulla una mossa se l avversario accetta', () => {
    const clock = fakeClock();
    const game = newGame('10+0', clock);
    play(game, ['e2e4', 'e7e5'], clock);
    expect(game.offerTakeback('white', clock.now())).toBe('annullamento_non_possibile');
    expect(game.offerTakeback('black', clock.now())).toBeNull();
    expect(game.answerTakeback('white', true, clock.now())).toBeNull();
    expect(game.moves).toEqual(['e2e4']);
    expect(game.sans).toEqual(['e4']);
    expect(game.turn).toBe('black');
    play(game, ['e7e5'], clock);
    expect(game.moves).toHaveLength(2);
  });

  it('lascia la mossa quando l annullamento viene rifiutato', () => {
    const clock = fakeClock();
    const game = newGame('10+0', clock);
    play(game, ['e2e4'], clock);
    game.offerTakeback('white', clock.now());
    expect(game.answerTakeback('black', false, clock.now())).toBeNull();
    expect(game.moves).toEqual(['e2e4']);
    expect(game.takebackOffer).toBeNull();
  });

  it('permette di rivendicare la vittoria dopo una lunga disconnessione', () => {
    const clock = fakeClock();
    const game = newGame('10+0', clock);
    game.attach('white');
    game.attach('black');
    game.detach('black', clock.now());
    expect(game.claimInMs('white', clock.now())).toBe(ABANDON_MS);
    expect(game.claim('white', clock.now())).toBe('troppo_presto');
    clock.advance(ABANDON_MS);
    expect(game.claimInMs('white', clock.now())).toBe(0);
    expect(game.claim('white', clock.now())).toBeNull();
    expect(game.result).toEqual({ winner: 'white', reason: 'abandoned' });
  });

  it('non rivendica se l avversario e tornato', () => {
    const clock = fakeClock();
    const game = newGame('10+0', clock);
    game.attach('black');
    game.detach('black', clock.now());
    clock.advance(ABANDON_MS * 2);
    game.attach('black');
    expect(game.claim('white', clock.now())).toBe('avversario_presente');
    expect(game.claimInMs('white', clock.now())).toBeNull();
  });

  it('racconta la partita senza far trapelare i token', () => {
    const clock = fakeClock();
    const game = newGame('10+0', clock);
    game.attach('white');
    play(game, ['e2e4'], clock);
    const view = game.viewFor('white', clock.now());
    expect(view.seats.white).toEqual({ name: 'Anna', connected: true });
    expect(view.seats.black).toEqual({ name: 'Bruno', connected: false });
    expect(view.you).toBe('white');
    expect(view.sans).toEqual(['e4']);
    expect(view.moves).toEqual(['e2e4']);
    expect(view.tc).toEqual({ id: '10+0', initialMs: 600_000, incrementMs: 0 });
    expect(JSON.stringify(view)).not.toContain('token');
    expect(game.seatOf('token-black')).toBe('black');
    expect(game.seatOf('token-falso')).toBeNull();
  });

  it('mostra l orologio che scorre solo al colore di turno', () => {
    const clock = fakeClock();
    const game = newGame('5+3', clock);
    clock.advance(1_000);
    expect(game.clockOf('white', clock.now())).toBe(299_000);
    expect(game.clockOf('black', clock.now())).toBe(300_000);
  });

  it('prepara la riga per la lobby pubblica solo se la partita non e finita', () => {
    const clock = fakeClock();
    const game = newGame('5+3', clock);
    const room = game.lobbyRoom();
    expect(room).toMatchObject({ id: game.id, variant: 'classic', status: 'playing', plyCount: 0 });
    expect(room.names).toEqual(['Anna', 'Bruno']);

    game.resign('white', clock.now());
    expect(game.status()).toBe('ended');
    expect(() => game.lobbyRoom()).toThrow();
  });

  it('assegna una visibilita di default agli snapshot salvati prima che il campo esistesse', () => {
    const clock = fakeClock();
    const discepoli = new Game({
      id: 'bbbbbbbbb',
      variantId: 'discepoli',
      theme: 'discepoli',
      tcId: '5+3',
      visibility: 'public',
      createdAt: clock.now(),
    });
    const snapshotSenzaVisibilita = { ...discepoli.snapshot() } as Record<string, unknown>;
    delete snapshotSenzaVisibilita.visibility;
    const restoredDiscepoli = Game.restore(snapshotSenzaVisibilita as never);
    expect(restoredDiscepoli.visibility).toBe('public');

    const classica = newGame('5+3', clock, 'ccccccccc');
    const snapshotClassica = { ...classica.snapshot() } as Record<string, unknown>;
    delete snapshotClassica.visibility;
    const restoredClassica = Game.restore(snapshotClassica as never);
    expect(restoredClassica.visibility).toBe('private');
  });
});
