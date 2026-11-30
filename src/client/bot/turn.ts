import type { ClientMessage, GameView } from '../../shared/protocol.ts';
import type { Color } from '../../shared/variant.ts';
import { chooseDraftPick } from '../../shared/bot/euristica-carte.ts';
import { chooseBotAction, type Rng } from './heuristic.ts';
import type { BotLevel } from './levels.ts';
import type { SearchEngine } from './uci.ts';
import { positionFromView } from './viewPosition.ts';

/** Dice se il bot ha qualcosa da fare in questa vista, e se serve pensarci (mostra "sta pensando…"). */
export const botNeedsThinking = (view: GameView, color: Color): boolean => {
  if (view.status !== 'playing' || view.drawOffer !== null || view.takeback !== null) return false;
  const position = positionFromView(view);
  return position !== null && position.turn === color;
};

/**
 * Decide la prossima mossa del bot per la vista data, oppure null se non tocca a lui.
 * Gestisce anche bozza, offerte di patta/annullamento e rivincita.
 */
export const planBotTurn = async (
  view: GameView,
  color: Color,
  engine: SearchEngine,
  level: BotLevel,
  rng: Rng = Math.random,
  noCards = false,
): Promise<ClientMessage | null> => {
  if (view.status === 'draft' && view.draft) {
    if (view.draft.turn !== color) return null;
    if (view.draft.available.length === 0) return null;
    const other: Color = color === 'white' ? 'black' : 'white';
    const id = chooseDraftPick(view.draft.available, view.draft.chosen[color], view.draft.chosen[other], rng);
    return { t: 'draftPick', id };
  }
  if (view.status === 'ended') {
    return view.rematch.offeredBy !== null && view.rematch.offeredBy !== color ? { t: 'rematch', a: 'accept' } : null;
  }
  if (view.status !== 'playing') return null;
  if (view.drawOffer !== null && view.drawOffer !== color) return { t: 'draw', a: 'decline' };
  if (view.takeback !== null && view.takeback !== color) return { t: 'takeback', a: 'accept' };

  const position = positionFromView(view);
  if (!position || position.turn !== color) return null;
  const hand = noCards ? [] : (view.extra?.abilities[color].hand ?? []);
  const clockMs = view.clocks[color];
  const choice = await chooseBotAction({ position, color, hand, level, engine, rng, clockMs });
  if (!choice) return null;
  return choice.kind === 'move'
    ? { t: 'move', uci: choice.uci }
    : { t: 'ability', id: choice.id, payload: choice.payload };
};
