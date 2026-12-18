import { parseFen } from 'chessops/fen';
import type { Board } from 'chessops/board';
import type { Role } from 'chessops/types';
import { banEvasionPaths } from '../abilities/ban-evasion.ts';
import { FILES } from '../geometry.ts';
import type { AbilityId, AbilityPayload } from '../discepoli-types.ts';
import type { Color, Position } from '../variant.ts';
import { opposite } from '../variant.ts';

/**
 * Euristica carte per il bot (Discepoli). Modulo puro: nessuna dipendenza da server o client,
 * solo dal motore condiviso. Legge la mano da `pos.extra.abilities[turno].hand` e usa
 * `pos.playAction` come unico arbitro di legalità (compreso il divieto di stallo collaterale).
 */

export interface CardOption {
  /** Carta in mano da giocare. */
  id: AbilityId;
  /** Bersaglio già valido: si passa tal quale a `Game.act(color, id, payload)`. */
  payload: AbilityPayload;
  /** 0..100, più alto = meglio. 50 = neutro (non vale la carta); 100 = matto immediato. */
  priority: number;
  /** Spiegazione in italiano, per log e debug. */
  reason: string;
}

const VALUE: Record<Role, number> = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 0 };
/** Costo implicito di spendere una carta (risorsa limitata): senza guadagno la priorità resta sotto 50. */
const CARD_COST = 0.4;
const CHECK_BONUS = 0.5;
const MATE_SCORE = 100;
const MAX_CANDIDATES_PER_CARD = 150;

const materialOf = (board: Board, color: Color): number => {
  let total = 0;
  for (const role of Object.keys(VALUE) as Role[]) total += board[color].intersect(board[role]).size() * VALUE[role];
  return total;
};

const advancementOf = (board: Board, color: Color): number => {
  let total = 0;
  for (const square of board[color].intersect(board.pawn)) {
    const rank = square >> 3;
    total += (color === 'white' ? rank : 7 - rank) * 0.05;
  }
  return total;
};

/** Valutazione statica dal punto di vista di `me`: materiale + avanzamento pedoni (+ matto). */
const staticEval = (pos: Position, me: Color): number => {
  const outcome = pos.outcome();
  if (outcome) return outcome.winner === me ? MATE_SCORE : outcome.winner === null ? 0 : -MATE_SCORE;
  const parsed = parseFen(pos.fen);
  if (parsed.isErr) return 0;
  const board = parsed.value.board;
  const opp = opposite(me);
  return materialOf(board, me) - materialOf(board, opp) + advancementOf(board, me) - advancementOf(board, opp);
};

/** Valutazione dopo la migliore risposta statica dell'avversario (minimax a 2 semimosse, solo materiale). */
const evalAfterReply = (pos: Position, me: Color): number => {
  if (pos.outcome()) return staticEval(pos, me);
  let worst = staticEval(pos, me);
  for (const [from, targets] of pos.dests()) {
    for (const to of targets) {
      const moves = pos.promotes(from, to) ? [`${from}${to}q`] : [`${from}${to}`];
      for (const uci of moves) {
        const played = pos.play(uci);
        if (played) worst = Math.min(worst, staticEval(played.position, me));
      }
    }
  }
  return worst;
};

const subsets = <T>(items: T[], maxSize: number): T[][] => {
  const out: T[][] = [];
  const walk = (start: number, current: T[]): void => {
    if (current.length > 0) out.push([...current]);
    if (current.length === maxSize) return;
    for (let i = start; i < items.length; i += 1) {
      current.push(items[i]!);
      walk(i + 1, current);
      current.pop();
    }
  };
  walk(0, []);
  return out;
};

/** Bersagli candidati per ogni carta; la legalità vera è decisa poi da `playAction`. */
const candidatePayloads = (pos: Position, id: AbilityId, color: Color): AbilityPayload[] => {
  const targets = pos.abilityTargets?.(id) ?? [];
  switch (id) {
    case 'comunicato-in-maiuscolo':
    case 'fuori-dai-piedi':
    case 'raggio-di-pippo':
    case 'fuori-dai-piedi-eco':
    case 'comunicato-in-maiuscolo-eco':
      return [{ type: 'none' }];
    case 'al-patibolo':
    case 'manda-la-mappa':
    case 'colpo-di-stato':
    case 'cannonata':
    case 'degradazione':
    case 'elezioni-anticipate':
    case 'al-patibolo-eco':
    case 'ronin-eco':
    case 'rivolta-eco':
      return targets.map((square) => ({ type: 'square', square }));
    case 'purga-purga':
      return FILES.map((file) => ({ type: 'file', file }));
    case 'rivolta':
      return subsets(targets, 3).map((squares) => ({ type: 'squares', squares }));
    case 'governo-fantoccio':
    case 'cambio-di-colore':
    case 'alt-account':
    case 'ricomincia-da-capo':
    case 'linciaggio':
    case 'manda-la-mappa-eco':
    case 'governo-fantoccio-eco': {
      const pairs: AbilityPayload[] = [];
      for (let i = 0; i < targets.length; i += 1) {
        for (let j = i + 1; j < targets.length; j += 1) pairs.push({ type: 'squarePair', a: targets[i]!, b: targets[j]! });
      }
      return pairs;
    }
    case 'ban-evasion':
    case 'ban-evasion-eco':
      return banEvasionPaths(pos.fen, color).map(([a, b, c]) => ({ type: 'squares', squares: [a, b, c] }));
    case 'ronin': {
      const roles = [...new Set(pos.extra!.capturedOwn[color].filter((role) => role !== 'queen' && role !== 'king'))];
      return roles.flatMap((role) => targets.map((square): AbilityPayload => ({ type: 'roleAndSquare', role, square })));
    }
    default:
      return [];
  }
};

