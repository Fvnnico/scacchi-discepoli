import type { CreateGameResponse, DraftMode, LobbyResponse, LobbyRoom } from '../shared/protocol.ts';
import { ABILITIES } from '../shared/abilities/index.ts';
import { CHARACTERS } from '../shared/characters/index.ts';
import { TIME_CONTROLS } from '../shared/timecontrols.ts';
import { MAX_NAME_LENGTH, cleanName } from '../shared/text.ts';
import { VARIANTS } from '../shared/variants.ts';
import { navigate } from './app.tsx';
import { bot } from './bot/manager.ts';
import { CodexButton } from './codex.tsx';
import { characterArtUrl } from './pieceIdentity.ts';
import { saveName, saveToken, getName } from './storage.ts';
import { ERRORI, NOME_ABILITA, NOME_RUOLO, nomeColore } from './texts.ts';
import { ThemePicker } from './themePicker.tsx';
import { useEffect, useState } from 'preact/hooks';

type ColoreScelta = 'white' | 'random' | 'black';
type VisibilitaScelta = 'public' | 'private';

const COLORI: Array<{ id: ColoreScelta; label: string }> = [
  { id: 'white', label: 'Bianco' },
  { id: 'random', label: 'Casuale' },
  { id: 'black', label: 'Nero' },
];

const VISIBILITA: Array<{ id: VisibilitaScelta; label: string; nota: string }> = [
  { id: 'public', label: 'Pubblica', nota: 'appare nella lobby' },
  { id: 'private', label: 'Privata', nota: 'solo con il link' },
];

const visibilitaDiDefault = (variant: string): VisibilitaScelta => (variant === 'discepoli' ? 'public' : 'private');

const relativo = (ms: number, adesso: number): string => {
  const diff = Math.max(0, adesso - ms);
  const minuti = Math.floor(diff / 60_000);
  if (minuti < 1) return 'appena creata';
  if (minuti < 60) return `creata ${minuti} min fa`;
  const ore = Math.floor(minuti / 60);
  return `creata ${ore} h fa`;
};

const etichettaStanza = (room: LobbyRoom): string => {
  const variante = VARIANTS.find((v) => v.id === room.variant)?.name ?? room.variant;
  const tc = TIME_CONTROLS.find((t) => t.id === room.tc.id)?.label ?? room.tc.id;
  return `${variante} · ${tc}`;
};

export const CreateForm = () => {
  const [name, setName] = useState(getName());
  const [color, setColor] = useState<ColoreScelta>('white');
  const [tc, setTc] = useState('5+3');
  const [variant, setVariant] = useState(VARIANTS[0]!.id);
  const [visibility, setVisibility] = useState<VisibilitaScelta>(visibilitaDiDefault(VARIANTS[0]!.id));
  const [caos, setCaos] = useState(false);
  const [draftMode, setDraftMode] = useState<DraftMode>('classica');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const scegliVariante = (id: string) => {
    setVariant(id);
    setVisibility(visibilitaDiDefault(id));
  };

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
        body: JSON.stringify({
          name: nome,
          color,
          tc,
          variant,
          visibility,
          chaos: variant === 'discepoli' && caos,
          draftMode: variant === 'discepoli' ? draftMode : undefined,
        }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        setError((body?.error && ERRORI[body.error]) || ERRORI.creazione_fallita!);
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
    <form class="card" id="crea" onSubmit={submit}>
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
              onClick={() => scegliVariante(option.id)}
            >
              <span class="mode-name">{option.name}</span>
              <span class="mode-note">{option.note ?? 'regole normali'}</span>
            </button>
          ))}
        </div>
      </fieldset>

      {variant === 'discepoli' ? (
        <>
          <fieldset class="field">
            <legend class="label">Bozza abilità</legend>
            <div class="segmented">
              <button
                type="button"
                class={draftMode === 'classica' ? 'segment is-on' : 'segment'}
                aria-pressed={draftMode === 'classica'}
                onClick={() => setDraftMode('classica')}
              >
                Classica
              </button>
              <button
                type="button"
                class={draftMode === 'pozzo' ? 'segment is-on' : 'segment'}
                aria-pressed={draftMode === 'pozzo'}
                onClick={() => setDraftMode('pozzo')}
                title="3 offerte casuali a turno; le 2 scartate restano visibili all'avversario"
              >
                Il Pozzo
              </button>
            </div>
          </fieldset>
          <label class="field chaos-toggle">
            <input type="checkbox" checked={caos} onChange={(event) => setCaos((event.target as HTMLInputElement).checked)} />
            <span> Modalità Caos: un modificatore casuale per partita</span>
          </label>
        </>
      ) : null}

      <fieldset class="field">
        <legend class="label">Visibilità</legend>
        <div class="segmented">
          {VISIBILITA.map((option) => (
            <button
              type="button"
              class={visibility === option.id ? 'segment is-on' : 'segment'}
              aria-pressed={visibility === option.id}
              onClick={() => setVisibility(option.id)}
              title={option.nota}
            >
              {option.label}
            </button>
          ))}
        </div>
      </fieldset>

      {error ? <p class="error">{error}</p> : null}

      <button class="primary btn-block" type="submit" disabled={busy}>
        {busy ? 'Preparo la scacchiera…' : 'Crea partita'}
      </button>
    </form>
  );
};

