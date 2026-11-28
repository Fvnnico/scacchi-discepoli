import { randomBytes } from 'node:crypto';

const ALPHABET = '23456789abcdefghijkmnpqrstuvwxyz';

/** Codice partita: 9 caratteri da 32 simboli (45 bit). Corto da incollare, non indovinabile. */
export const newGameId = (): string => {
  let id = '';
  for (const byte of randomBytes(9)) id += ALPHABET[byte % ALPHABET.length];
  return id;
};

export const newToken = (): string => randomBytes(24).toString('base64url');
