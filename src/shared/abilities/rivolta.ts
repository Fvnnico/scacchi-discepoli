import { parseSquare, squareFile, squareRank, makeSquare } from 'chessops/util';
import type { Board } from 'chessops/board';
import type { Color } from '../variant.ts';
import type { AbilityModule, AbilityApplyContext, AbilityQueryContext } from '../ability.ts';
import type { AbilityPayload } from '../discepoli-types.ts';

/** Casa di arrivo di un pedone proprio in `square` se avanza di una casa; null se non può farlo. */
const destinationOf = (board: Board, color: Color, square: number): number | null => {
  const dir = color === 'white' ? 1 : -1;
  const promotionRank = color === 'white' ? 7 : 0;
  const file = squareFile(square);
  const rank = squareRank(square);
  const destRank = rank + dir;
  if (destRank < 0 || destRank > 7 || destRank === promotionRank) return null;
  const dest = file + 8 * destRank;
  if (board.occupied.has(dest)) return null;
  return dest;
};

/** #17 Rivolta (Discepolo/Inserviente, pedone): scegli fino a 3 pedoni propri che avanzano di una casa. */
export const rivolta: AbilityModule = {
  id: 'rivolta',
  characterId: 'discepolo',
  text: 'Scegli fino a 3 tuoi pedoni con una casa libera davanti: avanzano di una casa.',

  targets(ctx: AbilityQueryContext): string[] {
    const ownPawns = ctx.board.pawn.intersect(ctx.board[ctx.color]);
    const result: string[] = [];
    for (const square of ownPawns) {
      if (destinationOf(ctx.board, ctx.color, square) !== null) result.push(makeSquare(square));
    }
    return result;
  },

  validate(ctx: AbilityQueryContext, payload: AbilityPayload): boolean {
    if (payload.type !== 'squares') return false;
    if (payload.squares.length < 1 || payload.squares.length > 3) return false;
    if (new Set(payload.squares).size !== payload.squares.length) return false;
    const allowed = new Set(this.targets(ctx));
    return payload.squares.every((square) => allowed.has(square));
  },

  apply(ctx: AbilityApplyContext, payload: AbilityPayload): string {
    if (payload.type !== 'squares') return 'Rivolta — 0 pedoni avanzati';
    let moved = 0;
    for (const raw of payload.squares) {
      const square = parseSquare(raw);
      if (square === undefined) continue;
      const dest = destinationOf(ctx.board, ctx.color, square);
      if (dest === null) continue;
      const piece = ctx.board.take(square);
      if (piece) {
        ctx.board.set(dest, piece);
        moved += 1;
      }
    }
    return `Rivolta — ${moved} pedoni avanzati`;
  },
};
