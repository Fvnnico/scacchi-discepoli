import { useEffect, useRef, useState } from 'preact/hooks';
import type { Played, Position } from '../shared/variant.ts';
import { analyzeGameLocal, cpToWhiteShare, formatEval, type GameRecapData, type MomentKind } from './review.ts';
import { nomeColore } from './texts.ts';

interface Props {
  gameId: string;
  positions: readonly Position[];
  moves: readonly string[];
  plays: readonly Played[];
  currentPly?: number;
  onJumpToPly: (ply: number) => void;
}

const BADGE_LABEL: Record<MomentKind, string> = {
  brilliant: '‼ Brillante',
  'decisive-card': '★ Carta chiave',
  best: '✓ Migliore',
  blunder: '?? Errore',
};

export const RecapPanel = ({ gameId, positions, moves, plays, currentPly, onJumpToPly }: Props) => {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [data, setData] = useState<GameRecapData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setData(null);
    setBusy(false);
    setProgress(null);
    setError(null);
    return () => {
      abortRef.current?.abort();
    };
  }, [gameId]);

  const start = async () => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setBusy(true);
    setError(null);
    setProgress({ done: 0, total: positions.length });
    try {
      const res = await analyzeGameLocal(positions, moves, plays, ctrl.signal, (done, total) => {
        if (!ctrl.signal.aborted) setProgress({ done, total });
      });
      if (!ctrl.signal.aborted) setData(res);
    } catch {
      if (!ctrl.signal.aborted) setError('Analisi non disponibile su questo dispositivo.');
    } finally {
      if (!ctrl.signal.aborted) setBusy(false);
    }
  };

  if (moves.length === 0) return null;

  const activePly = currentPly ?? moves.length;
  const activeCp = data ? (data.whiteCp[Math.min(activePly, data.whiteCp.length - 1)] ?? null) : null;
  const whitePct = Math.round(cpToWhiteShare(activeCp) * 100);

  return (
    <section class="recap-box" data-testid="recap-panel">
      <div class="recap-head">
        <span class="label">Momenti salienti (Stockfish locale)</span>
        {!data && !busy ? (
          <button type="button" class="ghost-button" onClick={start} data-testid="recap-start">
            Analizza partita
          </button>
        ) : null}
      </div>

      {busy && progress ? (
        <p class="hint">
          Analisi in corso ({progress.done}/{progress.total} posizioni)…
        </p>
      ) : null}

      {error ? <p class="error">{error}</p> : null}

      {data ? (
        <>
          <div class="eval-bar-wrap" aria-label={`Valutazione alla mossa ${Math.ceil(activePly / 2)}: ${formatEval(activeCp)}`}>
            <div class="eval-bar-track">
              <div class="eval-bar-white" style={`width:${whitePct}%`} />
            </div>
            <span class="eval-score">{formatEval(activeCp)}</span>
          </div>

          {data.whiteCp.length > 1 ? (
            <div class="eval-chart" role="group" aria-label="Grafico valutazione mossa per mossa">
              {data.whiteCp.map((cp, ply) => {
                const share = cpToWhiteShare(cp);
                const active = ply === activePly;
                return (
                  <button
                    key={ply}
                    type="button"
                    class={`eval-col ${active ? 'is-active' : ''}`}
                    title={ply === 0 ? `Inizio (${formatEval(cp)})` : `Mossa ${Math.ceil(ply / 2)} (${formatEval(cp)})`}
                    aria-label={ply === 0 ? `Posizione iniziale, ${formatEval(cp)}` : `Semimossa ${ply}, ${formatEval(cp)}`}
                    onClick={() => onJumpToPly(ply)}
                  >
                    <span class="eval-col-white" style={`height:${Math.round(share * 100)}%`} />
                  </button>
                );
              })}
            </div>
          ) : null}

          {data.moments.length === 0 ? (
            <p class="hint">Partita equilibrata: nessun grosso scossone rilevato.</p>
          ) : (
            <ul class="recap-list">
              {data.moments.map((m, i) => (
                <li key={`${m.kind}-${m.ply}-${i}`} class={`recap-item is-${m.kind}`}>
                  <div>
                    <span class={`recap-tag is-${m.kind}`}>{BADGE_LABEL[m.kind]}</span>{' '}
                    <strong>{m.label}</strong>
                    <span class="hint">
                      {' '}· mossa {Math.ceil(m.ply / 2)} ({nomeColore(m.color)}) — {m.detail}
                    </span>
                  </div>
                  <button type="button" class="ghost-button" onClick={() => onJumpToPly(m.ply)}>
                    Rivedi
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : null}
    </section>
  );
};
