import type { Role } from 'chessops/types';
import type { AbilityId } from './discepoli-types.ts';
import type { Color } from './variant.ts';

export interface CharacterDef {
  readonly id: string;
  readonly name: string;
  /** Solo per il pedone: nome diverso secondo il colore (Discepolo / Inserviente). */
  readonly nameByColor?: Record<Color, string>;
  readonly role: Role;
  /**
   * Per torre/alfiere/cavallo esistono due personaggi sullo stesso ruolo:
   * 'standard' usa i file wR/wB/wN... (case di partenza a/b/c), 'variante' usa
   * i file wR2/wB2/wN2... (case di partenza f/g/h). Ignorato per re e donna.
   */
  readonly pair: 'standard' | 'variante';
  readonly abilityIds: AbilityId[];
}
