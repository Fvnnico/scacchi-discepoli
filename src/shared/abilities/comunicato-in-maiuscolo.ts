import { squareFile, squareRank } from 'chessops/util';
import type { Board } from 'chessops/board';
import type { Color } from '../variant.ts';
import type { AbilityApplyContext, AbilityModule, AbilityQueryContext } from '../ability.ts';
import type { AbilityPayload } from '../discepoli-types.ts';

const DIAGONALS = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

/** Il primo pezzo incontrato da ogni tuo alfiere in ogni diagonale, se è un pedone avversario. */
const victims = (board: Board, color: Color): number[] => {
  const out = new Set<number>();
  for (const bishop of board.bishop.intersect(board[color])) {
    for (const [df, dr] of DIAGONALS) {
      for (let f = squareFile(bishop) + df, r = squareRank(bishop) + dr; f >= 0 && f <= 7 && r >= 0 && r <= 7; f += df, r += dr) {
        const square = f + 8 * r;
        const piece = board.get(square);
        if (!piece) continue;
        if (piece.color !== color && piece.role === 'pawn') out.add(square);
        break;
      }
    }
  }
  return [...out];
};

/** #10 Comunicato in maiuscolo (Crista, alfiere): ogni tuo alfiere elimina il primo pedone avversario sulle sue diagonali. */
export const comunicatoInMaiuscolo: AbilityModule = {
  id: 'comunicato-in-maiuscolo',
  characterId: 'crista',
  text: 'Ogni tuo alfiere elimina il primo pedone avversario che incontra sulle sue diagonali.',

  targets(): string[] {
    return [];
  },

  validate(ctx: AbilityQueryContext, payload: AbilityPayload): boolean {
    return payload.type === 'none' && victims(ctx.board, ctx.color).length > 0;
  },

  apply(ctx: AbilityApplyContext): string {
    const removed = victims(ctx.board, ctx.color);
    for (const square of removed) ctx.board.take(square);
    return `Comunicato in maiuscolo — ${removed.length} pedon${removed.length === 1 ? 'e eliminato' : 'i eliminati'}`;
  },

  previewCount(ctx: AbilityQueryContext): number {
    return victims(ctx.board, ctx.color).length;
  },
};
