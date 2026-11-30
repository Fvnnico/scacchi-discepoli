import { useEffect, useRef, useState } from 'preact/hooks';
import type { SoundPlayer } from './sound.ts';
import {
  getAudioMuted,
  getAudioVolume,
  getReducedMotion,
  saveAudioMuted,
  saveAudioVolume,
  saveReducedMotion,
} from './storage.ts';

interface Props {
  sound: SoundPlayer;
  onReducedMotionChange?: (enabled: boolean) => void;
}

/** Interruttore audio on/off, volume e Animazioni ridotte, salvati in localStorage. */
export const AudioControl = ({ sound, onReducedMotionChange }: Props) => {
  const [open, setOpen] = useState(false);
  const [muted, setMuted] = useState(() => getAudioMuted());
  const [volume, setVolume] = useState(() => getAudioVolume());
  const [reducedMotion, setReducedMotion] = useState(() => getReducedMotion());
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    sound.muted = muted;
    sound.volume = volume;
  }, [sound, muted, volume]);

  useEffect(() => {
    if (!open) return;
    const onClickOutside = (event: MouseEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const toggleMuted = () => {
    const next = !muted;
    setMuted(next);
    saveAudioMuted(next);
  };

  const changeVolume = (value: number) => {
    setVolume(value);
    saveAudioVolume(value);
  };

  return (
    <div class="audio-control" ref={root}>
      <button
        type="button"
        class="ghost audio-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={muted ? 'Audio spento, apri le impostazioni' : 'Audio acceso, apri le impostazioni'}
        onClick={() => setOpen((value) => !value)}
      >
        {muted ? '🔇' : '🔊'}
      </button>

      {open ? (
        <div class="card audio-popover" role="dialog" aria-label="Impostazioni audio">
          <div class="row">
            <button type="button" class="ghost-button" aria-pressed={muted} onClick={toggleMuted}>
              {muted ? 'Riattiva i suoni' : 'Silenzia i suoni'}
            </button>
          </div>
          <label class="field">
            <span class="label">Volume</span>
            <input
              class="volume-slider"
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={volume}
              disabled={muted}
              aria-label="Volume"
              onInput={(event) => changeVolume(Number((event.target as HTMLInputElement).value))}
            />
          </label>
          <label class="field reduced-motion-toggle">
            <input
              type="checkbox"
              checked={reducedMotion}
              onChange={(event) => {
                const next = (event.target as HTMLInputElement).checked;
                setReducedMotion(next);
                saveReducedMotion(next);
                onReducedMotionChange?.(next);
              }}
            />
            <span>Animazioni ridotte</span>
          </label>
        </div>
      ) : null}
    </div>
  );
};
