import { expect, test } from '@playwright/test';
import { creaPartita, entraInPartita, playMove } from './helpers.ts';

const RENDER_DIR = process.env.RENDER_DIR;

test('due amici giocano fino al matto', async ({ browser }) => {
  const anna = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const bruno = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const paginaAnna = await anna.newPage();
  const paginaBruno = await bruno.newPage();

  await paginaAnna.goto('/');
  if (RENDER_DIR) await paginaAnna.screenshot({ path: `${RENDER_DIR}/01-home.png`, fullPage: true });
  await expect(paginaAnna.getByText('Scacchi dei Discepoli')).toBeVisible();
  await paginaAnna.getByRole('button', { name: 'Gioca ora' }).click();
  await expect(paginaAnna).toHaveURL(/\/gioca$/);
  await expect(paginaAnna.locator('#crea').getByRole('button', { name: 'Discepoli', exact: false })).toBeEnabled();

  const link = await creaPartita(paginaAnna, 'Anna');
  await expect(paginaAnna.locator('.share')).toContainText('Manda il link');
  if (RENDER_DIR) await paginaAnna.screenshot({ path: `${RENDER_DIR}/02-attesa-link.png`, fullPage: true });

  await paginaBruno.goto(link);
  await expect(paginaBruno.getByText('Anna ti sfida a scacchi')).toBeVisible();

  await entraInPartita(paginaBruno, link, 'Bruno');
  await expect(paginaAnna.locator('.share')).toHaveCount(0);
  await expect(paginaAnna.locator('.turn-line')).toContainText('Tocca a te');
  await expect(paginaBruno.locator('.turn-line')).toContainText('Tocca a Anna');

  await playMove(paginaAnna, 'f2', 'f3', 1);
  await playMove(paginaBruno, 'e7', 'e5', 2, 'black');
  await playMove(paginaAnna, 'g2', 'g4', 3);
  if (RENDER_DIR) await paginaAnna.screenshot({ path: `${RENDER_DIR}/03-partita-desktop.png`, fullPage: true });
  if (RENDER_DIR) await paginaBruno.screenshot({ path: `${RENDER_DIR}/04-partita-telefono.png`, fullPage: true });
  await playMove(paginaBruno, 'd8', 'h4', 4, 'black');

  await expect(paginaAnna.locator('.result-title')).toHaveText('Bruno vince');
  await expect(paginaAnna.locator('.result-detail')).toContainText('scacco matto');
  await expect(paginaBruno.locator('.result-title')).toHaveText('Bruno vince');
  await expect(paginaAnna.locator('.move-san').last()).toHaveText('Qh4#');
  if (RENDER_DIR) await paginaAnna.screenshot({ path: `${RENDER_DIR}/05-fine-partita.png`, fullPage: true });

  await expect(paginaAnna.getByRole('button', { name: 'Rivincita' })).toBeVisible();
  await paginaAnna.getByRole('button', { name: 'Rivincita' }).click();
  await expect(paginaBruno.getByRole('button', { name: 'Accetta la rivincita' })).toBeVisible();
  await paginaBruno.getByRole('button', { name: 'Accetta la rivincita' }).click();

  await expect(paginaAnna).toHaveURL(/\/partita\/[23456789a-z]{9}$/);
  await expect(paginaBruno).toHaveURL(/\/partita\/[23456789a-z]{9}$/);
  await expect(paginaAnna.locator('.turn-line')).toContainText('Tocca a Bruno');
  await expect(paginaBruno.locator('.turn-line')).toContainText('Tocca a te');

  await anna.close();
  await bruno.close();
});
