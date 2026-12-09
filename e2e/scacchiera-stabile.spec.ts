import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { boardCenter, creaPartita, dragPiece, entraInPartita } from './helpers.ts';

const pieceSquares = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll('cg-board piece')].map((p) => (p as HTMLElement & { cgKey?: string }).cgKey));

// Il timer degli orologi ridisegna la partita ogni 200 ms: la scacchiera non deve ripartire da zero a ogni tick.
test('con l\'orologio attivo frecce e mosse in attesa del server restano dove sono', async ({ browser }) => {
  const ctx = await browser.newContext();
  const anna = await ctx.newPage();
  const brunoCtx = await browser.newContext();
  const bruno = await brunoCtx.newPage();

  let latenza = 0;
  await anna.routeWebSocket(/\/ws/, (ws) => {
    const server = ws.connectToServer();
    server.onMessage((message) => {
      if (latenza) setTimeout(() => ws.send(message), latenza);
      else ws.send(message);
    });
  });

  const link = await creaPartita(anna, 'Anna');
  await entraInPartita(bruno, link, 'Bruno');
  await expect(anna.locator('.turn-line')).toContainText('Tocca a te');

  const from = await boardCenter(anna, 'g1', 'white');
  const to = await boardCenter(anna, 'f3', 'white');
  await anna.mouse.move(from.x, from.y);
  await anna.mouse.down({ button: 'right' });
  await anna.mouse.move(to.x, to.y, { steps: 6 });
  await anna.mouse.up({ button: 'right' });
  await expect(anna.locator('svg.cg-shapes line')).toHaveCount(1);
  await anna.waitForTimeout(800);
  await expect(anna.locator('svg.cg-shapes line')).toHaveCount(1);

  latenza = 1_000;
  await dragPiece(anna, 'e2', 'e4');
  for (let i = 0; i < 4; i++) {
    await anna.waitForTimeout(150);
    const squares = await pieceSquares(anna);
    expect(squares).toContain('e4');
    expect(squares).not.toContain('e2');
  }
  await expect(anna.locator('.move')).toHaveCount(1);

  await ctx.close();
  await brunoCtx.close();
});
