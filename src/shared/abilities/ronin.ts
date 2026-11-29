import type { Role } from 'chessops/types';
import { makeSquare, parseSquare } from 'chessops/util';
import type { AbilityApplyContext, AbilityModule, AbilityQueryContext } from '../ability.ts';
import type { AbilityPayload } from '../discepoli-types.ts';

/** Ruoli che Ronin può far rinascere: tutti tranne re e donna (la donna è esclusa dalla regola). */
const own2ndRank = (color: AbilityQueryContext['color']): number[] => {
  const rank = color === 'white' ? 1 : 6;
  return Array.from({ length: 8 }, (_, file) => file + 8 * rank);
};

/** #16 Ronin (Looping, cavallo): fa rinascere come pedone un pezzo proprio catturato (non la donna). */
export const ronin: AbilityModule = {
  id: 'ronin',
  characterId: 'looping',
  text: 'Fa rinascere come pedone, sulla tua 2ª traversa, un tuo pezzo catturato (non la donna).',

  targets(ctx: AbilityQueryContext): string[] {
    const roles = ctx.extra.capturedOwn[ctx.color].filter(r => r !== 'queen');
    if (roles.length === 0) return [];
    return own2ndRank(ctx.color)
      .filter(sq => !ctx.board.occupied.has(sq))
      .map(makeSquare);
  },

  validate(ctx: AbilityQueryContext, payload: AbilityPayload): boolean {
    if (payload.type !== 'roleAndSquare') return false;
    if (payload.role === 'queen' || payload.role === 'king') return false;
    if (!ctx.extra.capturedOwn[ctx.color].includes(payload.role)) return false;
    const sq = parseSquare(payload.square);
    if (sq === undefined) return false;
    if (!own2ndRank(ctx.color).includes(sq)) return false;
    return !ctx.board.occupied.has(sq);
  },

  apply(ctx: AbilityApplyContext, payload: AbilityPayload): string {
    if (payload.type !== 'roleAndSquare') throw new Error('payload non valido per ronin');
    const list = ctx.extra.capturedOwn[ctx.color];
    const idx = list.indexOf(payload.role as Role);
    if (idx >= 0) list.splice(idx, 1);
    const sq = parseSquare(payload.square)!;
    ctx.board.set(sq, { color: ctx.color, role: 'pawn' });
    return `Ronin — rinasce come pedone su ${payload.square}`;
  },

  previewCount(ctx: AbilityQueryContext): number {
    return ctx.extra.capturedOwn[ctx.color].filter(r => r !== 'queen').length;
  },
};
