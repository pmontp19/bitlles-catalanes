// Fixed pointer paths through the real UI. Only the crown plan and haptic recorder are injected.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const [url = 'http://localhost:4173/', out = '/tmp/bitlla-feel', ...modes] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });

async function play(browser, mode) {
  const page = await browser.newPage({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    window.pulses = [];
    navigator.vibrate = pattern => { window.pulses.push(pattern); return true; };
  });
  const target = new URL(url);
  target.searchParams.set('feel', mode);
  await page.goto(target.href);
  await page.getByRole('button', { name: /Partida ràpida/ }).click({timeout:90000});
  await page.evaluate(() => { window.__bitlla.S.plan.pubilles.splice(0, 3, 0, 2, 1); });
  await page.click('[data-k="torcat"]');
  const rows = [];
  for (const [i, [dx, dy]] of [[1,306],[2,304],[0,300],[50,250],[0,320]].entries()) {
    await page.waitForFunction(() => window.__bitlla.S.phase === 'aim', null, {timeout:60000});
    await page.evaluate(() => { window.pulses.length = 0; });
    await page.mouse.move(195,700);
    await page.mouse.down();
    await page.mouse.move(195+dx,700-dy,{steps:10});
    await page.mouse.up();
    await page.waitForFunction(() => window.__bitlla.S.phase !== 'flight', null, {timeout:120000});
    const row = await page.evaluate(() => {
      const { S, field } = window.__bitlla;
      return { input:S.inputs.at(-1), pins:field().down().map(Number).join(''), phase:S.phase,
        sim:+field().time.toFixed(3), calls:window.pulses.length,
        text:document.querySelector(S.phase === 'aim' ? '#hint' : '#toast').innerText };
    });
    console.log(mode,i,row.pins,row.phase,row.calls,row.text);
    rows.push(row);
    await page.waitForTimeout(330);
    await page.screenshot({path:out+'/'+mode+'-'+i+'.png'});
    if (process.env.GOLD_ONLY === '1') break;
    if (i>=2 && row.phase === 'result') break;
  }
  fs.writeFileSync(out+'/'+mode+'.json', JSON.stringify(rows,null,2));
  await page.close();
  assert.deepEqual(errors,[]);
  assert.equal(rows[0].pins,'011111');
  assert.equal(rows[0].text, 'Bitlla d’or! · +20\nPubilla dreta\u00A0×2 · Següent\u00A0×2');
  if (process.env.GOLD_ONLY !== '1') {
    assert.equal(rows[1].pins,'111111');
    assert.equal(rows[1].text, 'Llenya · +12\nCap dreta · Bonus\u00A0×2');
    assert.equal(rows.length,5);
    assert.equal(rows[4].text, '4 bitlles · +4');
    if (mode === 'ofici') assert.match(rows[2].text, /Tomba’n una/);
  }
  return rows.map(({input,pins,phase,sim})=>({input,pins,phase,sim}));
}
(async()=>{
  const browser = await chromium.launch({channel:process.env.E2E_CHANNEL || undefined,args:['--enable-unsafe-swiftshader']});
  try {
    let baseline;
    for(const mode of modes.length ? modes : ['base','ofici','placa']) {
      const result = await play(browser,mode);
      baseline ??= result;
      assert.deepEqual(result,baseline);
    }
  } finally { await browser.close(); }
})().catch(err=>{console.error(err); process.exitCode=1;});
