import type { Role } from 'chessops/types';
import { makeSquare, parseSquare } from 'chessops/util';
import { isZenCorner } from '../geometry.ts';
import { opposite } from '../variant.ts';
import type { AbilityApplyContext, AbilityModule, AbilityQueryContext } from '../ability.ts';
import type { AbilityPayload } from '../discepoli-types.ts';

const HOME_FILES: Partial<Record<Role, number[]>> = { knight: [1, 6], bishop: [2, 5], rook: [0, 7] };

/** Case di partenza libere del pezzo avversario `role`, sulla sua 1ª traversa. */
const homeSquares = (ctx: AbilityQueryContext, role: Role): string[] => {
  const rank = ctx.color === 'white' ? 7 : 0;
  return (HOME_FILES[role] ?? [])
    .map((file) => file + 8 * rank)
    .filter((sq) => !ctx.board.occupied.has(sq))
    .map(makeSquare)
    .filter((sq) => !isZenCorner(sq));
};

const movablePieces = (ctx: AbilityQueryContext): string[] =>
  [...ctx.board[opposite(ctx.color)]]
    .map(makeSquare)
    .filter((sq) => !isZenCorner(sq) && homeSquares(ctx, ctx.board.get(parseSquare(sq)!)!.role).length > 0);

/** Ordina la coppia in [pezzo, casa di partenza libera] oppure null. */
const orient = (ctx: AbilityQueryContext, payload: AbilityPayload): [string, string] | null => {
  if (payload.type !== 'squarePair') return null;
  const pieces = movablePieces(ctx);
  for (const [piece, home] of [
    [payload.a, payload.b],
    [payload.b, payload.a],
  ] as const) {
    if (!pieces.includes(piece)) continue;
    const role = ctx.board.get(parseSquare(piece)!)!.role;
    if (homeSquares(ctx, role).includes(home)) return [piece, home];
  }
  return null;
};

/** Looping (Cavallo) — 2ª abilità. Ricomincia da capo: un cavallo, alfiere o torre avversario torna su una sua casa di partenza libera. */
export const ricominciaDaCapo: AbilityModule = {
  id: 'ricomincia-da-capo',
  characterId: 'looping',
  text: 'Un cavallo, alfiere o torre avversario torna su una casa di partenza libera del suo tipo, sulla 1ª traversa dell’avversario.',

  /** I pezzi avversari che possono tornare a casa e le case di partenza libere (si sceglie un pezzo e la sua casa). */
  targets(ctx: AbilityQueryContext): string[] {
    const pieces = movablePieces(ctx);
    const out = new Set<string>(pieces);
    for (const sq of pieces) for (const home of homeSquares(ctx, ctx.board.get(parseSquare(sq)!)!.role)) out.add(home);
    return [...out];
  },

  validate(ctx: AbilityQueryContext, payload: AbilityPayload): boolean {
    return orient(ctx, payload) !== null;
  },

  apply(ctx: AbilityApplyContext, payload: AbilityPayload): string {
    const pair = orient(ctx, payload);
    if (!pair) throw new Error('payload non valido per ricomincia-da-capo');
    const [from, home] = pair;
    const piece = ctx.board.take(parseSquare(from)!)!;
    ctx.board.set(parseSquare(home)!, piece);
    return `Ricomincia da capo — pezzo avversario ${from} → ${home}`;
  },
};
