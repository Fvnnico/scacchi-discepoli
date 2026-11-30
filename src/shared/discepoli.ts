import type { Board } from 'chessops/board';
import { castlingSide, Chess } from 'chessops/chess';
import { chessgroundDests } from 'chessops/compat';
import { makeFen, parseFen } from 'chessops/fen';
import { makeSanAndPlay } from 'chessops/san';
import type { SquareSet } from 'chessops/squareSet';
import { isNormal, ROLES } from 'chessops/types';
import { kingCastlesTo, makeUci, parseSquare, parseUci, squareFile, squareRank } from 'chessops/util';
import { ABILITIES } from './abilities/index.ts';
import { banEvasionPaths } from './abilities/ban-evasion.ts';
import type { Action, AbilityId, AbilityPayload, DiscepoliExtraState, PlayerAbilityState } from './discepoli-types.ts';
import { initialExtraState, MAX_DRAWS_PER_PLAYER } from './discepoli-types.ts';
import type { Color, Outcome, Played, Position, Variant } from './variant.ts';
import { opposite } from './variant.ts';

/** Abilità che trasformano o avanzano pezzi senza catturarli: non vanno registrate in capturedOwn. */
const TRANSFORM_ABILITIES = new Set<AbilityId>(['degradazione', 'rivolta', 'rivolta-eco']);

const syncCastlingRights = (before: Board, after: Board, rights: SquareSet): SquareSet => {
  let next = rights;
  const wKingSq = parseSquare('e1')!;
  const bKingSq = parseSquare('e8')!;
  const wRooks = [parseSquare('a1')!, parseSquare('h1')!] as const;
  const bRooks = [parseSquare('a8')!, parseSquare('h8')!] as const;
  if (!after.king.intersect(after.white).has(wKingSq)) {
    next = next.without(wRooks[0]).without(wRooks[1]);
  } else {
    for (const sq of wRooks) {
      if (before.rook.intersect(before.white).has(sq) && !after.rook.intersect(after.white).has(sq)) {
        next = next.without(sq);
      }
    }
  }
  if (!after.king.intersect(after.black).has(bKingSq)) {
    next = next.without(bRooks[0]).without(bRooks[1]);
  } else {
    for (const sq of bRooks) {
      if (before.rook.intersect(before.black).has(sq) && !after.rook.intersect(after.black).has(sq)) {
        next = next.without(sq);
      }
    }
  }
  return next;
};

const cloneAbilityState = (state: PlayerAbilityState): PlayerAbilityState => ({
  chosen: [...state.chosen],
  hand: [...state.hand],
  drawsUsed: state.drawsUsed,
  lastDrawn: state.lastDrawn,
});

const cloneExtra = (extra: DiscepoliExtraState): DiscepoliExtraState => ({
  abilities: {
    white: cloneAbilityState(extra.abilities.white),
    black: cloneAbilityState(extra.abilities.black),
  },
  capturedOwn: { white: [...extra.capturedOwn.white], black: [...extra.capturedOwn.black] },
});

/** Confronta il materiale di ciascun colore prima/dopo una mutazione e registra le catture proprie. */
const recordCapturedOwn = (before: Board, after: Board, extra: DiscepoliExtraState, promotedBy?: Color): void => {
  for (const color of ['white', 'black'] as const) {
    for (const role of ROLES) {
      let lost = before[color].intersect(before[role]).size() - after[color].intersect(after[role]).size();
      // Un pedone che promuove non è stato catturato: sparisce dalla scacchiera ma non va in capturedOwn.
      if (role === 'pawn' && promotedBy === color && lost > 0) lost -= 1;
      for (let i = 0; i < lost; i += 1) extra.capturedOwn[color].push(role);
    }
  }
};

class DiscepoliPosition implements Position {
  private readonly pos: Chess;
  private readonly extraState: DiscepoliExtraState;
  private readonly lenientHands: boolean;

