import { Budget, decode, exact, positive, revision, validateState } from './contract.ts';
import type { Field, State } from './contract.ts';
import type { StrictConfig } from './strict-import.ts';
import { interactiveAdapter } from '../../worksheet/src/interactive-adapter.ts';
declare const __LAB_CONFIG__: { origin: string; measure?: boolean; manifest: Field[]; durability?: 'memory' | 'committed'; readOnly?: boolean; mode?: 'strict-v1' | 'interactive-v1'; action?: StrictConfig['action']; initialStorage?: [string, string][] };
import { renderView } from '../../worksheet/src/capture.ts';
import { worksheetPages } from '../../worksheet/src/pages.ts';
let pages: ReturnType<typeof worksheetPages>;
const config = __LAB_CONFIG__;
const durability = config.durability === 'committed' ? 'committed' : 'memory';
let port: MessagePort | null = null, sid = '', incoming = 0, outgoing = 0;
let phase = 'init', rev = 0, changeId = 0, pending = 0, request = 0, dirty = false;
let quiet: ReturnType<typeof setTimeout> | undefined, maxWait: ReturnType<typeof setTimeout> | undefined;
let lastRequest = 1;
let snapshotAttempts = 0;
let sentSnapshot: State | null = null, confirmedExport = '';
const inputBudget = new Budget(), outputBudget = new Budget();
let strictButton: HTMLButtonElement | null = null, strictTarget: HTMLInputElement | null = null;
let editingLocked = false;
let focusBeforeLock: { element: HTMLElement; start: number | null; end: number | null } | null = null;
const interactive = config.mode === 'interactive-v1' ? interactiveAdapter(config.initialStorage!, changed, !!config.readOnly, () => pages?.report() ?? document.body.innerText) : null;
const adapterId = interactive ? 'interactive-storage' : 'standard-fields';
function lockEditing(lock: boolean) {
  if (durability !== 'committed') return;
  const next = lock || !!config.readOnly;
  if (interactive) { document.documentElement.inert = !!config.readOnly; return; }
  if (next && !editingLocked) {
    const element = document.activeElement;
    if (element instanceof HTMLElement && element.id) {
      const text = element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement && element.type === 'text';
      focusBeforeLock = { element, start: text ? (element as HTMLInputElement).selectionStart : null, end: text ? (element as HTMLInputElement).selectionEnd : null };
    }
  }
  editingLocked = next;
  for (const element of document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | HTMLButtonElement>('input,textarea,select,button')) element.disabled = next;
  if (!next && focusBeforeLock) {
    const saved = focusBeforeLock; focusBeforeLock = null; saved.element.focus({ preventScroll: true });
    if (saved.start !== null && saved.end !== null) (saved.element as HTMLInputElement).setSelectionRange(saved.start, saved.end);
  }
}
let stopMeasuring: (() => void) | undefined;
function measureSheet() {
  if (!config.measure || !document.body || typeof ResizeObserver === 'undefined') return;
  let previous = '', last = -Infinity, timer: ReturnType<typeof setTimeout> | undefined;
  let lastFrameHeight = 0, lastHeight = 0, lastRaw = 0, expanded = false, retryWidth = false;
  const bound = (n: number) => Math.min(65536, Math.max(1, Math.ceil(n) || 1));
  function measure() {
    timer = undefined;
    if (phase !== 'active' || !document.body || !innerWidth) return;
    last = performance.now();
    const body = document.body, rect = body.getBoundingClientRect();
    const root = document.documentElement;
    // Use body bounds when nothing overflows. Root scrollHeight alone is at
    // least the viewport, even after the worksheet shrinks to a short page.
    const bottom = Math.max(rect.bottom, rect.top + body.scrollHeight) + scrollY + (parseFloat(getComputedStyle(body).marginBottom) || 0);
    let height = bound(Math.max(bottom, root.scrollHeight > innerHeight ? root.scrollHeight : 0));
    // A vh-based layout can grow whenever the host fits the previous report.
    // Keep the first height if enlarging the frame only generated more overflow.
    const raw = height;
    if (lastFrameHeight && ((innerHeight > lastFrameHeight && height > innerHeight && height > lastHeight
        && height - lastHeight <= 2 * (innerHeight - lastFrameHeight) + 1)
      || (lastFrameHeight === innerHeight && raw === lastRaw))) height = lastHeight;
    const group = pages?.size(height);
    if (group) height = bound(group.height);
    const overflow = root.scrollWidth > innerWidth;
    const width = group ? bound(group.width) : retryWidth && !overflow ? 1 : bound(Math.max(innerWidth, root.scrollWidth));
    const index = pages?.index ?? 0, count = pages?.count ?? 0;
    const gate = pages?.gate ?? 'free';
    const single = index > 0 || document.querySelectorAll('[data-worksheet-page], .page, .a4, .sheet').length === 1;
    const key = [innerWidth, width, height, single, index, count, gate].join('/');
    lastFrameHeight = innerHeight;
    lastHeight = height;
    lastRaw = raw;
    if (previous === key || pending || request) {
      if (previous !== key) schedule();
      return;
    }
    expanded = overflow || (expanded && !retryWidth);
    retryWidth = false;
    previous = key;
    try { send('SHEET_SIZE', { width, height, single, index, count, gate }); } catch { stop(); }
  }
  function schedule() {
    if (timer === undefined && phase === 'active') timer = setTimeout(measure, Math.max(0, 500 - (performance.now() - last)));
  }
  function refreshPages() {
    // A quick swipe back can coalesce with a button command. Acknowledge even
    // when the final index and dimensions equal the previous report.
    previous = '';
    lastFrameHeight = 0;
    retryWidth = expanded;
    clearTimeout(timer);
    timer = setTimeout(measure, Math.max(0, 180 - (performance.now() - last)));
  }
  if (interactive) pages = worksheetPages(refreshPages);
  const observer = new ResizeObserver(schedule);
  observer.observe(document.body);
  // Reprobe at the available width after removing a previously overflowing element.
  const removals = new MutationObserver(records => {
    if (interactive && records.some(r => r.type === 'childList' && (r.addedNodes.length || r.removedNodes.length))) {
      if (pages && !pages.intact()) { pages.dispose(); pages = undefined; refreshPages(); }
      if (!pages && document.querySelector('.tasks > .task, [data-worksheet-page]')) pages = worksheetPages(refreshPages);
    }
    if (pages && records.some(r => r.attributeName === 'data-worksheet-locked')) pages.reconcile();
    if (expanded && records.some(record => record.type === 'attributes' || Array.from(record.removedNodes).some(node => node.nodeType === 1))) {
      retryWidth = true;
      schedule();
    }
  });
  removals.observe(document.body, { childList: true, subtree: true, attributeFilter: ['hidden', 'class', 'style', 'open', 'data-worksheet-locked'] });
  window.addEventListener('resize', schedule);
  stopMeasuring = () => { observer.disconnect(); removals.disconnect(); clearTimeout(timer); window.removeEventListener('resize', schedule); };
  schedule();
}
function stop() { phase = 'closed'; stopMeasuring?.(); pages?.dispose(); clearTimeout(quiet); clearTimeout(maxWait); interactive?.dispose(); strictButton?.removeEventListener('click', strictClick); port?.close(); }
function send(type: string, payload: unknown) {
  if (!port || phase === 'closed') return;
  const data = JSON.stringify({ v: 1, sessionId: sid, seq: ++outgoing, type, payload });
  decode(data, [], outputBudget); port.postMessage(data);
}
function fail(code: string) { try { send('ADAPTER_ERROR', { code }); } finally { stop(); } }
function captureFailed(code = 'STATE_LIMIT') {
  if (!interactive) { fail('SERIALIZE_FAILED'); return; }
  const requestId = request;
  sentSnapshot = null; request = 0; dirty = false; lockEditing(false);
  send('CAPTURE_FAILED', { requestId, code });
}
function tryCapture(): State | null {
  try { return capture(); }
  catch { captureFailed(); return null; }
}
function strictBindings(ids: Map<string, HTMLElement>) {
  if (config.mode === undefined && config.action === undefined) return null;
  const action = config.action;
  if (config.mode !== 'strict-v1' || !exact(action, ['kind', 'buttonId', 'targetId']) || action.kind !== 'toggle-checkbox') throw Error('UNSUPPORTED_FIELD');
  const button = ids.get(action.buttonId), target = ids.get(action.targetId);
  if (!(button instanceof HTMLButtonElement) || button.type !== 'button' || button.form || document.querySelectorAll('button').length !== 1
    || button.getAttribute('data-ws-action') !== action.kind || button.getAttribute('data-ws-target') !== action.targetId
    || !(target instanceof HTMLInputElement) || target.type !== 'checkbox' || target.form
    || !config.manifest.some(field => field.id === action.targetId && field.kind === 'checkbox')
    || (strictButton && button !== strictButton) || (strictTarget && target !== strictTarget)) throw Error('UNSUPPORTED_FIELD');
  return { button, target };
}
function strictClick() {
  if (phase !== 'active' || config.readOnly || durability === 'committed' && (pending || request)) return;
  try { const binding = strictBindings(fieldElements())!; binding.target.checked = !binding.target.checked; changed(); }
  catch { fail('UNSUPPORTED_FIELD'); }
}
function fieldElements(): Map<string, HTMLElement> {
  if ([...document.querySelectorAll('*')].some(e => e.shadowRoot)) throw Error('UNSUPPORTED_FIELD');
  const all = [...document.querySelectorAll<HTMLElement>('[id]')]; const ids = new Map<string, HTMLElement>();
  for (const e of all) { if (ids.has(e.id)) throw Error('AMBIGUOUS_ID'); ids.set(e.id, e); }
  const inventory: { id: string; kind: string; options: string[] }[] = [];
  for (const e of document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input,textarea,select')) {
    if (!ids.has(e.id)) throw Error('UNSUPPORTED_FIELD');
    if (e instanceof HTMLInputElement && e.type === 'radio') {
      const group = e.closest('fieldset[data-ws-radio-group]');
      if (!group || group.id !== e.name || group.parentElement?.closest('fieldset[data-ws-radio-group]')) throw Error('UNSUPPORTED_FIELD');
      continue;
    }
    const kind = e instanceof HTMLTextAreaElement ? 'text' : e instanceof HTMLSelectElement ? (e.multiple ? 'select-many' : 'select-one') : e.type;
    if (!['text', 'checkbox', 'select-one', 'select-many'].includes(kind)) throw Error('UNSUPPORTED_FIELD');
    inventory.push({ id: e.id, kind, options: e instanceof HTMLSelectElement ? [...e.options].map(o => o.value) : [] });
  }
  for (const e of document.querySelectorAll('fieldset[data-ws-radio-group]')) {
    const radios = [...e.querySelectorAll<HTMLInputElement>('input[type=radio]')];
    if (radios.some(r => r.form !== radios[0]?.form)) throw Error('UNSUPPORTED_FIELD');
    inventory.push({ id: e.id, kind: 'radio', options: radios.map(r => r.id) });
  }
  inventory.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  if (JSON.stringify(inventory) !== JSON.stringify(config.manifest)) throw Error('UNSUPPORTED_FIELD');
  strictBindings(ids);
  return ids;
}
function capture(): State {
  if (interactive) return interactive.capture();
  const ids = fieldElements();
  return validateState({ schemaVersion: 1, fields: config.manifest.map(m => {
    const e = ids.get(m.id)!; let value: string | boolean | null | string[];
    if (m.kind === 'text') value = (e as HTMLInputElement).value;
    else if (m.kind === 'checkbox') value = (e as HTMLInputElement).checked;
    else if (m.kind === 'radio') value = m.options.find(id => (ids.get(id) as HTMLInputElement).checked) ?? null;
    else if (m.kind === 'select-many') value = [...(e as HTMLSelectElement).selectedOptions].map(o => o.value);
    else value = (e as HTMLSelectElement).selectedIndex < 0 ? null : (e as HTMLSelectElement).value;
    return { id: m.id, kind: m.kind, value };
  }) }, config.manifest);
}
function restore(state: State) {
  if (interactive) { interactive.restore(state); lockEditing(false); return; }
  const ids = fieldElements();
  for (const f of state.fields) {
    const e = ids.get(f.id)!;
    if (f.kind === 'text') (e as HTMLInputElement).value = f.value as string;
    else if (f.kind === 'checkbox') (e as HTMLInputElement).checked = f.value as boolean;
    else if (f.kind === 'radio') { for (const id of config.manifest.find(m => m.id === f.id)!.options) (ids.get(id) as HTMLInputElement).checked = id === f.value; }
    else {
      const select = e as HTMLSelectElement;
      for (const o of select.options) o.selected = Array.isArray(f.value) ? f.value.includes(o.value) : o.value === f.value;
      if (f.kind === 'select-one' && f.value === null) select.selectedIndex = -1;
    }
  }
  lockEditing(false);
}
function snapshot(current?: State) {
  if (request && !pending) {
    if (interactive && ++snapshotAttempts > 4) { captureFailed('STATE_BUSY'); changed(); return; }
    dirty = false; lockEditing(true);
    const state = current ?? tryCapture();
    sentSnapshot = state;
    if (state) send('STATE_SNAPSHOT', { requestId: request, baseRevision: rev, state });
  }
}
function flush() {
  clearTimeout(quiet); clearTimeout(maxWait); quiet = maxWait = undefined;
  if (phase !== 'active' || pending || request || !dirty) return;
  const state = tryCapture();
  if (!state) return;
  dirty = false; pending = ++changeId; lockEditing(true); send('STATE_CHANGED', { changeId: pending, baseRevision: rev, state });
}
function changed() {
  if (phase !== 'active' || config.readOnly) return;
  const committing = durability === 'committed' && (pending || request);
  // Disabling a focused strict field can itself dispatch change in WebKit.
  // Its value is already captured. Interactive scripts may still make real edits.
  if (committing && !interactive) return;
  if (config.measure && !dirty) send('DIRTY', {});
  dirty = true;
  if (committing) return;
  clearTimeout(quiet);
  quiet = setTimeout(() => { try { flush(); } catch { fail('SERIALIZE_FAILED'); } }, 500);
  maxWait ??= setTimeout(() => { try { flush(); } catch { fail('SERIALIZE_FAILED'); } }, 2000);
}
function onPort(event: MessageEvent) {
  try {
    const x = decode(event.data, event.ports.length === 1 ? [] : event.ports, inputBudget), p = x.payload;
    if (event.ports.length && x.type !== 'RENDER_VIEW') throw Error('PROTOCOL');
    if (x.sessionId !== sid || x.seq !== ++incoming) throw Error('PROTOCOL');
    if (x.type === 'CLOSE' && exact(p, ['code']) && ['USER_CLOSE', 'REPLACED', 'TIMEOUT', 'PROTOCOL', 'NAVIGATION'].includes(p.code)) { stop(); return; }
    if (x.type === 'RESTORE_STATE' && phase === 'restore' && exact(p, ['requestId', 'revision', 'adapterId', 'adapterVersion', 'state']) && p.requestId === 1 && revision(p.revision) && p.adapterId === adapterId && p.adapterVersion === 1) {
      restore(validateState(p.state, config.manifest)); rev = p.revision; phase = 'active'; send('RESTORED', { requestId: 1, revision: rev });
      measureSheet();
      if (interactive) changed();
      return;
    }
    if (x.type === 'RENDER_VIEW' && phase === 'active' && config.measure && event.ports.length === 1 && exact(p, ['revision']) && revision(p.revision)) {
      const out = event.ports[0];
      void (async () => {
        try {
          if (p.revision !== rev || dirty || request || pending) throw Error();
          const before = JSON.stringify(capture());
          if (before !== confirmedExport) throw Error();
          const images = await renderView(!!interactive, pages);
          if (phase !== 'active' || dirty || pending || request || p.revision !== rev || before !== JSON.stringify(capture())) throw Error();
          out.postMessage(images, images.map(i => i.pixels));
        } catch (e) { out.postMessage(e instanceof Error && e.message === 'SIZE' ? 'SIZE' : 'FAILED'); }
        finally { out.close(); }
      })();
      return;
    }
    if (x.type === 'SHOW_PAGE' && phase === 'active' && config.measure && exact(p, ['index'])
      && Number.isSafeInteger(p.index) && p.index >= 0 && p.index <= 200) {
      // A dynamic worksheet can remove its page group while a command is in flight.
      if (pages && p.index <= pages.count) pages.show(p.index);
      return;
    }
    if (x.type === 'STATE_ACCEPTED' && phase === 'active' && pending && exact(p, ['changeId', 'revision', 'durability']) && p.changeId === pending && revision(p.revision) && p.revision >= rev && p.revision <= rev + 1 && p.durability === durability) {
      rev = p.revision; pending = 0; if (request) snapshot(); else { lockEditing(false); if (dirty) changed(); } return;
    }
    if (x.type === 'REQUEST_STATE' && phase === 'active' && !request && exact(p, ['requestId', 'reason']) && positive(p.requestId) && p.requestId === lastRequest + 1 && ['checkpoint', 'close', 'export'].includes(p.reason)) {
      request = p.requestId; lastRequest = request; snapshotAttempts = 0; clearTimeout(quiet); clearTimeout(maxWait); quiet = maxWait = undefined; snapshot(); return;
    }
    if (x.type === 'SNAPSHOT_ACCEPTED' && request && exact(p, ['requestId', 'revision', 'durability']) && p.requestId === request && revision(p.revision) && p.revision >= rev && p.revision <= rev + 1 && p.durability === durability) {
      rev = p.revision;
      if (interactive) {
        // Scripted .value/.checked writes need not dispatch input or change.
        const current = tryCapture();
        if (!current) return;
        if (dirty || JSON.stringify(current) !== JSON.stringify(sentSnapshot)) { snapshot(current); return; }
        send('SNAPSHOT_SETTLED', { requestId: request, revision: rev });
      }
      confirmedExport = JSON.stringify(sentSnapshot); sentSnapshot = null;
      request = 0; lockEditing(false); if (dirty) changed(); return;
    }
    if ((x.type === 'STATE_REJECTED' && pending && exact(p, ['changeId', 'code']) && p.changeId === pending
      || x.type === 'SNAPSHOT_REJECTED' && request && exact(p, ['requestId', 'code']) && p.requestId === request)
      && ['CONFLICT', 'STORAGE_ERROR', 'READ_ONLY'].includes(p.code)) { stop(); return; }
    throw Error('PROTOCOL');
  } catch { fail('RESTORE_FAILED'); }
}
function init(event: MessageEvent) {
  const p = event.data;
  if (phase !== 'init' || event.source !== parent || event.origin !== config.origin || event.ports.length !== 1 || !exact(p, ['v', 'type', 'sessionId']) || p.v !== 1 || p.type !== 'INIT' || typeof p.sessionId !== 'string' || !/^[a-f0-9]{32}$/.test(p.sessionId)) return;
  window.removeEventListener('message', init);
  sid = p.sessionId; port = event.ports[0]; port.onmessage = onPort; port.onmessageerror = stop; port.start(); phase = 'restore';
  try {
    const binding = interactive ? null : strictBindings(fieldElements());
    if (binding) { strictButton = binding.button; strictTarget = binding.target; strictButton.addEventListener('click', strictClick); }
    send('READY', { adapterId, adapterVersion: 1 });
  }
  catch { fail('UNSUPPORTED_FIELD'); }
}
window.addEventListener('message', init);
document.addEventListener('input', changed); document.addEventListener('change', changed);

// Native form reset runs after its event dispatch and emits no input/change.
document.addEventListener('reset', () => setTimeout(changed, 0));
