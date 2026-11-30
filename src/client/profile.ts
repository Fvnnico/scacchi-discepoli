import { ABILITIES } from '../shared/abilities/index.ts';
import { baseAbilityId, type AbilityId, type BaseAbilityId } from '../shared/discepoli-types.ts';

const PROFILE_KEY = 'sdd.profile.v1';

export type ModeBucket = 'classic' | 'discepoli' | 'caos' | 'bot';

export interface ModeStats {
  played: number;
  won: number;
  drawn: number;
  lost: number;
}

export interface AbilityStat {
  used: number;
  won: number;
}

export interface LocalProfile {
  recordedGames: string[];
  modes: Record<ModeBucket, ModeStats>;
  abilities: Partial<Record<BaseAbilityId, AbilityStat>>;
  currentStreak: number;
  bestStreak: number;
  botLevelsBeaten: number[];
  puzzlesSolved: string[];
  dailyStreak: number;
  lastDailyDate: string | null;
  stormBest: number;
}

const emptyMode = (): ModeStats => ({ played: 0, won: 0, drawn: 0, lost: 0 });

export const emptyProfile = (): LocalProfile => ({
  recordedGames: [],
  modes: {
    classic: emptyMode(),
    discepoli: emptyMode(),
    caos: emptyMode(),
    bot: emptyMode(),
  },
  abilities: {},
  currentStreak: 0,
  bestStreak: 0,
  botLevelsBeaten: [],
  puzzlesSolved: [],
  dailyStreak: 0,
  lastDailyDate: null,
  stormBest: 0,
});

export const getProfile = (): LocalProfile => {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return emptyProfile();
    const parsed = JSON.parse(raw) as Partial<LocalProfile>;
    const base = emptyProfile();
    return {
      ...base,
      ...parsed,
      modes: { ...base.modes, ...(parsed.modes ?? {}) },
      abilities: { ...(parsed.abilities ?? {}) },
      recordedGames: Array.isArray(parsed.recordedGames) ? parsed.recordedGames : [],
      botLevelsBeaten: Array.isArray(parsed.botLevelsBeaten) ? parsed.botLevelsBeaten : [],
      puzzlesSolved: Array.isArray(parsed.puzzlesSolved) ? parsed.puzzlesSolved : [],
    };
  } catch {
    return emptyProfile();
  }
};

export const saveProfile = (profile: LocalProfile): void => {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // storage non disponibile
  }
};

export interface GameRecordInput {
  gameId: string;
  variant: string;
  chaos: boolean;
  vsBot: boolean;
  botLevel?: number | null;
  outcome: 'win' | 'loss' | 'draw';
  abilitiesUsed: AbilityId[];
}

/** Registra una partita conclusa nel profilo locale (idempotente per gameId). */
export const recordGameOutcome = (input: GameRecordInput, current: LocalProfile = getProfile()): { profile: LocalProfile; added: boolean } => {
  if (current.recordedGames.includes(input.gameId)) return { profile: current, added: false };
  const next: LocalProfile = {
    ...current,
    recordedGames: [...current.recordedGames.slice(-499), input.gameId],
    modes: {
      classic: { ...current.modes.classic },
      discepoli: { ...current.modes.discepoli },
      caos: { ...current.modes.caos },
      bot: { ...current.modes.bot },
    },
    abilities: { ...current.abilities },
    botLevelsBeaten: [...current.botLevelsBeaten],
    puzzlesSolved: [...current.puzzlesSolved],
  };

  const buckets: ModeBucket[] = [];
  if (input.variant === 'discepoli') buckets.push('discepoli');
  else buckets.push('classic');
  if (input.chaos) buckets.push('caos');
  if (input.vsBot) buckets.push('bot');

  for (const b of buckets) {
    next.modes[b].played += 1;
    if (input.outcome === 'win') next.modes[b].won += 1;
    else if (input.outcome === 'draw') next.modes[b].drawn += 1;
    else next.modes[b].lost += 1;
  }

  if (input.outcome === 'win') {
    next.currentStreak += 1;
    next.bestStreak = Math.max(next.bestStreak, next.currentStreak);
    if (input.vsBot && typeof input.botLevel === 'number' && !next.botLevelsBeaten.includes(input.botLevel)) {
      next.botLevelsBeaten.push(input.botLevel);
      next.botLevelsBeaten.sort((a, b) => a - b);
    }
  } else if (input.outcome === 'loss') {
    next.currentStreak = 0;
  }

  const uniqueBase = [...new Set(input.abilitiesUsed.map((id) => baseAbilityId(id)))];
  for (const aid of uniqueBase) {
    const prev = next.abilities[aid] ?? { used: 0, won: 0 };
    next.abilities[aid] = { used: prev.used + 1, won: prev.won + (input.outcome === 'win' ? 1 : 0) };
  }

  saveProfile(next);
  return { profile: next, added: true };
};

export const recordPuzzleSolved = (puzzleId: string, dailyDateKey?: string): LocalProfile => {
  const profile = getProfile();
  if (!profile.puzzlesSolved.includes(puzzleId)) profile.puzzlesSolved.push(puzzleId);
  if (dailyDateKey && profile.lastDailyDate !== dailyDateKey) {
    const prev = profile.lastDailyDate ? new Date(`${profile.lastDailyDate}T00:00:00Z`).getTime() : 0;
    const curr = new Date(`${dailyDateKey}T00:00:00Z`).getTime();
    profile.dailyStreak = prev && curr - prev === 86_400_000 ? profile.dailyStreak + 1 : 1;
    profile.lastDailyDate = dailyDateKey;
  }
  saveProfile(profile);
  return profile;
};

