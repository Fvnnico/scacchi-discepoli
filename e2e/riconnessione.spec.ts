import { expect, test } from '@playwright/test';
import { creaPartita, entraInPartita, playMove } from './helpers.ts';

test('riconnessione, spettatore e telefono', async ({ browser }) => {
  const anna = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const bruno = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const paginaAnna = await anna.newPage();
  const paginaBruno = await bruno.newPage();

  const link = await creaPartita(paginaAnna, 'Anna', '10+0');
  await entraInPartita(paginaBruno, link, 'Bruno');

  await playMove(paginaAnna, 'e2', 'e4', 1);
  await playMove(paginaBruno, 'e7', 'e5', 2, 'black');

  await paginaBruno.reload();
  await expect(paginaBruno.locator('.move')).toHaveCount(2);
  await expect(paginaBruno.locator('.player-name').first()).toContainText('Anna');
  await expect(paginaBruno.locator('.turn-line')).toContainText('Tocca a Anna');
  await expect(paginaAnna.locator('.away')).toHaveCount(0);

  await playMove(paginaAnna, 'g1', 'f3', 3);
  await expect(paginaAnna.locator('.move-san').last()).toHaveText('Nf3');

  const spettatore = await browser.newContext({ viewport: { width: 1024, height: 1000 } });
  const paginaSpettatore = await spettatore.newPage();
  await paginaSpettatore.goto(link);
  await expect(paginaSpettatore.getByText('Stai guardando la partita.')).toBeVisible();
  await expect(paginaSpettatore).not.toHaveURL(/home/);
  await expect(paginaSpettatore.locator('.result-title')).toHaveCount(0);

  await paginaSpettatore.mouse.click(10, 10);
  await expect(paginaSpettatore.locator('.move')).toHaveCount(3);

  await anna.close();
  await bruno.close();
  await spettatore.close();
});
