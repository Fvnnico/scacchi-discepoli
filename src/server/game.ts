import { ABILITIES } from '../shared/abilities/index.ts';
import { decodeAction, encodeAbilityAction } from '../shared/discepoli-types.ts';
import type { AbilityId, AbilityPayload } from '../shared/discepoli-types.ts';
import { automaticOutcome } from '../shared/rules.ts';
import { getTimeControl, type TimeControl } from '../shared/timecontrols.ts';
import type { GameResult, GameView, LobbyRoom, Visibility } from '../shared/protocol.ts';
import { cleanName } from '../shared/text.ts';
import type { Color, Position, Variant } from '../shared/variant.ts';
import { opposite } from '../shared/variant.ts';
import { getVariant } from '../shared/variants.ts';

const ALL_ABILITY_IDS = Object.keys(ABILITIES) as AbilityId[];

export const ABANDON_MS = 60_000;

export interface SeatInfo {
  name: string;
  token: string;
}

interface Presence {
  connections: number;
  disconnectedAt: number | null;
}

export interface GameSnapshot {
  id: string;
  variant: string;
  theme: string;
  tcId: string;
  visibility: Visibility;
  createdAt: number;
  updatedAt: number;
  moves: string[];
  seats: Record<Color, SeatInfo | null>;
  clocks: Record<Color, number | null>;
  runningSince: number | null;
  result: GameResult | null;
  drawOffer: Color | null;
  takebackOffer: Color | null;
  rematchOfferedBy: Color | null;
  rematchId: string | null;
  rematchToken?: string | null;
}

export type ActionError = string;

const blank = <T>(): Record<Color, T | null> => ({ white: null, black: null });

export class Game {
  readonly id: string;
  readonly variantId: string;
  readonly theme: string;
  readonly tcId: string;
  readonly visibility: Visibility;
  readonly createdAt: number;
  readonly tc: TimeControl;
  readonly variant: Variant;

  updatedAt: number;
  positions: Position[];
  moves: string[] = [];
  sans: string[] = [];
  labels: (string | null)[] = [];
  seats: Record<Color, SeatInfo | null> = blank();
  clocks: Record<Color, number | null> = blank();
  /** Quando è cominciato il tempo del colore di turno; null se l'orologio è fermo. */
  runningSince: number | null = null;
  result: GameResult | null = null;
  drawOffer: Color | null = null;
  takebackOffer: Color | null = null;
  rematchOfferedBy: Color | null = null;
  rematchId: string | null = null;
  rematchToken: string | null = null;

  readonly presence: Record<Color, Presence> = {
    white: { connections: 0, disconnectedAt: null },
    black: { connections: 0, disconnectedAt: null },
  };

  constructor(params: { id: string; variantId: string; theme: string; tcId: string; visibility: Visibility; createdAt: number }) {
    const variant = getVariant(params.variantId);
    const tc = getTimeControl(params.tcId);
    if (!variant) throw new Error(`Variante sconosciuta: ${params.variantId}`);
    if (!tc) throw new Error(`Tempo sconosciuto: ${params.tcId}`);
    this.id = params.id;
    this.variantId = variant.id;
    this.theme = params.theme;
    this.tcId = tc.id;
    this.visibility = params.visibility;
    this.tc = tc;
    this.createdAt = params.createdAt;
    this.updatedAt = params.createdAt;
    this.variant = variant;
    let initial = variant.initial();
    // Fase B: ogni giocatore ha da subito tutte le abilità implementate (nessuna scelta di 3 su 7 per ora).
    const withChosenAbilities = initial.withChosenAbilities;
    if (withChosenAbilities) {
      initial = withChosenAbilities.call(initial, 'white', ALL_ABILITY_IDS);
      initial = withChosenAbilities.call(initial, 'black', ALL_ABILITY_IDS);
    }
    this.positions = [initial];
    this.clocks = { white: tc.initialMs, black: tc.initialMs };
  }

