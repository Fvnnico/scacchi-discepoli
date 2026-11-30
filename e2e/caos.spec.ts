import { expect, test } from '@playwright/test';
import { creaPartita, entraInPartita } from './helpers.ts';

test('partita Discepoli con Modalità Caos mostra il badge del modificatore a entrambi', async ({ browser }) => {
  const anna = await (await browser.newContext()).newPage();
  const bruno = await (await browser.newContext()).newPage();
  await anna.goto('/gioca');
  const form = anna.locator('#crea');
  await form.getByPlaceholder('Come ti chiami').fill('Anna');
  await form.getByRole('button', { name: '5+3', exact: true }).click();
  await form.getByRole('button', { name: 'Discepoli', exact: false }).click();
  await form.getByLabel('Modalità Caos', { exact: false }).check();
  await form.getByRole('button', { name: 'Crea partita' }).click();
  await expect(anna).toHaveURL(/\/partita\/[23456789a-z]{9}$/);
  const link = (await anna.locator('output.link').textContent())!.trim();
  await entraInPartita(bruno, link, 'Bruno');

  for (const pagina of [anna, bruno]) {
    const badge = pagina.getByTestId('chaos-badge');
    await expect(badge).toBeVisible();
    await expect(badge).toContainText('Caos ·');
  }
});

test('senza Caos non c è nessun badge', async ({ browser }) => {
  const anna = await (await browser.newContext()).newPage();
  const bruno = await (await browser.newContext()).newPage();
  const link = await creaPartita(anna, 'Anna', '5+3', 'Discepoli');
  await entraInPartita(bruno, link, 'Bruno');
  await expect(anna.locator('.topbar')).toBeVisible();
  await expect(anna.getByTestId('chaos-badge')).toHaveCount(0);
});
