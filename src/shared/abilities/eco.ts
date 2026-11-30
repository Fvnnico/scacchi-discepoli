import type { Board } from 'chessops/board';
import type { Role, SquareName } from 'chessops/types';
import { makeSquare, parseSquare, squareFile, squareRank } from 'chessops/util';
import { isZenCorner, neighbors, straightRays } from '../geometry.ts';
import { opposite } from '../variant.ts';
import type { Color } from '../variant.ts';
import type { AbilityApplyContext, AbilityModule, AbilityQueryContext } from '../ability.ts';
import type { AbilityPayload, EcoAbilityId } from '../discepoli-types.ts';

const stepBack = (color: Color): number => (color === 'white' ? -1 : 1);

const pushDest = (from: number, target: number): number | undefined => {
  const df = Math.sign(squareFile(target) - squareFile(from));
  const dr = Math.sign(squareRank(target) - squareRank(from));
  const nf = squareFile(target) + df;
  const nr = squareRank(target) + dr;
  if (nf < 0 || nf > 7 || nr < 0 || nr > 7) return undefined;
  return nf + 8 * nr;
};

const canAdvance = (board: Board, sq: number, color: Color): boolean => {
  const destRank = squareRank(sq) + (color === 'white' ? 1 : -1);
  if (destRank <= 0 || destRank >= 7) return false;
  return !board.occupied.has(squareFile(sq) + 8 * destRank);
};

const KNIGHT_DELTAS: Array<[number, number]> = [
  [1, 2], [2, 1], [2, -1], [1, -2],
  [-1, -2], [-2, -1], [-2, 1], [-1, 2],
];

const knightJumps = (from: string): string[] => {
  const sq = parseSquare(from);
  if (sq === undefined) return [];
  const f = squareFile(sq);
  const r = squareRank(sq);
  const out: string[] = [];
  for (const [df, dr] of KNIGHT_DELTAS) {
    const nf = f + df;
    const nr = r + dr;
    if (nf >= 0 && nf <= 7 && nr >= 0 && nr <= 7) out.push(makeSquare(nf + 8 * nr));
  }
  return out;
};

const orthogonal = (from: string, to: string): boolean => {
  const a = parseSquare(from)!;
  const b = parseSquare(to)!;
  return Math.abs((a & 7) - (b & 7)) + Math.abs((a >> 3) - (b >> 3)) === 1;
};

/** 1. Fuori dai piedi! (Eco) — spinge solo i pedoni avversari adiacenti alla donna. */
const fuoriDaiPiediEco: AbilityModule = {
  id: 'fuori-dai-piedi-eco',
  characterId: 'pippo',
  text: 'Eco: ogni pedone avversario adiacente alla tua donna viene spinto di 1 casa più lontano (se libera).',

  targets: () => [],

  validate(ctx: AbilityQueryContext, payload: AbilityPayload): boolean {
    if (payload.type !== 'none') return false;
    return fuoriDaiPiediEco.previewCount!(ctx) > 0;
  },

  previewCount(ctx: AbilityQueryContext): number {
    const enemy = opposite(ctx.color);
    let count = 0;
    const seen = new Set<number>();
    for (const queen of ctx.board.queen.intersect(ctx.board[ctx.color])) {
      for (const n of neighbors(makeSquare(queen))) {
        if (isZenCorner(n)) continue;
        const sq = parseSquare(n)!;
        if (seen.has(sq)) continue;
        const piece = ctx.board.get(sq);
        if (!piece || piece.color !== enemy || piece.role !== 'pawn') continue;
        const dest = pushDest(queen, sq);
        if (dest === undefined || isZenCorner(makeSquare(dest)) || ctx.board.occupied.has(dest)) continue;
        if (squareRank(dest) === 0 || squareRank(dest) === 7) continue;
        seen.add(sq);
        count++;
      }
    }
    return count;
  },

  apply(ctx: AbilityApplyContext): string {
    const enemy = opposite(ctx.color);
    const moves: Array<[number, number]> = [];
    const seen = new Set<number>();
    for (const queen of ctx.board.queen.intersect(ctx.board[ctx.color])) {
      for (const n of neighbors(makeSquare(queen))) {
        if (isZenCorner(n)) continue;
        const sq = parseSquare(n)!;
        if (seen.has(sq)) continue;
        const piece = ctx.board.get(sq);
        if (!piece || piece.color !== enemy || piece.role !== 'pawn') continue;
        const dest = pushDest(queen, sq);
        if (dest === undefined || isZenCorner(makeSquare(dest)) || ctx.board.occupied.has(dest)) continue;
        if (squareRank(dest) === 0 || squareRank(dest) === 7) continue;
        seen.add(sq);
        moves.push([sq, dest]);
      }
    }
    for (const [from, to] of moves) {
      const piece = ctx.board.take(from)!;
      ctx.board.set(to, piece);
    }
    return `Fuori dai piedi! (Eco) — ${moves.length} pedon${moves.length === 1 ? 'e respinto' : 'i respinti'}`;
  },
};

