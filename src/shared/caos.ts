import type { Role } from 'chessops/types';
import type { AbilityId, EcoAbilityId } from './discepoli-types.ts';

/**
 * Modalità Caos: un modificatore globale casuale per partita, annunciato a inizio
 * partita. Tutti i modificatori agiscono solo su carte/bozza (mai sulla scacchiera):
 * non possono quindi produrre stallo collaterale, e la pescata resta limitata a
 * MAX_DRAWS_PER_PLAYER per giocatore (ogni carta pescata conta come una pescata).
 */
export type ChaosId =
  | 'scacco-doppio'
  | 'mano-piu-uno'
  | 'doppioni'
  | 'ronin-gratis'
  | 'santuario-zen'
  | 'primo-sangue'
  | 'pioggia-di-carte'
  | 'carte-eco';

export interface ChaosInfo {
  id: ChaosId;
  name: string;
  text: string;
}

export const CHAOS_MODIFIERS: readonly ChaosInfo[] = [
  { id: 'scacco-doppio', name: 'Scacco = 2 carte', text: 'Ogni scacco dato fa pescare 2 carte invece di 1 (sempre entro il massimo di 5 pescate).' },
  { id: 'mano-piu-uno', name: 'Mano iniziale +1', text: 'Dopo la bozza ognuno riceve una quarta carta casuale, che non conta come pescata.' },
  { id: 'doppioni', name: 'Doppioni consentiti', text: 'Nella bozza puoi scegliere anche abilità già prese dall\'avversario (non due volte la stessa).' },
  { id: 'ronin-gratis', name: 'Ronin gratis', text: 'Ognuno riceve in mano una carta Ronin in più, gratis, oltre alla bozza.' },
  { id: 'santuario-zen', name: 'Santuario ZEN', text: 'Gli angoli ZEN (a1/h8) sono evidenziati: chi vi muove un pezzo pesca una carta.' },
  { id: 'primo-sangue', name: 'Primo sangue', text: 'La prima cattura di ciascun giocatore fa pescare una carta.' },
  { id: 'pioggia-di-carte', name: 'Pioggia di carte', text: 'Dopo la 10ª, 20ª, 30ª... mossa di ciascun giocatore, quel giocatore pesca una carta.' },
  { id: 'carte-eco', name: 'Fantasmi (Carte Eco)', text: 'Quando un tuo pezzo con abilità viene catturato, ricevi una volta sola la sua carta Eco (versione indebolita).' },
];

const ECO_BY_ROLE: Partial<Record<Role, readonly EcoAbilityId[]>> = {
  queen: ['fuori-dai-piedi-eco'],
  rook: ['manda-la-mappa-eco', 'al-patibolo-eco'],
  bishop: ['comunicato-in-maiuscolo-eco', 'governo-fantoccio-eco'],
  knight: ['ban-evasion-eco', 'ronin-eco'],
  pawn: ['rivolta-eco'],
};

/** Restituisce la prima carta Eco associata a `role` non ancora ottenuta dal giocatore, o null. */
export const nextEcoCardForRole = (role: Role, alreadyGranted: ReadonlySet<EcoAbilityId>): EcoAbilityId | null => {
  const list = ECO_BY_ROLE[role];
  if (!list) return null;
  for (const id of list) {
    if (!alreadyGranted.has(id)) return id;
  }
  return null;
};

export const CHAOS_IDS: readonly ChaosId[] = CHAOS_MODIFIERS.map((m) => m.id);

export const isChaosId = (value: unknown): value is ChaosId => typeof value === 'string' && (CHAOS_IDS as readonly string[]).includes(value);

export const chaosInfo = (id: ChaosId): ChaosInfo => CHAOS_MODIFIERS.find((m) => m.id === id)!;

/** Estrae un modificatore a caso con il generatore dato (iniettabile per i test). */
export const pickChaosModifier = (rng: () => number = Math.random): ChaosId =>
  CHAOS_IDS[Math.min(CHAOS_IDS.length - 1, Math.floor(rng() * CHAOS_IDS.length))]!;

/** Quante carte fa pescare lo scacco dato. */
export const checkDrawCount = (chaos: ChaosId | null): number => (chaos === 'scacco-doppio' ? 2 : 1);

/** Carte extra non casuali assegnate a fine bozza (null = nessuna / casuale per mano-piu-uno). */
export const fixedBonusCards = (chaos: ChaosId | null): AbilityId[] => (chaos === 'ronin-gratis' ? ['ronin'] : []);

export const ZEN_SQUARES: readonly string[] = ['a1', 'h8'];

/** Vero se questa mossa/azione dà diritto a una pescata extra (oltre allo scacco). */
export const extraDrawTriggers = (
  chaos: ChaosId | null,
  info: { to: string | null; capture: boolean; firstCapture: boolean; ownMoveNumber: number },
): number => {
  switch (chaos) {
    case 'santuario-zen':
      return info.to !== null && ZEN_SQUARES.includes(info.to) ? 1 : 0;
    case 'primo-sangue':
      return info.capture && info.firstCapture ? 1 : 0;
    case 'pioggia-di-carte':
      return info.ownMoveNumber > 0 && info.ownMoveNumber % 10 === 0 ? 1 : 0;
    default:
      return 0;
  }
};
