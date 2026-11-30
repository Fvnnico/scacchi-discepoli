import { useEffect, useRef, useState } from 'preact/hooks';
import type { GameView } from '../shared/protocol.ts';
import type { Color, Position } from '../shared/variant.ts';
import {
  analyzeGamePositions,
  type GameRecapSummary,
  type RecapMoment,
} from './bot/review.ts';
import { nomeColore } from './texts.ts';

interface RecapPanelProps {
  view: GameView;
  positions: readonly Position[];
  onReview: (plyIndex: number) => void;
}

const MomentRow = ({
  moment,
  playerName,
  onReview,
}: {
  moment: RecapMoment;
  playerName: string;
  onReview: (plyIndex: number) => void;
}) => (
  <div class={`recap-moment is-${moment.kind}`}>
    <span class={`recap-badge is-${moment.kind}`}>{moment.badge}</span>
    <div class="recap-moment-copy">
      <p class="recap-moment-title">{moment.title}</p>
      <p class="hint">
        {playerName} · {moment.detail}
      </p>
    </div>
    <button
      type="button"
      class="ghost-button recap-review-btn"
      onClick={() => onReview(moment.plyIndex)}
    >
      Rivedi
    </button>
  </div>
);

export const RecapPanel = ({ view, positions, onReview }: RecapPanelProps) => {
  const [status, setStatus] = useState<'idle' | 'running' | 'done' | 'error'>('idle');
  const [progress, setProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 });
  const [summary, setSummary] = useState<GameRecapSummary | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, [view.id]);

  const startAnalysis = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setStatus('running');
    setProgress({ done: 0, total: view.sans.length });
    try {
      const result = await analyzeGamePositions({
        positions,
        sans: view.sans,
        labels: view.labels,
        winner: view.result?.winner ?? null,
        signal: controller.signal,
        onProgress: (done, total) => setProgress({ done, total }),
      });
      if (controller.signal.aborted) return;
      setSummary(result);
      setStatus('done');
    } catch {
      if (!controller.signal.aborted) setStatus('error');
    }
  };

  const nameOf = (c: Color): string => view.seats[c]?.name ?? nomeColore(c);
  const pct = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <section class="card recap-panel" aria-label="Momenti salienti della partita" data-testid="recap-panel">
      <div class="recap-head">
        <span class="label">Momenti salienti</span>
        {status === 'idle' ? (
          <button
            type="button"
            class="primary recap-start-btn"
            onClick={startAnalysis}
            disabled={view.sans.length === 0}
          >
            Analizza partita
          </button>
        ) : status === 'running' ? (
          <button
            type="button"
            class="ghost-button"
            onClick={() => {
              abortRef.current?.abort();
              setStatus('idle');
            }}
          >
            Ferma
          </button>
        ) : null}
      </div>

      {status === 'idle' ? (
        <p class="hint">
          {view.sans.length === 0
            ? 'Nessuna mossa da analizzare.'
            : 'Usa Stockfish locale per trovare mosse ‼ Brillanti, carte decisive ed errori principali.'}
        </p>
      ) : null}

      {status === 'running' ? (
        <div class="recap-progress" role="status">
          <p class="hint">
            Analisi locale in corso… ({progress.done}/{progress.total} mosse)
          </p>
          <div class="ability-bar-track" aria-hidden="true">
            <div class="ability-bar-fill" style={{ width: `${pct}%` }} />
          </div>
        </div>
      ) : null}

      {status === 'error' ? (
        <p class="hint">Impossibile avviare Stockfish in questo browser.</p>
      ) : null}

      {status === 'done' && summary ? (
        <div class="recap-list">
          {summary.brilliant ? (
            <MomentRow moment={summary.brilliant} playerName={nameOf(summary.brilliant.mover)} onReview={onReview} />
          ) : null}
          {summary.decisiveAbility ? (
            <MomentRow
              moment={summary.decisiveAbility}
              playerName={nameOf(summary.decisiveAbility.mover)}
              onReview={onReview}
            />
          ) : null}
          {(['white', 'black'] as const).map((color) => {
            const pair = summary.byColor[color];
            return (
              <div class="recap-color-group" key={color}>
                {pair.best ? (
                  <MomentRow moment={pair.best} playerName={nameOf(color)} onReview={onReview} />
                ) : null}
                {pair.blunder ? (
                  <MomentRow moment={pair.blunder} playerName={nameOf(color)} onReview={onReview} />
                ) : null}
              </div>
            );
          })}
          {!summary.brilliant &&
          !summary.decisiveAbility &&
          !summary.byColor.white.best &&
          !summary.byColor.black.best ? (
            <p class="hint">Partita equilibrata, nessun momento saliente rilevato.</p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
};
