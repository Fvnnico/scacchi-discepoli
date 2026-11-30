import type { AbilityModule, AbilityPayloadKind } from '../ability.ts';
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

/**
 * Forma del bersaglio richiesto da ciascuna abilità: fonte unica di verità
 * condivisa tra UI di partita, enigmi e bot (tipizzata su AbilityId).
 */
export const ABILITY_PAYLOAD_KIND: Record<AbilityId, AbilityPayloadKind> = {
  rivolta: 'squares',
  'comunicato-in-maiuscolo': 'none',
  'fuori-dai-piedi': 'none',
  'purga-purga': 'file',
  'al-patibolo': 'square',
  'governo-fantoccio': 'squarePair',
  ronin: 'roleAndSquare',
  'manda-la-mappa': 'square',
  'ban-evasion': 'banEvasion',
  'colpo-di-stato': 'square',
  'raggio-di-pippo': 'none',
  cannonata: 'square',
  degradazione: 'square',
  'cambio-di-colore': 'squarePair',
  'elezioni-anticipate': 'square',
  'alt-account': 'squarePair',
  'ricomincia-da-capo': 'squarePair',
  linciaggio: 'squarePair',
  'fuori-dai-piedi-eco': 'none',
  'manda-la-mappa-eco': 'squarePair',
  'al-patibolo-eco': 'square',
  'comunicato-in-maiuscolo-eco': 'none',
  'governo-fantoccio-eco': 'squarePair',
  'ban-evasion-eco': 'banEvasion',
  'ronin-eco': 'square',
  'rivolta-eco': 'square',
};
