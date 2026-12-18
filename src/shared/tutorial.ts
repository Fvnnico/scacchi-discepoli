import type { AbilityId, AbilityPayload, Action } from './discepoli-types.ts';
import { initialExtraState, MAX_DRAWS_PER_PLAYER } from './discepoli-types.ts';
import { discepoliFromFen } from './discepoli.ts';
import type { Color, Position } from './variant.ts';

/** Come il giocatore sceglie il bersaglio dopo aver cliccato la carta. */
export type LessonTargetKind = 'none' | 'square' | 'file' | 'banEvasion';

/**
 * Esito richiesto da una lezione pratica:
 *  - 'action': l'azione deve essere legale sul motore e passare `accept`;
 *  - 'refused': l'azione deve essere RIFIUTATA dal motore (es. stallo collaterale) e passare `accept`.
 */
export type LessonGoal = 'action' | 'refused';

export interface PracticeSetup {
  fen: string;
  color: Color;
  /** Carte in mano (vuoto = lezione con sola mossa normale). */
  hand: AbilityId[];
  targetKind?: LessonTargetKind;
  goal: LessonGoal;
  /** Decide se l'azione tentata è quella che la lezione vuole vedere. */
  accept(action: Action): boolean;
  /** Soluzione canonica, usata dai test unitari sul motore e dal pulsante "Mostrami". */
  solution: Action;
  /** Suggerimento mostrato se l'azione è sbagliata. */
  hint: string;
  /** Messaggio positivo a lezione completata. */
  success: string;
}

export type LessonKind = 'fazioni' | 'personaggi' | 'pratica' | 'modalita' | 'finale';

export interface Lesson {
  id: string;
  title: string;
  kind: LessonKind;
  /** Paragrafi di spiegazione (testo semplice). */
  intro: string[];
  practice?: PracticeSetup;
}

