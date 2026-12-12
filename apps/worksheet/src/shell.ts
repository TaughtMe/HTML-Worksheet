export function appPolicy(nonce: string, origin: string): string {
  const local = new URL(origin);
  if (!['http:', 'https:'].includes(local.protocol) || local.origin !== origin || /[\s;,'"]/u.test(origin)) throw Error('APP_ORIGIN');
  return `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; img-src data: ${origin}/icons/icon-192.png ${origin}/icons/icon-512.png ${origin}/icons/apple-touch-icon.png; manifest-src ${origin}/manifest.webmanifest; connect-src 'none'; frame-src 'none'; child-src 'none'; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
}
export function shellHeaders(nonce: string, origin: string): Record<string, string> {
  return { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': appPolicy(nonce, origin), 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), clipboard-read=(), clipboard-write=(), fullscreen=(), payment=(), usb=(), serial=(), bluetooth=(), display-capture=(), web-share=(self)' };
}
export function shellResponse(template: string, origin: string): Response {
  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24))));
  return new Response(template.replaceAll('__APP_NONCE__', nonce), { headers: shellHeaders(nonce, origin) });
}
