import { ABILITIES } from '../shared/abilities/index.ts';
import type { ChaosId } from '../shared/caos.ts';
import { checkDrawCount, extraDrawTriggers, fixedBonusCards, nextEcoCardForRole } from '../shared/caos.ts';
import { decodeAction, encodeAbilityAction, isEcoAbility } from '../shared/discepoli-types.ts';
import type { AbilityId, AbilityPayload, BaseAbilityId, EcoAbilityId } from '../shared/discepoli-types.ts';
import { automaticOutcome } from '../shared/rules.ts';
import { getTimeControl, type TimeControl } from '../shared/timecontrols.ts';
import type {
  DiscepoliExtraView,
  DraftMode,
  GameResult,
  GameView,
  LobbyRoom,
  PlayerAbilityView,
  SeriesScoreView,
  Visibility,
} from '../shared/protocol.ts';
import { cleanName } from '../shared/text.ts';
import type { Color, Position, Variant } from '../shared/variant.ts';
import { opposite } from '../shared/variant.ts';
import { getVariant } from '../shared/variants.ts';

const ALL_ABILITY_IDS = (Object.keys(ABILITIES) as AbilityId[]).filter((id): id is BaseAbilityId => !isEcoAbility(id));

export const ABANDON_MS = 60_000;
/** Tempo dopo cui una stanza senza giocatori connessi (tutti disconnessi) si chiude automaticamente. */
export const EMPTY_ROOM_CLOSE_MS = 2 * 60_000;
/** Una stanza ancora in attesa dell'avversario resta aperta più a lungo (il creatore può uscire a mandare il link). */
export const WAITING_EMPTY_CLOSE_MS = 30 * 60_000;

/** Bozza delle abilità: alternata 1-2-2-1 (il bianco sceglie per primo), 3 scelte ciascuno su 9. */
const DRAFT_ORDER: Color[] = ['white', 'black', 'black', 'white', 'white', 'black'];
export const DRAFT_PICK_MS = 30_000;
/** Per i test e2e: completa la bozza all'istante con scelte deterministiche, senza interfaccia. */
const AUTO_DRAFT = process.env.DISCEPOLI_AUTO_DRAFT === '1';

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
  reserved?: boolean;
  draftChosen: Record<Color, AbilityId[]>;
  draftIndex: number;
  draftDeadline: number | null;
  /** Carta pescata per scacco ad ogni semimossa (null se quella mossa non ha dato scacco), parallelo a moves. */
  draws: (AbilityId | null)[];
  /** Punteggio di serie riportato dalla partita precedente della catena di rivincite. */
  seriesOrder: [string, string] | null;
  seriesWins: Record<string, number>;
  seriesDraws: number;
  seriesFirstColor?: Color | null;
  /** Modificatore Caos della partita (null = partita normale). */
  chaos?: ChaosId | null;
  /** Modalità bozza (Discepoli): 'classica' o 'pozzo'. */
  draftMode?: DraftMode;
  /** Solo per 'pozzo': le 3 offerte del turno corrente. */
  draftOffer?: AbilityId[];
  /** Solo per 'pozzo': le carte scartate nei turni precedenti. */
  draftDiscarded?: AbilityId[];
  /** Carte extra assegnate a fine bozza dal Caos (mano-piu-uno / ronin-gratis). */
  bonusCards?: Record<Color, AbilityId[]>;
  /** Carte pescate oltre alla prima nella stessa semimossa (Caos), parallelo a moves. */
  drawsMore?: AbilityId[][];
  /** Carte Eco assegnate per cattura ad ogni semimossa (Caos 'carte-eco'), parallelo a moves. */
  ecoGrantedLog?: Array<Array<{ color: Color; id: EcoAbilityId }>>;
}

/**
 * Calcola il punteggio di serie da riportare nella prossima partita della catena di
 * rivincite, aggiungendo il risultato appena ottenuto in questa. I nomi (non i colori,
 * che si scambiano ad ogni rivincita) identificano i due giocatori attraverso la serie.
 */
type SeriesState = {
  seriesOrder: [string, string] | null;
  seriesWins: Record<string, number>;
  seriesDraws: number;
  /** Solo per serie tra omonimi: colore del primo giocatore (seriesOrder[0]) nella partita appena giocata. */
  seriesFirstColor?: Color;
};

