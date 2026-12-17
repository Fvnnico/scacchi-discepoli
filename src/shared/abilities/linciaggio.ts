import { attacks } from 'chessops/attacks';
import type { Board } from 'chessops/board';
import { makeSquare, parseSquare, squareFile, squareRank } from 'chessops/util';
import { isZenCorner } from '../geometry.ts';
import { opposite } from '../variant.ts';
import type { Color } from '../variant.ts';
import type { AbilityApplyContext, AbilityModule, AbilityQueryContext } from '../ability.ts';
import type { AbilityPayload } from '../discepoli-types.ts';

const isDefended = (board: Board, square: number, by: Color): boolean =>
  [...board[by]].some((from) => from !== square && attacks(board.get(from)!, from, board.occupied).has(square));

/** Per ogni tuo pedone: i pezzi avversari non difesi (non re, non ZEN) sulla stessa traversa nelle colonne accanto. */
const pairs = (ctx: AbilityQueryContext): Array<[string, string]> => {
  const out: Array<[string, string]> = [];
  const enemy = opposite(ctx.color);
  for (const pawn of ctx.board.pawn.intersect(ctx.board[ctx.color])) {
    for (const df of [-1, 1]) {
      const file = squareFile(pawn) + df;
      if (file < 0 || file > 7) continue;
      const sq = file + 8 * squareRank(pawn);
      const piece = ctx.board.get(sq);
      const name = makeSquare(sq);
      if (piece && piece.color === enemy && piece.role !== 'king' && !isZenCorner(name) && !isDefended(ctx.board, sq, enemy)) {
        out.push([makeSquare(pawn), name]);
      }
    }
  }
  return out;
};

const orient = (ctx: AbilityQueryContext, payload: AbilityPayload): [string, string] | null => {
  if (payload.type !== 'squarePair') return null;
  const all = pairs(ctx);
  if (all.some(([p, v]) => p === payload.a && v === payload.b)) return [payload.a, payload.b];
  if (all.some(([p, v]) => p === payload.b && v === payload.a)) return [payload.b, payload.a];
  return null;
};

/** Discepolo/Inserviente (Pedone) — 2ª abilità. Linciaggio: un tuo pedone cattura di lato un pezzo avversario non difeso sulla stessa traversa. */
export const linciaggio: AbilityModule = {
  id: 'linciaggio',
  characterId: 'discepolo',
  text: 'Un tuo pedone cattura di lato un pezzo avversario non difeso (non il re) accanto a lui sulla stessa traversa, e ne prende il posto.',

  /** I pedoni con una vittima laterale e le vittime stesse (si sceglie pedone e vittima). */
  targets(ctx: AbilityQueryContext): string[] {
    return [...new Set(pairs(ctx).flat())];
  },

  validate(ctx: AbilityQueryContext, payload: AbilityPayload): boolean {
    return orient(ctx, payload) !== null;
  },

  apply(ctx: AbilityApplyContext, payload: AbilityPayload): string {
    const pair = orient(ctx, payload);
    if (!pair) throw new Error('payload non valido per linciaggio');
    const [pawn, victim] = pair;
    ctx.board.take(parseSquare(victim)!);
    const piece = ctx.board.take(parseSquare(pawn)!)!;
    ctx.board.set(parseSquare(victim)!, piece);
    return `Linciaggio — pedone ${pawn} cattura ${victim}`;
  },
};
