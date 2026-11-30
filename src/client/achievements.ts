import { ABILITIES } from '../shared/abilities/index.ts';
import type { AbilityId } from '../shared/discepoli-types.ts';
import type { SynthNote } from '../shared/themes.ts';
import type { GameOutcome, PlayerProfile, StorageLike } from './profile.ts';

export const ACHIEVEMENT_IDS = [
  'prima-vittoria',
  'vittoria-discepoli',
  'vittoria-caos',
  'purga-matto',
  'rivolta-promozione',
  'ban-evasion-tris',
  'ronin-ritorno',
  'patibolo-reale',
  'mappa-sorpresa',
  'comunicato-urlato',
  'fantoccio-tattico',
  'fuori-dai-piedi',
  'mano-piena',
  'serie-3',
  'serie-5',
  'bot-battuto',
  'bot-maestro',
  'enigma-risolto',
  'tempesta-10',
  'collezionista-carte',
] as const;

export type AchievementId = (typeof ACHIEVEMENT_IDS)[number];

export interface AchievementDef {
  id: AchievementId;
  title: string;
  description: string;
  category: 'vittorie' | 'abilita' | 'sfide';
}

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: 'prima-vittoria', title: 'Prima Vittoria', description: 'Vinci la tua prima partita.', category: 'vittorie' },
  { id: 'vittoria-discepoli', title: 'Maestro dei Discepoli', description: 'Vinci una partita in modalità Discepoli.', category: 'vittorie' },
  { id: 'vittoria-caos', title: 'Figlio del Caos', description: 'Vinci una partita con la modalità Caos attiva.', category: 'vittorie' },
  { id: 'purga-matto', title: 'Purga Finale', description: 'Vinci per scacco matto dopo aver giocato Purga Purga.', category: 'abilita' },
  { id: 'rivolta-promozione', title: 'Rivoluzione', description: 'Gioca Rivolta e promuovi un pedone nella stessa partita.', category: 'abilita' },
  { id: 'ban-evasion-tris', title: 'Doppio Salto', description: 'Gioca Ban evasion durante una partita.', category: 'abilita' },
  { id: 'ronin-ritorno', title: 'Ritorno del Ronin', description: 'Riporta in campo un pezzo catturato con Ronin.', category: 'abilita' },
  { id: 'patibolo-reale', title: 'Al Patibolo!', description: 'Elimina un pezzo avversario con Al Patibolo.', category: 'abilita' },
  { id: 'mappa-sorpresa', title: 'Mappa a Sorpresa', description: 'Teletrasporta una Torre con Manda la mappa.', category: 'abilita' },
  { id: 'comunicato-urlato', title: 'COMUNICATO!', description: 'Gioca Comunicato in maiuscolo.', category: 'abilita' },
  { id: 'fantoccio-tattico', title: 'Burattinaio', description: 'Scambia due pezzi con Governo fantoccio.', category: 'abilita' },
  { id: 'fuori-dai-piedi', title: 'Fuori dai piedi!', description: 'Usa Fuori dai piedi per spostare un pezzo avversario.', category: 'abilita' },
  { id: 'mano-piena', title: 'Mano Piena', description: 'Tieni 5 o più carte in mano contemporaneamente.', category: 'sfide' },
  { id: 'serie-3', title: 'In Serie', description: 'Vinci 3 partite consecutive.', category: 'vittorie' },
  { id: 'serie-5', title: 'Inarrestabile', description: 'Vinci 5 partite consecutive.', category: 'vittorie' },
  { id: 'bot-battuto', title: 'Umano vs Macchina', description: 'Batti il Bot Stockfish a qualsiasi livello.', category: 'sfide' },
  { id: 'bot-maestro', title: 'Sfida al Maestro', description: 'Batti il Bot Stockfish a livello Maestro o Gran Maestro.', category: 'sfide' },
  { id: 'enigma-risolto', title: 'Mente Tattica', description: 'Risolvi un enigma tattico.', category: 'sfide' },
  { id: 'tempesta-10', title: 'Occhio del Ciclone', description: 'Raggiungi 10 punti nella Tempesta Tattica.', category: 'sfide' },
  { id: 'collezionista-carte', title: 'Collezionista', description: 'Gioca tutte e 9 le abilità dei Discepoli almeno una volta.', category: 'abilita' },
];

export const ACHIEVEMENT_MAP: Record<AchievementId, AchievementDef> = Object.fromEntries(
  ACHIEVEMENTS.map((a) => [a.id, a]),
) as Record<AchievementId, AchievementDef>;

export const ACHIEVEMENTS_STORAGE_KEY = 'sdd.achievements.v1';

/** Fanfara breve per lo sblocco di un Traguardo. */
export const ACHIEVEMENT_FANFARE: readonly SynthNote[] = [
  { freq: 523.25, duration: 0.11, type: 'triangle', gain: 0.22, delay: 0 },
  { freq: 659.25, duration: 0.11, type: 'triangle', gain: 0.22, delay: 0.09 },
  { freq: 783.99, duration: 0.14, type: 'triangle', gain: 0.24, delay: 0.18 },
  { freq: 1046.5, duration: 0.26, type: 'triangle', gain: 0.26, delay: 0.29 },
];

