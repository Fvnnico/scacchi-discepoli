import type { Color } from '../shared/variant.ts';

export type Pair = 'standard' | 'variante';
type TrackedRole = 'rook' | 'bishop' | 'knight';

const ROLE_CHAR: Record<TrackedRole, string> = { rook: 'r', bishop: 'b', knight: 'n' };
const TRACKED_ROLES: TrackedRole[] = ['rook', 'bishop', 'knight'];

/**
 * Casa di partenza -> coppia, secondo la convenzione scelta per l'arte dei
 * Discepoli: le case di lato donna (a/b/c) sono i personaggi "standard"
 * (Deso/Crista/Vnder), le case di lato re (f/g/h) sono le "varianti"
 * (Jodus/Living/Looping). Vedi LEGGIMI.txt del set grafico.
 */
const START_PAIR: Record<string, Pair> = {
  a1: 'standard', b1: 'standard', c1: 'standard', f1: 'variante', g1: 'variante', h1: 'variante',
  a8: 'standard', b8: 'standard', c8: 'standard', f8: 'variante', g8: 'variante', h8: 'variante',
};

/** Case di Torre/Alfiere/Cavallo -> carattere di quel pezzo su quella casa in un dato FEN. */
export const pieceBoard = (fen: string): Map<string, string> => {
  const board = fen.split(' ')[0]!;
  const ranks = board.split('/');
  const map = new Map<string, string>();
  for (let r = 0; r < 8; r++) {
    const rank = 8 - r;
    let file = 0;
    for (const ch of ranks[r]!) {
      if (ch >= '1' && ch <= '8') {
        file += Number(ch);
        continue;
      }
      map.set('abcdefgh'[file] + String(rank), ch);
      file += 1;
    }
  }
  return map;
};

const squaresOf = (board: Map<string, string>, char: string): string[] =>
  [...board.entries()].filter(([, c]) => c === char).map(([s]) => s);

/**
 * Un passo di gioco (mossa normale o abilità): confronta le case occupate da
 * un ruolo+colore prima e dopo. Quando esattamente un pezzo è "sparito" da
 * una casa e uno è "arrivato" su un'altra, l'identità segue quella casa
 * (gestisce mosse normali, catture, arrocco - la torre si sposta da sola -
 * scambi del Governo fantoccio, spinte di Fuori dai piedi!). Nel raro caso
 * di uno scambio tra due pezzi dello stesso ruolo e colore nello stesso
 * turno, l'identità resta sulla casa (limite noto, solo estetico).
 */
const step = (identity: Map<string, Pair>, before: string, after: string): Map<string, Pair> => {
  const next = new Map(identity);
  const boardBefore = pieceBoard(before);
  const boardAfter = pieceBoard(after);
  // Le case sono condivise tra i colori: in una cattura (es. Txh8) il pezzo catturato "lascia" la casa
  // su cui arriva il catturante, quindi tutte le cancellazioni vanno fatte prima delle assegnazioni.
  const moved: [string, Pair][] = [];
  for (const color of ['white', 'black'] as const) {
    for (const role of TRACKED_ROLES) {
      const ch = color === 'white' ? ROLE_CHAR[role].toUpperCase() : ROLE_CHAR[role];
      const beforeSquares = squaresOf(boardBefore, ch);
      const afterSquares = squaresOf(boardAfter, ch);
      const stayed = new Set(beforeSquares.filter((s) => afterSquares.includes(s)));
      const left = beforeSquares.filter((s) => !stayed.has(s));
      const arrived = afterSquares.filter((s) => !stayed.has(s));
      for (const s of left) next.delete(s);
      if (left.length === 1 && arrived.length === 1) {
        const pair = identity.get(left[0]!);
        if (pair) moved.push([arrived[0]!, pair]);
      }
    }
  }
  for (const [square, pair] of moved) next.set(square, pair);
  return next;
};

/** Identità (standard/variante) per ogni casa con Torre/Alfiere/Cavallo, lungo tutta la cronologia dei FEN. */
export const computeIdentities = (fens: readonly string[]): Map<string, Pair> => {
  let identity = new Map<string, Pair>(Object.entries(START_PAIR));
  for (let i = 1; i < fens.length; i++) identity = step(identity, fens[i - 1]!, fens[i]!);
  return identity;
};

const ROLE_LETTER: Record<string, string> = { rook: 'R', bishop: 'B', knight: 'N', king: 'K', queen: 'Q', pawn: 'P' };

/** URL dell'SVG del personaggio Discepoli per un pezzo su una casa (standard di default, es. per i pedoni promossi). */
export const pieceArtUrl = (color: Color, role: string, identities: Map<string, Pair>, square: string): string => {
  const letter = ROLE_LETTER[role] ?? 'P';
  const pair = TRACKED_ROLES.includes(role as TrackedRole) ? identities.get(square) ?? 'standard' : 'standard';
  const suffix = pair === 'variante' ? '2' : '';
  return `/pieces/discepoli/${color === 'white' ? 'w' : 'b'}${letter}${suffix}.svg`;
};

/** URL dell'SVG del personaggio Discepoli per ritratto statico (schede, home), a prescindere dalla scacchiera. */
export const characterArtUrl = (color: Color, role: string, pair: Pair): string => {
  const letter = ROLE_LETTER[role] ?? 'P';
  const suffix = pair === 'variante' ? '2' : '';
  return `/pieces/discepoli/${color === 'white' ? 'w' : 'b'}${letter}${suffix}.svg`;
};

/** Case le cui occupanti cambiano tra due FEN (usato per evidenziare l'effetto di un'abilità appena usata). */
export const squaresChanged = (before: string, after: string): string[] => {
  const prima = pieceBoard(before);
  const dopo = pieceBoard(after);
  const squares = new Set([...prima.keys(), ...dopo.keys()]);
  const cambiate: string[] = [];
  for (const square of squares) {
    if (prima.get(square) !== dopo.get(square)) cambiate.push(square);
  }
  return cambiate;
};
