// Requires Playwright. Only pair with a disposable loopback mock server.
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs');
const http = require('node:http');
const { chromium, webkit } = require('playwright');
const engine = process.env.TEST_BROWSER === 'webkit' ? webkit : chromium;
const hub = process.env.TEST_HUB,
  token = process.env.TEST_TOKEN;
const lamp = 'light.living_room_main';
// Close a test-only listener so both engines experience an actual server outage.
// Playwright WebKit's context.setOffline can reject before dispatching to a service worker.
async function testOfflineShell(page) {
  const server = http.createServer(async (req, res) => {
    const path = req.url;
    if (req.method !== 'GET' || !(path === '/' || path === '/sw.js' || path.startsWith('/static/'))) {
      res.writeHead(404).end();
      return;
    }
    try {
      const upstream = await fetch(hub + path, { redirect: 'error' });
      res.writeHead(upstream.status, {
        'Content-Type': upstream.headers.get('content-type'),
        'Cache-Control': 'no-store',
      });
      res.end(Buffer.from(await upstream.arrayBuffer()));
    } catch {
      res.writeHead(502).end();
    }
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const address = 'http://127.0.0.1:' + server.address().port + '/';
  try {
    await page.goto(address);
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated', undefined, {
      timeout: 15000,
    });
    assert.ok(await page.evaluate(async () => Boolean(await caches.match('/'))));
  } finally {
    await new Promise(resolve => {
      server.close(resolve);
      server.closeAllConnections();
    });
  }
  await assert.rejects(fetch(address));
  await page.reload();
  assert.equal(await page.locator('.card').count(), 24);
  assert.equal(await page.evaluate(fs.readFileSync('tests/native-scene.js', 'utf8')), 'PASS');
  const urls = await page.evaluate(async () => {
    const cache = await caches.open((await caches.keys()).find(k => k.startsWith('alllink-shell-')));
    return (await cache.keys()).map(request => new URL(request.url).pathname);
  });
  assert.ok(urls.includes('/static/assets/home.webp'));
  for (const name of ['studio', 'space-model', 'space-render', 'space'])
    assert.ok(urls.includes('/static/assets/' + name + '.js'));
  assert.ok(await page.locator('#interior-photo').evaluate(img => img.complete && img.naturalWidth > 0));
  assert.ok(urls.includes('/static/app.js') && !urls.some(path => path.startsWith('/api/')));
  console.log('PASS offline web app and movie scene after closing the server');
}

