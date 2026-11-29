import type { AbilityId, AbilityPayload, DiscepoliExtraState } from './discepoli-types.ts';
import type { Color } from './variant.ts';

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

export interface GameView {
  id: string;
  variant: string;
  theme: string;
  tc: { id: string; initialMs: number | null; incrementMs: number };
  visibility: Visibility;
  status: 'waiting' | 'playing' | 'ended';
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
  /** Stato delle abilità (Discepoli). Assente nelle altre varianti. */
  extra?: DiscepoliExtraState;
}

export type Answer = 'offer' | 'accept' | 'decline';

export type ClientMessage =
  | { t: 'hello'; token?: string }
  | { t: 'join'; name: string }
  | { t: 'move'; uci: string }
  | { t: 'ability'; id: AbilityId; payload: AbilityPayload }
  | { t: 'resign' }
  | { t: 'draw'; a: Answer }
  | { t: 'takeback'; a: Answer }
  | { t: 'rematch'; a: Answer }
  | { t: 'claim' }
  | { t: 'ping' };

export type ServerMessage =
  | { t: 'state'; game: GameView }
  | { t: 'joined'; token: string; color: Color }
  | { t: 'moveTo'; id: string; token: string }
  | { t: 'error'; code: string }
  | { t: 'pong' };

export interface CreateGameRequest {
  name: string;
  color: 'white' | 'black' | 'random';
  tc: string;
  variant: string;
  /** Opzionale: se assente, pubblica per Discepoli (è la vetrina del sito) e privata per Classica. */
  visibility?: Visibility;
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
