import { baseAbilityId, type AbilityId } from '../shared/discepoli-types.ts';
import type { LocalProfile } from './profile.ts';

const ACHIEVEMENTS_KEY = 'sdd.achievements.v1';

export type AchievementId =
  | 'prima-vittoria'
  | 'vittoria-discepoli'
  | 'vittoria-caos'
  | 'purga-matto'
  | 'rivolta-promozione'
  | 'ban-evasion-tris'
  | 'ronin-ritorno'
  | 'patibolo-reale'
  | 'mappa-sorpresa'
  | 'comunicato-urlato'
  | 'fantoccio-tattico'
  | 'fuori-dai-piedi'
  | 'mano-piena'
  | 'serie-3'
  | 'serie-5'
  | 'bot-battuto'
  | 'bot-maestro'
  | 'enigma-risolto'
  | 'tempesta-10'
  | 'collezionista-carte'
  | 'colpo-di-stato'
  | 'raggio-di-pippo'
  | 'cannonata'
  | 'degradazione'
  | 'cambio-di-colore'
  | 'elezioni-anticipate'
  | 'alt-account'
  | 'ricomincia-da-capo'
  | 'linciaggio';

export interface AchievementDef {
  id: AchievementId;
  title: string;
  description: string;
  badgeUrl: string;
}

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: 'prima-vittoria', title: 'Prima vittoria', description: 'Vinci la tua prima partita in qualsiasi modalità.', badgeUrl: '/badges/prima-vittoria.svg' },
  { id: 'vittoria-discepoli', title: 'Campione dei Discepoli', description: 'Vinci una partita in modalità Discepoli.', badgeUrl: '/badges/vittoria-discepoli.svg' },
  { id: 'vittoria-caos', title: 'Signore del Caos', description: 'Vinci una partita con la Modalità Caos attiva.', badgeUrl: '/badges/vittoria-caos.svg' },
  { id: 'purga-matto', title: 'Purga Purga!', description: 'Vinci una partita in cui hai giocato Purga Purga.', badgeUrl: '/badges/purga-matto.svg' },
  { id: 'rivolta-promozione', title: 'Rivolta vincente', description: 'Usa Rivolta in una partita vinta (o con promozione).', badgeUrl: '/badges/rivolta-promozione.svg' },
  { id: 'ban-evasion-tris', title: 'Ban evasion ×3', description: 'Usa Ban evasion 3 volte nella stessa partita.', badgeUrl: '/badges/ban-evasion-tris.svg' },
  { id: 'ronin-ritorno', title: 'Ritorno del Ronin', description: 'Fai rinascere un tuo pezzo con Ronin.', badgeUrl: '/badges/ronin-ritorno.svg' },
  { id: 'patibolo-reale', title: 'Al patibolo!', description: 'Gioca Al patibolo in una partita.', badgeUrl: '/badges/patibolo-reale.svg' },
  { id: 'mappa-sorpresa', title: 'Mappa segreta', description: 'Gioca Manda la mappa in una partita vinta.', badgeUrl: '/badges/mappa-sorpresa.svg' },
  { id: 'comunicato-urlato', title: 'TUTTO MAIUSCOLO', description: 'Gioca Comunicato in maiuscolo in partita.', badgeUrl: '/badges/comunicato-urlato.svg' },
  { id: 'fantoccio-tattico', title: 'Burattinaio', description: 'Gioca Governo fantoccio in una partita vinta.', badgeUrl: '/badges/fantoccio-tattico.svg' },
  { id: 'fuori-dai-piedi', title: 'Fuori dai piedi!', description: 'Respingi i pezzi avversari con Pippo.', badgeUrl: '/badges/fuori-dai-piedi.svg' },
  { id: 'mano-piena', title: 'Mano piena', description: 'Pesca tutte e 5 le carte su scacco in una partita.', badgeUrl: '/badges/mano-piena.svg' },
  { id: 'serie-3', title: 'Serie calda ×3', description: 'Vinci 3 partite consecutive.', badgeUrl: '/badges/serie-3.svg' },
  { id: 'serie-5', title: 'Imbattibile ×5', description: 'Vinci 5 partite consecutive.', badgeUrl: '/badges/serie-5.svg' },
  { id: 'bot-battuto', title: 'Macchina domata', description: 'Batti il Bot Stockfish a qualsiasi livello.', badgeUrl: '/badges/bot-battuto.svg' },
  { id: 'bot-maestro', title: 'Maestro contro Stockfish', description: 'Batti il Bot Stockfish al livello massimo.', badgeUrl: '/badges/bot-maestro.svg' },
  { id: 'enigma-risolto', title: 'Mente tattica', description: 'Risolvi il tuo primo Enigma del Giorno.', badgeUrl: '/badges/enigma-risolto.svg' },
  { id: 'tempesta-10', title: 'Fulmine ×10', description: 'Segna almeno 10 punti in Tempesta di Abilità.', badgeUrl: '/badges/tempesta-10.svg' },
  { id: 'collezionista-carte', title: 'Collezionista', description: 'Usa almeno 9 abilità diverse tra le tue partite.', badgeUrl: '/badges/collezionista-carte.svg' },
  { id: 'colpo-di-stato', title: 'Colpo di stato', description: 'Scambia il tuo Re con un pezzo proprio tramite Colpo di stato.', badgeUrl: '/badges/colpo-di-stato.svg' },
  { id: 'raggio-di-pippo', title: 'Tempesta radiale', description: 'Spazza via pedoni avversari con Raggio di Pippo.', badgeUrl: '/badges/raggio-di-pippo.svg' },
  { id: 'cannonata', title: 'Artigliere', description: 'Colpisci un pezzo avversario oltre uno schermo con Cannonata.', badgeUrl: '/badges/cannonata.svg' },
  { id: 'degradazione', title: 'Degradato!', description: 'Trasforma un pezzo minore nemico in pedone con Degradazione.', badgeUrl: '/badges/degradazione.svg' },
  { id: 'cambio-di-colore', title: 'Camaleonte', description: 'Cambia il colore di casa del tuo Alfiere con Cambio di colore.', badgeUrl: '/badges/cambio-di-colore.svg' },
  { id: 'elezioni-anticipate', title: 'Urne aperte', description: 'Promuovi un pedone dalla 6ª traversa con Elezioni anticipate.', badgeUrl: '/badges/elezioni-anticipate.svg' },
  { id: 'alt-account', title: 'Scambio di identità', description: 'Scambia il tuo Cavallo con uno avversario usando Alt account.', badgeUrl: '/badges/alt-account.svg' },
  { id: 'ricomincia-da-capo', title: 'Ritorno alle origini', description: 'Riporta un pezzo in casa di partenza con Ricomincia da capo.', badgeUrl: '/badges/ricomincia-da-capo.svg' },
  { id: 'linciaggio', title: 'Folla in marcia', description: 'Cattura di lato un pezzo nemico con Linciaggio.', badgeUrl: '/badges/linciaggio.svg' },
];