export const recordStormScore = (score: number): LocalProfile => {
  const profile = getProfile();
  if (score > profile.stormBest) profile.stormBest = score;
  saveProfile(profile);
  return profile;
};

export const totalGames = (profile: LocalProfile): ModeStats => ({
  played: profile.modes.classic.played + profile.modes.discepoli.played,
  won: profile.modes.classic.won + profile.modes.discepoli.won,
  drawn: profile.modes.classic.drawn + profile.modes.discepoli.drawn,
  lost: profile.modes.classic.lost + profile.modes.discepoli.lost,
});

/** Personaggio preferito calcolato dalle abilità più usate. */
export const favoriteCharacterId = (profile: LocalProfile): string | null => {
  const counts = new Map<string, number>();
  for (const [aid, stat] of Object.entries(profile.abilities)) {
    const mod = ABILITIES[aid as AbilityId];
    if (!mod || !stat) continue;
    counts.set(mod.characterId, (counts.get(mod.characterId) ?? 0) + stat.used);
  }
  let best: string | null = null;
  let bestCount = 0;
  for (const [cid, count] of counts) {
    if (count > bestCount) {
      best = cid;
      bestCount = count;
    }
  }
  return best;
};

export interface ProfileBackupV1 {
  version: 1;
  exportedAt: string;
  name?: string;
  profile: LocalProfile;
  achievements: Record<string, number>;
}

const sanitizeMode = (raw: unknown): ModeStats => {
  const m = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  return { played: n(m.played), won: n(m.won), drawn: n(m.drawn), lost: n(m.lost) };
};

/** Serializza profilo, nome e traguardi in JSON portabile per il backup cross-device. */
export const exportProfileJson = (
  profile: LocalProfile,
  achievements: Record<string, number>,
  name?: string,
): string => {
  const backup: ProfileBackupV1 = {
    version: 1,
    exportedAt: new Date().toISOString(),
    ...(name ? { name } : {}),
    profile,
    achievements,
  };
  return JSON.stringify(backup, null, 2);
};

/** Valida e normalizza un file di backup JSON prima di sovrascrivere lo stato locale. */
export const parseProfileBackup = (
  raw: string,
): { ok: true; data: ProfileBackupV1 } | { ok: false; error: string } => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'File JSON non valido.' };
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return { ok: false, error: 'Formato backup non riconosciuto.' };
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.version !== 1 || typeof obj.profile !== 'object' || obj.profile === null) {
    return { ok: false, error: 'Versione backup non supportata (attesa versione 1).' };
  }
  const p = obj.profile as Record<string, unknown>;
  const modesRaw = typeof p.modes === 'object' && p.modes !== null ? (p.modes as Record<string, unknown>) : {};
  const abilitiesRaw =
    typeof p.abilities === 'object' && p.abilities !== null ? (p.abilities as Record<string, unknown>) : {};
  const abilities: Partial<Record<BaseAbilityId, AbilityStat>> = {};
  for (const [k, v] of Object.entries(abilitiesRaw)) {
    if (!(k in ABILITIES) || typeof v !== 'object' || v === null) continue;
    const s = v as Record<string, unknown>;
    const used = typeof s.used === 'number' && Number.isFinite(s.used) && s.used >= 0 ? Math.floor(s.used) : 0;
    const won = typeof s.won === 'number' && Number.isFinite(s.won) && s.won >= 0 ? Math.floor(s.won) : 0;
    if (used > 0) abilities[k as BaseAbilityId] = { used, won: Math.min(won, used) };
  }
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  const strList = (v: unknown, max: number) =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, max) : [];
  const numList = (v: unknown) =>
    Array.isArray(v)
      ? [...new Set(v.filter((x): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 1 && x <= 10))]
      : [];

  const profile: LocalProfile = {
    recordedGames: strList(p.recordedGames, 500),
    modes: {
      classic: sanitizeMode(modesRaw.classic),
      discepoli: sanitizeMode(modesRaw.discepoli),
      caos: sanitizeMode(modesRaw.caos),
      bot: sanitizeMode(modesRaw.bot),
    },
    abilities,
    currentStreak: num(p.currentStreak),
    bestStreak: num(p.bestStreak),
    botLevelsBeaten: numList(p.botLevelsBeaten),
    puzzlesSolved: strList(p.puzzlesSolved, 500),
    dailyStreak: num(p.dailyStreak),
    lastDailyDate: typeof p.lastDailyDate === 'string' ? p.lastDailyDate : null,
    stormBest: num(p.stormBest),
  };

  const achievements: Record<string, number> = {};
  if (typeof obj.achievements === 'object' && obj.achievements !== null) {
    for (const [k, v] of Object.entries(obj.achievements as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) achievements[k] = v;
    }
  }

  return {
    ok: true,
    data: {
      version: 1,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
      ...(typeof obj.name === 'string' && obj.name.trim() ? { name: obj.name.trim().slice(0, 24) } : {}),
      profile,
      achievements,
    },
  };
};
