import type { CharacterDef } from '../character.ts';
import { crista } from './crista.ts';
import { deso } from './deso.ts';
import { discepolo } from './discepolo.ts';
import { fresh } from './fresh.ts';
import { jodus } from './jodus.ts';
import { living } from './living.ts';
import { looping } from './looping.ts';
import { pippo } from './pippo.ts';
import { vnder } from './vnder.ts';

/**
 * Registro dei personaggi. Aggiungere un personaggio significa creare il suo
 * file e aggiungerlo qui: nessun altro file del motore va toccato.
 */
export const CHARACTERS: Record<string, CharacterDef> = {
  fresh,
  pippo,
  deso,
  jodus,
  crista,
  living,
  vnder,
  looping,
  discepolo,
};

export const characterFor = (role: CharacterDef['role'], pair: CharacterDef['pair']): CharacterDef | undefined =>
  Object.values(CHARACTERS).find(c => c.role === role && c.pair === pair);
