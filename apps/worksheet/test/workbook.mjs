import { preferences, addBook, downloadReport } from './controls.mjs';
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';
import { startAppServer } from '../server.mjs';
import { execFileSync } from 'node:child_process';
const host = await startAppServer(0);
try {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch({ executablePath: engine === chromium ? process.env.CHROMIUM_PATH : undefined });
    try {
      const page = await browser.newPage({ viewport: { width: 1024, height: 900 } });
      page.setDefaultTimeout(9000);
      await page.goto(host.origin);
      await page.locator('.storage-card[data-ready="true"]').waitFor();
      const btn = name => page.getByRole('button', { name, exact: true });
      const click = name => btn(name).click();
      const next = btn('Nächste Seite');
      const frame = page.frameLocator('iframe');
      const at = label => page.waitForFunction(text => document.querySelector('.reader-position')?.textContent === text, label);
      const close = async () => {
        await click('Blatt schließen');
        await page.locator('iframe').waitFor({ state: 'detached' });
        await page.locator('.main>.toolbar').waitFor();
      };
      await addBook(page, 'Geometrie');
      await page.getByRole('heading', { name: 'Geometrie', exact: true }).waitFor();
      await preferences(page); await click('Erstellen');
      await click('Kreis-Heft ausprobieren');
      await at('1 / 3');
      assert(await next.isDisabled());
      const check = () => frame.locator('button:visible').click();
      await frame.locator('#radius').fill('70');
      await check();
      assert.match(await frame.locator('output:visible').innerText(), /Halbiere/);
      assert(await next.isDisabled());
      assert.equal(await btn('Fortlaufend scrollen').count(), 0);
      await frame.locator('#radius').fill('35');
      await check();
      await next.click();
      await at('2 / 3');
      await frame.locator('#umfang').fill('219,8');
      await check();
      await next.click();
      await at('3 / 3');
      await frame.locator('#grund').fill('Der Umfang verdoppelt sich.');
      await close();
      await preferences(page); await click('Erstellen');
      await click('Prozentlabor ausprobieren');
      await page.locator('.book-strip').getByText('Blatt 2 von 2').waitFor();
      await click('Vorheriges Arbeitsblatt');
      await at('3 / 3');
      assert.equal(await frame.locator('#grund').inputValue(), 'Der Umfang verdoppelt sich.');
      await frame.locator('#grund').fill('Zweimal so weit.');
      await click('Nächstes Arbeitsblatt');
      await page.locator('.book-strip').getByText('Blatt 2 von 2').waitFor();
      await click('Vorheriges Arbeitsblatt');
      await at('3 / 3');
      assert.equal(await frame.locator('#grund').inputValue(), 'Zweimal so weit.');
      const pdf = page.waitForEvent('download');
      await downloadReport(page);
      const text = execFileSync('pdftotext', [await (await pdf).path(), '-'], { encoding: 'utf8' });
      for (const part of ['Ein Rad', 'Eine Umdrehung', 'Dein Ergebnis', 'Zweimal so weit']) assert(text.includes(part), part);
      await click('Vorherige Seite');
      await at('2 / 3');
      await frame.locator('#umfang').fill('22');
      await page.locator('.reader-position.locked').waitFor();
      assert(await next.isDisabled());
      await close();
      if (process.env.WORKSHEET_HTML) {
        await page.getByLabel('HTML-Arbeitsblatt auswählen').setInputFiles(process.env.WORKSHEET_HTML);
        await frame.locator('.scard').first().waitFor();
        if (await btn('Ganze Seite').isVisible()) await click('Ganze Seite');
        await click('An Breite anpassen');
        await frame.locator('.scard[data-s="1"]').click();
        await at('1 / 4');
        assert.equal(await frame.locator('.task:visible').count(), 1);
        assert(await frame.locator('.task:visible .fig').evaluate(el => el.getBoundingClientRect().width > 100 && el.getBoundingClientRect().height > 80));
        await next.click();
        await at('2 / 4');
        assert(await frame.locator('.task').nth(1).isVisible());
        await page.setViewportSize({ width: 2560, height: 1250 });
        await click('Ganze Seite');
        await next.click();
        await at('3 / 4');
        await page.waitForTimeout(650);
        const dimensions = () => frame.locator('.task:visible').evaluate(el => [el.offsetWidth, el.offsetHeight]);
        const third = await dimensions();
        const scale = await page.locator('.zoom-fit').innerText();
        await next.click();
        await at('4 / 4');
        assert.equal(await page.locator('.zoom-fit').innerText(), scale);
        assert.deepEqual(await dimensions(), third);
        await page.setViewportSize({ width: 390, height: 844 });
        await page.waitForFunction(() => parseInt(document.querySelector('.zoom-fit')?.textContent) < 60);
        await page.setViewportSize({ width: 2560, height: 1250 });
        await page.waitForFunction(text => document.querySelector('.zoom-fit')?.textContent === text, scale);
        await page.waitForTimeout(650);
        assert.deepEqual(await dimensions(), third);
        assert(await frame.locator('.task:visible .hsfig').evaluateAll(nodes => nodes.length === 3
          && nodes.every(n => n.getBoundingClientRect().width > 100)
          && nodes[1].getBoundingClientRect().left > nodes[0].getBoundingClientRect().right));
        await click('An Breite anpassen');
        await frame.locator('#tabs button').nth(1).click();
        await at('1 / 3');
        await frame.locator('[data-act="home"]').click();
        await page.locator('.page-turner').waitFor({ state: 'hidden' });
      }
      console.log(engine.name(), 'PASS local guidance, validation, resume, book navigation, PDF and dynamic task pages');
    } finally { await browser.close(); }
  }
} finally { host.server.closeAllConnections(); host.server.close(); }
