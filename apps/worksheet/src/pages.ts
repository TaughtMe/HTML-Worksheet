// Runs inside the sandbox. Never detach page nodes or rebuild the worksheet.
const marker = '[data-worksheet-page],.worksheet-page,.print-page,.page,.sheet,.a4';
export function worksheetPages(refresh: () => void) {
  let candidates = Array.from(document.body.querySelectorAll<HTMLElement>(marker))
    .filter(el => !el.parentElement?.closest(marker) && !el.closest('[hidden],[role="tabpanel"],[aria-hidden="true"]')
      && el.getClientRects().length && getComputedStyle(el).visibility === 'visible');
  // Some station-based worksheets render a new task group on each level change.
  const tasks = !candidates.length;
  if (tasks) candidates = Array.from(document.querySelectorAll<HTMLElement>('.tasks > .task'))
    .filter(el => !el.closest('[hidden],[aria-hidden="true"]') && el.getClientRects().length && getComputedStyle(el).visibility === 'visible');
  if (candidates.length < 2 || candidates.length > 200 || !('adoptedStyleSheets' in document)) return;
  const parent = candidates[0].parentElement!;
  if (candidates.some(el => el.parentElement !== parent || el.hasAttribute('data-reader-away'))) return;
  const station = tasks && parent.matches('#tasks[role=tabpanel]') && !!document.querySelector('#app #tabs + *') && !!document.querySelector('#mast.mast');
  const sheet = new CSSStyleSheet();
  sheet.replaceSync('html{overscroll-behavior-x:none}[data-reader-away]{display:none!important}' + (station ? `
    body:has(#tasks>[data-reader-away]) #mast.mast{display:none}
    #app:has(#tasks>[data-reader-away]) .tabs{margin:8px 0}
    #app:has(#tasks>[data-reader-away]) .shead h2{font-size:1.45rem}
    @media(min-width:740px){
      #tasks:has(>[data-reader-away]) .tb .fig{max-height:160px;width:210px;max-width:100%}
      #tasks:has(>[data-reader-away]) .opt{padding:6px;min-height:44px}
      #tasks:has(>[data-reader-away]) .step{padding:8px}
      #tasks:has(>[data-reader-away]) .opts{grid-template-columns:repeat(2,minmax(0,1fr))}
      #tasks:has(>[data-reader-away]) .steps{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
      #tasks:has(>[data-reader-away]) .step:has(.zone,svg,canvas,.order){grid-column:1/-1}
    }` : ''));
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  const controller = new AbortController();
  const options = { passive: true, signal: controller.signal };
  let index = 0;
  let start: { x: number; y: number; time: number; id: number } | undefined;
  const firstLock = () => candidates.findIndex(el => el.hasAttribute('data-worksheet-locked'));
  function show(next: number) {
    const lock = firstLock();
    if (lock >= 0 && (next === 0 || next > lock + 1)) { refresh(); return; }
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
  const resume = candidates.findIndex(el => el.hasAttribute('data-worksheet-start'));
  const lock = firstLock();
  show(Math.min(Math.max(1, resume + 1), lock < 0 ? candidates.length : lock + 1));
  function dispose() {
    controller.abort();
    sheet.disabled = true;
    candidates.forEach(el => el.removeAttribute('data-reader-away'));
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter(s => s !== sheet);
  }
  return {
    show, dispose, get index() { return index; }, count: candidates.length,
    get gate() {
      const locked = firstLock();
      return locked < 0 ? 'free' : index === locked + 1 ? 'locked' : 'guided';
    },
    reconcile() {
      const locked = firstLock();
      if (locked >= 0 && (!index || index > locked + 1)) show(locked + 1);
      else refresh();
    },
    intact: () => parent.isConnected && candidates.every(el => el.parentElement === parent)
      && (!tasks || parent.querySelectorAll(':scope > .task:not([hidden])').length === candidates.length),
    report() {
      sheet.disabled = true;
      try { return document.body.innerText; } finally { sheet.disabled = false; }
    }
  };
}
