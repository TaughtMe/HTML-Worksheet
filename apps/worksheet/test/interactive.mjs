import { preferences, downloadReport } from './controls.mjs';
import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { PDFDocument } from 'pdf-lib';
import { chromium, webkit } from 'playwright';
import { startAppServer } from '../server.mjs';
import { parseBackup } from '../src/model.ts';
import { unpackInteractive } from '../src/interactive-state.ts';

const fixture = `<!doctype html><html lang="de" data-theme="blue"><head><title>Interaktiv</title>
<style>body{font-family:system-ui}#number{color:rgb(20,40,80)}</style></head><body>
<h1>Interaktiv ★</h1><output id="number"></output><button id="add">Weiter</button>
<details id="hiddenHint"><summary>Notiz</summary><div id="hiddenNote" contenteditable="plaintext-only"></div><div id="mixedNote" contenteditable="plaintext-only"><div>Erste</div>Zweite</div></details>
<button id="async">Verzögert</button><input id="answer"><p>Letzter sichtbarer Satz</p>
<input name="group" type="checkbox"><input name="group" type="checkbox">
<button id="locked" disabled>Gesperrt</button><button id="later">Späteres Feld</button><button id="hide">Feld ausblenden</button><div id="mount"></div>
<script>
addEventListener('message',event=>{
  if(event.data==='silent-write'){
    document.getElementById('answer').value='Ohne Eingabeereignis';
    parent.postMessage({type:'async-change'},'*');
  }
});
let count=Number(localStorage.getItem('count')||0);
const number=document.getElementById('number');number.textContent=count;
document.getElementById('add').addEventListener('click',()=>{number.textContent=++count;localStorage.setItem('count',count)});
document.getElementById('async').addEventListener('click',()=>{setTimeout(()=>{number.textContent=++count;localStorage.setItem('count',count);parent.postMessage({type:'async-change'},'*')},100)});
document.getElementById('later').addEventListener('click',()=>{document.getElementById('mount').innerHTML='<input name="later">'});
document.getElementById('hide').addEventListener('click',()=>{document.getElementById('mount').replaceChildren()});
const groups=[...document.querySelectorAll('input[name=group]')];
const checked=JSON.parse(localStorage.getItem('groups')||'[false,false]');
groups.forEach((input,i)=>{input.checked=checked[i];input.addEventListener('change',()=>localStorage.setItem('groups',JSON.stringify(groups.map(x=>x.checked))))});
localStorage.setItem('unicode','Ä'.repeat(10000));
try{parent.document.body.dataset.leak='yes'}catch{document.body.dataset.isolated='yes'}
fetch('/network-probe').catch(()=>{});
</script></body></html>`;
const engine = process.argv.includes('--webkit') || process.env.BROWSER_ENGINE === 'webkit' ? webkit : chromium;
const output = 'apps/worksheet/test-results';
await mkdir(output, { recursive: true });
await mkdir('test-results', { recursive: true });
const profile = await mkdtemp(resolve('test-results', 'i-'));
const host = await startAppServer(0);
const persistent = engine === chromium || process.argv.includes('--persistent');
const executablePath = (engine === chromium ? process.env.CHROMIUM_PATH : process.env.WEBKIT_PATH) || undefined;
let ephemeral;
const launch = async () => {
  const options = { acceptDownloads: true, viewport: { width: 1024, height: 1366 }, hasTouch: true };
  if (persistent) return engine.launchPersistentContext(profile, { ...options, executablePath });
  ephemeral = await engine.launch({ executablePath }); return ephemeral.newContext(options);
};
let context = await launch();
let page = context.pages()[0] ?? await context.newPage();
const evidence = { engine: engine.name(), browserVersion: context.browser().version(), executablePath: executablePath ?? 'playwright-managed-default', nodeVersion: process.version, persistentProfileRestart: persistent, viewport: { width: 1024, height: 1366 }, hasTouch: true, results: [], limits: ['Playwright WebKit is not a real iPad/Safari test', 'PDF is a semantic text report; graphics and hidden stations are excluded', ...(!persistent ? ['Offline reload in the same context does not establish persistence across browser restart'] : [])] };
let failure;
page.setDefaultTimeout(15000);
const frame = () => page.frameLocator('iframe');
const operationFinished = () => page.waitForFunction(() => { const save = document.querySelector('[aria-label="Jetzt speichern"]'); return save && !save.disabled; });
const click = async selector => { await operationFinished(); await page.locator('iframe').scrollIntoViewIfNeeded(); const target = frame().locator(selector); await target.scrollIntoViewIfNeeded(); await target.click(); };
const confirmed = async () => { await page.locator('.status-line').filter({ hasText: 'Zuletzt lokal bestätigt:' }).waitFor(); await operationFinished(); };
const close = async () => { await page.getByRole('button', { name: 'Blatt schließen', exact: true }).click(); await page.locator('iframe').waitFor({ state: 'detached' }); await page.locator('button[aria-label="Einstellungen"]:not([disabled])').waitFor(); };
const open = async title => { await page.locator('article.card').filter({ hasNotText: 'Abgeschlossen' }).filter({ has: page.locator('.card-title', { hasText: new RegExp('^' + title + '$') }) }).first().getByRole('button', { name: 'Öffnen', exact: true }).click(); await confirmed(); };
async function backup() {
  const pending = page.waitForEvent('download');
  await preferences(page);
  await page.getByRole('button', { name: 'Sicherung exportieren' }).click();
  const bytes = await readFile(await (await pending).path());
  return { bytes, records: await parseBackup(new File([bytes], 'backup.json')) };
}
try {
  await page.goto(host.origin);
  await page.locator('.storage-card[data-ready="true"]').waitFor();
  await page.getByLabel('HTML-Arbeitsblatt auswählen').setInputFiles({ name: 'Interaktiv.html', mimeType: 'text/html', buffer: Buffer.from(fixture) });
  await confirmed();
  assert.equal(await frame().locator('body').getAttribute('data-isolated'), 'yes');
  assert.equal(await frame().locator('html').getAttribute('data-theme'), 'blue');
  if (engine === webkit) await frame().locator('#add').tap();
  else await frame().locator('#add').click();
  await frame().locator('#number').filter({ hasText: /^1$/ }).waitFor();
  await click('#hiddenHint summary');
  await frame().locator('#hiddenNote').fill('Zeile 1\n\nZeile 3');
  await click('#hiddenHint summary');
  await frame().locator('input[name=group]').nth(1).check();
  await click('#later');
  await frame().locator('input[name=later]').fill('Dynamischer Wert');
  await close();
  await open('Interaktiv');
  assert.equal(await frame().locator('#number').innerText(), '1');
  assert(!(await frame().locator('input[name=group]').nth(0).isChecked()));
  assert(await frame().locator('input[name=group]').nth(1).isChecked());
  assert(await frame().locator('#locked').isDisabled());
  assert.equal(await frame().locator('#hiddenHint').evaluate(el => el.open), false);
  await click('#hiddenHint summary');
  assert.equal(await frame().locator('#mixedNote').innerText(), 'Erste\nZweite');
  assert.equal(await frame().locator('#hiddenNote').innerText(), 'Zeile 1\n\nZeile 3');
  await click('#hiddenHint summary');
  await page.getByRole('button', { name: 'Arbeitskopie anlegen', exact: true }).click();
  await confirmed();
  await frame().locator('#add').click();
  await close();
  await open('Interaktiv');
  assert.equal(await frame().locator('#number').innerText(), '1');
  const saved = await backup();
  assert(saved.records.templates.every(item => item.adapterId === 'interactive-storage'));
  assert.equal(new Map(unpackInteractive(saved.records.revisions[0].state).storage).get('unicode').length, 10000);
  await close();
  assert.equal(host.requests.filter(request => request.url === '/network-probe').length, 0);
  evidence.results.push('generic HTML, isolation, localStorage, independent copies, backup');
  console.log('PASS generic import, CSS/root attributes, isolated parent/network, localStorage, copy and backup');
  const form = '<title>Formular</title><input name="same" type="checkbox"><input name="same" type="checkbox"><button id="later">Feld zeigen</button><div id="mount"></div><script>localStorage.getItem("optional-setting");document.getElementById("later").addEventListener("click",()=>{document.getElementById("mount").innerHTML="<textarea name=answer></textarea>"})</script>';
  await page.getByLabel('HTML-Arbeitsblatt auswählen').setInputFiles({ name: 'Formular.html', mimeType: 'text/html', buffer: Buffer.from(form) });
  await confirmed();
  await frame().locator('input').nth(1).check();
  await click('#later');
  await frame().locator('textarea').fill('Wiederhergestellt');
  await close(); await open('Formular');
  assert(!(await frame().locator('input').nth(0).isChecked()));
  assert(await frame().locator('input').nth(1).isChecked());
  await click('#later');
  assert.equal(await frame().locator('textarea').inputValue(), 'Wiederhergestellt');
  await frame().locator('textarea').fill('x'.repeat(140000));
  await page.getByRole('button', { name: 'Jetzt speichern', exact: true }).click();
  await page.locator('.main-error').filter({ hasText: 'Fortschritt ist zu groß' }).waitFor();
  assert.equal(await frame().locator('textarea').inputValue(), 'x'.repeat(140000));
  await frame().locator('textarea').fill('Verkleinert');
  await close();
  evidence.results.push('read-only storage lookup preserves duplicate/dynamic controls; state limit recoverable');
  console.log('PASS plain duplicate/dynamic controls and recoverable state limit');

  await open('Interaktiv');
  await frame().locator('#answer').fill('Neueste Formularantwort Ä');
  const pdfDownload = page.waitForEvent('download');
  await downloadReport(page);
  const pdfPath = resolve(output, 'interactive-' + engine.name() + '.pdf');
  await (await pdfDownload).saveAs(pdfPath);
  const pdf = await PDFDocument.load(await readFile(pdfPath));
  const pdfText = execFileSync('pdftotext', [pdfPath, '-'], { encoding: 'utf8' });
  assert(pdf.getPageCount() >= 1);
  assert(pdfText.includes('Neueste Formularantwort Ä'));
  assert(pdfText.includes('Letzter sichtbarer Satz'));
  assert(!pdfText.includes('storage-0'));
  await writeFile(pdfPath + '.txt', pdfText);
  await click('#later');
  assert.equal(await frame().locator('input[name=later]').inputValue(), 'Dynamischer Wert');
  await frame().locator('input[name=later]').fill('Gemischt gespeichert');
  await frame().locator('#hide').click();
  await backup();
  await close(); await open('Interaktiv');
  assert.equal(await frame().locator('#answer').inputValue(), 'Neueste Formularantwort Ä');
  await click('#later');
  assert.equal(await frame().locator('input[name=later]').inputValue(), 'Gemischt gespeichert');
  evidence.results.push('mixed localStorage and stable dynamic form controls restore together');
  evidence.results.push('downloaded PDF contains latest answer and current script view');
  console.log('PASS interactive semantic PDF content');

  // Keep a native IDB transaction pending while the child script changes its state.
  await page.evaluate(() => {
    globalThis.changedBeforeRemoval = false;
    addEventListener('message', event => { if (event.data?.type === 'async-change') globalThis.changedBeforeRemoval = !!document.querySelector('iframe'); });
    const original = IDBDatabase.prototype.transaction;
    globalThis.holdNextCommit = true;
    IDBDatabase.prototype.transaction = function (...args) {
      const tx = Reflect.apply(original, this, args);
      if (globalThis.holdNextCommit && tx.mode === 'readwrite' && tx.objectStoreNames.contains('revisions')) {
        globalThis.holdNextCommit = false;
        if (globalThis.silentWrite) document.querySelector('iframe').contentWindow.postMessage('silent-write', '*');
        const until = performance.now() + 400;
        const pump = () => { const request = tx.objectStore('meta').get('schema'); request.onsuccess = () => { if (performance.now() < until) pump(); }; };
        pump();
      }
      return tx;
    };
  });
  await frame().locator('#async').click();
  // Direct close must drain edits made during its own commit; no intervening SaveNow.
  await close();
  assert(await page.evaluate(() => globalThis.changedBeforeRemoval));
  await open('Interaktiv');
  assert.equal(await frame().locator('#number').innerText(), '2');
  evidence.results.push('direct Close drains script changes during its pending native IDB commit');

  // Trigger a property write only after the transaction starts, without input/change or storage events.
  await frame().locator('#answer').fill('Vor dem Commit');
  await page.evaluate(() => {
    globalThis.changedBeforeRemoval = false;
    globalThis.silentWrite = globalThis.holdNextCommit = true;
  });
  await close();
  assert(await page.evaluate(() => globalThis.changedBeforeRemoval));
  await open('Interaktiv');
  assert.equal(await frame().locator('#answer').inputValue(), 'Ohne Eingabeereignis');
  evidence.results.push('direct Close preserves silent form property changes during commit');

  await close();
  const version = page.locator('.display-version');
  assert.equal(await version.locator('summary').innerText(), 'V.' + JSON.parse(await readFile('package.json', 'utf8')).version);
  await version.locator('summary').click();
  assert((await version.innerText()).includes(await page.locator('html').getAttribute('data-app-version')));
  await preferences(page); await page.getByRole('button', { name: 'Erstellen', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Thema').fill('Rabatte');
  await dialog.getByLabel('Lerngruppe').fill('8. Klasse');
  await dialog.getByLabel('Lernziel').fill('Preise vergleichen');
  await dialog.getByLabel('Zuordnen').check();
  const prompt = await dialog.locator('textarea').inputValue();
  for (const text of ['Rabatte', '8. Klasse', 'Preise vergleichen', 'Zuordnen', '128 KiB', '2 MiB', 'addEventListener']) assert(prompt.includes(text));
  await dialog.getByRole('button', { name: 'Prompt kopieren' }).click();
  assert.match(await dialog.getByRole('status').innerText(), /Kopiert|markiert/);
  const exampleDownload = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Prozentlabor als HTML herunterladen' }).click();
  const exampleFile = await exampleDownload;
  assert.equal(exampleFile.suggestedFilename(), 'Prozentlabor.html');
  assert((await readFile(await exampleFile.path(), 'utf8')).includes('<canvas'));
  await dialog.getByRole('button', { name: 'Prozentlabor ausprobieren' }).click();
  await confirmed();
  await frame().locator('#slider').evaluate(el => { el.value = '75'; el.dispatchEvent(new Event('input',{bubbles:true})); });
  await click('#check');
  assert.match(await frame().locator('#feedback').innerText(), /Richtig/);
  await click('summary');
  const note = '75 Kästchen\n<b>kein HTML</b>';
  await frame().locator('#note').fill(note);
  await close(); await open('Prozentlabor');
  const checkDemo = async scope => {
    assert.equal(await scope.locator('#note').innerText(), note);
    assert.equal(await scope.locator('#note b').count(), 0);
    assert(await scope.locator('#tip').evaluate(el => el.open));
    assert.equal(await scope.locator('#slider').inputValue(), '75');
    assert.match(await scope.locator('#value').innerText(), /75 %/);
    assert(await scope.locator('#ring').getAttribute('stroke-dasharray'));
    assert(await scope.locator('#grid').evaluate(el => el.getContext('2d').getImageData(5,5,1,1).data[3] === 255));
  };
  await checkDemo(frame());
  await close(); await open('Interaktiv');
  evidence.results.push('creator prompt, download, SVG, Canvas, expanded hint and multiline plaintext survive reopen');
  console.log('PASS creator and interactive Prozentlabor');
  const freshBackup = await backup();
  await close();
  const fresh = await engine.launch({ executablePath });
  try {
    const freshContext = await fresh.newContext({ acceptDownloads: true });
    const restoredPage = await freshContext.newPage();
    await restoredPage.goto(host.origin);
    await restoredPage.locator('.storage-card[data-ready="true"]').waitFor();
    await restoredPage.getByLabel('Sicherungsdatei auswählen').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: freshBackup.bytes });
    await restoredPage.getByRole('button', { name: 'Lose Seiten', exact: true }).click();
    await restoredPage.locator('article.card').filter({ has: restoredPage.locator('.card-title', { hasText: /^Interaktiv$/ }) }).first().getByRole('button', { name: 'Öffnen', exact: true }).click();
    await restoredPage.locator('.status-line').filter({ hasText: 'Zuletzt lokal bestätigt:' }).waitFor();
    assert.equal(await restoredPage.frameLocator('iframe').locator('#number').innerText(), '2');
    const restoredFrame = restoredPage.frameLocator('iframe');
    await restoredFrame.locator('#hiddenHint summary').click();
    assert.equal(await restoredFrame.locator('#hiddenNote').innerText(), 'Zeile 1\n\nZeile 3');
    await restoredPage.getByRole('button', { name: 'Blatt schließen', exact: true }).click();
    await restoredPage.locator('iframe').waitFor({ state: 'detached' });
    await restoredPage.locator('article.card').filter({ hasText: 'Prozentlabor' }).getByRole('button', { name: 'Öffnen', exact: true }).click();
    await restoredPage.locator('.status-line').filter({ hasText: 'Zuletzt lokal bestätigt:' }).waitFor();
    await checkDemo(restoredPage.frameLocator('iframe'));
    const malformed = JSON.parse(freshBackup.bytes.toString());
    malformed.revisions[0].adapterId = 'standard-fields';
    await restoredPage.getByLabel('Sicherungsdatei auswählen').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(malformed)) });
    await restoredPage.locator('.main-error').waitFor();
    assert.equal(await restoredPage.locator('article.card').count(), freshBackup.records.instances.length);
  } finally { await fresh.close(); }
  evidence.results.push('fresh browser backup restore and atomic rejection of mismatched adapter');

  // A completed record must stay immutable even if its script writes storage at startup.
  const completed = JSON.parse(freshBackup.bytes.toString());
  completed.instances.forEach(instance => { instance.status = 'completed'; });
  await page.getByLabel('Sicherungsdatei auswählen').setInputFiles({ name: 'completed.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(completed)) });
  await page.waitForFunction(count => document.querySelectorAll('article.card').length === count, freshBackup.records.instances.length * 2);
  const completedCard = page.locator('article.card').filter({ hasText: 'Abgeschlossen' }).filter({ has: page.locator('.card-title', { hasText: /^Interaktiv$/ }) }).first();
  await completedCard.getByRole('button', { name: 'Öffnen', exact: true }).click(); await confirmed();
  assert.equal(await frame().locator('html').getAttribute('inert'), '');
  // A dispatched pointer can be ignored by an inert document even when Playwright
  // resolves click(). Verify both the actual event and the worksheet's response.
  const frozen = await frame().locator('#number').innerText();
  const locked = frame().locator('#add');
  await locked.evaluate(el => el.addEventListener('click', () => el.dataset.clicked = 'yes'));
  await locked.click({ timeout: 500 }).catch(error => { if (error.name !== 'TimeoutError') throw error; });
  assert.equal(await locked.getAttribute('data-clicked'), null);
  assert.equal(await frame().locator('#number').innerText(), frozen);
  const completedSaved = await backup();
  const completedIds = completedSaved.records.instances.filter(item => item.status === 'completed').map(item => item.id);
  assert(completedSaved.records.revisions.filter(item => completedIds.includes(item.instanceId)).every(item => item.revision === 0));
  await close();
  evidence.results.push('completed interactive records remain read-only and preserve their revision');

  const busy = '<button id="start">Start</button><button id="stop">Stop</button><output id="count"></output><script>let n=Number(localStorage.getItem("n")||0),timer;const output=document.getElementById("count");output.textContent=n;document.getElementById("start").addEventListener("click",()=>timer=setInterval(()=>{output.textContent=++n;localStorage.setItem("n",n)},25));document.getElementById("stop").addEventListener("click",()=>clearInterval(timer));</script>';
  await page.getByLabel('HTML-Arbeitsblatt auswählen').setInputFiles({ name: 'Busy.html', mimeType: 'text/html', buffer: Buffer.from(busy) }); await confirmed();
  await page.evaluate(() => {
    const original = IDBDatabase.prototype.transaction;
    globalThis.holdEveryCommit = true;
    IDBDatabase.prototype.transaction = function (...args) {
      const tx = Reflect.apply(original, this, args);
      if (globalThis.holdEveryCommit && tx.mode === 'readwrite' && tx.objectStoreNames.contains('revisions')) {
        const until = performance.now() + 120;
        const pump = () => { const request = tx.objectStore('meta').get('schema'); request.onsuccess = () => { if (performance.now() < until) pump(); }; }; pump();
      }
      return tx;
    };
  });
  await click('#start');
  await page.getByRole('button', { name: 'Blatt schließen', exact: true }).click();
  await page.locator('.main-error').filter({ hasText: 'während des Speicherns weiter verändert' }).waitFor();
  assert.equal(await page.locator('iframe').count(), 1);
  await page.evaluate(() => { globalThis.holdEveryCommit = false; });
  await click('#stop');
  const stopped = await frame().locator('#count').innerText();
  await close(); await open('Busy');
  assert.equal(await frame().locator('#count').innerText(), stopped);
  await close();
  evidence.results.push('continuously changing Close fails visibly with frame retained and can be retried after Stop');

  const resetFixture = `<button id="reset">Reset</button><button id="show">Show</button><section></section>
  <script>
    const key='kreis-werkstatt-v1', full=JSON.stringify({tasks:{s1l1a:{}}}), empty=JSON.stringify({tasks:{}});
    const area=document.querySelector('section');
    document.getElementById('show').onclick=()=>area.innerHTML='<input id="in-s1l1a-3"><input id="other"><details id="weg-s1l1a"><summary>Weg</summary>Text</details><details id="otherHint"><summary>Hilfe</summary>Text</details>';
    document.getElementById('reset').onclick=()=>{
      area.replaceChildren();
      localStorage.setItem(key,full);
      localStorage.setItem(key,empty);
    };
  </script>`;
  await page.getByLabel('HTML-Arbeitsblatt auswählen').setInputFiles({ name: 'Reset.html', mimeType: 'text/html', buffer: Buffer.from(resetFixture) });
  await confirmed(); await click('#show');
  await frame().locator('#in-s1l1a-3').fill('3');
  await frame().locator('#other').fill('behalten');
  await click('#weg-s1l1a summary'); await click('#otherHint summary');
  await click('#reset'); await close(); await open('Reset'); await click('#show');
  assert.equal(await frame().locator('#in-s1l1a-3').inputValue(), '');
  assert.equal(await frame().locator('#other').inputValue(), 'behalten');
  assert.equal(await frame().locator('#weg-s1l1a').evaluate(el => el.open), false);
  assert.equal(await frame().locator('#otherHint').evaluate(el => el.open), true);
  await close();
  evidence.results.push('Kreis v1 reset removes only associated detached answers across reopen');

  if (process.env.WORKSHEET_HTML) {
    await page.getByLabel('HTML-Arbeitsblatt auswählen').setInputFiles(process.env.WORKSHEET_HTML);
    await confirmed();
    // Playwright's Chromium locator.click() uses unscaled coordinates in sandboxed
    // subframes. Keep this workflow at page width. viewport.mjs tests scaled hits.
    async function fitWidth() {
      const width = page.getByRole('button', { name: 'An Breite anpassen' });
      if (await page.getByRole('button', { name: 'Ganze Seite', exact: true }).isVisible()) await page.getByRole('button', { name: 'Ganze Seite', exact: true }).click();
      await width.click();
      await page.waitForFunction(() => document.querySelector('.zoom-fit')?.textContent === '100 %');
    }
    await fitWidth();
    assert.equal(await frame().locator('.scard').count(), 10);
    await frame().locator('.scard[data-s="1"]').click();
    const task = frame().locator('.task').first();
    await task.getByRole('button', { name: 'Flächeninhalt A (Größe der Fläche)', exact: true }).click();
    await task.getByRole('button', { name: 'Durchmesser d = 6 m', exact: true }).click();
    await task.getByRole('button', { name: 'd halbieren: r = d : 2', exact: true }).click();
    await task.locator('.num').fill('3');
    await task.getByRole('button', { name: 'Prüfen', exact: true }).click();
    assert.match(await task.locator('.status').innerText(), /Geschafft/);
    const download = page.waitForEvent('download');
    await downloadReport(page);
    const pdf = await readFile(await (await download).path());
    assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
    await frame().locator('[data-act="home"]').click();
    await frame().locator('.scard[data-s="10"]').click();
    const piece = frame().locator('.lab .lp').first();
    await piece.focus();
    await piece.press('ArrowRight');
    const snapshot = await backup();
    const template = snapshot.records.templates.find(item => item.title === 'kreis-werkstatt');
    const instance = snapshot.records.instances.find(item => item.templateVersionId === template.id);
    const state = snapshot.records.revisions.find(item => item.instanceId === instance.id).state;
    const stored = new Map(unpackInteractive(state).storage).get('kreis-werkstatt-v1');
    assert(stored.includes('"done":true'));
    assert(stored.includes('"pos"'));
    await close();
    const title = process.env.WORKSHEET_HTML.split(/[\\/]/).at(-1).replace(/\.html$/i, '');
    await open(title); await fitWidth();
    await frame().locator('.scard[data-s="1"]').click();
    assert(await frame().locator('.task').first().evaluate(element => element.classList.contains('done')));
    await frame().locator('[data-act="home"]').click();
    await frame().locator('.scard[data-s="10"]').click();
    const restored = await backup();
    const restoredStored = new Map(unpackInteractive(restored.records.revisions.find(item => item.instanceId === instance.id).state).storage).get('kreis-werkstatt-v1');
    assert.deepEqual(JSON.parse(restoredStored), JSON.parse(stored));
    await frame().locator('[data-act="home"]').click();
    await frame().locator('[data-act="reset"]').click();
    await frame().locator('[data-act="reset"]').click();
    const resetBackup = await backup();
    const resetState = unpackInteractive(resetBackup.records.revisions.find(item => item.instanceId === instance.id).state);
    assert.equal(resetState.controls.length, 0);
    await close(); await open(title); await fitWidth();
    await frame().locator('.scard[data-s="1"]').click();
    assert.equal(await frame().locator('.task').first().locator('.num').inputValue(), '');
    assert(!(await frame().locator('.task').first().evaluate(element => element.classList.contains('done'))));
    await mkdir('apps/worksheet/test-results', { recursive: true });
    await page.screenshot({ path: 'apps/worksheet/test-results/interactive-' + engine.name() + '.png', fullPage: true });
    console.log('PASS Kreis-Werkstatt 10 stations, answer checking, completion restoration, forms laboratory and PDF');
  }
  if (await page.locator('iframe').count()) await close();
  if (persistent) await context.close();
  host.server.closeAllConnections();
  await new Promise(resolve => host.server.close(resolve));
  await assert.rejects(fetch(host.origin));
  if (persistent) { context = await launch(); page = context.pages()[0]; page.setDefaultTimeout(15000); }
  const response = persistent ? await page.goto(host.origin) : await page.reload();
  if (engine === chromium) assert(response.fromServiceWorker());
  await page.locator('.storage-card[data-ready="true"]').waitFor();
  await page.getByRole('button', { name: 'Lose Seiten', exact: true }).click();
  await open('Interaktiv');
  assert.equal(await frame().locator('#number').innerText(), '2');
  await frame().locator('#add').click(); await close(); await open('Interaktiv');
  assert.equal(await frame().locator('#number').innerText(), '3');
  evidence.results.push((persistent ? 'persistent browser restart' : 'same-context offline reload') + ' with server stopped, restore and continued save');
  console.log('PASS offline reopening with the server stopped', engine.name(), evidence.browserVersion);
} catch (error) {
  failure = error; evidence.error = String(error); throw error;
} finally {
  await context.close();
  await ephemeral?.close();
  if (host.server.listening) { host.server.closeAllConnections(); await new Promise(resolve => host.server.close(resolve)); }
  evidence.result = failure ? 'fail' : 'pass';
  await writeFile(resolve(output, 'interactive-' + engine.name() + (process.argv.includes('--persistent') ? '-persistent' : '') + '.json'), JSON.stringify(evidence, null, 2));
  if (!failure) await rm(profile, { recursive: true, force: true });
}
