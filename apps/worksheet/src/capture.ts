// Executed only in the isolated worksheet. The host receives pixels, never markup.
export const MAX_PIXELS = 12000000;
export const MAX_PAGES = 24;
export interface Raster { width: number; height: number; pixels: ArrayBuffer }

function surface(width: number, height: number) {
  if (width <= 0 || height <= 0 || width > 4096 || height > 12000 || width * height > MAX_PIXELS) throw Error('SIZE');
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = 'white'; g.fillRect(0, 0, width, height);
  return g;
}

// The strict profile forbids images. Reproduce the positions of its plain text and controls.
function strictView(g: CanvasRenderingContext2D) {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  g.fillStyle = '#111'; g.textBaseline = 'top';
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (!node.textContent?.trim() || node.parentElement?.closest('select,textarea,script,style')) continue;
    const css = getComputedStyle(node.parentElement!);
    g.font = css.fontWeight + ' ' + css.fontSize + ' ' + css.fontFamily;
    const range = document.createRange();
    for (const word of node.textContent.matchAll(/\S+/gu)) {
      range.setStart(node, word.index); range.setEnd(node, word.index + word[0].length);
      const r = range.getBoundingClientRect();
      if (r.width) g.fillText(word[0], r.left + scrollX, r.top + scrollY, r.width);
    }
  }
  g.font = '14px system-ui';
  for (const el of document.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input,select,textarea')) {
    const r = el.getBoundingClientRect();
    const x = r.x + scrollX, y = r.y + scrollY;
    g.strokeRect(x, y, r.width, r.height);
    const value = el instanceof HTMLSelectElement ? Array.from(el.selectedOptions).map(o => o.text).join(', ')
      : el instanceof HTMLInputElement && ['radio', 'checkbox'].includes(el.type) ? (el.checked ? '✓' : '') : el.value;
    if (el instanceof HTMLTextAreaElement) {
      const lines: string[] = [];
      for (const paragraph of value.split('\n')) {
        let line = '';
        for (const ch of paragraph) {
          if (line && g.measureText(line + ch).width > r.width - 6) { lines.push(line); line = ''; }
          line += ch;
        }
        lines.push(line);
      }
      if (lines.length * 16 > r.height + 2) throw Error('SIZE');
      lines.forEach((s,i) => g.fillText(s,x + 2,y + 2 + i * 16));
    } else g.fillText(value, x + 2, y + 2, Math.max(1, r.width - 4));
  }
}

function markup() {
  const root = document.implementation.createHTMLDocument().importNode(document.documentElement, true);
  const selector = 'input,textarea,select,canvas';
  const copies = root.querySelectorAll(selector);
  document.querySelectorAll(selector).forEach((el, i) => {
    const copy = copies[i];
    if (el instanceof HTMLInputElement) {
      if (['file', 'password', 'hidden'].includes(el.type)) { copy.remove(); return; }
      copy.setAttribute('value', el.value); copy.toggleAttribute('checked', el.checked);
    } else if (el instanceof HTMLSelectElement) {
      copy.querySelectorAll('option').forEach((o, j) => o.toggleAttribute('selected', el.options[j].selected));
    } else if (el instanceof HTMLTextAreaElement) {
      copy.textContent = el.value;
      (copy as HTMLElement).style.minHeight = Math.max(el.scrollHeight + 4, el.offsetHeight) + 'px';
    } else if (el instanceof HTMLCanvasElement) {
      const img = root.ownerDocument.createElement('img');
      img.src = el.toDataURL(); img.width = el.offsetWidth; img.height = el.offsetHeight;
      copy.replaceWith(img);
    }
  });
  root.querySelectorAll('script,link,meta,base,iframe,object,embed,noscript,template').forEach(el => el.remove());
  for (const el of root.querySelectorAll('*')) {
    el.removeAttribute('nonce');
    for (const key of el.getAttributeNames()) if (/^on/i.test(key)) el.removeAttribute(key);
  }
  const styles = root.ownerDocument.createElement('style');
  styles.textContent = document.adoptedStyleSheets.filter(s => !s.disabled)
    .flatMap(s => Array.from(s.cssRules, r => r.cssText)).join('\n') + '\n*{animation:none!important;transition:none!important}';
  root.querySelector('head')!.append(styles);
  return new XMLSerializer().serializeToString(root);
}

export async function renderView(interactive: boolean, group?: { nodes: HTMLElement[]; index: number }): Promise<Raster[]> {
  const nodes = group?.nodes ?? [];
  if (nodes.length > MAX_PAGES) throw Error('SIZE');
  const original = nodes.map(node => node.hasAttribute('data-reader-away'));
  const markupPages: { width: number; height: number; html: string }[] = [];
  let area = 0, length = 0;
  try {
    for (let i = 0; i < Math.max(nodes.length, 1); i++) {
      nodes.forEach((node, j) => node.toggleAttribute('data-reader-away', i !== j));
      const width = Math.max(innerWidth, document.documentElement.scrollWidth);
      const height = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
      area += width * height;
      if (area > MAX_PIXELS || width > 4096 || height > 12000) throw Error('SIZE');
      const html = interactive ? markup() : '';
      length += html.length;
      if (length > 16000000) throw Error('SIZE');
      markupPages.push({ width, height, html });
    }
  } finally { nodes.forEach((node, i) => node.toggleAttribute('data-reader-away', original[i])); }
  const result: Raster[] = [];
  for (const { width, height, html } of markupPages) {
    const g = surface(width, height);
    if (html) {
      const image = new Image();
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '"><foreignObject width="100%" height="100%">' + html + '</foreignObject></svg>';
      image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      await image.decode();
      g.drawImage(image, 0, 0);
    } else strictView(g);
    const rgba = g.getImageData(0, 0, width, height).data;
    const values = new Uint32Array(rgba.buffer);
    if (!values.some(v => v !== values[0])) throw Error('EMPTY');
    result.push({ width, height, pixels: rgba.buffer as ArrayBuffer });
    g.canvas.width = 0;
  }
  return result;
}
