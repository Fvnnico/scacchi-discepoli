export type SynthNote = {
  freq: number;
  endFreq?: number;
  duration: number;
  type?: OscillatorType;
  gain?: number;
  delay?: number;
};

export type SoundName = 'move' | 'capture' | 'check' | 'end' | 'start';

export type PhraseName = 'start' | 'check' | 'capture' | 'checkmate' | 'win' | 'lose' | 'draw' | 'resign';

/**
 * Un tema è solo dati: nessuna logica. Il client lo applica alla scacchiera,
 * ai suoni e ai messaggi. Le frasi sono liste: il client ne sceglie una a caso.
 */
export interface Theme {
  id: string;
  name: string;
  /** Un tema nascosto non compare nelle liste mostrate agli utenti. */
  hidden: boolean;
  /** Nome del set di pezzi, risolto dal client. */
  pieceSet: string;
  board: { light: string; dark: string; lastMove: string; check: string; selected: string };
  sounds: Record<SoundName, SynthNote[]>;
  phrases: Record<PhraseName, string[]>;
}

const classicSounds: Theme['sounds'] = {
  move: [{ freq: 220, endFreq: 140, duration: 0.07, type: 'triangle', gain: 0.35 }],
  capture: [
    { freq: 180, endFreq: 90, duration: 0.11, type: 'square', gain: 0.22 },
    { freq: 320, endFreq: 160, duration: 0.06, type: 'triangle', gain: 0.25 },
  ],
  check: [
    { freq: 660, duration: 0.09, type: 'sine', gain: 0.3 },
    { freq: 880, duration: 0.12, type: 'sine', gain: 0.3, delay: 0.09 },
  ],
  end: [
    { freq: 523, duration: 0.16, type: 'sine', gain: 0.3 },
    { freq: 392, duration: 0.16, type: 'sine', gain: 0.3, delay: 0.16 },
    { freq: 262, duration: 0.3, type: 'sine', gain: 0.3, delay: 0.32 },
  ],
  start: [
    { freq: 392, duration: 0.1, type: 'sine', gain: 0.25 },
    { freq: 587, duration: 0.14, type: 'sine', gain: 0.25, delay: 0.1 },
  ],
};

export const classico: Theme = {
  id: 'classico',
  name: 'Classico',
  hidden: false,
  pieceSet: 'cburnett',
  board: {
    light: '#f0d9b5',
    dark: '#b58863',
    lastMove: 'rgba(155, 199, 0, 0.41)',
    check: 'rgba(235, 64, 52, 0.7)',
    selected: 'rgba(20, 85, 30, 0.5)',
  },
  sounds: classicSounds,
  phrases: {
    start: ['La partita comincia. Buona fortuna!'],
    check: ['Scacco!'],
    capture: ['Presa!'],
    checkmate: ['Scacco matto!'],
    win: ['Hai vinto!'],
    lose: ['Hai perso.'],
    draw: ['Patta.'],
    resign: ['Abbandono.'],
  },
};

/** Scheletro del tema dei Discepoli: contenuti segnaposto, nascosto agli utenti. */
export const discepoli: Theme = {
  id: 'discepoli',
  name: 'Discepoli',
  hidden: true,
  pieceSet: 'cburnett',
  board: {
    light: '#d8d8e0',
    dark: '#6b6b80',
    lastMove: 'rgba(120, 120, 220, 0.4)',
    check: 'rgba(235, 64, 52, 0.7)',
    selected: 'rgba(20, 85, 30, 0.5)',
  },
  sounds: classicSounds,
  phrases: {
    start: ['[segnaposto: inizio partita]'],
    check: ['[segnaposto: scacco]'],
    capture: ['[segnaposto: cattura]'],
    checkmate: ['[segnaposto: matto]'],
    win: ['[segnaposto: vittoria]'],
    lose: ['[segnaposto: sconfitta]'],
    draw: ['[segnaposto: patta]'],
    resign: ['[segnaposto: abbandono]'],
  },
};

const THEMES: readonly Theme[] = [classico, discepoli];

export const getTheme = (id: string): Theme => THEMES.find((t) => t.id === id) ?? classico;

export const visibleThemes = (): Theme[] => THEMES.filter((t) => !t.hidden);
