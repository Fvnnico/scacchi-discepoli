import { expect, test } from '@playwright/test';
import { clickSquare, creaPartita, entraInPartita } from './helpers.ts';

test('due amici giocano a Discepoli e usano due abilità diverse', async ({ browser }) => {
  const anna = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const bruno = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const paginaAnna = await anna.newPage();
  const paginaBruno = await bruno.newPage();

  const link = await creaPartita(paginaAnna, 'Anna', '5+3', 'Discepoli');
  await entraInPartita(paginaBruno, link, 'Bruno');
  await expect(paginaAnna.locator('.turn-line')).toContainText('Tocca a te');

  // Selezionando un pedone devono comparire ENTRAMBE le destinazioni (1 e 2 passi, casa chiara e scura).
  await clickSquare(paginaAnna, 'e2', 'white');
  await expect(paginaAnna.locator('square.move-dest')).toHaveCount(2);
  const dotBg = await paginaAnna.locator('square.move-dest').first().evaluate((el) => getComputedStyle(el).backgroundImage);
  expect(dotBg).toContain('210, 158, 60');
  await clickSquare(paginaAnna, 'e2', 'white'); // deseleziona, non muove

  // Anche il cavallo in g1 (casa chiara -> salta solo su case scure f3/h3) deve mostrare 2 destinazioni visibili.
  await clickSquare(paginaAnna, 'g1', 'white');
  await expect(paginaAnna.locator('square.move-dest')).toHaveCount(2);
  await clickSquare(paginaAnna, 'g1', 'white');

  // Le carte in mano su desktop devono vedersi tutte senza scroll orizzontale.
  const handOverflow = await paginaAnna.locator('.hand-fan').evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(handOverflow).toBeLessThanOrEqual(2);

  // Anna (bianco) usa Rivolta: scegliendo un pedone da far avanzare di una casa.
  const abilitaAnna = paginaAnna.locator('.card.abilities');
  await expect(abilitaAnna).toBeVisible();
  await abilitaAnna.locator('.ability-card', { hasText: 'Discepolo' }).locator('.use-btn').click();
  await abilitaAnna.getByRole('button', { name: 'a2', exact: true }).click();
  await abilitaAnna.getByRole('button', { name: 'Conferma', exact: true }).click();
  await expect(paginaAnna.locator('.move-san').last()).toContainText('Rivolta');
  await expect(paginaBruno.locator('.move-san').last()).toContainText('Rivolta');
  await expect(paginaBruno.locator('.turn-line')).toContainText('Tocca a te');

  // Bruno (nero) apre la diagonale f8-a3 e usa Comunicato in maiuscolo: l'alfiere elimina il pedone in a3, senza bersaglio da scegliere.
  await clickSquare(paginaBruno, 'e7', 'black');
  await clickSquare(paginaBruno, 'e6', 'black');
  await expect(paginaAnna.locator('.turn-line')).toContainText('Tocca a te');
  await clickSquare(paginaAnna, 'h2', 'white');
  await clickSquare(paginaAnna, 'h3', 'white');
  const abilitaBruno = paginaBruno.locator('.card.abilities');
  await expect(abilitaBruno).toBeVisible();
  await expect(paginaBruno.locator('.turn-line')).toContainText('Tocca a te');
  await abilitaBruno.locator('.ability-card', { hasText: 'Crista' }).locator('.use-btn').click();
  await expect(paginaBruno.locator('.move-san').last()).toContainText('Comunicato in maiuscolo');
  await expect(paginaAnna.locator('.move-san').last()).toContainText('Comunicato in maiuscolo');
  await expect(paginaAnna.locator('.move')).toHaveCount(4);

  // Nessun pezzo (re, donna e pedoni compresi) deve restare sull'immagine di default (cburnett).
  const immaginiPezzi = await paginaAnna.locator('piece').evaluateAll((els) =>
    els.map((el) => getComputedStyle(el).backgroundImage),
  );
  expect(immaginiPezzi.length).toBeGreaterThan(0);
  for (const immagine of immaginiPezzi) expect(immagine).not.toContain('/pieces/cburnett/');

  // La scacchiera deve avere case chiare e scure, non un unico colore piatto.
  const sfondoScacchiera = await paginaAnna.locator('cg-board').first().evaluate((el) => getComputedStyle(el).backgroundImage);
  const coloriScacchiera = new Set(sfondoScacchiera.match(/rgb\([^)]+\)/g));
  expect(coloriScacchiera.size).toBeGreaterThanOrEqual(2);

  // Screenshot finale con un pezzo selezionato e le destinazioni visibili.
  await clickSquare(paginaAnna, 'b1', 'white');
  await expect(paginaAnna.locator('square.move-dest').first()).toBeVisible();
  await paginaAnna.screenshot({ path: 'test-results/discepoli-screenshot.png', fullPage: true });

  await anna.close();
  await bruno.close();
});

test('i bersagli di Rivolta si scelgono cliccando sulla scacchiera e il Codex si apre', async ({ browser }) => {
  const anna = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const bruno = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const paginaAnna = await anna.newPage();
  const paginaBruno = await bruno.newPage();
  const link = await creaPartita(paginaAnna, 'Anna', '5+3', 'Discepoli');
  await entraInPartita(paginaBruno, link, 'Bruno');
  await expect(paginaAnna.locator('.turn-line')).toContainText('Tocca a te');

  await paginaAnna.getByRole('button', { name: '? Regole' }).click();
  const codex = paginaAnna.getByRole('dialog', { name: 'Codex dei Discepoli' });
  await expect(codex).toContainText('Pescata su scacco');
  await expect(codex.locator('.codex-card')).toHaveCount(9);
  await paginaAnna.screenshot({ path: 'test-results/codex.png' });
  await paginaAnna.keyboard.press('Escape');
  await expect(codex).toHaveCount(0);

  const abilita = paginaAnna.locator('.card.abilities');
  await abilita.locator('.ability-card', { hasText: 'Discepolo' }).locator('.use-btn').click();
  await expect(paginaAnna.locator('.target-cell.is-target').first()).toBeVisible();

  // Esc annulla e riporta alla mano
  await paginaAnna.keyboard.press('Escape');
  await expect(paginaAnna.locator('.target-layer')).toHaveCount(0);

  await abilita.locator('.ability-card', { hasText: 'Discepolo' }).locator('.use-btn').click();
  await paginaAnna.locator('.target-cell[data-sq="a2"]').click();
  await paginaAnna.locator('.target-cell[data-sq="b2"]').click();
  await expect(paginaAnna.locator('.target-cell.is-chosen')).toHaveCount(2);
  await paginaAnna.screenshot({ path: 'test-results/bersagli-rivolta.png' });
  await abilita.getByRole('button', { name: 'Conferma', exact: true }).click();
  await expect(paginaAnna.locator('.move-san').last()).toContainText('Rivolta');
  await expect(paginaBruno.locator('.move-san').last()).toContainText('Rivolta');
});
