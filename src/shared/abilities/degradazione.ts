import { makeSquare, parseSquare, squareFile, squareRank } from 'chessops/util';
import { opposite } from '../variant.ts';
import type { AbilityApplyContext, AbilityModule, AbilityQueryContext } from '../ability.ts';
import type { AbilityPayload } from '../discepoli-types.ts';

/** Cavalli e alfieri avversari entro 2 case da una tua torre (non su angoli ZEN, non sulla 1ª/8ª traversa: il pedone non può starci). */
const candidates = (ctx: AbilityQueryContext): string[] => {
  const enemy = opposite(ctx.color);
  const out = new Set<string>();
  for (const rook of ctx.board.rook.intersect(ctx.board[ctx.color])) {
    for (let df = -2; df <= 2; df += 1) {
      for (let dr = -2; dr <= 2; dr += 1) {
        const file = squareFile(rook) + df;
        const rank = squareRank(rook) + dr;
        if ((!df && !dr) || file < 0 || file > 7 || rank < 1 || rank > 6) continue;
        const sq = file + 8 * rank;
        const piece = ctx.board.get(sq);
        if (piece && piece.color === enemy && (piece.role === 'knight' || piece.role === 'bishop')) out.add(makeSquare(sq));
      }
    }
  }
  return [...out];
};

/** Jodus (Torre) — 2ª abilità. Degradazione: un cavallo o alfiere avversario entro 2 case da una tua torre diventa un pedone. */
export const degradazione: AbilityModule = {
  id: 'degradazione',
  characterId: 'jodus',
  text: 'Un cavallo o un alfiere avversario entro 2 case da una tua torre viene degradato a pedone, sulla stessa casa (non sulla 1ª/8ª traversa).',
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
