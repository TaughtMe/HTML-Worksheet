import { addBook } from './controls.mjs';
// New UI regression only: visible 390px quick navigation, real notebook/chapter and distinct worksheet cards.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { startAppServer } from '../server.mjs';
import { captureApp, importWorksheet } from './functional-ui.mjs';
const output = 'apps/worksheet/test-results'; await mkdir(output, { recursive: true });
const notebook = 'Mathematik 8', chapter = 'Prozentrechnung';
const source = '<h2>Mobiles Navigationsblatt</h2><input id="answer" type="text"><input id="check" type="checkbox"><button id="toggle" type="button" data-ws-action="toggle-checkbox" data-ws-target="check">Toggle</button>';
let browser, server, result; const visits = [];
async function prompt(page, label, value) { page.once('dialog', dialog => dialog.accept(value)); await page.getByRole('button', { name: label, exact: true }).click(); }
async function addSheet(page, title) {
  await importWorksheet(page, { name: title + '.html', mimeType: 'text/html', buffer: Buffer.from(source) }, 'Seite hinzufügen');
  await page.locator('.status-line').filter({ hasText: 'Revision 0' }).waitFor();
  await page.getByRole('button', { name: 'Blatt schließen', exact: true }).click(); await page.locator('iframe').waitFor({ state: 'detached' });
}
try {
  const app = await startAppServer(0); server = app.server;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true, args: ['--no-sandbox'] });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } }); context.setDefaultTimeout(7000);
  const page = await context.newPage(); await page.goto(app.origin);
  const action = name => page.getByRole('button', { name, exact: true });
  const title = name => page.getByRole('heading', { name, level: 1, exact: true }).waitFor();
  const quick = page.getByRole('navigation', { name: 'Schnellnavigation', exact: true });
  const cards = () => page.locator('.card-title:visible').allTextContents();
  await title('Alle Arbeitshefte');
  assert.equal(await page.locator('.book-grid > *').count(), 1);
  await prompt(page, 'Ordner', 'Klasse 8'); await title('Klasse 8');
  await addBook(page, notebook); await title(notebook);
  await addSheet(page, 'Einstieg');
  await addSheet(page, 'Rabatte');
  await addSheet(page, 'Mehrwertsteuer');
  await prompt(page, 'Kapitel vor Seite 2 einfügen', chapter);
  await action(chapter).waitFor();
  assert.equal(await action('Einstellungen').count(), 0);
  assert(await action('Aktionen für ' + notebook).isVisible());
  assert.deepEqual(await cards(), ['Einstieg','Rabatte','Mehrwertsteuer']);
  await action(chapter).click();
  assert.deepEqual(await cards(), ['Einstieg']);
  await action('Alle einklappen').click();
  assert.deepEqual(await cards(), []);
  assert.equal(await action(chapter).getAttribute('aria-expanded'), 'false');
  await action('Alle ausklappen').click();
  await prompt(page, 'Kapitel vor Seite 3 einfügen', 'Steuern');
  await action('Steuern').waitFor();
  await page.reload(); await title('Alle Arbeitshefte');
  await action(notebook).waitFor();
  await quick.getByRole('button', {name:'Klasse 8'}).click(); await title('Klasse 8');
  assert.equal(await page.locator('.book-open').count(), 1);
  await action(notebook).click(); await title(notebook);
  assert.deepEqual(await cards(), ['Einstieg','Rabatte','Mehrwertsteuer']);
  assert.deepEqual(await page.locator('.chapter-toggle').evaluateAll(nodes=>nodes.map(el=>el.getAttribute('aria-label'))), ['Ohne Kapitel',chapter,'Steuern']);
  await action(chapter).click(); assert.deepEqual(await cards(), ['Einstieg','Mehrwertsteuer']);
  for (const width of [390,820,1280]) {
    await page.setViewportSize({width,height:900});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
    visits.push({width, cards:await cards()});
    await page.screenshot({path:output+'/book-'+width+'.png', fullPage:true});
  }
  await action('Alle Arbeitshefte').click(); await title('Alle Arbeitshefte');
  await page.screenshot({path:output+'/books.png',fullPage:true});
  await prompt(page, 'Ordner', 'Klasse 9'); await title('Klasse 9');
  assert.equal(await page.locator('.book-open').count(),0);
  await action('Klasse 8').click(); await title('Klasse 8');
  await action(notebook).click(); await title(notebook);
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({ path: output + '/mobile-navigation-390.png', fullPage: true });
  await page.getByRole('button', { name: 'Öffnen', exact: true }).first().click();
  await page.locator('.status-line').filter({ hasText: 'Revision 0' }).waitFor();
  const screenshots = await captureApp(page, output);
  result = { result: 'pass', browserVersion: browser.version(), viewport: { width: 390, height: 844 }, visits, screenshot: output + '/mobile-navigation-390.png', screenshots, scope: 'New mobile navigation and rendered worksheet captures only; no physical device claim' };
  console.log('PASS visible mobile navigation: All -> notebook -> chapter with distinct cards');
} catch (error) { result = { result: 'fail', error: String(error), visits }; process.exitCode = 1; console.log('FAIL', String(error)); }
finally { await browser?.close(); if (server) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); } await writeFile(output + '/mobile-navigation.json', JSON.stringify(result, null, 2)); }
