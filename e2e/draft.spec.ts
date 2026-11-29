import { spawn } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { clickSquare, creaPartita, entraInPartita } from './helpers.ts';

const waitForHealth = async (url: string): Promise<void> => {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${url}/health`);
      if (res.ok) return;
    } catch {
      // server ancora in avvio
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error('Server di prova draft non pronto in tempo');
};

test('bozza interattiva 1-2-2-1 senza auto-draft sblocca la partita e permette di muovere', async ({ browser }) => {
  const port = 3299;
  const baseUrl = `http://127.0.0.1:${port}`;
  const server = spawn(process.execPath, ['dist/server/main.js'], {
    env: { ...process.env, PORT: String(port), DATA_DIR: '', DISCEPOLI_AUTO_DRAFT: '' },
    stdio: 'pipe',
  });

  try {
    await waitForHealth(baseUrl);
    const anna = await browser.newContext({ baseURL: baseUrl, viewport: { width: 1280, height: 900 } });
    const bruno = await browser.newContext({ baseURL: baseUrl, viewport: { width: 390, height: 844 } });
    const paginaAnna = await anna.newPage();
    const paginaBruno = await bruno.newPage();

    const link = await creaPartita(paginaAnna, 'Anna', '5+3', 'Discepoli');
    await entraInPartita(paginaBruno, link, 'Bruno');

    // Entrambi devono vedere subito la schermata di bozza (non la scacchiera bloccata a 5:00).
    await expect(paginaAnna.locator('.draft-screen')).toBeVisible();
    await expect(paginaBruno.locator('.draft-screen')).toBeVisible();
    await expect(paginaAnna.locator('.draft-title')).toContainText('Tocca a te');
    await expect(paginaBruno.locator('.draft-title')).toContainText('Anna sta scegliendo');

    const scegli = async (pagina: typeof paginaAnna, testoCarta: string) => {
      await pagina.locator('.draft-card', { hasText: testoCarta }).locator('button.use-btn').click();
    };

    // Ordine serpentina 1-2-2-1: Bianco, Nero, Nero, Bianco, Bianco, Nero.
    await scegli(paginaAnna, 'Rivolta');
    await expect(paginaBruno.locator('.draft-title')).toContainText('Tocca a te');
    await scegli(paginaBruno, 'Ronin');
    await expect(paginaBruno.locator('.draft-title')).toContainText('Tocca ancora a te');
    await scegli(paginaBruno, 'Comunicato in maiuscolo');
    await expect(paginaAnna.locator('.draft-title')).toContainText('Tocca a te');
    await scegli(paginaAnna, 'Purga Purga');
    await expect(paginaAnna.locator('.draft-title')).toContainText('Tocca ancora a te');
    await scegli(paginaAnna, 'Al Patibolo');
    await expect(paginaBruno.locator('.draft-title')).toContainText('Tocca a te');
    await scegli(paginaBruno, 'Ban evasion');

    // A bozza finita, la scacchiera appare, il turno è di Anna e le mosse funzionano davvero.
    await expect(paginaAnna.locator('.draft-screen')).toBeHidden();
    await expect(paginaAnna.locator('.turn-line')).toContainText('Tocca a te');
    await clickSquare(paginaAnna, 'e2', 'white');
    await clickSquare(paginaAnna, 'e4', 'white');
    await expect(paginaAnna.locator('.move-san').first()).toHaveText('e4');
    await expect(paginaBruno.locator('.turn-line')).toContainText('Tocca a te');

    await anna.close();
    await bruno.close();
  } finally {
    server.kill();
  }
});
