import { squareFile, squareRank } from 'chessops/util';
import type { AbilityModule, AbilityApplyContext } from '../ability.ts';

/** #17 Rivolta (Discepolo/Inserviente, pedone): tutti i pedoni propri avanzano di una casa. */
export const rivolta: AbilityModule = {
  id: 'rivolta',
  characterId: 'discepolo',
  text: 'Tutti i tuoi pedoni avanzano di una casa, quando possibile.',

  targets(): string[] {
    return [];
  },

  validate(): boolean {
    return true;
  },

  apply(ctx: AbilityApplyContext): string {
    const dir = ctx.color === 'white' ? 1 : -1;
    const promotionRank = ctx.color === 'white' ? 7 : 0;
    const ownPawns = ctx.board.pawn.intersect(ctx.board[ctx.color]);
    let moved = 0;
    for (const square of ownPawns) {
      const file = squareFile(square);
      const rank = squareRank(square);
      const destRank = rank + dir;
      if (destRank < 0 || destRank > 7 || destRank === promotionRank) continue;
      const dest = file + 8 * destRank;
      if (ctx.board.occupied.has(dest)) continue;
      const piece = ctx.board.take(square);
      if (piece) {
        ctx.board.set(dest, piece);
        moved += 1;
      }
    }
    return `Rivolta — ${moved} pedoni avanzati`;
  },
};