export const ACHIEVEMENT_BY_ID: Record<AchievementId, AchievementDef> = Object.fromEntries(
  ACHIEVEMENTS.map((a) => [a.id, a]),
) as Record<AchievementId, AchievementDef>;

export const getUnlockedAchievements = (): Record<AchievementId, number> => {
  try {
    const raw = localStorage.getItem(ACHIEVEMENTS_KEY);
    if (!raw) return {} as Record<AchievementId, number>;
    return JSON.parse(raw) as Record<AchievementId, number>;
  } catch {
    return {} as Record<AchievementId, number>;
  }
};

type Listener = (unlocked: AchievementDef[]) => void;
const listeners = new Set<Listener>();

export const onAchievementsUnlocked = (fn: Listener): (() => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export const unlockAchievements = (ids: AchievementId[]): AchievementDef[] => {
  if (ids.length === 0) return [];
  const current = getUnlockedAchievements();
  const newly: AchievementDef[] = [];
  const now = Date.now();
  for (const id of ids) {
    if (current[id]) continue;
    current[id] = now;
    const def = ACHIEVEMENT_BY_ID[id];
    if (def) newly.push(def);
  }
  if (newly.length > 0) {
    try {
      localStorage.setItem(ACHIEVEMENTS_KEY, JSON.stringify(current));
    } catch {
      // ignora
    }
    for (const fn of listeners) fn(newly);
  }
  return newly;
};

export const replaceUnlockedAchievements = (incoming: Record<string, number>): Record<AchievementId, number> => {
  const sanitized = {} as Record<AchievementId, number>;
  for (const [id, ts] of Object.entries(incoming)) {
    if (id in ACHIEVEMENT_BY_ID && typeof ts === 'number' && Number.isFinite(ts) && ts > 0) {
      sanitized[id as AchievementId] = ts;
    }
  }
  try {
    localStorage.setItem(ACHIEVEMENTS_KEY, JSON.stringify(sanitized));
  } catch {
    // ignora
  }
  return sanitized;
};

export interface MatchAchievementContext {
  won: boolean;
  variant: string;
  chaos: boolean;
  vsBot: boolean;
  botLevel?: number | null;
  maxBotLevel?: number;
  abilitiesPlayed: AbilityId[];
  drawsUsed: number;
  profile: LocalProfile;
}

/** Calcola tutti gli achievement sbloccati al termine di una partita. */
export const evaluateGameAchievements = (ctx: MatchAchievementContext): AchievementId[] => {
  const earned: AchievementId[] = [];
  const bases = ctx.abilitiesPlayed.map((id) => baseAbilityId(id));
  const countOf = (id: string) => bases.filter((b) => b === id).length;

  if (ctx.won) {
    earned.push('prima-vittoria');
    if (ctx.variant === 'discepoli') earned.push('vittoria-discepoli');
    if (ctx.chaos) earned.push('vittoria-caos');
    if (ctx.vsBot) earned.push('bot-battuto');
    if (ctx.vsBot && typeof ctx.botLevel === 'number' && ctx.botLevel >= (ctx.maxBotLevel ?? 6)) {
      earned.push('bot-maestro');
    }
    if (countOf('purga-purga') > 0) earned.push('purga-matto');
    if (countOf('rivolta') > 0) earned.push('rivolta-promozione');
    if (countOf('manda-la-mappa') > 0) earned.push('mappa-sorpresa');
    if (countOf('governo-fantoccio') > 0) earned.push('fantoccio-tattico');
  }
  if (countOf('ban-evasion') >= 3) earned.push('ban-evasion-tris');
  if (countOf('ronin') > 0) earned.push('ronin-ritorno');
  if (countOf('al-patibolo') > 0) earned.push('patibolo-reale');
  if (countOf('comunicato-in-maiuscolo') > 0) earned.push('comunicato-urlato');
  if (countOf('fuori-dai-piedi') > 0) earned.push('fuori-dai-piedi');
  if (countOf('colpo-di-stato') > 0) earned.push('colpo-di-stato');
  if (countOf('raggio-di-pippo') > 0) earned.push('raggio-di-pippo');
  if (countOf('cannonata') > 0) earned.push('cannonata');
  if (countOf('degradazione') > 0) earned.push('degradazione');
  if (countOf('cambio-di-colore') > 0) earned.push('cambio-di-colore');
  if (countOf('elezioni-anticipate') > 0) earned.push('elezioni-anticipate');
  if (countOf('alt-account') > 0) earned.push('alt-account');
  if (countOf('ricomincia-da-capo') > 0) earned.push('ricomincia-da-capo');
  if (countOf('linciaggio') > 0) earned.push('linciaggio');
  if (ctx.drawsUsed >= 5) earned.push('mano-piena');
  if (ctx.profile.bestStreak >= 3) earned.push('serie-3');
  if (ctx.profile.bestStreak >= 5) earned.push('serie-5');
  if (Object.keys(ctx.profile.abilities).length >= 9) earned.push('collezionista-carte');
  return earned;
};

export const evaluatePuzzleAchievements = (profile: LocalProfile): AchievementId[] => {
  const earned: AchievementId[] = [];
  if (profile.puzzlesSolved.length >= 1) earned.push('enigma-risolto');
  if (profile.stormBest >= 10) earned.push('tempesta-10');
  return earned;
};
