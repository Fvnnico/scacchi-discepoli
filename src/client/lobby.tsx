import type { LobbyResponse, LobbyRoom } from '../shared/protocol.ts';
import { characterArtUrl } from './pieceIdentity.ts';
import { TIME_CONTROLS } from '../shared/timecontrols.ts';
import { VARIANTS } from '../shared/variants.ts';
import { navigate, gameUrl } from './app.tsx';
import { ProfileIcon } from './achievementBadge.tsx';
import { CreateForm } from './home.tsx';
import { ThemePicker } from './themePicker.tsx';
import { useEffect, useState } from 'preact/hooks';
import { bot } from './bot/manager.ts';

type Tab = 'aperte' | 'crea' | 'in-corso';

const ID_IN_LINK = /[23456789a-z]{9}(?=\/?$)/;

const avatarFor = (room: LobbyRoom): string =>
  room.variant === 'discepoli' ? characterArtUrl('white', 'pawn', 'standard') : characterArtUrl('white', 'king', 'standard');

const varianteLabel = (id: string): string => VARIANTS.find((v) => v.id === id)?.name ?? id;
const tcLabel = (id: string): string => TIME_CONTROLS.find((t) => t.id === id)?.label ?? id;

const relativo = (ms: number, adesso: number): string => {
  const diff = Math.max(0, adesso - ms);
  const minuti = Math.floor(diff / 60_000);
  if (minuti < 1) return 'appena creata';
  if (minuti < 60) return `creata ${minuti} min fa`;
  const ore = Math.floor(minuti / 60);
  return `creata ${ore} h fa`;
};

const RoomCard = ({ room }: { room: LobbyRoom }) => {
  const inAttesa = room.status === 'waiting';
  const titolo = inAttesa
    ? `${room.names[0] ?? 'Qualcuno'} aspetta uno sfidante`
    : `${room.names[0] ?? '?'} vs ${room.names[1] ?? '?'}`;
  const dettaglio = inAttesa
    ? `${varianteLabel(room.variant)} · ${tcLabel(room.tc.id)} · ${relativo(room.createdAt, Date.now())}`
    : `${varianteLabel(room.variant)} · ${tcLabel(room.tc.id)} · mossa ${room.plyCount}`;
  return (
    <article class="room-card">
      <img class="avatar" src={avatarFor(room)} alt="" />
      <div class="info">
        <p class="t">{titolo}</p>
        <p class="m">{dettaglio}</p>
      </div>
      <button class={inAttesa ? 'cta btn btn-brass btn-sm' : 'cta btn btn-dark btn-sm'} onClick={() => navigate(`/partita/${room.id}`)}>
        {inAttesa ? 'Entra' : 'Guarda'}
      </button>
    </article>
  );
};

const InviteCard = () => {
  const [link, setLink] = useState('');

  const vai = (event: Event) => {
    event.preventDefault();
    const id = link.match(ID_IN_LINK)?.[0];
    if (id) navigate(`/partita/${id}`);
  };

  return (
    <form class="invite-card" onSubmit={vai}>
      <strong>Hai ricevuto il link di una stanza privata?</strong>
      <div class="link-box">
        <input
          style="background:transparent;border:none;padding:0;flex:1;font:inherit;color:inherit"
          value={link}
          placeholder={gameUrl('xxxxxxxxx')}
          onInput={(event) => setLink((event.target as HTMLInputElement).value)}
        />
      </div>
      <button class="btn btn-brass btn-sm btn-block" type="submit" disabled={!ID_IN_LINK.test(link)}>
        Entra nella stanza
      </button>
    </form>
  );
};

export const Lobby = () => {
  const [tab, setTab] = useState<Tab>('aperte');
  const [lobby, setLobby] = useState<LobbyResponse | null>(null);

  useEffect(() => bot.stop(), []);

  useEffect(() => {
    let attivo = true;
    const carica = async () => {
      try {
        const response = await fetch('/api/lobby');
        if (!response.ok || !attivo) return;
        setLobby((await response.json()) as LobbyResponse);
      } catch {
        // riprova al giro successivo
      }
    };
    carica();
    const giro = setInterval(carica, 4_000);
    return () => {
      attivo = false;
      clearInterval(giro);
    };
  }, []);

  return (
    <div class="page">
      <header class="topbar">
        <button class="ghost" onClick={() => navigate('/')}>
          ← Home
        </button>
        <span class="wordmark">Lobby</span>
        <div class="topbar-actions">
          <ThemePicker />
          <button class="ghost" type="button" onClick={() => navigate('/profilo')}>
            <ProfileIcon size={16} /> Profilo
          </button>
        </div>
      </header>
      <main class="home">
        <div class="lobby-head">
          <h1 class="lede">Trova una partita</h1>
          <div class="tabs">
            <button class={tab === 'aperte' ? 'tab is-on' : 'tab'} onClick={() => setTab('aperte')}>
              Stanze aperte {lobby ? `(${lobby.waiting.length})` : ''}
            </button>
            <button class={tab === 'crea' ? 'tab is-on' : 'tab'} onClick={() => setTab('crea')}>
              Crea partita
            </button>
            <button class={tab === 'in-corso' ? 'tab is-on' : 'tab'} onClick={() => setTab('in-corso')}>
              In corso {lobby ? `(${lobby.playing.length})` : ''}
            </button>
          </div>
        </div>

        {tab === 'aperte' ? (
          <section class="room-list">
            {lobby && lobby.waiting.length === 0 ? (
              <p class="cta-sub">Nessuna stanza pubblica aperta ora. Creane una tu.</p>
            ) : null}
            {(lobby?.waiting ?? []).map((room) => (
              <RoomCard room={room} key={room.id} />
            ))}
          </section>
        ) : null}

        {tab === 'aperte' ? <InviteCard /> : null}

        {tab === 'crea' ? <CreateForm /> : null}

        {tab === 'in-corso' ? (
          <section class="room-list">
            {lobby && lobby.playing.length === 0 ? <p class="cta-sub">Nessuna partita pubblica in corso ora.</p> : null}
            {(lobby?.playing ?? []).map((room) => (
              <RoomCard room={room} key={room.id} />
            ))}
            <p class="spectator-note">Chi entra da qui guarda la partita: non può muovere i pezzi.</p>
          </section>
        ) : null}
      </main>
      <footer class="footer">
        <span>Scacchiera e regole da lichess · GPL-3.0</span>
      </footer>
    </div>
  );
};
