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
    const shot = nom => `${process.env.SHOTS || require('node:os').tmpdir()}/campanya-${nom}.png`;
    const juga = async () => {
      for (let n = 0; n < 9; n++) {
        await p.waitForFunction(() => ['aim', 'end'].includes(window.__bitlla.S.phase), null, { timeout: 120000 });
        if (await p.evaluate(() => window.__bitlla.S.phase === 'end')) break;
        await p.mouse.move(195, 700);
        await p.mouse.down();
        await p.mouse.move(196, 440, { steps: 6 });
        await p.mouse.up();
      }
    };
    await p.goto(url + '?proves');
    await p.getByText('Campanya de Vilanova').click();
    await p.screenshot({ path: shot('jornada') });
    await p.getByText('Taller i llenya').click();
    await p.getByText('Estoca llenya').click();
    await p.getByText('Torna', { exact: true }).click();
    await p.getByText('Accepta ·').click();
    await p.click('[data-k="torcat"]');
    await juga();
    await p.getByText('Crònica de Vilanova').waitFor({ timeout: 120000 });
    const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('campanya-vilanova')));
    assert.equal(saved.jornada, 2);
    assert.equal(saved.versio, 3);
    assert.equal(saved.reserva, 1);
    assert.equal(saved.cronica.length, 1);
    assert.ok(saved.estat.alzina < 100);
    assert.equal(await p.evaluate(() => localStorage.getItem('millor')), null);
    await p.reload();
    await p.getByText('Campanya de Vilanova').click();
    await p.getByText(/Vilanova · Primavera · T1 · Jornada 2\/8/).waitFor();
    // Final de temporada amb el camp federat: es planta a 11,5 m, es veu el balanç i es continua.
    await p.evaluate(s => localStorage.setItem('campanya-vilanova', JSON.stringify(s)),
      { ...saved, jornada: 8, caixa: 14, pista: true, complerts: 3 });
    await p.reload();
    await p.getByText('Campanya de Vilanova').click();
    await p.getByText('Ves al camp federat').click();
    await p.screenshot({ path: shot('jornada-federat') });
    await p.getByText('Accepta ·').click();
    await p.click('[data-k="torcat"]');
    assert.equal(await p.evaluate(() => window.__bitlla.field().distance), 11.5);
    await juga();
    await p.getByText('Balanç de la temporada', { exact: true }).click();
    await p.getByText('Balanç de la temporada 1').waitFor();
    await p.screenshot({ path: shot('balanc') });
    await p.getByText('Comença la temporada 2').click();
    await p.getByText(/T2 · Jornada 1\/8/).waitFor();
    // La partida ràpida no hereta la distància de la campanya.
    await p.getByText('Menú', { exact: true }).click();
    await p.getByText('Partida ràpida').click();
    await p.click('[data-k="torcat"]');
    assert.equal(await p.evaluate(() => window.__bitlla.field().distance), 9.5);
    // Deute: avís abans de jugar i res per comprar.
    await p.evaluate(s => localStorage.setItem('campanya-vilanova', JSON.stringify(s)), { ...saved, caixa: -7 });
    await p.reload();
    await p.getByText('Campanya de Vilanova').click();
    await p.getByText('Tens deute').waitFor();
    await p.screenshot({ path: shot('deute') });
    await p.getByText('Taller i llenya').click();
    await p.screenshot({ path: shot('taller') });
    assert.equal(await p.getByText(/Estoca llenya|Repara /).count(), 0);
    await p.goto(url + '?proves&escenari=parc');
    await p.waitForSelector('.card');
    assert.equal(await p.getByText('Campanya de Vilanova').count(), 0);
    assert.deepEqual(errors, []);
    console.log('Campanya OK', saved.cronica);
  } finally { await b.close(); }
})();
