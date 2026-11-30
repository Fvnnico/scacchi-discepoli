import { ABILITIES } from '../shared/abilities/index.ts';
import { CHARACTERS } from '../shared/characters/index.ts';
import type { AbilityId } from '../shared/discepoli-types.ts';
import type { Color } from '../shared/variant.ts';
import { characterArtUrl } from './pieceIdentity.ts';
import { NOME_ABILITA } from './texts.ts';

export type AbilityCardStato = 'waiting' | 'ready' | 'active';

interface Props {
  aid: AbilityId;
  color: Color;
  stato?: AbilityCardStato;
  eco?: boolean;
  dupCount?: number;
  previewText?: string;
  buttonLabel: string;
  buttonDisabled?: boolean;
  onUse: () => void;
  style?: Record<string, string>;
  testId?: string;
}

/** Carta abilità "vera", con ritratto del personaggio: usata sia in partita (game.tsx) sia negli enigmi (puzzles.tsx). */
export const AbilityCardView = ({
  aid,
  color,
  stato = 'waiting',
  eco = false,
  dupCount,
  previewText,
  buttonLabel,
  buttonDisabled = false,
  onUse,
  style,
  testId,
}: Props) => {
  const modulo = ABILITIES[aid];
  const personaggio = CHARACTERS[modulo.characterId];
  const nomePersonaggio = personaggio?.nameByColor?.[color] ?? personaggio?.name ?? modulo.characterId;

  return (
    <article
      class={`ability-card hand-card is-${stato} ${eco ? 'is-eco' : ''}`}
      style={style}
      data-testid={testId}
    >
      {eco ? <span class="eco-badge">Eco</span> : null}
      {dupCount && dupCount > 1 ? <span class="dup-badge">×{dupCount}</span> : null}
      <div class="hand-card-top">
        {personaggio ? (
          <div class="ability-card-portrait">
            <img src={characterArtUrl(color, personaggio.role, personaggio.pair)} alt={nomePersonaggio} />
          </div>
        ) : null}
        <p class="ability-card-name">{nomePersonaggio}</p>
        <p class="hand-card-ability">{NOME_ABILITA[aid]}</p>
      </div>
      <div class="hand-card-body">
        {previewText ? <span class="preview-pill">{previewText}</span> : null}
        <p class="ability-card-desc">{modulo.text}</p>
      </div>
      <button class="use-btn" type="button" disabled={buttonDisabled} onClick={onUse}>
        {buttonLabel}
      </button>
    </article>
  );
};
