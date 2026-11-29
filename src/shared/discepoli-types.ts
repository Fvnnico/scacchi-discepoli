import type { Role } from 'chessops/types';
import type { Color } from './variant.ts';

/** Id delle 9 abilità implementate. Nuove abilità aggiungono solo nuovi valori qui. */
export type AbilityId =
  | 'rivolta'
  | 'ronin'
  | 'comunicato-in-maiuscolo'
  | 'purga-purga'
  | 'al-patibolo'
  | 'governo-fantoccio'
  | 'fuori-dai-piedi'
  | 'manda-la-mappa'
  | 'ban-evasion';

/**
 * Forma del bersaglio scelto dal giocatore per un'abilità. 'roleAndSquare' è
 * un'aggiunta rispetto all'elenco della spec: serve a Ronin, che deve scegliere
 * sia quale pezzo catturato far rinascere sia su quale casa. 'squares' serve a
 * Rivolta, che ora richiede di scegliere da 1 a 3 pedoni propri da avanzare.
 */
export type AbilityPayload =
  | { type: 'none' }
  | { type: 'square'; square: string }
  | { type: 'squarePair'; a: string; b: string }
  | { type: 'squares'; squares: string[] }
  | { type: 'file'; file: string }
  | { type: 'roleAndSquare'; role: Role; square: string };

/** Azione giocabile: una mossa normale oppure l'uso di un'abilità. */
export type Action =
  | { kind: 'move'; uci: string }
  | { kind: 'ability'; id: AbilityId; payload: AbilityPayload };

/** Pescate massime per giocatore a partita (una per scacco dato). */
export const MAX_DRAWS_PER_PLAYER = 5;

export interface PlayerAbilityState {
  /** Le 3 abilità scelte da questo giocatore in bozza (fisse, visibili a entrambi). */
  chosen: AbilityId[];
  /**
   * Le carte in mano ora: multiset, può contenere doppioni quando una stessa
   * abilità viene ripescata. Si gioca una carta e la si scarta (si rimuove
   * una sola occorrenza da qui), non più un flag "used" singolo.
   */
  hand: AbilityId[];
  /** Quante pescate per scacco ha già usato (massimo MAX_DRAWS_PER_PLAYER). */
  drawsUsed: number;
  /** Ultima carta pescata dando scacco; nota solo al giocatore stesso. */
  lastDrawn: AbilityId | null;
}

/** Stato extra della variante Discepoli, parallelo alla scacchiera chessops. */
export interface DiscepoliExtraState {
  abilities: Record<Color, PlayerAbilityState>;
  /** Pezzi propri catturati, per colore, usati per far rinascere con Ronin. */
  capturedOwn: Record<Color, Role[]>;
}

export const initialExtraState = (): DiscepoliExtraState => ({
  abilities: {
    white: { chosen: [], hand: [], drawsUsed: 0, lastDrawn: null },
    black: { chosen: [], hand: [], drawsUsed: 0, lastDrawn: null },
  },
  capturedOwn: { white: [], black: [] },
});

/**
 * Le azioni vengono salvate come stringhe nello stesso elenco `moves` usato
 * dalle mosse normali (compatibile con le partite salvate prima delle
 * abilità): una mossa resta "e2e4", un'abilità diventa "ability:id:payload".
 */
export const encodeAbilityAction = (id: AbilityId, payload: AbilityPayload): string =>
  `ability:${id}:${encodeURIComponent(JSON.stringify(payload))}`;

export const decodeAction = (raw: string): Action => {
  if (!raw.startsWith('ability:')) return { kind: 'move', uci: raw };
  const rest = raw.slice('ability:'.length);
  const sep = rest.indexOf(':');
  const id = rest.slice(0, sep) as AbilityId;
  const payload = JSON.parse(decodeURIComponent(rest.slice(sep + 1))) as AbilityPayload;
  return { kind: 'ability', id, payload };
};
