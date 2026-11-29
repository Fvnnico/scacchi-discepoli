import type { CreateGameResponse } from '../shared/protocol.ts';
import { TIME_CONTROLS } from '../shared/timecontrols.ts';
import { MAX_NAME_LENGTH, cleanName } from '../shared/text.ts';
import { VARIANTS } from '../shared/variants.ts';
import { navigate } from './app.tsx';
import { saveName, saveToken, getName } from './storage.ts';
import { ERRORI } from './texts.ts';
import { useState } from 'preact/hooks';

type ColoreScelta = 'white' | 'random' | 'black';

const COLORI: Array<{ id: ColoreScelta; label: string }> = [
  { id: 'white', label: 'Bianco' },
  { id: 'random', label: 'Casuale' },
  { id: 'black', label: 'Nero' },
];

export const Home = () => {
  const [name, setName] = useState(getName());
  const [color, setColor] = useState<ColoreScelta>('white');
  const [tc, setTc] = useState('5+3');
  const [variant, setVariant] = useState(VARIANTS[0]!.id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: Event) => {
    event.preventDefault();
    const nome = cleanName(name);
    if (!nome) {
      setError('Scrivi il tuo nome per creare la partita.');
      return;
    }
    setBusy(true);
    setError(null);
    saveName(nome);
    try {
      const response = await fetch('/api/partite', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: nome, color, tc, variant }),
      });
      if (!response.ok) {
        setError(ERRORI.troppe_partite ?? 'Non riesco a creare la partita.');
        return;
      }
      const created = (await response.json()) as CreateGameResponse;
      saveToken(created.id, created.token);
      navigate(`/partita/${created.id}`);
    } catch {
      setError(ERRORI.creazione_fallita!);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div class="page">
      <header class="topbar">
        <span class="wordmark">Scacchi dei Discepoli</span>
      </header>
      <main class="home">
        <h1 class="lede">
          Sfida un amico.
          <br />
          Gli mandi un link e si gioca.
        </h1>
        <form class="card" onSubmit={submit}>
          <label class="field">
            <span class="label">Il tuo nome</span>
            <input
              class="input"
              value={name}
              maxLength={MAX_NAME_LENGTH}
              onInput={(event) => setName((event.target as HTMLInputElement).value)}
              placeholder="Come ti chiami"
              autocomplete="nickname"
              autofocus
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
                  <span class="mode-note">{option.note ?? 'regole normali'}</span>
                </button>
              ))}
            </div>
          </fieldset>

          {error ? <p class="error">{error}</p> : null}

          <button class="primary" type="submit" disabled={busy}>
            {busy ? 'Preparo la scacchiera…' : 'Crea partita'}
          </button>
        </form>
      </main>
      <footer class="footer">
        <span>Scacchiera e regole da lichess · GPL-3.0</span>
      </footer>
    </div>
  );
};
