import { chaosInfo } from '../shared/caos.ts';
import type { GameView } from '../shared/protocol.ts';
import { currentVisualTheme, VISUAL_THEMES } from './visualThemes.ts';
import { nomeColore, risultato } from './texts.ts';

const UNICODE_PIECES: Record<string, string> = {
  K: '♔',
  Q: '♕',
  R: '♖',
  B: '♗',
  N: '♘',
  P: '♙',
  k: '♚',
  q: '♛',
  r: '♜',
  b: '♝',
  n: '♞',
  p: '♟',
};

export interface ShareCardInput {
  view: GameView;
  finalFen: string;
  mvpAbilities?: string[];
}

const expandFenBoard = (fen: string): string[][] => {
  const rows = (fen.split(' ')[0] ?? '').split('/');
  const grid: string[][] = [];
  for (let r = 0; r < 8; r += 1) {
    const row: string[] = [];
    for (const ch of rows[r] ?? '') {
      if (ch >= '1' && ch <= '8') {
        for (let k = 0; k < Number(ch); k += 1) row.push('');
      } else {
        row.push(ch);
      }
    }
    while (row.length < 8) row.push('');
    grid.push(row);
  }
  return grid;
};

/**
 * Renderizza una cartolina PNG 800×460 sul `<canvas>` nel tema visivo attivo
 * (mini-scacchiera finale, nomi, risultato, serie, badge Caos e Discepoli MVP).
 */
export const renderShareCardCanvas = (input: ShareCardInput): HTMLCanvasElement | null => {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 460;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const themeId = currentVisualTheme();
  const theme = VISUAL_THEMES.find((t) => t.id === themeId) ?? VISUAL_THEMES[0]!;
  const isLightTheme = theme.id === 'pergamena';
  const textPrimary = isLightTheme ? '#231910' : '#f7f3eb';
  const textMuted = isLightTheme ? '#5f4b38' : '#c6bfb2';

  // Sfondo
  ctx.fillStyle = theme.swatch.bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Bordo accentato
  ctx.strokeStyle = theme.swatch.accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);

  // Mini-scacchiera a sinistra
  const boardX = 42;
  const boardY = 58;
  const boardSize = 344;
  const sq = boardSize / 8;
  const grid = expandFenBoard(input.finalFen);

  for (let r = 0; r < 8; r += 1) {
    for (let f = 0; f < 8; f += 1) {
      const light = (r + f) % 2 === 0;
      ctx.fillStyle = light ? theme.swatch.light : theme.swatch.dark;
      ctx.fillRect(boardX + f * sq, boardY + r * sq, sq, sq);

      const piece = grid[r]?.[f];
      if (piece && UNICODE_PIECES[piece]) {
        const isWhitePiece = piece === piece.toUpperCase();
        ctx.font = `bold ${Math.round(sq * 0.76)}px "Segoe UI Symbol", "Noto Sans Symbols", serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isWhitePiece ? '#ffffff' : '#141414';
        ctx.strokeStyle = isWhitePiece ? '#1c1917' : '#f5f5f4';
        ctx.lineWidth = 1.6;
        const cx = boardX + f * sq + sq / 2;
        const cy = boardY + r * sq + sq / 2 + 2;
        ctx.strokeText(UNICODE_PIECES[piece]!, cx, cy);
        ctx.fillText(UNICODE_PIECES[piece]!, cx, cy);
      }
    }
  }

  // Colonna testo a destra
  const rightX = 418;
  let y = 78;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = theme.swatch.accent;
  ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
  ctx.fillText('SCACCHI DEI DISCEPOLI', rightX, y);
  y += 38;

  const res = risultato(input.view);
  ctx.fillStyle = textPrimary;
  ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText(res?.titolo ?? 'Partita conclusa', rightX, y, 345);
  y += 28;

  if (res?.dettaglio) {
    ctx.fillStyle = textMuted;
    ctx.font = '16px system-ui, -apple-system, sans-serif';
    ctx.fillText(res.dettaglio, rightX, y, 345);
    y += 34;
  }

  // Giocatori
  const whiteName = input.view.seats.white?.name ?? nomeColore('white');
  const blackName = input.view.seats.black?.name ?? nomeColore('black');
  ctx.fillStyle = textPrimary;
  ctx.font = 'bold 19px system-ui, -apple-system, sans-serif';
  ctx.fillText(`♔ ${whiteName}`, rightX, y, 345);
  y += 26;
  ctx.fillText(`♚ ${blackName}`, rightX, y, 345);
  y += 34;

  // Serie
  if (input.view.series) {
    const s = input.view.series;
    ctx.fillStyle = theme.swatch.accent;
    ctx.font = 'bold 15px system-ui, -apple-system, sans-serif';
    ctx.fillText(`Serie: ${s.names[0]} ${s.wins[0]} – ${s.wins[1]} ${s.names[1]}`, rightX, y, 345);
    y += 28;
  }

  // Badge Caos
  if (input.view.chaos) {
    const info = chaosInfo(input.view.chaos);
    ctx.fillStyle = theme.swatch.accent;
    ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
    ctx.fillText(`⚡ Caos: ${info.name}`, rightX, y, 345);
    y += 26;
  }

  // Discepoli MVP / abilità usate
  if (input.mvpAbilities && input.mvpAbilities.length > 0) {
    ctx.fillStyle = textMuted;
    ctx.font = '14px system-ui, -apple-system, sans-serif';
    ctx.fillText(`Abilità chiave: ${input.mvpAbilities.slice(0, 3).join(' · ')}`, rightX, y, 345);
    y += 26;
  }

  // Footer
  const dateStr = new Date(input.view.createdAt).toLocaleDateString('it-IT');
  ctx.fillStyle = textMuted;
  ctx.font = '13px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${input.view.sans.length} semimosse · ${dateStr}`, rightX, 408);

  return canvas;
};

export const renderShareCardDataUrl = (input: ShareCardInput): string | null => {
  const canvas = renderShareCardCanvas(input);
  if (!canvas) return null;
  try {
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
};

export const downloadShareCardPng = (input: ShareCardInput, filename: string): boolean => {
  const dataUrl = renderShareCardDataUrl(input);
  if (!dataUrl || typeof document === 'undefined') return false;
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return true;
};
