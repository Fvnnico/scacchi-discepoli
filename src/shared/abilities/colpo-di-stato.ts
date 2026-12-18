import { makeSquare, parseSquare, squareRank } from 'chessops/util';
import { isZenCorner } from '../geometry.ts';
import type { AbilityApplyContext, AbilityModule, AbilityQueryContext } from '../ability.ts';
import type { AbilityPayload } from '../discepoli-types.ts';

const kingSquare = (ctx: AbilityQueryContext): number | undefined => ctx.board.king.intersect(ctx.board[ctx.color]).singleSquare();

/** Pezzi propri (né re, né angoli ZEN) con cui il re può scambiarsi di posto; i pedoni solo se non finirebbero in 1ª/8ª traversa. */
const candidates = (ctx: AbilityQueryContext): string[] => {
  const king = kingSquare(ctx);
  if (king === undefined || isZenCorner(makeSquare(king))) return [];
  const kingRank = squareRank(king);
  let pieces = ctx.board[ctx.color].diff(ctx.board.king);
  if (kingRank === 0 || kingRank === 7) pieces = pieces.diff(ctx.board.pawn);
  return [...pieces].map(makeSquare).filter((sq) => !isZenCorner(sq));
};

/** Fresh (Re) — 2ª abilità. Colpo di stato: il re si scambia di posto con un tuo pezzo, anche un pedone. */
export const colpoDiStato: AbilityModule = {
  id: 'colpo-di-stato',
  characterId: 'fresh',
  text: 'Il tuo re si scambia di posto con un tuo pezzo a scelta, anche un pedone (ma non se il pedone finirebbe in 1ª/8ª traversa).',
  targetKind: 'square',

  targets: candidates,

  validate(ctx: AbilityQueryContext, payload: AbilityPayload): boolean {
    return payload.type === 'square' && candidates(ctx).includes(payload.square);
  },

  apply(ctx: AbilityApplyContext, payload: AbilityPayload): string {
    if (payload.type !== 'square') throw new Error('payload non valido per colpo-di-stato');
    const king = ctx.board.king.intersect(ctx.board[ctx.color]).singleSquare()!;
    const other = parseSquare(payload.square)!;
    const kingPiece = ctx.board.take(king)!;
    const otherPiece = ctx.board.take(other)!;
    ctx.board.set(other, kingPiece);
    ctx.board.set(king, otherPiece);
    return `Colpo di stato — il re scambia con ${payload.square}`;
  },
};
