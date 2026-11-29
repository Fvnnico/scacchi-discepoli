import { makeSquare, squareFile, squareRank } from 'chessops/util';
import { isZenCorner } from '../geometry.ts';
import { opposite } from '../variant.ts';
import type { AbilityApplyContext, AbilityModule } from '../ability.ts';

/**
 * #3 Fuori dai piedi! (Pippo, donna): spinge ogni pezzo avversario adiacente
 * alla tua donna di una casa più lontano da essa. Nessun bersaglio scelto dal
 * giocatore: calcolata interamente dalla posizione della donna.
 */
export const fuoriDaiPiedi: AbilityModule = {
  id: 'fuori-dai-piedi',
  characterId: 'pippo',
  text: 'Spinge ogni pezzo avversario adiacente alla tua donna di una casa più lontano.',

  targets(): string[] {
    return [];
  },

  validate(): boolean {
    return true;
  },

  apply(ctx): string {
    const queenSq = ctx.board.queen.intersect(ctx.board[ctx.color]).singleSquare();
    if (queenSq === undefined) return 'Fuori dai piedi! — nessuna donna in campo, nessun effetto';
    const enemy = opposite(ctx.color);
    const qFile = squareFile(queenSq);
    const qRank = squareRank(queenSq);

    // Calcola tutte le destinazioni sulla base della board PRIMA della spinta,
    // per evitare effetti a cascata tra pezzi spinti nello stesso turno.
    const moves: { from: number; to: number }[] = [];
    for (let df = -1; df <= 1; df += 1) {
      for (let dr = -1; dr <= 1; dr += 1) {
        if (df === 0 && dr === 0) continue;
        const file = qFile + df;
        const rank = qRank + dr;
        if (file < 0 || file > 7 || rank < 0 || rank > 7) continue;
        const from = file + 8 * rank;
        const piece = ctx.board.get(from);
        if (!piece || piece.color !== enemy) continue;
        const destFile = file + df;
        const destRank = rank + dr;
        if (destFile < 0 || destFile > 7 || destRank < 0 || destRank > 7) continue;
        const to = destFile + 8 * destRank;
        if (ctx.board.occupied.has(to)) continue;
        if (isZenCorner(makeSquare(to))) continue;
        if (piece.role === 'pawn' && (destRank === 0 || destRank === 7)) continue;
        moves.push({ from, to });
      }
    }
    for (const { from, to } of moves) {
      const piece = ctx.board.take(from);
      if (piece) ctx.board.set(to, piece);
    }
    return `Fuori dai piedi! — ${moves.length} pezzi avversari respinti`;
  },
};
