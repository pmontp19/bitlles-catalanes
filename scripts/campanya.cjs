// Amb npm run preview en marxa, node scripts/campanya.cjs
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  try {
    const p = await b.newPage({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    const url = process.argv[2] || 'http://localhost:4173/';
    await p.goto(url + '?proves');
    await p.getByText('Campanya de Vilanova').click();
    await p.getByText('Taller i llenya').click();
    await p.getByText('Estoca llenya').click();
    await p.getByText('Torna', { exact: true }).click();
    await p.getByText('Accepta ·').click();
    await p.click('[data-k="torcat"]');
    for (let n = 0; n < 9; n++) {
      await p.waitForFunction(() => ['aim', 'end'].includes(window.__bitlla.S.phase), null, { timeout: 120000 });
      if (await p.evaluate(() => window.__bitlla.S.phase === 'end')) break;
      await p.mouse.move(195, 700);
      await p.mouse.down();
      await p.mouse.move(196, 440, { steps: 6 });
      await p.mouse.up();
    }
    await p.getByText('Crònica de Vilanova').waitFor({ timeout: 120000 });
    const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('campanya-vilanova')));
    assert.equal(saved.jornada, 2);
    assert.equal(saved.reserva, 1);
    assert.equal(saved.cronica.length, 1);
    assert.ok(saved.estat.alzina < 100);
    assert.equal(await p.evaluate(() => localStorage.getItem('millor')), null);
    await p.reload();
    await p.getByText('Campanya de Vilanova').click();
    await p.getByText(/Vilanova · Primavera · J2/).waitFor();
    await p.goto(url + '?proves&escenari=parc');
    await p.waitForSelector('.card');
    assert.equal(await p.getByText('Campanya de Vilanova').count(), 0);
    assert.deepEqual(errors, []);
    console.log('Campanya OK', saved.cronica);
  } finally { await b.close(); }
})();
