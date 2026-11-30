import type { SynthNote } from '../shared/themes.ts';

/** Un "pop" morbido e neutro per le reazioni rapide ricevute: non dipende dal tema. */
export const EMOTE_POP: readonly SynthNote[] = [{ freq: 880, endFreq: 660, duration: 0.07, type: 'sine', gain: 0.18 }];

/** Tick secco quando restano meno di 10 secondi sull'orologio. */
export const LOW_TIME_TICK: readonly SynthNote[] = [
  { freq: 960, endFreq: 720, duration: 0.045, type: 'triangle', gain: 0.16 },
];

/** Countdown negli ultimi 5 secondi del turno di bozza. */
export const DRAFT_COUNTDOWN_TICK: readonly SynthNote[] = [
  { freq: 740, duration: 0.05, type: 'sine', gain: 0.15 },
];

/** Chime d'ingresso quando l'avversario si siede nella stanza. */
export const OPPONENT_JOINED_CHIME: readonly SynthNote[] = [
  { freq: 523, duration: 0.09, type: 'sine', gain: 0.2 },
  { freq: 659, duration: 0.1, type: 'sine', gain: 0.2, delay: 0.08 },
  { freq: 784, duration: 0.16, type: 'triangle', gain: 0.22, delay: 0.17 },
];

/** Suoni sintetizzati con Web Audio: nessun file da scaricare, nessuna licenza in più. */
export class SoundPlayer {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  muted = false;
  /** 0 = muto, 1 = volume pieno. Salvato in localStorage da chi usa questa classe. */
  volume = 1;

  private context(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx || this.ctx.state === 'closed') {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
      this.noiseBuffer = null;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) return this.noiseBuffer;
    const length = Math.max(1, Math.floor(ctx.sampleRate * 0.25));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buffer;
    return buffer;
  }

  unlock(): void {
    this.context();
  }

  play(notes: readonly SynthNote[]): void {
    if (this.volume <= 0) return;
    const ctx = this.context();
    if (!ctx) return;
    const start = ctx.currentTime;
    for (const note of notes) {
      const at = start + (note.delay ?? 0);
      const peak = Math.max(0.0002, (note.gain ?? 0.25) * this.volume);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(peak, at + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + note.duration);

      if (note.noise) {
        const source = ctx.createBufferSource();
        source.buffer = this.getNoiseBuffer(ctx);
        const filter = ctx.createBiquadFilter();
        filter.type = note.noise.type ?? 'bandpass';
        filter.frequency.setValueAtTime(note.noise.filterFreq, at);
        filter.Q.setValueAtTime(note.noise.q ?? 1.2, at);
        source.connect(filter).connect(gain).connect(ctx.destination);
        source.start(at);
        source.stop(at + note.duration + 0.03);
      } else {
        const oscillator = ctx.createOscillator();
        oscillator.type = note.type ?? 'sine';
        oscillator.frequency.setValueAtTime(note.freq, at);
        if (note.endFreq !== undefined) {
          oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, note.endFreq), at + note.duration);
        }
        oscillator.connect(gain).connect(ctx.destination);
        oscillator.start(at);
        oscillator.stop(at + note.duration + 0.03);
      }
    }
  }
}

let singleton: SoundPlayer | null = null;

/** Restituisce un singleton condiviso tra le pagine per evitare leak di AudioContext. */
export const sharedSoundPlayer = (): SoundPlayer => {
  if (!singleton) singleton = new SoundPlayer();
  return singleton;
};
