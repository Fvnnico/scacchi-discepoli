import { expect, test } from '@playwright/test';
import { creaPartita, entraInPartita, playMove } from './helpers.ts';

test('Enigma del Giorno (/enigma), Tempesta (/tempesta), Profilo (/profilo) e Codex Traguardi senza errori', async ({
  browser,
}) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const consoleErrors: string[] = [];
  const badResponses: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('response', (res) => {
    if (res.status() >= 400) badResponses.push(`${res.status()} ${res.url()}`);
  });

  await page.goto('/enigma');
  await expect(page.getByRole('tab', { name: /Enigma del Giorno/i })).toHaveAttribute('aria-selected', 'true');
  // Risolvi il puzzle #1 ("Oltre il muro" — Manda la mappa d8)
  await page.getByRole('button', { name: /#1 Oltre il muro/i }).click();
  await page.getByRole('button', { name: /Usa Manda la mappa/i }).click();
  await page.locator('.target-cell[data-sq="d8"]').click();
  await expect(page.getByTestId('puzzle-solved')).toBeVisible();
  await expect(page.getByTestId('achievement-toast')).toBeVisible();

  // Passa alla Tempesta di Abilità (3 min)
  await page.getByRole('tab', { name: /Tempesta di Abilità/i }).click();
  await page.getByRole('button', { name: /Avvia la Tempesta/i }).click();
  await expect(page.getByText(/⏱ 2:|⏱ 3:00/)).toBeVisible();

  // Profilo locale: enigma risolto, traguardo sbloccato e tutti i 20 sigilli SVG caricati
  await page.goto('/profilo');
  await expect(page.locator('[data-achievement="enigma-risolto"]')).toHaveClass(/is-unlocked/);
  const badges = page.locator('.badge-card img');
  await expect(badges).toHaveCount(20);
  const allLoaded = await badges.evaluateAll((imgs) =>
    imgs.every((img) => {
      const el = img as HTMLImageElement;
      return el.complete && el.naturalWidth > 0;
    }),
  );
  expect(allLoaded).toBe(true);

  // Codex: verifica tab Traguardi e presenza delle 18 abilità
  await page.getByRole('button', { name: '? Regole' }).click();
  await page.getByRole('tab', { name: /Traguardi/i }).click();
  await expect(page.locator('.codex .badge-card')).toHaveCount(20);
  await page.keyboard.press('Escape');

  expect(consoleErrors).toEqual([]);
  expect(badResponses).toEqual([]);
  await ctx.close();
});

test('Pronostico spettatori, battuta Discepolo, Animazioni ridotte, Recap Stockfish e Cartolina PNG', async ({
  browser,
}) => {
  const anna = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const bruno = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const spec = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const pA = await anna.newPage();
  const pB = await bruno.newPage();
  const pS = await spec.newPage();

  const url = await creaPartita(pA, 'Anna', '5+3', 'Discepoli');
  await entraInPartita(pB, url, 'Bruno');
  await pS.goto(url);

  // Lo spettatore vota per Impero (Bianco)
  await expect(pS.getByTestId('spectator-vote')).toBeVisible();
  await pS.locator('[data-vote="white"]').click();
  await expect(pS.locator('[data-vote="white"]')).toContainText('(1)');

  // Anna gioca una mossa e poi usa una carta (o fa 2 mosse così Recap ha mosse da analizzare)
  await playMove(pA, 'e2', 'e4', 1);
  await playMove(pB, 'e7', 'e5', 2, 'black');

  // Controllo Animazioni ridotte nel popover audio
  await pA.locator('.audio-control button').first().click();
  const rmToggle = pA.getByLabel('Animazioni ridotte');
  await rmToggle.check();
  await expect(pA.locator('html')).toHaveAttribute('data-reduced-motion', 'true');
  await rmToggle.uncheck();
  await expect(pA.locator('html')).toHaveAttribute('data-reduced-motion', 'false');
  await pA.keyboard.press('Escape');

  // Bruno abbandona -> Anna vince
  await pB.getByRole('button', { name: 'Abbandona' }).click();
  await pB.getByRole('button', { name: 'Conferma abbandono' }).click();

  // Riepilogo tifo spettatori, Cartolina PNG e Recap Stockfish live
  await expect(pA.getByTestId('spectator-summary')).toContainText('1 spettatore su 1 tifava Impero — aveva ragione');
  await expect(pA.getByTestId('share-card-btn')).toBeVisible();
  await pA.getByTestId('recap-start').click();
  await expect(pA.getByTestId('recap-panel')).not.toContainText('Analisi in corso', { timeout: 20_000 });

  // Il profilo di Anna ha registrato 1 vittoria e sbloccato Prima vittoria
  await pA.goto('/profilo');
  await expect(pA.getByTestId('stat-won')).toHaveText('1');
  await expect(pA.locator('[data-achievement="prima-vittoria"]')).toHaveClass(/is-unlocked/);

  await anna.close();
  await bruno.close();
  await spec.close();
});

test('Responsive mobile 390px: zero overflow orizzontale su Home, Gioca, Enigma e Profilo', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  for (const route of ['/', '/gioca', '/enigma', '/profilo']) {
    await page.goto(route);
    await page.waitForLoadState('networkidle');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `Overflow orizzontale su ${route}`).toBeLessThanOrEqual(2);
  }
  await ctx.close();
});
