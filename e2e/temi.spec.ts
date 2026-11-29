import { expect, test } from '@playwright/test';
import { creaPartita, entraInPartita } from './helpers.ts';

test('selettore temi cambia aspetto e scacchiera dal vivo e persiste al ricaricamento', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const anna = await ctx.newPage();
  const brunoCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const bruno = await brunoCtx.newPage();

  const link = await creaPartita(anna, 'Anna', '5+3', 'Discepoli');
  await entraInPartita(bruno, link, 'Bruno');
  await expect(anna.locator('.turn-line')).toContainText('Tocca a te');

  // Tema iniziale: locanda
  expect(await anna.evaluate(() => document.documentElement.dataset.theme)).toBe('locanda');

  // Apre il selettore temi e sceglie CGI Neon
  await anna.locator('.theme-trigger').click();
  await expect(anna.locator('.theme-popover')).toBeVisible();
  await expect(anna.locator('.theme-option')).toHaveCount(8);
  await anna.locator('.theme-option', { hasText: 'CGI Neon' }).click();

  expect(await anna.evaluate(() => document.documentElement.dataset.theme)).toBe('cgi-neon');
  const bgNeon = await anna.locator('cg-board').evaluate((el) => getComputedStyle(el).backgroundImage);
  expect(bgNeon).toContain('rgb(37, 43, 55)'); // #252b37
  await anna.screenshot({ path: 'test-results/tema-cgi-neon.png', fullPage: true });

  // Cambia a Pergamena Antica (tema chiaro) e verifica persistenza dopo reload
  await anna.locator('.theme-trigger').click();
  await anna.locator('.theme-option', { hasText: 'Pergamena Antica' }).click();
  expect(await anna.evaluate(() => document.documentElement.dataset.theme)).toBe('pergamena');
  await anna.screenshot({ path: 'test-results/tema-pergamena.png', fullPage: true });

  await anna.reload();
  await expect(anna.locator('.turn-line')).toContainText('Tocca a te');
  expect(await anna.evaluate(() => document.documentElement.dataset.theme)).toBe('pergamena');

  await ctx.close();
  await brunoCtx.close();
});
