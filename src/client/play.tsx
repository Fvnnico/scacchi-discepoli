import { useEffect, useState } from 'preact/hooks';
import { navigate } from './app.tsx';
import { ProfileIcon } from './achievementBadge.tsx';
import { bot } from './bot/manager.ts';
import { BotForm } from './botForm.tsx';
import { CodexButton } from './codex.tsx';
import { CreateForm } from './home.tsx';
import { ThemePicker } from './themePicker.tsx';

type Tab = 'amico' | 'bot';

const tabIniziale = (): Tab => {
  const params = new URLSearchParams(location.search);
  return params.get('modo') === 'bot' ? 'bot' : 'amico';
};

/** Pagina /gioca: qui si configura la partita, con un tab per sfidare un amico e uno per il Bot. */
export const Play = () => {
  const [tab, setTab] = useState<Tab>(tabIniziale);

  // arrivando a /gioca da una partita in corso il bot locale smette di pensare
  useEffect(() => bot.stop(), []);

  return (
    <div class="page">
      <header class="topbar">
        <button class="ghost" onClick={() => navigate('/')}>
          ← Home
        </button>
        <span class="wordmark small">Gioca</span>
        <div class="topbar-actions">
          <ThemePicker />
          <CodexButton />
          <button class="ghost" type="button" onClick={() => navigate('/profilo')}>
            <ProfileIcon size={16} /> Profilo
          </button>
          <button class="ghost" onClick={() => navigate('/lobby')}>
            Stanze aperte
          </button>
        </div>
      </header>
      <main class="home">
        <div class="lobby-head">
          <h1 class="lede small">Prepara la partita</h1>
          <div class="tabs">
            <button class={tab === 'amico' ? 'tab is-on' : 'tab'} onClick={() => setTab('amico')}>
              Sfida un amico
            </button>
            <button class={tab === 'bot' ? 'tab is-on' : 'tab'} onClick={() => setTab('bot')}>
              Contro il Bot
            </button>
          </div>
        </div>

        {tab === 'amico' ? <CreateForm /> : <BotForm />}
      </main>
      <footer class="footer">
        <span>Scacchiera e regole da lichess · GPL-3.0</span>
      </footer>
    </div>
  );
};
