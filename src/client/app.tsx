import { useEffect, useState } from 'preact/hooks';
import { AbilitiesPage } from './abilitiesPage.tsx';
import { AchievementToastHost } from './achievementToast.tsx';
import { CodexPage } from './codex.tsx';
import { GamePage } from './game.tsx';
import { Home } from './home.tsx';
import { Lobby } from './lobby.tsx';
import { Play } from './play.tsx';
import { ProfilePage } from './profilePage.tsx';
import { PuzzlesPage } from './puzzles.tsx';
import { TutorialPage } from './tutorial.tsx';
import { applyReducedMotion, getReducedMotion } from './storage.ts';

export const GAME_PATH = /^\/partita\/([23456789a-z]{9})$/;

export const navigate = (path: string): void => {
  history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
};

export const App = () => {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    applyReducedMotion(getReducedMotion());
    const onChange = () => setPath(location.pathname);
    window.addEventListener('popstate', onChange);
    return () => window.removeEventListener('popstate', onChange);
  }, []);

  const match = GAME_PATH.exec(path);
  let page;
  if (match) page = <GamePage key={match[1]} id={match[1]!} />;
  else if (path === '/lobby') page = <Lobby />;
  else if (path === '/gioca') page = <Play />;
  else if (path === '/enigma') page = <PuzzlesPage initialMode="daily" />;
  else if (path === '/tempesta') page = <PuzzlesPage initialMode="storm" />;
  else if (path === '/abilita') page = <AbilitiesPage />;
  else if (path === '/codex') page = <CodexPage />;
  else if (path === '/tutorial') page = <TutorialPage />;
  else if (path === '/profilo') page = <ProfilePage />;
  else page = <Home />;

  return (
    <>
      {page}
      <AchievementToastHost />
    </>
  );
};

export const gameUrl = (id: string): string => `${location.origin}/partita/${id}`;
