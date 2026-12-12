/// <reference lib="webworker" />
import { shellResponse } from './shell.ts';
import type { PrecacheAsset } from './pwa.ts';
declare const __APP_VERSION__: string, __PRECACHE_ASSETS__: readonly PrecacheAsset[];
const worker = globalThis as unknown as ServiceWorkerGlobalScope;
const assets = __PRECACHE_ASSETS__;
const cacheName = 'worksheet-shell-' + __APP_VERSION__;
async function completeCache(): Promise<Cache | undefined> {
  if (!(await caches.keys()).includes(cacheName)) return;
  const cache = await caches.open(cacheName);
  return (await Promise.all(assets.map(asset => cache.match(asset.path)))).every(Boolean) ? cache : undefined;
}
worker.addEventListener('install', event => { event.waitUntil((async () => {
  try {
    // Verify every response before writing the release cache. A failed install never activates.
    const responses = await Promise.all(assets.map(async asset => {
      const response = await fetch(new Request(new URL(asset.path, worker.location.origin), { cache: 'reload', integrity: asset.integrity }));
      if (response.status !== 200 || response.headers.get('Content-Type')?.split(';')[0] !== asset.type.split(';')[0]) throw Error('APP_ASSET_RESPONSE');
      const bytes = await response.clone().arrayBuffer();
      const hash = 'sha256-' + btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))));
      if (hash !== asset.integrity) throw Error('APP_ASSET_INTEGRITY');
      return response;
    }));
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
worker.addEventListener('message', event => {
  if (event.data?.type !== 'CACHE_STATUS' || event.ports.length !== 1) return;
  event.waitUntil((async () => { const ready = !!await completeCache(); event.ports[0].postMessage({ ready, version: __APP_VERSION__ }); event.ports[0].close(); })());
});
worker.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== worker.location.origin) return;
  if (event.request.mode === 'navigate' && ['/', '/index.html'].includes(url.pathname)) event.respondWith((async () => {
    const response = await (await caches.open(cacheName)).match('/shell-template'); if (!response) return new Response('Offline-Shell fehlt. Bitte einmal online öffnen.', { status: 503 });
    return shellResponse(await response.text(), worker.location.origin);
  })());
  else if (assets.some(asset => asset.path === url.pathname)) event.respondWith((async () => (await (await caches.open(cacheName)).match(url.pathname)) ?? new Response('App-Datei fehlt.', { status: 503 }))());
});
