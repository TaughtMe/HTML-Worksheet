import { glyph } from './dialogs.ts';

// The parent sizes only its own sandbox frame. The child supplies bounded numbers.
export function sheetViewport(viewport: HTMLElement, mount: HTMLElement, fit: HTMLButtonElement, minus: HTMLButtonElement, plus: HTMLButtonElement,
  pager: HTMLElement, back: HTMLButtonElement, label: HTMLElement, next: HTMLButtonElement, toggle: HTMLButtonElement) {
  let frame: HTMLIFrameElement | null = null;
  let contentHeight = 0, contentWidth = 0, previousWidth = 0, single = false, autoWide = false;
  let scale = 1, mode: 'auto' | 'fit' | 'width' | 'manual' = 'auto';
  let current = 0, remembered = 1, waiting = false;
  const limit = 4096;
  function layout() {
    const w = viewport.clientWidth, h = viewport.clientHeight;
    if (!w || !h || !frame || !mount.contains(frame)) return;
    if (previousWidth !== w) {
      previousWidth = w;
      contentWidth = 0;
    }
    const width = Math.min(limit, Math.max(w, contentWidth));
    const across = w / width;
    const complete = Math.min(across, h / Math.max(1, contentHeight));
    // Keep long scrolling lessons readable. An explicit fit is always possible.
    const short = single || contentHeight * across <= h * 1.8;
    autoWide = mode === 'auto' && !short;
    if (mode !== 'manual') scale = mode === 'fit' || (mode === 'auto' && short) ? complete : across;
    scale = Math.max(0.125, Math.min(3, scale, limit / width));
    const height = Math.min(limit, Math.ceil(h / scale));
    const fittedWidth = Math.ceil(width * scale);
    mount.style.width = fittedWidth + 'px';
    mount.style.height = Math.min(h, Math.ceil(height * scale)) + 'px';
    frame.style.width = width + 'px';
    frame.style.height = height + 'px';
    frame.style.transform = 'scale(' + scale + ')';
    fit.textContent = Math.round(scale * 100) + ' %';
    fit.title = 'Ganze Seite einpassen';
    minus.disabled = scale <= 0.125;
    plus.disabled = scale >= Math.min(3, limit / width);
  }
  function change(factor: number) {
    const focus = (viewport.scrollLeft + viewport.clientWidth / 2) / Math.max(1, mount.clientWidth);
    mode = 'manual'; scale *= factor; layout();
    viewport.scrollLeft = focus * mount.clientWidth - viewport.clientWidth / 2;
  }
  function reset(next: 'width' | 'fit') {
    mode = next; layout(); viewport.scrollLeft = 0;
  }
  minus.onclick = () => change(1 / 1.25);
  plus.onclick = () => change(1.25);
  fit.onclick = () => reset('fit');
  const resize = new ResizeObserver(layout);
  resize.observe(viewport);
  const frames = new MutationObserver(() => {
    frame = mount.querySelector('iframe');
    contentHeight = contentWidth = previousWidth = 0; mode = 'auto';
    current = 0; remembered = 1; waiting = false;
    pager.hidden = toggle.hidden = true;
    viewport.scrollLeft = 0; layout();
  });
  frames.observe(mount, { childList: true });
  return {
    measure(target: HTMLIFrameElement, width: number, height: number, isSingle: boolean, index: number, count: number, gate: 'free' | 'guided' | 'locked', show: (index: number) => void) {
      if (frame !== target || !mount.contains(target)) return;
      function turn(to: number) {
        if (waiting || target !== frame) return;
        waiting = true;
        show(to);
      }
      waiting = false;
      pager.hidden = !index;
      toggle.hidden = !count || gate !== 'free';
      toggle.title = index ? 'Fortlaufend scrollen' : 'Einzelseiten anzeigen';
      toggle.setAttribute('aria-label', toggle.title);
      toggle.replaceChildren(glyph(index ? 'scroll' : 'book'));
      toggle.onclick = () => turn(index ? 0 : remembered);
      label.textContent = index ? index + ' / ' + count : '';
      back.disabled = index <= 1; next.disabled = index >= count || gate === 'locked';
      next.title = gate === 'locked' ? 'Löse zuerst die Aufgabe auf dieser Seite.' : 'Nächste Seite';
      label.title = next.title;
      label.classList.toggle('locked', gate === 'locked');
      back.onclick = () => turn(index - 1);
      next.onclick = () => turn(index + 1);
      if (current !== index) {
        if (index) remembered = index;
        if ((!current || !index) && mode !== 'width') mode = 'auto';
        current = index;
        viewport.scrollLeft = 0;
      }
      contentHeight = height; contentWidth = width; single = isSingle;
      layout();
    },
    width: () => reset('width'),
    manual: () => mode === 'manual',
    isWide: () => autoWide || mode === 'manual' || mode === 'width',
    dispose() { resize.disconnect(); frames.disconnect(); }
  };
}