const CastGrid = () => (
  <section class="cast-grid">
    <div class="cast-grid-head">
      <h2 class="section-title">I Discepoli</h2>
      <button class="ghost" type="button" onClick={() => navigate('/abilita')}>
        Tutte le 18 abilità e difficoltà →
      </button>
    </div>
    <div class="cast-scroll">
      {Object.values(CHARACTERS).map((character) => {
        const abilityId = character.abilityIds[0];
        const nome = character.nameByColor?.white ?? character.name;
        const testo = abilityId ? ABILITIES[abilityId]?.text : undefined;
        return (
          <article class="cast-card" key={character.id}>
            <div class="portrait">
              <img src={characterArtUrl('white', character.role, character.pair)} alt={nome} />
            </div>
            <p class="name">{nome}</p>
            <p class="role">{NOME_RUOLO[character.role] ?? character.role}</p>
            {abilityId && testo ? (
              <p class="ability">
                <b>{NOME_ABILITA[abilityId]}:</b> {testo}
              </p>
            ) : (
              <p class="ability is-inactive">Nessun potere, per ora.</p>
            )}
          </article>
        );
      })}
    </div>
  </section>
);

const LiveStrip = ({ rooms }: { rooms: LobbyRoom[] }) => {
  if (rooms.length === 0) return null;
  return (
    <section class="live-strip">
      <h2 class="section-title">In corso ora</h2>
      <div class="live-list">
        {rooms.map((room) => (
          <button class="live-card" key={room.id} onClick={() => navigate(`/partita/${room.id}`)}>
            <span class="who">
              {room.names[0] ?? nomeColore('white')}
              <span class="vs-dot">·</span>
              {room.names[1] ?? 'in attesa'}
            </span>
            <span class="meta">{etichettaStanza(room)}</span>
          </button>
        ))}
      </div>
    </section>
  );
};

