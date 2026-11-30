const TOKEN_PREFIX = 'sdd.token.';
const NAME_KEY = 'sdd.name';
const VISUAL_THEME_KEY = 'sdd.visualTheme';
const AUDIO_MUTED_KEY = 'sdd.audio.muted';
const AUDIO_VOLUME_KEY = 'sdd.audio.volume';
const EMOTES_MUTED_KEY = 'sdd.emotesMuted';

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const write = (key: string, value: string): void => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // modalità privata o spazio pieno: la partita funziona lo stesso
  }
};

export const getToken = (gameId: string): string | null => read(TOKEN_PREFIX + gameId);
export const saveToken = (gameId: string, token: string): void => write(TOKEN_PREFIX + gameId, token);
export const getName = (): string => read(NAME_KEY) ?? '';
export const saveName = (name: string): void => write(NAME_KEY, name);
export const getVisualTheme = (): string | null => read(VISUAL_THEME_KEY);
export const saveVisualTheme = (themeId: string): void => write(VISUAL_THEME_KEY, themeId);

export const getAudioMuted = (): boolean => read(AUDIO_MUTED_KEY) === '1';
export const saveAudioMuted = (muted: boolean): void => write(AUDIO_MUTED_KEY, muted ? '1' : '0');

export const getAudioVolume = (): number => {
  const raw = Number(read(AUDIO_VOLUME_KEY));
  return Number.isFinite(raw) && raw >= 0 && raw <= 1 ? raw : 1;
};
export const saveAudioVolume = (volume: number): void => write(AUDIO_VOLUME_KEY, String(Math.min(1, Math.max(0, volume))));

export const getEmotesMuted = (): boolean => read(EMOTES_MUTED_KEY) === '1';
export const saveEmotesMuted = (muted: boolean): void => write(EMOTES_MUTED_KEY, muted ? '1' : '0');

/** Configurazione di una partita contro il bot: livello scelto e token del posto del bot (dopo l'ingresso). */
export interface BotConfig {
  level: number;
  token?: string;
}

const BOT_PREFIX = 'sdd.bot.';

export const getBotConfig = (gameId: string): BotConfig | null => {
  const raw = read(BOT_PREFIX + gameId);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<BotConfig>;
    if (typeof parsed.level !== 'number') return null;
    return { level: parsed.level, ...(typeof parsed.token === 'string' ? { token: parsed.token } : {}) };
  } catch {
    return null;
  }
};

export const saveBotConfig = (gameId: string, config: BotConfig): void =>
  write(BOT_PREFIX + gameId, JSON.stringify(config));

// ── Progressi Enigma del Giorno e Tempesta di Abilità ──────────────────────
const ENIGMA_SOLVED_KEY = 'sdd.enigma.solved';
const ENIGMA_STREAK_KEY = 'sdd.enigma.streak';
const ENIGMA_LAST_DAY_KEY = 'sdd.enigma.lastDay';
const ENIGMA_COUNT_KEY = 'enigmaRisolti';
const TEMPESTA_RECORD_KEY = 'tempestaRecord';
const TEMPESTA_COMBO_KEY = 'sdd.tempesta.maxCombo';

export interface EnigmaProgress {
  solvedIds: string[];
  enigmaRisolti: number;
  streak: number;
  lastDailyDay: string | null;
}

const dispatchProgress = (detail: Record<string, unknown>): void => {
  try {
    window.dispatchEvent(new CustomEvent('sdd:progress', { detail }));
  } catch {
    // ambiente senza window (es. test)
  }
};

export const getEnigmaProgress = (): EnigmaProgress => {
  let solvedIds: string[] = [];
  const raw = read(ENIGMA_SOLVED_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) solvedIds = parsed.filter((x): x is string => typeof x === 'string');
    } catch {
      solvedIds = [];
    }
  }
  const streak = Math.max(0, Number(read(ENIGMA_STREAK_KEY)) || 0);
  const lastDailyDay = read(ENIGMA_LAST_DAY_KEY);
  return { solvedIds, enigmaRisolti: solvedIds.length, streak, lastDailyDay };
};

const isYesterday = (prev: string, today: string): boolean => {
  const a = new Date(`${prev}T00:00:00Z`).getTime();
  const b = new Date(`${today}T00:00:00Z`).getTime();
  return Number.isFinite(a) && Number.isFinite(b) && Math.round((b - a) / 86_400_000) === 1;
};

export const recordEnigmaSolved = (puzzleId: string, dailyDateKey?: string): EnigmaProgress => {
  const cur = getEnigmaProgress();
  const solvedSet = new Set(cur.solvedIds);
  solvedSet.add(puzzleId);
  const solvedIds = [...solvedSet];
  write(ENIGMA_SOLVED_KEY, JSON.stringify(solvedIds));
  write(ENIGMA_COUNT_KEY, String(solvedIds.length));

  let streak = cur.streak;
  let lastDailyDay = cur.lastDailyDay;
  if (dailyDateKey && lastDailyDay !== dailyDateKey) {
    streak = lastDailyDay && isYesterday(lastDailyDay, dailyDateKey) ? streak + 1 : 1;
    lastDailyDay = dailyDateKey;
    write(ENIGMA_STREAK_KEY, String(streak));
    write(ENIGMA_LAST_DAY_KEY, lastDailyDay);
  }

  const next: EnigmaProgress = { solvedIds, enigmaRisolti: solvedIds.length, streak, lastDailyDay };
  dispatchProgress({ kind: 'enigma', ...next });
  return next;
};

export const getTempestaRecord = (): number => Math.max(0, Number(read(TEMPESTA_RECORD_KEY)) || 0);
export const getTempestaMaxCombo = (): number => Math.max(0, Number(read(TEMPESTA_COMBO_KEY)) || 0);

export const saveTempestaResult = (score: number, maxCombo: number): { record: number; bestCombo: number; isNewRecord: boolean } => {
  const prevRecord = getTempestaRecord();
  const prevCombo = getTempestaMaxCombo();
  const isNewRecord = score > prevRecord;
  const record = Math.max(prevRecord, score);
  const bestCombo = Math.max(prevCombo, maxCombo);
  write(TEMPESTA_RECORD_KEY, String(record));
  write(TEMPESTA_COMBO_KEY, String(bestCombo));
  dispatchProgress({ kind: 'tempesta', score, maxCombo, tempestaRecord: record, bestCombo, isNewRecord });
  return { record, bestCombo, isNewRecord };
};
