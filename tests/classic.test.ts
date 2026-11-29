import { describe, expect, it } from 'vitest';
import { classic, classicFromFen } from '../src/shared/classic.ts';

describe('regole classiche', () => {
  it('parte dalla posizione iniziale con il bianco di turno', () => {
    const position = classic.initial();
    expect(position.turn).toBe('white');
    expect(position.fen.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w')).toBe(true);
  });

  it('accetta le mosse legali e rifiuta quelle illegali', () => {
    const position = classic.initial();
    expect(position.play('e2e4')?.san).toBe('e4');
    expect(classic.initial().play('e2e5')).toBeNull();
    expect(classic.initial().play('e7e5')).toBeNull();
    expect(classic.initial().play('g1g3')).toBeNull();
    expect(classic.initial().play('spazzatura')).toBeNull();
  });

  it('elenca le case di arrivo per chessground', () => {
    const dests = classic.initial().dests();
    expect(dests.get('e2')).toEqual(expect.arrayContaining(['e3', 'e4']));
    expect(dests.get('g1')).toEqual(expect.arrayContaining(['f3', 'h3']));
    expect(dests.has('e4')).toBe(false);
  });

  it('segnala quando serve la promozione', () => {
    const position = classicFromFen('8/P7/8/8/8/8/8/K6k w - - 0 1')!;
    expect(position.promotes('a7', 'a8')).toBe(true);
    expect(position.promotes('a7', 'b8')).toBe(true);
    expect(position.promotes('a1', 'a2')).toBe(false);
    expect(position.play('a7a8q')?.san).toBe('a8=Q+');
    expect(position.play('a7a8')).toBeNull();
  });

  it('gestisce arrocco e presa al passo', () => {
    const castle = classicFromFen('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1')!;
    expect(castle.play('e1g1')?.san).toBe('O-O');
    expect(castle.play('e1g1')!.uci).toBe('e1g1');
    const ep = classicFromFen('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1')!;
    expect(ep.play('e5d6')?.capture).toBe(true);
  });

  it('riconosce scacco e matto dalla posizione', () => {
    const check = classicFromFen('4k3/8/8/8/8/8/4R3/4K3 b - - 0 1')!;
    expect(check.isCheck).toBe(true);
    expect(check.outcome()).toBeNull();
    const mate = classicFromFen('4k3/8/4K3/8/8/8/8/7R w - - 0 1')!;
    const played = mate.play('h1h8')!;
    expect(played.san).toBe('Rh8#');
    expect(played.position.outcome()).toEqual({ winner: 'white', reason: 'checkmate' });
  });

  it('riconosce stallo e materiale insufficiente', () => {
    const stalemate = classicFromFen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')!;
    expect(stalemate.outcome()).toEqual({ winner: null, reason: 'stalemate' });
    const lone = classicFromFen('8/8/4k3/8/8/4K3/8/8 w - - 0 1')!;
    expect(lone.outcome()).toEqual({ winner: null, reason: 'insufficient' });
  });

  it('calcola la chiave di ripetizione ignorando i contatori', () => {
    const a = classicFromFen('4k3/8/8/8/8/8/8/4K3 w - - 0 1')!;
    const b = classicFromFen('4k3/8/8/8/8/8/8/4K3 w - - 12 40')!;
    expect(a.key).toBe(b.key);
  });

  it('rifiuta un FEN non valido', () => {
    expect(classicFromFen('non un fen')).toBeNull();
  });
});
