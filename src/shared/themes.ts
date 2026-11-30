import type { AbilityId } from './discepoli-types.ts';

export type SynthNote = {
  freq: number;
  endFreq?: number;
  duration: number;
  type?: OscillatorType;
  gain?: number;
  delay?: number;
  /** Breve impulso di rumore bianco filtrato (colpo di legno, cattura, fruscio carta). */
  noise?: { filterFreq: number; q?: number; type?: BiquadFilterType };
};

export type SoundName = 'move' | 'capture' | 'check' | 'checkmate' | 'end' | 'start' | 'cardPlay';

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
  /** Un suono sintetizzato distinto per ciascuna delle abilità, giocato quando una carta viene usata. */
  abilitySounds: Record<AbilityId, SynthNote[]>;
  phrases: Record<PhraseName, string[]>;
}

const classicSounds: Theme['sounds'] = {
  move: [
    { freq: 210, endFreq: 130, duration: 0.065, type: 'triangle', gain: 0.3 },
    { freq: 750, duration: 0.032, gain: 0.18, noise: { filterFreq: 950, q: 1.4, type: 'bandpass' } },
  ],
  capture: [
    { freq: 175, endFreq: 82, duration: 0.11, type: 'square', gain: 0.2 },
    { freq: 320, endFreq: 150, duration: 0.06, type: 'triangle', gain: 0.22 },
    { freq: 1200, duration: 0.055, gain: 0.28, noise: { filterFreq: 1400, q: 0.9, type: 'bandpass' } },
  ],
  check: [
    { freq: 660, duration: 0.09, type: 'sine', gain: 0.3 },
    { freq: 880, duration: 0.12, type: 'sine', gain: 0.3, delay: 0.09 },
  ],
  /** Distinto dal check: più lungo e discendente, per segnare la fine netta della partita. */
  checkmate: [
    { freq: 880, duration: 0.1, type: 'square', gain: 0.28 },
    { freq: 660, duration: 0.12, type: 'square', gain: 0.28, delay: 0.1 },
    { freq: 440, duration: 0.14, type: 'square', gain: 0.3, delay: 0.22 },
    { freq: 220, endFreq: 110, duration: 0.4, type: 'sawtooth', gain: 0.3, delay: 0.36 },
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
  /** Breve fruscio di carta quando si lancia una carta abilità, prima della risposta del server. */
  cardPlay: [
    { freq: 900, endFreq: 260, duration: 0.13, type: 'sawtooth', gain: 0.11 },
    { freq: 2200, duration: 0.09, gain: 0.2, noise: { filterFreq: 2400, q: 1.2, type: 'highpass' } },
  ],
};

/**
 * Un suono distinto per ciascuna delle 9 abilità, pensato per richiamarne il personaggio:
 * Jodus è il boia (colpo di spada), Crista la portavoce (tromba), Vnder il cavaliere
 * sleale (doppio salto), il Discepolo la folla che si ammutina, eccetera.
 */
const abilitySounds: Record<AbilityId, SynthNote[]> = {
  // Jodus — Al patibolo: due colpi di lama metallici e secchi.
  'al-patibolo': [
    { freq: 1400, endFreq: 500, duration: 0.05, type: 'sawtooth', gain: 0.3 },
    { freq: 1100, endFreq: 300, duration: 0.09, type: 'sawtooth', gain: 0.32, delay: 0.07 },
  ],
  // Crista — Comunicato in maiuscolo: una piccola fanfara di tromba, tre note che salgono.
  'comunicato-in-maiuscolo': [
    { freq: 392, duration: 0.09, type: 'sawtooth', gain: 0.22 },
    { freq: 523, duration: 0.09, type: 'sawtooth', gain: 0.24, delay: 0.09 },
    { freq: 659, duration: 0.18, type: 'sawtooth', gain: 0.26, delay: 0.18 },
  ],
  // Vnder — Ban evasion: due salti rapidi e acuti, come il doppio balzo del cavallo.
  'ban-evasion': [
    { freq: 520, endFreq: 780, duration: 0.07, type: 'triangle', gain: 0.26 },
    { freq: 620, endFreq: 940, duration: 0.08, type: 'triangle', gain: 0.28, delay: 0.1 },
  ],
  // Discepolo — Rivolta: un brontolio di folla, note vicine e un po' stonate che si accavallano.
  rivolta: [
    { freq: 140, duration: 0.22, type: 'sawtooth', gain: 0.16 },
    { freq: 150, duration: 0.22, type: 'square', gain: 0.1, delay: 0.03 },
    { freq: 170, duration: 0.2, type: 'sawtooth', gain: 0.14, delay: 0.08 },
  ],
  // Fresh (il Re) — Purga Purga: un colpo grave e regale, come un gong basso.
  'purga-purga': [
    { freq: 196, endFreq: 98, duration: 0.3, type: 'triangle', gain: 0.32 },
    { freq: 98, duration: 0.25, type: 'sine', gain: 0.2, delay: 0.04 },
  ],
  // Pippo (la Donna) — Fuori dai piedi: uno spintone secco, su e giù in fretta.
  'fuori-dai-piedi': [
    { freq: 300, endFreq: 700, duration: 0.05, type: 'square', gain: 0.22 },
    { freq: 700, endFreq: 200, duration: 0.07, type: 'square', gain: 0.2, delay: 0.05 },
  ],
  // Living — Governo fantoccio: due note pizzicate come fili di marionetta.
  'governo-fantoccio': [
    { freq: 440, duration: 0.05, type: 'triangle', gain: 0.22 },
    { freq: 554, duration: 0.05, type: 'triangle', gain: 0.22, delay: 0.09 },
    { freq: 440, duration: 0.08, type: 'triangle', gain: 0.2, delay: 0.18 },
  ],
  // Deso — Manda la mappa: due bip da radio, come una trasmissione breve.
  'manda-la-mappa': [
    { freq: 1200, duration: 0.04, type: 'square', gain: 0.18 },
    { freq: 1200, duration: 0.04, type: 'square', gain: 0.18, delay: 0.09 },
  ],
  // Looping — Ronin: una piccola melodia errante che torna a casa.
  ronin: [
    { freq: 330, duration: 0.08, type: 'triangle', gain: 0.22 },
    { freq: 392, duration: 0.08, type: 'triangle', gain: 0.22, delay: 0.1 },
    { freq: 330, duration: 0.14, type: 'triangle', gain: 0.24, delay: 0.2 },
  ],
  'colpo-di-stato': [
    { freq: 220, endFreq: 330, duration: 0.12, type: 'triangle', gain: 0.26 },
    { freq: 330, endFreq: 220, duration: 0.16, type: 'triangle', gain: 0.26, delay: 0.12 },
  ],
  'raggio-di-pippo': [
    { freq: 880, endFreq: 260, duration: 0.18, type: 'sawtooth', gain: 0.24 },
  ],
  cannonata: [
    { freq: 140, endFreq: 55, duration: 0.28, type: 'sawtooth', gain: 0.34 },
  ],
  degradazione: [
    { freq: 520, endFreq: 240, duration: 0.14, type: 'square', gain: 0.2 },
  ],
  'cambio-di-colore': [
    { freq: 440, duration: 0.07, type: 'sine', gain: 0.22 },
    { freq: 587, duration: 0.1, type: 'sine', gain: 0.22, delay: 0.08 },
  ],
  'elezioni-anticipate': [
    { freq: 440, duration: 0.08, type: 'triangle', gain: 0.22 },
    { freq: 554, duration: 0.08, type: 'triangle', gain: 0.22, delay: 0.08 },
    { freq: 659, duration: 0.14, type: 'triangle', gain: 0.25, delay: 0.16 },
  ],
  'alt-account': [
    { freq: 600, endFreq: 420, duration: 0.08, type: 'triangle', gain: 0.22 },
    { freq: 420, endFreq: 600, duration: 0.08, type: 'triangle', gain: 0.22, delay: 0.09 },
  ],
  'ricomincia-da-capo': [
    { freq: 494, duration: 0.08, type: 'sine', gain: 0.2 },
    { freq: 392, duration: 0.08, type: 'sine', gain: 0.2, delay: 0.09 },
    { freq: 330, duration: 0.12, type: 'sine', gain: 0.22, delay: 0.18 },
  ],
  linciaggio: [
    { freq: 260, endFreq: 130, duration: 0.12, type: 'sawtooth', gain: 0.28 },
    { freq: 190, endFreq: 95, duration: 0.14, type: 'sawtooth', gain: 0.26, delay: 0.08 },
  ],
  'fuori-dai-piedi-eco': [{ freq: 320, endFreq: 560, duration: 0.08, type: 'sine', gain: 0.18 }],
  'manda-la-mappa-eco': [{ freq: 980, duration: 0.06, type: 'sine', gain: 0.16 }],
  'al-patibolo-eco': [{ freq: 1100, endFreq: 450, duration: 0.08, type: 'triangle', gain: 0.2 }],
  'comunicato-in-maiuscolo-eco': [{ freq: 440, duration: 0.1, type: 'triangle', gain: 0.18 }],
  'governo-fantoccio-eco': [{ freq: 480, duration: 0.08, type: 'sine', gain: 0.18 }],
  'ban-evasion-eco': [{ freq: 560, endFreq: 760, duration: 0.09, type: 'sine', gain: 0.18 }],
  'ronin-eco': [{ freq: 360, duration: 0.12, type: 'sine', gain: 0.18 }],
  'rivolta-eco': [{ freq: 180, duration: 0.14, type: 'triangle', gain: 0.16 }],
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
  abilitySounds,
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

/** Tema dei Discepoli: set di pezzi con le tre coppie (Deso/Jodus, Crista/Living, Vnder/Looping). */
export const discepoli: Theme = {
  id: 'discepoli',
  name: 'Discepoli',
  hidden: false,
  pieceSet: 'discepoli',
  board: {
    light: '#ece0c8',
    dark: '#4a3423',
    lastMove: 'rgba(120, 120, 220, 0.4)',
    check: 'rgba(235, 64, 52, 0.7)',
    selected: 'rgba(20, 85, 30, 0.5)',
  },
  sounds: classicSounds,
  abilitySounds,
  phrases: {
    start: ['I Discepoli sono in campo. Buona fortuna!'],
    check: ['Scacco!'],
    capture: ['Presa!'],
    checkmate: ['Scacco matto!'],
    win: ['Hai vinto!'],
    lose: ['Hai perso.'],
    draw: ['Patta.'],
    resign: ['Abbandono.'],
  },
};

const THEMES: readonly Theme[] = [classico, discepoli];

export const getTheme = (id: string): Theme => THEMES.find((t) => t.id === id) ?? classico;

export const visibleThemes = (): Theme[] => THEMES.filter((t) => !t.hidden);
