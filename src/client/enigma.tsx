import type { Role } from 'chessops/types';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { banEvasionPaths } from '../shared/abilities/ban-evasion.ts';
import type { AbilityId, AbilityPayload, Action } from '../shared/discepoli-types.ts';
import {
  PUZZLES,
  STORM_POOL,
  createPuzzlePosition,
  evaluatePuzzleAction,
  getDailyPuzzle,
  localDateKey,
  type Puzzle,
} from '../shared/puzzles.ts';
import { getTheme } from '../shared/themes.ts';
import { navigate } from './app.tsx';
import { Board, type BoardTargeting } from './board.tsx';
import { CodexButton } from './codex.tsx';
import { SoundPlayer } from './sound.ts';
import {
  getAudioMuted,
  getAudioVolume,
  getEnigmaProgress,
  getTempestaMaxCombo,
  getTempestaRecord,
  recordEnigmaSolved,
  saveTempestaResult,
} from './storage.ts';
import { NOME_ABILITA, NOME_RUOLO } from './texts.ts';
import { ThemePicker } from './themePicker.tsx';

type Mode = 'enigma' | 'tempesta';
type StormPhase = 'idle' | 'running' | 'done';

const STORM_DURATION_SEC = 180;
const STORM_PENALTY_SEC = 10;

const SOUND_OK = [
  { freq: 523.25, duration: 0.09, type: 'triangle' as const, gain: 0.22 },
  { freq: 659.25, delay: 0.07, duration: 0.12, type: 'triangle' as const, gain: 0.24 },
  { freq: 783.99, delay: 0.14, duration: 0.18, type: 'sine' as const, gain: 0.22 },
];

const SOUND_ERR = [
  { freq: 240, endFreq: 160, duration: 0.18, type: 'sawtooth' as const, gain: 0.16 },
];

const formatTimer = (sec: number): string => {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
};

const shufflePool = (items: readonly Puzzle[]): Puzzle[] => {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
};

interface ActiveCardState {
  id: AbilityId;
  selected: string[];
  role?: Role;
}

const usePuzzleSound = () => {
  const ref = useRef<SoundPlayer | null>(null);
  if (!ref.current) {
    const p = new SoundPlayer();
    p.muted = getAudioMuted();
    p.volume = getAudioVolume();
    ref.current = p;
  }
  return ref.current;
};

const DIFF_LABEL: Record<Puzzle['difficulty'], string> = {
  facile: 'Facile',
  medio: 'Medio',
  difficile: 'Difficile',
};

