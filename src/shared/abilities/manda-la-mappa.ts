import { makeSquare, parseSquare } from 'chessops/util';
import type { Board } from 'chessops/board';
import { isZenCorner, straightRays } from '../geometry.ts';
import type { Color } from '../variant.ts';
import type { AbilityApplyContext, AbilityModule, AbilityQueryContext } from '../ability.ts';
import type { AbilityPayload } from '../discepoli-types.ts';

/**
 * Case raggiungibili da `square` lungo una traiettoria in linea retta, attraversando
 * al massimo un pezzo intermedio (proprio o avversario, "come fossero aria"). La casa
 * finale deve essere libera o contenere un pezzo avversario da catturare; una cattura
 * su un angolo ZEN non è permessa (ma attraversarlo senza catturarlo sì).
 */
const reachableSquares = (board: Board, color: Color, square: number): string[] => {
  const out: string[] = [];
  for (const ray of straightRays(makeSquare(square))) {
    let pierced = 0;
    for (const raw of ray) {
      const sq = parseSquare(raw)!;
      const piece = board.get(sq);
      if (!piece) {
        if (pierced <= 1) out.push(raw);
        continue;
      }
      if (piece.color === color) {
        if (pierced >= 1) break;
        pierced += 1;
        continue;
      }
      // pezzo avversario
      if (isZenCorner(raw)) {
        if (pierced >= 1) break;
        pierced += 1;
        continue;
      }
      if (pierced <= 1) out.push(raw);
      break;
    }
  }
  return out;
};

const ownRooks = (ctx: AbilityQueryContext): number[] => [...ctx.board.rook.intersect(ctx.board[ctx.color])];

/** #6 Manda la mappa (Deso, Torre): la torre muove attraversando al massimo un pezzo intermedio. */
export const mandaLaMappa: AbilityModule = {
  id: 'manda-la-mappa',
  characterId: 'deso',
  text: 'Una tua torre muove in linea retta attraversando al massimo un pezzo intermedio, come fosse aria.',

  targets(ctx: AbilityQueryContext): string[] {
    const set = new Set<string>();
    for (const rook of ownRooks(ctx)) {
      for (const square of reachableSquares(ctx.board, ctx.color, rook)) set.add(square);
    }
    return [...set];
  },

  validate(ctx: AbilityQueryContext, payload: AbilityPayload): boolean {
    if (payload.type !== 'square') return false;
    const dest = parseSquare(payload.square);
    if (dest === undefined) return false;
    return ownRooks(ctx).some((rook) => reachableSquares(ctx.board, ctx.color, rook).includes(payload.square));
  },

  apply(ctx: AbilityApplyContext, payload: AbilityPayload): string {
    if (payload.type !== 'square') throw new Error('payload non valido per manda-la-mappa');
    const dest = parseSquare(payload.square)!;
    const rook = ownRooks(ctx).find((square) => reachableSquares(ctx.board, ctx.color, square).includes(payload.square))!;
    ctx.board.take(dest);
    const piece = ctx.board.take(rook)!;
    ctx.board.set(dest, piece);
    return `Manda la mappa — torre su ${payload.square}`;
  },
};
