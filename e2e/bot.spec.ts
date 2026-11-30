import { expect, test, type Page } from '@playwright/test';
import { clickSquare } from './helpers.ts';

const avviaBot = async (page: Page, modo: string, livello: string) => {
  await page.goto('/gioca?modo=bot');
  const form = page.locator('#bot');
  await form.getByPlaceholder('Come ti chiami').fill('Anna');
  await form.getByRole('button', { name: livello, exact: false }).click();
  await form.getByRole('button', { name: modo, exact: false }).click();
  await form.getByRole('button', { name: 'Sfida il Bot' }).click();
  await expect(page).toHaveURL(/\/partita\/[23456789a-z]{9}$/);
};

test('Classica: Stockfish risponde con una mossa e poi accetta la rivincita', async ({ page }) => {
  await avviaBot(page, 'Classica', '1 · Apprendista');
  await expect(page.locator('.turn-line')).toContainText('Tocca a te');
  await expect(page.locator('.player-name', { hasText: 'Bot Apprendista' })).toBeVisible();

  await clickSquare(page, 'e2', 'white');
  await clickSquare(page, 'e4', 'white');
  await expect(page.locator('.move')).toHaveCount(1);
  // il bot risponde da solo (motore WASM in un Web Worker): compare la sua mossa e torna il turno
  await expect(page.locator('.move')).toHaveCount(2, { timeout: 30_000 });
  await expect(page.locator('.turn-line')).toContainText('Tocca a te');

  // una seconda mossa dimostra che il bot continua a rispondere
  await clickSquare(page, 'd2', 'white');
  await clickSquare(page, 'd4', 'white');
  await expect(page.locator('.move')).toHaveCount(4, { timeout: 30_000 });

  const partitaVecchia = page.url();
  await page.getByRole('button', { name: 'Abbandona', exact: true }).click();
  await page.getByRole('button', { name: 'Conferma abbandono' }).click();
  await expect(page.locator('.card.result')).toBeVisible();
  await page.getByRole('button', { name: 'Rivincita' }).click();
  // il bot accetta e si passa alla nuova partita (colori invertiti)
  await expect.poll(() => page.url(), { timeout: 15_000 }).not.toBe(partitaVecchia);
  await expect(page.locator('.card.result')).toBeHidden();
  // colori invertiti: ora il bot ha il Bianco e apre la partita da solo
  await expect(page.locator('.move')).toHaveCount(1, { timeout: 30_000 });
  await expect(page.locator('.turn-line')).toContainText('Tocca a te');
});

test('Discepoli: il bot sceglie le carte in bozza e gioca', async ({ page }) => {
  await avviaBot(page, 'Discepoli', '1 · Apprendista');
  await expect(page.locator('.turn-line')).toContainText('Tocca a te', { timeout: 30_000 });
  await expect(page.locator('.card.abilities')).toBeVisible();

  await clickSquare(page, 'e2', 'white');
  await clickSquare(page, 'e4', 'white');
  await expect(page.locator('.move')).toHaveCount(2, { timeout: 30_000 });
  await expect(page.locator('.turn-line')).toContainText('Tocca a te');
});
