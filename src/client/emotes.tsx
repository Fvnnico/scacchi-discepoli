import { useState } from 'preact/hooks';
import { EMOTE_IDS, type EmoteId } from '../shared/emotes.ts';
import { EMOTE_META, emoteIconUrl } from './emoteMeta.ts';

interface IconProps {
  id: EmoteId;
  class?: string;
}

/** Icona SVG della reazione rapida da /emotes/<id>.svg. */
export const EmoteIcon = ({ id, class: className }: IconProps) => (
  <img
    class={`emote-icon ${className ?? ''}`.trim()}
    src={emoteIconUrl(id)}
    alt=""
    aria-hidden="true"
  />
);

interface PickerProps {
  onSend: (id: EmoteId) => void;
  cooldownMs: number;
}

/** Riga di reazioni rapide; il raffreddamento qui è solo visivo, il server applica il suo. */
export const EmotePicker = ({ onSend, cooldownMs }: PickerProps) => {
  const [lastSentAt, setLastSentAt] = useState(0);
  const [, setTick] = useState(0);
  const [poppedId, setPoppedId] = useState<EmoteId | null>(null);
  const now = Date.now();
  const onCooldown = now - lastSentAt < cooldownMs;

  const send = (id: EmoteId) => {
    if (onCooldown) return;
    onSend(id);
    setLastSentAt(Date.now());
    setPoppedId(id);
    setTimeout(() => setTick((t) => t + 1), cooldownMs);
    setTimeout(() => setPoppedId((current) => (current === id ? null : current)), 280);
  };

  return (
    <div class="emote-picker" role="group" aria-label="Reazioni rapide">
      {EMOTE_IDS.map((id) => (
        <button
          key={id}
          type="button"
          class={`emote-btn ghost ${poppedId === id ? 'is-popped' : ''}`.trim()}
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
