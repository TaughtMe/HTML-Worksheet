import type { AppActions, BookPreview } from '../types.ts';
import type { Format } from './submission.ts';
export function glyph(name: string) {
  const paths: Record<string,string> = {
    importBook: 'M12 2v12m-5-5 5 5 5-5M4 13v7h16v-7',
    settings: 'M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6M10 2h4l.6 2.6 2 .9 2.3-1.3 2.8 3-1.4 2.3.8 2 2 .6v3l-2.5.7-.9 2 1.1 2-2.8 2.2-2-1.2-2 .7-.5 2h-4l-.6-2.4-2-.9-2 1.1-2.5-2.8 1.3-2.2-.8-2L1 14v-4l2.2-.6.9-2-1-2L6 3l2 1.5 1.6-.6Z',
    save: 'M4 3h12l5 5v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM7 3v6h9V3M7 21v-8h10v8',
    share: 'M8 9H4v12h16V9h-4M12 15V2M7 7l5-5 5 5',
    refresh: 'M20 5v6h-6M20 11a8 8 0 1 0-2 7',
    copy: 'M8 8h13v13H8zM15 5V3H3v12h2',
    back: 'M15 5l-7 7 7 7',
    scroll: 'M4 3h10v7H4zM4 14h10v7H4zM20 3v18M17 6l3-3 3 3M17 18l3 3 3-3',
    width: 'M2 5v14M22 5v14M5 12h14M9 8l-4 4 4 4M15 8l4 4-4 4',
    fit: 'M7 3H3v4M17 3h4v4M3 17v4h4M21 17v4h-4M8 7h8v10H8z',
    zoom: 'M10 3a7 7 0 1 0 0 14 7 7 0 1 0 0-14M15 15l6 6M7 10h6M10 7v6',
    book: 'M4 5a2 2 0 0 1 2-2h14v18H6a2 2 0 0 1-2-2ZM8 3v18M12 8h5',
    folder: 'M3 6V4h7l2 3h9v13H3z',
    grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'
  };
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox','0 0 24 24'); svg.setAttribute('aria-hidden','true');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', paths[name]); svg.append(path); return svg;
}
function make<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', cls = '') {
  const e = document.createElement(tag); e.className = cls; e.textContent = text; return e;
}
function panel(title: string) {
  const d = make('dialog', '', 'panel');
  d.setAttribute('aria-label',title);
  const x = make('button', '×', 'panel-close'); x.setAttribute('aria-label','Schließen'); x.onclick = () => d.close();
  d.append(x, make('h2', title)); document.body.append(d);
  d.addEventListener('close', () => d.remove());
  return d;
}
const colors = ['Petrol','Marine','Ziegelrot','Salbei','Ocker','Flieder','Beere','Graphit'];
const patterns = ['Einfarbig','Karo','Punkte','Wellen','Blätter','Bögen','Berge','Sternbilder'];
export function bookCover(host: HTMLElement, title = '') {
  const face = make('span', '', 'book-face');
  const label = make('strong', title, 'book-name');
  face.append(label);
  host.replaceChildren(face);
  return label;
}
export function paint(el: HTMLElement, cover: string) {
  const [ink, pattern] = cover.split('-');
  el.dataset.ink = ink; el.dataset.pattern = pattern;
}
export function design(title: string, cover: string, apply: (title: string, cover: string) => void) {
  const d = panel(title ? 'Arbeitsheft bearbeiten' : 'Neues Arbeitsheft');
  const form = make('form'), field = make('input'), preview = make('div','','book-open sample');
  field.value = title; field.placeholder = 'z. B. Mathematik 8'; field.maxLength = 80; field.required = true;
  field.setAttribute('aria-label','Heftname');
  const label = bookCover(preview);
  let [color, pattern] = cover.split('-').map(Number);
  d.classList.add('cover-picker');
  const opts = make('div','','design-values');
  const palette = make('div','','palette'), designs = make('div','','patterns');
  for (const [group, name] of [[palette, 'Farbe'], [designs, 'Einband']] as const) {
    group.setAttribute('role','group');
    group.setAttribute('aria-label',name);
  }
  const swatches = colors.map((name,i) => {
    const button = make('button');
    button.type = 'button';
    button.title = name;
    button.setAttribute('aria-label',name);
    button.dataset.ink = String(i);
    button.onclick = () => { color = i; draw(); };
    palette.append(button);
    return button;
  });
  const choices = patterns.map((name,i) => {
    const button = make('button'), thumb = make('span','','cover-thumb');
    button.type = 'button';
    button.dataset.design = String(i);
    thumb.setAttribute('aria-hidden','true');
    bookCover(thumb);
    button.append(thumb,make('span',name));
    button.onclick = () => { pattern = i; draw(); };
    designs.append(button);
    return { button, thumb };
  });
  function draw() {
    paint(preview, color + '-' + pattern);
    swatches.forEach((button,i) => button.setAttribute('aria-pressed',String(color === i)));
    choices.forEach(({button, thumb},i) => {
      button.setAttribute('aria-pressed',String(pattern === i));
      paint(thumb, color + '-' + i);
    });
  }
  opts.append(make('strong','Heftname'),field,make('strong','Farbe'),palette,make('strong','Einband'),designs);
  const grid = make('div','','design-grid'); grid.append(preview,opts);
  const submit = make('button',title ? 'Änderungen speichern' : 'Heft anlegen','primary');
  form.append(grid,submit);
  const updateTitle = () => { label.textContent = field.value.trim() || 'Mein Heft'; };
  field.oninput = updateTitle;
  updateTitle();
  form.onsubmit = event => {
    event.preventDefault();
    if (!field.value.trim()) {field.focus();return;}
    d.close(); apply(field.value.trim(),color+'-'+pattern);
  };
  d.append(form); draw(); d.showModal(); field.focus();
}

