import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';
import { startAppServer } from '../server.mjs';

const host = await startAppServer(0);
try {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch({ executablePath: engine === chromium ? process.env.CHROMIUM_PATH : undefined });
    try {
      const page = await browser.newPage({ viewport: { width: 1024, height: 768 }, hasTouch: true });
      page.setDefaultTimeout(8000);
      await page.goto(host.origin);
      await page.locator('.storage-card[data-ready="true"]').waitFor();
      const click = name => page.getByRole('button', { name, exact: true }).click();
      const frame = page.locator('iframe');
      const body = page.frameLocator('iframe').locator('body');
      const zoom = page.locator('.zoom-fit');
      async function open(name, html) {
        if (await frame.count()) {
          await click('Blatt schließen');
          await frame.waitFor({ state: 'detached' });
          await page.locator('.main>.toolbar').waitFor();
        }
        await page.getByLabel('HTML-Arbeitsblatt auswählen').setInputFiles({
          name: name + '.html', mimeType: 'text/html',
          buffer: Buffer.from('<!doctype html><title>' + name + '</title>' + html + '<script>void 0</script>')
        });
        await body.waitFor();
      }
      const percent = n => page.waitForFunction(value => document.querySelector('.zoom-fit')?.textContent === value + ' %', n);
      async function fits() {
        const box = await frame.boundingBox(), size = page.viewportSize();
        assert(box.y <= 60 && box.height >= size.height - 61 && box.y + box.height <= size.height + 1);
        assert(box.x >= -1 && box.x + box.width <= size.width + 1);
        assert(await body.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth + 1));
      }
      await open('Papier', '<style>body{margin:0}.page{margin:auto;width:794px;height:1123px}input{width:44px;height:44px;margin:80px}</style><main class="page"><input type="checkbox" id="check"></main>');
      await percent(64);
      await fits();
      await page.setViewportSize({ width: 390, height: 844 });
      await percent(49);
      await fits();
      await click('Vergrößern');
      await percent(61);
      await click('Ganze Seite einpassen');
      await percent(49);
      await page.waitForTimeout(650);
      const box = await frame.boundingBox();
      const point = await body.evaluate(() => {
        const r = document.querySelector('#check').getBoundingClientRect();
        return [(r.x + r.width / 2) / innerWidth, (r.y + r.height / 2) / innerHeight];
      });
      const x = box.x + box.width * point[0], y = box.y + box.height * point[1];
      if (engine === webkit) await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
      await page.frameLocator('iframe').locator('#check:checked').waitFor();
      await body.evaluate(() => document.querySelector('.page').remove());
      await percent(100);
      await page.setViewportSize({ width: 1024, height: 768 });
      await open('Lang', '<div class="page" style="height:1123px">1</div><div class="page" style="height:1123px">2</div>');
      await page.waitForTimeout(1100);
      await percent(100);
      await click('Ganze Seite einpassen');
      await percent(32);
      await click('Weitere Aktionen');
      await click('An Breite anpassen');
      await percent(100);
      await open('Flex', '<div class="page" style="min-height:100vh">Flex</div>');
      await page.waitForTimeout(2100);
      assert(parseInt(await zoom.innerText()) >= 97);
      console.log(engine.name(), browser.version(), 'fit, rotation, pointer, zoom, shrink, long pages, vh stable');
    } finally { await browser.close(); }
  }
} finally { host.server.closeAllConnections(); host.server.close(); }