const describe = (id: AbilityId, payload: AbilityPayload, delta: number): string => {
  const detail =
    payload.type === 'square' ? ` su ${payload.square}`
    : payload.type === 'file' ? ` colonna ${payload.file}`
    : payload.type === 'squares' ? ` (${payload.squares.join(', ')})`
    : payload.type === 'squarePair' ? ` ${payload.a}↔${payload.b}`
    : payload.type === 'roleAndSquare' ? ` ${payload.role} su ${payload.square}`
    : '';
  return `${id}${detail}: guadagno stimato ${delta >= 0 ? '+' : ''}${delta.toFixed(1)}`;
};

/**
 * Azioni-carta LEGALI per chi ha il turno in `pos`, ordinate per priorità decrescente
 * (una sola entry per carta distinta: il bersaglio migliore). Vuota se la mano è vuota
 * o la posizione non è Discepoli.
 */
export const listCardOptions = (pos: Position): CardOption[] => {
  const extra = pos.extra;
  if (!extra || !pos.playAction || pos.outcome()) return [];
  const color = pos.turn;
  const baseline = staticEval(pos, color);
  const options: CardOption[] = [];
  for (const id of new Set(extra.abilities[color].hand)) {
    let best: CardOption | null = null;
    const candidates = candidatePayloads(pos, id, color).slice(0, MAX_CANDIDATES_PER_CARD * 4);
    let tried = 0;
    for (const payload of candidates) {
      const played = pos.playAction({ kind: 'ability', id, payload });
      if (!played) continue;
      tried += 1;
      if (tried > MAX_CANDIDATES_PER_CARD) break;
      const after = played.position;
      let score = evalAfterReply(after, color) - baseline - CARD_COST;
      if (after.isCheck) score += CHECK_BONUS;
      const mate = after.outcome()?.winner === color;
      const priority = mate ? 100 : Math.max(0, Math.min(99, Math.round(50 + score * 10)));
      if (!best || priority > best.priority) best = { id, payload, priority, reason: mate ? `${id}: matto!` : describe(id, payload, score) };
    }
    if (best) options.push(best);
  }
  return options.sort((a, b) => b.priority - a.priority);
};

/** Migliore carta con priorità >= `minPriority` (default 55), altrimenti null: gioca la mossa del motore. */
export const bestCardOption = (pos: Position, minPriority = 55): CardOption | null => {
  const [top] = listCardOptions(pos);
  return top && top.priority >= minPriority ? top : null;
};

/**
 * Valore di base (0..10) di ogni abilità per la bozza, misurato con tools/bilanciamento.ts:
 * (0,7 × % partite in cui la carta vale ≥ 2 pedoni + 0,3 × % partite in cui vale ≥ 0,5) / 5.
 * Da rimisurare quando cambia una regola.
 */
export const DRAFT_VALUE: Record<AbilityId, number> = {
  'purga-purga': 10,
  'ban-evasion': 8,
  'manda-la-mappa': 8,
  'elezioni-anticipate': 8,
  'governo-fantoccio': 8,
  ronin: 8,
  'ricomincia-da-capo': 7,
  'cambio-di-colore': 6,
  cannonata: 5,
  rivolta: 5,
  'fuori-dai-piedi': 5,
  linciaggio: 4,
  'alt-account': 4,
  'colpo-di-stato': 4,
  'al-patibolo': 4,
  'raggio-di-pippo': 4,
  degradazione: 3,
  'comunicato-in-maiuscolo': 6,
  'fuori-dai-piedi-eco': 3,
  'manda-la-mappa-eco': 4,
  'al-patibolo-eco': 5,
  'comunicato-in-maiuscolo-eco': 3,
  'governo-fantoccio-eco': 2,
  'ban-evasion-eco': 4,
  'ronin-eco': 3,
  'rivolta-eco': 3,
};

/**
 * Scelta automatica nella bozza 1-2-2-1. Punteggio = valore base + sinergie lievi con le carte
 * già mie (due carte che accelerano i pedoni, due che colpiscono pedoni) + rumore piccolo
 * (±0.5, da `rng`) per non essere prevedibile. Con `rng` fisso il risultato è deterministico.
 * Non sceglie mai fuori da `available`; con `available` vuoto lancia errore.
 */
export const chooseDraftPick = (
  available: AbilityId[],
  mine: AbilityId[],
  theirs: AbilityId[],
  rng: () => number = Math.random,
): AbilityId => {
  if (available.length === 0) throw new Error('chooseDraftPick: nessuna abilità disponibile');
  const pawnPlay: AbilityId[] = ['rivolta', 'elezioni-anticipate'];
  const pawnHunt: AbilityId[] = ['cannonata', 'purga-purga', 'comunicato-in-maiuscolo'];
  const score = (id: AbilityId): number => {
    let value = DRAFT_VALUE[id] ?? 0;
    if (id === 'ronin' && mine.length === 0) value -= 1; // inutile finché non perdi pezzi
    if (pawnPlay.includes(id) && mine.some((m) => pawnPlay.includes(m))) value += 0.5;
    if (pawnHunt.includes(id) && mine.some((m) => pawnHunt.includes(m))) value += 0.5;
    if (theirs.includes(id)) value += 0.5; // con i doppioni consentiti: copiare ciò che ha l'avversario
    return value + (rng() - 0.5);
  };
  let best = available[0]!;
  let bestScore = -Infinity;
  for (const id of available) {
    const s = score(id);
    if (s > bestScore) {
      best = id;
      bestScore = s;
    }
  }
  return best;
};
