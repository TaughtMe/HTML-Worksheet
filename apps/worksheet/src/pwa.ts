// The complete local route allowlist. Never derive asset paths from requests.
export const PWA_ASSETS = [
  { path: '/shell-template', file: 'shell-template', pagesFile: 'shell-template.txt', type: 'text/plain; charset=utf-8', precache: true },
  { path: '/app.js', file: 'app.js', pagesFile: 'app.js', type: 'text/javascript; charset=utf-8', precache: true },
  { path: '/manifest.webmanifest', file: 'manifest.webmanifest', pagesFile: 'manifest.webmanifest', type: 'application/manifest+json; charset=utf-8', precache: true },
  { path: '/icons/icon-192.png', file: 'icons/icon-192.png', pagesFile: 'icons/icon-192.png', type: 'image/png', precache: true },
  { path: '/icons/icon-512.png', file: 'icons/icon-512.png', pagesFile: 'icons/icon-512.png', type: 'image/png', precache: true },
  { path: '/icons/apple-touch-icon.png', file: 'icons/apple-touch-icon.png', pagesFile: 'icons/apple-touch-icon.png', type: 'image/png', precache: true },
  { path: '/sw.js', file: 'sw.js', pagesFile: 'sw.js', type: 'text/javascript; charset=utf-8', precache: false }
] as const;
export type PrecacheAsset = { path: string; type: string; integrity: string };
export const workerPolicy = "default-src 'none'; script-src 'self'; connect-src 'self'; worker-src 'none'";
export function assetHeaders(type: string): Record<string, string> {
  return { 'Content-Type': type, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' };
}