  static restore(snapshot: GameSnapshot): Game {
    const game = new Game({
      id: snapshot.id,
      variantId: snapshot.variant,
      theme: snapshot.theme,
      tcId: snapshot.tcId,
      // snapshot.visibility manca nelle partite salvate prima di questo campo.
      visibility: snapshot.visibility ?? (snapshot.variant === 'discepoli' ? 'public' : 'private'),
      createdAt: snapshot.createdAt,
    });
    for (const raw of snapshot.moves) {
      const current = game.positions[game.positions.length - 1]!;
      const action = decodeAction(raw);
      const played = action.kind === 'move' ? current.play(action.uci) : (current.playAction?.(action) ?? null);
      if (!played) throw new Error(`Azione non valida nello storico: ${raw}`);
      game.positions.push(played.position);
      game.moves.push(action.kind === 'move' ? played.uci : raw);
      game.sans.push(played.san);
      game.labels.push(played.label ?? null);
    }
    game.seats = { white: snapshot.seats.white, black: snapshot.seats.black };
    game.clocks = { white: snapshot.clocks.white, black: snapshot.clocks.black };
    game.runningSince = snapshot.runningSince;
    game.result = snapshot.result;
    game.drawOffer = snapshot.drawOffer;
    game.takebackOffer = snapshot.takebackOffer;
    game.rematchOfferedBy = snapshot.rematchOfferedBy;
    game.rematchId = snapshot.rematchId;
    game.rematchToken = snapshot.rematchToken ?? null;
    game.updatedAt = snapshot.updatedAt;
    if (game.status() !== 'playing') game.runningSince = null;
    return game;
  }

  snapshot(): GameSnapshot {
    return {
      id: this.id,
      variant: this.variantId,
      theme: this.theme,
      tcId: this.tcId,
      visibility: this.visibility,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
      moves: [...this.moves],
      seats: { white: this.seats.white, black: this.seats.black },
      clocks: { white: this.clocks.white, black: this.clocks.black },
      runningSince: this.runningSince,
      result: this.result,
      drawOffer: this.drawOffer,
      takebackOffer: this.takebackOffer,
      rematchOfferedBy: this.rematchOfferedBy,
      rematchId: this.rematchId,
      rematchToken: this.rematchToken,
    };
  }

  get position(): Position {
    return this.positions[this.positions.length - 1]!;
  }

  get turn(): Color {
    return this.position.turn;
  }

  status(): 'waiting' | 'playing' | 'ended' {
    if (this.result) return 'ended';
    return this.seats.white && this.seats.black ? 'playing' : 'waiting';
  }

  openSeat(): Color | null {
    if (this.status() !== 'waiting') return null;
    if (!this.seats.white) return 'white';
    if (!this.seats.black) return 'black';
    return null;
  }

  seatOf(token: string | null | undefined): Color | null {
    if (!token) return null;
    for (const color of ['white', 'black'] as const) {
      if (this.seats[color]?.token === token) return color;
    }
    return null;
  }

  // --- presenze ---

  attach(color: Color): void {
    this.presence[color].connections += 1;
    this.presence[color].disconnectedAt = null;
  }

  detach(color: Color, now: number): void {
    const presence = this.presence[color];
    presence.connections = Math.max(0, presence.connections - 1);
    if (presence.connections === 0) presence.disconnectedAt = now;
  }

  connected(color: Color): boolean {
    return this.presence[color].connections > 0;
  }

  // --- orologio: scorre sempre il tempo di chi deve muovere ---

  private elapsed(now: number): number {
    return this.runningSince === null ? 0 : Math.max(0, now - this.runningSince);
  }

  clockOf(color: Color, now: number): number | null {
    const base = this.clocks[color];
    if (base === null) return null;
    if (this.status() !== 'playing' || this.turn !== color) return base;
    return Math.max(0, base - this.elapsed(now));
  }

