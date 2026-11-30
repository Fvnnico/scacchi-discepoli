import { useEffect, useState } from 'preact/hooks';
import { GamePage } from './game.tsx';
import { Home } from './home.tsx';
import { Lobby } from './lobby.tsx';
import { Play } from './play.tsx';
import { ProfilePage } from './profilePage.tsx';

export const GAME_PATH = /^\/partita\/([23456789a-z]{9})$/;

export const navigate = (path: string): void => {
  history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
};

export const App = () => {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const onChange = () => setPath(location.pathname);
    window.addEventListener('popstate', onChange);
    return () => window.removeEventListener('popstate', onChange);
  }, []);

  const match = GAME_PATH.exec(path);
  if (match) return <GamePage key={match[1]} id={match[1]!} />;
  if (path === '/lobby') return <Lobby />;
  if (path === '/profilo') return <ProfilePage />;
  // path è solo location.pathname: una query string come ?modo=bot non lo tocca,
  // la legge Play direttamente da location.search.
  if (path === '/gioca') return <Play />;
  return <Home />;
};

export const gameUrl = (id: string): string => `${location.origin}/partita/${id}`;
