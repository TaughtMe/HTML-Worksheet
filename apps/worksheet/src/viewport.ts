// The parent sizes only its own sandbox frame. The child supplies bounded numbers.
export function sheetViewport(viewport: HTMLElement, mount: HTMLElement, fit: HTMLButtonElement, minus: HTMLButtonElement, plus: HTMLButtonElement) {
  let frame: HTMLIFrameElement | null = null;
  let contentHeight = 0, contentWidth = 0, previousWidth = 0, single = false;
  let scale = 1, mode: 'auto' | 'fit' | 'width' | 'manual' = 'auto';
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
    viewport.scrollLeft = 0; layout();
  });
  frames.observe(mount, { childList: true });
  return {
    measure(target: HTMLIFrameElement, width: number, height: number, isSingle: boolean) {
      if (frame !== target || !mount.contains(target)) return;
      contentHeight = height; contentWidth = width; single = isSingle;
      layout();
    },
    width: () => reset('width'),
    dispose() { resize.disconnect(); frames.disconnect(); }
  };
}
