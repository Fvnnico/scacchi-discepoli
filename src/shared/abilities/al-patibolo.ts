import { makeSquare, parseSquare } from 'chessops/util';
import { isZenCorner, neighbors } from '../geometry.ts';
import { opposite } from '../variant.ts';
import type { AbilityApplyContext, AbilityModule, AbilityQueryContext } from '../ability.ts';
import type { AbilityPayload } from '../discepoli-types.ts';

/**
 * #7 Al patibolo (Jodus, torre): esegue un pedone avversario adiacente a una
 * delle tue torri. Versione 1 (fase B): solo pedoni, per restare nella
 * variante più sicura indicata dal piano di lavoro.
 */
const candidateSquares = (ctx: AbilityQueryContext): string[] => {
  const enemy = opposite(ctx.color);
  const rookSquares = ctx.board.rook.intersect(ctx.board[ctx.color]);
  const out = new Set<string>();
  for (const rookSq of rookSquares) {
    for (const n of neighbors(makeSquare(rookSq))) {
      if (isZenCorner(n)) continue;
      const sq = parseSquare(n)!;
      const piece = ctx.board.get(sq);
      if (piece && piece.color === enemy && piece.role === 'pawn') out.add(n);
    }
  }
  return [...out];
};

export const alPatibolo: AbilityModule = {
  id: 'al-patibolo',
  characterId: 'jodus',
  text: 'Esegue un pedone avversario adiacente a una delle tue torri.',
  targetKind: 'square',

  targets(ctx: AbilityQueryContext): string[] {
    return candidateSquares(ctx);
  },

  validate(ctx: AbilityQueryContext, payload: AbilityPayload): boolean {
    if (payload.type !== 'square') return false;
    if (isZenCorner(payload.square)) return false;
    return candidateSquares(ctx).includes(payload.square);
  },

  apply(ctx: AbilityApplyContext, payload: AbilityPayload): string {
    if (payload.type !== 'square') throw new Error('payload non valido per al-patibolo');
    const sq = parseSquare(payload.square)!;
    ctx.board.take(sq);
    return `Al patibolo — pedone eseguito su ${payload.square}`;
  },
};
