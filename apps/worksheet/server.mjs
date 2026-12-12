import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { shellResponse } from './src/shell.ts';
import { PWA_ASSETS, assetHeaders, workerPolicy } from './src/pwa.ts';
export async function startAppServer(port = 4174) {
  const files = new Map(); for (const asset of PWA_ASSETS) files.set(asset.path, { ...asset, bytes: await readFile(new URL('./dist/' + asset.file, import.meta.url)) });
  const requests = [], server = createServer(async (req, res) => {
    requests.push({ method: req.method, url: req.url }); const path = new URL(req.url, 'http://app.invalid').pathname;
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer'); res.setHeader('Cache-Control', 'no-store');
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405, { Allow: 'GET, HEAD' }); res.end(); return; }
    if (path === '/' || path === '/index.html') {
      const response = shellResponse(files.get('/shell-template').bytes.toString('utf8'), `http://127.0.0.1:${server.address().port}`);
      for (const [key, value] of response.headers) res.setHeader(key, value);
      res.end(req.method === 'HEAD' ? undefined : await response.text());
    } else if (files.has(path)) {
      const asset = files.get(path);
      for (const [key, value] of Object.entries(assetHeaders(asset.type))) res.setHeader(key, value);
      if (path === '/sw.js') { res.setHeader('Service-Worker-Allowed', '/'); res.setHeader('Content-Security-Policy', workerPolicy); }
      res.end(req.method === 'HEAD' ? undefined : asset.bytes);
    } else { res.writeHead(404); res.end('Not found'); }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); }); return { server, requests, origin: `http://127.0.0.1:${server.address().port}` };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) { const { origin } = await startAppServer(Number(process.env.APP_PORT || 4174)); console.log(origin); }
