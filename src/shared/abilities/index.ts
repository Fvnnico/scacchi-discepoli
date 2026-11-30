import type { AbilityModule } from '../ability.ts';
import type { AbilityId } from '../discepoli-types.ts';
import { alPatibolo } from './al-patibolo.ts';
import { altAccount } from './alt-account.ts';
import { banEvasion } from './ban-evasion.ts';
import { cambioDiColore } from './cambio-di-colore.ts';
import { cannonata } from './cannonata.ts';
import { colpoDiStato } from './colpo-di-stato.ts';
import { comunicatoInMaiuscolo } from './comunicato-in-maiuscolo.ts';
import { degradazione } from './degradazione.ts';
import { ECO_ABILITIES } from './eco.ts';
import { elezioniAnticipate } from './elezioni-anticipate.ts';
import { fuoriDaiPiedi } from './fuori-dai-piedi.ts';
import { governoFantoccio } from './governo-fantoccio.ts';
import { linciaggio } from './linciaggio.ts';
import { mandaLaMappa } from './manda-la-mappa.ts';
import { purgaPurga } from './purga-purga.ts';
import { raggioDiPippo } from './raggio-di-pippo.ts';
import { ricominciaDaCapo } from './ricomincia-da-capo.ts';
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
  'colpo-di-stato': colpoDiStato,
  'raggio-di-pippo': raggioDiPippo,
  cannonata,
  degradazione,
  'cambio-di-colore': cambioDiColore,
  'elezioni-anticipate': elezioniAnticipate,
  'alt-account': altAccount,
  'ricomincia-da-capo': ricominciaDaCapo,
  linciaggio,
  ...ECO_ABILITIES,
};
