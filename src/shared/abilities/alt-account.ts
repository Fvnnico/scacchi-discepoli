import { makeSquare, parseSquare } from 'chessops/util';
import { isZenCorner } from '../geometry.ts';
import type { AbilityApplyContext, AbilityModule, AbilityQueryContext } from '../ability.ts';
import type { AbilityPayload } from '../discepoli-types.ts';

const knights = (ctx: AbilityQueryContext, own: boolean): string[] => {
  const side = own ? ctx.board[ctx.color] : ctx.board.occupied.diff(ctx.board[ctx.color]);
  return [...ctx.board.knight.intersect(side)].map(makeSquare).filter((sq) => !isZenCorner(sq));
};

/** Ordina la coppia: [mio cavallo, cavallo avversario], o null se la coppia non è fatta così. */
const orient = (ctx: AbilityQueryContext, payload: AbilityPayload): [string, string] | null => {
  if (payload.type !== 'squarePair') return null;
  const mine = knights(ctx, true);
  const theirs = knights(ctx, false);
  if (mine.includes(payload.a) && theirs.includes(payload.b)) return [payload.a, payload.b];
  if (mine.includes(payload.b) && theirs.includes(payload.a)) return [payload.b, payload.a];
  return null;
};

/** Vnder (Cavallo) — 2ª abilità. Alt account: un tuo cavallo scambia di posto con un cavallo avversario. */
export const altAccount: AbilityModule = {
  id: 'alt-account',
  characterId: 'vnder',
  text: 'Un tuo cavallo scambia di posto con un cavallo avversario.',

  /** Tutti i cavalli (miei e avversari): si sceglie una coppia mio/avversario. */
  targets(ctx: AbilityQueryContext): string[] {
    const mine = knights(ctx, true);
    const theirs = knights(ctx, false);
    return mine.length > 0 && theirs.length > 0 ? [...mine, ...theirs] : [];
  },

  validate(ctx: AbilityQueryContext, payload: AbilityPayload): boolean {
    return orient(ctx, payload) !== null;
  },

  apply(ctx: AbilityApplyContext, payload: AbilityPayload): string {
    const pair = orient(ctx, payload);
    if (!pair) throw new Error('payload non valido per alt-account');
    const [mine, theirs] = pair;
    const a = parseSquare(mine)!;
    const b = parseSquare(theirs)!;
    const pieceA = ctx.board.take(a)!;
    const pieceB = ctx.board.take(b)!;
    ctx.board.set(b, pieceA);
    ctx.board.set(a, pieceB);
    return `Alt account — cavalli scambiati ${mine} / ${theirs}`;
  },
};
