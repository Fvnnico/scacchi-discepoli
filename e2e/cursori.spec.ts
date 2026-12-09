import { expect, test, type Locator, type Page } from '@playwright/test';
import { clickSquare, creaPartita, entraInPartita } from './helpers.ts';

// Ogni elemento interattivo del sito deve avere, su desktop con mouse, un cursore
// a tema (immagine SVG in /cursors/...) e mai il cursore di sistema di Windows.
const INTERACTIVE = [
  'a',
  'button',
  'select',
  'label',
  'input',
  'textarea',
  '[role="button"]',
  '.ability-card',
  '.draft-card',
  '.draft-btn',
  '.draft-pick',
  '.theme-chip',
  '.theme-btn',
  '.promo-choice',
  '.move-item',
  '.lobby-item',
  '.codex-tab',
  '.daily-card',
  '.home-card',
  '.mode-card',
  '.chip',
  '.segment',
  '.tab',
  '.play-tab',
  '.use-btn',
  '.ghost-button',
  '.banner-link',
  '.archive-item',
  '.mode',
  '.btn',
  '.resign-confirm-btn',
  '.promo',
  '.move-san',
  '.theme-option',
  '.chaos-toggle',
  '.emote-btn',
].join(', ');

const cursorOf = (locator: Locator) => locator.evaluate((el) => getComputedStyle(el).cursor);

/** Verifica che `body` e ogni elemento interattivo visibile della pagina usino un cursore SVG a tema. */
const checkPage = async (page: Page, label: string): Promise<number> => {
  await expect(cursorOf(page.locator('body')), `${label}: body`).resolves.toContain('/cursors/');

  const items = page.locator(INTERACTIVE);
  const total = await items.count();
  let checked = 0;
  for (let i = 0; i < total; i++) {
    const el = items.nth(i);
    if (!(await el.isVisible())) continue;
    const cursor = await cursorOf(el);
    const tag = await el.evaluate((e) => `${e.tagName}.${e.className}`.slice(0, 90));
    expect(cursor, `${label}: elemento #${i} (${tag}) -> ${cursor}`).toContain('/cursors/');
    checked++;
  }
  expect(checked, `${label}: nessun elemento interattivo visibile trovato`).toBeGreaterThan(0);
  return checked;
};

test.describe('Nessun cursore di sistema: pagine statiche', () => {
  const pagine = ['/', '/gioca', '/abilita', '/enigma', '/tempesta', '/profilo', '/tutorial'];

  for (const path of pagine) {
    test(`${path}: body e tutti gli elementi interattivi hanno un cursore a tema`, async ({ page }) => {
      await page.goto(path);
      const checked = await checkPage(page, path);
      test.info().annotations.push({ type: 'elementi-controllati', description: `${path}: ${checked}` });
    });
  }

  test('/gioca?modo=bot: il tab "Contro il Bot" usa cursori a tema', async ({ page }) => {
    await page.goto('/gioca?modo=bot');
    await checkPage(page, '/gioca?modo=bot');
  });
});

test.describe('Nessun cursore di sistema: scacchiera in partita', () => {
  test('pezzi, case, trascinamento e mosse disponibili contro il Bot', async ({ page }) => {
    await page.goto('/gioca?modo=bot');
    const form = page.locator('#bot');
    await form.getByPlaceholder('Come ti chiami').fill('Anna');
    await form.getByRole('button', { name: '1 · Apprendista', exact: false }).click();
    await form.getByRole('button', { name: 'Classica', exact: false }).click();
    await form.getByRole('button', { name: 'Sfida il Bot' }).click();
    await expect(page).toHaveURL(/\/partita\/[23456789a-z]{9}$/);
    await expect(page.locator('.turn-line')).toContainText('Tocca a te');

    // Casa vuota della scacchiera (non pezzo, non mossa disponibile): manina di chessground sostituita dal pointer a tema.
    await expect(cursorOf(page.locator('cg-board'))).resolves.toContain('/cursors/pointer.svg');

    // Pezzo trascinabile (bianco: tocca a lui muovere): cursore "presa" a tema.
    const pezzo = page.locator('cg-board piece.white').first();
    await expect(cursorOf(pezzo)).resolves.toContain('/cursors/grab.svg');

    // Durante il trascinamento: cursore "presa chiusa" a tema.
    const box = await pezzo.boundingBox();
    if (!box) throw new Error('Pezzo non trovato');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width, box.y + box.height, { steps: 5 });
    const trascinato = page.locator('cg-board piece.dragging').first();
    await expect(cursorOf(trascinato)).resolves.toContain('/cursors/grabbing.svg');
    await page.mouse.up();

    // Selezionando un pedone compaiono le case di destinazione: cursore pointer a tema.
    await clickSquare(page, 'e2', 'white');
    const destinazione = page.locator('cg-board square.move-dest').first();
    await expect(destinazione).toBeVisible();
    await expect(cursorOf(destinazione)).resolves.toContain('/cursors/pointer.svg');
    await clickSquare(page, 'e2', 'white'); // deseleziona

    await checkPage(page, 'in partita (contro il Bot)');
  });

  test('bersaglio di un\'abilità Discepoli: mirino a tema e Codex', async ({ browser }) => {
    const annaCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const brunoCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const anna = await annaCtx.newPage();
    const bruno = await brunoCtx.newPage();

    const link = await creaPartita(anna, 'Anna', '5+3', 'Discepoli');
    await entraInPartita(bruno, link, 'Bruno');
    await expect(anna.locator('.turn-line')).toContainText('Tocca a te');

    const abilita = anna.locator('.card.abilities');
    await abilita.locator('.ability-card', { hasText: 'Discepolo' }).locator('.use-btn').click();
    const mirino = anna.locator('.target-cell.is-target').first();
    await expect(mirino).toBeVisible();
    await expect(cursorOf(anna.locator('.target-layer'))).resolves.toContain('/cursors/target.svg');
    await expect(cursorOf(mirino)).resolves.toContain('/cursors/target.svg');
    await anna.keyboard.press('Escape');

    // Apre il Codex (solo in modalità Discepoli) e controlla tab/link/bottoni al suo interno.
    await anna.getByRole('button', { name: '? Regole' }).click();
    const codex = anna.getByRole('dialog', { name: 'Codex dei Discepoli' });
    await expect(codex).toBeVisible();
    await checkPage(anna, 'Codex dei Discepoli (dialog)');
    await anna.keyboard.press('Escape');
    await expect(codex).toHaveCount(0);

    await annaCtx.close();
    await brunoCtx.close();
  });

  test('premove annullabile: indicatore e bottone Annulla con cursore a tema', async ({ browser }) => {
    const annaCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const brunoCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const anna = await annaCtx.newPage();
    const bruno = await brunoCtx.newPage();

    const link = await creaPartita(anna, 'Anna');
    await entraInPartita(bruno, link, 'Bruno');
    await expect(anna.locator('.turn-line')).toContainText('Tocca a te');
    await expect(bruno.locator('.turn-line')).toContainText('Tocca a Anna');

    await clickSquare(bruno, 'e7', 'black');
    await bruno.waitForTimeout(100);
    await clickSquare(bruno, 'e5', 'black');
    const indicatore = bruno.locator('.premove-indicator');
    await expect(indicatore).toBeVisible();
    const annulla = indicatore.locator('.ghost-button', { hasText: 'Annulla' });
    await expect(cursorOf(annulla)).resolves.toContain('/cursors/pointer.svg');
    await annulla.click();
    await expect(indicatore).toHaveCount(0);

    await annaCtx.close();
    await brunoCtx.close();
  });
});
