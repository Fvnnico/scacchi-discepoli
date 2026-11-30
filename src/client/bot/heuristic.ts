import { Chess } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import type { Role } from 'chessops/types';
import { bestCardOption } from '../../shared/bot/euristica-carte.ts';
import { banEvasionPaths } from '../../shared/abilities/ban-evasion.ts';
import type { AbilityId, AbilityPayload } from '../../shared/discepoli-types.ts';
import type { Color, Position } from '../../shared/variant.ts';
import type { BotLevel } from './levels.ts';
import type { SearchEngine } from './uci.ts';

export type BotChoice =
  | { kind: 'move'; uci: string }
  | { kind: 'ability'; id: AbilityId; payload: AbilityPayload };

type PayloadKind = 'none' | 'file' | 'square' | 'squares' | 'squarePair' | 'roleAndSquare' | 'banEvasion';

/** Forma del bersaglio di ciascuna abilità (tipizzato su AbilityId: una nuova abilità obbliga ad aggiornarlo). */
const PAYLOAD_KIND: Record<AbilityId, PayloadKind> = {
  rivolta: 'squares',
  'comunicato-in-maiuscolo': 'none',
  'fuori-dai-piedi': 'none',
  'purga-purga': 'file',
  'al-patibolo': 'square',
  'governo-fantoccio': 'squarePair',
  ronin: 'roleAndSquare',
  'manda-la-mappa': 'square',
  'ban-evasion': 'banEvasion',
  'colpo-di-stato': 'square',
  'raggio-di-pippo': 'none',
  cannonata: 'square',
  degradazione: 'square',
  'cambio-di-colore': 'squarePair',
  'elezioni-anticipate': 'square',
  'alt-account': 'squarePair',
  'ricomincia-da-capo': 'squarePair',
  linciaggio: 'squarePair',
  'fuori-dai-piedi-eco': 'none',
  'manda-la-mappa-eco': 'squarePair',
  'al-patibolo-eco': 'square',
  'comunicato-in-maiuscolo-eco': 'none',
  'governo-fantoccio-eco': 'squarePair',
  'ban-evasion-eco': 'banEvasion',
  'ronin-eco': 'square',
  'rivolta-eco': 'square',
};

/** Preferenza (alta = meglio) per la bozza: il bot prende prima le abilità che giudica più forti. */
const DRAFT_WEIGHT: Record<AbilityId, number> = {
  'al-patibolo': 9,
  'ban-evasion': 8,
  cannonata: 8,
  'manda-la-mappa': 7,
  degradazione: 7,
  linciaggio: 7,
  'raggio-di-pippo': 7,
  'purga-purga': 6,
  'fuori-dai-piedi': 6,
  'elezioni-anticipate': 6,
  'colpo-di-stato': 6,
  'governo-fantoccio': 5,
  'alt-account': 5,
  'cambio-di-colore': 5,
  'comunicato-in-maiuscolo': 4,
  rivolta: 4,
  'ricomincia-da-capo': 4,
  ronin: 3,
  'al-patibolo-eco': 5,
  'manda-la-mappa-eco': 4,
  'ban-evasion-eco': 4,
  'fuori-dai-piedi-eco': 3,
  'comunicato-in-maiuscolo-eco': 3,
  'ronin-eco': 3,
  'rivolta-eco': 3,
  'governo-fantoccio-eco': 2,
};

export type Rng = () => number;

const shuffle = <T,>(list: readonly T[], rng: Rng): T[] => {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
};

const MAX_CANDIDATES_PER_CARD = 14;
const MAX_EVALUATED = 6;

/** Mosse legali in UCI (con le quattro promozioni quando serve), nel formato che il server accetta. */
export const legalUcis = (position: Position): string[] => {
  const out: string[] = [];
  for (const [from, targets] of position.dests()) {
    for (const to of targets) {
      if (position.promotes(from, to)) for (const piece of ['q', 'r', 'b', 'n']) out.push(`${from}${to}${piece}`);
      else out.push(`${from}${to}`);
    }
  }
  return out;
};