export function shareDialog(actions: AppActions) {
  const d = panel('Arbeitsblatt teilen');
  const name = make('input'); name.maxLength = 64; name.placeholder = 'Name oder Kennung'; name.required = true;
  name.setAttribute('aria-label',name.placeholder);
  const format = make('select'); format.setAttribute('aria-label','Dateiformat');
  for (const [v, text] of [['pdf','PDF · Seitenansicht'],['png','PNG · Bild'],['html','HTML · statische Ansicht'],['report','PDF · Textbericht']]) {
    const option = make('option',text); option.value = v; format.append(option);
  }
  const help = make('p','','card-meta');
  const info = make('p','','card-meta'); info.setAttribute('role','status');
  const build = make('button','Datei vorbereiten','primary');
  const save = make('a','Herunterladen','secondary'), share = make('button','Teilen','primary');
  const inspect = make('a','Vorschau','secondary'); inspect.target = '_blank'; inspect.rel = 'noopener noreferrer';
  const row = make('div','','creator-actions'); row.append(build,inspect,save,share);
  let url = '', file: File | undefined;
  function reset() {
    if (url) URL.revokeObjectURL(url);
    file = undefined; url = ''; info.textContent = '';
    build.hidden = false; build.disabled = !name.value.trim();
    save.hidden = inspect.hidden = share.hidden = true;
    help.textContent = format.value === 'report' ? 'Text und Formulareingaben der geöffneten Ansicht, ohne Zeichnungen.' :
      'Statische Abgabe der geladenen Seiten. Andere Stationen sind nicht enthalten. Prüfe die Vorschau auf abgeschnittene Antworten. Einfache Standardblätter werden vereinfacht dargestellt.';
  }
  name.oninput = format.onchange = reset;
  build.onclick = async () => {
    if (!name.value.trim()) return;
    name.disabled = format.disabled = build.disabled = true;
    info.textContent = 'Wird lokal erstellt …';
    try {
      file = await actions.prepareFile(format.value as Format, name.value.trim());
      if (!d.open) return;
      url = URL.createObjectURL(file);
      save.href = inspect.href = url; save.download = file.name;
      save.textContent = 'Herunterladen';
      info.textContent = file.name;
      build.hidden = true; save.hidden = inspect.hidden = false;
      share.hidden = !navigator.canShare?.({ files: [file] });
    } catch (e) { info.textContent = e instanceof Error ? e.message : 'Export fehlgeschlagen.'; }
    finally { name.disabled = format.disabled = build.disabled = false; }
  };
  share.onclick = async () => {
    if (!file) return;
    try { await navigator.share({ files: [file], title: file.name }); }
    catch (e) { if (!(e instanceof DOMException && e.name === 'AbortError')) info.textContent='Teilen nicht möglich. Lade die Datei herunter.'; }
  };
  d.onclose = () => { if (url) setTimeout(()=>URL.revokeObjectURL(url), 60000); };
  d.append(make('strong','Name oder Kennung'),name,make('strong','Dateiformat'),format,help,info,row);
  reset(); d.showModal(); name.focus();
}

export function confirmBook(info: BookPreview): Promise<boolean> {
  const count = info.pages.length + info.chapters.length;
  const caption = !info.existing ? 'Heft übernehmen' : count ? 'Heft ergänzen' : 'Heft ist aktuell';
  const d = panel(caption);
  d.classList.add('book-preview');
  d.append(make('strong',info.title,'incoming-title'));
  const detail = make('div','','incoming-list');
  for (const [label, items] of [['Kapitel', info.chapters], ['Arbeitsblätter', info.pages]] as const) {
    if (!items.length) continue;
    detail.append(make('strong', label + ' · ' + items.length));
    const list = make('ul');
    for (const name of items) list.append(make('li',name));
    detail.append(list);
  }
  if (count) d.append(detail);
  d.append(make('p', info.existing
    ? (count ? 'Nur die aufgeführten Inhalte kommen hinzu.' : 'Diese Datei enthält keine neuen Inhalte.')
      + ' Deine bisherigen Blätter und Antworten bleiben erhalten.'
    : 'Du erhältst eine eigene Kopie unter „Alle Arbeitshefte“. Deine Antworten bleiben auf diesem Gerät.', 'card-meta'));
  const row = make('div','','creator-actions');
  const cancel = make('button','Abbrechen','secondary');
  const apply = make('button', info.existing && !count ? 'Heft öffnen' : caption, 'primary');
  cancel.onclick = () => d.close();
  apply.onclick = () => d.close('apply');
  row.append(cancel,apply); d.append(row);
  return new Promise(resolve => {
    d.onclose = () => resolve(d.returnValue === 'apply');
    d.showModal(); apply.focus();
  });
}
