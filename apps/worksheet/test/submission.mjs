import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { chromium, webkit } from 'playwright';
import { startAppServer } from '../server.mjs';
import { importWorksheet } from './functional-ui.mjs';

const fixture = `<!doctype html><title>Test</title><main>
<section data-worksheet-page><h1>Aufgabe</h1><input id="answer">
<canvas width="100" height="100"></canvas></section>
<section data-worksheet-page><h1>Zweite Seite</h1><svg width="100" height="100"><rect width="100" height="100" fill="#00ff00"/></svg></section>
</main><script>const g=document.querySelector('canvas').getContext('2d');g.fillStyle='red';g.fillRect(0,0,100,100)</script>`;
const host = await startAppServer(0);
try {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch({ executablePath: engine === chromium ? process.env.CHROMIUM_PATH : undefined });
    try {
      const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
      page.setDefaultTimeout(10000);
      await page.goto(host.origin);
      const ready = () => page.locator('.storage-card[data-ready="true"]').waitFor();
      await ready();
      const btn = name => page.getByRole('button', { name, exact: true });
      const click = name => btn(name).click();
      assert.equal(await btn('Blatt öffnen').count(), 0);
      assert.equal(await btn('Erstellen').count(), 0);
      assert(await page.locator('.storage-card').evaluate(el => el.getBoundingClientRect().bottom <= innerHeight + 1));
      await click('Arbeitsheft hinzufügen');
      await page.getByLabel('Heftname').fill('Deutsch');
      assert.equal(await btn('Einfarbig').getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('.cover-thumb').count(), 8);
      await click('Beere');
      assert.equal(await page.locator('.cover-thumb[data-ink="6"]').count(), 8);
      await btn('Karo').focus();
      await page.keyboard.press('Space');
      assert.equal(await btn('Karo').getAttribute('aria-pressed'), 'true');
      assert.equal(await btn('Einfarbig').getAttribute('aria-pressed'), 'false');
      await click('Heft anlegen');
      await page.getByRole('heading', { name: 'Deutsch' }).waitFor();
      await page.locator('.back-link').click();
      await page.locator('.book-open[data-ink="6"][data-pattern="1"]').waitFor();
      await click('Aktionen für Deutsch');
      assert.deepEqual(await page.locator('.item-menu button').allTextContents(), ['Bearbeiten','Verschieben','Als .heft exportieren','Löschen']);
      await click('Bearbeiten');
      await page.getByLabel('Heftname').fill('Sprache');
      await click('Ocker'); await click('Wellen'); await click('Änderungen speichern');
      await btn('Sprache').waitFor();
      await page.reload(); await ready();
      await page.locator('.book-open[data-ink="4"][data-pattern="3"]').waitFor();
      for (const [name, pattern] of [['Blätter', '4'], ['Bögen', '5'], ['Berge', '6'], ['Sternbilder', '7']]) {
        await click('Aktionen für Sprache');
        await click('Bearbeiten');
        await click(name);
        assert.equal(await page.locator('.sample').getAttribute('data-pattern'), pattern);
        await click('Änderungen speichern');
        const cover = page.locator('.book-open[data-ink="4"][data-pattern="' + pattern + '"]');
        await cover.waitFor();
        await page.reload(); await ready();
        await cover.waitFor();
      }
      await click('Sprache'); await btn('Seite hinzufügen').first().waitFor();
      const file = (name, html) => ({ name, mimeType: 'text/html', buffer: Buffer.from(html) });
      await importWorksheet(page, file('Test.html', fixture), 'Seite hinzufügen');
      const saved = () => page.locator('.status-line[data-kind="saved"]').waitFor();
      await saved();
      assert(await page.locator('.zoom-fit').isHidden());
      await page.frameLocator('iframe').locator('#answer').fill('Antwort');
      await page.locator('.status-line[data-kind="saving"]').waitFor();
      await saved();
      async function download(format) {
        await click('Teilen');
        const d = page.locator('dialog[open]');
        await d.getByLabel('Name oder Kennung').fill('   ');
        assert(await btn('Datei vorbereiten').isDisabled());
        await d.getByLabel('Name oder Kennung').fill('K8');
        await d.getByLabel('Dateiformat').selectOption(format);
        await click('Datei vorbereiten');
        const link = d.getByText('Herunterladen', { exact: true });
        try { await link.waitFor(); } catch { throw Error(await d.innerText()); }
        const event = page.waitForEvent('download');
        await link.click();
        const data = await event;
        assert(data.suggestedFilename().startsWith('K8-') && data.suggestedFilename().endsWith('.' + format));
        await click('Schließen');
        return readFile(await data.path());
      }
      const pdf = await PDFDocument.load(await download('pdf'));
      assert.equal(pdf.getPageCount(), 2);
      assert.equal((await download('png')).subarray(1,4).toString(), 'PNG');
      const html = (await download('html')).toString();
      assert(!html.includes('<script') && !html.includes('<input'));
      const preview = await browser.newPage();
      await preview.setContent(html);
      const colors = await preview.locator('img').evaluateAll(async images => Promise.all(images.map(async img => {
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
        const g = canvas.getContext('2d'); g.drawImage(img, 0, 0);
        const pixels = g.getImageData(0, 0, canvas.width, canvas.height).data;
        let red = 0, green = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          if (pixels[i] > 240 && pixels[i+1] < 15 && pixels[i+2] < 15) red++;
          if (pixels[i] < 15 && pixels[i+1] > 240 && pixels[i+2] < 15) green++;
        }
        return [red > 8000, green > 8000];
      })));
      assert.deepEqual(colors, [[true,false],[false,true]]);
      await click('Blatt schließen');
      await btn('Seite hinzufügen').first().waitFor();
      await importWorksheet(page, file('Kurz.html','<p>Text</p><textarea id="antwort" rows="5"></textarea>'), 'Seite hinzufügen');
      await page.frameLocator('iframe').locator('#antwort').fill('eins\nzwei');
      await saved();
      assert.equal((await PDFDocument.load(await download('pdf'))).getPageCount(), 1);
      console.log(engine.name(), 'PASS covers, actions, save status, required ID, PDF, PNG, static HTML, canvas, SVG and strict text');
    } finally { await browser.close(); }
  }
} finally { host.server.closeAllConnections(); host.server.close(); }
