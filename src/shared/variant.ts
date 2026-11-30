import { decodeAction } from './discepoli-types.ts';
import type { Action, AbilityId, DiscepoliExtraState } from './discepoli-types.ts';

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
  /** Etichetta leggibile per le azioni che non sono una mossa normale (es. uso di un'abilità). */
  label?: string;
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

  // --- membri opzionali usati solo dalle varianti con abilità (es. Discepoli) ---
  /** Stato extra (abilità scelte/usate, pezzi propri catturati). Assente in Classica. */
  readonly extra?: DiscepoliExtraState;
  /** Gioca una mossa o un'abilità. Se assente, l'unica azione possibile è play(uci). */
  playAction?(action: Action): Played | null;
  /** Lista dei bersagli validi per un'abilità (case o file, secondo il suo payload). */
  abilityTargets?(id: AbilityId): string[];
  /**
   * Falso se attivare questa abilità ora (con payload 'none', dove non c'è un
   * bersaglio da filtrare) lascerebbe l'avversario in stallo senza scacco:
   * un'abilità così non è utilizzabile, per impedire che chi sta perdendo la
   * usi per forzare una patta.
   */
  abilityAvailable?(id: AbilityId): boolean;
  /** Numero di pezzi coinvolti se ciascuna abilità con previewCount fosse attivata ora. */
  abilityPreview?(): Partial<Record<AbilityId, number>>;
  /** Restituisce una posizione con le abilità scelte da un colore fissate. */
  withChosenAbilities?(color: Color, abilities: AbilityId[]): Position;
  /** Aggiunge una carta abilità pescata alla mano di `color`; null se ha esaurito le pescate. */
  drawCard?(color: Color, id: AbilityId): Position | null;
  /** Aggiunge una carta gratis alla mano di `color` senza contarla come pescata (Caos). */
  grantCard?(color: Color, id: AbilityId): Position;
  /** Modalità client-only per replay(): accetta abilità giocate anche se arrivate da pescate segrete. */
  withLenientHands?(): Position;
  /** Riallinea mano e pescate di ciascun colore con i campi autoritativi inviati dal server. */
  withAuthoritativeHands?(
    hands: Partial<Record<Color, { hand?: AbilityId[]; drawsUsed?: number; lastDrawn?: AbilityId | null }>>,
  ): Position;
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

/**
 * Rigioca una lista di mosse dalla posizione iniziale; null se una mossa è illegale.
 * `seed` corregge la posizione iniziale prima di rigiocare (es. le abilità scelte
 * da ciascun colore, assegnate dal server alla creazione della partita e non
 * codificate come mosse: senza seed() il replay non le "vedrebbe" e rifiuterebbe
 * ogni azione di abilità già fin dal primo tentativo).
 */
export const replay = (variant: Variant, moves: readonly string[], seed?: (initial: Position) => Position): Replay | null => {
  const start = seed ? seed(variant.initial()) : variant.initial();
  const positions = [start];
  const plays: Played[] = [];
  for (const raw of moves) {
    const current = positions[positions.length - 1]!;
    const action = decodeAction(raw);
    const played = action.kind === 'move' ? current.play(action.uci) : (current.playAction?.(action) ?? null);
    if (!played) return null;
    plays.push(played);
    positions.push(played.position);
  }
  return { positions, plays, position: positions[positions.length - 1]! };
};
