import type { SynthNote } from '../shared/themes.ts';

/** Un "pop" morbido e neutro per le reazioni rapide ricevute: non dipende dal tema. */
export const EMOTE_POP: readonly SynthNote[] = [{ freq: 880, endFreq: 660, duration: 0.07, type: 'sine', gain: 0.18 }];

/** Suoni sintetizzati con Web Audio: nessun file da scaricare, nessuna licenza in più. */
export class SoundPlayer {
  private ctx: AudioContext | null = null;
  muted = false;
  /** 0 = muto, 1 = volume pieno. Salvato in localStorage da chi usa questa classe. */
  volume = 1;

  private context(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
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
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = note.type ?? 'sine';
      oscillator.frequency.setValueAtTime(note.freq, at);
      if (note.endFreq !== undefined) {
        oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, note.endFreq), at + note.duration);
      }
      const peak = (note.gain ?? 0.25) * this.volume;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(peak, at + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + note.duration);
      oscillator.connect(gain).connect(ctx.destination);
      oscillator.start(at);
      oscillator.stop(at + note.duration + 0.03);
    }
  }
}
