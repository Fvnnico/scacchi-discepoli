import { expect, test, type Page } from '@playwright/test';
import { clickSquare } from './helpers.ts';

const SHOTS = process.env.TUTORIAL_SHOTS;

const avanti = (page: Page) => page.getByRole('button', { name: 'Avanti →' });
const usaCarta = (page: Page, id: string) => page.getByTestId(`tutorial-card-${id}`).locator('.use-btn');
const imposta = async (page: Page, done: string[], current: number) => {
  await page.evaluate(([d, c]) => localStorage.setItem('sdd.tutorial', JSON.stringify({ done: d, current: c })), [done, current] as const);
  await page.reload();
};

test('tutorial: completa lezioni interattive e salva il progresso', async ({ page }) => {
  await page.goto('/tutorial');
  await expect(page.getByTestId('tutorial-title')).toHaveText('Le due fazioni');
  await expect(page.getByText('Impero', { exact: true })).toBeVisible();
  await expect(page.getByText('CGI', { exact: true })).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/tutorial-desktop-fazioni.png`, fullPage: true });

  await avanti(page).click();
  await expect(page.getByTestId('tutorial-title')).toHaveText('I 9 personaggi');
  await expect(page.locator('[data-testid="tutorial-personaggi"] .codex-card')).toHaveCount(9);
  await avanti(page).click();

  // lezione pratica: "Avanti" resta bloccato finché non si completa l'esercizio
  await expect(page.getByTestId('tutorial-title')).toHaveText('Le carte abilità (immediate)');
  await expect(avanti(page)).toBeDisabled();
  await usaCarta(page, 'fuori-dai-piedi').click();
  await expect(page.getByTestId('tutorial-ok')).toBeVisible();
  await expect(avanti(page)).toBeEnabled();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/tutorial-desktop-carta.png`, fullPage: true });
  await avanti(page).click();

  // prima una mossa normale (sbagliata) -> suggerimento; poi la carta giusta
  await expect(page.getByTestId('tutorial-title')).toHaveText('Abilità a 1 bersaglio');
  await clickSquare(page, 'f6', 'white');
  await clickSquare(page, 'f5', 'white');
  await expect(page.getByTestId('tutorial-hint')).toBeVisible();
  await page.getByRole('button', { name: 'Riprova' }).click();
  await usaCarta(page, 'al-patibolo').click();
  await clickSquare(page, 'g7', 'white');
  await expect(page.getByTestId('tutorial-ok')).toBeVisible();

  await expect(page.getByTestId('tutorial-progress-text')).toContainText('4');
  // il salvataggio avviene in un useEffect, dopo il paint del contatore
  const salvato = () => page.evaluate(() => JSON.parse(localStorage.getItem('sdd.tutorial') ?? 'null'));
  await expect
    .poll(async () => (await salvato()).done)
    .toEqual(expect.arrayContaining(['fazioni', 'personaggi', 'carte-immediate', 'un-bersaglio']));
  expect((await salvato()).current).toBe(3);

  await page.reload();
  await expect(page.getByTestId('tutorial-title')).toHaveText('Abilità a 1 bersaglio');
  await expect(page.getByTestId('tutorial-progress-text')).toContainText('4');
});

test('tutorial: colonna, Ban evasion, stallo collaterale e angoli ZEN', async ({ page }) => {
  await page.goto('/tutorial');
  await imposta(page, ['fazioni', 'personaggi', 'carte-immediate', 'un-bersaglio'], 4);
  await expect(page.getByTestId('tutorial-title')).toHaveText('Abilità a colonna');
  await usaCarta(page, 'purga-purga').click();
  await page.getByTestId('tutorial-file-a').click();
  await expect(page.getByTestId('tutorial-hint')).toBeVisible();
  await page.getByRole('button', { name: 'Riprova' }).click();
  await usaCarta(page, 'purga-purga').click();
  await page.getByTestId('tutorial-file-e').click();
  await expect(page.getByTestId('tutorial-ok')).toContainText('scacco matto');
  await avanti(page).click();

  // Ban evasion con la nuova regola: nel testo e nel gioco
  await expect(page.getByTestId('tutorial-title')).toHaveText('Il doppio salto: Ban evasion');
  await expect(page.locator('.tut-text').nth(1)).toContainText('il secondo salto cattura solo pedoni e non può dare scacco');
  await usaCarta(page, 'ban-evasion').click();
  await clickSquare(page, 'e4', 'white');
  await clickSquare(page, 'g5', 'white');
  await clickSquare(page, 'f7', 'white');
  await expect(page.getByTestId('tutorial-ok')).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/tutorial-desktop-ban-evasion.png`, fullPage: true });
  await avanti(page).click();

  // stallo collaterale: una colonna legale non basta, serve provare la D (rifiutata dal motore)
  await expect(page.getByTestId('tutorial-title')).toHaveText('Niente stallo collaterale');
  await usaCarta(page, 'purga-purga').click();
  await page.getByTestId('tutorial-file-h').click();
  await expect(page.getByTestId('tutorial-hint')).toBeVisible();
  await page.getByRole('button', { name: 'Riprova' }).click();
  await usaCarta(page, 'purga-purga').click();
  await page.getByTestId('tutorial-file-d').click();
  await expect(page.getByTestId('tutorial-ok')).toContainText('stallo collaterale vietato');
  await avanti(page).click();

  // angoli ZEN: mossa normale della Torre in a1
  await expect(page.getByTestId('tutorial-title')).toHaveText('Gli angoli ZEN');
  await clickSquare(page, 'd1', 'white');
  await clickSquare(page, 'a1', 'white');
  await expect(page.getByTestId('tutorial-ok')).toBeVisible();
});

test('tutorial: lezione finale con i link e nessun overflow orizzontale a 390px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/tutorial');
  await imposta(page, [], 9);
  await expect(page.getByTestId('tutorial-finale')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tutte le 18 abilità' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enigma del Giorno' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Gioca contro il Bot' })).toBeVisible();
  for (const indice of [0, 1, 2, 5, 7, 8, 9]) {
    await imposta(page, [], indice);
    await expect(page.getByTestId('tutorial-title')).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `overflow orizzontale lezione ${indice + 1}`).toBeLessThanOrEqual(0);
    if (SHOTS && (indice === 5 || indice === 8)) await page.screenshot({ path: `${SHOTS}/tutorial-mobile-${indice + 1}.png`, fullPage: true });
  }
});

test('tutorial: nessun overflow orizzontale a 1280px', async ({ page }) => {
  await page.goto('/tutorial');
  for (const indice of [0, 1, 5, 8, 9]) {
    await imposta(page, [], indice);
    await expect(page.getByTestId('tutorial-title')).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `overflow orizzontale lezione ${indice + 1}`).toBeLessThanOrEqual(0);
  }
});

test('ingressi al tutorial: Home, topbar e /abilita', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('home-tutorial').getByRole('button', { name: 'Impara a giocare' })).toBeVisible();
  await page.locator('header.topbar').getByRole('button', { name: 'Tutorial' }).click();
  await expect(page).toHaveURL(/\/tutorial$/);
  await page.goto('/abilita');
  await page.locator('header.topbar').getByRole('button', { name: 'Tutorial' }).click();
  await expect(page).toHaveURL(/\/tutorial$/);
});
