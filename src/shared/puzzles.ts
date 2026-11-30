import type { Role } from 'chessops/types';
import { discepoliFromFen } from './discepoli.ts';
import type { AbilityId, AbilityPayload, Action } from './discepoli-types.ts';
import { initialExtraState } from './discepoli-types.ts';
import type { Color, Position } from './variant.ts';

export type PuzzleDifficulty = 'facile' | 'medio' | 'difficile';
export type PuzzleGoal = 'mate';

export interface Puzzle {
  id: string;
  title: string;
  prompt: string;
  hint: string;
  difficulty: PuzzleDifficulty;
  ability: AbilityId;
  fen: string;
  color: Color;
  hand: AbilityId[];
  capturedOwn?: Role[];
  solution: Action;
  goal: PuzzleGoal;
}

/**
 * 24 enigmi curati per l'Enigma del Giorno e l'Archivio.
 * Ogni posizione è verificata automaticamente da tests/puzzles.test.ts contro
 * il motore reale discepoli.ts (mossa/abilità 100% legale che porta a matto).
 */
export const PUZZLES: readonly Puzzle[] = [
  {
    id: 'enigma-01',
    title: 'Coordinate fatali',
    prompt: 'Dai matto in 1 usando Manda la mappa.',
    hint: 'Scegli una casa sull’ottava traversa per far scattare la batteria di Torri.',
    difficulty: 'facile',
    ability: 'manda-la-mappa',
    fen: '4k3/2R5/3R4/2R1N3/8/5K2/8/8 w - - 0 1',
    color: 'white',
    hand: ['manda-la-mappa'],
    solution: { kind: 'ability', id: 'manda-la-mappa', payload: { type: 'square', square: 'c8' } },
    goal: 'mate',
  },
  {
    id: 'enigma-02',
    title: 'Sentenza sulla colonna A',
    prompt: 'Dai matto in 1 con Al patibolo.',
    hint: 'Elimina il pedone che fa da scudo al Re nero in a8.',
    difficulty: 'facile',
    ability: 'al-patibolo',
    fen: 'k7/p5N1/R3p3/4K3/7N/8/8/1Q6 w - - 0 1',
    color: 'white',
    hand: ['al-patibolo'],
    solution: { kind: 'ability', id: 'al-patibolo', payload: { type: 'square', square: 'a7' } },
    goal: 'mate',
  },
  {
    id: 'enigma-03',
    title: 'Scambio al vertice',
    prompt: 'Dai matto in 1 usando Governo fantoccio.',
    hint: 'Scambia la Torre in a2 con l’Alfiere in d8 per chiudere il corridoio.',
    difficulty: 'medio',
    ability: 'governo-fantoccio',
    fen: '3B1k2/R7/3K4/8/8/8/R7/8 w - - 0 1',
    color: 'white',
    hand: ['governo-fantoccio', 'manda-la-mappa'],
    solution: { kind: 'ability', id: 'governo-fantoccio', payload: { type: 'squarePair', a: 'a2', b: 'd8' } },
    goal: 'mate',
  },
  {
    id: 'enigma-04',
    title: 'Doppio salto furtivo',
    prompt: 'Dai matto in 1 con Ban evasion.',
    hint: 'Fai rimbalzare il Cavallo da d2 passando per c4 fino a chiudere in a5.',
    difficulty: 'difficile',
    ability: 'ban-evasion',
    fen: '8/2p5/2k5/1p6/3Q2p1/1p6/3N4/7K w - - 0 1',
    color: 'white',
    hand: ['ban-evasion'],
    solution: { kind: 'ability', id: 'ban-evasion', payload: { type: 'squares', squares: ['d2', 'c4', 'a5'] } },
    goal: 'mate',
  },
  {
    id: 'enigma-05',
    title: 'Purga sulla colonna E',
    prompt: 'Dai matto in 1 con Purga Purga.',
    hint: 'Ripulisci la colonna centrale dove si nasconde il Re avversario.',
    difficulty: 'facile',
    ability: 'purga-purga',
    fen: '4k3/p3p3/8/3R1Rr1/6p1/K7/4R3/8 w - - 0 1',
    color: 'white',
    hand: ['purga-purga'],
    solution: { kind: 'ability', id: 'purga-purga', payload: { type: 'file', file: 'e' } },
    goal: 'mate',
  },
  {
    id: 'enigma-06',
    title: 'Il ritorno del Ronin',
    prompt: 'Dai matto in 1 richiamando un pezzo con Ronin.',
    hint: 'Fai rinascere la Torre catturata sulla casa g2.',
    difficulty: 'medio',
    ability: 'ronin',
    fen: '3n4/8/8/4N1p1/2P3R1/7k/8/7K w - - 0 1',
    color: 'white',
    hand: ['ronin'],
    capturedOwn: ['rook'],
    solution: { kind: 'ability', id: 'ronin', payload: { type: 'roleAndSquare', role: 'rook', square: 'g2' } },
    goal: 'mate',
  },
  {
    id: 'enigma-07',
    title: 'Sgombero immediato',
    prompt: 'Dai matto in 1 usando Fuori dai piedi!.',
    hint: 'Spingi via la Donna nera e i pezzi intorno alla tua Donna in f7.',
    difficulty: 'facile',
    ability: 'fuori-dai-piedi',
    fen: '5B2/5Qp1/1b5k/q5p1/8/1K6/5B2/8 w - - 0 1',
    color: 'white',
    hand: ['fuori-dai-piedi', 'rivolta'],
    solution: { kind: 'ability', id: 'fuori-dai-piedi', payload: { type: 'none' } },
    goal: 'mate',
  },
  {
    id: 'enigma-08',
    title: 'Marcia dei Discepoli',
    prompt: 'Dai matto in 1 avanzando i pedoni con Rivolta.',
    hint: 'Avanza insieme i pedoni in d6 ed e5 per sigillare la fuga del Re.',
    difficulty: 'difficile',
    ability: 'rivolta',
    fen: '2k5/1pP5/1K1P2p1/4P3/p3n3/8/8/8 w - - 0 1',
    color: 'white',
    hand: ['rivolta', 'governo-fantoccio'],
    solution: { kind: 'ability', id: 'rivolta', payload: { type: 'squares', squares: ['e5', 'd6'] } },
    goal: 'mate',
  },
  {
    id: 'enigma-09',
    title: 'Rotta verso b8',
    prompt: 'Dai matto in 1 con Manda la mappa.',
    hint: 'Teletrasporta la Torre sull’ottava traversa accanto all’Alfiere.',
    difficulty: 'facile',
    ability: 'manda-la-mappa',
    fen: '4kB2/1KR5/8/8/8/8/8/NR6 w - - 0 1',
    color: 'white',
    hand: ['manda-la-mappa'],
    solution: { kind: 'ability', id: 'manda-la-mappa', payload: { type: 'square', square: 'b8' } },
    goal: 'mate',
  },
  {
    id: 'enigma-10',
    title: 'Breccia in g7',
    prompt: 'Dai matto in 1 con Al patibolo.',
    hint: 'Colpisci il pedone g7 davanti al Re nero.',
    difficulty: 'facile',
    ability: 'al-patibolo',
    fen: '6k1/6p1/q4RR1/8/8/7R/8/6K1 w - - 0 1',
    color: 'white',
    hand: ['al-patibolo'],
    solution: { kind: 'ability', id: 'al-patibolo', payload: { type: 'square', square: 'g7' } },
    goal: 'mate',
  },
  {
    id: 'enigma-11',
    title: 'Inversione sulla colonna H',
    prompt: 'Dai matto in 1 con Governo fantoccio.',
    hint: 'Scambia la Torre in d3 con l’Alfiere in h7.',
    difficulty: 'medio',
    ability: 'governo-fantoccio',
    fen: '8/3p3B/4b2k/6p1/8/3R4/1B6/4K3 w - - 0 1',
    color: 'white',
    hand: ['governo-fantoccio', 'al-patibolo'],
    solution: { kind: 'ability', id: 'governo-fantoccio', payload: { type: 'squarePair', a: 'd3', b: 'h7' } },
    goal: 'mate',
  },
  {
    id: 'enigma-12',
    title: 'Aggiramento in c7',
    prompt: 'Dai matto in 1 con Ban evasion.',
    hint: 'Parti dal Cavallo in a3, passa per b5 e atterra in c7.',
    difficulty: 'difficile',
    ability: 'ban-evasion',
    fen: '1K6/2p5/k5B1/8/7r/NRB5/8/8 w - - 0 1',
    color: 'white',
    hand: ['ban-evasion'],
    solution: { kind: 'ability', id: 'ban-evasion', payload: { type: 'squares', squares: ['a3', 'b5', 'c7'] } },
    goal: 'mate',
  },
  {
    id: 'enigma-13',
    title: 'Colonna D sgombera',
    prompt: 'Dai matto in 1 con Purga Purga.',
    hint: 'Scegli la colonna d per aprire il fuoco diretto sul Re in e6.',
    difficulty: 'medio',
    ability: 'purga-purga',
    fen: '8/Q7/2Rpk3/1p4R1/8/2Q1Kn2/8/8 w - - 0 1',
    color: 'white',
    hand: ['purga-purga'],
    solution: { kind: 'ability', id: 'purga-purga', payload: { type: 'file', file: 'd' } },
    goal: 'mate',
  },
  {
    id: 'enigma-14',
    title: 'Rinascita in b2',
    prompt: 'Dai matto in 1 con Ronin.',
    hint: 'Posiziona la Torre catturata in b2 per chiudere la colonna.',
    difficulty: 'medio',
    ability: 'ronin',
    fen: '7N/8/6p1/1Q1q3b/2Bn4/k7/8/5K2 w - - 0 1',
    color: 'white',
    hand: ['ronin', 'governo-fantoccio'],
    capturedOwn: ['rook'],
    solution: { kind: 'ability', id: 'ronin', payload: { type: 'roleAndSquare', role: 'rook', square: 'b2' } },
    goal: 'mate',
  },
  {
    id: 'enigma-15',
    title: 'Assedio ad a8',
    prompt: 'Dai matto in 1 con Manda la mappa.',
    hint: 'Sposta la Torre in a8 per intrappolare il Re sul bordo.',
    difficulty: 'medio',
    ability: 'manda-la-mappa',
    fen: '3N3R/4p2K/k7/2Q5/3p1p2/8/8/8 w - - 0 1',
    color: 'white',
    hand: ['manda-la-mappa'],
    solution: { kind: 'ability', id: 'manda-la-mappa', payload: { type: 'square', square: 'a8' } },
    goal: 'mate',
  },
  {
    id: 'enigma-16',
    title: 'Taglio in c6',
    prompt: 'Dai matto in 1 con Al patibolo.',
    hint: 'Scegli la carta giusta e colpisci il pedone in c6.',
    difficulty: 'medio',
    ability: 'al-patibolo',
    fen: 'k7/p2p4/1Rp5/3B4/8/8/8/K1Q5 w - - 0 1',
    color: 'white',
    hand: ['al-patibolo', 'governo-fantoccio'],
    solution: { kind: 'ability', id: 'al-patibolo', payload: { type: 'square', square: 'c6' } },
    goal: 'mate',
  },
  {
    id: 'enigma-17',
    title: 'Donna in prima linea',
    prompt: 'Dai matto in 1 con Governo fantoccio.',
    hint: 'Scambia la Donna in b3 con l’Alfiere in h6.',
    difficulty: 'medio',
    ability: 'governo-fantoccio',
    fen: '8/1p5k/7B/8/8/KQ6/8/4B2R w - - 0 1',
    color: 'white',
    hand: ['governo-fantoccio'],
    solution: { kind: 'ability', id: 'governo-fantoccio', payload: { type: 'squarePair', a: 'b3', b: 'h6' } },
    goal: 'mate',
  },
  {
    id: 'enigma-18',
    title: 'Salto sulla casa b7',
    prompt: 'Dai matto in 1 con Ban evasion.',
    hint: 'Muovi il Cavallo da e4 via c5 fino a catturare in b7.',
    difficulty: 'difficile',
    ability: 'ban-evasion',
    fen: '3kb3/b7/3K4/8/4N1Q1/8/8/8 w - - 0 1',
    color: 'white',
    hand: ['ban-evasion'],
    solution: { kind: 'ability', id: 'ban-evasion', payload: { type: 'squares', squares: ['e4', 'c5', 'b7'] } },
    goal: 'mate',
  },
  {
    id: 'enigma-19',
    title: 'Sbarramento in h8',
    prompt: 'Dai matto in 1 con Manda la mappa.',
    hint: 'Scegli h8 per chiudere il Re nero sull’ultima traversa.',
    difficulty: 'facile',
    ability: 'manda-la-mappa',
    fen: '5k2/6RK/8/8/8/p7/8/R6R w - - 0 1',
    color: 'white',
    hand: ['manda-la-mappa', 'al-patibolo'],
    solution: { kind: 'ability', id: 'manda-la-mappa', payload: { type: 'square', square: 'h8' } },
    goal: 'mate',
  },
  {
    id: 'enigma-20',
    title: 'Colonna H liberata',
    prompt: 'Dai matto in 1 con Purga Purga.',
    hint: 'Ripulisci la colonna h per aprire la linea della Torre.',
    difficulty: 'facile',
    ability: 'purga-purga',
    fen: '6R1/8/pK5k/7p/2B5/8/7R/8 w - - 0 1',
    color: 'white',
    hand: ['purga-purga', 'governo-fantoccio'],
    solution: { kind: 'ability', id: 'purga-purga', payload: { type: 'file', file: 'h' } },
    goal: 'mate',
  },
  {
    id: 'enigma-21',
    title: 'Torre fantasma in g2',
    prompt: 'Dai matto in 1 con Ronin.',
    hint: 'Richiama la Torre in g2 accanto all’Alfiere.',
    difficulty: 'medio',
    ability: 'ronin',
    fen: '8/6R1/8/8/8/6Bk/8/5Kn1 w - - 0 1',
    color: 'white',
    hand: ['ronin', 'manda-la-mappa'],
    capturedOwn: ['rook'],
    solution: { kind: 'ability', id: 'ronin', payload: { type: 'roleAndSquare', role: 'rook', square: 'g2' } },
    goal: 'mate',
  },
  {
    id: 'enigma-22',
    title: 'Patibolo sul bordo',
    prompt: 'Dai matto in 1 con Al patibolo.',
    hint: 'Elimina il pedone in h6 per scoprire la Torre.',
    difficulty: 'facile',
    ability: 'al-patibolo',
    fen: '5R2/7k/5K1p/5b1R/8/8/8/8 w - - 0 1',
    color: 'white',
    hand: ['al-patibolo'],
    solution: { kind: 'ability', id: 'al-patibolo', payload: { type: 'square', square: 'h6' } },
    goal: 'mate',
  },
  {
    id: 'enigma-23',
    title: 'Staffetta sulla settima',
    prompt: 'Dai matto in 1 con Governo fantoccio.',
    hint: 'Scambia il Cavallo in a7 con la Torre in f7.',
    difficulty: 'difficile',
    ability: 'governo-fantoccio',
    fen: '3k4/N4R2/2B1B3/8/8/7K/8/8 w - - 0 1',
    color: 'white',
    hand: ['governo-fantoccio', 'al-patibolo'],
    solution: { kind: 'ability', id: 'governo-fantoccio', payload: { type: 'squarePair', a: 'a7', b: 'f7' } },
    goal: 'mate',
  },
  {
    id: 'enigma-24',
    title: 'Fuga impossibile in g7',
    prompt: 'Dai matto in 1 con Ban evasion.',
    hint: 'Parti dal Cavallo in h6, tocca f5 e chiudi in g7.',
    difficulty: 'difficile',
    ability: 'ban-evasion',
    fen: '8/pQ6/3rk1bN/7p/8/2B5/8/K7 w - - 0 1',
    color: 'white',
    hand: ['ban-evasion'],
    solution: { kind: 'ability', id: 'ban-evasion', payload: { type: 'squares', squares: ['h6', 'f5', 'g7'] } },
    goal: 'mate',
  },
];