  /** Fa scadere l'orologio se serve. Vero se la partita è appena finita. */
  settle(now: number): boolean {
    if (this.status() !== 'playing') return false;
    const color = this.turn;
    const left = this.clockOf(color, now);
    if (left === null || left > 0) return false;
    this.clocks[color] = 0;
    const winner = opposite(color);
    this.finish(
      this.position.canWin(winner)
        ? { winner, reason: 'timeout' }
        : { winner: null, reason: 'timeout_insufficient' },
    );
    this.updatedAt = now;
    return true;
  }

  private finish(result: GameResult): void {
    this.result = result;
    this.runningSince = null;
    this.drawOffer = null;
    this.takebackOffer = null;
  }

  private startClockIfReady(now: number): void {
    if (this.status() === 'playing' && this.tc.initialMs !== null) this.runningSince = now;
  }

  // --- azioni ---

  join(name: string, token: string, now: number): Color | null {
    const color = this.openSeat();
    if (!color) return null;
    return this.seat(color, name, token, now);
  }

  /** Occupa un colore specifico (serve alla rivincita con i colori invertiti). */
  seat(color: Color, name: string, token: string, now: number): Color | null {
    const clean = cleanName(name);
    if (!clean || this.seats[color]) return null;
    this.seats[color] = { name: clean, token };
    this.updatedAt = now;
    this.startClockIfReady(now);
    return color;
  }

  move(color: Color, uci: string, now: number): ActionError | null {
    if (this.status() !== 'playing') return 'partita_non_attiva';
    if (this.turn !== color) return 'non_e_il_tuo_turno';
    if (this.settle(now)) return 'partita_finita';
    const played = this.position.play(uci);
    if (!played) return 'mossa_illegale';
    const spent = this.elapsed(now);
    const clock = this.clocks[color];
    if (clock !== null) this.clocks[color] = Math.max(0, clock - spent) + this.tc.incrementMs;
    this.positions.push(played.position);
    this.moves.push(played.uci);
    this.sans.push(played.san);
    this.labels.push(played.label ?? null);
    this.drawOffer = null;
    this.takebackOffer = null;
    this.updatedAt = now;
    const outcome = automaticOutcome(played.position, this.repetitions());
    if (outcome) this.finish(outcome);
    else this.runningSince = now;
    return null;
  }

  /** Usa un'abilità al posto di una mossa normale (Discepoli e varianti simili). */
  act(color: Color, id: AbilityId, payload: AbilityPayload, now: number): ActionError | null {
    if (this.status() !== 'playing') return 'partita_non_attiva';
    if (this.turn !== color) return 'non_e_il_tuo_turno';
    if (this.settle(now)) return 'partita_finita';
    if (!this.position.playAction) return 'abilita_non_disponibile';
    const played = this.position.playAction({ kind: 'ability', id, payload });
    if (!played) return 'abilita_illegale';
    const spent = this.elapsed(now);
    const clock = this.clocks[color];
    if (clock !== null) this.clocks[color] = Math.max(0, clock - spent) + this.tc.incrementMs;
    this.positions.push(played.position);
    this.moves.push(encodeAbilityAction(id, payload));
    this.sans.push(played.san);
    this.labels.push(played.label ?? null);
    this.drawOffer = null;
    this.takebackOffer = null;
    this.updatedAt = now;
    const outcome = automaticOutcome(played.position, this.repetitions());
    if (outcome) this.finish(outcome);
    else this.runningSince = now;
    return null;
  }

  private repetitions(): number {
    const key = this.position.key;
    let count = 0;
    for (const position of this.positions) if (position.key === key) count += 1;
    return count;
  }

  resign(color: Color, now: number): ActionError | null {
    if (this.status() !== 'playing') return 'partita_non_attiva';
    this.finish({ winner: opposite(color), reason: 'resign' });
    this.updatedAt = now;
    return null;
  }

  offerDraw(color: Color, now: number): ActionError | null {
    if (this.status() !== 'playing') return 'partita_non_attiva';
    this.drawOffer = color;
    this.updatedAt = now;
    return null;
  }

