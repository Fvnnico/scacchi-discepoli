import { ABILITIES } from '../shared/abilities/index.ts';
import { CHARACTERS } from '../shared/characters/index.ts';
import { baseAbilityId, isEcoAbility, type AbilityId, type BaseAbilityId } from '../shared/discepoli-types.ts';
import type { Color } from '../shared/variant.ts';
import { characterArtUrl } from './pieceIdentity.ts';
import { NOME_ABILITA } from './texts.ts';

/** Frasi iconiche dei Discepoli per tutte e 18 le abilità (le carte Eco usano il fallback con prefisso "Eco:"). */
export const ABILITY_CALLOUTS: Record<BaseAbilityId, string> = {
  'purga-purga': 'PURGA PURGA! Tutti fuori da questa colonna!',
  'colpo-di-stato': 'COLPO DI STATO! Il trono cambia posto!',
  'fuori-dai-piedi': 'FUORI DAI PIEDI! Fate spazio alla Regina!',
  'raggio-di-pippo': 'RAGGIO DI PIPPO! Spazzati via!',
  'manda-la-mappa': 'TI MANDO LA MAPPA! Passaggio segreto!',
  cannonata: 'FUOCO ALLE POLVERI! Cannonata in arrivo!',
  'al-patibolo': 'AL PATIBOLO! Sentenza eseguita!',
  degradazione: 'DEGRADATO! Torni subito tra i pedoni!',
  'comunicato-in-maiuscolo': 'COMUNICATO IN MAIUSCOLO! PEDONI LICENZIATI!',
  'cambio-di-colore': 'CAMBIO DI COLORE! Nuova diagonale!',
  'governo-fantoccio': 'GOVERNO FANTOCCIO! Rimpasto istantaneo!',
  'elezioni-anticipate': 'ELEZIONI ANTICIPATE! Promozione lampo!',
  'ban-evasion': 'BAN EVASION! Doppio salto, ma niente scacco… per ora!',
  'alt-account': 'ALT ACCOUNT! Cambio d’identità!',
  ronin: 'TORNO DA RONIN! La vendetta non dorme!',
  'ricomincia-da-capo': 'RICOMINCIA DA CAPO! Rispedito alla base!',
  rivolta: 'È ORA DELLA RIVOLTA! Avanti insieme!',
  linciaggio: 'LINCIAGGIO! Preso di fianco!',
};

export interface CalloutData {
  id: number;
  abilityId: AbilityId;
  color: Color;
}

export const calloutPhraseFor = (abilityId: AbilityId): string => {
  const base = baseAbilityId(abilityId);
  const phrase = ABILITY_CALLOUTS[base] ?? `${NOME_ABILITA[abilityId] ?? abilityId}!`;
  return isEcoAbility(abilityId) ? `Eco · ${phrase}` : phrase;
};

export const AbilityCallout = ({ callout, reducedMotion }: { callout: CalloutData | null; reducedMotion: boolean }) => {
  if (!callout || reducedMotion) return null;
  const mod = ABILITIES[callout.abilityId];
  const ch = mod ? CHARACTERS[mod.characterId] : null;
  const name = ch ? (ch.nameByColor?.[callout.color] ?? ch.name) : 'Discepolo';
  return (
    <div
      class={`ability-callout is-${callout.color}`}
      role="status"
      aria-live="polite"
      data-testid="ability-callout"
      key={callout.id}
    >
      {ch ? (
        <img
          class="ability-callout-portrait"
          src={characterArtUrl(callout.color, ch.role, ch.pair)}
          alt=""
          width="54"
          height="54"
        />
      ) : null}
      <div class="ability-callout-body">
        <span class="ability-callout-who">{name}</span>
        <p class="ability-callout-line">{calloutPhraseFor(callout.abilityId)}</p>
      </div>
    </div>
  );
};
