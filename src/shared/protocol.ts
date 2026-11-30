import type { ChaosId } from './caos.ts';
import type { AbilityId, AbilityPayload, DiscepoliExtraState } from './discepoli-types.ts';
import type { EmoteId } from './emotes.ts';
import type { Color } from './variant.ts';

/**
 * Vista (per destinatario) dello stato abilità di un giocatore. `chosen`,
 * `handCount` e `drawsUsed` sono informazione pubblica; `hand` (le carte in
 * chiaro) e `lastDrawn` compaiono solo nella vista inviata al giocatore
 * proprietario, mai nella vista dell'avversario o di uno spettatore.
 */
export interface PlayerAbilityView {
  chosen: AbilityId[];
  handCount: number;
  drawsUsed: number;
  hand?: AbilityId[];
  lastDrawn?: AbilityId | null;
}

export interface DiscepoliExtraView {
  abilities: Record<Color, PlayerAbilityView>;
  capturedOwn: DiscepoliExtraState['capturedOwn'];
}

export const MAX_WS_PAYLOAD = 2048;

export interface GameResult {
  winner: Color | null;
  /** checkmate, stalemate, insufficient, repetition, fifty, timeout, timeout_insufficient, resign, agreed, abandoned */
  reason: string;
}

export interface SeatView {
  name: string;
  connected: boolean;
}

export type Visibility = 'public' | 'private';

/** Modalità della bozza abilità (Discepoli): classica (tutte le 18) o Il Pozzo (3 offerte casuali a turno). */
export type DraftMode = 'classica' | 'pozzo';

/** Stato della bozza delle abilità (Discepoli): alternata 1-2-2-1, il bianco sceglie per primo. */
export interface DraftView {
  order: Color[];
  index: number;
  turn: Color;
  mode?: DraftMode;
  available: AbilityId[];
  /** Solo in modalità "Il Pozzo": le carte scartate nei turni precedenti, visibili a entrambi. */
  discarded?: AbilityId[];
  chosen: Record<Color, AbilityId[]>;
  deadline: number | null;
  /** Millisecondi rimasti alla scelta secondo l'orologio del server (immune al drift del client). */
  msLeft?: number | null;
}

/**
 * Punteggio di serie nelle rivincite: segue i due nomi attraverso la catena di
 * rematch (i colori si scambiano a ogni rivincita, i nomi no). `names` è
 * l'ordine stabilito alla fine della prima partita della serie; `wins` è
 * parallelo a `names`.
 */
export interface SeriesScoreView {
  names: [string, string];
  wins: [number, number];
  draws: number;
}

export interface SpectatorPredictionsView {
  white: number;
  black: number;
  mine?: Color;
}

export interface GameView {
  id: string;
  /** Modificatore Caos della partita (se la modalità è attiva): annunciato a inizio partita e mostrato in un badge. */
  chaos?: ChaosId;
  /** Modalità di bozza (Discepoli): 'classica' (default) o 'pozzo'. */
  draftMode?: DraftMode;
  /** Pronostici live degli spettatori. */
  predictions?: SpectatorPredictionsView;
  variant: string;
  theme: string;
  tc: { id: string; initialMs: number | null; incrementMs: number };
  visibility: Visibility;
  status: 'waiting' | 'draft' | 'playing' | 'ended';
  seats: Record<Color, SeatView | null>;
  you: Color | null;
  openSeat: Color | null;
  moves: string[];
  sans: string[];
  clocks: Record<Color, number | null>;
  running: Color | null;
  result: GameResult | null;
  drawOffer: Color | null;
  takeback: Color | null;
  rematch: { offeredBy: Color | null; nextId: string | null };
  claimInMs: number | null;
  createdAt: number;
  /** Etichette per le azioni che non sono mosse normali (uso di un'abilità), parallelo a moves/sans. */
  labels?: (string | null)[];
  /** Stato delle abilità (Discepoli), redatto per il destinatario. Assente nelle altre varianti. */
  extra?: DiscepoliExtraView;
  /** Presente solo quando status è 'draft'. */
  draft?: DraftView;
  /** Punteggio di serie nelle rivincite; presente solo a partire dalla seconda partita della serie. */
  series?: SeriesScoreView;
  /**
   * Conteggio dei pezzi coinvolti se un'abilità fosse attivata ora (Comunicato, Ronin).
   * Presente solo nella vista di chi deve muovere: altrimenti rivelerebbe all'avversario
   * quali carte (comprese quelle pescate in segreto) ha in mano chi sta per giocare.
   */
  abilityPreview?: Partial<Record<AbilityId, number>>;
}

export type Answer = 'offer' | 'accept' | 'decline';

export type ClientMessage =
  | { t: 'hello'; token?: string }
  | { t: 'join'; name: string }
  | { t: 'move'; uci: string }
  | { t: 'ability'; id: AbilityId; payload: AbilityPayload }
  | { t: 'draftPick'; id: AbilityId }
  | { t: 'resign' }
  | { t: 'draw'; a: Answer }
  | { t: 'takeback'; a: Answer }
  | { t: 'rematch'; a: Answer }
  | { t: 'claim' }
  | { t: 'emote'; id: EmoteId }
  | { t: 'spectator_vote'; pick: Color }
  | { t: 'ping' };

export type ServerMessage =
  | { t: 'state'; game: GameView }
  | { t: 'joined'; token: string; color: Color }
  | { t: 'moveTo'; id: string; token: string }
  | { t: 'error'; code: string }
  | { t: 'emote'; from: Color | 'spectator'; id: EmoteId }
  | { t: 'pong' };

export interface CreateGameRequest {
  name: string;
  color: 'white' | 'black' | 'random';
  tc: string;
  variant: string;
  /** Opzionale: se assente, pubblica per Discepoli (è la vetrina del sito) e privata per Classica. */
  visibility?: Visibility;
  /** Modalità Caos (solo Discepoli): un modificatore casuale per partita. */
  chaos?: boolean;
  /** Modalità bozza (solo Discepoli): 'classica' (default) o 'pozzo'. */
  draftMode?: DraftMode;
}

export interface CreateGameResponse {
  id: string;
  token: string;
  color: Color;
}

/** Riga della lobby pubblica: solo i dati necessari a mostrare ed entrare in una stanza, mai token. */
export interface LobbyRoom {
  id: string;
  variant: string;
  theme: string;
  tc: { id: string; initialMs: number | null; incrementMs: number };
  status: 'waiting' | 'playing';
  names: string[];
  plyCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface LobbyResponse {
  waiting: LobbyRoom[];
  playing: LobbyRoom[];
}
