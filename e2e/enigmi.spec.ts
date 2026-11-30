import { expect, test } from '@playwright/test';

test.describe('Enigma del Giorno e Tempesta di Abilità', () => {
  test('apre /enigma, risolve un enigma reale giocando una carta e salva il progresso', async ({ page }) => {
    await page.goto('/enigma');
    await expect(page.getByTestId('enigma-title')).toBeVisible();

    // Seleziona enigma-01 dall'archivio (Manda la mappa -> c8 = matto in 1)
    await page.getByTestId('archive-enigma-01').click();
    await expect(page.getByTestId('enigma-title')).toHaveText('Coordinate fatali');

    // Attiva la carta Manda la mappa e clicca la casa bersaglio c8
    await page.getByTestId('puzzle-card-manda-la-mappa').click();
    await page.locator('.target-cell[data-sq="c8"]').click();

    await expect(page.getByTestId('enigma-feedback')).toContainText('Enigma risolto');
    const saved = await page.evaluate(() => localStorage.getItem('enigmaRisolti'));
    expect(Number(saved)).toBeGreaterThanOrEqual(1);
  });

  test('apre /tempesta, avvia la sessione da 3 minuti e mostra timer e punteggio', async ({ page }) => {
    await page.goto('/tempesta');
    await expect(page.getByTestId('storm-start')).toBeVisible();

    await page.getByTestId('storm-start').click();
    await expect(page.getByTestId('storm-hud')).toBeVisible();
    await expect(page.getByTestId('storm-timer')).toBeVisible();
    await expect(page.getByTestId('storm-score')).toContainText('Punti: 0');
  });
});
