import { useState } from 'preact/hooks';
import type { CreateGameResponse } from '../shared/protocol.ts';
import { MAX_NAME_LENGTH, cleanName } from '../shared/text.ts';
import { TIME_CONTROLS } from '../shared/timecontrols.ts';
import { VARIANTS } from '../shared/variants.ts';
import { navigate } from './app.tsx';
import { BOT_LEVELS, DEFAULT_BOT_LEVEL } from './bot/levels.ts';
import { getName, saveBotConfig, saveName, saveToken } from './storage.ts';
import { ERRORI } from './texts.ts';

type ColoreScelta = 'white' | 'random' | 'black';

const COLORI: Array<{ id: ColoreScelta; label: string }> = [
  { id: 'white', label: 'Bianco' },
  { id: 'random', label: 'Casuale' },
  { id: 'black', label: 'Nero' },
];

/** Schermata di scelta per giocare contro Stockfish: colore, livello, modalità e tempo. */
export const BotForm = () => {
  const [name, setName] = useState(getName());
  const [color, setColor] = useState<ColoreScelta>('white');
  const [level, setLevel] = useState(DEFAULT_BOT_LEVEL);
  const [variant, setVariant] = useState(VARIANTS[0]!.id);
  const [tc, setTc] = useState('none');
  const [caos, setCaos] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const livello = BOT_LEVELS.find((option) => option.id === level)!;

  const submit = async (event: Event) => {
    event.preventDefault();
    const nome = cleanName(name) || 'Tu';
    setBusy(true);
    setError(null);
    saveName(nome);
    try {
      const response = await fetch('/api/partite', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: nome, color, tc, variant, visibility: 'private', chaos: variant === 'discepoli' && caos }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        setError((body?.error && ERRORI[body.error]) || ERRORI.creazione_fallita!);
        return;
      }
      const created = (await response.json()) as CreateGameResponse;
      saveToken(created.id, created.token);
      saveBotConfig(created.id, { level });
      navigate(`/partita/${created.id}`);
    } catch {
      setError(ERRORI.creazione_fallita!);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form class="card bot-form" id="bot" onSubmit={submit} aria-label="Gioca contro il Bot">
      <h2 class="section-title">Gioca contro il Bot</h2>
      <p class="hint">Stockfish gira nel tuo browser: nessuna attesa, nessun avversario da trovare.</p>

      <label class="field">
        <span class="label">Il tuo nome</span>
        <input
          class="input"
          value={name}
          maxLength={MAX_NAME_LENGTH}
          onInput={(event) => setName((event.target as HTMLInputElement).value)}
          placeholder="Come ti chiami"
          autocomplete="nickname"
        />
      </label>

      <fieldset class="field">
        <legend class="label">Colore</legend>
        <div class="segmented">
          {COLORI.map((option) => (
            <button
              type="button"
              class={color === option.id ? 'segment is-on' : 'segment'}
              aria-pressed={color === option.id}
              onClick={() => setColor(option.id)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset class="field">
        <legend class="label">Livello</legend>
        <div class="chips">
          {BOT_LEVELS.map((option) => (
            <button
              type="button"
              class={level === option.id ? 'chip is-on' : 'chip'}
              aria-pressed={level === option.id}
              onClick={() => setLevel(option.id)}
              title={option.nota}
            >
              {option.id} · {option.nome}
            </button>
          ))}
        </div>
        <p class="hint">{livello.nota}.</p>
      </fieldset>

      <fieldset class="field">
        <legend class="label">Modalità</legend>
        <div class="modes">
          {VARIANTS.map((option) => (
            <button
              type="button"
              class={variant === option.id ? 'mode is-on' : 'mode is-off'}
              aria-pressed={variant === option.id}
              disabled={!option.available}
              onClick={() => setVariant(option.id)}
            >
              <span class="mode-name">{option.name}</span>
              <span class="mode-note">
                {option.id === 'discepoli' ? 'il bot sceglie e gioca anche le carte' : (option.note ?? 'regole normali')}
              </span>
            </button>
          ))}
        </div>
      </fieldset>

      {variant === 'discepoli' ? (
        <label class="field chaos-toggle">
          <input type="checkbox" checked={caos} onChange={(event) => setCaos((event.target as HTMLInputElement).checked)} />
          <span> Modalità Caos: un modificatore casuale per partita</span>
        </label>
      ) : null}

      <fieldset class="field">
        <legend class="label">Tempo</legend>
        <div class="chips">
          {TIME_CONTROLS.map((option) => (
            <button
              type="button"
              class={tc === option.id ? 'chip is-on' : 'chip'}
              aria-pressed={tc === option.id}
              onClick={() => setTc(option.id)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </fieldset>

      {error ? <p class="error">{error}</p> : null}

      <button class="primary btn-block" type="submit" disabled={busy}>
        {busy ? 'Preparo la scacchiera…' : 'Sfida il Bot'}
      </button>
    </form>
  );
};
