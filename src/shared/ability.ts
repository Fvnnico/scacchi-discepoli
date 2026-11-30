import type { Board } from 'chessops/board';
import type { AbilityId, AbilityPayload, DiscepoliExtraState } from './discepoli-types.ts';
import type { Color } from './variant.ts';

/** Vista sola-lettura usata per calcolare i bersagli e validare la scelta. */
export interface AbilityQueryContext {
  board: Board;
  extra: DiscepoliExtraState;
  color: Color;
}

/** Vista mutabile passata ad apply(): il modulo muta la board e lo stato extra di una copia. */
export interface AbilityApplyContext {
  board: Board;
  extra: DiscepoliExtraState;
  color: Color;
}

/** Forma del bersaglio richiesto da un'abilità (fonte unica di verità per UI, enigmi e bot). */
export type AbilityPayloadKind =
  | 'none'
  | 'file'
  | 'square'
  | 'squares'
  | 'squarePair'
  | 'roleAndSquare'
  | 'banEvasion';

/**
 * Un'abilità: un file, una entry nel registro ABILITIES. Non deve mai importare
 * codice del motore, solo questo contratto, board e geometry.
 */
export interface AbilityModule {
  readonly id: AbilityId;
  readonly characterId: string;
  readonly text: string;
  /**
   * Se l'abilità sceglie un solo bersaglio ('square' o 'file'), i bersagli proposti dal
   * motore sono filtrati provando davvero l'abilità: niente scelte che l'avversario
   * lascerebbe in stallo o che lascerebbero il proprio re sotto scacco.
   */
  readonly targetKind?: 'square' | 'file';
  readonly payloadKind?: AbilityPayloadKind;
  /** Lista dei bersagli validi (case o file, secondo il tipo di payload). Vuota se l'abilità non ha scelta. */
  targets(ctx: AbilityQueryContext): string[];
  /** Vero se il payload scelto dal giocatore è un bersaglio lecito in questa posizione. */
  validate(ctx: AbilityQueryContext, payload: AbilityPayload): boolean;
  /** Muta board/extra (già payload validato). Ritorna l'etichetta per log e PGN. */
  apply(ctx: AbilityApplyContext, payload: AbilityPayload): string;
  /**
   * Numero di pezzi coinvolti se l'abilità venisse attivata ora, con lo stesso
   * calcolo di targets()/apply(). Solo per le abilità che non richiedono di
   * scegliere un bersaglio (es. Comunicato in maiuscolo, Ronin): serve a mostrare
   * un'anteprima in GameView prima dell'attivazione.
   */
  previewCount?(ctx: AbilityQueryContext): number;
}
