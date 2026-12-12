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
      await open('Lang', '<style>body{margin:0}.page{height:1123px}</style><div class="page">Erste<input id="first"></div><div class="page">Zweite<input id="second"></div>');
      const label = page.locator('.reader-position');
      const at = async n => {
        await page.waitForFunction(value => document.querySelector('.reader-position')?.textContent === value, n + ' / 2');
        await percent(64);
        await fits();
      };
      const inside = page.frameLocator('iframe');
      await at(1);
      assert(await inside.locator('#second').isHidden());
      assert(await page.getByRole('button', { name: 'Vorherige Seite' }).isDisabled());
      await inside.locator('#first').fill('Antwort A');
      await click('Nächste Seite');
      await at(2);
      assert(await inside.locator('#first').isHidden());
      assert(await page.getByRole('button', { name: 'Nächste Seite' }).isDisabled());
      await inside.locator('#second').fill('Antwort B');
      await click('Vorherige Seite');
      await at(1);
      assert.equal(await inside.locator('#first').inputValue(), 'Antwort A');
      async function swipe(selector, from, to, dy = 0) {
        await inside.locator(selector).evaluate((target, [x, end, delta]) => {
          for (const type of ['touchstart','touchend']) {
            const event = new Event(type, { bubbles: true });
            const finger = { clientX: type === 'touchstart' ? x : end, clientY: type === 'touchstart' ? 100 : 100 + delta, identifier: 1 };
            Object.assign(event, { touches: type === 'touchstart' ? [finger] : [], changedTouches: [finger] });
            target.dispatchEvent(event);
          }
        }, [from, to, dy]);
      }
      if (engine === chromium) {
        const input = await page.context().newCDPSession(page);
        for (const [start, step, expected] of [[700, -50, 2], [350, 50, 1]]) {
          for (let i = 0; i <= 8; i++) {
            await input.send('Input.dispatchTouchEvent', {
              type: i === 0 ? 'touchStart' : i === 8 ? 'touchEnd' : 'touchMove',
              touchPoints: i === 8 ? [] : [{ x: start + step * i, y: 320 }]
            });
            await page.waitForTimeout(35);
          }
          await at(expected);
        }
        await input.detach();
      }
      await swipe('.page:first-child', 100, 500);
      // A rapid reversal can leave the same index and size as before.
      await click('Nächste Seite');
      await inside.locator('#second').waitFor();
      await swipe('.page:last-of-type', 100, 500);
      await page.waitForTimeout(650);
      await at(1);
      await click('Nächste Seite');
      await at(2);
      await click('Vorherige Seite');
      await at(1);
      await swipe('#first', 500, 100);
      await swipe('.page:first-child', 500, 100, 350);
      assert(await inside.locator('#second').isHidden());
      await swipe('.page:first-child', 500, 100);
      await at(2);
      assert.equal(await inside.locator('#second').inputValue(), 'Antwort B');
      await swipe('.page:last-of-type', 100, 500);
      await at(1);
      await click('Weitere Aktionen');
      await click('Fortlaufend scrollen');
      await label.waitFor({ state: 'hidden' });
      await percent(100);
      await click('Ganze Seite einpassen');
      await percent(32);
      await click('Weitere Aktionen');
      await click('Einzelseiten anzeigen');
      await at(1);
      await click('Blatt schließen');
      await frame.waitFor({ state: 'detached' });
      await page.locator('article.card').filter({ hasText: 'Lang' }).getByRole('button', { name: 'Öffnen', exact: true }).click();
      await at(1);
      assert.equal(await inside.locator('#first').inputValue(), 'Antwort A');
      await click('Nächste Seite');
      await at(2);
      assert.equal(await inside.locator('#second').inputValue(), 'Antwort B');
      await page.setViewportSize({ width: 390, height: 844 });
      assert(await page.locator('.runner-wrap>.toolbar').evaluate(el => el.offsetHeight <= 86 && el.scrollWidth <= el.clientWidth));
      await page.setViewportSize({ width: 1024, height: 768 });
      await open('Verschieden', '<style>body{margin:0}</style><section data-worksheet-page style="height:440px">Kurz</section><section data-worksheet-page style="height:1123px">Lang</section>');
      await at(1);
      const shortWidth = (await frame.boundingBox()).width;
      await click('Nächste Seite');
      await at(2);
      assert.equal((await frame.boundingBox()).width, shortWidth);
      await click('Vergrößern');
      await percent(80);
      await click('Vorherige Seite');
      await page.waitForFunction(() => document.querySelector('.reader-position')?.textContent === '1 / 2');
      await percent(80);
      await click('Ganze Seite einpassen');
      await at(1);
      await open('Ohne Markierung', '<main style="height:2246px">Langer Text</main>');
      await page.waitForTimeout(700);
      assert(await label.isHidden());
      await percent(100);
      await open('Flex', '<div class="page" style="min-height:100vh">Flex</div>');
      await page.waitForTimeout(2100);
      assert(parseInt(await zoom.innerText()) >= 97);
      console.log(engine.name(), browser.version(), 'fit, rotation, pointer, zoom, shrink, paging, swipe, reopen, scroll mode, long pages, vh stable');
    } finally { await browser.close(); }
  }
} finally { host.server.closeAllConnections(); host.server.close(); }
