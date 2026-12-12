// Minimal runtime diagnostic: no app, service worker, CSP, or external requests.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { webkit } from 'playwright';

const output = resolve('apps/worksheet/test-results'); await mkdir(output, { recursive: true });
await mkdir('test-results', { recursive: true });
const profile = await mkdtemp(resolve('test-results', 'w-'));
const persistent = !process.argv.includes('--ephemeral');
const server = createServer((_request, response) => { response.setHeader('Content-Type', 'text/html'); response.end('<!doctype html><title>Cache probe</title>'); });
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser, context;
const executablePath = process.env.WEBKIT_PATH || undefined;
const evidence = { persistent, profile, executablePath: executablePath ?? 'playwright-managed-default', nodeVersion: process.version, browserVersion: null, result: 'fail' };
try {
  if (persistent) context = await webkit.launchPersistentContext(profile, { executablePath });
  else { browser = await webkit.launch({ executablePath }); context = await browser.newContext(); }
  evidence.browserVersion = context.browser().version();
  const page = context.pages()[0] ?? await context.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  evidence.cache = await page.evaluate(async () => {
    const cache = await caches.open('direct-cache-probe');
    await cache.put('/probe', new Response('probe'));
    return { keys: (await cache.keys()).map(request => request.url), value: await cache.match('/probe').then(response => response?.text()) ?? null };
  });
  assert.equal(evidence.cache.value, 'probe', 'CacheStorage.put must be immediately readable');
  evidence.result = 'pass';
} catch (error) { evidence.error = String(error); throw error; }
finally {
  await context?.close(); await browser?.close();
  server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
  await writeFile(resolve(output, `webkit-cache-probe-${persistent ? 'persistent' : 'ephemeral'}.json`), JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify(evidence, null, 2));
  if (evidence.result === 'pass') await rm(profile, { recursive: true, force: true });
}
