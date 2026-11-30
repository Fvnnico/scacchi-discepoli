import { makeSquare, parseSquare } from 'chessops/util';
import type { Board } from 'chessops/board';
import { isZenCorner, straightRays } from '../geometry.ts';
import { opposite } from '../variant.ts';
import type { Color } from '../variant.ts';
import type { AbilityApplyContext, AbilityModule, AbilityQueryContext } from '../ability.ts';
import type { AbilityPayload } from '../discepoli-types.ts';

/** Bersagli: in linea retta da una tua torre, dopo esattamente un pezzo-schermo (qualsiasi colore), il primo pezzo avversario (né re né donna, né ZEN). */
const cannonTargets = (board: Board, color: Color): string[] => {
  const out = new Set<string>();
  for (const rook of board.rook.intersect(board[color])) {
    for (const ray of straightRays(makeSquare(rook))) {
      let screens = 0;
      for (const raw of ray) {
        const piece = board.get(parseSquare(raw)!);
        if (!piece) continue;
        if (screens === 0) {
          screens = 1;
          continue;
        }
        if (piece.color === opposite(color) && piece.role !== 'king' && piece.role !== 'queen' && !isZenCorner(raw)) out.add(raw);
        break;
      }
    }
  }
  return [...out];
};

/** Deso (Torre) — 2ª abilità. Cannonata: la torre non si muove, ma elimina un pezzo avversario oltre uno schermo. */
export const cannonata: AbilityModule = {
  id: 'cannonata',
  characterId: 'deso',
  text: 'Una tua torre fa fuoco in linea retta: elimina il primo pezzo avversario (non re né donna) dopo un solo pezzo-schermo. La torre non si muove.',
  targetKind: 'square',

  targets(ctx: AbilityQueryContext): string[] {
    return cannonTargets(ctx.board, ctx.color);
  },

  validate(ctx: AbilityQueryContext, payload: AbilityPayload): boolean {
    return payload.type === 'square' && cannonTargets(ctx.board, ctx.color).includes(payload.square);
  },

  apply(ctx: AbilityApplyContext, payload: AbilityPayload): string {
    if (payload.type !== 'square') throw new Error('payload non valido per cannonata');
    ctx.board.take(parseSquare(payload.square)!);
    return `Cannonata — pezzo eliminato su ${payload.square}`;
  },
};
