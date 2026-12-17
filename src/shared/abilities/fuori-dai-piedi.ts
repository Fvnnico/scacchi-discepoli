import { makeSquare, squareFile, squareRank } from 'chessops/util';
import { isZenCorner } from '../geometry.ts';
import { opposite } from '../variant.ts';
import type { AbilityApplyContext, AbilityModule } from '../ability.ts';

/**
 * #3 Fuori dai piedi! (Pippo, donna): in ognuna delle 8 direzioni il primo pezzo
 * avversario entro 2 case dalla donna arretra di una casa; se non può (bordo, casa
 * occupata, angolo ZEN, pedone verso la 1ª/8ª traversa) viene eliminato. Mai il re.
 * Nessun bersaglio scelto dal giocatore: calcolata interamente dalla posizione della donna.
 */
export const fuoriDaiPiedi: AbilityModule = {
  id: 'fuori-dai-piedi',
  characterId: 'pippo',
  text: 'In ogni direzione, il primo pezzo avversario entro 2 case dalla tua donna arretra di una casa; se non ha spazio viene eliminato. Mai il re.',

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
    const moves: { from: number; to: number | null }[] = [];
    for (let df = -1; df <= 1; df += 1) {
      for (let dr = -1; dr <= 1; dr += 1) {
        if (df === 0 && dr === 0) continue;
        for (const dist of [1, 2]) {
          const file = qFile + df * dist;
          const rank = qRank + dr * dist;
          if (file < 0 || file > 7 || rank < 0 || rank > 7) break;
          const from = file + 8 * rank;
          const piece = ctx.board.get(from);
          if (!piece) continue;
          if (piece.color !== enemy || piece.role === 'king' || isZenCorner(makeSquare(from))) break;
          const destFile = file + df;
          const destRank = rank + dr;
          const to = destFile + 8 * destRank;
          const free =
            destFile >= 0 && destFile <= 7 && destRank >= 0 && destRank <= 7 &&
            !ctx.board.occupied.has(to) &&
            !isZenCorner(makeSquare(to)) &&
            !(piece.role === 'pawn' && (destRank === 0 || destRank === 7));
          moves.push({ from, to: free ? to : null });
          break;
        }
      }
    }
    const pieces = moves.map(({ from }) => ctx.board.take(from)!);
    moves.forEach(({ to }, i) => {
      if (to !== null) ctx.board.set(to, pieces[i]!);
    });
    const crushed = moves.filter(({ to }) => to === null).length;
    return `Fuori dai piedi! — ${moves.length - crushed} respinti, ${crushed} eliminati`;
  },
};
