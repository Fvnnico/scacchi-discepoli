const TOKEN_PREFIX = 'sdd.token.';
const NAME_KEY = 'sdd.name';
const VISUAL_THEME_KEY = 'sdd.visualTheme';
const AUDIO_MUTED_KEY = 'sdd.audio.muted';
const AUDIO_VOLUME_KEY = 'sdd.audio.volume';
const EMOTES_MUTED_KEY = 'sdd.emotesMuted';
const REDUCED_MOTION_KEY = 'sdd.reducedMotion';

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

export const getReducedMotion = (): boolean => {
  const saved = read(REDUCED_MOTION_KEY);
  if (saved === '1') return true;
  if (saved === '0') return false;
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
};

export const REDUCED_MOTION_CHANGE_EVENT = 'sdd-reduced-motion-change';

export const applyReducedMotion = (enabled: boolean): void => {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.reducedMotion = enabled ? 'true' : 'false';
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(REDUCED_MOTION_CHANGE_EVENT, { detail: enabled }));
  }
};

export const saveReducedMotion = (enabled: boolean): void => {
  write(REDUCED_MOTION_KEY, enabled ? '1' : '0');
  applyReducedMotion(enabled);
};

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