/** 2. Manda la mappa (Eco) — attraversa 1 pezzo in linea retta ma solo su casa libera (niente cattura). */
const mandaEcoDests = (ctx: AbilityQueryContext, from: string): string[] => {
  const out: string[] = [];
  for (const ray of straightRays(from as SquareName)) {
    let jumped = 0;
    for (const sq of ray) {
      const occupied = ctx.board.occupied.has(parseSquare(sq)!);
      if (occupied) {
        jumped++;
        if (jumped > 1) break;
        continue;
      }
      if (jumped === 1 && !isZenCorner(sq)) out.push(sq);
    }
  }
  return out;
};

const mandaEcoOrient = (ctx: AbilityQueryContext, payload: AbilityPayload): [string, string] | null => {
  if (payload.type !== 'squarePair') return null;
  const rooks: string[] = [...ctx.board.rook.intersect(ctx.board[ctx.color])].map(makeSquare);
  for (const [r, d] of [
    [payload.a, payload.b],
    [payload.b, payload.a],
  ] as const) {
    if (rooks.includes(r) && mandaEcoDests(ctx, r).includes(d)) return [r, d];
  }
  return null;
};

const mandaLaMappaEco: AbilityModule = {
  id: 'manda-la-mappa-eco',
  characterId: 'deso',
  text: 'Eco: una tua torre scavalca 1 pezzo in linea retta e atterra su una casa libera (senza catturare).',

  targets(ctx: AbilityQueryContext): string[] {
    const out = new Set<string>();
    for (const rook of ctx.board.rook.intersect(ctx.board[ctx.color])) {
      const from = makeSquare(rook);
      const dests = mandaEcoDests(ctx, from);
      if (dests.length === 0) continue;
      out.add(from);
      for (const d of dests) out.add(d);
    }
    return [...out];
  },

  validate: (ctx, payload) => mandaEcoOrient(ctx, payload) !== null,

  apply(ctx: AbilityApplyContext, payload: AbilityPayload): string {
    const pair = mandaEcoOrient(ctx, payload);
    if (!pair) throw new Error('payload non valido per manda-la-mappa-eco');
    const [from, to] = pair;
    const piece = ctx.board.take(parseSquare(from)!)!;
    ctx.board.set(parseSquare(to)!, piece);
    return `Manda la mappa (Eco) — torre da ${from} a ${to}`;
  },
};

/** 3. Al patibolo (Eco) — esegue un pedone avversario ortogonalmente adiacente a una tua torre. */
const patiboloEcoCandidates = (ctx: AbilityQueryContext): string[] => {
  const enemy = opposite(ctx.color);
  const out = new Set<string>();
  for (const rook of ctx.board.rook.intersect(ctx.board[ctx.color])) {
    const from = makeSquare(rook);
    for (const n of neighbors(from)) {
      if (!orthogonal(from, n) || isZenCorner(n)) continue;
      const piece = ctx.board.get(parseSquare(n)!);
      if (piece && piece.color === enemy && piece.role === 'pawn') out.add(n);
    }
  }
  return [...out];
};

const alPatiboloEco: AbilityModule = {
  id: 'al-patibolo-eco',
  characterId: 'jodus',
  text: 'Eco: elimina un pedone avversario adiacente in orizzontale o verticale a una tua torre.',
  targetKind: 'square',

  targets: patiboloEcoCandidates,

  validate(ctx: AbilityQueryContext, payload: AbilityPayload): boolean {
    return payload.type === 'square' && patiboloEcoCandidates(ctx).includes(payload.square);
  },

  apply(ctx: AbilityApplyContext, payload: AbilityPayload): string {
    if (payload.type !== 'square') throw new Error('payload non valido per al-patibolo-eco');
    ctx.board.take(parseSquare(payload.square)!);
    return `Al patibolo (Eco) — pedone eliminato su ${payload.square}`;
  },
};

/** 4. Comunicato in maiuscolo (Eco) — fa retrocedere solo i pedoni avversari nella tua metà campo. */
const comunicatoEcoVictims = (ctx: AbilityQueryContext): Array<[number, number]> => {
  const enemy = opposite(ctx.color);
  const dir = stepBack(enemy);
  const out: Array<[number, number]> = [];
  for (const sq of ctx.board.pawn.intersect(ctx.board[enemy])) {
    const r = squareRank(sq);
    const inMyHalf = ctx.color === 'white' ? r <= 3 : r >= 4;
    if (!inMyHalf) continue;
    const destRank = r + dir;
    if (destRank < 1 || destRank > 6) continue;
    const dest = squareFile(sq) + 8 * destRank;
    if (!ctx.board.occupied.has(dest)) out.push([sq, dest]);
  }
  return out;
};

