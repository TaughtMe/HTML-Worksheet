// Runs inside the sandbox. Never detach page nodes or rebuild the worksheet.
const marker = '[data-worksheet-page],.worksheet-page,.print-page,.page,.sheet,.a4';
export function worksheetPages(refresh: () => void) {
  const candidates = Array.from(document.body.querySelectorAll<HTMLElement>(marker))
    .filter(el => !el.parentElement?.closest(marker) && !el.closest('[hidden],[role="tabpanel"],[aria-hidden="true"]')
      && el.getClientRects().length && getComputedStyle(el).visibility === 'visible');
  if (candidates.length < 2 || candidates.length > 200 || !('adoptedStyleSheets' in document)) return;
  const parent = candidates[0].parentElement!;
  if (candidates.some(el => el.parentElement !== parent || el.hasAttribute('data-reader-away'))) return;
  const sheet = new CSSStyleSheet();
  sheet.replaceSync('html{overscroll-behavior-x:none}[data-reader-away]{display:none!important}');
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  const controller = new AbortController();
  const options = { passive: true, signal: controller.signal };
  let index = 0;
  let start: { x: number; y: number; time: number; id: number } | undefined;
  function show(next: number) {
    if (next < 0 || next > candidates.length) return;
    if (next === index) { refresh(); return; }
    start = undefined;
    index = next;
    candidates.forEach((node, i) => node.toggleAttribute('data-reader-away', !!next && i !== next - 1));
    document.scrollingElement?.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    refresh();
  }
  document.addEventListener('touchstart', event => {
    start = undefined;
    const target = event.target;
    if (!index || event.touches.length !== 1 || !(target instanceof Element) || event.defaultPrevented
      || target.closest('input,textarea,select,button,label,a,summary,canvas,svg,video,audio,[contenteditable],[draggable=true],[role=slider],[role=button],[data-no-swipe]')) return;
    for (let node: Element | null = target; node; node = node.parentElement) {
      if (node.scrollWidth > node.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(node).overflowX)) return;
    }
    const t = event.touches[0];
    start = { x: t.clientX, y: t.clientY, time: performance.now(), id: t.identifier };
  }, options);
  document.addEventListener('touchcancel', () => { start = undefined; }, options);
  document.addEventListener('touchmove', event => {
    if (start && (event.touches.length !== 1 || Math.abs(event.touches[0].clientY - start.y) > 85)) start = undefined;
  }, options);
  document.addEventListener('touchend', event => {
    const from = start, t = event.changedTouches[0];
    start = undefined;
    if (!from || !t || t.identifier !== from.id || event.touches.length || event.defaultPrevented
      || performance.now() - from.time > 900 || document.getSelection()?.isCollapsed === false) return;
    const dx = t.clientX - from.x, dy = t.clientY - from.y;
    if (Math.abs(dx) >= 55 && Math.abs(dx) > 2 * Math.abs(dy)) show(Math.max(1, index + (dx < 0 ? 1 : -1)));
  }, options);
  show(1);
  function dispose() {
    controller.abort();
    sheet.disabled = true;
    candidates.forEach(el => el.removeAttribute('data-reader-away'));
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter(s => s !== sheet);
  }
  return {
    show, dispose, get index() { return index; }, count: candidates.length,
    intact: () => parent.isConnected && candidates.every(el => el.parentElement === parent),
    report() {
      sheet.disabled = true;
      try { return document.body.innerText; } finally { sheet.disabled = false; }
    }
  };
}