  constructor(pos: Chess, extraState: DiscepoliExtraState, lenientHands = false) {
    this.pos = pos;
    this.extraState = extraState;
    this.lenientHands = lenientHands;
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

  get extra(): DiscepoliExtraState {
    return this.extraState;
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
    const beforeBoard = this.pos.board;
    const next = this.pos.clone();
    const san = makeSanAndPlay(next, move);
    const extraDraft = cloneExtra(this.extraState);
    recordCapturedOwn(beforeBoard, next.board, extraDraft, isPawn && parsed.promotion ? this.pos.turn : undefined);
    return { position: new DiscepoliPosition(next, extraDraft, this.lenientHands), uci: makeUci(move), san, capture };
  }

  playAction(action: Action): Played | null {
    if (action.kind === 'move') return this.play(action.uci);
    return this.applyAbility(action.id, action.payload);
  }

  abilityTargets(id: AbilityId): string[] {
    const module = ABILITIES[id];
    if (!module) return [];
    const color = this.turn;
    const state = this.extraState.abilities[color];
    if (!state.hand.includes(id)) return [];
    const raw = module.targets({ board: this.pos.board, extra: this.extraState, color });
    if (module.targetKind === 'square' || id === 'al-patibolo' || id === 'manda-la-mappa') {
      return raw.filter((square) => this.applyAbility(id, { type: 'square', square }) !== null);
    }
    if (module.targetKind === 'file') {
      return raw.filter((file) => this.applyAbility(id, { type: 'file', file }) !== null);
    }
    if (id === 'ban-evasion') {
      const paths = banEvasionPaths(this.fen, color);
      return raw.filter((square) =>
        paths.some(
          ([origin, mid, final]) =>
            final === square && this.applyAbility(id, { type: 'squares', squares: [origin, mid, final] }) !== null,
        ),
      );
    }
    return raw;
  }

  abilityAvailable(id: AbilityId): boolean {
    const color = this.turn;
    const state = this.extraState.abilities[color];
    if (!state.hand.includes(id)) return false;
    if (!ABILITIES[id]) return false;
    return this.applyAbility(id, { type: 'none' }) !== null;
  }

  abilityPreview(): Partial<Record<AbilityId, number>> {
    const color = this.turn;
    const state = this.extraState.abilities[color];
    const result: Partial<Record<AbilityId, number>> = {};
    for (const id of new Set(state.hand)) {
      const module = ABILITIES[id];
      if (!module?.previewCount) continue;
      result[id] = module.previewCount({ board: this.pos.board, extra: this.extraState, color });
    }
    return result;
  }

  withChosenAbilities(color: Color, abilities: AbilityId[]): Position {
    const unique = [...new Set(abilities)].filter((id): id is AbilityId => id in ABILITIES).slice(0, 3);
    const extraDraft = cloneExtra(this.extraState);
    extraDraft.abilities[color] = { chosen: unique, hand: [...unique], drawsUsed: 0, lastDrawn: null };
    return new DiscepoliPosition(this.pos, extraDraft, this.lenientHands);
  }

  /** Pesca una carta abilità per `color` (scacco dato); null se ha già esaurito le pescate. */
  drawCard(color: Color, id: AbilityId): Position | null {
    const state = this.extraState.abilities[color];
    if (state.drawsUsed >= MAX_DRAWS_PER_PLAYER) return null;
    const extraDraft = cloneExtra(this.extraState);
    extraDraft.abilities[color].hand.push(id);
    extraDraft.abilities[color].drawsUsed += 1;
    extraDraft.abilities[color].lastDrawn = id;
    return new DiscepoliPosition(this.pos, extraDraft, this.lenientHands);
  }

  grantCard(color: Color, id: AbilityId): Position {
    const extraDraft = cloneExtra(this.extraState);
    extraDraft.abilities[color].hand.push(id);
    return new DiscepoliPosition(this.pos, extraDraft, this.lenientHands);
  }

  withLenientHands(): Position {
    return new DiscepoliPosition(this.pos, this.extraState, true);
  }

  withAuthoritativeHands(
    hands: Partial<Record<Color, { hand?: AbilityId[]; drawsUsed?: number; lastDrawn?: AbilityId | null }>>,
  ): Position {
    const extraDraft = cloneExtra(this.extraState);
    for (const side of ['white', 'black'] as const) {
      const patch = hands[side];
      if (!patch) continue;
      if (patch.hand) extraDraft.abilities[side].hand = [...patch.hand];
      if (patch.drawsUsed !== undefined) extraDraft.abilities[side].drawsUsed = patch.drawsUsed;
      if (patch.lastDrawn !== undefined) extraDraft.abilities[side].lastDrawn = patch.lastDrawn;
    }
    return new DiscepoliPosition(this.pos, extraDraft, this.lenientHands);
  }

  private applyAbility(id: AbilityId, payload: AbilityPayload): Played | null {
    const color = this.turn;
    const state = this.extraState.abilities[color];
    const handIndex = state.hand.indexOf(id);
    if (handIndex === -1 && !this.lenientHands) return null;
    const module = ABILITIES[id];
    if (!module) return null;
    const queryCtx = { board: this.pos.board, extra: this.extraState, color };
    if (!module.validate(queryCtx, payload)) return null;

    const setup = this.pos.toSetup();
    const extraDraft = cloneExtra(this.extraState);
    if (handIndex !== -1) extraDraft.abilities[color].hand.splice(handIndex, 1);
    const label = module.apply({ board: setup.board, extra: extraDraft, color }, payload);
    if (!TRANSFORM_ABILITIES.has(id)) {
      recordCapturedOwn(this.pos.board, setup.board, extraDraft);
    }
    setup.castlingRights = syncCastlingRights(this.pos.board, setup.board, setup.castlingRights);

    setup.epSquare = undefined;
    setup.halfmoves = 0;
    if (color === 'black') setup.fullmoves += 1;
    setup.turn = opposite(color);

    const result = Chess.fromSetup(setup);
    if (result.isErr) return null;
    // Vietato lo stallo collaterale: un'abilità non può lasciare l'avversario senza
    // mosse legali e senza scacco, altrimenti chi sta perdendo potrebbe forzare la patta.
    if (!result.value.isCheck() && result.value.isStalemate()) return null;
    return {
      position: new DiscepoliPosition(result.value, extraDraft, this.lenientHands),
      uci: '--',
      san: '--',
      capture: false,
      label,
    };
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

export const discepoli: Variant = {
  id: 'discepoli',
  initial: () => new DiscepoliPosition(Chess.default(), initialExtraState()),
};

/** Posizione Discepoli da FEN, per test. Null se il FEN non è valido. */
export const discepoliFromFen = (fen: string, extra?: DiscepoliExtraState): Position | null => {
  const setup = parseFen(fen);
  if (setup.isErr) return null;
  const chess = Chess.fromSetup(setup.value);
  if (chess.isErr) return null;
  return new DiscepoliPosition(chess.value, extra ?? initialExtraState());
};
