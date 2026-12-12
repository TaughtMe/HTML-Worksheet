import { packInteractive, unpackInteractive } from './interactive-state.ts';
import type { State } from '../../security-lab/src/contract.ts';

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
// Kreis-Werkstatt v1 resets from its home screen by replacing tasks with {}.
// Its detached numeric fields and solution panels must not repopulate the newly cleared tasks.
function clearResetFields(before: string | undefined, after: string | null, fields: Map<string, unknown>) {
  if (!before || !after) return;
  const tasks = (raw: string) => {
    try {
      const value = JSON.parse(raw)?.tasks;
      return value && typeof value === 'object' && !Array.isArray(value) ? Object.keys(value) : null;
    } catch { return null; }
  };
  const next = tasks(after);
  if (!next || next.length) return;
  const previous = new Set(tasks(before));
  if (!previous.size) return;
  for (const key of fields.keys()) {
    const match = /^id:in-(s(?:[1-9]|10)l[1-3][a-z])-\d+:0$/.exec(key)
      ?? /^details:weg-(s(?:[1-9]|10)l[1-3][a-z])$/.exec(key);
    if (match && previous.has(match[1])) fields.delete(key);
  }
}

export function interactiveAdapter(initialStorage: [string, string][], changed: () => void, readOnly: boolean, reportText = () => document.body.innerText) {
  const persistent = new Map(initialStorage);
  const controlValues = new Map<string, string | boolean | string[]>();
  let restoredState: State;
  const restoredControls = new WeakSet<Element>();
  let restoring = true;
  if (readOnly) document.documentElement.inert = true;
  function storage(data: Map<string, string>, durable: boolean): Storage {
    function write(key: string, value: string | null) {
      const previous = new Map(data);
      if (value === null) data.delete(key); else data.set(key, value);
      try {
        packInteractive({ storage: [...data], controls: [], report: '' });
      } catch {
        data.clear(); previous.forEach((entry, name) => data.set(name, entry));
        throw new DOMException('Der Speicher dieses Arbeitsblatts ist voll.', 'QuotaExceededError');
      }
      if (durable && !restoring && !readOnly) {
        if (key === 'kreis-werkstatt-v1') clearResetFields(previous.get(key), value, controlValues);
        changed();
      }
    }
    const methods = {
      get length() { return data.size; },
      key(index: number) { return [...data.keys()][Number(index) >>> 0] ?? null; },
      getItem(key: string) { return data.get(String(key)) ?? null; },
      setItem(key: string, value: string) { write(String(key), String(value)); },
      removeItem(key: string) { write(String(key), null); },
      clear() { data.clear(); if (durable) controlValues.clear(); if (durable && !restoring && !readOnly) changed(); }
    };
    return new Proxy(methods, {
      get(target, key) { return Reflect.has(target, key) ? Reflect.get(target, key) : typeof key === 'string' ? data.get(key) : undefined; },
      set(_target, key, value) { if (typeof key !== 'string') return false; write(key, String(value)); return true; },
      deleteProperty(_target, key) { if (typeof key !== 'string') return false; write(key, null); return true; },
      ownKeys() { return [...data.keys()]; },
      getOwnPropertyDescriptor(_target, key) { return typeof key === 'string' && data.has(key) ? { configurable: true, enumerable: true, writable: true, value: data.get(key) } : undefined; }
    });
  }
  Object.defineProperty(window, 'localStorage', { value: storage(persistent, true), configurable: false });
  Object.defineProperty(window, 'sessionStorage', { value: storage(new Map(), false), configurable: false });

  function controls(): [string, Control][] {
    const found: [string, Control][] = [];
    const occurrences = new Map<string, number>();
    for (const element of document.querySelectorAll<Control>('input,textarea,select')) {
      if (element instanceof HTMLInputElement && ['file', 'password', 'button', 'submit', 'reset', 'image', 'hidden'].includes(element.type)) continue;
      const base = element.id ? 'id:' + element.id : element.name ? 'name:' + element.name + ':' + element.type : '';
      if (!base) continue;
      const index = occurrences.get(base) ?? 0;
      occurrences.set(base, index + 1);
      found.push([base + ':' + index, element]);
    }
    return found;
  }
  function read(element: Control): string | boolean | string[] {
    if (element instanceof HTMLInputElement && ['checkbox', 'radio'].includes(element.type)) return element.checked;
    if (element instanceof HTMLSelectElement && element.multiple) return [...element.selectedOptions].map(option => option.value);
    return element.value;
  }
  function restoreControls() {
    for (const [key, element] of controls()) {
      if (restoredControls.has(element)) continue;
      restoredControls.add(element);
      const value = controlValues.get(key);
      if (typeof value === 'boolean' && element instanceof HTMLInputElement) element.checked = value;
      else if (Array.isArray(value) && element instanceof HTMLSelectElement) for (const option of element.options) option.selected = value.includes(option.value);
      else if (typeof value === 'string') element.value = value;
    }
  }
  // Keep the new keys independent of legacy form keys and occurrence counters.
  const extras = 'details[id], [contenteditable="plaintext-only"][id]';
  function extraKey(node: HTMLElement) {
    return (node instanceof HTMLDetailsElement ? 'details:' : 'editable:') + node.id;
  }
  function extraValue(node: HTMLElement) {
    if (node instanceof HTMLDetailsElement) return node.open;
    // innerText loses line boundaries in closed details. Read the plain editor's
    // native line containers and BRs independently of layout or visibility.
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    const parts: string[] = [];
    const block = (value: Node | null) => value instanceof HTMLDivElement || value instanceof HTMLParagraphElement;
    for (let child = walker.nextNode(); child; child = walker.nextNode()) {
      if (child.previousSibling && (block(child) || block(child.previousSibling))) parts.push('\n');
      if (child.nodeType === Node.TEXT_NODE) parts.push(child.nodeValue ?? '');
      else if (child instanceof HTMLBRElement) {
        const placeholder = !child.previousSibling && !child.nextSibling &&
          (child.parentNode === node || child.parentNode instanceof HTMLDivElement || child.parentNode instanceof HTMLParagraphElement);
        if (!placeholder) parts.push('\n');
      }
    }
    return parts.join('');
  }
  function syncExtras(restore: boolean) {
    for (const node of document.querySelectorAll<HTMLElement>(extras)) {
      if (!node.id || !(node instanceof HTMLElement)) continue;
      const key = extraKey(node);
      if (!restore) { controlValues.set(key, extraValue(node)); continue; }
      if (restoredControls.has(node)) continue;
      restoredControls.add(node);
      const value = controlValues.get(key);
      if (node instanceof HTMLDetailsElement) {
        if (typeof value === 'boolean') node.open = value;
      } else if (typeof value === 'string') node.innerText = value;
    }
  }
  function rememberExtra(event: Event) {
    if (restoring || readOnly || !(event.target instanceof Element)) return;
    const node = event.target.closest(event.type === 'toggle' ? 'details[id]' : '[contenteditable="plaintext-only"][id]');
    if (!(node instanceof HTMLElement) || !node.id || (event.type === 'toggle' && event.target !== node)) return;
    const key = extraKey(node), value = extraValue(node);
    if (controlValues.get(key) === value) return;
    controlValues.set(key, value);
    if (event.type === 'toggle') changed();
  }
  document.addEventListener('toggle', rememberExtra, true);
  document.addEventListener('input', rememberExtra, true);
  const styled = new WeakMap<Element, string>();
  function applyStyles(root: ParentNode) {
    for (const element of root.querySelectorAll<HTMLElement | SVGElement>('[data-worksheet-style],[style]')) {
      const value = element.getAttribute('data-worksheet-style') ?? element.getAttribute('style') ?? '';
      if (styled.get(element) === value) continue;
      // CSS network destinations remain subject to the document's CSP.
      element.style.cssText = value;
      element.removeAttribute('data-worksheet-style');
      styled.set(element, element.getAttribute('style') ?? '');
    }
  }
  function remember(event: Event) {
    for (const [key, element] of controls()) {
      if (element === event.target) controlValues.set(key, read(element));
    }
  }
  document.addEventListener('input', remember);
  document.addEventListener('change', remember);
  const observer = new MutationObserver(() => { applyStyles(document); if (!restoring) { restoreControls(); syncExtras(true); } });
  observer.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'data-worksheet-style'] });
  return {
    restore(state: State) {
      restoredState = state;
      for (const [key, value] of unpackInteractive(state).controls) {
        controlValues.set(key, value);
      }
      restoreControls(); syncExtras(true); applyStyles(document); restoring = false;
    },
    capture(): State {
      if (readOnly) return restoredState;
      for (const [key, element] of controls()) controlValues.set(key, read(element));
      syncExtras(false);
      const snapshot = { storage: [...persistent], controls: [...controlValues], report: '' };
      packInteractive(snapshot);
      const visible = reportText();
      let report = visible.slice(0, 16000);
      const omitted = '\n[Ansicht gekürzt. Vollständigen Zustand als Sicherung exportieren.]';
      // The optional report must never make an otherwise valid answer snapshot unsaveable.
      while (report) {
        try { return packInteractive({ ...snapshot, report: report + (report.length < visible.length ? omitted : '') }); }
        catch { report = report.slice(0, Math.floor(report.length / 2)); }
      }
      try { return packInteractive({ ...snapshot, report: omitted.trim() }); }
      catch { return packInteractive(snapshot); } // The host notice also discloses omitted views.
    },
    dispose() {
      observer.disconnect();
      document.removeEventListener('toggle', rememberExtra, true);
      document.removeEventListener('input', rememberExtra, true);
      document.removeEventListener('input', remember);
      document.removeEventListener('change', remember);
    }
  };
}
