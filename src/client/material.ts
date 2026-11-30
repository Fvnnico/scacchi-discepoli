import type { Role } from 'chessops/types';
import type { Color, Played, Position } from '../shared/variant.ts';
import { characterArtUrl, pieceBoard } from './pieceIdentity.ts';
import type { Theme } from '../shared/themes.ts';

const CHAR_ROLE: Record<string, Role> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const ROLE_VALUE: Record<Role, number> = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 0 };
/** Ordine di visualizzazione nel vassoio, dal pezzo di maggior valore al minore. */
export const ROLE_DISPLAY_ORDER: Role[] = ['queen', 'rook', 'bishop', 'knight', 'pawn'];

const roleAt = (fen: string, square: string): { color: Color; role: Role } | null => {
  const ch = pieceBoard(fen).get(square);
  if (!ch) return null;
  const role = CHAR_ROLE[ch.toLowerCase()];
  if (!role) return null;
  return { color: ch === ch.toUpperCase() ? 'white' : 'black', role };
};

/**
 * Pezzi catturati da ciascun colore (i "trofei" da mostrare nel suo vassoio),
 * ricostruiti fino alla posizione `positions[upTo]` compresa.
 * Nella variante Discepoli usa `extra.capturedOwn`, già tenuto autoritativo
 * dal motore (comprende le catture per abilità e si corregge da sola quando
 * Ronin fa rinascere un pezzo); in Classica non c'è `extra`, quindi si
 * ricostruisce dalla cronologia delle mosse giocate.
 */
export const capturedTrophies = (
  positions: readonly Position[],
  plays: readonly Played[],
  upTo: number,
): Record<Color, Role[]> => {
  const current = positions[upTo];
  if (current?.extra) {
    return { white: [...current.extra.capturedOwn.black], black: [...current.extra.capturedOwn.white] };
  }
  const trophies: Record<Color, Role[]> = { white: [], black: [] };
  for (let i = 0; i < upTo; i += 1) {
    const played = plays[i];
    const before = positions[i];
    if (!played?.capture || !before) continue;
    const mover = before.turn;
    const from = played.uci.slice(0, 2);
    const to = played.uci.slice(2, 4);
    const landing = roleAt(before.fen, to) ?? roleAt(before.fen, to[0] + from[1]);
    if (landing) trophies[mover].push(landing.role);
  }
  return trophies;
};

export const materialValue = (roles: readonly Role[]): number =>
  roles.reduce((sum, role) => sum + ROLE_VALUE[role], 0);

const ROLE_LETTER: Record<Role, string> = { pawn: 'P', knight: 'N', bishop: 'B', rook: 'R', queen: 'Q', king: 'K' };

/** URL dell'icona per un pezzo fuori scacchiera (vassoio catture, a prescindere dalla casa). */
export const pieceIconUrl = (theme: Theme, color: Color, role: Role): string => {
  if (theme.pieceSet === 'discepoli') return characterArtUrl(color, role, 'standard');
  return `/pieces/cburnett/${color === 'white' ? 'w' : 'b'}${ROLE_LETTER[role]}.svg`;
};
