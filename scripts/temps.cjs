// Prova del selector amb el render real. Cal un servidor de previsualització.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
(async () => {
  const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  const dir = 'e2e-shots/temps';
  fs.mkdirSync(dir, { recursive: true });
  try {
    const p = await b.newPage({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true });
    p.setDefaultTimeout(120000);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await p.goto((process.argv[2] || 'http://localhost:4173/') + '?q=' + (process.env.QUALITAT || 'baixa'));
    const obre = () => p.getByText('Hora i temps').click();
    await obre();
    await p.selectOption('#hora', 'nit');
    await p.uncheck('#rebot');
    await p.getByText('Cancel·la').click();
    await obre();
    assert.equal(await p.inputValue('#hora'), 'tarda');
    assert.equal(await p.isChecked('#rebot'), true);
    await p.uncheck('#rebot');
    for (const [hora, temps] of [
      ['mati', 'boira'],
      ['migdia', 'sol'],
      ['tarda', 'nuvol'],
      ['vespre', 'sol'],
      ['nit', 'pluja'],
    ]) {
      await p.evaluate(
        ([hora, temps]) => {
          document.querySelector('#hora').value = hora;
          const el = document.querySelector('#temps');
          el.value = temps;
          el.dispatchEvent(new Event('change'));
        },
        [hora, temps],
      );
      await p.screenshot({ path: dir + '/' + hora + '.png' });
      console.log(hora, temps);
    }
    await p.getByText('Aplica').click();
    await p.reload();
    await obre();
    assert.equal(await p.inputValue('#hora'), 'nit');
    assert.equal(await p.inputValue('#temps'), 'pluja');
    assert.equal(await p.isChecked('#rebot'), false);
    await p.getByText('Aplica').click();
    await p.getByText('Partida ràpida').click();
    await p.click('[data-k="torcat"]');
    await p.waitForFunction(() => window.__bitlla.S.phase === 'aim');
    await p.screenshot({ path: dir + '/joc.png' });
    assert.deepEqual(errors, []);
    console.log('OK');
  } finally {
    await b.close();
  }
})();
