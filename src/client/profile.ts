import { ABILITIES } from '../shared/abilities/index.ts';
import type { AbilityId } from '../shared/discepoli-types.ts';

export type ProfileMode = 'classic' | 'discepoli' | 'caos' | 'bot';
export type GameOutcome = 'win' | 'loss' | 'draw';

export interface ModeStats {
  games: number;
  wins: number;
  losses: number;
  draws: number;
}

export interface AbilityStat {
  /** Numero di partite in cui il giocatore ha usato questa abilità. */
  games: number;
  /** Numero di vittorie tra quelle partite. */
  wins: number;
  /** Utilizzi totali (anche multipli nella stessa partita). */
  uses: number;
}

export interface CharacterStat {
  games: number;
  wins: number;
}

export interface PlayerProfile {
  version: 1;
  recordedGameIds: string[];
  totalGames: number;
  wins: number;
  losses: number;
  draws: number;
  byMode: Record<ProfileMode, ModeStats>;
  abilities: Partial<Record<AbilityId, AbilityStat>>;
  characters: Partial<Record<string, CharacterStat>>;
  currentStreak: number;
  bestStreak: number;
  botLevelsBeaten: number[];
  updatedAt: number;
}

export interface GameSummaryInput {
  gameId: string;
  variant: string;
  chaos: boolean;
  botLevel: number | null;
  outcome: GameOutcome;
  abilitiesPlayed: readonly AbilityId[];
  abilitiesChosen?: readonly AbilityId[];
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const PROFILE_STORAGE_KEY = 'sdd.profile.v1';

const emptyModeStats = (): ModeStats => ({ games: 0, wins: 0, losses: 0, draws: 0 });

export const createEmptyProfile = (): PlayerProfile => ({
  version: 1,
  recordedGameIds: [],
  totalGames: 0,
  wins: 0,
  losses: 0,
  draws: 0,
  byMode: {
    classic: emptyModeStats(),
    discepoli: emptyModeStats(),
    caos: emptyModeStats(),
    bot: emptyModeStats(),
  },
  abilities: {},
  characters: {},
  currentStreak: 0,
  bestStreak: 0,
  botLevelsBeaten: [],
  updatedAt: 0,
});

const defaultStorage = (): StorageLike | null => {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
};

export const loadProfile = (storage: StorageLike | null = defaultStorage()): PlayerProfile => {
  if (!storage) return createEmptyProfile();
  try {
    const raw = storage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return createEmptyProfile();
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    const base = createEmptyProfile();
    return {
      ...base,
      ...parsed,
      version: 1,
      recordedGameIds: Array.isArray(parsed.recordedGameIds) ? parsed.recordedGameIds : [],
      byMode: {
        classic: { ...emptyModeStats(), ...parsed.byMode?.classic },
        discepoli: { ...emptyModeStats(), ...parsed.byMode?.discepoli },
        caos: { ...emptyModeStats(), ...parsed.byMode?.caos },
        bot: { ...emptyModeStats(), ...parsed.byMode?.bot },
      },
      abilities: parsed.abilities && typeof parsed.abilities === 'object' ? { ...parsed.abilities } : {},
      characters: parsed.characters && typeof parsed.characters === 'object' ? { ...parsed.characters } : {},
      botLevelsBeaten: Array.isArray(parsed.botLevelsBeaten)
        ? [...new Set(parsed.botLevelsBeaten.filter((n) => typeof n === 'number'))].sort((a, b) => a - b)
        : [],
    };
  } catch {
    return createEmptyProfile();
  }
};

export const saveProfile = (profile: PlayerProfile, storage: StorageLike | null = defaultStorage()): void => {
  if (!storage) return;
  try {
    storage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // spazio esaurito o modalità privata
  }
};

export const resolveProfileMode = (variant: string, chaos: boolean, botLevel: number | null): ProfileMode => {
  if (botLevel !== null) return 'bot';
  if (chaos) return 'caos';
  if (variant === 'discepoli') return 'discepoli';
  return 'classic';
};

export const applyGameToProfile = (
  current: PlayerProfile,
  input: GameSummaryInput,
  now = Date.now(),
): { profile: PlayerProfile; recorded: boolean } => {
  if (!input.gameId || current.recordedGameIds.includes(input.gameId)) {
    return { profile: current, recorded: false };
  }

  const mode = resolveProfileMode(input.variant, input.chaos, input.botLevel);
  const modePrev = current.byMode[mode];
  const isWin = input.outcome === 'win';
  const isLoss = input.outcome === 'loss';
  const isDraw = input.outcome === 'draw';

  const nextMode: ModeStats = {
    games: modePrev.games + 1,
    wins: modePrev.wins + (isWin ? 1 : 0),
    losses: modePrev.losses + (isLoss ? 1 : 0),
    draws: modePrev.draws + (isDraw ? 1 : 0),
  };

  const nextStreak = isWin ? current.currentStreak + 1 : 0;
  const nextBestStreak = Math.max(current.bestStreak, nextStreak);

  const nextAbilities: Partial<Record<AbilityId, AbilityStat>> = { ...current.abilities };
  const useCounts = new Map<AbilityId, number>();
  for (const aid of input.abilitiesPlayed) {
    useCounts.set(aid, (useCounts.get(aid) ?? 0) + 1);
  }
  for (const [aid, uses] of useCounts) {
    const prev = nextAbilities[aid] ?? { games: 0, wins: 0, uses: 0 };
    nextAbilities[aid] = {
      games: prev.games + 1,
      wins: prev.wins + (isWin ? 1 : 0),
      uses: prev.uses + uses,
    };
  }

  const nextCharacters: Partial<Record<string, CharacterStat>> = { ...current.characters };
  const usedCharIds = new Set<string>();
  for (const aid of [...input.abilitiesPlayed, ...(input.abilitiesChosen ?? [])]) {
    const charId = ABILITIES[aid]?.characterId;
    if (charId) usedCharIds.add(charId);
  }
  for (const charId of usedCharIds) {
    const prev = nextCharacters[charId] ?? { games: 0, wins: 0 };
    nextCharacters[charId] = {
      games: prev.games + 1,
      wins: prev.wins + (isWin ? 1 : 0),
    };
  }

  const nextBotLevels =
    isWin && input.botLevel !== null && !current.botLevelsBeaten.includes(input.botLevel)
      ? [...current.botLevelsBeaten, input.botLevel].sort((a, b) => a - b)
      : current.botLevelsBeaten;

  const profile: PlayerProfile = {
    ...current,
    recordedGameIds: [...current.recordedGameIds.slice(-499), input.gameId],
    totalGames: current.totalGames + 1,
    wins: current.wins + (isWin ? 1 : 0),
    losses: current.losses + (isLoss ? 1 : 0),
    draws: current.draws + (isDraw ? 1 : 0),
    byMode: {
      ...current.byMode,
      [mode]: nextMode,
    },
    abilities: nextAbilities,
    characters: nextCharacters,
    currentStreak: nextStreak,
    bestStreak: nextBestStreak,
    botLevelsBeaten: nextBotLevels,
    updatedAt: now,
  };

  return { profile, recorded: true };
};

export const recordGameResult = (
  input: GameSummaryInput,
  storage: StorageLike | null = defaultStorage(),
  now = Date.now(),
): { profile: PlayerProfile; recorded: boolean } => {
  const current = loadProfile(storage);
  const res = applyGameToProfile(current, input, now);
  if (res.recorded) saveProfile(res.profile, storage);
  return res;
};

export const winRatePercent = (wins: number, games: number): number =>
  games <= 0 ? 0 : Math.round((wins / games) * 100);

export const favoriteCharacterId = (profile: PlayerProfile): string | null => {
  let bestId: string | null = null;
  let bestGames = -1;
  let bestWins = -1;
  for (const [charId, stat] of Object.entries(profile.characters)) {
    if (!stat || stat.games <= 0) continue;
    if (stat.games > bestGames || (stat.games === bestGames && stat.wins > bestWins)) {
      bestId = charId;
      bestGames = stat.games;
      bestWins = stat.wins;
    }
  }
  return bestId;
};
