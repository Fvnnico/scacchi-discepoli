import { makeSquare, parseSquare } from 'chessops/util';
import { isZenCorner, neighbors } from '../geometry.ts';
import type { AbilityApplyContext, AbilityModule, AbilityQueryContext } from '../ability.ts';
import type { AbilityPayload } from '../discepoli-types.ts';

const orthogonal = (from: string, to: string): boolean => {
  const a = parseSquare(from)!;
  const b = parseSquare(to)!;
  return Math.abs((a & 7) - (b & 7)) + Math.abs((a >> 3) - (b >> 3)) === 1;
};

const bishops = (ctx: AbilityQueryContext): string[] =>
  [...ctx.board.bishop.intersect(ctx.board[ctx.color])].map(makeSquare).filter((sq) => !isZenCorner(sq));

/** Case ortogonali adiacenti libere o con un pezzo avversario catturabile (né re né donna). */
const stepsFrom = (ctx: AbilityQueryContext, from: string): string[] =>
  neighbors(from).filter((n) => {
    if (!orthogonal(from, n) || isZenCorner(n)) return false;
    const piece = ctx.board.get(parseSquare(n)!);
    return !piece || (piece.color !== ctx.color && piece.role !== 'king' && piece.role !== 'queen');
  });

/** Crista (Alfiere) — 2ª abilità. Cambio di colore: un tuo alfiere fa un passo ortogonale (anche catturando) e passa al colore di case opposto. */
export const cambioDiColore: AbilityModule = {
  id: 'cambio-di-colore',
  characterId: 'crista',
  text: 'Un tuo alfiere fa un passo in orizzontale o verticale, anche catturando (non re né donna): cambia così colore di case.',

  /** Gli alfieri più le case dove possono andare (la prima scelta è l'alfiere, la seconda la casa). */
  targets(ctx: AbilityQueryContext): string[] {
    const out = new Set<string>();
    for (const bishop of bishops(ctx)) {
      const steps = stepsFrom(ctx, bishop);
      if (steps.length === 0) continue;
      out.add(bishop);
      for (const step of steps) out.add(step);
    }
    return [...out];
  },

  validate(ctx: AbilityQueryContext, payload: AbilityPayload): boolean {
    if (payload.type !== 'squarePair') return false;
    return bishops(ctx).includes(payload.a) && stepsFrom(ctx, payload.a).includes(payload.b);
  },

  apply(ctx: AbilityApplyContext, payload: AbilityPayload): string {
    if (payload.type !== 'squarePair') throw new Error('payload non valido per cambio-di-colore');
    const piece = ctx.board.take(parseSquare(payload.a)!)!;
    ctx.board.set(parseSquare(payload.b)!, piece);
    return `Cambio di colore — alfiere ${payload.a} → ${payload.b}`;
  },
};
