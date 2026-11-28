import { squareFile, squareRank } from 'chessops/util';
import { opposite } from '../variant.ts';
import type { AbilityApplyContext, AbilityModule } from '../ability.ts';

/** #10 Comunicato in maiuscolo (Crista, alfiere): tutti i pedoni avversari retrocedono di una casa. */
export const comunicatoInMaiuscolo: AbilityModule = {
  id: 'comunicato-in-maiuscolo',
  characterId: 'crista',
  text: 'Tutti i pedoni avversari retrocedono di una casa, quando possibile.',

  targets(): string[] {
    return [];
  },

  validate(): boolean {
    return true;
  },

  apply(ctx: AbilityApplyContext): string {
    const enemy = opposite(ctx.color);
    const dir = enemy === 'white' ? 1 : -1;
    const enemyPawns = ctx.board.pawn.intersect(ctx.board[enemy]);
    let moved = 0;
    for (const square of enemyPawns) {
      const file = squareFile(square);
      const rank = squareRank(square);
      const destRank = rank - dir;
      if (destRank < 0 || destRank > 7) continue;
      const dest = file + 8 * destRank;
      if (ctx.board.occupied.has(dest)) continue;
      const piece = ctx.board.take(square);
      if (piece) {
        ctx.board.set(dest, piece);
        moved += 1;
      }
    }
    return `Comunicato in maiuscolo — ${moved} pedoni avversari retrocessi`;
  },
};