const comunicatoInMaiuscoloEco: AbilityModule = {
  id: 'comunicato-in-maiuscolo-eco',
  characterId: 'crista',
  text: 'Eco: i pedoni avversari nella tua metà campo retrocedono di 1 casa (se libera).',

  targets: () => [],

  validate(ctx: AbilityQueryContext, payload: AbilityPayload): boolean {
    return payload.type === 'none' && comunicatoEcoVictims(ctx).length > 0;
  },

  previewCount: (ctx) => comunicatoEcoVictims(ctx).length,

  apply(ctx: AbilityApplyContext): string {
    const moves = comunicatoEcoVictims(ctx);
    for (const [from, to] of moves) {
      const piece = ctx.board.take(from)!;
      ctx.board.set(to, piece);
    }
    return `Comunicato in maiuscolo (Eco) — ${moves.length} pedon${moves.length === 1 ? 'e respinto' : 'i respinti'}`;
  },
};

/** 5. Governo fantoccio (Eco) — scambia due propri pezzi leggeri o pedoni (no torri, donna, re, ZEN). */
const fantoccioEcoPieces = (ctx: AbilityQueryContext): string[] => {
  const own = ctx.board[ctx.color];
  const out: string[] = [];
  for (const sq of own) {
    const piece = ctx.board.get(sq)!;
    if (piece.role === 'king' || piece.role === 'queen' || piece.role === 'rook') continue;
    const name = makeSquare(sq);
    if (isZenCorner(name)) continue;
    out.push(name);
  }
  return out;
};

const governoFantoccioEco: AbilityModule = {
  id: 'governo-fantoccio-eco',
  characterId: 'living',
  text: 'Eco: scambia di posto due tuoi pezzi tra cavalli, alfieri e pedoni (non pedoni su 1ª/8ª traversa).',

  targets(ctx: AbilityQueryContext): string[] {
    const list = fantoccioEcoPieces(ctx);
    return list.length >= 2 ? list : [];
  },

  validate(ctx: AbilityQueryContext, payload: AbilityPayload): boolean {
    if (payload.type !== 'squarePair' || payload.a === payload.b) return false;
    const list = fantoccioEcoPieces(ctx);
    if (!list.includes(payload.a) || !list.includes(payload.b)) return false;
    const a = parseSquare(payload.a)!;
    const b = parseSquare(payload.b)!;
    const pa = ctx.board.get(a)!;
    const pb = ctx.board.get(b)!;
    if (pa.role === 'pawn' && (squareRank(b) === 0 || squareRank(b) === 7)) return false;
    if (pb.role === 'pawn' && (squareRank(a) === 0 || squareRank(a) === 7)) return false;
    return true;
  },

  apply(ctx: AbilityApplyContext, payload: AbilityPayload): string {
    if (payload.type !== 'squarePair') throw new Error('payload non valido per governo-fantoccio-eco');
    const a = parseSquare(payload.a)!;
    const b = parseSquare(payload.b)!;
    const pa = ctx.board.take(a)!;
    const pb = ctx.board.take(b)!;
    ctx.board.set(a, pb);
    ctx.board.set(b, pa);
    return `Governo fantoccio (Eco) — scambio ${payload.a} ↔ ${payload.b}`;
  },
};

/** 6. Ban evasion (Eco) — doppio salto di cavallo senza cattura (entrambe le case libere). */
const banEcoValid = (ctx: AbilityQueryContext, squares: string[]): boolean => {
  if (squares.length !== 3) return false;
  const [from, mid, to] = squares;
  if (from === to) return false;
  const fromSq = parseSquare(from);
  const midSq = parseSquare(mid);
  const toSq = parseSquare(to);
  if (fromSq === undefined || midSq === undefined || toSq === undefined) return false;
  const piece = ctx.board.get(fromSq);
  if (!piece || piece.color !== ctx.color || piece.role !== 'knight') return false;
  if (!knightJumps(from).includes(mid) || ctx.board.occupied.has(midSq)) return false;
  if (!knightJumps(mid).includes(to) || ctx.board.occupied.has(toSq)) return false;
  return true;
};

