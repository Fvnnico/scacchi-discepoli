export type Color = 'white' | 'black';

export const opposite = (color: Color): Color => (color === 'white' ? 'black' : 'white');

export interface Outcome {
  winner: Color | null;
  reason: string;
}

export interface Played {
  position: Position;
  uci: string;
  san: string;
  capture: boolean;
}

/**
 * Una posizione di una variante. Le implementazioni sono immutabili:
 * play() restituisce una nuova posizione e non modifica questa.
 * Server e client usano la stessa interfaccia, quindi la stessa logica
 * gira anche nel browser (gioco locale, bot).
 */
export interface Position {
  readonly turn: Color;
  /** FEN completo; chessground legge il primo campo. */
  readonly fen: string;
  readonly halfmoves: number;
  readonly isCheck: boolean;
  /** Chiave per la ripetizione: due posizioni con la stessa chiave sono la stessa posizione. */
  readonly key: string;
  /** Mosse legali nel formato di chessground: casa di partenza -> case di arrivo. */
  dests(): Map<string, string[]>;
  /** Vero se la mossa from->to richiede di scegliere il pezzo di promozione. */
  promotes(from: string, to: string): boolean;
  /** Gioca una mossa in notazione UCI. Restituisce null se illegale. */
  play(uci: string): Played | null;
  /** Fine partita decisa dalle regole della variante (matto, stallo, materiale...). */
  outcome(): Outcome | null;
  /** Falso se il colore non ha più modo di dare matto (serve per il tempo scaduto). */
  canWin(color: Color): boolean;
}

export interface Variant {
  readonly id: string;
  initial(): Position;
}

export interface Replay {
  positions: Position[];
  plays: Played[];
  position: Position;
}

/** Rigioca una lista di mosse dalla posizione iniziale; null se una mossa è illegale. */
export const replay = (variant: Variant, moves: readonly string[]): Replay | null => {
  const positions = [variant.initial()];
  const plays: Played[] = [];
  for (const uci of moves) {
    const played = positions[positions.length - 1]!.play(uci);
    if (!played) return null;
    plays.push(played);
    positions.push(played.position);
  }
  return { positions, plays, position: positions[positions.length - 1]! };
};
