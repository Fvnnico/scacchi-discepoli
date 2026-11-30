import { decodeAction, type AbilityId } from '../shared/discepoli-types.ts';
import type { Color, Played, Position } from '../shared/variant.ts';
import { isEngineSafeFen, materialBalance } from './bot/heuristic.ts';
import { createWorkerTransport, UciEngine, type SearchEngine } from './bot/uci.ts';

export type MomentKind = 'brilliant' | 'best' | 'blunder' | 'decisive-card';

export interface KeyMoment {
  kind: MomentKind;
  ply: number;
  color: Color;
  label: string;
  detail: string;
  swingCp: number;
  abilityId?: AbilityId;
}

export interface GameRecapData {
  moments: KeyMoment[];
  whiteCp: (number | null)[];
  analyzedPlies: number;
  totalPlies: number;
}

/** Converte una valutazione centipawn (lato Bianco) in quota [0.05..0.95] (o 0/1 per matto) per barra e grafico. */
export const cpToWhiteShare = (cp: number | null | undefined): number => {
  if (cp === null || cp === undefined) return 0.5;
  if (cp >= 29_000) return 1;
  if (cp <= -29_000) return 0;
  const clamped = Math.max(-1000, Math.min(1000, cp));
  const sigmoid = 1 / (1 + Math.exp(-clamped / 260));
  return Math.max(0.05, Math.min(0.95, sigmoid));
};

/** Formatta la valutazione Stockfish lato Bianco (+1.4, -0.7, M3, 0.0). */
export const formatEval = (cp: number | null | undefined): string => {
  if (cp === null || cp === undefined) return '—';
  if (Math.abs(cp) >= 29_000) {
    const mateIn = Math.max(1, 30_000 - Math.abs(cp));
    return `${cp > 0 ? '+' : '-'}M${mateIn}`;
  }
  const pawns = cp / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
};

/**
 * Classifica i momenti salienti a partire dalle valutazioni cp (dal punto di vista del Bianco)
 * di ogni posizione `positions[0..N]`. Funzione pura, 100% testabile senza Web Worker.
 */
export const classifyMoments = (
  positions: readonly Position[],
  moves: readonly string[],
  plays: readonly Played[],
  whiteCp: readonly (number | null)[],
): KeyMoment[] => {
  const moments: KeyMoment[] = [];
  const bestByColor: Partial<Record<Color, KeyMoment>> = {};
  const blunderByColor: Partial<Record<Color, KeyMoment>> = {};
  let bestCard: KeyMoment | null = null;
  let brilliant: KeyMoment | null = null;

  for (let i = 0; i < moves.length; i += 1) {
    const beforePos = positions[i];
    const afterPos = positions[i + 1];
    if (!beforePos || !afterPos) continue;
    const color = beforePos.turn;
    const sign = color === 'white' ? 1 : -1;
    const cpBefore = whiteCp[i];
    const cpAfter = whiteCp[i + 1];
    const delta = cpBefore !== null && cpBefore !== undefined && cpAfter !== null && cpAfter !== undefined
      ? (cpAfter - cpBefore) * sign
      : 0;
    const raw = moves[i]!;
    const action = decodeAction(raw);
    const play = plays[i];
    const moveLabel = action.kind === 'ability' ? (play?.label ?? action.id) : (play?.san ?? raw);
    const ply = i + 1;

    if (action.kind === 'ability') {
      const cardMoment: KeyMoment = {
        kind: 'decisive-card',
        ply,
        color,
        label: moveLabel,
        detail: delta > 50 ? `Carta decisiva (+${(delta / 100).toFixed(1)})` : 'Carta chiave della partita',
        swingCp: delta,
        abilityId: action.id,
      };
      if (!bestCard || cardMoment.swingCp > bestCard.swingCp) bestCard = cardMoment;
    }

    // Mossa Brillante (‼): sacrificio materiale (>= 150 cp persi in materiale immediato)
    // che mantiene o migliora la valutazione complessiva in una posizione vincente (>= +150 cp).
    if (action.kind === 'move' && cpAfter !== null && cpAfter !== undefined) {
      const matBefore = materialBalance(beforePos.fen, color);
      const matAfter = materialBalance(afterPos.fen, color);
      const evalMine = cpAfter * sign;
      if (matBefore - matAfter >= 150 && delta >= -40 && evalMine >= 150) {
        const cand: KeyMoment = {
          kind: 'brilliant',
          ply,
          color,
          label: `‼ ${moveLabel}`,
          detail: 'Sacrificio brillante con vantaggio decisivo',
          swingCp: evalMine,
        };
        if (!brilliant || cand.swingCp > brilliant.swingCp) brilliant = cand;
      }
    }

    if (delta >= 120) {
      const cand: KeyMoment = {
        kind: 'best',
        ply,
        color,
        label: moveLabel,
        detail: `Ottima mossa (+${(delta / 100).toFixed(1)})`,
        swingCp: delta,
      };
      if (!bestByColor[color] || cand.swingCp > bestByColor[color]!.swingCp) bestByColor[color] = cand;
    }

    if (delta <= -180) {
      const cand: KeyMoment = {
        kind: 'blunder',
        ply,
        color,
        label: `${moveLabel} ??`,
        detail: `Errore grave (${(delta / 100).toFixed(1)})`,
        swingCp: delta,
      };
      if (!blunderByColor[color] || cand.swingCp < blunderByColor[color]!.swingCp) blunderByColor[color] = cand;
    }
  }

  if (brilliant) moments.push(brilliant);
  if (bestCard) moments.push(bestCard);
  if (bestByColor.white) moments.push(bestByColor.white);
  if (bestByColor.black) moments.push(bestByColor.black);
  if (blunderByColor.white) moments.push(blunderByColor.white);
  if (blunderByColor.black) moments.push(blunderByColor.black);
  return moments;
};

/** Analizza la partita con Stockfish WASM in Web Worker (cancellabile tramite AbortSignal). */
export const analyzeGameLocal = async (
  positions: readonly Position[],
  moves: readonly string[],
  plays: readonly Played[],
  signal?: AbortSignal,
  onProgress?: (done: number, total: number) => void,
  customEngine?: SearchEngine,
): Promise<GameRecapData> => {
  const total = positions.length;
  const whiteCp: (number | null)[] = new Array(total).fill(null);
  const ownedEngine = customEngine
    ? null
    : new UciEngine(createWorkerTransport('/stockfish/stockfish-19-lite-single.js'), { Threads: 1, Hash: 16 });
  const engine: SearchEngine = customEngine ?? ownedEngine!;

  try {
    for (let i = 0; i < total; i += 1) {
      if (signal?.aborted) break;
      const pos = positions[i]!;
      const outcome = pos.outcome();
      if (outcome) {
        whiteCp[i] = outcome.winner === 'white' ? 30_000 : outcome.winner === 'black' ? -30_000 : 0;
      } else if (isEngineSafeFen(pos.fen)) {
        const res = await engine.search({ fen: pos.fen, depth: 8, movetimeMs: 110 });
        if (res.scoreCp !== null) {
          whiteCp[i] = pos.turn === 'white' ? res.scoreCp : -res.scoreCp;
        }
      }
      onProgress?.(i + 1, total);
    }
  } finally {
    ownedEngine?.dispose();
  }

  return {
    moments: classifyMoments(positions, moves, plays, whiteCp),
    whiteCp,
    analyzedPlies: Math.max(0, total - 1),
    totalPlies: moves.length,
  };
};
