import type { Color, Position } from '../../shared/variant.ts';
import { createWorkerTransport, UciEngine, type SearchEngine } from './uci.ts';

const ENGINE_URL = '/stockfish/stockfish-19-lite-single.js';

const PIECE_VALUES: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

/** Bilancio materiale in punti di pedone dal punto di vista del Bianco. */
export const materialBalanceWhite = (fen: string): number => {
  const board = fen.split(' ')[0] ?? '';
  let score = 0;
  for (const ch of board) {
    const val = PIECE_VALUES[ch.toLowerCase()];
    if (val === undefined) continue;
    score += ch === ch.toUpperCase() ? val : -val;
  }
  return score;
};

export interface PlyEvalInput {
  /** Indice 1-based nella lista delle posizioni (corrisponde a `reviewIndex`). */
  plyIndex: number;
  mover: Color;
  san: string;
  label: string | null;
  fenBefore: string;
  fenAfter: string;
  /** Valutazione in centesimi di pedone dal punto di vista del Bianco. */
  evalBeforeWhiteCp: number;
  evalAfterWhiteCp: number;
}

export type MomentKind = 'brilliant' | 'decisive-ability' | 'best' | 'mistake' | 'blunder';

export interface RecapMoment {
  kind: MomentKind;
  plyIndex: number;
  mover: Color;
  san: string;
  label: string | null;
  badge: string;
  title: string;
  detail: string;
  swingCp: number;
}

export interface GameRecapSummary {
  brilliant: RecapMoment | null;
  decisiveAbility: RecapMoment | null;
  byColor: Record<Color, { best: RecapMoment | null; blunder: RecapMoment | null }>;
  totalPliesAnalyzed: number;
}

const formatCp = (cp: number): string => {
  if (Math.abs(cp) >= 20_000) return cp > 0 ? '+Matto' : '-Matto';
  const pawns = (cp / 100).toFixed(1);
  return cp >= 0 ? `+${pawns}` : pawns;
};

const moveNumberLabel = (plyIndex: number, mover: Color): string => {
  const fullMove = Math.ceil(plyIndex / 2);
  return mover === 'white' ? `${fullMove}.` : `${fullMove}…`;
};

/**
 * Classifica le mosse analizzate in momenti salienti:
 * - mossa ‼ Brillante (sacrificio di materiale che mantiene/migliora nettamente la valutazione),
 * - carta abilità decisiva (maggior swing o ultima carta giocata dal vincitore),
 * - mossa migliore e errore principale (? / ??) per ciascun giocatore.
 */