const move = (uci: string): Action => ({ kind: 'move', uci });
const ability = (id: AbilityId, payload: AbilityPayload): Action => ({ kind: 'ability', id, payload });

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** Le 10 lezioni del tutorial. I testi riprendono le regole reali di src/shared/abilities/*, caos.ts e geometry.ts. */
export const LESSONS: readonly Lesson[] = [
  {
    id: 'fazioni',
    title: 'Le due fazioni',
    kind: 'fazioni',
    intro: [
      'Si gioca su una scacchiera normale, con le regole degli scacchi di sempre. La variante Discepoli aggiunge poteri speciali ai pezzi.',
      'Il Bianco è l’Impero (legno e ottone), il Nero è la CGI (acciaio, rosso e nero). Si muove un pezzo per volta: chi dà scacco matto vince.',
    ],
  },
  {
    id: 'personaggi',
    title: 'I 9 personaggi',
    kind: 'personaggi',
    intro: [
      'Ogni tipo di pezzo è un personaggio con due abilità. Torri, Alfieri e Cavalli sono due per tipo: sono personaggi diversi, con abilità diverse.',
      'Qui sotto trovi il Re, la Donna, le Torri, gli Alfieri, i Cavalli e il Pedone, con le loro abilità.',
    ],
  },
  {
    id: 'carte-immediate',
    title: 'Le carte abilità (immediate)',
    kind: 'pratica',
    intro: [
      `Prima della partita scegli 3 abilità: sono le tue carte in mano. Ogni volta che dai scacco peschi 1 carta casuale, fino a ${MAX_DRAWS_PER_PLAYER} pescate a partita.`,
      'Per giocare una carta: clicca la carta, poi (se serve) il bersaglio sulla scacchiera. Usare una carta consuma il turno e la carta si scarta.',
      'Le abilità immediate non hanno bersaglio: basta cliccare la carta. Fuori dai piedi! fa arretrare di una casa il primo pezzo avversario entro 2 case dalla tua Donna in ogni direzione; chi non ha spazio per arretrare viene eliminato.',
    ],
    practice: {
      fen: '4k3/8/8/3pp3/3Q4/8/8/4K3 w - - 0 1',
      color: 'white',
      hand: ['fuori-dai-piedi'],
      targetKind: 'none',
      goal: 'action',
      accept: (a) => a.kind === 'ability' && a.id === 'fuori-dai-piedi',
      solution: ability('fuori-dai-piedi', { type: 'none' }),
      hint: 'Clicca la carta “Fuori dai piedi”: non serve scegliere nessun bersaglio.',
      success: 'Esatto! I pedoni adiacenti alla Donna sono stati respinti di una casa.',
    },
  },
  {
    id: 'un-bersaglio',
    title: 'Abilità a 1 bersaglio',
    kind: 'pratica',
    intro: [
      'Altre carte chiedono un bersaglio: dopo il clic sulla carta le case valide si illuminano sulla scacchiera e clicchi quella che vuoi.',
      'Al patibolo (Jodus, Torre) esegue un pezzo avversario (non Re né Donna) adiacente a una delle tue Torri. La Torre in f6 ha due pedoni vicini: scegline uno.',
    ],
    practice: {
      fen: '6k1/5ppp/5R2/8/8/8/8/4K3 w - - 0 1',
      color: 'white',
      hand: ['al-patibolo'],
      targetKind: 'square',
      goal: 'action',
      accept: (a) => a.kind === 'ability' && a.id === 'al-patibolo' && a.payload.type === 'square',
      solution: ability('al-patibolo', { type: 'square', square: 'g7' }),
      hint: 'Clicca la carta “Al Patibolo”, poi uno dei pedoni neri illuminati accanto alla Torre.',
      success: 'Giustiziato! Il pedone sparisce dalla scacchiera e la difesa del Re nero si apre.',
    },
  },
  {
    id: 'colonna',
    title: 'Abilità a colonna',
    kind: 'pratica',
    intro: [
      'Purga Purga (Fresh, il Re) rimuove tutti i pedoni, di entrambi i colori, da una colonna a tua scelta: dopo la carta scegli la lettera della colonna.',
      'Qui la tua Torre in e1 è bloccata da due pedoni sulla colonna e. Togline i pedoni e guarda il Re nero in e8.',
    ],
    practice: {
      fen: '3rkr2/3ppp2/4P3/8/8/8/8/4R1K1 w - - 0 1',
      color: 'white',
      hand: ['purga-purga'],
      targetKind: 'file',
      goal: 'action',
      accept: (a) => a.kind === 'ability' && a.id === 'purga-purga' && a.payload.type === 'file' && a.payload.file === 'e',
      solution: ability('purga-purga', { type: 'file', file: 'e' }),
      hint: 'La Torre bianca sta sulla colonna E: scegli proprio la colonna E.',
      success: 'Colonna ripulita: la Torre in e1 dà scacco matto al Re in e8!',
    },
  },
  {
    id: 'doppio-salto',
    title: 'Il doppio salto: Ban evasion',
    kind: 'pratica',
    intro: [
      'Ban evasion (Vnder, Cavallo): un tuo Cavallo fa due salti nello stesso turno. Il primo deve atterrare su una casa libera; il secondo può catturare un pedone.',
      'Regola aggiornata: il secondo salto cattura solo pedoni e non può dare scacco al Re avversario. Serve quindi per forchette e per infiltrarsi, non per vincere materiale o dare matto diretto.',
      'Clicca la carta, poi il Cavallo, la casa del primo salto e infine la casa di arrivo. Qui il Cavallo in e4 può forchettare le due Torri nere, senza dare scacco.',
    ],
    practice: {
      fen: '3r3r/8/8/8/4N3/8/k7/4K3 w - - 0 1',
      color: 'white',
      hand: ['ban-evasion'],
      targetKind: 'banEvasion',
      goal: 'action',
      accept: (a) =>
        a.kind === 'ability' &&
        a.id === 'ban-evasion' &&
        a.payload.type === 'squares' &&
        a.payload.squares[0] === 'e4' &&
        a.payload.squares[2] === 'f7',
      solution: ability('ban-evasion', { type: 'squares', squares: ['e4', 'g5', 'f7'] }),
      hint: 'Porta il Cavallo da e4 a f7 con due salti (passando per g5 o d6): da f7 attacca le Torri in d8 e h8.',
      success: 'Forchetta! Il Cavallo in f7 attacca entrambe le Torri e il doppio salto non ha dato scacco.',
    },
  },
  {
    id: 'stallo',
    title: 'Niente stallo collaterale',
    kind: 'pratica',
    intro: [
      'Nessuna abilità può lasciare l’avversario senza mosse legali e senza scacco: se lo facesse, il motore la rifiuta, così nessuno può forzare una patta per sbaglio.',
      'Qui il Nero ha un solo pezzo che può ancora muoversi, il pedone d5. Prova a giocare Purga Purga sulla colonna D, che lo eliminerebbe: vedrai che il motore la rifiuta.',
    ],
    practice: {
      fen: 'k7/p1K5/P7/3p4/8/8/8/8 w - - 0 1',
      color: 'white',
      hand: ['purga-purga'],
      targetKind: 'file',
      goal: 'refused',
      accept: (a) => a.kind === 'ability' && a.id === 'purga-purga' && a.payload.type === 'file' && a.payload.file === 'd',
      solution: ability('purga-purga', { type: 'file', file: 'd' }),
      hint: 'Per vedere il divieto devi tentare proprio la colonna D, quella con il pedone nero d5.',
      success: 'Rifiutata! Senza quel pedone il Nero non avrebbe più mosse e non sarebbe sotto scacco: stallo collaterale vietato.',
    },
  },
  {
    id: 'santuario-zen',
    title: 'Gli angoli ZEN',
    kind: 'pratica',
    intro: [
      'Le case a1 e h8 sono gli angoli ZEN: nessuna abilità può usarle come bersaglio o destinazione.',
      'Nella modalità Caos “Santuario ZEN” questi angoli vengono evidenziati e chi vi muove un pezzo pesca una carta. Prova: porta la Torre in a1 con una mossa normale.',
    ],
    practice: {
      fen: '4k3/8/8/8/8/8/8/3RK3 w - - 0 1',
      color: 'white',
      hand: [],
      goal: 'action',
      accept: (a) => a.kind === 'move' && a.uci === 'd1a1',
      solution: move('d1a1'),
      hint: 'Trascina la Torre da d1 fino all’angolo a1, in basso a sinistra.',
      success: 'Nel Caos “Santuario ZEN” questa mossa ti farebbe pescare una carta!',
    },
  },
  {
    id: 'modalita',
    title: 'Le modalità di gioco',
    kind: 'modalita',
    intro: [],
  },
  {
    id: 'finale',
    title: 'Sei pronto!',
    kind: 'finale',
    intro: [
      'Hai visto tutto: fazioni, personaggi, carte, bersagli, doppio salto, stallo collaterale e angoli ZEN.',
      'Ora tocca a te: scopri tutte le 18 abilità, prova l’enigma del giorno o sfida il Bot.',
    ],
  },
];

