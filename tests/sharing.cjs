// Use a disposable loopback mock instance. Two isolated browser profiles and an owner-only invite.
const assert = require('node:assert/strict');
const { chromium, webkit } = require('playwright');
const hub = process.env.TEST_HUB,
  key = process.env.TEST_TOKEN;
const engine = process.env.TEST_BROWSER === 'webkit' ? webkit : chromium;
async function run() {
  assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(hub));
  const browser = await engine.launch({ args: engine === chromium ? ['--enable-unsafe-swiftshader'] : [] });
  try {
    const owner = await browser.newPage({ viewport: { width: 1100, height: 930 } });
    const member = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    for (const page of [owner, member]) {
      page.setDefaultTimeout(6500);
      page.on('pageerror', e => errors.push(e.message));
    }
    const state = async () =>
      (
        await owner.request.get(hub + '/api/v1/state', { headers: { Authorization: 'Bearer ' + key } })
      ).json();
    assert.equal((await state()).mode, 'mock');
    const click = async (page, action) => {
      await page
        .locator('[data-do="' + action + '"]')
        .first()
        .click();
      await page.waitForSelector('body:not([aria-busy])');
    };
    await owner.goto(hub);
    await click(owner, 'connect');
    await owner.fill('[name=key]', key);
    await owner.click('#pair button[type=submit]');
    await owner.waitForSelector('#overlay[hidden]', { state: 'attached' });
    await click(owner, 'catalog');
    assert.equal(await owner.locator('canvas[data-model]').count(), 24);
    const painted = await owner.locator('canvas[data-model]').evaluateAll(all =>
      all.every(c =>
        c
          .getContext('2d')
          .getImageData(0, 0, c.width, c.height)
          .data.some(v => v > 0),
      ),
    );
    assert(painted);
    await click(owner, 'model:fan');
    await owner.waitForSelector('.turntable');
    await owner.locator('#sheet').screenshot({ path: 'build/model-fan.png' });
    await click(owner, 'close');
    await click(owner, 'space:plan');
    await click(owner, 'space:edit');
    const stage = await owner.locator('#spaceStage').boundingBox();
    const marker = await owner.locator('.pin[aria-label="客厅主灯"]').boundingBox();
    await owner.mouse.move(marker.x + marker.width / 2, marker.y + marker.height / 2);
    await owner.mouse.down();
    await owner.mouse.move(stage.x + stage.width * 0.45, stage.y + stage.height * 0.61, { steps: 8 });
    await owner.mouse.up();
    await click(owner, 'space:save');
    await owner.waitForSelector('.bindingControls', { state: 'detached' });
    const saved = await state();
    assert(saved.layout?.bindings.length >= 20);
    const lamp = 'light.living_room_main';
    const pos = saved.layout.bindings.find(b => b.entity_id === lamp);
    assert(pos.x !== 2.22 && pos.z !== 2.32);
    assert.equal(await owner.locator('.spaceHeader h2').innerText(), '共享户型');
    await click(owner, 'space:orbit');
    await click(owner, 'space:expand');
    await owner.locator('.spaceHero').screenshot({ path: 'build/shared-house.png' });
    await click(owner, 'go:settings');
    await click(owner, 'members');
    await click(owner, 'grant');
    await owner.fill('#grant input[name=member]', '访客');
    await owner.check('#grant input[value="' + lamp + '"]');
    await owner.check('#grant input[name=layout]');
    await owner.selectOption('#grant select', 'operator');
    await owner.click('#grant button.primary');
    await owner.waitForSelector('#inviteQR');
    const url = await owner.inputValue('#sheet input[readonly]');
    assert(!url.includes(key));
    await member.goto(url);
    await member.click('#join button');
    await member.waitForSelector('#overlay[hidden]', { state: 'attached' });
    assert.equal(await member.locator('.card').count(), 1);
    await click(member, 'space:plan');
    await member.waitForSelector('.pin');
    assert.equal(await member.locator('.pin').count(), 1);
    assert.equal(await member.locator('.spaceHeader h2').innerText(), '共享户型');
    const expected = await member.evaluate(pos => {
      const area = document.querySelector('#spaceStage');
      const plan = spaceModel.load(null).view;
      const v = spaceRender.camera(plan, area.clientWidth, area.clientHeight, {
        pitch: Math.PI / 2,
        yaw: 0,
        zoom: 1,
        dx: 0,
        dy: 0,
      });
      const [x, y] = v.project([pos.x - plan.offset[0], pos.z - plan.offset[1]]);
      const pin = area.querySelector('.pin');
      return Math.hypot(x - pin.offsetLeft, y - pin.offsetTop);
    }, pos);
    assert(expected < 1, 'shared device pin must match the published world position');
    await click(owner, 'close');
    await click(owner, 'go:home');
    await click(owner, 'run:movie');
    await member.waitForFunction(() => document.querySelector('.card').innerText.includes('15%'));
    await member.locator('.pin').click();
    await member.waitForSelector('#sheet [data-op=set_brightness]');
    await member.locator('#sheet [data-op=set_brightness]').fill('46');
    await click(member, 'range:set_brightness');
    await owner.waitForFunction(() => document.querySelector('.card').innerText.includes('46%'));
    await click(owner, 'go:settings');
    await click(owner, 'members');
    await click(owner, 'revoke:0');
    await click(owner, 'revokeNow:0');
    await member.waitForFunction(() => document.querySelector('#top').innerText.includes('连接中断'));
    assert.equal(await member.locator('.card').count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      'PASS',
      engine.name(),
      '24 model previews, publish layout, QR invitation, scoped pairing, two-way websocket state, revoke',
    );
  } finally {
    await browser.close();
  }
}
run().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
