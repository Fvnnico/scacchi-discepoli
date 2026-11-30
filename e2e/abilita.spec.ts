import { expect, test } from '@playwright/test';

test('la pagina /abilita mostra tutte le 18 abilità con difficoltà d uso e filtri', async ({ page }) => {
  await page.goto('/abilita');
  await expect(page.getByRole('heading', { name: 'Tutte le Abilità dei Discepoli' })).toBeVisible();
  await expect(page.locator('.ability-catalog-card')).toHaveCount(18);

  await page.getByRole('button', { name: /Difficile \(5\)/ }).click();
  await expect(page.locator('.ability-catalog-card')).toHaveCount(5);

  await page.getByPlaceholder('Cerca abilità, personaggio o effetto…').fill('Cannonata');
  await expect(page.locator('.ability-catalog-card')).toHaveCount(1);
  await expect(page.locator('.ability-catalog-card').first()).toContainText('Cannonata');
  await expect(page.locator('.ability-catalog-card').first()).toContainText('Difficile');
});
