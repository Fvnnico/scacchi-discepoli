import { castlingSide, Chess } from 'chessops/chess';
import { chessgroundDests } from 'chessops/compat';
import { parseFen, makeFen } from 'chessops/fen';
import { makeSanAndPlay } from 'chessops/san';
import { isNormal } from 'chessops/types';
import { kingCastlesTo, makeUci, parseSquare, parseUci, squareFile, squareRank } from 'chessops/util';
import type { Color, Outcome, Played, Position, Variant } from './variant.ts';

class ClassicPosition implements Position {
  private readonly pos: Chess;

  constructor(pos: Chess) {
    this.pos = pos;
  }

  get turn(): Color {
    return this.pos.turn;
  }

  get fen(): string {
    return makeFen(this.pos.toSetup());
  }

  get halfmoves(): number {
    return this.pos.halfmoves;
  }

  get isCheck(): boolean {
    return this.pos.isCheck();
  }

  get key(): string {
    return this.fen.split(' ').slice(0, 4).join(' ');
  }

  dests(): Map<string, string[]> {
    return chessgroundDests(this.pos);
  }

  promotes(from: string, to: string): boolean {
    const origin = parseSquare(from);
    const target = parseSquare(to);
    if (origin === undefined || target === undefined) return false;
    const rank = squareRank(target);
    return this.pos.board.pawn.has(origin) && (rank === 0 || rank === 7);
  }

  play(uci: string): Played | null {
    const parsed = parseUci(uci);
    if (!parsed || !isNormal(parsed) || !this.pos.isLegal(parsed)) return null;
    const side = castlingSide(this.pos, parsed);
    const move = side ? { from: parsed.from, to: kingCastlesTo(this.pos.turn, side) } : parsed;
    const isPawn = this.pos.board.pawn.has(move.from);
    const capture =
      (!side && this.pos.board.occupied.has(move.to)) || (isPawn && squareFile(move.from) !== squareFile(move.to));
    const next = this.pos.clone();
    const san = makeSanAndPlay(next, move);
    return { position: new ClassicPosition(next), uci: makeUci(move), san, capture };
  }

  outcome(): Outcome | null {
    const outcome = this.pos.outcome();
    if (!outcome) return null;
    if (outcome.winner) return { winner: outcome.winner, reason: 'checkmate' };
    return { winner: null, reason: this.pos.isStalemate() ? 'stalemate' : 'insufficient' };
  }

  canWin(color: Color): boolean {
    return !this.pos.hasInsufficientMaterial(color);
  }
}

export const classic: Variant = {
  id: 'classic',
  initial: () => new ClassicPosition(Chess.default()),
};

/** Posizione classica da FEN, per test e per il gioco locale. Null se il FEN non è valido. */
export const classicFromFen = (fen: string): Position | null => {
  const setup = parseFen(fen);
  if (setup.isErr) return null;
  const chess = Chess.fromSetup(setup.value);
  if (chess.isErr) return null;
  return new ClassicPosition(chess.value);
};
