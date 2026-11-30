import { expect, test } from '@playwright/test';
import { entraInPartita } from './helpers.ts';

test('Home → "Gioca ora" porta a /gioca con il tab "Sfida un amico" attivo', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Gioca ora' }).click();
  await expect(page).toHaveURL(/\/gioca$/);
  await expect(page.getByRole('button', { name: 'Sfida un amico' })).toHaveClass(/is-on/);
  await expect(page.locator('#crea')).toBeVisible();
});

test('Home → "Gioca contro il Bot" porta a /gioca?modo=bot con il tab Bot attivo', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Gioca contro il Bot' }).click();
  await expect(page).toHaveURL(/\/gioca\?modo=bot$/);
  await expect(page.getByRole('button', { name: 'Contro il Bot' })).toHaveClass(/is-on/);
  await expect(page.locator('#bot')).toBeVisible();
});

test('Abbandona: conferma inline a due click, con "Annulla" che non chiude la partita', async ({ browser }) => {
  const anna = await (await browser.newContext()).newPage();
  const bruno = await (await browser.newContext()).newPage();

  await anna.goto('/gioca');
  const form = anna.locator('#crea');
  await form.getByPlaceholder('Come ti chiami').fill('Anna');
  await form.getByRole('button', { name: 'Crea partita' }).click();
  await expect(anna).toHaveURL(/\/partita\/[23456789a-z]{9}$/);
  const link = (await anna.locator('output.link').textContent())!.trim();
  await entraInPartita(bruno, link, 'Bruno');
  await expect(anna.locator('.turn-line')).toContainText('Tocca a te');

  const abbandona = anna.getByRole('button', { name: 'Abbandona', exact: true });
  await abbandona.click();
  await expect(anna.getByText('Abbandonare la partita?')).toBeVisible();

  // "Annulla" richiude la conferma senza abbandonare: la partita resta in corso.
  await anna.getByRole('button', { name: 'Annulla' }).click();
  await expect(anna.getByText('Abbandonare la partita?')).toBeHidden();
  await expect(abbandona).toBeVisible();
  await expect(anna.locator('.card.result')).toBeHidden();

  // Secondo giro: questa volta si conferma e la partita finisce per abbandono.
  await abbandona.click();
  await anna.getByRole('button', { name: 'Conferma abbandono' }).click();
  await expect(anna.locator('.card.result')).toBeVisible();
  await expect(bruno.locator('.card.result')).toBeVisible();

  await anna.close();
  await bruno.close();
});
