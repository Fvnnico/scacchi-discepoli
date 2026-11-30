import { expect, test, type Page } from '@playwright/test';
import { clickSquare, creaPartita, dragPiece, entraInPartita } from './helpers.ts';

const arti = (page: Page, classi: string) =>
  page.locator(`piece.${classi}`).evaluateAll((els) =>
    els
      .filter((el) => !el.classList.contains('ghost'))
      .map((el) => /\/([wb][A-Z]2?)\.svg/.exec((el as HTMLElement).style.backgroundImage)?.[1] ?? 'none')
      .sort(),
  );

const verifica = async (page: Page) => {
  await expect.poll(() => arti(page, 'white.knight')).toEqual(['wN', 'wN2']);
  await expect.poll(() => arti(page, 'white.bishop')).toEqual(['wB', 'wB2']);
  await expect.poll(() => arti(page, 'white.rook')).toEqual(['wR', 'wR2']);
  await expect.poll(() => arti(page, 'black.knight')).toEqual(['bN', 'bN2']);
};

test('Looping, Living e Jodus mantengono il proprio sprite dopo click e drag', async ({ browser }) => {
  const anna = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const bruno = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const a = await anna.newPage();
  const b = await bruno.newPage();
  const link = await creaPartita(a, 'Anna', '5+3', 'Discepoli');
  await entraInPartita(b, link, 'Bruno');
  await expect(a.locator('.turn-line')).toContainText('Tocca a te');
  await verifica(a);

  const nera = async (from: string, to: string, n: number) => {
    await expect(b.locator('.turn-line')).toContainText('Tocca a te');
    await clickSquare(b, from, 'black');
    await clickSquare(b, to, 'black');
    await expect(a.locator('.move')).toHaveCount(n);
  };

  // 1. Cavallo g1-f3 (click), controllo subito, senza attendere
  await clickSquare(a, 'g1');
  await clickSquare(a, 'f3');
  await verifica(a);
  await expect(a.locator('.move')).toHaveCount(1);
  await verifica(a);
  await nera('a7', 'a6', 2);
  await verifica(a);
  await verifica(b);

  // 2. pedone e4, poi Alfiere f1-c4 (drag)
  await a.waitForTimeout(100);
  await expect(a.locator('.turn-line')).toContainText('Tocca a te');
  await clickSquare(a, 'e2');
  await clickSquare(a, 'e4');
  await expect(a.locator('.move')).toHaveCount(3);
  await nera('a6', 'a5', 4);
  await expect(a.locator('.turn-line')).toContainText('Tocca a te');
  await dragPiece(a, 'f1', 'c4');
  await verifica(a);
  await expect(a.locator('.move')).toHaveCount(5);
  await verifica(a);
  await nera('a5', 'a4', 6);

  // 3. Torre h1-g1 (drag), poi cavallo in drag f3-g5
  await expect(a.locator('.turn-line')).toContainText('Tocca a te');
  await dragPiece(a, 'h1', 'g1');
  await verifica(a);
  await expect(a.locator('.move')).toHaveCount(7);
  await verifica(a);
  await nera('a4', 'a3', 8);
  await verifica(a);
  await verifica(b);

  // 4. Review: indietro e avanti non cambiano le coppie dei pezzi presenti
  await a.keyboard.press('ArrowLeft');
  await verifica(a);
  await a.keyboard.press('Home');
  await verifica(a);
  await a.keyboard.press('End');
  await verifica(a);
});

test('l\'identità dei pezzi regge a inversione scacchiera', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const a = await ctx.newPage();
  await creaPartita(a, 'Solo', '5+3', 'Discepoli');
  await verifica(a);
});
