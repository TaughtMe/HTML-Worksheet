import { preferences } from './controls.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'node:http';
import { chromium, webkit } from 'playwright';
import { PWA_ASSETS } from '../src/pwa.ts';
import { startAppServer } from '../server.mjs';
import pages from '../pages.mjs';
import { appPolicy } from '../src/shell.ts';

const output = 'apps/worksheet/test-results';
await mkdir('test-results', { recursive: true });
await mkdir(output, { recursive: true });
const engine = process.argv.includes('--webkit') || process.env.BROWSER_ENGINE === 'webkit' ? webkit : chromium;
const executablePath = process.env.BROWSER_EXECUTABLE || (engine === chromium ? process.env.CHROMIUM_PATH : undefined);
const evidence = { engine: engine.name(), stages: [] };
async function stage(name, work) { await work(); evidence.stages.push(name); console.log('PASS', name); }
async function release() {
  execFileSync(process.execPath, ['apps/worksheet/build.mjs']);
  const files = new Map(await Promise.all(PWA_ASSETS.map(async asset => ['/' + asset.pagesFile, await readFile('apps/worksheet/dist/pages/' + asset.pagesFile)])));
  const metadata = JSON.parse(await readFile('apps/worksheet/dist/release-assets.json', 'utf8'));
  return { files, metadata };
}
let current = await release(), tamper, slowIcon = false;
const host = createServer(async (req, res) => {
  const response = await pages.fetch(new Request(new URL(req.url, origin), { method: req.method }), { ASSETS: { fetch: async url => {
    if (slowIcon && url.pathname === '/icons/icon-512.png') await new Promise(resolve => setTimeout(resolve, 750));
    const bytes = current.files.get(url.pathname);
    return new Response(bytes && tamper === url.pathname ? Buffer.concat([bytes, Buffer.from('tampered')]) : bytes, { status: bytes ? 200 : 404 });
  } } });
  res.writeHead(response.status, Object.fromEntries(response.headers)); res.end(Buffer.from(await response.arrayBuffer()));
});
await new Promise(resolve => host.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + host.address().port;
const contexts = [];
async function launch() {
  const profile = await mkdtemp(resolve('test-results', 'p-'));
  const context = await engine.launchPersistentContext(profile, { executablePath, headless: true });
  contexts.push(context); evidence.browser = context.browser().version();
  context.setDefaultTimeout(15000); return context;
}
async function status(page) {
  return page.evaluate(async () => {
    const controller = navigator.serviceWorker.controller;
    if (!controller) return null;
    return new Promise((resolve, reject) => {
      const channel = new MessageChannel(), timer = setTimeout(() => reject(Error('CACHE_STATUS timeout')), 3000);
      channel.port1.onmessage = event => { clearTimeout(timer); channel.port1.close(); resolve(event.data); };
      controller.postMessage({ type: 'CACHE_STATUS' }, [channel.port2]);
    });
  });
}
let local;
try {
  await stage('fixed manifest fields, original PNG dimensions, build hashes, local/Pages MIME and foreign paths', async () => {
    for (const origin of ['data:text/html,test', 'https://app.invalid/path', 'https://app.invalid;script-src']) assert.throws(() => appPolicy('test', origin));
    const manifest = JSON.parse(current.files.get('/manifest.webmanifest'));
    assert.deepEqual([manifest.id, manifest.start_url, manifest.scope, manifest.display], ['/', '/', '/', 'standalone']);
    assert.equal(manifest.name, 'Meine Arbeitsblätter'); assert.equal(manifest.short_name, 'Arbeitsblätter');
    for (const icon of manifest.icons) { assert.equal(icon.purpose, 'any'); assert.equal(icon.type, 'image/png'); }
    for (const [file, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) {
      const png = current.files.get('/icons/' + file);
      assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a'); assert.equal(png.readUInt32BE(16), size); assert.equal(png.readUInt32BE(20), size);
    }
    assert.equal(current.metadata.assets.length, PWA_ASSETS.filter(x => x.precache).length);
    for (const asset of current.metadata.assets) {
      const source = PWA_ASSETS.find(x => x.path === asset.path);
      assert.equal(asset.integrity, 'sha256-' + createHash('sha256').update(current.files.get('/' + source.pagesFile)).digest('base64'));
    }
    local = await startAppServer(0);
    for (const base of [origin, local.origin]) {
      for (const asset of PWA_ASSETS) {
        for (const method of ['GET', 'HEAD']) {
          const response = await fetch(base + asset.path, { method });
          assert.equal(response.status, 200); assert.equal(response.headers.get('content-type'), asset.type); assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
          if (method === 'HEAD') assert.equal((await response.arrayBuffer()).byteLength, 0);
        }
      }
      for (const path of ['/unknown.js', '/icons/unknown.png', '/src/app.ts', '/release-assets.json', '/shell-template.txt', '/icons/icon-192.png/extra']) {
        const response = await fetch(base + path); assert.equal(response.status, 404); assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
      }
      assert.equal((await fetch(base, { method: 'POST' })).status, 405);
    }
    local.server.closeAllConnections(); await new Promise(resolve => local.server.close(resolve)); local = undefined;
  });
  for (const asset of PWA_ASSETS.filter(asset => asset.precache)) {
    await stage('tampered initial install rejected without release cache: ' + asset.path, async () => {
      tamper = '/' + asset.pagesFile;
      const context = await launch(), page = context.pages()[0];
      // A same-origin plain document has no product script to start a second registration.
      await page.goto(origin + '/shell-template');
      const result = await page.evaluate(async () => {
        const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
        const worker = registration.installing;
        if (!worker) throw Error('installing worker missing');
        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(Error('install did not settle')), 15000);
          const check = () => { if (['redundant', 'activated'].includes(worker.state)) { clearTimeout(timer); resolve(); } };
          worker.addEventListener('statechange', check); check();
        });
        return { state: worker.state, active: !!registration.active, caches: await caches.keys(), controlled: !!navigator.serviceWorker.controller };
      });
      assert.equal(result.state, 'redundant'); assert.equal(result.active, false); assert.equal(result.controlled, false); assert.deepEqual(result.caches.filter(name => name.startsWith('worksheet-shell-')), []);
      await context.close();
    });
  }
  tamper = undefined;
  const context = await launch(), page = context.pages()[0];
  await context.addInitScript(() => { window.pwaViolations = []; addEventListener('securitypolicyviolation', event => window.pwaViolations.push({ directive: event.effectiveDirective, blocked: event.blockedURI })); });
  let oldVersion, initialNonce;
  await stage('browser CSP permits manifest and all PNGs; readiness requires every cached asset', async () => {
    await page.goto(origin); await page.locator('.storage-card[data-ready="true"]').waitFor();
    oldVersion = (await status(page)).version; initialNonce = await page.locator('script[nonce]').evaluate(x => x.nonce);
    const dimensions = await page.evaluate(async paths => Promise.all(paths.map(path => new Promise((resolve, reject) => {
      const image = new Image(); image.onload = () => resolve([image.naturalWidth, image.naturalHeight]); image.onerror = () => reject(Error(path)); image.src = path;
    }))), ['/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png']);
    assert.deepEqual(dimensions, [[192, 192], [512, 512], [180, 180]]);
    if (engine === chromium) {
      const cdp = await context.newCDPSession(page), result = await cdp.send('Page.getAppManifest');
      assert.equal(result.errors.length, 0); assert.equal(JSON.parse(result.data).display, 'standalone'); await cdp.detach();
    }
    assert.deepEqual(await page.evaluate(() => window.pwaViolations), []);
    for (const asset of PWA_ASSETS.filter(x => x.precache)) {
      await page.evaluate(async path => {
        const cache = await caches.open((await caches.keys()).find(x => x.startsWith('worksheet-shell-')));
        window.pwaRemoved = await cache.match(path); await cache.delete(path);
      }, asset.path);
      assert.equal((await status(page)).ready, false, asset.path);
      await page.evaluate(async path => { const cache = await caches.open((await caches.keys()).find(x => x.startsWith('worksheet-shell-'))); await cache.put(path, window.pwaRemoved); }, asset.path);
    }
    assert.equal((await status(page)).ready, true);
  });
  const original = current;
  await stage('failed update preserves active complete release and locally saved answers', async () => {
    await page.getByLabel('HTML-Arbeitsblatt auswählen').setInputFiles('tests/fixtures/demo-strict-fields.html');
    await page.locator('.status-line').filter({ hasText: 'Revision 0' }).waitFor();
    await page.frameLocator('iframe').locator('#text').fill('Antwort vor fehlgeschlagenem PWA-Update');
    await page.locator('.status-line').filter({ hasText: 'Revision 1' }).waitFor();
    current = await release(); tamper = '/icons/icon-512.png';
    await preferences(page);
  await page.getByRole('button', { name: 'Nach Updates suchen' }).click();
    await page.getByText('Updateprüfung fehlgeschlagen. Bitte online erneut versuchen.', { exact: true }).waitFor();
    assert.deepEqual(await status(page), { ready: true, version: oldVersion });
    assert.equal(await page.frameLocator('iframe').locator('#text').inputValue(), 'Antwort vor fehlgeschlagenem PWA-Update');
    assert.deepEqual(await page.evaluate(() => caches.keys()), ['worksheet-shell-' + oldVersion]);
  });
  await stage('missing cache recovers after retry without losing saved answers', async () => {
    current = original; tamper = undefined;
    page.on('dialog', dialog => dialog.accept());
    slowIcon = true;
    await page.evaluate(version => caches.delete('worksheet-shell-' + version), oldVersion);
    tamper = '/shell-template.txt';
    const failed = await page.goto(origin);
    assert.equal(failed.status(), 503);
    assert.equal(await page.locator('script').count(), 0);
    assert.equal(await page.evaluate(async () => !!await caches.match('/shell-template')), false);
    tamper = undefined;
    await page.getByRole('link', {name:'Erneut versuchen'}).click();
    await page.locator('.storage-card[data-ready="true"]').waitFor();
    assert.deepEqual(await status(page), { ready: true, version: oldVersion });
    slowIcon = false;
    await page.evaluate(async version => (await caches.open('worksheet-shell-' + version)).delete('/app.js'), oldVersion);
    tamper = '/app.js';
    assert.equal((await page.goto(origin + '/index.html')).status(), 503);
    tamper = undefined;
    await page.getByRole('link', {name:'Erneut versuchen'}).click();
    await page.locator('.storage-card[data-ready="true"]').waitFor();
    await page.getByRole('button', { name: 'Lose Seiten', exact: true }).click();
    await page.getByRole('button', { name: 'Öffnen', exact: true }).click();
    await page.locator('.status-line').filter({ hasText: 'Zuletzt lokal bestätigt:' }).waitFor();
    assert.equal(await page.frameLocator('iframe').locator('#text').inputValue(), 'Antwort vor fehlgeschlagenem PWA-Update');
  });
  await stage('stopped origin: old shell, bundle, manifest, every icon and saved answer survive with fresh nonce', async () => {
    host.closeAllConnections(); await new Promise(resolve => host.close(resolve)); await assert.rejects(fetch(origin));
    const response = await page.goto(origin); assert(response.fromServiceWorker());
    await page.locator('.storage-card[data-ready="true"]').waitFor(); assert.equal((await status(page)).version, oldVersion);
    await page.getByRole('link', {name:'Datenschutz', exact:true}).click();
    const privacy = page.getByRole('dialog', {name:'Datenschutz'});
    await privacy.getByText(/Cloudflare Pages/).waitFor();
    await privacy.getByRole('button', {name:'Schließen'}).click();
    await page.waitForURL(origin + '/');
    assert.notEqual(await page.locator('script[nonce]').evaluate(x => x.nonce), initialNonce);
    assert.equal(await page.locator('html').getAttribute('data-app-version'), oldVersion);
    for (const asset of PWA_ASSETS.filter(x => x.precache)) {
      const response = await page.goto(origin + asset.path);
      assert(response.fromServiceWorker()); assert.equal(response.status(), 200); assert.equal(response.headers()['content-type'], asset.type);
    }
    await page.goto(origin); await page.locator('.storage-card[data-ready="true"]').waitFor();
    await page.getByRole('button', { name: 'Lose Seiten', exact: true }).click();
    await page.getByRole('button', { name: 'Öffnen', exact: true }).click();
    await page.locator('.status-line').filter({ hasText: 'Zuletzt lokal bestätigt:' }).waitFor();
    assert.equal(await page.frameLocator('iframe').locator('#text').inputValue(), 'Antwort vor fehlgeschlagenem PWA-Update');
    assert.deepEqual(await page.evaluate(() => window.pwaViolations), []);
  });
  await stage('offline missing shell offers retry without deleting other entries', async () => {
    await page.evaluate(async version => (await caches.open('worksheet-shell-' + version)).delete('/shell-template'), oldVersion);
    assert.equal((await page.goto(origin)).status(), 503);
    await page.getByRole('link', {name:'Erneut versuchen'}).waitFor();
    assert.equal(await page.evaluate(async () => !!await caches.match('/app.js')), true);
  });
} catch (error) { evidence.error = String(error); throw error; }
finally {
  for (const context of contexts) await context.close();
  for (const server of [host, local?.server].filter(Boolean)) { server.closeAllConnections(); if (server.listening) await new Promise(resolve => server.close(resolve)); }
  evidence.at = new Date().toISOString(); await writeFile(output + '/pwa-' + evidence.engine + '.json', JSON.stringify(evidence, null, 2));
}