/** Suffisso interno che distingue il secondo giocatore quando entrambi hanno lo stesso nome. */
const HOMONYM_SUFFIX = '\u0000#2';
export const displaySeriesName = (key: string): string =>
  key.endsWith(HOMONYM_SUFFIX) ? key.slice(0, -HOMONYM_SUFFIX.length) : key;

export function applyResultToSeries(
  current: SeriesState,
  seats: Record<Color, SeatInfo | null>,
  result: GameResult,
): SeriesState {
  const white = seats.white?.name;
  const black = seats.black?.name;
  if (!white || !black) return current;
  // Una stanza vuota chiusa automaticamente non è una partita giocata: non conta.
  if (result.reason === 'abandoned' && result.winner === null) return current;
  const homonyms = white === black;
  // Le chiavi sono i nomi; tra omonimi il secondo giocatore ha un suffisso interno così i contatori restano distinti.
  const order: [string, string] = current.seriesOrder ?? [white, homonyms ? black + HOMONYM_SUFFIX : black];
  // Tra omonimi il nome non identifica nessuno: ci si affida al colore del primo giocatore (che si scambia ad ogni rivincita).
  const firstColor: Color = current.seriesFirstColor ?? 'white';
  const carry: Partial<SeriesState> = homonyms ? { seriesFirstColor: opposite(firstColor) } : {};
  if (result.winner === null) {
    return { seriesOrder: order, seriesWins: current.seriesWins, seriesDraws: current.seriesDraws + 1, ...carry };
  }
  const winnerName = homonyms
    ? result.winner === firstColor
      ? order[0]
      : order[1]
    : result.winner === 'white'
      ? white
      : black;
  return {
    seriesOrder: order,
    seriesWins: { ...current.seriesWins, [winnerName]: (current.seriesWins[winnerName] ?? 0) + 1 },
    seriesDraws: current.seriesDraws,
    ...carry,
  };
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
  readonly chaos: ChaosId | null;
  readonly draftMode: DraftMode;
  /** Carte extra di fine bozza (Caos). Fissate una volta sola, poi riapplicate tali e quali nel restore. */
  bonusCards: Record<Color, AbilityId[]> = { white: [], black: [] };
  /** Carte pescate oltre alla prima, per semimossa (Caos). */
  drawsMore: AbilityId[][] = [];
  /** Carte Eco assegnate per cattura ad ogni semimossa (Caos 'carte-eco'). */
  ecoGrantedLog: Array<Array<{ color: Color; id: EcoAbilityId }>> = [];
  /** Se la semimossa era una cattura, parallelo a moves (serve a Primo sangue). */
  private captureLog: boolean[] = [];

  updatedAt: number;
  positions: Position[];
  moves: string[] = [];
  sans: string[] = [];
  labels: (string | null)[] = [];
  /** Carta pescata per scacco ad ogni semimossa (null se nessuna), parallelo a moves/sans/labels. */
  draws: (AbilityId | null)[] = [];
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
  /** Rivincita non ancora accettata: il posto libero spetta solo all'avversario della partita precedente. */
  reserved = false;
  /** Punteggio di serie riportato dalla partita precedente della catena di rivincite; null prima della prima rivincita. */
  seriesOrder: [string, string] | null = null;
  seriesWins: Record<string, number> = {};
  seriesDraws = 0;
  seriesFirstColor: Color | null = null;

  readonly needsDraft: boolean;
  draftChosen: Record<Color, AbilityId[]> = { white: [], black: [] };
  draftIndex = 0;
  draftDeadline: number | null = null;
  draftOffer: AbilityId[] = [];
  draftDiscarded: AbilityId[] = [];

  readonly presence: Record<Color, Presence> = {
    white: { connections: 0, disconnectedAt: null },
    black: { connections: 0, disconnectedAt: null },
  };

  /** Generatore casuale per le pescate su scacco; iniettabile nei test, altrimenti Math.random. */
  private readonly rng: () => number;

  constructor(params: {
    id: string;
    variantId: string;
    theme: string;
    tcId: string;
    visibility?: Visibility;
    createdAt: number;
    rng?: () => number;
    chaos?: ChaosId | null;
    draftMode?: DraftMode;
  }) {
    const variant = getVariant(params.variantId);
    const tc = getTimeControl(params.tcId);
    if (!variant) throw new Error(`Variante sconosciuta: ${params.variantId}`);
    if (!tc) throw new Error(`Tempo sconosciuto: ${params.tcId}`);
    this.id = params.id;
    this.variantId = variant.id;
    this.theme = params.theme;
    this.tcId = tc.id;
    this.visibility = params.visibility ?? (variant.id === 'discepoli' ? 'public' : 'private');
    this.tc = tc;
    this.createdAt = params.createdAt;
    this.updatedAt = params.createdAt;
    this.variant = variant;
    this.rng = params.rng ?? Math.random;
    const initial = variant.initial();
    this.needsDraft = typeof initial.withChosenAbilities === 'function';
    this.chaos = this.needsDraft ? (params.chaos ?? null) : null;
    this.draftMode = this.needsDraft && params.draftMode === 'pozzo' ? 'pozzo' : 'classica';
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
      chaos: snapshot.chaos ?? null,
      draftMode: snapshot.draftMode,
    });
    game.bonusCards = {
      white: [...(snapshot.bonusCards?.white ?? [])],
      black: [...(snapshot.bonusCards?.black ?? [])],
    };
    game.draftChosen = { white: [...snapshot.draftChosen.white], black: [...snapshot.draftChosen.black] };
    game.draftIndex = snapshot.draftIndex;
    game.draftDeadline = snapshot.draftDeadline;
    game.draftOffer = [...(snapshot.draftOffer ?? [])];
    game.draftDiscarded = [...(snapshot.draftDiscarded ?? [])];
    if (game.draftDone()) game.applyDraftChoices();
    const draws = snapshot.draws ?? [];
    for (let i = 0; i < snapshot.moves.length; i += 1) {
      const raw = snapshot.moves[i]!;
      const current = game.positions[game.positions.length - 1]!;
      const actingColor = current.turn;
      const action = decodeAction(raw);
      const played = action.kind === 'move' ? current.play(action.uci) : (current.playAction?.(action) ?? null);
      if (!played) throw new Error(`Azione non valida nello storico: ${raw}`);
      // Le pescate reali (decise dalla rng al momento del gioco) sono riapplicate qui
      // tali e quali, senza richiamare la rng: evita ogni dubbio sull'ordine delle chiamate.
      const drawn = draws[i] ?? null;
      const more = snapshot.drawsMore?.[i] ?? [];
      const ecoEntries = snapshot.ecoGrantedLog?.[i] ?? [];
      let resultPosition = played.position;
      for (const card of drawn ? [drawn, ...more] : []) resultPosition = resultPosition.drawCard?.(actingColor, card) ?? resultPosition;
      for (const entry of ecoEntries) resultPosition = resultPosition.grantCard?.(entry.color, entry.id) ?? resultPosition;
      game.drawsMore.push([...more]);
      game.ecoGrantedLog.push(ecoEntries.map((e) => ({ ...e })));
      game.captureLog.push(played.capture);
      game.positions.push(resultPosition);
      game.moves.push(action.kind === 'move' ? played.uci : raw);
      game.sans.push(played.san);
      game.labels.push(played.label ?? null);
      game.draws.push(drawn);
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
    game.reserved = snapshot.reserved ?? false;
    game.seriesOrder = snapshot.seriesOrder ?? null;
    game.seriesWins = { ...(snapshot.seriesWins ?? {}) };
    game.seriesDraws = snapshot.seriesDraws ?? 0;
    game.seriesFirstColor = snapshot.seriesFirstColor ?? null;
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
      reserved: this.reserved,
      draftChosen: { white: [...this.draftChosen.white], black: [...this.draftChosen.black] },
      draftIndex: this.draftIndex,
      draftDeadline: this.draftDeadline,
      draws: [...this.draws],
      seriesOrder: this.seriesOrder,
      seriesWins: { ...this.seriesWins },
      seriesDraws: this.seriesDraws,
      seriesFirstColor: this.seriesFirstColor,
      chaos: this.chaos,
      draftMode: this.draftMode,
      draftOffer: [...this.draftOffer],
      draftDiscarded: [...this.draftDiscarded],
      bonusCards: { white: [...this.bonusCards.white], black: [...this.bonusCards.black] },
      drawsMore: this.drawsMore.map((list) => [...list]),
      ecoGrantedLog: this.ecoGrantedLog.map((list) => list.map((e) => ({ ...e }))),
    };
  }

  get position(): Position {
    return this.positions[this.positions.length - 1]!;
  }

  get turn(): Color {
    return this.position.turn;
  }

  status(): 'waiting' | 'draft' | 'playing' | 'ended' {
    if (this.result) return 'ended';
    if (!this.seats.white || !this.seats.black) return 'waiting';
    return this.draftDone() ? 'playing' : 'draft';
  }

  private draftDone(): boolean {
    return !this.needsDraft || this.draftIndex >= DRAFT_ORDER.length;
  }

  openSeat(): Color | null {
    if (this.status() !== 'waiting' || this.reserved) return null;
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

  // --- bozza delle abilità (Discepoli): alternata 1-2-2-1, bianco sceglie per primo ---

  /** Estrae 3 offerte casuali dal pozzo comune per il turno corrente (solo in modalità 'pozzo'). */
  private rollPozzoOffer(): void {
    if (this.draftMode !== 'pozzo') {
      this.draftOffer = [];
      return;
    }
    const excluded = new Set<AbilityId>([...this.draftChosen.white, ...this.draftChosen.black, ...this.draftDiscarded]);
    const pool = ALL_ABILITY_IDS.filter((id) => !excluded.has(id));
    const offer: AbilityId[] = [];
    for (let i = 0; i < 3 && pool.length > 0; i += 1) {
      const idx = Math.floor(this.rng() * pool.length);
      offer.push(pool.splice(idx, 1)[0]!);
    }
    this.draftOffer = offer;
  }

  private startDraftIfReady(now: number): void {
    if (!this.needsDraft || !this.seats.white || !this.seats.black) return;
    if (this.draftIndex > 0 || this.draftDeadline !== null) return;
    if (this.draftMode === 'pozzo' && this.draftOffer.length === 0) this.rollPozzoOffer();
    if (AUTO_DRAFT) {
      while (this.draftIndex < DRAFT_ORDER.length) this.commitDraftPick(this.draftAvailable()[0]!, now);
      return;
    }
    this.draftDeadline = now + DRAFT_PICK_MS;
  }

  /** Abilità ancora scegliibili da `color` (default: chi deve scegliere ora). Con Caos 'doppioni' si può copiare l'avversario. */
  draftAvailable(color: Color = DRAFT_ORDER[Math.min(this.draftIndex, DRAFT_ORDER.length - 1)]!): AbilityId[] {
    if (this.draftMode === 'pozzo') return [...this.draftOffer];
    const taken = new Set<AbilityId>(
      this.chaos === 'doppioni' ? this.draftChosen[color] : [...this.draftChosen.white, ...this.draftChosen.black],
    );
    return ALL_ABILITY_IDS.filter((id) => !taken.has(id));
  }

  private commitDraftPick(id: AbilityId, now: number): void {
    const color = DRAFT_ORDER[this.draftIndex]!;
    if (this.draftMode === 'pozzo') {
      for (const offered of this.draftOffer) {
        if (offered !== id) this.draftDiscarded.push(offered);
      }
    }
    this.draftChosen[color].push(id);
    this.draftIndex += 1;
    if (this.draftIndex >= DRAFT_ORDER.length) {
      this.draftOffer = [];
      this.draftDeadline = null;
      this.finishDraft(now);
    } else {
      if (this.draftMode === 'pozzo') this.rollPozzoOffer();
      this.draftDeadline = now + DRAFT_PICK_MS;
    }
  }

  private applyDraftChoices(): void {
    const withChosenAbilities = this.positions[0]!.withChosenAbilities;
    if (!withChosenAbilities) return;
    let initial = this.positions[0]!;
    initial = withChosenAbilities.call(initial, 'white', this.draftChosen.white);
    initial = withChosenAbilities.call(initial, 'black', this.draftChosen.black);
    for (const side of ['white', 'black'] as const) {
      for (const card of this.bonusCards[side]) initial = initial.grantCard?.(side, card) ?? initial;
    }
    this.positions[0] = initial;
  }

  /** Decide una volta sola le carte extra di inizio partita del modificatore Caos. */
  private rollBonusCards(): void {
    for (const side of ['white', 'black'] as const) {
      const cards = [...fixedBonusCards(this.chaos)];
      if (this.chaos === 'mano-piu-uno') cards.push(ALL_ABILITY_IDS[Math.floor(this.rng() * ALL_ABILITY_IDS.length)]!);
      this.bonusCards[side] = cards;
    }
  }

  private finishDraft(now: number): void {
    this.rollBonusCards();
    this.applyDraftChoices();
    this.startClockIfReady(now);
  }

  draftPick(color: Color, id: AbilityId, now: number): ActionError | null {
    this.settleDraft(now);
    if (this.status() !== 'draft') return 'bozza_non_attiva';
    if (DRAFT_ORDER[this.draftIndex] !== color) return 'non_e_il_tuo_turno';
    if (!this.draftAvailable(color).includes(id)) return 'abilita_non_disponibile';
    this.commitDraftPick(id, now);
    this.updatedAt = now;
    return null;
  }

  /** Scade il turno di scelta e pesca a caso se serve. Vero se ha appena agito. */
  settleDraft(now: number): boolean {
    if (this.status() !== 'draft') return false;
    if (this.draftDeadline === null || now < this.draftDeadline) return false;
    const pool = this.draftAvailable(DRAFT_ORDER[this.draftIndex]!);
    const pick = pool[Math.floor(this.rng() * pool.length)]!;
    this.commitDraftPick(pick, now);
    this.updatedAt = now;
    return true;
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
    this.startDraftIfReady(now);
    this.startClockIfReady(now);
    return color;
  }

  move(color: Color, uci: string, now: number): ActionError | null {
    if (this.status() !== 'playing') return 'partita_non_attiva';
    if (this.turn !== color) return 'non_e_il_tuo_turno';
    if (this.settle(now)) return 'partita_finita';
    const beforePos = this.position;
    const played = beforePos.play(uci);
    if (!played) return 'mossa_illegale';
    const spent = this.elapsed(now);
    const clock = this.clocks[color];
    if (clock !== null) this.clocks[color] = Math.max(0, clock - spent) + this.tc.incrementMs;
    const { position: afterDraw, drawn, more } = this.applyCheckDraw(played.position, color, played.uci.slice(2, 4), played.capture);
    const { position: resultPosition, ecoEntries } = this.applyEcoGrants(beforePos, afterDraw);
    this.positions.push(resultPosition);
    this.drawsMore.push(more);
    this.ecoGrantedLog.push(ecoEntries);
    this.captureLog.push(played.capture);
    this.moves.push(played.uci);
    this.sans.push(played.san);
    this.labels.push(played.label ?? null);
    this.draws.push(drawn);
    this.drawOffer = null;
    this.takebackOffer = null;
    this.updatedAt = now;
    const outcome = automaticOutcome(resultPosition, this.repetitions());
    if (outcome) this.finish(outcome);
    else this.runningSince = now;
    return null;
  }

  /** Usa un'abilità al posto di una mossa normale (Discepoli e varianti simili). */
  act(color: Color, id: AbilityId, payload: AbilityPayload, now: number): ActionError | null {
    if (this.status() !== 'playing') return 'partita_non_attiva';
    if (this.turn !== color) return 'non_e_il_tuo_turno';
    if (this.settle(now)) return 'partita_finita';
    const beforePos = this.position;
    if (!beforePos.playAction) return 'abilita_non_disponibile';
    const played = beforePos.playAction({ kind: 'ability', id, payload });
    if (!played) return 'abilita_illegale';
    const spent = this.elapsed(now);
    const clock = this.clocks[color];
    if (clock !== null) this.clocks[color] = Math.max(0, clock - spent) + this.tc.incrementMs;
    const { position: afterDraw, drawn, more } = this.applyCheckDraw(played.position, color, null, false);
    const { position: resultPosition, ecoEntries } = this.applyEcoGrants(beforePos, afterDraw);
    this.positions.push(resultPosition);
    this.drawsMore.push(more);
    this.ecoGrantedLog.push(ecoEntries);
    this.captureLog.push(false);
    this.moves.push(encodeAbilityAction(id, payload));
    this.sans.push(played.san);
    this.labels.push(played.label ?? null);
    this.draws.push(drawn);
    this.drawOffer = null;
    this.takebackOffer = null;
    this.updatedAt = now;
    const outcome = automaticOutcome(resultPosition, this.repetitions());
    if (outcome) this.finish(outcome);
    else this.runningSince = now;
    return null;
  }

  /**
   * Chi ha appena mosso pesca una carta abilità a caso dal mazzo dei 9 se ha
   * messo l'avversario sotto scacco (anche con un'abilità; lo scacco doppio
   * conta comunque come un solo scacco), finché non ha esaurito le pescate.
   */
  private applyCheckDraw(
    position: Position,
    color: Color,
    to: string | null,
    capture: boolean,
  ): { position: Position; drawn: AbilityId | null; more: AbilityId[] } {
    if (!position.drawCard) return { position, drawn: null, more: [] };
    // moves.length = semimosse già giocate prima di questa (il bianco gioca le pari).
    const ply = this.moves.length;
    let earlierCapture = false;
    for (let i = color === 'white' ? 0 : 1; i < ply; i += 2) if (this.captureLog[i]) earlierCapture = true;
    const ownMoveNumber = Math.floor(ply / 2) + 1;
    const count =
      (position.isCheck ? checkDrawCount(this.chaos) : 0) +
      extraDrawTriggers(this.chaos, { to, capture, firstCapture: capture && !earlierCapture, ownMoveNumber });
    const cards: AbilityId[] = [];
    let current = position;
    for (let i = 0; i < count; i += 1) {
      const id = ALL_ABILITY_IDS[Math.floor(this.rng() * ALL_ABILITY_IDS.length)]!;
      const next = current.drawCard?.(color, id) ?? null; // null a MAX_DRAWS_PER_PLAYER: il tetto resta valido
      if (!next) break;
      current = next;
      cards.push(id);
    }
    return { position: current, drawn: cards[0] ?? null, more: cards.slice(1) };
  }

  /** Caos 'carte-eco': per ogni pezzo catturato in questa semimossa, assegna una volta sola la sua carta Eco al proprietario. */
  private applyEcoGrants(
    before: Position,
    after: Position,
  ): { position: Position; ecoEntries: Array<{ color: Color; id: EcoAbilityId }> } {
    if (this.chaos !== 'carte-eco' || !before.extra || !after.extra || !after.grantCard) {
      return { position: after, ecoEntries: [] };
    }
    const grantedBySide: Record<Color, Set<EcoAbilityId>> = { white: new Set(), black: new Set() };
    for (const plyEntries of this.ecoGrantedLog) {
      for (const entry of plyEntries) grantedBySide[entry.color].add(entry.id);
    }
    const ecoEntries: Array<{ color: Color; id: EcoAbilityId }> = [];
    let current = after;
    for (const side of ['white', 'black'] as const) {
      const prevCount = before.extra.capturedOwn[side].length;
      const newCaptured = after.extra.capturedOwn[side].slice(prevCount);
      for (const role of newCaptured) {
        const ecoId = nextEcoCardForRole(role, grantedBySide[side]);
        if (!ecoId) continue;
        grantedBySide[side].add(ecoId);
        current = current.grantCard?.(side, ecoId) ?? current;
        ecoEntries.push({ color: side, id: ecoId });
      }
    }
    return { position: current, ecoEntries };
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
    this.draws.pop();
    this.drawsMore.pop();
    this.ecoGrantedLog.pop();
    this.captureLog.pop();
    this.positions.pop();
    this.drawOffer = null;
    // Chi ha annullato la propria mossa perde l'incremento che aveva guadagnato con essa (il tempo speso resta speso);
    // l'orologio dell'avversario non era stato toccato. Poi il tempo riparte da chi deve rimuovere la mossa.
    const incr = this.tc.incrementMs;
    if (incr && this.clocks[requester] !== null) this.clocks[requester] = Math.max(0, this.clocks[requester]! - incr);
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

  /**
   * Chiude automaticamente la stanza se tutti i giocatori seduti sono disconnessi
   * da almeno EMPTY_ROOM_CLOSE_MS (2 minuti). Copre sia le partite con entrambi
   * i giocatori scollegati sia le stanze in attesa abbandonate dal creatore.
   */
  settleAbandoned(now: number): boolean {
    if (this.status() === 'ended') return false;
    const seated = (['white', 'black'] as const).filter((color) => this.seats[color] !== null);
    if (seated.some((color) => this.connected(color))) return false;
    const lastActiveAt =
      seated.length === 0
        ? this.updatedAt
        : Math.max(...seated.map((color) => this.presence[color].disconnectedAt ?? this.updatedAt));
    const limit = this.status() === 'waiting' ? WAITING_EMPTY_CLOSE_MS : EMPTY_ROOM_CLOSE_MS;
    if (now - lastActiveAt < limit) return false;
    this.finish({ winner: null, reason: 'abandoned' });
    this.updatedAt = now;
    return true;
  }

  /** Riga per la lobby pubblica: va chiamato solo su partite pubbliche non ancora finite. */
  lobbyRoom(): LobbyRoom {
    const status = this.status();
    if (status === 'ended') throw new Error('lobbyRoom: partita finita, non va mostrata in lobby');
    return {
      id: this.id,
      variant: this.variantId,
      theme: this.theme,
      tc: { id: this.tc.id, initialMs: this.tc.initialMs, incrementMs: this.tc.incrementMs },
      status: status === 'waiting' ? 'waiting' : 'playing',
      names: (['white', 'black'] as const).map((color) => this.seats[color]?.name).filter((name): name is string => !!name),
      plyCount: this.moves.length,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }

  /**
   * Redige lo stato abilità per chi guarda: `chosen`, `handCount` e `drawsUsed`
   * sono pubblici, ma le carte in mano e l'ultima pescata di un colore si
   * vedono solo nella vista di quel colore stesso (mai dall'avversario o da
   * uno spettatore).
   */
  private extraViewFor(viewer: Color | null): DiscepoliExtraView | undefined {
    const extra = this.position.extra;
    if (!extra) return undefined;
    const build = (side: Color): PlayerAbilityView => {
      const state = extra.abilities[side];
      const owner = viewer === side;
      return {
        chosen: [...state.chosen],
        handCount: state.hand.length,
        drawsUsed: state.drawsUsed,
        ...(owner ? { hand: [...state.hand], lastDrawn: state.lastDrawn } : {}),
      };
    };
    return { abilities: { white: build('white'), black: build('black') }, capturedOwn: extra.capturedOwn };
  }

  /** Serie comprensiva del risultato di questa partita, se è finita. */
  seriesWithResult(): SeriesState {
    const current: SeriesState = {
      seriesOrder: this.seriesOrder,
      seriesWins: this.seriesWins,
      seriesDraws: this.seriesDraws,
      ...(this.seriesFirstColor ? { seriesFirstColor: this.seriesFirstColor } : {}),
    };
    return this.result ? applyResultToSeries(current, this.seats, this.result) : current;
  }

  /** Presente solo a partire dalla seconda partita di una serie di rivincite. */
  seriesView(): SeriesScoreView | undefined {
    if (!this.seriesOrder) return undefined;
    const series = this.seriesWithResult();
    const [a, b] = series.seriesOrder!;
    return { names: [displaySeriesName(a), displaySeriesName(b)], wins: [series.seriesWins[a] ?? 0, series.seriesWins[b] ?? 0], draws: series.seriesDraws };
  }

  viewFor(color: Color | null, now: number): GameView {
    const seat = (side: Color) =>
      this.seats[side] ? { name: this.seats[side]!.name, connected: this.connected(side) } : null;
    const status = this.status();
    return {
      id: this.id,
      variant: this.variantId,
      theme: this.theme,
      tc: { id: this.tc.id, initialMs: this.tc.initialMs, incrementMs: this.tc.incrementMs },
      visibility: this.visibility,
      status,
      seats: { white: seat('white'), black: seat('black') },
      you: color,
      openSeat: this.openSeat(),
      moves: [...this.moves],
      sans: [...this.sans],
      clocks: { white: this.clockOf('white', now), black: this.clockOf('black', now) },
      running: status === 'playing' ? this.turn : null,
      result: this.result,
      drawOffer: this.drawOffer,
      takeback: this.takebackOffer,
      rematch: { offeredBy: this.rematchOfferedBy, nextId: this.rematchId },
      claimInMs: this.claimInMs(color, now),
      createdAt: this.createdAt,
      labels: [...this.labels],
      chaos: this.chaos ?? undefined,
      draftMode: this.needsDraft ? this.draftMode : undefined,
      extra: this.extraViewFor(color),
      draft:
        status === 'draft'
          ? {
              order: DRAFT_ORDER,
              index: this.draftIndex,
              turn: DRAFT_ORDER[this.draftIndex]!,
              mode: this.draftMode,
              available: this.draftAvailable(),
              ...(this.draftMode === 'pozzo' ? { discarded: [...this.draftDiscarded] } : {}),
              chosen: { white: [...this.draftChosen.white], black: [...this.draftChosen.black] },
              deadline: this.draftDeadline,
              msLeft: this.draftDeadline === null ? null : Math.max(0, this.draftDeadline - now),
            }
          : undefined,
      abilityPreview: status === 'playing' && color === this.turn ? this.position.abilityPreview?.() : undefined,
      series: this.seriesView(),
    };
  }
}
