import { shellResponse } from './src/shell.ts';
import { PWA_ASSETS, assetHeaders, workerPolicy } from './src/pwa.ts';

// Pages Advanced Mode. Only the fixed built app assets are reachable on this origin.
export default {
  async fetch(request, env) {
    const url = new URL(request.url), headers = assetHeaders('text/plain; charset=utf-8');
    if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, HEAD' } });
    const document = url.pathname === '/' || url.pathname === '/index.html';
    const asset = PWA_ASSETS.find(asset => asset.path === (document ? '/shell-template' : url.pathname));
    if (!asset) return new Response(null, { status: 404, headers });
    const file = await env.ASSETS.fetch(new URL('/' + asset.pagesFile, url.origin));
    if (file.status !== 200) return new Response('App-Datei fehlt.', { status: 503, headers });
    let response;
    if (document) {
      response = shellResponse(await file.text(), url.origin);
    } else {
      const headers = assetHeaders(asset.type);
      if (asset.path === '/sw.js') {
        headers['Service-Worker-Allowed'] = '/';
        headers['Content-Security-Policy'] = workerPolicy;
      }
      response = new Response(file.body, { headers });
    }
    return request.method === 'HEAD' ? new Response(null, { headers: response.headers }) : response;
  }
};
