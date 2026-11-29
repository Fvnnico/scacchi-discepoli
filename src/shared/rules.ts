import type { GameResult } from './protocol.ts';
import type { Position } from './variant.ts';

export const FIFTY_MOVE_PLIES = 100;
export const REPETITION_LIMIT = 3;

/**
 * Regole di fine partita valide in ogni variante: matto e stallo dalla posizione,
 * poi le due regole automatiche. Viene chiamata dopo ogni mossa, quindi qui
 * `repetitions` conta già la posizione appena raggiunta.
 */
export const automaticOutcome = (position: Position, repetitions: number): GameResult | null => {
  const outcome = position.outcome();
  if (outcome) return outcome;
  if (position.halfmoves >= FIFTY_MOVE_PLIES) return { winner: null, reason: 'fifty' };
  if (repetitions >= REPETITION_LIMIT) return { winner: null, reason: 'repetition' };
  return null;
};
