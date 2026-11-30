import type { GameView } from '../../shared/protocol.ts';
import type { Position } from '../../shared/variant.ts';
import { replay } from '../../shared/variant.ts';
import { getVariant } from '../../shared/variants.ts';

/**
 * Ricostruisce la posizione corrente a partire dalla vista del server, come fa la pagina di gioco:
 * rigioca le mosse e riallinea le abilità scelte e le mani (nella vista del bot la sua mano è in chiaro).
 */
export const positionFromView = (view: GameView): Position | null => {
  const variant = getVariant(view.variant);
  if (!variant) return null;
  const extra = view.extra;
  const replayed = replay(variant, view.moves, (initial) => {
    const seeded = initial.withLenientHands ? initial.withLenientHands() : initial;
    if (!extra || !seeded.withChosenAbilities) return seeded;
    const withWhite = seeded.withChosenAbilities('white', extra.abilities.white.chosen);
    return withWhite.withChosenAbilities
      ? withWhite.withChosenAbilities('black', extra.abilities.black.chosen)
      : withWhite;
  });
  if (!replayed) return null;
  if (extra && replayed.position.withAuthoritativeHands) {
    return replayed.position.withAuthoritativeHands({ white: extra.abilities.white, black: extra.abilities.black });
  }
  return replayed.position;
};
