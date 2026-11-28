import { FILES, squaresOnFile } from '../geometry.ts';
import { parseSquare } from 'chessops/util';
import type { AbilityApplyContext, AbilityModule, AbilityQueryContext } from '../ability.ts';
import type { AbilityPayload } from '../discepoli-types.ts';

/** #2 Purga Purga (Fresh, re): rimuove tutti i pedoni, di entrambi i colori, da un file a scelta. */
export const purgaPurga: AbilityModule = {
  id: 'purga-purga',
  characterId: 'fresh',
  text: 'Rimuove tutti i pedoni, di entrambi i colori, da un file a tua scelta.',

  targets(): string[] {
    return [...FILES];
  },

  validate(_ctx: AbilityQueryContext, payload: AbilityPayload): boolean {
    return payload.type === 'file' && (FILES as readonly string[]).includes(payload.file);
  },

  apply(ctx: AbilityApplyContext, payload: AbilityPayload): string {
    if (payload.type !== 'file') throw new Error('payload non valido per purga-purga');
    let removed = 0;
    for (const squareName of squaresOnFile(payload.file)) {
      const sq = parseSquare(squareName)!;
      if (ctx.board.pawn.has(sq)) {
        ctx.board.take(sq);
        removed += 1;
      }
    }
    return `Purga Purga — file ${payload.file}, ${removed} pedoni rimossi`;
  },
};
