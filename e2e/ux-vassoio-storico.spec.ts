import { expect, test } from '@playwright/test';
import { clickSquare, creaPartita, entraInPartita, playMove } from './helpers.ts';

test('vassoio catture, vantaggio materiale e navigazione dello storico', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const anna = await ctx.newPage();
  const brunoCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const bruno = await brunoCtx.newPage();

  const link = await creaPartita(anna, 'Anna');
  await entraInPartita(bruno, link, 'Bruno');
  await expect(anna.locator('.turn-line')).toContainText('Tocca a te');

  // Nessuna cattura ancora: il vassoio è vuoto, nessun vantaggio mostrato.
  await expect(anna.locator('.trophy-icon')).toHaveCount(0);
  await expect(anna.locator('.advantage-pill')).toHaveCount(0);

  // 1. e4 d5 2. exd5: il bianco cattura un pedone nero.
  await playMove(anna, 'e2', 'e4', 1);
  await playMove(bruno, 'd7', 'd5', 2, 'black');
  await playMove(anna, 'e4', 'd5', 3);

  await expect(anna.locator('.trophy-icon')).toHaveCount(1);
  await expect(anna.locator('.advantage-pill')).toHaveText('+1');
  await expect(bruno.locator('.trophy-icon')).toHaveCount(1);
  await expect(bruno.locator('.advantage-pill')).toHaveText('+1');

  // Naviga lo storico cliccando la prima mossa della lista.
  await anna.locator('.move-san').first().click();
  await expect(anna.locator('.banner.is-review')).toContainText('Stai rivedendo');
  await expect(anna.locator('.move-san').first()).toHaveClass(/is-current/);
  // Prima della cattura (mossa 1): il vassoio torna vuoto.
  await expect(anna.locator('.trophy-icon')).toHaveCount(0);

  // Muovere non è possibile durante la revisione.
  await clickSquare(anna, 'g1', 'white');
  await clickSquare(anna, 'f3', 'white');
  await expect(anna.locator('.move')).toHaveCount(3);

  // Freccia destra avanza di una mossa, "Home" torna alla posizione iniziale (nessuna mossa "corrente").
  await anna.keyboard.press('ArrowRight');
  await expect(anna.locator('.trophy-icon')).toHaveCount(0);
  await anna.keyboard.press('Home');
  await expect(anna.locator('.moves .move-san.is-current')).toHaveCount(0);
  await expect(anna.locator('.banner.is-review')).toBeVisible();

  // Torna al vivo dal banner: il vassoio e l'interattività tornano normali.
  await anna.locator('.banner-link').click();
  await expect(anna.locator('.banner.is-review')).toHaveCount(0);
  await expect(anna.locator('.trophy-icon')).toHaveCount(1);
  await expect(anna.locator('.turn-line')).toContainText('Tocca a Bruno');

  await ctx.close();
  await brunoCtx.close();
});

test('premove: si registra sul turno avversario, è annullabile ed esegue solo se ancora legale', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const anna = await ctx.newPage();
  const brunoCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const bruno = await brunoCtx.newPage();

  const link = await creaPartita(anna, 'Anna');
  await entraInPartita(bruno, link, 'Bruno');
  await expect(anna.locator('.turn-line')).toContainText('Tocca a te');
  await expect(bruno.locator('.turn-line')).toContainText('Tocca a Anna');

  // Bruno (nero) registra un premove mentre è ancora il turno del bianco.
  // Un piccolo intervallo fra selezione e destinazione evita che i due click
  // vengano interpretati da chessground come un unico drag.
  await clickSquare(bruno, 'e7', 'black');
  await bruno.waitForTimeout(100);
  await clickSquare(bruno, 'e5', 'black');
  await expect(bruno.locator('.premove-indicator')).toContainText('e7');
  await expect(bruno.locator('.premove-indicator')).toContainText('e5');

  // Annullabile con un click sul bottone "Annulla".
  await bruno.locator('.premove-indicator .ghost-button', { hasText: 'Annulla' }).click();
  await expect(bruno.locator('.premove-indicator')).toHaveCount(0);

  // Lo registra di nuovo: dopo la mossa del bianco, se ancora legale, parte da sola.
  await clickSquare(bruno, 'e7', 'black');
  await bruno.waitForTimeout(100);
  await clickSquare(bruno, 'e5', 'black');
  await expect(bruno.locator('.premove-indicator')).toHaveCount(1);

  // Non verifichiamo qui "esattamente 1 mossa" sulla pagina di Anna: il premove di
  // Bruno può eseguirsi così in fretta da far saltare quello stato intermedio prima
  // che l'assert lo campioni. Verifichiamo direttamente lo stato finale (2 mosse).
  await expect(anna.locator('.turn-line')).toContainText('Tocca a te');
  await clickSquare(anna, 'd2', 'white');
  await clickSquare(anna, 'd3', 'white');
  await expect(anna.locator('.move')).toHaveCount(2);
  await expect(bruno.locator('.move')).toHaveCount(2);
  await expect(bruno.locator('.premove-indicator')).toHaveCount(0);
  await expect(anna.locator('.turn-line')).toContainText('Tocca a te');

  await ctx.close();
  await brunoCtx.close();
});
