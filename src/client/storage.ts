const TOKEN_PREFIX = 'sdd.token.';
const NAME_KEY = 'sdd.name';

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
