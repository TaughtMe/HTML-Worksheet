import test from 'node:test';
import assert from 'node:assert/strict';
import { imported, initialInstance, initialRevision, validateRevision, validateTemplate } from '../src/model.ts';
import { normalizeInteractive } from '../src/interactive-import.ts';
import { packInteractive, unpackInteractive } from '../src/interactive-state.ts';
import { reportText } from '../src/pdf.ts';

test('interactive HTML keeps CSS, SVG, scripts and root attributes with a structural bootstrap', () => {
  const source = '<!-- <head> --><html lang="de" data-theme="dark"><head><style>svg{width:90%}</style></head><body><svg viewBox="0 0 1 1"><circle r="1"/></svg><script>document.body.dataset.ready="yes"</script></body></html>';
  const result = normalizeInteractive(source, undefined, 'fresh', '<meta charset="utf-8"><script nonce="fresh">BOOTSTRAP()</script>');
  assert.match(result.content, /data-theme="dark"/);
  assert(result.content.indexOf('BOOTSTRAP()') < result.content.indexOf('svg{'));
  assert.match(result.content, /<script nonce="fresh">document.body/);
  assert.match(result.content, /<svg/);
});
test('external scripts, frames, policies and styles fail explicitly; font references use fallback', () => {
  for (const source of ['<script src="https://example.com/a.js"></script>', '<iframe srcdoc="hello"></iframe>', '<meta http-equiv="refresh" content="0;url=https://example.com">', '<style>@import "https://example.com/a.css";</style>']) {
    assert.throws(() => normalizeInteractive(source), /INTERACTIVE_/);
  }
  const parsed = normalizeInteractive('<link rel="preconnect" href="https://fonts.gstatic.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Lexend"><p>Hallo</p>');
  assert(parsed.fontsRemoved);
  assert(!parsed.content.includes('<link'));
});
test('large Unicode storage round-trips with a distinct adapter through validation and PDF', async () => {
  const { template } = await imported(new File(['<title>App</title><script>localStorage.setItem("a","b")</script>'], 'app.html'));
  assert.equal(template.adapterId, 'interactive-storage');
  await validateTemplate(template);
  const snapshot = { storage: [['test', 'Ä'.repeat(20000)]] as [string, string][], controls: [['id:answer', '42']] as [string, string][], report: 'Antwort 42' };
  const state = packInteractive(snapshot);
  assert.deepEqual(unpackInteractive(state), snapshot);
  const instance = initialInstance(template, null);
  const revision = await initialRevision(instance.id, state, template.adapterId);
  await validateRevision(revision, instance, template);
  assert.match(reportText('App', '', state, true), /Antwort 42/);
  assert(!reportText('App', '', state, true).includes('storage-0'));
  assert.throws(() => packInteractive({ ...snapshot, storage: [['test', 'x'.repeat(140000)]] }), /INTERACTIVE_STATE/);
});
