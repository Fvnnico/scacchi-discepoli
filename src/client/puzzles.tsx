import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { ABILITIES } from '../shared/abilities/index.ts';
import { banEvasionPaths } from '../shared/abilities/ban-evasion.ts';
import { CHARACTERS } from '../shared/characters/index.ts';
import { baseAbilityId, type AbilityId, type AbilityPayload, type Action } from '../shared/discepoli-types.ts';
import { FILES } from '../shared/geometry.ts';
import {
  PUZZLES,
  buildPuzzlePosition,
  dailyPuzzle,
  matchesPuzzleSolution,
  stormDeck,
  todayKey,
  type Puzzle,
} from '../shared/puzzles.ts';
import { getTheme } from '../shared/themes.ts';
import { navigate } from './app.tsx';
import { Board, type BoardTargeting } from './board.tsx';
import { CodexButton } from './codex.tsx';
import { evaluatePuzzleAchievements, unlockAchievements } from './achievements.ts';
import { getProfile, recordPuzzleSolved, recordStormScore } from './profile.ts';
import { SoundPlayer } from './sound.ts';
import { NOME_ABILITA } from './texts.ts';
import { ThemePicker } from './themePicker.tsx';
import { characterArtUrl, computeIdentities } from './pieceIdentity.ts';

type TargetKind = 'none' | 'file' | 'square' | 'squares' | 'banEvasion' | 'squarePair';

const KIND_OF: Partial<Record<AbilityId, TargetKind>> = {
  rivolta: 'squares',
  'comunicato-in-maiuscolo': 'none',
  'fuori-dai-piedi': 'none',
  'raggio-di-pippo': 'none',
  'purga-purga': 'file',
  'al-patibolo': 'square',
  'manda-la-mappa': 'square',
  'colpo-di-stato': 'square',
  cannonata: 'square',
  degradazione: 'square',
  'elezioni-anticipate': 'square',
  'governo-fantoccio': 'squarePair',
  'cambio-di-colore': 'squarePair',
  'alt-account': 'squarePair',
  'ricomincia-da-capo': 'squarePair',
  linciaggio: 'squarePair',
  'ban-evasion': 'banEvasion',
};

const STORM_DURATION_S = 180;
const STORM_PENALTY_S = 10;

interface Props {
  initialMode?: 'daily' | 'storm';
}

