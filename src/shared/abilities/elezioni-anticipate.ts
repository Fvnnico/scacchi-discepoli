import { makeSquare, parseSquare, squareRank } from 'chessops/util';
import type { AbilityApplyContext, AbilityModule, AbilityQueryContext } from '../ability.ts';
import type { AbilityPayload } from '../discepoli-types.ts';

/** Pedoni propri sulla loro 6ª traversa (la penultima prima della promozione). */
const candidates = (ctx: AbilityQueryContext): string[] => {
  const rank = ctx.color === 'white' ? 5 : 2;
  return [...ctx.board.pawn.intersect(ctx.board[ctx.color])].filter((sq) => squareRank(sq) === rank).map(makeSquare);
};

/** Living (Alfiere) — 2ª abilità. Elezioni anticipate: un tuo pedone sulla 6ª traversa viene eletto alfiere. */
export const elezioniAnticipate: AbilityModule = {
  id: 'elezioni-anticipate',
  characterId: 'living',
  text: 'Un tuo pedone sulla 6ª traversa viene subito promosso ad alfiere.',
  targetKind: 'square',

  targets: candidates,

  validate(ctx: AbilityQueryContext, payload: AbilityPayload): boolean {
    return payload.type === 'square' && candidates(ctx).includes(payload.square);
  },

  apply(ctx: AbilityApplyContext, payload: AbilityPayload): string {
    if (payload.type !== 'square') throw new Error('payload non valido per elezioni-anticipate');
    ctx.board.set(parseSquare(payload.square)!, { color: ctx.color, role: 'bishop' });
    return `Elezioni anticipate — pedone promosso ad alfiere su ${payload.square}`;
  },
};
