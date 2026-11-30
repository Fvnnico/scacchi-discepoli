import type { AbilityId, AbilityPayload, Action } from './discepoli-types.ts';
import { initialExtraState } from './discepoli-types.ts';
import { discepoliFromFen } from './discepoli.ts';
import type { Color, Position } from './variant.ts';

export type PuzzleGoal = 'mate' | 'exact';

export interface Puzzle {
  id: string;
  title: string;
  prompt: string;
  hint: string;
  difficulty: 'Facile' | 'Medio' | 'Tattico';
  fen: string;
  color: Color;
  hand: AbilityId[];
  /** Azione canonica di soluzione (usata anche nei test automatici sul motore). */
  solution: Action;
  /** 'mate' accetta qualsiasi azione legale che dia scacco matto; 'exact' confronta l'azione (o accetta matto). */
  goal: PuzzleGoal;
}

/**
 * Raccolta di 16 enigmi tattici dei Discepoli, verificati dal test unitario contro il motore reale.
 * Usati sia per l'Enigma del Giorno (/enigma) sia per la Tempesta di Abilità 3 min (/tempesta).
 */
export const PUZZLES: readonly Puzzle[] = [
  {
    id: 'mappa-matto-corridoio',
    title: 'Oltre il muro',
    prompt: 'Matto in 1 usando Manda la mappa.',
    hint: 'La tua torre in d1 può attraversare il pedone in d4 e dare matto sull’ottava traversa.',
    difficulty: 'Facile',
    fen: '6k1/5ppp/8/8/3P4/8/8/3R2K1 w - - 0 1',
    color: 'white',
    hand: ['manda-la-mappa'],
    solution: { kind: 'ability', id: 'manda-la-mappa', payload: { type: 'square', square: 'd8' } },
    goal: 'mate',
  },
  {
    id: 'cannonata-donna-libera',
    title: 'Tiro d’artiglieria',
    prompt: 'Usa Cannonata per eliminare la torre avversaria indifesa oltre lo schermo.',
    hint: 'La torre in d1 ha il pedone in d4 come schermo: spara sulla torre nera in d7.',
    difficulty: 'Facile',
    fen: '6k1/3r1ppp/8/8/3P4/8/8/3R2K1 w - - 0 1',
    color: 'white',
    hand: ['cannonata'],
    solution: { kind: 'ability', id: 'cannonata', payload: { type: 'square', square: 'd7' } },
    goal: 'exact',
  },
  {
    id: 'patibolo-corridoio',
    title: 'Esecuzione sulla settima',
    prompt: 'Usa Al patibolo per eliminare il pedone che protegge il re e aprire la posizione.',
    hint: 'Jodus colpisce il pedone nero adiacente alla tua torre in f6.',
    difficulty: 'Facile',
    fen: '6k1/5ppp/5R2/8/8/8/8/4K3 w - - 0 1',
    color: 'white',
    hand: ['al-patibolo'],
    solution: { kind: 'ability', id: 'al-patibolo', payload: { type: 'square', square: 'g7' } },
    goal: 'exact',
  },
  {
    id: 'ban-evasion-matto',
    title: 'Doppio salto, doppia torre',
    prompt: 'Forchetta alle torri con Ban evasion! (il doppio salto non può dare scacco)',
    hint: 'Il cavallo in e4 salta in g5 e poi in f7: attacca le torri in d8 e h8 senza dare scacco.',
    difficulty: 'Medio',
    fen: '3r3r/8/8/8/4N3/8/k7/4K3 w - - 0 1',
    color: 'white',
    hand: ['ban-evasion'],
    solution: { kind: 'ability', id: 'ban-evasion', payload: { type: 'squares', squares: ['e4', 'g5', 'f7'] } },
    goal: 'exact',
  },
  {
    id: 'purga-colonna-aperta',
    title: 'Piazza pulita',
    prompt: 'Usa Purga Purga sulla colonna giusta per dare scacco matto istantaneo di scoperta!',
    hint: 'Togli i pedoni sulla colonna e così la tua torre in e1 dà matto al re in e8.',
    difficulty: 'Facile',
    fen: '3rkr2/3ppp2/4P3/8/8/8/8/4R1K1 w - - 0 1',
    color: 'white',
    hand: ['purga-purga'],
    solution: { kind: 'ability', id: 'purga-purga', payload: { type: 'file', file: 'e' } },
    goal: 'mate',
  },
  {
    id: 'raggio-pippo-triplo',
    title: 'Tempesta radiale',
    prompt: 'Attiva Raggio di Pippo per spazzare via 3 pedoni avversari in un colpo solo.',
    hint: 'Pippo colpisce il primo pedone nemico in ciascuna delle 8 direzioni.',
    difficulty: 'Facile',
    fen: '4k3/3p4/8/8/1p1Q1p2/8/8/4K3 w - - 0 1',
    color: 'white',
    hand: ['raggio-di-pippo'],
    solution: { kind: 'ability', id: 'raggio-di-pippo', payload: { type: 'none' } },
    goal: 'exact',
  },
  {
    id: 'colpo-di-stato-scacco',
    title: 'Scambio a sorpresa',
    prompt: 'Usa Colpo di stato per portare la torre in e1 e dare matto al re nemico!',
    hint: 'Scambia il tuo re in e1 con la torre in c1: la torre finisce su e1 ed è scacco matto!',
    difficulty: 'Medio',
    fen: '3rkr2/3p1p2/8/8/8/8/8/2R1K3 w - - 0 1',
    color: 'white',
    hand: ['colpo-di-stato'],
    solution: { kind: 'ability', id: 'colpo-di-stato', payload: { type: 'square', square: 'c1' } },
    goal: 'mate',
  },
  {
    id: 'governo-fantoccio-matto',
    title: 'Cambio di poltrone',
    prompt: 'Usa Governo fantoccio per mettere la donna davanti al re avversario e fare matto!',
    hint: 'Scambia il pedone in g7 con la tua donna in d2.',
    difficulty: 'Facile',
    fen: '6k1/5pPp/5P2/8/8/8/3Q4/6K1 w - - 0 1',
    color: 'white',
    hand: ['governo-fantoccio'],
    solution: { kind: 'ability', id: 'governo-fantoccio', payload: { type: 'squarePair', a: 'd2', b: 'g7' } },
    goal: 'mate',
  },
  {
    id: 'elezioni-anticipate-matto',
    title: 'Alfiere lampo',
    prompt: 'Usa Elezioni anticipate per promuovere ad alfiere il pedone sulla 6ª traversa e dare matto!',
    hint: 'Il pedone in f6, promosso ad alfiere, colpisce il re in h8 sulla grande diagonale.',
    difficulty: 'Facile',
    fen: '6bk/7p/5P1K/8/8/8/8/8 w - - 0 1',
    color: 'white',
    hand: ['elezioni-anticipate'],
    solution: { kind: 'ability', id: 'elezioni-anticipate', payload: { type: 'square', square: 'f6' } },
    goal: 'mate',
  },
  {
    id: 'linciaggio-donna',
    title: 'Assalto laterale',
    prompt: 'Usa Linciaggio per mangiare la donna avversaria col tuo pedone accanto!',
    hint: 'Scegli il pedone in d5 e la donna nera in e5 sulla stessa traversa.',
    difficulty: 'Facile',
    fen: '4k3/8/8/3Pq3/8/8/8/4K3 w - - 0 1',
    color: 'white',
    hand: ['linciaggio'],
    solution: { kind: 'ability', id: 'linciaggio', payload: { type: 'squarePair', a: 'd5', b: 'e5' } },
    goal: 'exact',
  },
  {
    id: 'degradazione-alfiere',
    title: 'Taglio di grado',
    prompt: 'Usa Degradazione per trasformare in pedone il cavallo nemico adiacente alla tua torre.',
    hint: 'Clicca il cavallo nero in e5 accanto alla torre in d5.',
    difficulty: 'Facile',
    fen: '4k3/8/8/3Rn3/8/8/8/4K3 w - - 0 1',
    color: 'white',
    hand: ['degradazione'],
    solution: { kind: 'ability', id: 'degradazione', payload: { type: 'square', square: 'e5' } },
    goal: 'exact',
  },
  {
    id: 'rivolta-matto',
    title: 'Avanzata coordinata',
    prompt: 'Usa Rivolta per spingere il pedone giusto e dare scacco matto al re nero!',
    hint: 'Avanza il pedone in g6 su g7 per dare scacco matto al re in h8!',
    difficulty: 'Medio',
    fen: '6bk/7p/5KP1/8/8/8/8/8 w - - 0 1',
    color: 'white',
    hand: ['rivolta'],
    solution: { kind: 'ability', id: 'rivolta', payload: { type: 'squares', squares: ['g6'] } },
    goal: 'mate',
  },
  {
    id: 'cambio-di-colore-matto',
    title: 'Cambio di diagonale',
    prompt: 'Usa Cambio di colore per spostare l’alfiere sulla diagonale vincente e dare matto!',
    hint: 'Muovi l’alfiere da f5 a f6 (1 passo verticale) per colpire il re in h8.',
    difficulty: 'Medio',
    fen: '6bk/7p/7K/5B2/8/8/8/8 w - - 0 1',
    color: 'white',
    hand: ['cambio-di-colore'],
    solution: { kind: 'ability', id: 'cambio-di-colore', payload: { type: 'squarePair', a: 'f5', b: 'f6' } },
    goal: 'mate',
  },
  {
    id: 'alt-account-matto',
    title: 'Infiltrazione',
    prompt: 'Usa Alt account per scambiare il tuo cavallo con quello nero in f7 e dare matto affogato!',
    hint: 'Scambia il cavallo bianco in b1 con il cavallo nero in f7.',
    difficulty: 'Medio',
    fen: '6rk/5npp/8/8/8/8/8/1N2K3 w - - 0 1',
    color: 'white',
    hand: ['alt-account'],
    solution: { kind: 'ability', id: 'alt-account', payload: { type: 'squarePair', a: 'b1', b: 'f7' } },
    goal: 'mate',
  },
  {
    id: 'fuori-dai-piedi-spinta',
    title: 'Sgombero immediato',
    prompt: 'Usa Fuori dai piedi! per respingere tutti i pezzi avversari attorno a Pippo.',
    hint: 'Basta attivare Fuori dai piedi! senza scegliere bersagli.',
    difficulty: 'Facile',
    fen: '4k3/8/8/2n1p3/3Q4/2b5/8/4K3 w - - 0 1',
    color: 'white',
    hand: ['fuori-dai-piedi'],
    solution: { kind: 'ability', id: 'fuori-dai-piedi', payload: { type: 'none' } },
    goal: 'exact',
  },
  {
    id: 'ricomincia-salvataggio',
    title: 'Ritirata strategica',
    prompt: 'La tua donna in e5 è intrappolata: usa Ricomincia da capo per riportarla in salvo su d1!',
    hint: 'Scegli la donna in e5 e la sua casa di partenza d1.',
    difficulty: 'Tattico',
    fen: 'k7/8/3r1r2/4Q3/3n1n2/8/8/4K3 w - - 0 1',
    color: 'white',
    hand: ['ricomincia-da-capo'],
    solution: { kind: 'ability', id: 'ricomincia-da-capo', payload: { type: 'squarePair', a: 'e5', b: 'd1' } },
    goal: 'exact',
  },
  {
    id: 'cannonata-corridoio-nero',
    title: 'Fuoco di copertura',
    prompt: 'Giochi col Nero: usa Cannonata oltre il pedone schermo per eliminare la Torre bianca!',
    hint: 'La tua torre in e8 usa il pedone in e5 come schermo per colpire la torre bianca in e2.',
    difficulty: 'Medio',
    fen: '4r1k1/5ppp/8/4p3/8/8/4RPPP/6K1 b - - 0 1',
    color: 'black',
    hand: ['cannonata'],
    solution: { kind: 'ability', id: 'cannonata', payload: { type: 'square', square: 'e2' } },
    goal: 'exact',
  },
  {
    id: 'colpo-di-stato-fuga',
    title: 'Trono al sicuro',
    prompt: 'Il tuo Re è esposto al centro: usa Colpo di stato per scambiarlo con la torre in g1 e mettere la torre in colonna aperta!',
    hint: 'Scambia il tuo re in e1 con la torre in g1.',
    difficulty: 'Medio',
    fen: '6k1/5ppp/8/8/8/8/5PPP/4K1R1 w - - 0 1',
    color: 'white',
    hand: ['colpo-di-stato'],
    solution: { kind: 'ability', id: 'colpo-di-stato', payload: { type: 'square', square: 'g1' } },
    goal: 'exact',
  },
  {
    id: 'degradazione-alfiere-nero',
    title: 'Abbassamento di grado',
    prompt: 'Giochi col Nero: degrada l’alfiere bianco minaccioso accanto alla tua torre in d5!',
    hint: 'Clicca l’alfiere bianco in c4 adiacente alla torre nera in d5.',
    difficulty: 'Facile',
    fen: '6k1/5ppp/8/3r4/2B5/8/5PPP/6K1 b - - 0 1',
    color: 'black',
    hand: ['degradazione'],
    solution: { kind: 'ability', id: 'degradazione', payload: { type: 'square', square: 'c4' } },
    goal: 'exact',
  },
  {
    id: 'cambio-di-colore-nero-matto',
    title: 'Diagonale mortale',
    prompt: 'Giochi col Nero: sposta l’alfiere di una casa con Cambio di colore per dare scacco matto!',
    hint: 'Muovi l’alfiere da c4 a c3 per colpire il re bianco in a1.',
    difficulty: 'Medio',
    fen: '8/8/8/8/2b5/k7/p7/KB6 b - - 0 1',
    color: 'black',
    hand: ['cambio-di-colore'],
    solution: { kind: 'ability', id: 'cambio-di-colore', payload: { type: 'squarePair', a: 'c4', b: 'c3' } },
    goal: 'mate',
  },
  {
    id: 'elezioni-anticipate-nero',
    title: 'Urne sulla terza',
    prompt: 'Giochi col Nero: usa Elezioni anticipate sul pedone in c3 per promuovere ad alfiere e dare matto!',
    hint: 'Il pedone nero in c3 (6ª traversa per il Nero) promosso ad alfiere dà matto al re in a1.',
    difficulty: 'Medio',
    fen: '8/8/8/8/8/k1p5/p7/KB6 b - - 0 1',
    color: 'black',
    hand: ['elezioni-anticipate'],
    solution: { kind: 'ability', id: 'elezioni-anticipate', payload: { type: 'square', square: 'c3' } },
    goal: 'mate',
  },
  {
    id: 'linciaggio-torre',
    title: 'Imboscata di traversa',
    prompt: 'Usa Linciaggio per catturare di lato la torre avversaria col tuo pedone!',
    hint: 'Scegli il pedone bianco in f5 e la torre nera in g5.',
    difficulty: 'Facile',
    fen: '6k1/5ppp/8/5Pr1/8/8/5PPP/6K1 w - - 0 1',
    color: 'white',
    hand: ['linciaggio'],
    solution: { kind: 'ability', id: 'linciaggio', payload: { type: 'squarePair', a: 'f5', b: 'g5' } },
    goal: 'exact',
  },
  {
    id: 'alt-account-forchetta',
    title: 'Cavallo di Troia',
    prompt: 'Usa Alt account per scambiare il tuo cavallo con quello nero e piombare su c7!',
    hint: 'Scambia il cavallo bianco in g1 con il cavallo nero in c7.',
    difficulty: 'Medio',
    fen: 'r3k2r/2n2ppp/8/8/8/8/5PPP/4K1N1 w - - 0 1',
    color: 'white',
    hand: ['alt-account'],
    solution: { kind: 'ability', id: 'alt-account', payload: { type: 'squarePair', a: 'g1', b: 'c7' } },
    goal: 'exact',
  },
  {
    id: 'raggio-pippo-scudo',
    title: 'Sbarramento radiale',
    prompt: 'Usa Raggio di Pippo dalla casa centrale per spazzare via 4 pedoni avversari in una volta!',
    hint: 'Attiva Raggio di Pippo: la tua donna in d4 elimina il primo pedone nemico su ogni raggio libero.',
    difficulty: 'Facile',
    fen: '6k1/3p4/5p2/8/1p1Q2p1/8/8/6K1 w - - 0 1',
    color: 'white',
    hand: ['raggio-di-pippo'],
    solution: { kind: 'ability', id: 'raggio-di-pippo', payload: { type: 'none' } },
    goal: 'exact',
  },
  {
    id: 'comunicato-urlato-diagonale',
    title: 'COMUNICATO UFFICIALE',
    prompt: 'Usa Comunicato in maiuscolo per respingere i pezzi nemici lungo le diagonali del tuo alfiere!',
    hint: 'Attiva Comunicato in maiuscolo (nessun bersaglio richiesto).',
    difficulty: 'Facile',
    fen: '4k3/8/5n2/2r5/3B4/8/8/4K3 w - - 0 1',
    color: 'white',
    hand: ['comunicato-in-maiuscolo'],
    solution: { kind: 'ability', id: 'comunicato-in-maiuscolo', payload: { type: 'none' } },
    goal: 'exact',
  },
  {
    id: 'ricomincia-torre-matto',
    title: 'Ritorno letale',
    prompt: 'Usa Ricomincia da capo per riportare la tua torre su h1 e aprire un attacco decisivo!',
    hint: 'Scegli la torre bianca in c4 e la casa di partenza libera h1.',
    difficulty: 'Tattico',
    fen: '6k1/5ppp/8/8/2R5/8/5PPP/4K3 w - - 0 1',
    color: 'white',
    hand: ['ricomincia-da-capo'],
    solution: { kind: 'ability', id: 'ricomincia-da-capo', payload: { type: 'squarePair', a: 'c4', b: 'h1' } },
    goal: 'exact',
  },
];

