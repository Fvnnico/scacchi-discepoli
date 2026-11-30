import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { ABILITIES } from '../shared/abilities/index.ts';
import { CHARACTERS } from '../shared/characters/index.ts';
import { MAX_DRAWS_PER_PLAYER } from '../shared/discepoli-types.ts';
import { ACHIEVEMENTS, getUnlockedAchievements } from './achievements.ts';
import { characterArtUrl } from './pieceIdentity.ts';
import { NOME_ABILITA, NOME_RUOLO } from './texts.ts';

const REGOLE: { titolo: string; testo: string }[] = [
  { titolo: 'Bozza 1-2-2-1', testo: 'Prima di giocare scegliete 3 abilità a testa su 18 (o 3 offerte casuali a turno nella modalità Il Pozzo), a serpentina: 1, 2, 2, 1. Hai 30 secondi per scelta, poi pesca il caso.' },
  { titolo: 'Carte in mano', testo: 'Le 3 scelte sono la tua mano iniziale. Ogni abilità usata è una carta che si consuma; i doppioni si giocano uno alla volta.' },
  { titolo: `Pescata su scacco (max ${MAX_DRAWS_PER_PLAYER})`, testo: `Ogni scacco che dai ti fa pescare 1 carta casuale dal mazzo delle 18, fino a ${MAX_DRAWS_PER_PLAYER} pescate a testa.` },
  { titolo: 'Mano nascosta', testo: "L'avversario vede solo quante carte hai e quante pescate hai usato, mai quali." },
  { titolo: 'Angoli ZEN', testo: 'Le case a1 e h8 sono angoli ZEN: nessuna abilità può usarle come bersaglio o destinazione.' },
  { titolo: 'Niente stallo collaterale', testo: "Nessuna abilità può mandare l'avversario in stallo: se lo farebbe, non è giocabile." },
];

export const CodexButton = ({ class: cls = 'ghost' }: { class?: string }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button class={cls} type="button" onClick={() => setOpen(true)} aria-haspopup="dialog">
        ? Regole
      </button>
      {open ? <CodexDialog onClose={() => setOpen(false)} /> : null}
    </>
  );
};

