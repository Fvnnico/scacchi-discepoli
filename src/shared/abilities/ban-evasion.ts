import { parseFen } from 'chessops/fen';
import { makeSquare, parseSquare, squareFile, squareRank } from 'chessops/util';
import type { Board } from 'chessops/board';
import { isZenCorner } from '../geometry.ts';
import type { Color } from '../variant.ts';
import type { AbilityApplyContext, AbilityModule, AbilityQueryContext } from '../ability.ts';
import type { AbilityPayload } from '../discepoli-types.ts';

const KNIGHT_DELTAS: Array<[number, number]> = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2],
];

const knightJumps = (square: number): number[] => {
  const file = squareFile(square);
  const rank = squareRank(square);
  const out: number[] = [];
  for (const [df, dr] of KNIGHT_DELTAS) {
    const f = file + df;
    const r = rank + dr;
    if (f < 0 || f > 7 || r < 0 || r > 7) continue;
    out.push(f + 8 * r);
  }
  return out;
};

/**
 * Le sequenze [origine, intermedia, finale] valide: primo salto su casa libera, il secondo può catturare
 * solo un pedone, e il cavallo non può fermarsi su una casa da cui dà scacco al re avversario
 * (niente matto/forchetta sul re diretta: serve ancora una mossa per concretizzare).
 */
const doubleJumpsFrom = (board: Board, color: Color, origin: number): Array<[number, number, number]> => {
  const out: Array<[number, number, number]> = [];
  for (const mid of knightJumps(origin)) {
    if (board.occupied.has(mid)) continue;
    for (const final of knightJumps(mid)) {
      const piece = board.get(final);
      if (piece?.color === color) continue;
      if (piece && isZenCorner(makeSquare(final))) continue;
      if (piece && piece.role !== 'pawn') continue;
      if (knightJumps(final).some((s) => board.get(s)?.role === 'king' && board.get(s)?.color !== color)) continue;
      out.push([origin, mid, final]);
    }
  }
  return out;
};

const ownKnights = (ctx: AbilityQueryContext): number[] => [...ctx.board.knight.intersect(ctx.board[ctx.color])];

const parseTriple = (payload: AbilityPayload): [number, number, number] | null => {
  if (payload.type !== 'squares' || payload.squares.length !== 3) return null;
  const squares = payload.squares.map(parseSquare);
  if (squares.some((s) => s === undefined)) return null;
  return squares as [number, number, number];
};

/** Tutte le terne [origine, intermedia, finale] candidate per un colore dato il FEN. */
export const banEvasionPaths = (fen: string, color: Color): Array<[string, string, string]> => {
  const parsed = parseFen(fen);
  if (parsed.isErr) return [];
  const board = parsed.value.board;
  const out: Array<[string, string, string]> = [];
  for (const knight of board.knight.intersect(board[color])) {
    for (const [origin, mid, final] of doubleJumpsFrom(board, color, knight)) {
      out.push([makeSquare(origin), makeSquare(mid), makeSquare(final)]);
    }
  }
  return out;
};

/** #13 Ban evasion (Vnder, Cavallo): il cavallo fa due salti nello stesso turno, cattura solo un pedone con il secondo (mai con scacco). */
export const banEvasion: AbilityModule = {
  id: 'ban-evasion',
  characterId: 'vnder',
  text: 'Un tuo cavallo fa due salti nello stesso turno: il primo su casa libera, il secondo può catturare solo un pedone e non può dare scacco.',

  targets(ctx: AbilityQueryContext): string[] {
    const set = new Set<string>();
    for (const knight of ownKnights(ctx)) {
      for (const [, , final] of doubleJumpsFrom(ctx.board, ctx.color, knight)) set.add(makeSquare(final));
    }
    return [...set];
  },

  validate(ctx: AbilityQueryContext, payload: AbilityPayload): boolean {
    const triple = parseTriple(payload);
    if (!triple) return false;
    const [origin, mid, final] = triple;
    if (!ctx.board.knight.intersect(ctx.board[ctx.color]).has(origin)) return false;
    return doubleJumpsFrom(ctx.board, ctx.color, origin).some(([, m, f]) => m === mid && f === final);
  },

  apply(ctx: AbilityApplyContext, payload: AbilityPayload): string {
    const triple = parseTriple(payload);
    if (!triple) throw new Error('payload non valido per ban-evasion');
    const [origin, , final] = triple;
    ctx.board.take(final);
    const piece = ctx.board.take(origin)!;
    ctx.board.set(final, piece);
    return `Ban evasion — doppio salto su ${makeSquare(final)}`;
  },
};