/** Costruisce la posizione giocabile di una lezione pratica (mano del giocatore = le carte della lezione). */
export const buildLessonPosition = (setup: PracticeSetup): Position => {
  const extra = initialExtraState();
  extra.abilities[setup.color].chosen = [...setup.hand];
  extra.abilities[setup.color].hand = [...setup.hand];
  const pos = discepoliFromFen(setup.fen, extra);
  if (!pos) throw new Error(`FEN non valido per la lezione: ${setup.fen}`);
  return pos;
};

export type LessonVerdict =
  | { kind: 'correct'; after: Position | null }
  | { kind: 'wrong' }
  | { kind: 'illegal' };

/**
 * Giudica un'azione tentata, usando il vero motore (src/shared/discepoli.ts).
 *  - goal 'action': corretta se legale e accettata;
 *  - goal 'refused': corretta se il motore la rifiuta e l'azione è quella voluta.
 * Un'azione illegale in una lezione 'action' (o legale ma sbagliata) restituisce 'illegal'/'wrong'.
 */
export const judgeLessonAction = (setup: PracticeSetup, action: Action): LessonVerdict => {
  const position = buildLessonPosition(setup);
  const played = position.playAction ? position.playAction(action) : null;
  if (setup.goal === 'refused') {
    if (!played && setup.accept(action)) return { kind: 'correct', after: null };
    return played ? { kind: 'wrong' } : { kind: 'illegal' };
  }
  if (!played) return { kind: 'illegal' };
  return setup.accept(action) ? { kind: 'correct', after: played.position } : { kind: 'wrong' };
};
