import { makeSquare, parseSquare, squareFile, squareRank } from 'chessops/util';
import { isZenCorner } from '../geometry.ts';
import type { AbilityApplyContext, AbilityModule, AbilityQueryContext } from '../ability.ts';
import type { AbilityPayload } from '../discepoli-types.ts';

const ownSquares = (ctx: AbilityQueryContext): string[] =>
  [...ctx.board[ctx.color].intersect(ctx.board.occupied.diff(ctx.board.king))].map(makeSquare).filter(s => !isZenCorner(s));

const wouldMisplacePawn = (ctx: AbilityQueryContext, fromSquare: string, toSquare: string): boolean => {
  const fromSq = parseSquare(fromSquare)!;
  const toSq = parseSquare(toSquare)!;
  const piece = ctx.board.get(fromSq);
  if (!piece || piece.role !== 'pawn') return false;
  const destRank = squareRank(toSq);
  return destRank === 0 || destRank === 7;
};

const withinTwo = (a: string, b: string): boolean => {
  const x = parseSquare(a)!;
  const y = parseSquare(b)!;
  return Math.max(Math.abs(squareFile(x) - squareFile(y)), Math.abs(squareRank(x) - squareRank(y))) <= 2;
};

/** #11 Il governo fantoccio è caduto (Living, alfiere): scambia due tuoi pezzi vicini (non il re). */
export const governoFantoccio: AbilityModule = {
  id: 'governo-fantoccio',
  characterId: 'living',
  text: 'Scambia di posizione due tuoi pezzi (non il re) distanti al massimo 2 case.',

  targets(ctx: AbilityQueryContext): string[] {
    return ownSquares(ctx);
  },

  validate(ctx: AbilityQueryContext, payload: AbilityPayload): boolean {
    if (payload.type !== 'squarePair') return false;
    const { a, b } = payload;
    if (a === b) return false;
    const squares = ownSquares(ctx);
    if (!squares.includes(a) || !squares.includes(b) || !withinTwo(a, b)) return false;
    if (wouldMisplacePawn(ctx, a, b) || wouldMisplacePawn(ctx, b, a)) return false;
    return true;
  },

  apply(ctx: AbilityApplyContext, payload: AbilityPayload): string {
    if (payload.type !== 'squarePair') throw new Error('payload non valido per governo-fantoccio');
    const aSq = parseSquare(payload.a)!;
    const bSq = parseSquare(payload.b)!;
    const pieceA = ctx.board.take(aSq);
    const pieceB = ctx.board.take(bSq);
    if (pieceA) ctx.board.set(bSq, pieceA);
    if (pieceB) ctx.board.set(aSq, pieceB);
    return `Il governo fantoccio è caduto — scambio ${payload.a} / ${payload.b}`;
  },
};