export const todayKey = (date: Date = new Date()): string => date.toISOString().slice(0, 10);

const hashKey = (key: string): number => {
  let h = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

/** Restituisce l'Enigma del Giorno (uguale per tutti nello stesso giorno UTC). */
export const dailyPuzzle = (dateKey: string = todayKey()): Puzzle =>
  PUZZLES[hashKey(dateKey) % PUZZLES.length]!;

/** Costruisce la posizione Discepoli giocabile per un enigma. */
export const buildPuzzlePosition = (puzzle: Puzzle): Position => {
  const extra = initialExtraState();
  extra.abilities[puzzle.color].chosen = [...puzzle.hand];
  extra.abilities[puzzle.color].hand = [...puzzle.hand];
  const pos = discepoliFromFen(puzzle.fen, extra);
  if (!pos) throw new Error(`FEN non valido per enigma ${puzzle.id}`);
  return pos;
};

const samePayload = (a: AbilityPayload, b: AbilityPayload): boolean => {
  if (a.type !== b.type) return false;
  switch (a.type) {
    case 'none':
      return true;
    case 'square':
      return a.square === (b as typeof a).square;
    case 'file':
      return a.file === (b as typeof a).file;
    case 'squarePair': {
      const other = b as typeof a;
      return (a.a === other.a && a.b === other.b) || (a.a === other.b && a.b === other.a);
    }
    case 'squares': {
      const other = b as typeof a;
      if (a.squares.length !== other.squares.length) return false;
      return a.squares.every((s, i) => s === other.squares[i]);
    }
    case 'roleAndSquare': {
      const other = b as typeof a;
      return a.role === other.role && a.square === other.square;
    }
  }
};

export const sameAction = (a: Action, b: Action): boolean => {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'move' && b.kind === 'move') return a.uci === b.uci;
  if (a.kind === 'ability' && b.kind === 'ability') return a.id === b.id && samePayload(a.payload, b.payload);
  return false;
};

/** Verifica se l'azione scelta risolve l'enigma. */
export const matchesPuzzleSolution = (puzzle: Puzzle, action: Action, after: Position): boolean => {
  const out = after.outcome();
  if (out?.winner === puzzle.color && out.reason === 'checkmate') return true;
  if (puzzle.goal === 'mate') return false;
  return sameAction(action, puzzle.solution);
};

/** Ordine pseudo-casuale degli enigmi per una sessione di Tempesta di Abilità. */
export const stormDeck = (seed: number = Date.now()): Puzzle[] => {
  const copy = [...PUZZLES];
  let s = seed >>> 0 || 1;
  for (let i = copy.length - 1; i > 0; i -= 1) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
};
