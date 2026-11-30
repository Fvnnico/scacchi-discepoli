import { useState } from 'preact/hooks';
import { EMOTE_IDS, type EmoteId } from '../shared/emotes.ts';
import { EMOTE_META, emoteIconUrl } from './emoteMeta.ts';

interface IconProps {
  id: EmoteId;
  class?: string;
}

/** Icona SVG se esiste, altrimenti l'emoji di scorta: Grafico sta ancora disegnando /emotes/*.svg. */
export const EmoteIcon = ({ id, class: className }: IconProps) => {
  const [failed, setFailed] = useState(false);
  const meta = EMOTE_META[id];
  if (failed) {
    return (
      <span class={`emote-emoji ${className ?? ''}`} aria-hidden="true">
        {meta.emoji}
      </span>
    );
  }
  return (
    <img
      class={`emote-icon ${className ?? ''}`}
      src={emoteIconUrl(id)}
      alt=""
      aria-hidden="true"
      onError={() => setFailed(true)}
    />
  );
};

interface PickerProps {
  onSend: (id: EmoteId) => void;
  cooldownMs: number;
}

/** Riga di reazioni rapide; il raffreddamento qui è solo visivo, il server applica il suo. */
export const EmotePicker = ({ onSend, cooldownMs }: PickerProps) => {
  const [lastSentAt, setLastSentAt] = useState(0);
  const [, setTick] = useState(0);
  const now = Date.now();
  const onCooldown = now - lastSentAt < cooldownMs;

  const send = (id: EmoteId) => {
    if (onCooldown) return;
    onSend(id);
    setLastSentAt(Date.now());
    setTimeout(() => setTick((t) => t + 1), cooldownMs);
  };

  return (
    <div class="emote-picker" role="group" aria-label="Reazioni rapide">
      {EMOTE_IDS.map((id) => (
        <button
          key={id}
          type="button"
          class="emote-btn ghost"
          disabled={onCooldown}
          title={EMOTE_META[id].label}
          aria-label={EMOTE_META[id].label}
          onClick={() => send(id)}
        >
          <EmoteIcon id={id} />
        </button>
      ))}
    </div>
  );
};
