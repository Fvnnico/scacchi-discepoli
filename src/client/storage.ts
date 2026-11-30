const TOKEN_PREFIX = 'sdd.token.';
const NAME_KEY = 'sdd.name';
const VISUAL_THEME_KEY = 'sdd.visualTheme';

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
