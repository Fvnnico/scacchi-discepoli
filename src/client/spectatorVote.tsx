import type { GameView } from '../shared/protocol.ts';
import type { Color } from '../shared/variant.ts';

interface Props {
  view: GameView;
  onVote: (pick: Color) => void;
}

export const SpectatorVoteBar = ({ view, onVote }: Props) => {
  const preds = view.predictions ?? { white: 0, black: 0 };
  const total = preds.white + preds.black;

  // A fine partita mostra il riepilogo a tutti (giocatori e spettatori) se almeno uno spettatore ha votato
  if (view.status === 'ended') {
    if (total === 0) return null;
    const whiteLabel = view.variant === 'discepoli' ? 'Impero' : 'Bianco';
    const blackLabel = view.variant === 'discepoli' ? 'CGI' : 'Nero';
    const fav: Color = preds.white >= preds.black ? 'white' : 'black';
    const favCount = fav === 'white' ? preds.white : preds.black;
    const favLabel = fav === 'white' ? whiteLabel : blackLabel;
    const plural = favCount === 1 ? 'aveva' : 'avevano';
    const verdict =
      view.result?.winner === null
        ? 'è finita patta!'
        : view.result?.winner === fav
          ? `${plural} ragione!`
          : `ci ${plural} sperato!`;
    return (
      <div class="card spectator-summary" data-testid="spectator-summary">
        <strong>Tifo del pubblico:</strong> {favCount} spettator{favCount === 1 ? 'e' : 'i'} su {total} tifav
        {favCount === 1 ? 'a' : 'ano'} <strong>{favLabel}</strong> — {verdict}
      </div>
    );
  }

  // In partita/bozza: solo per gli spettatori
  if (view.you !== null) return null;

  const whiteName = view.variant === 'discepoli' ? 'Impero (Bianco)' : 'Bianco';
  const blackName = view.variant === 'discepoli' ? 'CGI (Nero)' : 'Nero';

  return (
    <div class="card spectator-vote" data-testid="spectator-vote">
      <span class="label">Per chi tifi?</span>
      <div class="spectator-vote-buttons">
        <button
          type="button"
          class={`chip ${preds.mine === 'white' ? 'is-on' : ''}`}
          aria-pressed={preds.mine === 'white'}
          onClick={() => onVote('white')}
          data-vote="white"
        >
          {whiteName} ({preds.white})
        </button>
        <button
          type="button"
          class={`chip ${preds.mine === 'black' ? 'is-on' : ''}`}
          aria-pressed={preds.mine === 'black'}
          onClick={() => onVote('black')}
          data-vote="black"
        >
          {blackName} ({preds.black})
        </button>
      </div>
    </div>
  );
};
