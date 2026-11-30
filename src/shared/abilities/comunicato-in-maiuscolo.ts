import { squareFile, squareRank } from 'chessops/util';
import type { Board } from 'chessops/board';
import { opposite } from '../variant.ts';
import type { Color } from '../variant.ts';
import type { AbilityApplyContext, AbilityModule, AbilityQueryContext } from '../ability.ts';

/** Retrocede di una casa i pedoni avversari sulla board data (mutandola); ritorna quanti si sono spostati. */
const retreatEnemyPawns = (board: Board, color: Color): number => {
  const enemy = opposite(color);
  const dir = enemy === 'white' ? 1 : -1;
  const enemyPawns = board.pawn.intersect(board[enemy]);
  let moved = 0;
  for (const square of enemyPawns) {
    const file = squareFile(square);
    const rank = squareRank(square);
    const destRank = rank - dir;
    // Un pedone non può stare sulla 1ª/8ª traversa: lo salto invece di far fallire l'abilità.
    if (destRank <= 0 || destRank >= 7) continue;
    const dest = file + 8 * destRank;
    if (board.occupied.has(dest)) continue;
    const piece = board.take(square);
    if (piece) {
      board.set(dest, piece);
      moved += 1;
    }
  }
  return moved;
};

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
    const moved = retreatEnemyPawns(ctx.board, ctx.color);
    return `Comunicato in maiuscolo — ${moved} pedoni avversari retrocessi`;
  },

  previewCount(ctx: AbilityQueryContext): number {
    return retreatEnemyPawns(ctx.board.clone(), ctx.color);
  },
};
