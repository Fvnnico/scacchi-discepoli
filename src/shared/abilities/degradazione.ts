import { makeSquare, parseSquare, squareRank } from 'chessops/util';
import { isZenCorner, neighbors } from '../geometry.ts';
import { opposite } from '../variant.ts';
import type { AbilityApplyContext, AbilityModule, AbilityQueryContext } from '../ability.ts';
import type { AbilityPayload } from '../discepoli-types.ts';

/** Cavalli e alfieri avversari adiacenti a una tua torre (non su angoli ZEN, non sulla 1ª/8ª traversa: il pedone non può starci). */
const candidates = (ctx: AbilityQueryContext): string[] => {
  const enemy = opposite(ctx.color);
  const out = new Set<string>();
  for (const rook of ctx.board.rook.intersect(ctx.board[ctx.color])) {
    for (const n of neighbors(makeSquare(rook))) {
      if (isZenCorner(n)) continue;
      const sq = parseSquare(n)!;
      const piece = ctx.board.get(sq);
      const rank = squareRank(sq);
      if (piece && piece.color === enemy && (piece.role === 'knight' || piece.role === 'bishop') && rank !== 0 && rank !== 7) out.add(n);
    }
  }
  return [...out];
};

/** Jodus (Torre) — 2ª abilità. Degradazione: un cavallo o alfiere avversario adiacente a una tua torre diventa un pedone. */
export const degradazione: AbilityModule = {
  id: 'degradazione',
  characterId: 'jodus',
  text: 'Un cavallo o un alfiere avversario adiacente a una tua torre viene degradato a pedone, sulla stessa casa.',
  targetKind: 'square',

  targets: candidates,

  validate(ctx: AbilityQueryContext, payload: AbilityPayload): boolean {
    return payload.type === 'square' && candidates(ctx).includes(payload.square);
  },

  apply(ctx: AbilityApplyContext, payload: AbilityPayload): string {
    if (payload.type !== 'square') throw new Error('payload non valido per degradazione');
    ctx.board.set(parseSquare(payload.square)!, { color: opposite(ctx.color), role: 'pawn' });
    return `Degradazione — pezzo degradato a pedone su ${payload.square}`;
  },
};
