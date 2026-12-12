// Failure evidence only; this never changes app readiness or its deadlines.
export async function startupDiagnostics(page) {
  return page.evaluate(async () => {
    const registrations = await navigator.serviceWorker.getRegistrations();
    const cacheEntries = [];
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      cacheEntries.push({ name, urls: (await cache.keys()).map(request => request.url) });
    }
    return {
      url: location.href, ready: document.querySelector('.storage-card')?.getAttribute('data-ready'),
      storageMessage: document.querySelector('.storage-message')?.textContent,
      error: document.querySelector('.main-error')?.textContent,
      importDisabled: document.querySelector('[aria-label="Blatt öffnen"]')?.disabled,
      controller: navigator.serviceWorker.controller?.state ?? null,
      registrations: registrations.map(registration => ({ scope: registration.scope, active: registration.active?.state, installing: registration.installing?.state, waiting: registration.waiting?.state })),
      cacheEntries
    };
  });
}