/** Vero se Stockfish può analizzare questa posizione: le abilità possono produrre posizioni non regolari. */
export const isEngineSafeFen = (fen: string): boolean => {
  const setup = parseFen(fen);
  if (setup.isErr) return false;
  return Chess.fromSetup(setup.value).isOk;
};

const PIECE_VALUE: Record<Role, number> = { pawn: 100, knight: 320, bishop: 330, rook: 500, queen: 900, king: 0 };

/** Bilancio materiale (centesimi di pedone) dal punto di vista di `color`, solo per ordinare i candidati. */
export const materialBalance = (fen: string, color: Color): number => {
  const setup = parseFen(fen);
  if (setup.isErr) return 0;
  let total = 0;
  for (const [, piece] of setup.value.board) {
    total += (piece.color === color ? 1 : -1) * PIECE_VALUE[piece.role];
  }
  return total;
};

export interface AbilityCandidate {
  id: AbilityId;
  payload: AbilityPayload;
}

/** Elenca (con tetto) le azioni-carta legali per le carte in mano, un campione per ogni bersaglio possibile. */
export const candidateAbilities = (
  position: Position,
  color: Color,
  hand: readonly AbilityId[],
  rng: Rng = Math.random,
): AbilityCandidate[] => {
  if (!position.playAction || !position.abilityTargets) return [];
  const out: AbilityCandidate[] = [];
  for (const id of new Set(hand)) {
    const payloads: AbilityPayload[] = [];
    const targets = position.abilityTargets(id);
    switch (PAYLOAD_KIND[id]) {
      case 'none':
        if (position.abilityAvailable?.(id) ?? true) payloads.push({ type: 'none' });
        break;
      case 'file':
        for (const file of targets) payloads.push({ type: 'file', file });
        break;
      case 'square':
        for (const square of targets) payloads.push({ type: 'square', square });
        break;
      case 'squares': {
        for (const square of targets) payloads.push({ type: 'squares', squares: [square] });
        const mix = shuffle(targets, rng);
        if (mix.length >= 2) payloads.push({ type: 'squares', squares: mix.slice(0, 2) });
        if (mix.length >= 3) payloads.push({ type: 'squares', squares: mix.slice(0, 3) });
        break;
      }
      case 'squarePair':
        for (let i = 0; i < targets.length; i += 1)
          for (let j = i + 1; j < targets.length; j += 1) payloads.push({ type: 'squarePair', a: targets[i]!, b: targets[j]! });
        break;
      case 'roleAndSquare': {
        const roles = [...new Set(position.extra?.capturedOwn[color] ?? [])].filter(
          (role) => role !== 'queen' && role !== 'king',
        );
        for (const role of roles) for (const square of targets) payloads.push({ type: 'roleAndSquare', role, square });
        break;
      }
      case 'banEvasion':
        for (const squares of banEvasionPaths(position.fen, color)) payloads.push({ type: 'squares', squares });
        break;
    }
    for (const payload of shuffle(payloads, rng).slice(0, MAX_CANDIDATES_PER_CARD)) out.push({ id, payload });
  }
  return out;
};

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

export interface ChooseOptions {
  position: Position;
  color: Color;
  hand: readonly AbilityId[];
  level: BotLevel;
  engine: SearchEngine;
  rng?: Rng;
  /** Tempo residuo sull'orologio del bot (ms), null se senza tempo. */
  clockMs?: number | null;
}

/**
 * Sceglie l'azione del bot. Stockfish sceglie sempre la migliore mossa standard (ristretta alle mosse
 * legali della variante); in Discepoli ogni carta in mano viene provata col motore regole e valutata da
 * Stockfish: si gioca una carta solo se la posizione risultante supera la mossa migliore di una soglia.
 */
