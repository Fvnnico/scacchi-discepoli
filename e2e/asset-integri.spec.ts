import { expect, test } from '@playwright/test';

const PAGINE = ['/', '/gioca', '/abilita', '/enigma', '/tempesta', '/profilo', '/codex', '/tutorial'];

for (const percorso of PAGINE) {
  test(`nessuna immagine rotta né 404 su ${percorso}`, async ({ page }) => {
    const falliti: string[] = [];
    page.on('response', (res) => {
      if (res.status() >= 400) falliti.push(`${res.status()} ${res.url()}`);
    });
    await page.goto(percorso);
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(500);

    const rotte = await page.evaluate(async () => {
      const imgs = Array.from(document.images);
      await Promise.all(
        imgs.map((img) => (img.complete ? null : new Promise((r) => { img.onload = img.onerror = () => r(null); }))),
      );
      return imgs.filter((img) => img.naturalWidth === 0).map((img) => img.getAttribute('src') ?? '(senza src)');
    });

    expect(rotte, `immagini rotte su ${percorso}`).toEqual([]);
    expect(falliti, `risposte >= 400 su ${percorso}`).toEqual([]);
  });
}

test('/abilita ha la stessa topbar delle altre pagine', async ({ page }) => {
  await page.goto('/abilita');
  const topbar = page.locator('header.topbar');
  await expect(topbar.locator('.wordmark')).toContainText('Scacchi dei Discepoli');
  await expect(topbar.locator('img')).toHaveCount(0);
  await expect(topbar.locator('a')).toHaveCount(0);
});

test('asset root favicon e Open Graph rispondono 200 con content-type valido', async ({ request }) => {
  const expected: Array<[string, string]> = [
    ['/favicon.svg', 'image/svg+xml'],
    ['/og.png', 'image/png'],
    ['/og-icon.png', 'image/png'],
  ];
  for (const [url, mime] of expected) {
    const res = await request.get(url);
    expect(res.status(), `${url} deve rispondere 200`).toBe(200);
    expect(res.headers()['content-type'], `content-type di ${url}`).toContain(mime);
    expect((await res.body()).byteLength, `${url} non deve essere vuoto`).toBeGreaterThan(100);
  }
});