const banEvasionEco: AbilityModule = {
  id: 'ban-evasion-eco',
  characterId: 'vnder',
  text: 'Eco: un tuo cavallo fa due salti di fila su case libere (senza catturare).',

  targets(ctx: AbilityQueryContext): string[] {
    const out: string[] = [];
    for (const sq of ctx.board.knight.intersect(ctx.board[ctx.color])) {
      const from = makeSquare(sq);
      const hasChain = knightJumps(from).some(
        (mid) =>
          !ctx.board.occupied.has(parseSquare(mid)!) &&
          knightJumps(mid).some((to) => to !== from && !ctx.board.occupied.has(parseSquare(to)!)),
      );
      if (hasChain) out.push(from);
    }
    return out;
  },

  validate: (ctx, payload) => payload.type === 'squares' && banEcoValid(ctx, payload.squares),

  apply(ctx: AbilityApplyContext, payload: AbilityPayload): string {
    if (payload.type !== 'squares' || !banEcoValid(ctx, payload.squares)) {
      throw new Error('payload non valido per ban-evasion-eco');
    }
    const [from, mid, to] = payload.squares;
    const piece = ctx.board.take(parseSquare(from)!)!;
    ctx.board.set(parseSquare(to)!, piece);
    return `Ban evasion (Eco) — cavallo ${from} → ${mid} → ${to}`;
  },
};

/** 7. Ronin (Eco) — fa rinascere come pedone sulla 2ª traversa solo un pedone, cavallo o alfiere catturato. */
const ECO_RONIN_ROLES: Role[] = ['pawn', 'knight', 'bishop'];

const roninEcoSquares = (ctx: AbilityQueryContext): string[] => {
  const hasPiece = ctx.extra.capturedOwn[ctx.color].some((r) => ECO_RONIN_ROLES.includes(r));
  if (!hasPiece) return [];
  const rank = ctx.color === 'white' ? 1 : 6;
  const out: string[] = [];
  for (let f = 0; f < 8; f++) {
    const sq = f + 8 * rank;
    if (!ctx.board.occupied.has(sq)) out.push(makeSquare(sq));
  }
  return out;
};

const roninEco: AbilityModule = {
  id: 'ronin-eco',
  characterId: 'looping',
  text: 'Eco: un tuo pedone, cavallo o alfiere catturato rinasce come pedone sulla tua 2ª traversa.',
  targetKind: 'square',

  targets: roninEcoSquares,

  validate(ctx: AbilityQueryContext, payload: AbilityPayload): boolean {
    return payload.type === 'square' && roninEcoSquares(ctx).includes(payload.square);
  },

  apply(ctx: AbilityApplyContext, payload: AbilityPayload): string {
    if (payload.type !== 'square') throw new Error('payload non valido per ronin-eco');
    const pool = ctx.extra.capturedOwn[ctx.color];
    const idx = pool.findIndex((r) => ECO_RONIN_ROLES.includes(r));
    if (idx < 0) throw new Error('nessun pezzo idoneo per ronin-eco');
    pool.splice(idx, 1);
    ctx.board.set(parseSquare(payload.square)!, { color: ctx.color, role: 'pawn' });
    return `Ronin (Eco) — pedone rinato su ${payload.square}`;
  },
};

/** 8. Rivolta (Eco) — avanza 1 solo pedone proprio di 1 casa (no promozione). */
const rivoltaEcoCandidates = (ctx: AbilityQueryContext): string[] =>
  [...ctx.board.pawn.intersect(ctx.board[ctx.color])].filter((sq) => canAdvance(ctx.board, sq, ctx.color)).map(makeSquare);

const rivoltaEco: AbilityModule = {
  id: 'rivolta-eco',
  characterId: 'discepolo',
  text: 'Eco: 1 tuo pedone con casa libera davanti avanza di 1 casa (non promuove).',
  targetKind: 'square',

  targets: rivoltaEcoCandidates,

  validate(ctx: AbilityQueryContext, payload: AbilityPayload): boolean {
    return payload.type === 'square' && rivoltaEcoCandidates(ctx).includes(payload.square);
  },

  apply(ctx: AbilityApplyContext, payload: AbilityPayload): string {
    if (payload.type !== 'square') throw new Error('payload non valido per rivolta-eco');
    const sq = parseSquare(payload.square)!;
    const dest = sq + (ctx.color === 'white' ? 8 : -8);
    const piece = ctx.board.take(sq)!;
    ctx.board.set(dest, piece);
    return `Rivolta (Eco) — pedone avanzato da ${payload.square} a ${makeSquare(dest)}`;
  },
};

export const ECO_ABILITIES: Record<EcoAbilityId, AbilityModule> = {
  'fuori-dai-piedi-eco': fuoriDaiPiediEco,
  'manda-la-mappa-eco': mandaLaMappaEco,
  'al-patibolo-eco': alPatiboloEco,
  'comunicato-in-maiuscolo-eco': comunicatoInMaiuscoloEco,
  'governo-fantoccio-eco': governoFantoccioEco,
  'ban-evasion-eco': banEvasionEco,
  'ronin-eco': roninEco,
  'rivolta-eco': rivoltaEco,
};