/** Mini-sfide extra da 1 passo dedicate al pool di Tempesta di Abilità. */
export const STORM_EXTRAS: readonly Puzzle[] = [
  {
    id: 'tempesta-01',
    title: 'Colpo in a5',
    prompt: 'Matto in 1 con Al patibolo.',
    hint: 'Colpisci il pedone in a5.',
    difficulty: 'facile',
    ability: 'al-patibolo',
    fen: '2b5/8/k7/p7/R7/6R1/1R1p4/5K2 w - - 0 1',
    color: 'white',
    hand: ['al-patibolo', 'manda-la-mappa'],
    solution: { kind: 'ability', id: 'al-patibolo', payload: { type: 'square', square: 'a5' } },
    goal: 'mate',
  },
  {
    id: 'tempesta-02',
    title: 'Scoperta in h6',
    prompt: 'Matto in 1 con Al patibolo.',
    hint: 'Colpisci il pedone in h6.',
    difficulty: 'facile',
    ability: 'al-patibolo',
    fen: '8/7k/7p/6R1/3B4/7R/8/2K5 w - - 0 1',
    color: 'white',
    hand: ['al-patibolo'],
    solution: { kind: 'ability', id: 'al-patibolo', payload: { type: 'square', square: 'h6' } },
    goal: 'mate',
  },
  {
    id: 'tempesta-03',
    title: 'Varco in g6',
    prompt: 'Matto in 1 con Al patibolo.',
    hint: 'Elimina il pedone in g6.',
    difficulty: 'facile',
    ability: 'al-patibolo',
    fen: 'N7/6k1/6p1/5R2/6Q1/8/7Q/3K4 w - - 0 1',
    color: 'white',
    hand: ['al-patibolo'],
    solution: { kind: 'ability', id: 'al-patibolo', payload: { type: 'square', square: 'g6' } },
    goal: 'mate',
  },
  {
    id: 'tempesta-04',
    title: 'Rimbalzo in d6',
    prompt: 'Matto in 1 con Ban evasion.',
    hint: 'Cavallo g5 → e4 → d6.',
    difficulty: 'medio',
    ability: 'ban-evasion',
    fen: '2K1k3/5R2/8/1p3pN1/8/8/2N5/8 w - - 0 1',
    color: 'white',
    hand: ['ban-evasion', 'manda-la-mappa'],
    solution: { kind: 'ability', id: 'ban-evasion', payload: { type: 'squares', squares: ['g5', 'e4', 'd6'] } },
    goal: 'mate',
  },
  {
    id: 'tempesta-05',
    title: 'Chiusura in f7',
    prompt: 'Matto in 1 con Ban evasion.',
    hint: 'Cavallo e8 → d6 → f7.',
    difficulty: 'medio',
    ability: 'ban-evasion',
    fen: '4NK1k/5n2/8/5Q2/3p4/8/8/8 w - - 0 1',
    color: 'white',
    hand: ['ban-evasion'],
    solution: { kind: 'ability', id: 'ban-evasion', payload: { type: 'squares', squares: ['e8', 'd6', 'f7'] } },
    goal: 'mate',
  },
  {
    id: 'tempesta-06',
    title: 'Scatto in b4',
    prompt: 'Matto in 1 con Ban evasion.',
    hint: 'Cavallo a1 → c2 → b4.',
    difficulty: 'medio',
    ability: 'ban-evasion',
    fen: '8/6K1/k4p2/3Q4/8/4Q3/8/N7 w - - 0 1',
    color: 'white',
    hand: ['ban-evasion'],
    solution: { kind: 'ability', id: 'ban-evasion', payload: { type: 'squares', squares: ['a1', 'c2', 'b4'] } },
    goal: 'mate',
  },
  {
    id: 'tempesta-07',
    title: 'Scambio b6–e8',
    prompt: 'Matto in 1 con Governo fantoccio.',
    hint: 'Scambia Torre b6 e Cavallo e8.',
    difficulty: 'medio',
    ability: 'governo-fantoccio',
    fen: '4Nk2/2K2B1R/1R6/8/8/8/p7/8 w - - 0 1',
    color: 'white',
    hand: ['governo-fantoccio', 'fuori-dai-piedi'],
    solution: { kind: 'ability', id: 'governo-fantoccio', payload: { type: 'squarePair', a: 'b6', b: 'e8' } },
    goal: 'mate',
  },
  {
    id: 'tempesta-08',
    title: 'Torre su h5',
    prompt: 'Matto in 1 con Governo fantoccio.',
    hint: 'Scambia b2 con h5.',
    difficulty: 'facile',
    ability: 'governo-fantoccio',
    fen: '7k/5K2/8/7N/8/8/1R6/8 w - - 0 1',
    color: 'white',
    hand: ['governo-fantoccio'],
    solution: { kind: 'ability', id: 'governo-fantoccio', payload: { type: 'squarePair', a: 'b2', b: 'h5' } },
    goal: 'mate',
  },
  {
    id: 'tempesta-09',
    title: 'Scambio in settima',
    prompt: 'Matto in 1 con Governo fantoccio.',
    hint: 'Scambia c6 con a7.',
    difficulty: 'medio',
    ability: 'governo-fantoccio',
    fen: 'k7/N4p2/2R1pb2/8/R3K3/8/8/8 w - - 0 1',
    color: 'white',
    hand: ['governo-fantoccio', 'ban-evasion'],
    solution: { kind: 'ability', id: 'governo-fantoccio', payload: { type: 'squarePair', a: 'c6', b: 'a7' } },
    goal: 'mate',
  },
  {
    id: 'tempesta-10',
    title: 'Mappa su a3',
    prompt: 'Matto in 1 con Manda la mappa.',
    hint: 'Teletrasporta la Torre in a3.',
    difficulty: 'facile',
    ability: 'manda-la-mappa',
    fen: '8/8/k7/8/1R6/3K3R/8/4B3 w - - 0 1',
    color: 'white',
    hand: ['manda-la-mappa'],
    solution: { kind: 'ability', id: 'manda-la-mappa', payload: { type: 'square', square: 'a3' } },
    goal: 'mate',
  },
  {
    id: 'tempesta-11',
    title: 'Mappa su h5',
    prompt: 'Matto in 1 con Manda la mappa.',
    hint: 'Scegli la casa h5.',
    difficulty: 'facile',
    ability: 'manda-la-mappa',
    fen: 'B7/5B2/1p5k/1R4R1/7K/8/8/8 w - - 0 1',
    color: 'white',
    hand: ['manda-la-mappa'],
    solution: { kind: 'ability', id: 'manda-la-mappa', payload: { type: 'square', square: 'h5' } },
    goal: 'mate',
  },
  {
    id: 'tempesta-12',
    title: 'Mappa su g8',
    prompt: 'Matto in 1 con Manda la mappa.',
    hint: 'Scegli la casa g8.',
    difficulty: 'facile',
    ability: 'manda-la-mappa',
    fen: '7k/p5R1/8/8/2N2p2/1p1K2R1/8/8 w - - 0 1',
    color: 'white',
    hand: ['manda-la-mappa'],
    solution: { kind: 'ability', id: 'manda-la-mappa', payload: { type: 'square', square: 'g8' } },
    goal: 'mate',
  },
  {
    id: 'tempesta-13',
    title: 'Purga sulla colonna A',
    prompt: 'Matto in 1 con Purga Purga.',
    hint: 'Scegli la colonna a.',
    difficulty: 'facile',
    ability: 'purga-purga',
    fen: 'R7/p7/k1K5/p7/1q6/8/8/8 w - - 0 1',
    color: 'white',
    hand: ['purga-purga'],
    solution: { kind: 'ability', id: 'purga-purga', payload: { type: 'file', file: 'a' } },
    goal: 'mate',
  },
  {
    id: 'tempesta-14',
    title: 'Purga sulla colonna E',
    prompt: 'Matto in 1 con Purga Purga.',
    hint: 'Scegli la colonna e.',
    difficulty: 'facile',
    ability: 'purga-purga',
    fen: '4k3/4p3/1p4p1/8/4RR2/8/1K1R4/7B w - - 0 1',
    color: 'white',
    hand: ['purga-purga'],
    solution: { kind: 'ability', id: 'purga-purga', payload: { type: 'file', file: 'e' } },
    goal: 'mate',
  },
  {
    id: 'tempesta-15',
    title: 'Ronin sul bordo',
    prompt: 'Matto in 1 con Ronin.',
    hint: 'Fai rinascere la Torre in b2.',
    difficulty: 'medio',
    ability: 'ronin',
    fen: '8/3P4/4B3/8/3Q4/k5K1/8/8 w - - 0 1',
    color: 'white',
    hand: ['ronin'],
    capturedOwn: ['rook'],
    solution: { kind: 'ability', id: 'ronin', payload: { type: 'roleAndSquare', role: 'rook', square: 'b2' } },
    goal: 'mate',
  },
  {
    id: 'tempesta-16',
    title: 'Ronin in colonna B',
    prompt: 'Matto in 1 con Ronin.',
    hint: 'Fai rinascere la Torre in b2.',
    difficulty: 'medio',
    ability: 'ronin',
    fen: '8/8/8/2P5/2Q5/k7/8/1K6 w - - 0 1',
    color: 'white',
    hand: ['ronin'],
    capturedOwn: ['rook'],
    solution: { kind: 'ability', id: 'ronin', payload: { type: 'roleAndSquare', role: 'rook', square: 'b2' } },
    goal: 'mate',
  },
];

