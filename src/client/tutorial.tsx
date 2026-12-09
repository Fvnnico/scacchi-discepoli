import { useEffect, useMemo, useState } from 'preact/hooks';
import { banEvasionPaths } from '../shared/abilities/ban-evasion.ts';
import { ABILITIES } from '../shared/abilities/index.ts';
import { CHAOS_MODIFIERS } from '../shared/caos.ts';
import { CHARACTERS } from '../shared/characters/index.ts';
import type { Action } from '../shared/discepoli-types.ts';
import { FILES } from '../shared/geometry.ts';
import { getTheme } from '../shared/themes.ts';
import {
  buildLessonPosition,
  judgeLessonAction,
  LESSONS,
  START_FEN,
  type Lesson,
  type PracticeSetup,
} from '../shared/tutorial.ts';
import { AbilityCardView } from './abilityCardView.tsx';
import { navigate } from './app.tsx';
import { Board, type BoardTargeting } from './board.tsx';
import { CodexButton } from './codex.tsx';
import { characterArtUrl, computeIdentities } from './pieceIdentity.ts';
import { NOME_ABILITA, NOME_RUOLO } from './texts.ts';
import { ThemePicker } from './themePicker.tsx';

const PROGRESS_KEY = 'sdd.tutorial';

interface Progress {
  done: string[];
  current: number;
}

export const loadTutorialProgress = (): Progress => {
  try {
    const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? 'null') as Partial<Progress> | null;
    const ids = new Set(LESSONS.map((l) => l.id));
    const done = Array.isArray(raw?.done) ? raw.done.filter((id): id is string => typeof id === 'string' && ids.has(id)) : [];
    const current = typeof raw?.current === 'number' ? Math.min(Math.max(0, Math.floor(raw.current)), LESSONS.length - 1) : 0;
    return { done, current };
  } catch {
    return { done: [], current: 0 };
  }
};

const saveTutorialProgress = (progress: Progress): void => {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // modalità privata: il tutorial funziona lo stesso, senza salvataggio
  }
};

type Status = 'playing' | 'solved' | 'wrong';

const ModalitaContent = () => (
  <div class="tut-modes">
    <section class="tut-mode">
      <h3>Bozza Classica</h3>
      <p>
        Prima di giocare scegliete 3 abilità a testa tra le 18, a serpentina nell’ordine 1-2-2-1, con 30 secondi per
        ogni scelta (poi pesca il caso). Le 3 scelte sono la tua mano iniziale.
      </p>
    </section>
    <section class="tut-mode">
      <h3>Il Pozzo</h3>
      <p>Invece di tutte le 18, a ogni turno vedi 3 carte offerte a caso e ne scegli 1 (ordine 1-2-2-1). Le 2 scartate restano visibili a entrambi.</p>
    </section>
    <section class="tut-mode">
      <h3>Modalità Caos</h3>
      <p>Un modificatore casuale per partita, annunciato all’inizio. Agisce solo su carte e bozza, mai sulla scacchiera:</p>
      <ul>
        {CHAOS_MODIFIERS.map((m) => (
          <li key={m.id}>
            <b>{m.name}.</b> {m.text}
          </li>
        ))}
        <li>
          <b>Carte Eco.</b> Quando un tuo pezzo viene catturato ricevi la versione indebolita (Eco) della sua abilità, una sola volta per carta.
        </li>
      </ul>
    </section>
    <section class="tut-mode">
      <h3>Enigma e Tempesta</h3>
      <p>
        L’<b>Enigma del Giorno</b> è un problema tattico con le carte, uguale per tutti. La <b>Tempesta di Abilità</b>{' '}
        dura 3 minuti: risolvi più enigmi che puoi, ogni errore toglie 10 secondi.
      </p>
    </section>
  </div>
);

const PersonaggiContent = () => (
  <div class="codex-grid tut-chars" data-testid="tutorial-personaggi">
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
);

interface PracticeProps {
  lesson: Lesson;
  setup: PracticeSetup;
  onSolved(): void;
}