export const classifyGameMoves = (
  entries: readonly PlyEvalInput[],
  winner: Color | null = null,
): GameRecapSummary => {
  let brilliant: RecapMoment | null = null;
  let bestBrilliantScore = -Infinity;

  let decisiveAbility: RecapMoment | null = null;
  let bestAbilitySwing = -Infinity;
  let fallbackWinnerAbility: RecapMoment | null = null;

  const bestByColor: Record<Color, { moment: RecapMoment | null; score: number }> = {
    white: { moment: null, score: -Infinity },
    black: { moment: null, score: -Infinity },
  };
  const blunderByColor: Record<Color, { moment: RecapMoment | null; drop: number }> = {
    white: { moment: null, drop: 0 },
    black: { moment: null, drop: 0 },
  };

  for (const e of entries) {
    const sign = e.mover === 'white' ? 1 : -1;
    const evalBeforeMover = sign * e.evalBeforeWhiteCp;
    const evalAfterMover = sign * e.evalAfterWhiteCp;
    const swing = evalAfterMover - evalBeforeMover;
    const matDelta = sign * (materialBalanceWhite(e.fenAfter) - materialBalanceWhite(e.fenBefore));
    const displayMove = `${moveNumberLabel(e.plyIndex, e.mover)} ${e.label ?? e.san}`;

    // 1. Carta abilità decisiva
    if (e.label) {
      const candidate: RecapMoment = {
        kind: 'decisive-ability',
        plyIndex: e.plyIndex,
        mover: e.mover,
        san: e.san,
        label: e.label,
        badge: '⚡ Carta',
        title: `Carta decisiva: ${displayMove}`,
        detail: `Variazione ${formatCp(swing)} (valutazione ${formatCp(evalAfterMover)})`,
        swingCp: swing,
      };
      if (swing > bestAbilitySwing) {
        bestAbilitySwing = swing;
        decisiveAbility = candidate;
      }
      if (winner === e.mover) {
        fallbackWinnerAbility = candidate;
      }
    }

    // 2. Mossa ‼ Brillante: sacrificio materiale (>= 2 punti) che porta o mantiene vantaggio reale
    if (!e.label && matDelta <= -2 && evalAfterMover >= 120 && swing >= -50 && evalBeforeMover < 900) {
      const score = evalAfterMover + Math.abs(matDelta) * 50;
      if (score > bestBrilliantScore) {
        bestBrilliantScore = score;
        brilliant = {
          kind: 'brilliant',
          plyIndex: e.plyIndex,
          mover: e.mover,
          san: e.san,
          label: null,
          badge: '‼',
          title: `Mossa brillante: ${displayMove}`,
          detail: `Sacrificio di materiale con valutazione ${formatCp(evalAfterMover)}`,
          swingCp: swing,
        };
      }
    }

    // 3. Mossa migliore per colore
    if (swing > bestByColor[e.mover].score) {
      bestByColor[e.mover] = {
        score: swing,
        moment: {
          kind: 'best',
          plyIndex: e.plyIndex,
          mover: e.mover,
          san: e.san,
          label: e.label,
          badge: '★',
          title: `Mossa migliore: ${displayMove}`,
          detail: `Guadagno ${formatCp(swing)} (valutazione ${formatCp(evalAfterMover)})`,
          swingCp: swing,
        },
      };
    }

    // 4. Errore principale (? / ??) per colore
    if (swing <= -120 && swing < blunderByColor[e.mover].drop) {
      const isBlunder = swing <= -250;
      blunderByColor[e.mover] = {
        drop: swing,
        moment: {
          kind: isBlunder ? 'blunder' : 'mistake',
          plyIndex: e.plyIndex,
          mover: e.mover,
          san: e.san,
          label: e.label,
          badge: isBlunder ? '??' : '?',
          title: `${isBlunder ? 'Errore grave' : 'Imprecisione'}: ${displayMove}`,
          detail: `Perdita ${formatCp(swing)} (valutazione ${formatCp(evalAfterMover)})`,
          swingCp: swing,
        },
      };
    }
  }

  if (decisiveAbility && bestAbilitySwing <= 0 && fallbackWinnerAbility) {
    decisiveAbility = fallbackWinnerAbility;
  }

  return {
    brilliant,
    decisiveAbility,
    byColor: {
      white: { best: bestByColor.white.moment, blunder: blunderByColor.white.moment },
      black: { best: bestByColor.black.moment, blunder: blunderByColor.black.moment },
    },
    totalPliesAnalyzed: entries.length,
  };
};

export interface AnalyzeOptions {
  positions: readonly Position[];
  sans: readonly string[];
  labels?: readonly (string | null)[];
  winner: Color | null;
  engine?: SearchEngine;
  depth?: number;
  movetimeMs?: number;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
}

/**
 * Analizza progressivamente la partita usando Stockfish WASM locale (depth leggero 8, ~110ms per mossa).
 * Si interrompe subito se `signal` viene abortito.
 */
export const analyzeGamePositions = async (options: AnalyzeOptions): Promise<GameRecapSummary> => {
  const { positions, sans, labels, winner, depth = 8, movetimeMs = 110, signal, onProgress } = options;
  const totalPlies = Math.min(sans.length, Math.max(0, positions.length - 1));
  if (totalPlies === 0) {
    return classifyGameMoves([], winner);
  }

  let ownEngine: UciEngine | null = null;
  const engine: SearchEngine =
    options.engine ??
    (() => {
      ownEngine = new UciEngine(createWorkerTransport(ENGINE_URL));
      return ownEngine;
    })();

  try {
    const evalsWhite: number[] = [];
    for (let i = 0; i <= totalPlies; i += 1) {
      if (signal?.aborted) break;
      const pos = positions[i]!;
      const res = await engine.search({ fen: pos.fen, depth, movetimeMs });
      if (signal?.aborted) break;
      const raw = res.scoreCp ?? 0;
      const whiteCp = pos.turn === 'white' ? raw : -raw;
      evalsWhite.push(whiteCp);
      onProgress?.(i, totalPlies);
    }

    const entries: PlyEvalInput[] = [];
    for (let i = 0; i < evalsWhite.length - 1; i += 1) {
      const before = positions[i]!;
      const after = positions[i + 1]!;
      entries.push({
        plyIndex: i + 1,
        mover: before.turn,
        san: sans[i] ?? '',
        label: labels?.[i] ?? null,
        fenBefore: before.fen,
        fenAfter: after.fen,
        evalBeforeWhiteCp: evalsWhite[i]!,
        evalAfterWhiteCp: evalsWhite[i + 1]!,
      });
    }

    return classifyGameMoves(entries, winner);
  } finally {
    ownEngine?.dispose();
  }
};
