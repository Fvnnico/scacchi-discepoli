import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';

type Orientation = 'white' | 'black';

const FILES = 'abcdefgh';
const RANKS = '12345678';

export const boardCenter = async (page: Page, key: string, orientation: Orientation) => {
  // boundingBox() può tornare null per una frazione di secondo durante un re-render
  // della scacchiera (es. subito dopo un click che aggiorna lo stato premove): ritenta
  // brevemente invece di fallire subito.
  let box = await page.locator('cg-board').boundingBox();
  for (let tentativo = 0; !box && tentativo < 10; tentativo++) {
    await page.waitForTimeout(50);
    box = await page.locator('cg-board').boundingBox();
  }
  if (!box) throw new Error('Scacchiera non trovata');
  const file = FILES.indexOf(key[0]!);
  const rank = RANKS.indexOf(key[1]!);
  const col = orientation === 'white' ? file : 7 - file;
  const row = orientation === 'white' ? 7 - rank : rank;
  const size = box.width / 8;
  return { x: box.x + size * (col + 0.5), y: box.y + size * (row + 0.5) };
};

export const clickSquare = async (page: Page, key: string, orientation: Orientation = 'white') => {
  const point = await boardCenter(page, key, orientation);
  await page.mouse.click(point.x, point.y);
};

export const dragPiece = async (page: Page, from: string, to: string, orientation: Orientation = 'white') => {
  const start = await boardCenter(page, from, orientation);
  const end = await boardCenter(page, to, orientation);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 12 });
  await page.mouse.up();
};

export const playMove = async (page: Page, from: string, to: string, moves: number, orientation: Orientation = 'white') => {
  await expect(page.locator('.turn-line')).toContainText('Tocca a te');
  await clickSquare(page, from, orientation);
  await clickSquare(page, to, orientation);
  await expect(page.locator('.move')).toHaveCount(moves);
};

export const creaPartita = async (page: Page, nome: string, tempo = '5+3', modo?: string): Promise<string> => {
  await page.goto('/');
  // Scope tutto al form #crea: la home mostra anche partite in corso nella striscia
  // "In corso ora", i cui bottoni possono avere nomi di modalità ambigui con i nostri.
  const form = page.locator('#crea');
  await form.getByPlaceholder('Come ti chiami').fill(nome);
  await form.getByRole('button', { name: tempo, exact: true }).click();
  if (modo) await form.getByRole('button', { name: modo, exact: false }).click();
  await form.getByRole('button', { name: 'Crea partita' }).click();
  await expect(page).toHaveURL(/\/partita\/[23456789a-z]{9}$/);
  const link = page.locator('output.link');
  await expect(link).toBeVisible();
  return (await link.textContent())!.trim();
};

export const entraInPartita = async (page: Page, url: string, nome: string) => {
  await page.goto(url);
  await expect(page.locator('.challenge')).toBeVisible();
  await page.getByPlaceholder('Come ti chiami').fill(nome);
  await page.getByRole('button', { name: 'Entra nella partita' }).click();
};