const Practice = ({ lesson, setup, onSolved }: PracticeProps) => {
  const theme = useMemo(() => getTheme('discepoli'), []);
  const basePosition = useMemo(() => buildLessonPosition(setup), [setup]);
  const [fen, setFen] = useState(setup.fen);
  const [status, setStatus] = useState<Status>('playing');
  const [message, setMessage] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [banOrigin, setBanOrigin] = useState<string | null>(null);
  const [banMid, setBanMid] = useState<string | null>(null);
  const [resyncToken, setResyncToken] = useState(0);

  const resetTargeting = () => {
    setActive(null);
    setBanOrigin(null);
    setBanMid(null);
  };

  const reset = () => {
    setFen(setup.fen);
    setStatus('playing');
    setMessage(null);
    resetTargeting();
  };

  const attempt = (action: Action) => {
    const verdict = judgeLessonAction(setup, action);
    resetTargeting();
    if (verdict.kind === 'correct') {
      if (verdict.after) setFen(verdict.after.fen);
      setStatus('solved');
      setMessage(setup.success);
      onSolved();
    } else {
      setStatus('wrong');
      setResyncToken((t) => t + 1);
      setMessage(
        verdict.kind === 'illegal' && setup.goal === 'action'
          ? `Il motore non permette questa azione. ${setup.hint}`
          : setup.hint,
      );
    }
  };

  const isMoveLesson = setup.hand.length === 0;
  const playing = status === 'playing' || status === 'wrong';
  const identities = useMemo(() => computeIdentities([fen]), [fen]);

  const startCard = (id: (typeof setup.hand)[number]) => {
    const kind = setup.targetKind ?? 'square';
    setMessage(null);
    if (kind === 'none') {
      attempt({ kind: 'ability', id, payload: { type: 'none' } });
      return;
    }
    resetTargeting();
    setActive(id);
  };

  const targeting: BoardTargeting | null = useMemo(() => {
    if (!active || status === 'solved') return null;
    const kind = setup.targetKind ?? 'square';
    const id = active as (typeof setup.hand)[number];
    if (kind === 'square') {
      return {
        squares: basePosition.abilityTargets!(id),
        selected: [],
        arrows: [],
        onPick: (square) => attempt({ kind: 'ability', id, payload: { type: 'square', square } }),
        onCancel: resetTargeting,
      };
    }
    if (kind === 'banEvasion') {
      const paths = banEvasionPaths(basePosition.fen, setup.color);
      if (!banOrigin) {
        return {
          squares: [...new Set(paths.map(([o]) => o))],
          selected: [],
          arrows: [],
          onPick: (sq) => setBanOrigin(sq),
          onCancel: resetTargeting,
        };
      }
      if (!banMid) {
        return {
          squares: [...new Set(paths.filter(([o]) => o === banOrigin).map(([, m]) => m))],
          selected: [banOrigin],
          arrows: [],
          onPick: (sq) => setBanMid(sq),
          onCancel: resetTargeting,
        };
      }
      return {
        squares: [...new Set(paths.filter(([o, m]) => o === banOrigin && m === banMid).map(([, , f]) => f))],
        selected: [banOrigin, banMid],
        arrows: [[banOrigin, banMid]],
        onPick: (sq) => attempt({ kind: 'ability', id, payload: { type: 'squares', squares: [banOrigin, banMid, sq] } }),
        onCancel: resetTargeting,
      };
    }
    return null;
  }, [active, status, banOrigin, banMid, basePosition, setup]);

  const onBoardMove = (from: string, to: string) => {
    const promo = basePosition.promotes(from, to) ? 'q' : '';
    attempt({ kind: 'move', uci: `${from}${to}${promo}` });
  };

  const fileMode = active !== null && setup.targetKind === 'file' && status !== 'solved';

  return (
    <div class="puzzle-layout">
      <div class="puzzle-board-col">
        <div class="board-wrap">
          <Board
            fen={fen}
            orientation={setup.color}
            turn={basePosition.turn}
            check={status !== 'solved' && basePosition.isCheck}
            lastMove={null}
            dests={playing ? basePosition.dests() : new Map()}
            seat={playing ? setup.color : null}
            interactive={playing}
            theme={theme}
            pieceIdentities={identities}
            targeting={targeting}
            resyncToken={resyncToken}
            onMove={onBoardMove}
          />
        </div>
      </div>
      <aside class="puzzle-side">
        <div class="card">
          {lesson.intro.map((p, i) => (
            <p key={i} class="tut-text">
              {p}
            </p>
          ))}
          {isMoveLesson ? <p class="hint">Trascina il pezzo sulla scacchiera (o clicca il pezzo e poi la casa).</p> : null}
          {status === 'solved' ? (
            <div class="banner is-win" data-testid="tutorial-ok">
              {message}
            </div>
          ) : status === 'wrong' ? (
            <div class="banner is-warn" data-testid="tutorial-hint">
              {message}
            </div>
          ) : null}
        </div>

        {!isMoveLesson ? (
          <section class="card abilities hand-dock" aria-label="Le tue carte per la lezione">
            <div class="hand-fan">
              {setup.hand.map((aid) => {
                const isActive = active === aid;
                return (
                  <AbilityCardView
                    key={aid}
                    aid={aid}
                    color={setup.color}
                    stato={isActive ? 'active' : 'waiting'}
                    buttonLabel={isActive ? 'Scegli sulla scacchiera…' : `Usa ${NOME_ABILITA[aid]}`}
                    buttonDisabled={status === 'solved'}
                    onUse={() => startCard(aid)}
                    testId={`tutorial-card-${aid}`}
                  />
                );
              })}
            </div>
          </section>
        ) : null}

        {fileMode ? (
          <div class="card">
            <div class="row puzzle-picker">
              <span class="hint">Scegli la colonna:</span>
              {FILES.map((file) => (
                <button
                  type="button"
                  key={file}
                  class="chip"
                  data-testid={`tutorial-file-${file}`}
                  onClick={() => attempt({ kind: 'ability', id: active as (typeof setup.hand)[number], payload: { type: 'file', file } })}
                >
                  {file.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {status !== 'playing' ? (
          <div class="row">
            <button type="button" class="ghost-button" onClick={reset}>
              Riprova
            </button>
          </div>
        ) : null}
      </aside>
    </div>
  );
};

export const TutorialPage = () => {
  const [progress, setProgress] = useState<Progress>(() => loadTutorialProgress());
  const lesson = LESSONS[progress.current]!;
  const isPractice = !!lesson.practice;
  const solved = progress.done.includes(lesson.id);

  useEffect(() => {
    saveTutorialProgress(progress);
  }, [progress]);

  const markDone = (id: string) =>
    setProgress((p) => (p.done.includes(id) ? p : { ...p, done: [...p.done, id] }));

  const go = (index: number) => {
    if (index < 0 || index >= LESSONS.length) return;
    setProgress((p) => {
      // le lezioni solo da leggere si considerano completate quando si va avanti
      const leaving = LESSONS[p.current]!;
      const done = !leaving.practice && !p.done.includes(leaving.id) && index > p.current ? [...p.done, leaving.id] : p.done;
      return { done, current: index };
    });
    window.scrollTo?.({ top: 0 });
  };

  const total = LESSONS.length;
  const doneCount = progress.done.length;
  const pct = Math.round((doneCount / total) * 100);
  const canNext = !isPractice || solved;

  return (
    <div class="page">
      <header class="topbar">
        <button class="ghost" type="button" onClick={() => navigate('/')}>
          ← Home
        </button>
        <span class="wordmark">
          Scacchi dei <span class="accent">Discepoli</span>
        </span>
        <div class="topbar-actions">
          <ThemePicker />
          <CodexButton />
          <button class="ghost" type="button" onClick={() => navigate('/abilita')}>
            Abilità
          </button>
          <button class="ghost" type="button" onClick={() => navigate('/gioca')}>
            Gioca
          </button>
        </div>
      </header>

      <main class="play-page puzzle-page tutorial-page">
        <section class="card tut-head">
          <div class="tut-head-row">
            <div>
              <p class="puzzle-kicker">
                Tutorial · Lezione {progress.current + 1} di {total}
              </p>
              <h1 class="puzzle-title" data-testid="tutorial-title">
                {lesson.title}
              </h1>
            </div>
            <p class="tut-count" data-testid="tutorial-progress-text">
              Completate: <strong>{doneCount}</strong>/{total}
            </p>
          </div>
          <div
            class="tut-bar"
            role="progressbar"
            aria-label="Progresso del tutorial"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={doneCount}
          >
            <span class="tut-bar-fill" style={{ width: `${pct}%` }} />
          </div>
          <ol class="tut-steps" aria-label="Lezioni">
            {LESSONS.map((l, i) => (
              <li key={l.id}>
                <button
                  type="button"
                  class={`tut-dot ${i === progress.current ? 'is-current' : ''} ${progress.done.includes(l.id) ? 'is-done' : ''}`}
                  aria-label={`Lezione ${i + 1}: ${l.title}`}
                  aria-current={i === progress.current ? 'step' : undefined}
                  onClick={() => go(i)}
                >
                  {i + 1}
                </button>
              </li>
            ))}
          </ol>
        </section>

        {lesson.practice ? (
          <Practice key={lesson.id} lesson={lesson} setup={lesson.practice} onSolved={() => markDone(lesson.id)} />
        ) : lesson.kind === 'fazioni' ? (
          <div class="puzzle-layout">
            <div class="puzzle-board-col">
              <div class="board-wrap">
                <Board
                  fen={START_FEN}
                  orientation="white"
                  turn="white"
                  check={false}
                  lastMove={null}
                  dests={new Map()}
                  seat={null}
                  interactive={false}
                  theme={getTheme('discepoli')}
                  pieceIdentities={computeIdentities([START_FEN])}
                  onMove={() => {}}
                />
              </div>
            </div>
            <aside class="puzzle-side">
              <div class="card">
                {lesson.intro.map((p, i) => (
                  <p key={i} class="tut-text">
                    {p}
                  </p>
                ))}
              </div>
              <div class="tut-factions">
                <div class="card tut-faction">
                  <img src={characterArtUrl('white', 'king', 'standard')} alt="" />
                  <b>Impero</b>
                  <span>Bianco · legno e ottone</span>
                </div>
                <div class="card tut-faction">
                  <img src={characterArtUrl('black', 'king', 'standard')} alt="" />
                  <b>CGI</b>
                  <span>Nero · acciaio, rosso e nero</span>
                </div>
              </div>
            </aside>
          </div>
        ) : (
          <section class="card tut-info">
            {lesson.intro.map((p, i) => (
              <p key={i} class="tut-text">
                {p}
              </p>
            ))}
            {lesson.kind === 'personaggi' ? <PersonaggiContent /> : null}
            {lesson.kind === 'modalita' ? <ModalitaContent /> : null}
            {lesson.kind === 'finale' ? (
              <div class="cta-row tut-final" data-testid="tutorial-finale">
                <button class="btn btn-primary" type="button" onClick={() => { markDone(lesson.id); navigate('/abilita'); }}>
                  Tutte le 18 abilità
                </button>
                <button class="btn btn-dark" type="button" onClick={() => { markDone(lesson.id); navigate('/enigma'); }}>
                  <img src="/icons/enigma.svg" alt="" width="18" height="18" style="vertical-align:middle;margin-right:6px" />
                  Enigma del Giorno
                </button>
                <button class="btn btn-dark" type="button" onClick={() => { markDone(lesson.id); navigate('/gioca?modo=bot'); }}>
                  <img src="/icons/bot.svg" alt="" width="18" height="18" style="vertical-align:middle;margin-right:6px" />
                  Gioca contro il Bot
                </button>
              </div>
            ) : null}
          </section>
        )}

        <nav class="card tut-nav" aria-label="Navigazione lezioni">
          <button type="button" class="ghost-button" disabled={progress.current === 0} onClick={() => go(progress.current - 1)}>
            ← Indietro
          </button>
          {isPractice && !solved ? <span class="hint">Completa l’esercizio per proseguire.</span> : null}
          <button
            type="button"
            class="btn btn-primary"
            disabled={!canNext || progress.current === total - 1}
            onClick={() => go(progress.current + 1)}
          >
            Avanti →
          </button>
        </nav>
      </main>
    </div>
  );
};