const CodexDialog = ({ onClose }: { onClose(): void }) => {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [tab, setTab] = useState<'regole' | 'traguardi'>('regole');
  const unlocked = getUnlockedAchievements();
  const unlockedCount = Object.keys(unlocked).length;
  useLayoutEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div class="codex-backdrop" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div class="codex" role="dialog" aria-modal="true" aria-label="Codex dei Discepoli">
        <header class="codex-head">
          <h2>Codex dei Discepoli</h2>
          <div class="codex-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'regole'}
              class={tab === 'regole' ? 'chip is-on' : 'chip'}
              onClick={() => setTab('regole')}
            >
              Regole e Discepoli
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'traguardi'}
              class={tab === 'traguardi' ? 'chip is-on' : 'chip'}
              onClick={() => setTab('traguardi')}
            >
              Traguardi ({unlockedCount}/{ACHIEVEMENTS.length})
            </button>
          </div>
          <button ref={closeRef} class="ghost" type="button" onClick={onClose} aria-label="Chiudi il Codex">
            ✕
          </button>
        </header>
        <div class="codex-body">
          {tab === 'traguardi' ? (
            <section>
              <h3>Sigilli sbloccabili ({unlockedCount}/{ACHIEVEMENTS.length})</h3>
              <div class="badge-grid">
                {ACHIEVEMENTS.map((a) => (
                  <article class={`badge-card ${unlocked[a.id] ? 'is-unlocked' : 'is-locked'}`} key={a.id}>
                    <img src={a.badgeUrl} alt="" width="48" height="48" loading="lazy" />
                    <div>
                      <p class="badge-title">{a.title}</p>
                      <p class="badge-desc">{a.description}</p>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ) : (
            <>
              <section class="codex-rules">
                <h3>Regole</h3>
                <ul>
                  {REGOLE.map((r) => (
                    <li key={r.titolo}>
                      <b>{r.titolo}.</b> {r.testo}
                    </li>
                  ))}
                </ul>
              </section>
              <section>
                <div class="codex-section-head">
                  <h3>I 9 personaggi (18 abilità)</h3>
                  <a
                    class="ghost"
                    href="/abilita"
                    onClick={(event) => {
                      event.preventDefault();
                      onClose();
                      history.pushState({}, '', '/abilita');
                      window.dispatchEvent(new PopStateEvent('popstate'));
                    }}
                  >
                    Apri pagina Abilità e difficoltà →
                  </a>
                </div>
                <div class="codex-grid">
                  {Object.values(CHARACTERS).map((c) => {
                    const nome = c.nameByColor ? `${c.nameByColor.white} / ${c.nameByColor.black}` : c.name;
                    return (
                      <article class="codex-card" key={c.id}>
                        <div class="portrait">
                          <img src={characterArtUrl('white', c.role, c.pair)} alt="" />
                        </div>
                        <p class="name">{nome}</p>
                        <p class="role">{NOME_RUOLO[c.role] ?? c.role}</p>
                        {c.abilityIds.map((aid) => (
                          <p class="ability" key={aid}>
                            <b>{NOME_ABILITA[aid]}:</b> {ABILITIES[aid]?.text}
                          </p>
                        ))}
                      </article>
                    );
                  })}
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export const CodexPage = () => {
  const [tab, setTab] = useState<'regole' | 'traguardi'>('regole');
  const unlocked = getUnlockedAchievements();
  const unlockedCount = Object.keys(unlocked).length;
  const go = (path: string) => {
    history.pushState({}, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };
  return (
    <div class="page">
      <header class="topbar">
        <button class="wordmark" type="button" onClick={() => go('/')}>
          Scacchi dei Discepoli
        </button>
        <div class="topbar-actions">
          <button class="ghost" type="button" onClick={() => go('/abilita')}>
            Abilità
          </button>
          <button class="ghost" type="button" onClick={() => go('/tutorial')}>
            Tutorial
          </button>
          <button class="ghost" type="button" onClick={() => go('/')}>
            Home
          </button>
        </div>
      </header>
      <main class="codex codex-page" aria-label="Codex dei Discepoli">
        <header class="codex-head">
          <h1>Codex dei Discepoli</h1>
          <div class="codex-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'regole'}
              class={tab === 'regole' ? 'chip is-on' : 'chip'}
              onClick={() => setTab('regole')}
            >
              Regole e Discepoli
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'traguardi'}
              class={tab === 'traguardi' ? 'chip is-on' : 'chip'}
              onClick={() => setTab('traguardi')}
            >
              Traguardi ({unlockedCount}/{ACHIEVEMENTS.length})
            </button>
          </div>
        </header>
        <div class="codex-body">
          {tab === 'traguardi' ? (
            <section>
              <h3>Sigilli sbloccabili ({unlockedCount}/{ACHIEVEMENTS.length})</h3>
              <div class="badge-grid">
                {ACHIEVEMENTS.map((a) => (
                  <article class={`badge-card ${unlocked[a.id] ? 'is-unlocked' : 'is-locked'}`} key={a.id}>
                    <img src={a.badgeUrl} alt="" width="48" height="48" loading="lazy" />
                    <div>
                      <p class="badge-title">{a.title}</p>
                      <p class="badge-desc">{a.description}</p>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ) : (
            <>
              <section class="codex-rules">
                <h3>Regole</h3>
                <ul>
                  {REGOLE.map((r) => (
                    <li key={r.titolo}>
                      <b>{r.titolo}.</b> {r.testo}
                    </li>
                  ))}
                </ul>
              </section>
              <section>
                <div class="codex-section-head">
                  <h3>I 9 personaggi (18 abilità)</h3>
                  <button class="ghost" type="button" onClick={() => go('/abilita')}>
                    Apri pagina Abilità e difficoltà →
                  </button>
                </div>
                <div class="codex-grid">
                  {Object.values(CHARACTERS).map((c) => {
                    const nome = c.nameByColor ? `${c.nameByColor.white} / ${c.nameByColor.black}` : c.name;
                    return (
                      <article class="codex-card" key={c.id}>
                        <div class="portrait">
                          <img src={characterArtUrl('white', c.role, c.pair)} alt="" />
                        </div>
                        <p class="name">{nome}</p>
                        <p class="role">{NOME_RUOLO[c.role] ?? c.role}</p>
                        {c.abilityIds.map((aid) => (
                          <p class="ability" key={aid}>
                            <b>{NOME_ABILITA[aid]}:</b> {ABILITIES[aid]?.text}
                          </p>
                        ))}
                      </article>
                    );
                  })}
                </div>
              </section>
            </>
          )}
        </div>
      </main>
    </div>
  );
};
