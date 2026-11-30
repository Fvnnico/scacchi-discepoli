import type { CharacterDef } from '../character.ts';

export const discepolo: CharacterDef = {
  id: 'discepolo',
  name: 'Discepolo',
  nameByColor: { white: 'Discepolo', black: 'Inserviente' },
  role: 'pawn',
  pair: 'standard',
  abilityIds: ['rivolta', 'linciaggio'],
};
