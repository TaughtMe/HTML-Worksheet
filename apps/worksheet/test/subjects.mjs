import { addBook } from './controls.mjs';
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';
import { startAppServer } from '../server.mjs';

// Exercise the documented HTML format without the bundled mathematics examples.
const deutsch = `<!doctype html><title>Deutsch</title><main></main>
<script>
document.querySelector('main').innerHTML = '<div class="tasks"><article class="task"><p>Der Hund bellt. Wer bellt?</p><input id="subjekt"></article><article class="task"><label>Was tut er?<textarea id="praedikat"></textarea></label></article></div>';
</script>`;
const english = `<!doctype html><title>English</title><main>
<section data-worksheet-page data-worksheet-locked><h1>Simple past</h1>
<label>Yesterday I <select id="verb"><option></option><option>go</option><option>went</option></select> to school.</label><output></output></section>
<section data-worksheet-page><label>Write your own sentence.<textarea id="sentence"></textarea></label></section>
</main><script>
const verb = document.querySelector('#verb');
function apply() {
  const ok = verb.value === 'went';
  document.querySelector('section').toggleAttribute('data-worksheet-locked', !ok);
  document.querySelector('output').textContent = ok ? 'Correct!' : 'Look at yesterday.';
}
verb.value = localStorage.getItem('choice') || '';
apply();
verb.addEventListener('change', () => { localStorage.setItem('choice', verb.value); apply(); });
</script>`;
const host = await startAppServer(0);
try {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch({ executablePath: engine === chromium ? process.env.CHROMIUM_PATH : undefined });
    try {
      const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
      page.setDefaultTimeout(9000);
      await page.goto(host.origin);
      await page.locator('.storage-card[data-ready="true"]').waitFor();
      const btn = name => page.getByRole('button', { name, exact: true });
      const prompt = async (label, value) => {
        page.once('dialog', d => d.accept(value));
        await btn(label).click();
      };
      const f = page.frameLocator('iframe');
      const open = async (name, html) => {
        await page.getByLabel('HTML-Arbeitsblatt auswählen').setInputFiles({ name, mimeType: 'text/html', buffer: Buffer.from(html) });
        await page.locator('.reader-position').filter({ hasText: '1 / 2' }).waitFor();
      };
      const close = async () => {
        await btn('Blatt schließen').click();
        await page.locator('iframe').waitFor({ state: 'detached' });
        await page.locator('.main>.toolbar').waitFor();
      };
      await addBook(page, 'Sprachen');
      await page.getByRole('heading', { name: 'Sprachen' }).waitFor();
      await open('Deutsch.html', deutsch);
      await f.locator('#subjekt').fill('Der Hund');
      await btn('Nächste Seite').click();
      await f.locator('#praedikat').fill('bellt');
      await close();
      await open('English.html', english);
      await f.locator('#verb').selectOption('go');
      assert(await btn('Nächste Seite').isDisabled());
      assert.equal(await f.locator('output').innerText(), 'Look at yesterday.');
      await f.locator('#verb').selectOption('went');
      await btn('Nächste Seite').click();
      await f.locator('#sentence').fill('I read a book.');
      await close();
      await prompt('Kapitel vor Seite 2 einfügen', 'English practice');
      await btn('English practice').waitFor();
      await page.locator('article.card').filter({ hasText: 'Deutsch' }).getByRole('button', { name: 'Öffnen', exact: true }).click();
      await f.locator('#subjekt').waitFor();
      await btn('Jetzt speichern').click();
      assert.equal(await f.locator('#subjekt').inputValue(), 'Der Hund');
      await btn('Nächste Seite').click();
      await f.locator('#praedikat').waitFor();
      assert.equal(await f.locator('#praedikat').inputValue(), 'bellt');
      await btn('Nächstes Arbeitsblatt').click();
      await f.locator('#verb').waitFor();
      assert.match(await page.locator('.book-strip').innerText(), /English practice/);
      assert.equal(await f.locator('output').innerText(), 'Correct!');
      await btn('Nächste Seite').click();
      await f.locator('#sentence').waitFor();
      assert.equal(await f.locator('#sentence').inputValue(), 'I read a book.');
      console.log(engine.name(), 'PASS Deutsch task group / English gated pages / chapter navigation / saved answers');
    } finally { await browser.close(); }
  }
} finally { host.server.closeAllConnections(); host.server.close(); }