export const STORM_POOL: readonly Puzzle[] = [...PUZZLES, ...STORM_EXTRAS];

/** Restituisce la chiave data locale YYYY-MM-DD (usata per il seed giornaliero). */
export const localDateKey = (date: Date = new Date()): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

/** Hash deterministico FNV-1a a 32 bit su stringa YYYY-MM-DD → indice nel dataset. */
export const dailyPuzzleIndex = (dateKey: string, total: number = PUZZLES.length): number => {
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i += 1) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % total;
};

/** Restituisce l'Enigma del Giorno deterministico per una data (default: oggi). */
export const getDailyPuzzle = (date: Date | string = new Date()): Puzzle => {
  const key = typeof date === 'string' ? date : localDateKey(date);
  return PUZZLES[dailyPuzzleIndex(key, PUZZLES.length)]!;
};

/** Costruisce la posizione Discepoli iniziale per un enigma. */
export const createPuzzlePosition = (puzzle: Puzzle): Position => {
  const extra = initialExtraState();
  extra.abilities[puzzle.color] = {
    chosen: [...new Set(puzzle.hand)],
    hand: [...puzzle.hand],
    drawsUsed: 0,
    lastDrawn: null,
  };
  if (puzzle.capturedOwn?.length) {
    extra.capturedOwn[puzzle.color] = [...puzzle.capturedOwn];
  }
  const pos = discepoliFromFen(puzzle.fen, extra);
  if (!pos) throw new Error(`FEN non valido nell'enigma ${puzzle.id}: ${puzzle.fen}`);
  return pos;
};

