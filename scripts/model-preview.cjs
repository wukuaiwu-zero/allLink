// Capture the offline gallery and a real save from a fresh, isolated browser profile.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const dest = path.join(root, 'build/models');
fs.mkdirSync(dest, { recursive: true });
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  const p = await browser.newPage({ viewport: { width: 1280, height: 1320 }, deviceScaleFactor: 1 });
  await p.goto(require('node:url').pathToFileURL(path.join(root, 'build/AllLink.html')).href);
  const click = key =>
    p
      .locator('[data-do="' + key + '"]')
      .first()
      .click();
  await click('space:plan');
  await click('space:edit');
  await click('space:save');
  await p.waitForSelector('.bindingControls', { state: 'detached' });
  const layout = await p.evaluate(() => JSON.parse(localStorage.getItem('alllink.demo')).layout);
  const demo = require('../clients/shared/demo.json');
  const placed = demo.devices.filter(d => d.pose);
  assert.equal(layout.bindings.length, placed.length);
  for (const d of placed) {
    const b = layout.bindings.find(b => b.entity_id === d.entity_id);
    assert.equal(b.model, d.product.key);
    assert.deepEqual([b.x, b.z, b.base, b.yaw], d.pose);
  }
  fs.writeFileSync(path.join(dest, 'layout.json'), JSON.stringify(layout, null, 2) + '\n');
  fs.copyFileSync(path.join(root, 'clients/shared/demo.json'), path.join(dest, 'demo.json'));
  await p.reload();
  await p.waitForSelector('.pin');
  assert.equal(await p.locator('.pin').count(), placed.length);
  await click('space:orbit');
  await click('space:expand');
  await p.locator('.spaceHero').screenshot({ path: path.join(dest, 'home.png') });

  await p.locator('[data-do=catalog]').first().click();
  await p.addStyleTag({
    content: `
html,body{background:#eff3ef!important;height:100%!important;}
body>*:not(#overlay){display:none!important}#overlay{position:static;display:block;background:none;padding:0;backdrop-filter:none;}
#sheet{width:100%;max-height:none;padding:35px 42px;overflow:visible;background:transparent;box-shadow:none}
#sheet>.between{display:none}.modelGrid{grid-template-columns:repeat(6,minmax(0,1fr));gap:14px;}
.modelCard{background:white;display:flex; padding:12px 12px 14px;flex-direction:column;align-items:start;gap:5px;border-radius:18px;}
.modelCard span{font-size:15px;margin-left:4px}.modelCard small{color:#526264;white-space:normal;line-height:1.3;min-height:32px;max-width:100%;font-size:12px;margin-left:4px}
.modelCard canvas{margin-bottom:5px;background:radial-gradient(circle at 35% 22%,#e4edeb,#c4d4d4);}
#sheet p.sub{font-size:15px;color:#58706e;margin:0 0 4px}
#sheet h1{font-size:31px;margin:0}
`,
  });
  await p.evaluate(() => {
    const head = document.querySelector('#sheet p.sub');
    const brands = new Set(Array.from(catalogue.products.values(), p => p.brand));
    head.textContent =
      brands.size + ' 个品牌 / ' + catalogue.products.size + ' 款设备     ·     三维示意模型按单品分别缩放';
    head.insertAdjacentHTML(
      'beforebegin',
      '<h1>AllLink　<span style="color:#13645c">智能设备图鉴</span></h1>',
    );
    document.querySelectorAll('.modelCard').forEach(el => {
      const p = catalogue.products.get(el.querySelector('canvas').dataset.model);
      el.querySelector('small').textContent = p.brand + ' · ' + p.model;
    });
  });
  await p.locator('#sheet').screenshot({ path: path.join(dest, 'devices.png') });
  console.log(
    'PASS',
    layout.survey.rooms.length,
    'rooms,',
    placed.length,
    'bindings saved and restored,',
    demo.devices.length,
    'devices',
  );
  await browser.close();
})().catch(err => {
  console.error(err);
  process.exit(1);
});