export const PuzzlesPage = ({ initialMode = 'daily' }: Props) => {
  const [mode, setMode] = useState<'daily' | 'storm'>(initialMode);
  const dateKey = useMemo(() => todayKey(), []);
  const today = useMemo(() => dailyPuzzle(dateKey), [dateKey]);

  const [profile, setProfile] = useState(() => getProfile());
  const [currentPuzzle, setCurrentPuzzle] = useState<Puzzle>(today);
  const [fen, setFen] = useState<string>(today.fen);
  const [status, setStatus] = useState<'playing' | 'solved' | 'wrong'>('playing');
  const [showHint, setShowHint] = useState(false);

  // Tempesta state
  const [stormRunning, setStormRunning] = useState(false);
  const [stormFinished, setStormFinished] = useState(false);
  const [stormTimeLeft, setStormTimeLeft] = useState(STORM_DURATION_S);
  const [stormScore, setStormScore] = useState(0);
  const [stormCombo, setStormCombo] = useState(0);
  const [stormMaxCombo, setStormMaxCombo] = useState(0);
  const [stormList, setStormList] = useState<Puzzle[]>(() => stormDeck(1));
  const [stormIndex, setStormIndex] = useState(0);

  // Targeting state
  const [activeAbility, setActiveAbility] = useState<AbilityId | null>(null);
  const [pickedFirst, setPickedFirst] = useState<string | null>(null);
  const [pickedMulti, setPickedMulti] = useState<string[]>([]);
  const [banOrigin, setBanOrigin] = useState<string | null>(null);
  const [banMid, setBanMid] = useState<string | null>(null);

  const theme = useMemo(() => getTheme('discepoli'), []);
  const soundRef = useRef<SoundPlayer | null>(null);
  if (!soundRef.current) soundRef.current = new SoundPlayer();

  const resetTargeting = () => {
    setActiveAbility(null);
    setPickedFirst(null);
    setPickedMulti([]);
    setBanOrigin(null);
    setBanMid(null);
  };

  const loadPuzzle = (puzzle: Puzzle) => {
    setCurrentPuzzle(puzzle);
    setFen(puzzle.fen);
    setStatus('playing');
    setShowHint(false);
    resetTargeting();
  };

  useEffect(() => {
    setMode(initialMode);
    if (initialMode === 'daily') {
      setStormRunning(false);
      setStormFinished(false);
      loadPuzzle(today);
    }
  }, [initialMode, today]);

  useEffect(() => {
    if (!stormRunning) return;
    const id = window.setInterval(() => {
      setStormTimeLeft((prev) => {
        if (prev <= 1) {
          setStormRunning(false);
          setStormFinished(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [stormRunning]);

  useEffect(() => {
    if (!stormFinished) return;
    const next = recordStormScore(stormScore);
    setProfile(next);
    unlockAchievements(evaluatePuzzleAchievements(next));
  }, [stormFinished, stormScore]);

  const position = useMemo(() => {
    if (status === 'solved') {
      const base = buildPuzzlePosition(currentPuzzle);
      return base.playAction!(currentPuzzle.solution)?.position ?? base;
    }
    return buildPuzzlePosition(currentPuzzle);
  }, [currentPuzzle, status]);

  const identities = useMemo(() => computeIdentities([fen]), [fen]);

  const startStorm = () => {
    const deck = stormDeck(Date.now());
    setStormList(deck);
    setStormIndex(0);
    setStormScore(0);
    setStormCombo(0);
    setStormMaxCombo(0);
    setStormTimeLeft(STORM_DURATION_S);
    setStormFinished(false);
    setStormRunning(true);
    loadPuzzle(deck[0]!);
  };

  const advanceStorm = (nextIdx: number, deck: Puzzle[]) => {
    const p = deck[nextIdx % deck.length]!;
    setStormIndex(nextIdx);
    loadPuzzle(p);
  };

  const attemptAction = (action: Action) => {
    if (mode === 'storm' && !stormRunning) return;
    const played = position.playAction!(action);
    if (!played) {
      handleWrong();
      return;
    }
    const solved = matchesPuzzleSolution(currentPuzzle, action, played.position);
    resetTargeting();
    if (solved) {
      soundRef.current?.play(action.kind === 'ability' ? theme.abilitySounds[action.id] ?? theme.sounds.cardPlay : theme.sounds.checkmate);
      setFen(played.position.fen);
      if (mode === 'storm') {
        const nextScore = stormScore + 1;
        const nextCombo = stormCombo + 1;
        setStormScore(nextScore);
        setStormCombo(nextCombo);
        setStormMaxCombo((m) => Math.max(m, nextCombo));
        if (nextScore >= 10) {
          const updated = recordStormScore(nextScore);
          setProfile(updated);
          unlockAchievements(evaluatePuzzleAchievements(updated));
        }
        advanceStorm(stormIndex + 1, stormList);
      } else {
        setStatus('solved');
        const next = recordPuzzleSolved(currentPuzzle.id, currentPuzzle.id === today.id ? dateKey : undefined);
        setProfile(next);
        unlockAchievements(evaluatePuzzleAchievements(next));
      }
    } else {
      handleWrong();
    }
  };

  const handleWrong = () => {
    setStatus('wrong');
    resetTargeting();
    if (mode === 'storm' && stormRunning) {
      setStormCombo(0);
      setStormTimeLeft((t) => {
        const rem = Math.max(0, t - STORM_PENALTY_S);
        if (rem === 0) {
          setStormRunning(false);
          setStormFinished(true);
        }
        return rem;
      });
    }
  };

  const onBoardMove = (from: string, to: string) => {
    const promo = position.promotes(from, to) ? 'q' : '';
    attemptAction({ kind: 'move', uci: `${from}${to}${promo}` });
  };

  const startAbility = (aid: AbilityId) => {
    const kind = KIND_OF[aid] ?? 'square';
    if (kind === 'none') {
      attemptAction({ kind: 'ability', id: aid, payload: { type: 'none' } });
      return;
    }
    resetTargeting();
    setActiveAbility(aid);
  };

  const targeting: BoardTargeting | null = useMemo(() => {
    if (!activeAbility) return null;
    const kind = KIND_OF[activeAbility] ?? 'square';
    if (kind === 'square') {
      return {
        squares: position.abilityTargets!(activeAbility),
        selected: [],
        arrows: [],
        onPick: (square) => attemptAction({ kind: 'ability', id: activeAbility, payload: { type: 'square', square } }),
        onCancel: resetTargeting,
      };
    }
    if (kind === 'squarePair') {
      const all = position.abilityTargets!(activeAbility);
      return {
        squares: pickedFirst ? all.filter((s) => s !== pickedFirst) : all,
        selected: pickedFirst ? [pickedFirst] : [],
        arrows: [],
        onPick: (square) => {
          if (!pickedFirst) setPickedFirst(square);
          else attemptAction({ kind: 'ability', id: activeAbility, payload: { type: 'squarePair', a: pickedFirst, b: square } });
        },
        onCancel: resetTargeting,
      };
    }
    if (kind === 'squares') {
      return {
        squares: position.abilityTargets!(activeAbility),
        selected: pickedMulti,
        arrows: [],
        onPick: (square) => {
          setPickedMulti((prev) =>
            prev.includes(square) ? prev.filter((s) => s !== square) : prev.length < 3 ? [...prev, square] : prev,
          );
        },
        onCancel: resetTargeting,
      };
    }
    if (kind === 'banEvasion') {
      const paths = banEvasionPaths(position.fen, currentPuzzle.color);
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
        const mids = [...new Set(paths.filter(([o]) => o === banOrigin).map(([, m]) => m))];
        return {
          squares: mids,
          selected: [banOrigin],
          arrows: [],
          onPick: (sq) => setBanMid(sq),
          onCancel: resetTargeting,
        };
      }
      const finals = [...new Set(paths.filter(([o, m]) => o === banOrigin && m === banMid).map(([, , f]) => f))];
      return {
        squares: finals,
        selected: [banOrigin, banMid],
        arrows: [[banOrigin, banMid]],
        onPick: (sq) =>
          attemptAction({ kind: 'ability', id: activeAbility, payload: { type: 'squares', squares: [banOrigin, banMid, sq] } }),
        onCancel: resetTargeting,
      };
    }
    return null;
  }, [activeAbility, pickedFirst, pickedMulti, banOrigin, banMid, position, currentPuzzle.color]);

  const activeFileMode = activeAbility && KIND_OF[activeAbility] === 'file';
  const formatStormTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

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
          <button class="ghost" type="button" onClick={() => navigate('/profilo')}>
            Profilo
          </button>
        </div>
      </header>

      <main class="play-page puzzle-page">
        <div class="play-tabs" role="tablist" aria-label="Modalità enigmi">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'daily'}
            class={mode === 'daily' ? 'play-tab is-on' : 'play-tab'}
            onClick={() => {
              setMode('daily');
              setStormRunning(false);
              setStormFinished(false);
              loadPuzzle(today);
              navigate('/enigma');
            }}
          >
            <img src="/icons/enigma.svg" alt="" width="18" height="18" />
            Enigma del Giorno
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'storm'}
            class={mode === 'storm' ? 'play-tab is-on' : 'play-tab'}
            onClick={() => {
              setMode('storm');
              setStormRunning(false);
              setStormFinished(false);
              navigate('/tempesta');
            }}
          >
            <img src="/icons/tempesta.svg" alt="" width="18" height="18" />
            Tempesta di Abilità (3 min)
          </button>
        </div>

        {mode === 'storm' && !stormRunning && !stormFinished ? (
          <section class="card storm-intro">
            <h2>Tempesta di Abilità</h2>
            <p class="sub">
              Hai <strong>3 minuti</strong> per risolvere il maggior numero possibile di enigmi con le carte dei Discepoli.
              Ogni errore toglie <strong>10 secondi</strong> e azzera la combo.
            </p>
            <p class="hint">
              Record personale: <strong>{profile.stormBest}</strong> punti
            </p>
            <button type="button" class="btn btn-primary" onClick={startStorm}>
              Avvia la Tempesta
            </button>
          </section>
        ) : mode === 'storm' && stormFinished ? (
          <section class="card storm-intro" data-testid="storm-summary">
            <h2>Tempo scaduto!</h2>
            <div class="kpi-row">
              <div class="kpi-tile">
                <span class="kpi-val">{stormScore}</span>
                <span class="kpi-lab">Punti</span>
              </div>
              <div class="kpi-tile">
                <span class="kpi-val">{stormMaxCombo}</span>
                <span class="kpi-lab">Combo max</span>
              </div>
              <div class="kpi-tile">
                <span class="kpi-val">{profile.stormBest}</span>
                <span class="kpi-lab">Record</span>
              </div>
            </div>
            <button type="button" class="btn btn-primary" onClick={startStorm}>
              Riprova subito
            </button>
          </section>
        ) : (
          <div class="puzzle-layout">
            <div class="puzzle-board-col">
              {mode === 'storm' ? (
                <div class="card storm-bar">
                  <span class={`storm-clock ${stormTimeLeft <= 20 ? 'is-low' : ''}`}>⏱ {formatStormTime(stormTimeLeft)}</span>
                  <span>Punti: <strong>{stormScore}</strong></span>
                  <span>Combo: <strong>×{stormCombo}</strong></span>
                  <span>Record: <strong>{profile.stormBest}</strong></span>
                </div>
              ) : (
                <div class="card puzzle-head">
                  <div>
                    <p class="puzzle-kicker">
                      {currentPuzzle.id === today.id ? `Enigma del ${dateKey}` : 'Archivio enigmi'} · {currentPuzzle.difficulty}
                    </p>
                    <h2 class="puzzle-title">{currentPuzzle.title}</h2>
                  </div>
                  <div class="puzzle-streak">
                    Serie: <strong>{profile.dailyStreak}</strong> · Risolti:{' '}
                    <strong>{profile.puzzlesSolved.length}/{PUZZLES.length}</strong>
                  </div>
                </div>
              )}

              <div class="board-wrap">
                <Board
                  fen={fen}
                  orientation={currentPuzzle.color}
                  turn={position.turn}
                  check={position.isCheck}
                  lastMove={null}
                  dests={status === 'playing' ? position.dests() : new Map()}
                  seat={status === 'playing' ? currentPuzzle.color : null}
                  interactive={status === 'playing'}
                  theme={theme}
                  pieceIdentities={identities}
                  targeting={targeting}
                  onMove={onBoardMove}
                />
              </div>
            </div>

            <aside class="puzzle-side">
              <div class="card">
                <p class="puzzle-prompt">{currentPuzzle.prompt}</p>
                {status === 'solved' ? (
                  <div class="banner is-win" data-testid="puzzle-solved">
                    Enigma risolto! Ottima trovata tattica.
                  </div>
                ) : status === 'wrong' ? (
                  <div class="banner is-warn" data-testid="puzzle-wrong">
                    {mode === 'storm' ? 'Mossa sbagliata (−10s)! Riprova.' : 'Non è la soluzione giusta, riprova!'}
                  </div>
                ) : null}

                <div class="puzzle-cards">
                  {currentPuzzle.hand.map((aid) => {
                    const mod = ABILITIES[aid];
                    const char = CHARACTERS[mod.characterId];
                    const base = baseAbilityId(aid);
                    const isActive = activeAbility === aid;
                    return (
                      <article class={`ability-card ${isActive ? 'is-active' : ''}`} key={aid}>
                        <div class="hand-card-top">
                          {char ? <img class="ability-portrait" src={characterArtUrl('white', char.role, char.pair)} alt="" width="52" height="52" /> : null}
                          <div>
                            <p class="ability-name">{NOME_ABILITA[aid]}</p>
                            <p class="ability-text">{mod.text}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          class="primary"
                          disabled={status === 'solved'}
                          data-ability={base}
                          onClick={() => startAbility(aid)}
                        >
                          {isActive ? 'Scegli sulla scacchiera…' : `Usa ${NOME_ABILITA[aid]}`}
                        </button>
                      </article>
                    );
                  })}
                </div>

                {activeFileMode ? (
                  <div class="row puzzle-picker">
                    <span class="hint">Scegli la colonna:</span>
                    {FILES.map((file) => (
                      <button
                        type="button"
                        key={file}
                        class="chip"
                        onClick={() => attemptAction({ kind: 'ability', id: activeAbility, payload: { type: 'file', file } })}
                      >
                        {file.toUpperCase()}
                      </button>
                    ))}
                  </div>
                ) : null}

                {activeAbility && KIND_OF[activeAbility] === 'squares' ? (
                  <div class="row puzzle-picker">
                    <button
                      type="button"
                      class="primary"
                      disabled={pickedMulti.length === 0}
                      onClick={() =>
                        attemptAction({ kind: 'ability', id: activeAbility, payload: { type: 'squares', squares: pickedMulti } })
                      }
                    >
                      Conferma ({pickedMulti.length})
                    </button>
                    <button type="button" class="ghost-button" onClick={resetTargeting}>
                      Annulla
                    </button>
                  </div>
                ) : null}

                {mode === 'daily' ? (
                  <div class="row" style="margin-top:12px">
                    <button type="button" class="ghost-button" onClick={() => setShowHint((h) => !h)}>
                      {showHint ? 'Nascondi indizio' : 'Indizio'}
                    </button>
                    <button type="button" class="ghost-button" onClick={() => loadPuzzle(currentPuzzle)}>
                      Riprova
                    </button>
                  </div>
                ) : null}

                {showHint && mode === 'daily' ? <p class="hint" style="margin-top:8px">{currentPuzzle.hint}</p> : null}
              </div>

              {mode === 'daily' ? (
                <div class="card puzzle-archive">
                  <h3>Archivio enigmi ({PUZZLES.length})</h3>
                  <div class="archive-list">
                    {PUZZLES.map((p, idx) => {
                      const done = profile.puzzlesSolved.includes(p.id);
                      return (
                        <button
                          type="button"
                          key={p.id}
                          class={`archive-item ${p.id === currentPuzzle.id ? 'is-on' : ''} ${done ? 'is-done' : ''}`}
                          onClick={() => loadPuzzle(p)}
                        >
                          <span>#{idx + 1} {p.title}</span>
                          <span>{done ? '✓' : p.difficulty}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </aside>
          </div>
        )}
      </main>
    </div>
  );
};
