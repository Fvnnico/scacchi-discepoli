import { parseFen } from 'chessops/fen';
import { squareFile, squareRank } from 'chessops/util';
import { ABILITIES } from '../shared/abilities/index.ts';
import { CHARACTERS } from '../shared/characters/index.ts';
import { decodeAction, type AbilityId } from '../shared/discepoli-types.ts';
import type { GameView } from '../shared/protocol.ts';
import { CHAOS_MODIFIERS } from '../shared/caos.ts';
import { NOME_ABILITA, nomeColore, risultato } from './texts.ts';

const PIECE_GLYPH: Record<string, string> = {
  K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙',
  k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟',
};

const cssVar = (name: string, fallback: string): string => {
  if (typeof window === 'undefined') return fallback;
  const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return val || fallback;
};

/** Calcola l'abilità più usata nella partita per la cartolina MVP. */
export const mvpAbilityOf = (moves: readonly string[]): AbilityId | null => {
  const counts = new Map<AbilityId, number>();
  for (const raw of moves) {
    const action = decodeAction(raw);
    if (action.kind !== 'ability') continue;
    counts.set(action.id, (counts.get(action.id) ?? 0) + 1);
  }
  let best: AbilityId | null = null;
  let max = 0;
  for (const [id, c] of counts) {
    if (c > max) {
      best = id;
      max = c;
    }
  }
  return best;
};

const ROLE_LETTER: Record<string, string> = {
  king: 'K',
  queen: 'Q',
  rook: 'R',
  bishop: 'B',
  knight: 'N',
  pawn: 'P',
};

const loadImage = (src: string): Promise<HTMLImageElement | null> =>
  new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });

const drawShareCard = (
  view: GameView,
  finalFen: string,
  sprites: ReadonlyMap<string, HTMLImageElement>,
): string => {
  const canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 440;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D non disponibile');

  const bg = cssVar('--bg', '#241a12');
  const card = cssVar('--cream', '#f4ebd9');
  const accent = cssVar('--gold', '#d4a63a');
  const ink = cssVar('--ink', '#24160d');
  const lightSq = cssVar('--board-light', '#ece0c8');
  const darkSq = cssVar('--board-dark', '#5c4028');

  // Sfondo
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 800, 440);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, 772, 412);

  // Scacchiera finale (320×320 a sinistra)
  const bx = 42;
  const by = 60;
  const sqSize = 40;
  for (let r = 0; r < 8; r += 1) {
    for (let f = 0; f < 8; f += 1) {
      ctx.fillStyle = (r + f) % 2 === 0 ? lightSq : darkSq;
      ctx.fillRect(bx + f * sqSize, by + r * sqSize, sqSize, sqSize);
    }
  }
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.strokeRect(bx, by, 320, 320);

  const parsed = parseFen(finalFen);
  if (parsed.isOk) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '30px serif';
    for (const [sq, piece] of parsed.value.board) {
      const f = squareFile(sq);
      const r = 7 - squareRank(sq);
      const spriteKey = `${piece.color === 'white' ? 'w' : 'b'}${ROLE_LETTER[piece.role] ?? 'P'}`;
      const sprite = sprites.get(spriteKey);
      if (sprite) {
        ctx.drawImage(sprite, bx + f * sqSize + 2, by + r * sqSize + 2, sqSize - 4, sqSize - 4);
      } else {
        const ch = piece.role === 'knight' ? 'n' : piece.role[0]!;
        const glyph = PIECE_GLYPH[piece.color === 'white' ? ch.toUpperCase() : ch] ?? '';
        ctx.fillStyle = piece.color === 'white' ? '#ffffff' : '#1b1410';
        ctx.strokeStyle = piece.color === 'white' ? '#1b1410' : '#f4ebd9';
        ctx.lineWidth = 1.5;
        const cx = bx + f * sqSize + sqSize / 2;
        const cy = by + r * sqSize + sqSize / 2 + 1;
        ctx.strokeText(glyph, cx, cy);
        ctx.fillText(glyph, cx, cy);
      }
    }
  }

  // Pannello destro
  const rx = 396;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = accent;
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText('SCACCHI DEI DISCEPOLI', rx, 86);

  const whiteName = view.seats.white?.name ?? nomeColore('white');
  const blackName = view.seats.black?.name ?? nomeColore('black');
  ctx.fillStyle = card;
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.fillText(`${whiteName} vs ${blackName}`, rx, 134, 370);

  const esito = risultato(view);
  ctx.fillStyle = accent;
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(esito ? esito.titolo : 'Partita conclusa', rx, 182, 370);
  if (esito) {
    ctx.fillStyle = card;
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(esito.dettaglio, rx, 208, 370);
  }

  let y = 254;
  if (view.series) {
    ctx.fillStyle = card;
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText(
      `Serie: ${view.series.names[0]} ${view.series.wins[0]} – ${view.series.wins[1]} ${view.series.names[1]}`,
      rx,
      y,
      370,
    );
    y += 32;
  }

  if (view.chaos) {
    const info = CHAOS_MODIFIERS.find((m) => m.id === view.chaos);
    ctx.fillStyle = accent;
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(`Caos: ${info?.name ?? view.chaos}`, rx, y, 370);
    y += 30;
  }

  const mvp = mvpAbilityOf(view.moves);
  if (mvp) {
    const mod = ABILITIES[mvp];
    const ch = mod ? CHARACTERS[mod.characterId] : null;
    ctx.fillStyle = card;
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(`Carta MVP: ${NOME_ABILITA[mvp] ?? mvp}${ch ? ` (${ch.name})` : ''}`, rx, y, 370);
    y += 30;
  }

  ctx.fillStyle = card;
  ctx.globalAlpha = 0.7;
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText(`${view.moves.length} mosse · ${view.variant === 'discepoli' ? 'Modalità Discepoli' : 'Classica'}`, rx, 376);
  ctx.globalAlpha = 1;
  ctx.fillStyle = ink;

  return canvas.toDataURL('image/png');
};

/** Genera un PNG Data URL sincrono (800×440) della cartolina partita nel tema visivo attivo. */
export const renderShareCardPng = (view: GameView, finalFen: string): string =>
  drawShareCard(view, finalFen, new Map());

/** Genera un PNG Data URL (800×440) usando gli SVG reali dei pezzi Discepoli/cburnett. */
export const renderShareCardPngAsync = async (view: GameView, finalFen: string): Promise<string> => {
  const sprites = new Map<string, HTMLImageElement>();
  const parsed = parseFen(finalFen);
  if (parsed.isOk && typeof Image !== 'undefined') {
    const folder = view.variant === 'discepoli' ? 'discepoli' : 'cburnett';
    const keys = new Set<string>();
    for (const [, piece] of parsed.value.board) {
      keys.add(`${piece.color === 'white' ? 'w' : 'b'}${ROLE_LETTER[piece.role] ?? 'P'}`);
    }
    await Promise.all(
      [...keys].map(async (key) => {
        const img = await loadImage(`/pieces/${folder}/${key}.svg`);
        if (img) sprites.set(key, img);
      }),
    );
  }
  return drawShareCard(view, finalFen, sprites);
};

export const downloadShareCard = async (view: GameView, finalFen: string): Promise<void> => {
  const dataUrl = await renderShareCardPngAsync(view, finalFen);
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `scacchi-discepoli-${view.id}.png`;
  link.click();
};
