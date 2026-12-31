// Run after scripts/package.py. Uses a private browser context and synthetic rooms.
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { chromium, webkit } = require('playwright');
const engine = process.env.TEST_BROWSER === 'webkit' ? webkit : chromium;
const app = pathToFileURL('build/AllLink.html').href;

function fixture() {
  const points = [
    [0, 0],
    [4, 0],
    [4, 2],
    [3, 2],
    [3, 3],
    [0, 3],
  ];
  const walls = points.map(([x, z], i) => {
    const [a, b] = points[(i + 1) % points.length];
    return {
      kind: 'wall',
      id: 'wall' + i,
      x: (a + x) / 2,
      z: (b + z) / 2,
      y: 1.4,
      h: 2.8,
      d: 0,
      w: Math.hypot(a - x, b - z),
      yaw: -Math.atan2(b - z, a - x),
    };
  });
  return {
    format: 'AllLinkScan',
    version: 1,
    unit: 'm',
    id: 'qa',
    rooms: [
      {
        id: 'local',
        name: '客厅 <b>测试</b>',
        walls,
        floors: [points],
        openings: [],
        objects: [],
        source: 'android-fixed-station',
        photos: [
          { path: 'local/photo-001.jpg', transform: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 2, 1.45, 2, 1] },
        ],
      },
    ],
  };
}
async function run() {
  const browser = await engine.launch({ args: engine === chromium ? ['--enable-unsafe-swiftshader'] : [] });
  const issues = [];
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    page.setDefaultTimeout(5000);
    page.on('pageerror', e => issues.push(e.message));
    const painted = () => page.evaluate(() => new Promise(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    const tap = async key => {
      await page
        .locator('[data-do="space:' + key + '"]')
        .first()
        .tap();
      await page.waitForSelector('body:not([aria-busy])');
      await painted();
    };
    const title = () => page.locator('.spaceHeader h2').innerText();
    const active = () => page.locator('.spaceModes [aria-pressed=true]').innerText();
    async function pixels() {
      return page.locator('#spaceStage canvas').evaluate(canvas => {
        const ctx = document.createElement('canvas').getContext('2d');
        ctx.drawImage(canvas, 0, 0, 120, 100);
        const bytes = ctx.getImageData(0, 0, 120, 100).data;
        return bytes.reduce((sum, v, i) => (i % 4 === 3 && v > 0 ? sum + 1 : sum), 0);
      });
    }
    await page.goto(app);
    await tap('orbit');
    assert.equal(await title(), '示例户型');
    assert.equal(await active(), '3D 户型');
    assert.ok((await pixels()) > 700, 'no 3D pixels');
    assert.equal(await page.locator('.spaceLabel').count(), 3);
    const stage = page.locator('#spaceStage');
    const first = page.locator('.spaceLabel').first();
    const x = async () => (await first.boundingBox()).x;
    const before = await x();
    const bounds = await stage.boundingBox();
    await page.mouse.move(38, bounds.y + 80);
    await page.mouse.down();
    await page.mouse.move(166, bounds.y + 110, { steps: 6 });
    await page.mouse.up();
    await painted();
    assert.notEqual(await x(), before);
    await tap('reset');
    if (engine === chromium) {
      const client = await page.context().newCDPSession(page);
      const fingers = delta =>
        [-1, 1].map((side, i) => ({ x: 195 + side * delta, y: Math.round(bounds.y + 110), id: i + 1 }));
      const touch = (type, touchPoints) => client.send('Input.dispatchTouchEvent', { type, touchPoints });
      const original = await pixels();
      await touch('touchStart', fingers(80));
      for (const delta of [73, 60, 50]) await touch('touchMove', fingers(delta));
      await touch('touchEnd', []);
      await painted();
      assert.ok((await pixels()) < original * 0.7, 'two-finger pinch');
      await tap('reset');
    }
    const area = await pixels();
    await tap('out');
    await painted();
    assert.ok((await pixels()) < area);
    await tap('reset');
    await first.tap();
    assert.equal(await title(), '客厅');
    assert.ok((await page.locator('.spaceHeader').innerText()).includes('层高'));
    await tap('devices');
    assert.equal(await page.locator('.card').count(), 12);
    await page.evaluate(() => window.scrollTo(0, 0));
    assert.equal(await page.evaluate(() => window.allLinkBack()), true);
    await tap('plan');
    assert.equal(await active(), '2D 平面');
    assert.ok((await pixels()) > 700);
    await tap('expand');
    assert.equal(await page.locator('.spaceHero.tall').count(), 1);
    await tap('expand');
    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    assert.equal(await active(), '2D 平面');
    const send = async payload => {
      const picker = page.waitForEvent('filechooser');
      await tap('import');
      await (
        await picker
      ).setFiles({
        name: 'scan.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(payload)),
      });
    };
    await send(fixture());
    await page.waitForSelector('[data-do="space:clear"]');
    assert.equal(await title(), '我的户型');
    assert.equal(await first.innerText(), fixture().rooms[0].name);
    assert.equal(await first.locator('b').count(), 0);
    assert.ok((await page.locator('.spaceHeader').innerText()).includes('11.0'));
    assert.ok(!(await page.evaluate(() => localStorage.getItem('alllink.spaceSurvey'))).includes('.jpg'));
    await page.reload();
    assert.equal(await title(), '我的户型');
    assert.equal(await active(), '3D 户型');
    assert.ok((await pixels()) > 700);
    await send({ format: 'bad' });
    await page.waitForSelector('#snack.bad');
    assert.equal(await title(), '我的户型');
    await tap('clear');
    assert.equal(await title(), '示例户型');
    await tap('photo');
    assert.equal(await page.locator('#interior-photo').count(), 1);
    console.log(
      'PASS',
      engine.name(),
      'model pixels, gestures, room filtering, local import, privacy and restore',
    );
    // Mimic native project selection before page startup and deletion on return.
    await page.addInitScript(() => {
      window.AllLinkChrome = {
        openScanLibrary() {},
        supportsTabs() {
          return false;
        },
        update() {},
        wallpaper() {},
      };
    });
    await page.reload();
    await page.evaluate(doc => window.allLinkHomePlan(JSON.stringify(doc), true), fixture());
    assert.equal(await title(), '我的户型');
    assert.ok((await pixels()) > 700);
    assert.equal(await page.evaluate(() => localStorage.getItem('alllink.spaceSurvey')), 'null');
    await page.reload();
    await page.evaluate(doc => window.allLinkHomePlan(JSON.stringify(doc), false), fixture());
    assert.equal(await title(), '我的户型');
    await page.evaluate(() => window.allLinkHomePlan(null, false));
    assert.equal(await active(), '实景');
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type === 'webgl' ? null : get.call(this, type, ...args);
      };
    });
    await page.reload();
    await tap('orbit');
    assert.equal(await active(), '2D 平面');
    assert.ok((await pixels()) > 700);
    assert.deepEqual(issues, []);
    console.log('PASS native selection, reload, removal and no-WebGL fallback');
  } finally {
    await browser.close();
  }
}
run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
