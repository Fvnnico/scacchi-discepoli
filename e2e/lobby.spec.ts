import { expect, test } from '@playwright/test';
import { creaPartita } from './helpers.ts';

test('crea una stanza pubblica e la trova in lobby', async ({ browser }) => {
  const anna = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const bruno = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const paginaAnna = await anna.newPage();
  const paginaBruno = await bruno.newPage();

  // Discepoli è pubblica di default: appare subito nella lobby, senza dover toccare la visibilità.
  await creaPartita(paginaAnna, 'Anna', '5+3', 'Discepoli');

  await paginaBruno.goto('/lobby');
  const stanza = paginaBruno.locator('.room-card', { hasText: 'Anna aspetta uno sfidante' });
  await expect(stanza).toBeVisible({ timeout: 10_000 });

  await stanza.getByRole('button', { name: 'Entra' }).click();
  await expect(paginaBruno.locator('.challenge')).toBeVisible();
  await paginaBruno.getByPlaceholder('Come ti chiami').fill('Bruno');
  await paginaBruno.getByRole('button', { name: 'Entra nella partita' }).click();

  await expect(paginaAnna.locator('.turn-line')).toContainText('Tocca a te');
  await expect(paginaBruno.locator('.turn-line')).toContainText('Tocca a Anna');

  await anna.close();
  await bruno.close();
});