  answerDraw(color: Color, accept: boolean, now: number): ActionError | null {
    if (this.status() !== 'playing') return 'partita_non_attiva';
    if (!this.drawOffer || this.drawOffer === color) return 'nessuna_proposta';
    if (accept) this.finish({ winner: null, reason: 'agreed' });
    else this.drawOffer = null;
    this.updatedAt = now;
    return null;
  }

  canRequestTakeback(color: Color): boolean {
    return this.status() === 'playing' && this.moves.length >= 1 && this.turn !== color;
  }

  offerTakeback(color: Color, now: number): ActionError | null {
    if (!this.canRequestTakeback(color)) return 'annullamento_non_possibile';
    this.takebackOffer = color;
    this.updatedAt = now;
    return null;
  }

  answerTakeback(color: Color, accept: boolean, now: number): ActionError | null {
    if (this.status() !== 'playing') return 'partita_non_attiva';
    const requester = this.takebackOffer;
    if (!requester || requester === color) return 'nessuna_proposta';
    this.takebackOffer = null;
    this.updatedAt = now;
    if (!accept) return null;
    if (this.moves.length === 0) return 'annullamento_non_possibile';
    this.moves.pop();
    this.sans.pop();
    this.labels.pop();
    this.positions.pop();
    this.drawOffer = null;
    this.runningSince = now;
    return null;
  }

  claim(color: Color, now: number): ActionError | null {
    if (this.status() !== 'playing') return 'partita_non_attiva';
    if (this.connected(opposite(color))) return 'avversario_presente';
    const gone = this.presence[opposite(color)].disconnectedAt;
    if (gone === null || now - gone < ABANDON_MS) return 'troppo_presto';
    this.finish({ winner: color, reason: 'abandoned' });
    this.updatedAt = now;
    return null;
  }

  claimInMs(color: Color | null, now: number): number | null {
    if (!color || this.status() !== 'playing') return null;
    const presence = this.presence[opposite(color)];
    if (presence.connections > 0) return null;
    const since = presence.disconnectedAt;
    return since === null ? null : Math.max(0, ABANDON_MS - (now - since));
  }

  /** Riga per la lobby pubblica: va chiamato solo su partite pubbliche con stato 'waiting' o 'playing'. */
  lobbyRoom(): LobbyRoom {
    const status = this.status();
    if (status === 'ended') throw new Error('lobbyRoom: partita finita, non va mostrata in lobby');
    return {
      id: this.id,
      variant: this.variantId,
      theme: this.theme,
      tc: { id: this.tc.id, initialMs: this.tc.initialMs, incrementMs: this.tc.incrementMs },
      status,
      names: (['white', 'black'] as const).map((color) => this.seats[color]?.name).filter((name): name is string => !!name),
      plyCount: this.moves.length,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }

  viewFor(color: Color | null, now: number): GameView {
    const seat = (side: Color) =>
      this.seats[side] ? { name: this.seats[side]!.name, connected: this.connected(side) } : null;
    return {
      id: this.id,
      variant: this.variantId,
      theme: this.theme,
      tc: { id: this.tc.id, initialMs: this.tc.initialMs, incrementMs: this.tc.incrementMs },
      visibility: this.visibility,
      status: this.status(),
      seats: { white: seat('white'), black: seat('black') },
      you: color,
      openSeat: this.openSeat(),
      moves: [...this.moves],
      sans: [...this.sans],
      clocks: { white: this.clockOf('white', now), black: this.clockOf('black', now) },
      running: this.status() === 'playing' ? this.turn : null,
      result: this.result,
      drawOffer: this.drawOffer,
      takeback: this.takebackOffer,
      rematch: { offeredBy: this.rematchOfferedBy, nextId: this.rematchId },
      claimInMs: this.claimInMs(color, now),
      createdAt: this.createdAt,
      labels: [...this.labels],
      extra: this.position.extra,
    };
  }
}
