import { expect, test } from '@playwright/test';
import { entraInPartita } from './helpers.ts';

test('Fine partita aggiorna /profilo, sblocca prima-vittoria, genera Cartolina PNG, Copia PGN e Recap', async ({ browser }) => {
  const ctxAnna = await browser.newContext();
  const ctxBruno = await browser.newContext({ acceptDownloads: true });
  const anna = await ctxAnna.newPage();
  const bruno = await ctxBruno.newPage();

  await anna.goto('/gioca');
  const form = anna.locator('#crea');
  await form.getByPlaceholder('Come ti chiami').fill('Anna');
  await form.getByRole('button', { name: 'Crea partita' }).click();
  await expect(anna).toHaveURL(/\/partita\/[23456789a-z]{9}$/);

  const link = (await anna.locator('output.link').textContent())!.trim();
  await entraInPartita(bruno, link, 'Bruno');
  await expect(anna.locator('.turn-line')).toContainText('Tocca a te');

  // Anna gioca e2-e4 così c'è almeno una mossa per il Recap, poi abbandona per far vincere Bruno
  const boardBox = await anna.locator('cg-board').boundingBox();
  expect(boardBox).not.toBeNull();
  const sq = boardBox!.width / 8;
  await anna.mouse.click(boardBox!.x + sq * 4.5, boardBox!.y + sq * 6.5); // e2
  await anna.mouse.click(boardBox!.x + sq * 4.5, boardBox!.y + sq * 4.5); // e4
  await expect(bruno.locator('.moves')).toContainText('e4');

  // Anna abbandona -> Bruno vince
  await anna.getByRole('button', { name: 'Abbandona', exact: true }).click();
  await anna.getByRole('button', { name: 'Conferma abbandono' }).click();
  await expect(bruno.locator('.card.result')).toBeVisible();

  // Toast traguardo Prima Vittoria su Bruno
  await expect(bruno.getByTestId('achievement-toast')).toContainText('Prima Vittoria');

  // Bottone Condividi genera e scarica la Cartolina PNG
  const [download] = await Promise.all([
    bruno.waitForEvent('download'),
    bruno.getByTestId('share-card-btn').click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^scacchi-discepoli-.*\.png$/);

  // Bottone Copia PGN presente e cliccabile
  await expect(bruno.getByTestId('copy-pgn-btn')).toBeVisible();
  await bruno.getByTestId('copy-pgn-btn').click();

  // Pannello Recap visibile con bottone Analizza partita
  const recap = bruno.getByTestId('recap-panel');
  await expect(recap).toBeVisible();
  await recap.getByRole('button', { name: 'Analizza partita' }).click();
  await expect(recap.getByRole('button', { name: 'Rivedi' }).first()).toBeVisible({ timeout: 20_000 });
  await recap.getByRole('button', { name: 'Rivedi' }).first().click();

  // Verifica pagina /profilo per Bruno
  await bruno.goto('/profilo');
  await expect(bruno.getByTestId('kpi-games')).toHaveText('1');
  await expect(bruno.getByTestId('kpi-wins')).toHaveText('1');
  await expect(bruno.getByTestId('kpi-winrate')).toHaveText('100%');
  await expect(bruno.getByTestId('kpi-streak')).toHaveText('1');
  await expect(bruno.locator('[data-achievement-id="prima-vittoria"]')).toHaveAttribute('data-unlocked', 'true');

  // Verifica tab Traguardi nel Codex
  await bruno.getByRole('button', { name: '? Regole' }).click();
  await bruno.getByRole('tab', { name: 'Traguardi' }).click();
  await expect(bruno.locator('.codex [data-achievement-id="prima-vittoria"]')).toHaveAttribute('data-unlocked', 'true');

  await ctxAnna.close();
  await ctxBruno.close();
});