const samePayload = (id: AbilityId, a: AbilityPayload, b: AbilityPayload): boolean => {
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
      if (id === 'ban-evasion') return a.squares.every((sq, i) => sq === other.squares[i]);
      const sa = [...a.squares].sort();
      const sb = [...other.squares].sort();
      return sa.every((sq, i) => sq === sb[i]);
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
  if (a.kind === 'ability' && b.kind === 'ability') {
    return a.id === b.id && samePayload(a.id, a.payload, b.payload);
  }
  return false;
};

export interface PuzzleAttemptResult {
  legal: boolean;
  ok: boolean;
  checkmate: boolean;
  nextFen?: string;
  label?: string;
}

/** Valuta un'azione giocata sull'enigma usando il motore reale discepoli.ts. */
export const evaluatePuzzleAction = (puzzle: Puzzle, action: Action): PuzzleAttemptResult => {
  const pos = createPuzzlePosition(puzzle);
  const played = pos.playAction ? pos.playAction(action) : action.kind === 'move' ? pos.play(action.uci) : null;
  if (!played) return { legal: false, ok: false, checkmate: false };
  const outcome = played.position.outcome();
  const checkmate = outcome?.reason === 'checkmate' && outcome.winner === puzzle.color;
  const ok = puzzle.goal === 'mate' ? checkmate : sameAction(action, puzzle.solution);
  return {
    legal: true,
    ok,
    checkmate,
    nextFen: played.position.fen,
    label: played.label,
  };
};