async function test() {
  const browser = await engine.launch({ executablePath: process.env.BROWSER_PATH });
  const errors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(5500);
    const pick = action => page.locator('[data-do="' + action + '"]:visible').first();
    const ready = () => page.waitForSelector('body:not([aria-busy])');
    const click = async a => {
      await pick(a).click();
      await ready();
    };
    const submit = async id => {
      await page.locator(id + ' button[type=submit]').click();
      await ready();
    };
    const content = async (which, text) =>
      assert.ok((await page.locator(which).innerText()).includes(text), which + ' missing ' + text);
    const check = async (d, text) =>
      assert.ok((await pick('device:' + d).innerText()).includes(text), 'missing ' + text + ' for ' + d);
    const app = pathToFileURL('build/AllLink.html').href;
    const probe = await browser.newPage();
    await probe.goto(app);
    assert.equal(await probe.evaluate(fs.readFileSync('tests/native-scene.js', 'utf8')), 'PASS');
    await probe.evaluate(() => {
      window.AllLinkChrome = {
        supportsTabs: () => false,
        update() {},
        openScanLibrary() { window.scanOpened = true; },
      };
      document.querySelector('[data-do="go:settings"]').click();
    });
    await probe.locator('[data-do="roomScan"]').click();
    await probe.waitForFunction(() => window.scanOpened === true);
    assert.ok((await probe.locator('#view').innerText()).includes('用相机对准墙角'));
    console.log('PASS Android scan library bridge');
    await probe.close();
    console.log('PASS', engine.name(), 'native scene test script');
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto(app);
    const picture = page.locator('#interior-photo');
    await picture.evaluate(img => img.decode());
    assert.ok((await picture.getAttribute('src')).startsWith('data:image/webp;base64,'));
    const stats = () => page.locator('.stat strong').allTextContents();
    assert.deepEqual(await stats(), ['24°C', '48%', '24台']);
    await page.evaluate(() => {
      const demo = JSON.parse(JSON.stringify(sampleHome));
      demo.devices.find(d => d.entity_id === 'sensor.humidity').state = 'unavailable';
      delete demo.devices.find(d => d.entity_id === 'climate.living').attributes.current_temperature;
      localStorage.setItem('alllink.demo', JSON.stringify(demo));
    });
    await page.reload();
    assert.deepEqual(await stats(), ['23台']);
    await page.evaluate(() => localStorage.removeItem('alllink.demo'));
    await page.reload();
    console.log('PASS packaged photo, sensor readings and missing data');
    const appearance = () => page.locator('html').getAttribute('data-theme');
    const finish = () => page.locator('html').getAttribute('data-finish');
    await page.waitForSelector('#glass-optics:visible');
    assert.equal(await finish(), 'liquid');
    assert.match(await page.locator('html').getAttribute('data-renderer'), /^(webgl|canvas2d)$/);
    await page.waitForFunction(() => document.querySelector('#glass-wall').width >= innerWidth);
    const wallpaper = () =>
      page.evaluate(() => document.querySelector('#glass-wall').toDataURL().slice(-600));
    const sharp = await wallpaper();
    await click('go:settings');
    assert.equal(await page.locator('[data-do="roomScan"]').count(), 0);
    await click('finish:frosted');
    assert.equal(await finish(), 'frosted');
    assert.equal(await page.locator('#glass-optics').isVisible(), false);
    assert.equal(await wallpaper(), sharp);
    await page.reload();
    assert.equal(await finish(), 'frosted');
    await click('go:settings');
    await click('finish:liquid');
    await click('go:home');
    await page.reload();
    assert.equal(await finish(), 'liquid');
    assert.equal(
      await page
        .locator('.card')
        .first()
        .evaluate(el => {
          const style = getComputedStyle(el);
          return style.backdropFilter || style.webkitBackdropFilter || 'none';
        }),
      'none',
    );
    const fallback = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await fallback.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...params) {
        return type === 'webgl' ? null : get.call(this, type, ...params);
      };
    });
    await fallback.goto(app);
    await fallback.waitForSelector('html[data-renderer=canvas2d][data-wall=ready]');
    assert.equal(await fallback.evaluate(fs.readFileSync('tests/native-scene.js', 'utf8')), 'PASS');
    await fallback.close();
    console.log('PASS liquid and frosted surfaces, shared background, persistence and 2D fallback');
    await click('theme:toggle');
    assert.equal(await appearance(), 'dark');
    await page.reload();
    assert.equal(await appearance(), 'dark');
    await click('go:settings');
    await click('theme:system');
    assert.equal(await appearance(), 'light');
    await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
    await page.waitForSelector('html[data-theme=dark]');
    await click('go:home');
    await click('filter:卧室');
    assert.equal(await page.locator('.rooms .selected .lens').count(), 1);
    assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
    await click('filter:');
    await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' });
    await page.waitForSelector('html[data-theme=light]');
    console.log('PASS theme persistence, system appearance and reduced motion');
    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        'horizontal overflow ' + width,
      );
    }
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.locator('.card').count(), 24);
    const tv = page.locator('.card').nth(3);
    const nav = page.locator('#rail');
    assert.ok((await tv.boundingBox()).y + (await tv.boundingBox()).height <= (await nav.boundingBox()).y);
    await click('run:movie');
    await check(lamp, '15%');
    await check('cover.curtain', '0%');
    await check('switch.tv', '已开启');
    await click('filter:卧室');
    assert.equal(await page.locator('.card').count(), 5);
    await click('filter:');
    await click('device:' + lamp);
    await page.locator('#sheet [data-op=set_brightness]').fill('64');
    assert.equal(
      await page
        .locator('#sheet [data-op=set_brightness]')
        .evaluate(el => el.style.getPropertyValue('--fill')),
      '64%',
    );
    await click('range:set_brightness');
    await check(lamp, '64%');
    await click('device:' + lamp);
    await page.locator('#sheet [data-op=set_color_temp]').fill('4500');
    await click('range:set_color_temp');
    await check(lamp, '64%');
    await click('device:' + lamp);
    assert.equal(await page.inputValue('#sheet [data-op=set_color_temp]'), '4500');
    await page.fill('#room', '起居室');
    await click('saveRoom');
    await page.reload();
    await check(lamp, '起居室');
    await check(lamp, '64%');
    await click('device:climate.living');
    await content('#sheet', '当前室温 24°');
    await page.selectOption('#sheet [data-op=set_hvac_mode]', 'heat');
    await click('range:set_hvac_mode');
    await click('device:climate.living');
    await page.locator('#sheet [data-op=set_temperature]').fill('24.5');
    await click('range:set_temperature');
    await check('climate.living', '制热 24.5°');
    await click('go:assistant');
    await page.fill('#chat input', '中央空调切换到制冷');
    await page.locator('#chat button.primary').click();
    await content('#sheet', '制冷');
    await click('confirm');
    await click('go:home');
    await check('climate.living', '制冷 24.5°');
    await click('go:assistant');
    await page.fill('#chat input', '客厅主灯调到35%');
    await page.locator('#chat button.primary').click();
    await content('#sheet', '35%');
    await click('confirm');
    await click('go:home');
    await check(lamp, '35%');
    await click('go:activity');
    await content('#view', '35%');
    await click('go:scenes');
    await click('create');
    await page.fill('input[name=sceneName]', '睡前');
    await page.selectOption('[data-command="light.bedside"]', 'turn_on');
    await page.selectOption('[data-command="climate.living"]', 'set_hvac_mode');
    await page.selectOption('#editor [data-op=set_hvac_mode]', 'dry');
    await submit('#editor');
    const edit = await page.locator('button[aria-label="编辑睡前"]').getAttribute('data-do');
    await click(edit);
    await page.fill('input[name=sceneName]', '读书');
    await submit('#editor');
    await click(edit.replace('edit:', 'run:'));
    await click('go:home');
    await check('light.bedside', '30%');
    await check('climate.living', '除湿');
    await click('go:scenes');
    await click(edit);
    await click('delete');
    await click('remove');
    assert.equal(await page.locator('button[aria-label="编辑读书"]').count(), 0);
    console.log('PASS offline demo controls, storage, room, confirmation, scenes and activity');
    if (hub) {
      assert.match(hub, /^http:\/\/127\.0\.0\.1:\d+$/);
      assert.ok(token);
      const verify = await page.request.get(hub + '/api/v1/state', {
        headers: { Authorization: 'Bearer ' + token },
      });
      assert.equal((await verify.json()).mode, 'mock', 'Use a mock hub only');
      await click('go:settings');
      await click('connect');
      await page.fill('[name=url]', hub);
      await page.fill('[name=key]', 'invalid-demo-test-token');
      await submit('#pair');
      await content('#snack', '密钥不正确');
      await page.fill('[name=key]', token);
      await page.check('[name=remember]');
      await submit('#pair');
      await content('#top', '模拟中枢');
      await click('run:movie');
      await check(lamp, '15%');
      await page.reload();
      await page.waitForSelector('.card');
      await check(lamp, '15%');
      await click('go:scenes');
      await click('create');
      await page.fill('[name=sceneName]', '集成测试');
      await page.fill('[name=time]', '06:37');
      await page.selectOption('[data-command="light.bedside"]', 'turn_off');
      await submit('#editor');
      await content('#view', '06:37');
      await page.locator('button[aria-label="编辑集成测试"]').last().click();
      await click('delete');
      await click('remove');
      await click('go:home');
      await page.context().setOffline(true);
      await click('refresh');
      await content('#top', '连接中断');
      assert.equal(await page.locator('.card').count(), 0);
      await click('space:plan');
      await content('.spaceHeader', '示例户型');
      await content('#top', '连接中断');
      await click('space:photo');
      await page.context().setOffline(false);
      await click('refresh');
      await check(lamp, '15%');
      await click('go:settings');
      await click('disconnect');
      await check(lamp, '35%');
      assert.equal(await page.evaluate(() => localStorage.getItem('alllink.link')), 'null');
      console.log('PASS bad token, pairing, persisted session, schedule, offline recovery, demo isolation');
      await testOfflineShell(page);
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
test().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