export const Home = () => {
  const [lobby, setLobby] = useState<LobbyResponse | null>(null);

  // tornando alla home il bot di una partita in corso si ferma
  useEffect(() => bot.stop(), []);

  useEffect(() => {
    let attivo = true;
    const carica = async () => {
      try {
        const response = await fetch('/api/lobby');
        if (!response.ok || !attivo) return;
        setLobby((await response.json()) as LobbyResponse);
      } catch {
        // la vetrina resta senza la striscia "in corso ora": non blocca il resto della home
      }
    };
    carica();
    const giro = setInterval(carica, 5_000);
    return () => {
      attivo = false;
      clearInterval(giro);
    };
  }, []);

  const inCorso = [...(lobby?.waiting ?? []), ...(lobby?.playing ?? [])].slice(0, 4);

  return (
    <div class="page">
      <header class="topbar">
        <span class="wordmark">
          Scacchi dei <span class="accent">Discepoli</span>
        </span>
        <div class="topbar-actions">
          <ThemePicker />
          <CodexButton />
          <button class="ghost" onClick={() => navigate('/tutorial')}>
            Tutorial
          </button>
          <button class="ghost" onClick={() => navigate('/abilita')}>
            Abilità
          </button>
          <button class="ghost" onClick={() => navigate('/enigma')}>
            Enigma
          </button>
          <button class="ghost" onClick={() => navigate('/profilo')}>
            Profilo
          </button>
          <button class="ghost" onClick={() => navigate('/lobby')}>
            Stanze aperte
          </button>
        </div>
      </header>
      <main class="home">
        <section class="hero">
          <div class="hero-cast">
            {['discepolo', 'looping', 'crista', 'fresh', 'pippo'].map((id, i) => {
              const c = CHARACTERS[id]!;
              return (
                <img
                  class={i === 0 ? 'char big' : 'char'}
                  key={id}
                  src={characterArtUrl(i % 2 === 0 ? 'white' : 'black', c.role, c.pair)}
                  alt={c.nameByColor?.white ?? c.name}
                />
              );
            })}
          </div>
          <h1 class="lede">
            Scacchi veri.
            <br />
            Regole che <span class="accent">si rompono.</span>
          </h1>
          <p class="sub">
            Gioca una classica normalissima, oppure prova i Discepoli: stessa scacchiera, ma tre dei tuoi pezzi
            portano un potere speciale.
          </p>
          <div class="cta-row">
            <button class="btn btn-primary" onClick={() => navigate('/gioca')}>
              Gioca ora
            </button>
            <button class="btn btn-dark" onClick={() => navigate('/gioca?modo=bot')}>
              <img src="/icons/bot.svg" alt="" width="20" height="20" style="vertical-align:middle;margin-right:6px" />
              Gioca contro il Bot
            </button>
            <button class="btn btn-dark" onClick={() => navigate('/lobby')}>
              Guarda le stanze aperte
            </button>
          </div>
          <div class="tut-promo" data-testid="home-tutorial">
            <span>Nuovo ai Discepoli?</span>
            <button class="btn btn-primary" type="button" onClick={() => navigate('/tutorial')}>
              Impara a giocare
            </button>
          </div>
          <p class="cta-sub">Niente account: scegli un nome e sei in partita.</p>
        </section>

        <section class="daily-strip card">
          <div class="daily-strip-text">
            <span class="puzzle-kicker">Sfide in solitaria</span>
            <h2>Enigma del Giorno &amp; Tempesta di Abilità</h2>
            <p class="hint">
              Allena le 18 abilità dei Discepoli con l’enigma giornaliero condiviso o la modalità arcade da 3 minuti.
            </p>
          </div>
          <div class="row">
            <button class="btn btn-primary" type="button" onClick={() => navigate('/enigma')}>
              <img src="/icons/enigma.svg" alt="" width="18" height="18" style="vertical-align:middle;margin-right:6px" />
              Enigma del Giorno
            </button>
            <button class="btn btn-dark" type="button" onClick={() => navigate('/tempesta')}>
              <img src="/icons/tempesta.svg" alt="" width="18" height="18" style="vertical-align:middle;margin-right:6px" />
              Tempesta 3 min
            </button>
          </div>
        </section>

        <LiveStrip rooms={inCorso} />

        <CastGrid />

        <section class="how">
          <h2 class="section-title">Come funziona</h2>
          <div class="how-steps">
            <p class="how-step">
              <b class="n">1</b>Premi “Gioca ora”: scegli nome, colore, tempo e modalità nella pagina dedicata, poi
              crea la partita.
            </p>
            <p class="how-step">
              <b class="n">2</b>Pubblica: finisce nella lobby e chiunque può entrare. Privata: manda il link al tuo
              avversario.
            </p>
            <p class="how-step">
              <b class="n">3</b>Nei Discepoli scegli 3 poteri prima della partita e peschi una carta extra ogni volta
              che dai scacco (fino a 5).
            </p>
          </div>
        </section>
      </main>
      <footer class="footer">
        <span>Scacchiera e regole da lichess · GPL-3.0</span>
      </footer>
    </div>
  );
};
