import { makeSquare, squareFile, squareRank } from 'chessops/util';
import type { Board } from 'chessops/board';
import { isZenCorner } from '../geometry.ts';
import { opposite } from '../variant.ts';
import type { Color } from '../variant.ts';
import type { AbilityApplyContext, AbilityModule, AbilityQueryContext } from '../ability.ts';

const DIRECTIONS: Array<[number, number]> = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

/** Pedoni avversari colpiti: il primo pezzo incontrato da una tua donna in ognuna delle 8 direzioni, se è un pedone avversario. */
export const raggioVictims = (board: Board, color: Color): number[] => {
  const enemy = opposite(color);
  const victims = new Set<number>();
  for (const queen of board.queen.intersect(board[color])) {
    for (const [df, dr] of DIRECTIONS) {
      let f = squareFile(queen) + df;
      let r = squareRank(queen) + dr;
      while (f >= 0 && f <= 7 && r >= 0 && r <= 7) {
        const sq = f + 8 * r;
        const piece = board.get(sq);
        if (piece) {
          if (piece.color === enemy && piece.role === 'pawn' && !isZenCorner(makeSquare(sq))) victims.add(sq);
          break;
        }
        f += df;
        r += dr;
      }
    }
  }
  return [...victims];
};

/** Pippo (Donna) — 2ª abilità. Raggio di Pippo: la donna elimina il primo pedone avversario visibile in ognuna delle 8 direzioni. */
export const raggioDiPippo: AbilityModule = {
  id: 'raggio-di-pippo',
  characterId: 'pippo',
  text: 'La tua donna elimina il primo pezzo che incontra in ognuna delle 8 direzioni, ma solo se è un pedone avversario.',

  targets(): string[] {
    return [];
  },

  validate(ctx: AbilityQueryContext): boolean {
    return raggioVictims(ctx.board, ctx.color).length > 0;
  },

  apply(ctx: AbilityApplyContext): string {
    const victims = raggioVictims(ctx.board, ctx.color);
    for (const sq of victims) ctx.board.take(sq);
    return `Raggio di Pippo — ${victims.length} pedoni eliminati`;
  },

  previewCount(ctx: AbilityQueryContext): number {
    return raggioVictims(ctx.board, ctx.color).length;
  },
};
