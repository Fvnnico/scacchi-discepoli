import type { AbilityModule } from '../ability.ts';
import type { AbilityId } from '../discepoli-types.ts';
import { alPatibolo } from './al-patibolo.ts';
import { banEvasion } from './ban-evasion.ts';
import { comunicatoInMaiuscolo } from './comunicato-in-maiuscolo.ts';
import { fuoriDaiPiedi } from './fuori-dai-piedi.ts';
import { governoFantoccio } from './governo-fantoccio.ts';
import { mandaLaMappa } from './manda-la-mappa.ts';
import { purgaPurga } from './purga-purga.ts';
import { rivolta } from './rivolta.ts';
import { ronin } from './ronin.ts';

/**
 * Registro delle abilità. Aggiungere un'abilità significa creare il suo file
 * e aggiungerla qui: nessun altro file del motore va toccato.
 */
export const ABILITIES: Record<AbilityId, AbilityModule> = {
  rivolta,
  ronin,
  'comunicato-in-maiuscolo': comunicatoInMaiuscolo,
  'purga-purga': purgaPurga,
  'al-patibolo': alPatibolo,
  'governo-fantoccio': governoFantoccio,
  'fuori-dai-piedi': fuoriDaiPiedi,
  'manda-la-mappa': mandaLaMappa,
  'ban-evasion': banEvasion,
};