export type UnlockedAchievements = Partial<Record<AchievementId, number>>;

const defaultStorage = (): StorageLike | null => {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
};

export const loadAchievements = (storage: StorageLike | null = defaultStorage()): UnlockedAchievements => {
  if (!storage) return {};
  try {
    const raw = storage.getItem(ACHIEVEMENTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: UnlockedAchievements = {};
    for (const id of ACHIEVEMENT_IDS) {
      const val = parsed[id];
      if (typeof val === 'number' && Number.isFinite(val)) clean[id] = val;
    }
    return clean;
  } catch {
    return {};
  }
};

export const saveAchievements = (
  unlocked: UnlockedAchievements,
  storage: StorageLike | null = defaultStorage(),
): void => {
  if (!storage) return;
  try {
    storage.setItem(ACHIEVEMENTS_STORAGE_KEY, JSON.stringify(unlocked));
  } catch {
    // ignore storage errors
  }
};

/**
 * Sblocca gli ID passati se non già sbloccati e ritorna solo i nuovi sbloccati.
 * Usato anche come hook diretto per `enigma-risolto` e `tempesta-10`.
 */
export const unlockAchievements = (
  ids: readonly AchievementId[],
  storage: StorageLike | null = defaultStorage(),
  now = Date.now(),
): AchievementId[] => {
  if (ids.length === 0) return [];
  const current = loadAchievements(storage);
  const newlyUnlocked: AchievementId[] = [];
  for (const id of ids) {
    if (current[id] === undefined) {
      current[id] = now;
      newlyUnlocked.push(id);
    }
  }
  if (newlyUnlocked.length > 0) saveAchievements(current, storage);
  return newlyUnlocked;
};

export const unlockAchievement = (
  id: AchievementId,
  storage: StorageLike | null = defaultStorage(),
  now = Date.now(),
): boolean => unlockAchievements([id], storage, now).length > 0;

const ABILITY_TO_ACHIEVEMENT: Partial<Record<AbilityId, AchievementId>> = {
  'ban-evasion': 'ban-evasion-tris',
  ronin: 'ronin-ritorno',
  'al-patibolo': 'patibolo-reale',
  'manda-la-mappa': 'mappa-sorpresa',
  'comunicato-in-maiuscolo': 'comunicato-urlato',
  'governo-fantoccio': 'fantoccio-tattico',
  'fuori-dai-piedi': 'fuori-dai-piedi',
};

export interface InGameAchievementContext {
  handCount: number;
  abilitiesPlayed: readonly AbilityId[];
  promotedPawn: boolean;
}

export const evaluateInGameAchievements = (ctx: InGameAchievementContext): AchievementId[] => {
  const earned = new Set<AchievementId>();
  if (ctx.handCount >= 5) earned.add('mano-piena');
  for (const aid of ctx.abilitiesPlayed) {
    const mapped = ABILITY_TO_ACHIEVEMENT[aid];
    if (mapped) earned.add(mapped);
  }
  if (ctx.promotedPawn && ctx.abilitiesPlayed.includes('rivolta')) {
    earned.add('rivolta-promozione');
  }
  return [...earned];
};

export interface EndGameAchievementContext {
  variant: string;
  chaos: boolean;
  botLevel: number | null;
  outcome: GameOutcome;
  reason: string;
  abilitiesPlayed: readonly AbilityId[];
  promotedPawn: boolean;
  handCount: number;
  profile: PlayerProfile;
}

const ALL_ABILITY_IDS = Object.keys(ABILITIES) as AbilityId[];

export const evaluateEndGameAchievements = (ctx: EndGameAchievementContext): AchievementId[] => {
  const earned = new Set<AchievementId>(
    evaluateInGameAchievements({
      handCount: ctx.handCount,
      abilitiesPlayed: ctx.abilitiesPlayed,
      promotedPawn: ctx.promotedPawn,
    }),
  );

  if (ctx.outcome === 'win') {
    earned.add('prima-vittoria');
    if (ctx.variant === 'discepoli') earned.add('vittoria-discepoli');
    if (ctx.chaos) earned.add('vittoria-caos');
    if (ctx.reason === 'checkmate' && ctx.abilitiesPlayed.includes('purga-purga')) {
      earned.add('purga-matto');
    }
    if (ctx.botLevel !== null) {
      earned.add('bot-battuto');
      if (ctx.botLevel >= 5) earned.add('bot-maestro');
    }
  }

  if (ctx.profile.bestStreak >= 3) earned.add('serie-3');
  if (ctx.profile.bestStreak >= 5) earned.add('serie-5');

  const playedAll = ALL_ABILITY_IDS.every((aid) => (ctx.profile.abilities[aid]?.uses ?? 0) > 0);
  if (playedAll) earned.add('collezionista-carte');

  return [...earned];
};

export const badgeImageUrl = (id: AchievementId): string => `/badges/${id}.svg`;