export const EnigmaPage = ({ initialMode }: { initialMode?: Mode }) => {
  const params = new URLSearchParams(location.search);
  const startMode: Mode = initialMode ?? (params.get('modo') === 'tempesta' ? 'tempesta' : 'enigma');

  const [mode, setMode] = useState<Mode>(startMode);
  const todayKey = useMemo(() => localDateKey(), []);
  const dailyPuzzle = useMemo(() => getDailyPuzzle(todayKey), [todayKey]);

  // Stato Enigma del Giorno / Archivio
  const [currentPuzzle, setCurrentPuzzle] = useState<Puzzle>(dailyPuzzle);
  const [progress, setProgress] = useState(() => getEnigmaProgress());
  const [showHint, setShowHint] = useState(false);

  // Stato Tempesta di Abilità
  const [stormPhase, setStormPhase] = useState<StormPhase>('idle');
  const [stormQueue, setStormQueue] = useState<Puzzle[]>(() => shufflePool(STORM_POOL));
  const [stormIdx, setStormIdx] = useState(0);
  const [stormTime, setStormTime] = useState(STORM_DURATION_SEC);
  const [stormScore, setStormScore] = useState(0);
  const [stormCombo, setStormCombo] = useState(0);
  const [stormMaxCombo, setStormMaxCombo] = useState(0);
  const [stormRecord, setStormRecord] = useState(() => getTempestaRecord());
  const [stormBestCombo, setStormBestCombo] = useState(() => getTempestaMaxCombo());
  const [stormNewRecord, setStormNewRecord] = useState(false);

  // Stato board condiviso
  const [displayFen, setDisplayFen] = useState<string | null>(null);
  const [activeCard, setActiveCard] = useState<ActiveCardState | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const sound = usePuzzleSound();
  const theme = useMemo(() => getTheme('discepoli'), []);

  const activePuzzle: Puzzle = mode === 'tempesta' ? stormQueue[stormIdx % stormQueue.length]! : currentPuzzle;
  const pos = useMemo(() => createPuzzlePosition(activePuzzle), [activePuzzle]);
  const fen = displayFen ?? activePuzzle.fen;

  // Sincronizza cambio rotta / tab
  const switchMode = (next: Mode) => {
    setMode(next);
    setActiveCard(null);
    setFeedback(null);
    setDisplayFen(null);
    setShowHint(false);
    const targetPath = next === 'tempesta' ? '/tempesta' : '/enigma';
    if (location.pathname !== targetPath) {
      history.replaceState({}, '', targetPath);
    }
  };

  // Timer Tempesta
  useEffect(() => {
    if (mode !== 'tempesta' || stormPhase !== 'running') return;
    const id = window.setInterval(() => {
      setStormTime((t) => {
        if (t <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [mode, stormPhase]);

  // Chiusura Tempesta allo scadere del tempo
  useEffect(() => {
    if (mode === 'tempesta' && stormPhase === 'running' && stormTime <= 0) {
      const saved = saveTempestaResult(stormScore, stormMaxCombo);
      setStormRecord(saved.record);
      setStormBestCombo(saved.bestCombo);
      setStormNewRecord(saved.isNewRecord);
      setStormPhase('done');
      setActiveCard(null);
    }
  }, [mode, stormPhase, stormTime, stormScore, stormMaxCombo]);

  const startStorm = () => {
    sound.unlock();
    setStormQueue(shufflePool(STORM_POOL));
    setStormIdx(0);
    setStormTime(STORM_DURATION_SEC);
    setStormScore(0);
    setStormCombo(0);
    setStormMaxCombo(0);
    setStormNewRecord(false);
    setDisplayFen(null);
    setActiveCard(null);
    setFeedback(null);
    setStormPhase('running');
  };

  const finishStormNow = () => {
    const saved = saveTempestaResult(stormScore, stormMaxCombo);
    setStormRecord(saved.record);
    setStormBestCombo(saved.bestCombo);
    setStormNewRecord(saved.isNewRecord);
    setStormPhase('done');
    setActiveCard(null);
  };

  const selectArchivePuzzle = (puzzle: Puzzle) => {
    setCurrentPuzzle(puzzle);
    setDisplayFen(null);
    setActiveCard(null);
    setFeedback(null);
    setShowHint(false);
  };

  const retryCurrent = () => {
    setDisplayFen(null);
    setActiveCard(null);
    setFeedback(null);
  };

  const submitAction = (action: Action) => {
    sound.unlock();
    const res = evaluatePuzzleAction(activePuzzle, action);
    setActiveCard(null);

    if (res.ok) {
      sound.play(SOUND_OK);
      if (res.nextFen) setDisplayFen(res.nextFen);
      if (mode === 'enigma') {
        const isDaily = activePuzzle.id === dailyPuzzle.id;
        setProgress(recordEnigmaSolved(activePuzzle.id, isDaily ? todayKey : undefined));
        setFeedback({ kind: 'ok', text: 'Scacco matto! Enigma risolto.' });
      } else {
        const nextScore = stormScore + 1;
        const nextCombo = stormCombo + 1;
        setStormScore(nextScore);
        setStormCombo(nextCombo);
        setStormMaxCombo((m) => Math.max(m, nextCombo));
        setFeedback({ kind: 'ok', text: `+1 · Combo x${nextCombo}` });
        window.setTimeout(() => {
          setStormIdx((i) => i + 1);
          setDisplayFen(null);
          setFeedback(null);
        }, 420);
      }
      return;
    }

    sound.play(SOUND_ERR);
    if (mode === 'enigma') {
      setFeedback({
        kind: 'err',
        text: res.legal ? 'Non è matto! Riprova un’altra carta o bersaglio.' : 'Azione non valida in questa posizione.',
      });
    } else {
      setStormCombo(0);
      setStormTime((t) => Math.max(0, t - STORM_PENALTY_SEC));
      setFeedback({ kind: 'err', text: `Errore! −${STORM_PENALTY_SEC}s · Combo azzerata` });
    }
  };

  const onBoardMove = (from: string, to: string) => {
    if (mode === 'tempesta' && stormPhase !== 'running') return;
    if (displayFen) return;
    const uci = pos.promotes(from, to) ? `${from}${to}q` : `${from}${to}`;
    submitAction({ kind: 'move', uci });
  };

  const onCardClick = (id: AbilityId) => {
    if (mode === 'tempesta' && stormPhase !== 'running') return;
    if (displayFen) return;
    if (activeCard?.id === id) {
      setActiveCard(null);
      return;
    }
    if (id === 'fuori-dai-piedi' || id === 'comunicato-in-maiuscolo') {
      submitAction({ kind: 'ability', id, payload: { type: 'none' } });
      return;
    }
    const defaultRole: Role | undefined =
      id === 'ronin' ? (activePuzzle.capturedOwn?.[0] ?? 'rook') : undefined;
    setActiveCard({ id, selected: [], role: defaultRole });
  };

  const banPaths = useMemo(
    () => (activeCard?.id === 'ban-evasion' ? banEvasionPaths(activePuzzle.fen, activePuzzle.color) : []),
    [activeCard?.id, activePuzzle.fen, activePuzzle.color],
  );

  // Costruzione del BoardTargeting per la carta attiva
  const targeting: BoardTargeting | null = useMemo(() => {
    if (!activeCard) return null;
    const { id, selected } = activeCard;
    const rawTargets = pos.abilityTargets ? pos.abilityTargets(id) : [];

    if (id === 'manda-la-mappa' || id === 'al-patibolo') {
      return {
        squares: rawTargets,
        selected: [],
        arrows: [],
        onPick: (square) => submitAction({ kind: 'ability', id, payload: { type: 'square', square } }),
        onCancel: () => setActiveCard(null),
      };
    }

    if (id === 'purga-purga') {
      const fileSquares = rawTargets.flatMap((file) =>
        ['1', '2', '3', '4', '5', '6', '7', '8'].map((r) => `${file}${r}`),
      );
      return {
        squares: fileSquares,
        selected: [],
        arrows: [],
        onPick: (square) => submitAction({ kind: 'ability', id, payload: { type: 'file', file: square[0]! } }),
        onCancel: () => setActiveCard(null),
      };
    }

    if (id === 'governo-fantoccio') {
      return {
        squares: rawTargets,
        selected,
        arrows: [],
        onPick: (square) => {
          if (selected.length === 0) {
            setActiveCard({ id, selected: [square] });
          } else if (selected[0] === square) {
            setActiveCard({ id, selected: [] });
          } else {
            submitAction({ kind: 'ability', id, payload: { type: 'squarePair', a: selected[0]!, b: square } });
          }
        },
        onCancel: () => setActiveCard(null),
      };
    }

    if (id === 'rivolta') {
      return {
        squares: rawTargets,
        selected,
        arrows: [],
        onPick: (square) => {
          const exists = selected.includes(square);
          const next = exists ? selected.filter((s) => s !== square) : selected.length < 3 ? [...selected, square] : selected;
          setActiveCard({ id, selected: next });
        },
        onCancel: () => setActiveCard(null),
      };
    }

    if (id === 'ronin') {
      const role = activeCard.role ?? 'rook';
      return {
        squares: rawTargets,
        selected: [],
        arrows: [],
        onPick: (square) => submitAction({ kind: 'ability', id, payload: { type: 'roleAndSquare', role, square } }),
        onCancel: () => setActiveCard(null),
      };
    }

    if (id === 'ban-evasion') {
      const matching = banPaths.filter((p) => selected.every((s, idx) => p[idx] === s));
      const step = selected.length;
      const nextSquares = [...new Set(matching.map((p) => p[step]).filter((x): x is string => !!x))];
      const arrows: [string, string][] = [];
      for (let i = 0; i < selected.length - 1; i += 1) {
        arrows.push([selected[i]!, selected[i + 1]!]);
      }
      return {
        squares: nextSquares,
        selected,
        arrows,
        onPick: (square) => {
          const next = [...selected, square];
          if (next.length === 3) {
            submitAction({ kind: 'ability', id, payload: { type: 'squares', squares: next } });
          } else {
            setActiveCard({ id, selected: next });
          }
        },
        onCancel: () => setActiveCard(null),
      };
    }

    return null;
  }, [activeCard, pos, banPaths]);

  const confirmRivolta = () => {
    if (!activeCard || activeCard.id !== 'rivolta' || activeCard.selected.length === 0) return;
    submitAction({ kind: 'ability', id: 'rivolta', payload: { type: 'squares', squares: activeCard.selected } });
  };

  const isDaily = currentPuzzle.id === dailyPuzzle.id;
  const solvedSet = useMemo(() => new Set(progress.solvedIds), [progress.solvedIds]);
  const boardInteractive = !displayFen && (mode === 'enigma' || stormPhase === 'running');

  return (
    <div class="page">
      <header class="topbar">
        <button class="wordmark-btn" onClick={() => navigate('/')}>
          Scacchi dei <span class="accent">Discepoli</span>
        </button>
        <div class="topbar-actions">
          <ThemePicker />
          <CodexButton />
          <button class="ghost" onClick={() => navigate('/gioca')}>
            Gioca
          </button>
        </div>
      </header>

      <main class="enigma-main">
        <div class="enigma-tabs" role="tablist" aria-label="Modalità enigmi">
          <button
            role="tab"
            aria-selected={mode === 'enigma'}
            class={mode === 'enigma' ? 'enigma-tab is-on' : 'enigma-tab'}
            onClick={() => switchMode('enigma')}
          >
            Enigma del Giorno
          </button>
          <button
            role="tab"
            aria-selected={mode === 'tempesta'}
            class={mode === 'tempesta' ? 'enigma-tab is-on' : 'enigma-tab'}
            onClick={() => switchMode('tempesta')}
          >
            Tempesta di Abilità
          </button>
        </div>

        {mode === 'tempesta' && stormPhase === 'idle' ? (
          <section class="card storm-hero">
            <h1 class="enigma-title">Tempesta di Abilità</h1>
            <p class="sub">
              3 minuti a raffica di matti in 1 con le carte dei Discepoli. Ogni matto vale <b>+1 punto</b> e fa
              salire la combo; ogni errore toglie <b>10 secondi</b> e azzera la combo.
            </p>
            <div class="storm-stats-row">
              <div class="storm-stat">
                <span class="storm-stat-label">Record personale</span>
                <strong class="storm-stat-val" data-testid="storm-record">{stormRecord}</strong>
              </div>
              <div class="storm-stat">
                <span class="storm-stat-label">Combo massima</span>
                <strong class="storm-stat-val">x{stormBestCombo}</strong>
              </div>
              <div class="storm-stat">
                <span class="storm-stat-label">Sfide nel mazzo</span>
                <strong class="storm-stat-val">{STORM_POOL.length}</strong>
              </div>
            </div>
            <div class="cta-row">
              <button class="btn btn-primary" data-testid="storm-start" onClick={startStorm}>
                Inizia Tempesta (3:00)
              </button>
            </div>
          </section>
        ) : mode === 'tempesta' && stormPhase === 'done' ? (
          <section class="card storm-hero" data-testid="storm-summary">
            <h1 class="enigma-title">Tempo scaduto!</h1>
            {stormNewRecord && <span class="badge-new-record">Nuovo record personale!</span>}
            <div class="storm-stats-row">
              <div class="storm-stat">
                <span class="storm-stat-label">Punteggio</span>
                <strong class="storm-stat-val">{stormScore}</strong>
              </div>
              <div class="storm-stat">
                <span class="storm-stat-label">Record</span>
                <strong class="storm-stat-val">{stormRecord}</strong>
              </div>
              <div class="storm-stat">
                <span class="storm-stat-label">Combo max</span>
                <strong class="storm-stat-val">x{stormMaxCombo}</strong>
              </div>
            </div>
            <div class="cta-row">
              <button class="btn btn-primary" onClick={startStorm}>
                Riprova subito
              </button>
              <button class="btn btn-dark" onClick={() => switchMode('enigma')}>
                Vai all’Enigma del Giorno
              </button>
            </div>
          </section>
        ) : (
          <section class="enigma-layout">
            <div class="enigma-board-col">
              <Board
                fen={fen}
                orientation={activePuzzle.color}
                turn={activePuzzle.color}
                check={pos.isCheck}
                lastMove={null}
                dests={pos.dests()}
                seat={activePuzzle.color}
                interactive={boardInteractive}
                theme={theme}
                targeting={targeting}
                onMove={onBoardMove}
              />
            </div>

            <aside class="enigma-panel card">
              {mode === 'tempesta' ? (
                <div class="storm-hud" data-testid="storm-hud">
                  <div class="storm-timer" data-testid="storm-timer">{formatTimer(stormTime)}</div>
                  <div class="storm-hud-metrics">
                    <span data-testid="storm-score">Punti: <b>{stormScore}</b></span>
                    <span data-testid="storm-combo">Combo: <b>x{stormCombo}</b></span>
                  </div>
                  <button class="ghost small" onClick={finishStormNow}>Termina</button>
                </div>
              ) : (
                <div class="enigma-meta-row">
                  <span class="enigma-badge">
                    {isDaily ? `Enigma del Giorno · ${todayKey}` : `Archivio · ${activePuzzle.id}`}
                  </span>
                  <span class={`enigma-diff diff-${activePuzzle.difficulty}`}>
                    {DIFF_LABEL[activePuzzle.difficulty]}
                  </span>
                </div>
              )}

              <h1 class="enigma-title" data-testid="enigma-title">{activePuzzle.title}</h1>
              <p class="enigma-prompt" data-testid="enigma-prompt">{activePuzzle.prompt}</p>

              <div class="enigma-cards">
                <span class="label">Carte in mano</span>
                <div class="enigma-hand">
                  {activePuzzle.hand.map((id, idx) => {
                    const isActive = activeCard?.id === id;
                    return (
                      <button
                        key={`${id}-${idx}`}
                        type="button"
                        data-testid={`puzzle-card-${id}`}
                        class={isActive ? 'enigma-card-btn is-active' : 'enigma-card-btn'}
                        disabled={!boardInteractive}
                        onClick={() => onCardClick(id)}
                      >
                        <span class="enigma-card-name">{NOME_ABILITA[id] ?? id}</span>
                        <span class="enigma-card-sub">
                          {isActive ? 'Scegli sulla scacchiera' : 'Usa carta'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {activeCard?.id === 'rivolta' && (
                <div class="enigma-subbar">
                  <span>Selezionati: {activeCard.selected.length}/3 pedoni</span>
                  <button
                    class="btn btn-primary small"
                    disabled={activeCard.selected.length === 0}
                    onClick={confirmRivolta}
                  >
                    Conferma Rivolta
                  </button>
                </div>
              )}

              {activeCard?.id === 'ronin' && activePuzzle.capturedOwn && activePuzzle.capturedOwn.length > 1 && (
                <div class="enigma-subbar">
                  {activePuzzle.capturedOwn.map((role) => (
                    <button
                      key={role}
                      type="button"
                      class={activeCard.role === role ? 'chip is-on' : 'chip'}
                      onClick={() => setActiveCard({ ...activeCard, role })}
                    >
                      {NOME_RUOLO[role] ?? role}
                    </button>
                  ))}
                </div>
              )}

              {activeCard?.id === 'ban-evasion' && (
                <p class="enigma-guide">
                  {activeCard.selected.length === 0
                    ? '1/3: clicca il Cavallo da muovere.'
                    : activeCard.selected.length === 1
                      ? '2/3: scegli la prima casa di salto.'
                      : '3/3: scegli la casa finale del doppio salto.'}
                </p>
              )}

              {feedback && (
                <div
                  class={feedback.kind === 'ok' ? 'enigma-feedback is-ok' : 'enigma-feedback is-err'}
                  data-testid="enigma-feedback"
                  role="status"
                >
                  {feedback.text}
                </div>
              )}

              {mode === 'enigma' && (
                <div class="enigma-actions">
                  <button type="button" class="ghost" onClick={() => setShowHint((v) => !v)}>
                    {showHint ? 'Nascondi suggerimento' : 'Suggerimento'}
                  </button>
                  <button type="button" class="ghost" onClick={retryCurrent}>
                    Riprova
                  </button>
                  {!isDaily && (
                    <button type="button" class="ghost" onClick={() => selectArchivePuzzle(dailyPuzzle)}>
                      Torna a oggi
                    </button>
                  )}
                </div>
              )}

              {mode === 'enigma' && showHint && <p class="enigma-hint">{activePuzzle.hint}</p>}

              {mode === 'enigma' && (
                <div class="enigma-progress-bar">
                  <span>Risolti: <b>{progress.enigmaRisolti}/{PUZZLES.length}</b></span>
                  <span>Serie giornaliera: <b>{progress.streak} {progress.streak === 1 ? 'giorno' : 'giorni'}</b></span>
                </div>
              )}
            </aside>
          </section>
        )}

        {mode === 'enigma' && (
          <section class="enigma-archive">
            <h2 class="section-title">Archivio enigmi ({PUZZLES.length})</h2>
            <div class="enigma-archive-grid">
              {PUZZLES.map((p, idx) => {
                const done = solvedSet.has(p.id);
                const selected = p.id === currentPuzzle.id;
                const daily = p.id === dailyPuzzle.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    data-testid={`archive-${p.id}`}
                    class={`archive-item${selected ? ' is-selected' : ''}${done ? ' is-done' : ''}`}
                    onClick={() => selectArchivePuzzle(p)}
                  >
                    <span class="archive-num">#{idx + 1}{daily ? ' · Oggi' : ''}</span>
                    <strong class="archive-title">{p.title}</strong>
                    <span class="archive-meta">
                      {NOME_ABILITA[p.ability] ?? p.ability} · {done ? 'Risolto ✓' : DIFF_LABEL[p.difficulty]}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </div>
  );
};
