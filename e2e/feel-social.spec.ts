import { expect, test } from '@playwright/test';
import { creaPartita, entraInPartita, playMove } from './helpers.ts';

test('emote tra due client con icone SVG, cooldown e silenzia avversario', async ({ browser }) => {
  const anna = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const bruno = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const paginaAnna = await anna.newPage();
  const paginaBruno = await bruno.newPage();

  const link = await creaPartita(paginaAnna, 'Anna');
  await entraInPartita(paginaBruno, link, 'Bruno');
  await expect(paginaAnna.locator('.turn-line')).toContainText('Tocca a te');
  await expect(paginaBruno.locator('.turn-line')).toContainText('Tocca a Anna');

  // Tutte le 8 icone SVG delle emote si caricano correttamente nel picker.
  const icons = paginaAnna.locator('.emote-picker img.emote-icon');
  await expect(icons).toHaveCount(8);
  const loadedAll = await icons.evaluateAll((imgs) =>
    imgs.every((img) => {
      const el = img as HTMLImageElement;
      return el.complete && el.naturalWidth > 0 && el.getAttribute('src')?.startsWith('/emotes/');
    }),
  );
  expect(loadedAll).toBe(true);

  // Anna invia "Scacco!" e la vede sia lei stessa (in basso) sia Bruno (in alto).
  const btnScacco = paginaAnna.getByRole('button', { name: 'Scacco!' });
  await btnScacco.click();

  const bubbleAnna = paginaAnna.getByTestId('my-emote-bubble');
  await expect(bubbleAnna).toBeVisible();
  await expect(bubbleAnna).toContainText('Scacco!');

  // Cooldown attivo subito dopo l'invio su Anna.
  await expect(btnScacco).toBeDisabled();

  // Bolla visibile su Bruno con etichetta e icona SVG.
  const bubbleBruno = paginaBruno.locator('.emote-bubble');
  await expect(bubbleBruno).toBeVisible();
  await expect(bubbleBruno).toContainText('Scacco!');
  await expect(bubbleBruno.locator('img.emote-icon')).toHaveAttribute('src', '/emotes/scacco.svg');

  // Bruno silenzia le reazioni dell'avversario.
  await paginaBruno.getByRole('button', { name: /Silenzia le reazioni/ }).click();
  await expect(paginaBruno.getByRole('button', { name: /Reazioni avversario silenziate/ })).toBeVisible();

  // Attende la fine del cooldown (3s) e verifica che la nuova emote di Anna non appaia su Bruno.
  await expect(btnScacco).toBeEnabled({ timeout: 5_000 });
  await expect(bubbleBruno).toHaveCount(0);
  await paginaAnna.getByRole('button', { name: 'GG' }).click();
  await paginaBruno.waitForTimeout(400);
  await expect(bubbleBruno).toHaveCount(0);

  await anna.close();
  await bruno.close();
});

test('punteggio di serie nelle rivincite e interruttore audio', async ({ browser }) => {
  const anna = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const bruno = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const paginaAnna = await anna.newPage();
  const paginaBruno = await bruno.newPage();

  const link = await creaPartita(paginaAnna, 'Anna');
  await entraInPartita(paginaBruno, link, 'Bruno');

  // Interruttore audio presente nella topbar e apribile.
  const audioBtn = paginaAnna.locator('.audio-control button').first();
  await expect(audioBtn).toBeVisible();
  await audioBtn.click();
  await expect(paginaAnna.locator('.audio-popover')).toBeVisible();

  // Nessun punteggio di serie prima della prima rivincita.
  await expect(paginaAnna.locator('.series-score')).toHaveCount(0);

  // Matto rapido del barbiere: vince Bruno (Nero).
  await playMove(paginaAnna, 'f2', 'f3', 1);
  await playMove(paginaBruno, 'e7', 'e5', 2, 'black');
  await playMove(paginaAnna, 'g2', 'g4', 3);
  await playMove(paginaBruno, 'd8', 'h4', 4, 'black');

  await expect(paginaAnna.locator('.result-title')).toHaveText('Bruno vince');

  // Avvia la rivincita e verifica il punteggio di serie 0 – 1 (Anna – Bruno).
  await paginaAnna.getByRole('button', { name: 'Rivincita' }).click();
  await paginaBruno.getByRole('button', { name: 'Accetta la rivincita' }).click();

  await expect(paginaAnna.locator('.series-score')).toBeVisible();
  await expect(paginaAnna.locator('.series-score')).toContainText('Anna');
  await expect(paginaAnna.locator('.series-score')).toContainText('0 – 1');
  await expect(paginaAnna.locator('.series-score')).toContainText('Bruno');
  await expect(paginaBruno.locator('.series-score')).toContainText('0 – 1');

  await anna.close();
  await bruno.close();
});
