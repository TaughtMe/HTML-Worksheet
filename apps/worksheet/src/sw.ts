/// <reference lib="webworker" />
import { shellHeaders, shellResponse } from './shell.ts';
import { assetHeaders, type PrecacheAsset } from './pwa.ts';
declare const __APP_VERSION__: string, __PRECACHE_ASSETS__: readonly PrecacheAsset[];
const worker = globalThis as unknown as ServiceWorkerGlobalScope;
const assets = __PRECACHE_ASSETS__;
const cacheName = 'worksheet-shell-' + __APP_VERSION__;
async function completeCache(): Promise<Cache | undefined> {
  if (!(await caches.keys()).includes(cacheName)) return;
  const cache = await caches.open(cacheName);
  return (await Promise.all(assets.map(asset => cache.match(asset.path)))).every(Boolean) ? cache : undefined;
}
async function verifiedAsset(asset: PrecacheAsset): Promise<Response> {
  const response = await fetch(new Request(new URL(asset.path, worker.location.origin), { cache: 'reload', redirect: 'error', signal: AbortSignal.timeout(10000), integrity: asset.integrity }));
  if (response.status !== 200 || response.headers.get('Content-Type')?.split(';')[0] !== asset.type.split(';')[0]) throw Error('APP_ASSET_RESPONSE');
  const bytes = await response.arrayBuffer();
  const hash = 'sha256-' + btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))));
  if (hash !== asset.integrity) throw Error('APP_ASSET_INTEGRITY');
  return new Response(bytes, { headers: assetHeaders(asset.type) });
}

// Only refill missing entries of this worker's release. Never combine builds.
async function cachedAsset(cache: Cache, asset: PrecacheAsset): Promise<Response> {
  const hit = await cache.match(asset.path);
  if (hit) return hit;
  const response = await verifiedAsset(asset);
  await cache.put(asset.path, response.clone());
  return response;
}
async function startApp(): Promise<Response> {
  try {
    const cache = await caches.open(cacheName);
    const [shell] = await Promise.all(['/shell-template', '/app.js'].map(path =>
      cachedAsset(cache, assets.find(asset => asset.path === path)!)));
    return shellResponse(await shell.text(), worker.location.origin);
  } catch {
    const headers = shellHeaders(crypto.randomUUID(), worker.location.origin);
    return new Response(`<!doctype html><html lang="de"><meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>App erneut öffnen</title><main><h1>Die App konnte nicht starten</h1>
      <p>Für den Start fehlen App-Dateien. Prüfe deine Internetverbindung und versuche es noch einmal.</p>
      <p><a href="/">Erneut versuchen</a></p>
      <p>Bitte lösche weder die App noch die Websitedaten. Dort können deine Hefte gespeichert sein.</p></main></html>`,
      { status: 503, headers });
  }
}
worker.addEventListener('install', event => { event.waitUntil((async () => {
  try {
    // Verify every response before writing the release cache. A failed install never activates.
    const responses = await Promise.all(assets.map(verifiedAsset));
    const cache = await caches.open(cacheName);
    await Promise.all(assets.map((asset, index) => cache.put(asset.path, responses[index])));
    if (!await completeCache()) throw Error('APP_CACHE_INCOMPLETE');
    await worker.skipWaiting();
  } catch (error) {
    await caches.delete(cacheName);
    throw error;
  }
})()); });
worker.addEventListener('activate', event => { event.waitUntil((async () => {
  if (!await completeCache()) throw Error('APP_CACHE_INCOMPLETE');
  for (const name of await caches.keys()) if (name.startsWith('worksheet-shell-') && name !== cacheName) await caches.delete(name);
  await worker.clients.claim();
})()); });
let optionalRepair: Promise<unknown> | undefined;
worker.addEventListener('message', event => {
  if (event.data?.type !== 'CACHE_STATUS' || event.ports.length !== 1) return;
  event.waitUntil((async () => { await optionalRepair; const ready = !!await completeCache(); event.ports[0].postMessage({ ready, version: __APP_VERSION__ }); event.ports[0].close(); })());
});
worker.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== worker.location.origin) return;
  if (event.request.mode === 'navigate' && ['/', '/index.html'].includes(url.pathname)) {
    event.respondWith(startApp());
    // Optional assets must never delay opening an offline worksheet.
    optionalRepair = caches.open(cacheName).then(cache => Promise.allSettled(assets
      .filter(asset => !['/shell-template', '/app.js'].includes(asset.path))
      .map(asset => cachedAsset(cache, asset)))).catch(() => undefined);
    event.waitUntil(optionalRepair);
    return;
  }
  const asset = assets.find(item => item.path === url.pathname);
  if (asset) event.respondWith(caches.open(cacheName).then(cache => cachedAsset(cache, asset))
    .catch(() => new Response('App-Datei fehlt.', { status: 503 })));
});