export const chooseBotAction = async (options: ChooseOptions): Promise<BotChoice | null> => {
  const { position, hand, level, engine } = options;
  const rng = options.rng ?? Math.random;
  const moves = legalUcis(position);

  const budget = options.clockMs == null ? level.movetimeMs : clamp(options.clockMs / 30, 50, level.movetimeMs);
  const safe = isEngineSafeFen(position.fen);
  let baseMove: string | null = null;
  let baseScore: number | null = null;
  if (moves.length > 0 && safe) {
    const found = await engine.search({ fen: position.fen, searchMoves: moves, depth: level.depth, movetimeMs: budget });
    if (found.move && moves.includes(found.move)) {
      baseMove = found.move;
      baseScore = found.scoreCp;
    }
  }
  if (moves.length > 0 && baseMove === null) baseMove = moves[Math.floor(rng() * moves.length)]!;

  if (hand.length > 0 && position.playAction && rng() < level.cardChance) {
    const ability = await pickAbility(options, baseScore, rng);
    if (ability) return ability;
  }
  return baseMove ? { kind: 'move', uci: baseMove } : null;
};

const pickAbility = async (
  options: ChooseOptions,
  baseScore: number | null,
  rng: Rng,
): Promise<BotChoice | null> => {
  const { position, color, hand, level, engine } = options;
  const scored: Array<{ candidate: AbilityCandidate; fen: string; fast: number }> = [];
  for (const candidate of candidateAbilities(position, color, hand, rng)) {
    const played = position.playAction!({ kind: 'ability', id: candidate.id, payload: candidate.payload });
    if (!played) continue;
    const outcome = played.position.outcome();
    if (outcome?.winner === color) return { kind: 'ability', id: candidate.id, payload: candidate.payload };
    if (outcome) continue; // la carta chiuderebbe la partita in patta o a sfavore: mai
    scored.push({
      candidate,
      fen: played.position.fen,
      fast: materialBalance(played.position.fen, color) + (played.position.isCheck ? 40 : 0) + rng() * 10,
    });
  }
  if (baseScore === null) {
    // Stockfish non può valutare (posizione irregolare o nessun punteggio): ripiego sull'euristica delle carte.
    const fallback = bestCardOption(position);
    return fallback ? { kind: 'ability', id: fallback.id, payload: fallback.payload } : null;
  }
  if (scored.length === 0) return null;

  // pre-selezione economica: i migliori 3 per carta, poi i migliori in assoluto
  const perCard = new Map<AbilityId, number>();
  const shortlist = scored
    .sort((a, b) => b.fast - a.fast)
    .filter(({ candidate }) => {
      const used = perCard.get(candidate.id) ?? 0;
      perCard.set(candidate.id, used + 1);
      return used < 3;
    })
    .slice(0, MAX_EVALUATED);

  let best: { candidate: AbilityCandidate; score: number } | null = null;
  for (const entry of shortlist) {
    if (!isEngineSafeFen(entry.fen)) continue;
    const found = await engine.search({ fen: entry.fen, movetimeMs: level.evalMs });
    if (found.scoreCp === null) continue;
    const score = -found.scoreCp; // il motore valuta per chi muove, cioè l'avversario
    if (!best || score > best.score) best = { candidate: entry.candidate, score };
  }
  if (best && best.score - baseScore >= level.cardThreshold) {
    return { kind: 'ability', id: best.candidate.id, payload: best.candidate.payload };
  }
  return null;
};

/** Sceglie la carta da prendere in bozza: preferisce le più forti, con un po' di casualità. */
export const pickDraftAbility = (available: readonly AbilityId[], rng: Rng = Math.random): AbilityId | null => {
  if (available.length === 0) return null;
  const scored = available.map((id) => ({ id, score: DRAFT_WEIGHT[id] + rng() * 3 }));
  return scored.sort((a, b) => b.score - a.score)[0]!.id;
};
