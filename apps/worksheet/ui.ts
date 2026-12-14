import { confirmBook, bookCover, design, glyph, paint, shareDialog } from './src/dialogs.ts';
import { sheetViewport } from './src/viewport.ts';
import { chapterOrder, chronological, notebookOf } from './src/structure.ts';
import { workbook } from './src/workbook.ts';
import { example, promptFor } from './src/creator.ts';
import type { AppActions, AppView, ContainerKind, ContainerView, MountedUi, WorksheetView } from './types.js';

const icon = (name: string): string => ({
  back: '←', down: '▾', right: '▸',
  home: '⌂', folder: '▰', notebook: '▤', chapter: '◫', sheet: '▧', add: '+',
  open: '↗', edit: '✎', move: '↔', remove: '×', search: '⌕', save: '✓',
  import: '＋', export: '⇧', offline: '◉', menu: '⋯',
} as Record<string, string>)[name] ?? '•';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label: string, kind: string, action: () => void | Promise<void>, className = 'secondary'): HTMLButtonElement {
  const node = el('button', className);
  node.type = 'button';
  node.setAttribute('aria-label', label);
  const glyph = el('span', 'icon', icon(kind)); glyph.setAttribute('aria-hidden', 'true');
  node.append(glyph, document.createTextNode(label));
  node.addEventListener('click', () => { void action(); });
  return node;
}

function creator(openExample: (content: string, title: string) => void) {
  const dialog = el('dialog', 'creator');
  dialog.setAttribute('aria-labelledby', 'creator-heading');
  const title = el('h2', '', 'Arbeitsblatt erstellen');
  title.id = 'creator-heading';
  const header = el('div', 'creator-head');
  const dismiss = el('button', 'quiet', '×');
  dismiss.type = 'button'; dismiss.setAttribute('aria-label', 'Dialog schließen');
  dismiss.onclick = () => dialog.close();
  header.append(title, dismiss);
  const fields = el('div', 'creator-fields');
  function field(label: string, placeholder: string) {
    const wrapper = el('label', '', label);
    const input = el('input'); input.placeholder = placeholder; input.maxLength = 200;
    wrapper.append(input); fields.append(wrapper);
    return input;
  }
  const topic = field('Thema', 'z. B. Prozentrechnung');
  const level = field('Lerngruppe', 'z. B. 8. Klasse Mittelschule');
  const goal = field('Lernziel', 'z. B. Rabatte im Alltag berechnen und erklären');
  const formats = el('fieldset');
  formats.append(el('legend', '', 'Welche Elemente passen zum Thema?'));
  const options = ['Selbstkontrolle', 'Gestufte Tipps', 'Lückentext', 'Zuordnen', 'Quiz', 'Zeichenfläche', 'Interaktive Grafik', 'Simulation', 'Lernstationen'].map((name, i) => {
    const label = el('label'), box = el('input');
    box.type = 'checkbox'; box.value = name; box.checked = i < 2;
    label.append(box, document.createTextNode(name)); formats.append(label); return box;
  });
  const preview = el('textarea');
  preview.readOnly = true; preview.id = 'creator-prompt'; preview.rows = 7;
  const caption = el('label', '', 'Startprompt'); caption.htmlFor = preview.id;
  const notice = el('span', 'card-meta'); notice.setAttribute('role', 'status');
  function refresh() {
    preview.value = promptFor(topic.value, level.value, goal.value, options.filter(b => b.checked).map(b => b.value));
    notice.textContent = '';
  }
  fields.oninput = formats.onchange = refresh;
  refresh();
  const copy = button('Prompt kopieren', 'sheet', () => {
    preview.focus(); preview.select(); preview.setSelectionRange(0, preview.value.length);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* Leave the selection ready for manual copying. */ }
    notice.textContent = ok ? 'Kopiert. Jetzt in den KI-Chat einfügen.' : 'Text markiert. Wähle „Kopieren“ oder drücke Strg+C bzw. ⌘C.';
  }, 'primary');
  const demo = button('Prozentlabor ausprobieren', 'open', () => { dialog.close(); openExample(example, 'Prozentlabor'); });
  const download = button('Beispiel herunterladen', 'export', () => {
    const link = el('a');
    link.href = URL.createObjectURL(new Blob([example], { type: 'text/html;charset=utf-8' }));
    link.download = 'Prozentlabor.html';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }, 'quiet');
  download.setAttribute('aria-label', 'Prozentlabor als HTML herunterladen');
  const promptRow = el('div', 'creator-head prompt-row'); promptRow.append(caption, copy);
  const actions = el('div', 'creator-actions'); const guided = button('Kreis-Heft ausprobieren', 'notebook', () => { dialog.close(); openExample(workbook, 'Kreis-Heft'); }, 'primary');
  actions.append(guided, demo, download);
  dialog.append(header, el('p', 'card-meta', 'Kopiere den Startprompt in einen KI-Chat. Speichere das Ergebnis als HTML-Datei und wähle „Blatt öffnen“. Die App sendet selbst keine Daten an eine KI.'),
    fields, formats, promptRow, preview, notice, actions);
  return dialog;
}

function statusLabel(status: WorksheetView['status']): string {
  if (status === 'completed') return 'Abgeschlossen';
  if (status === 'in-progress') return 'In Bearbeitung';
  return 'Entwurf';
}

function saveText(view: AppView): { text: string; kind: string } {
  if (view.save.state === 'saved') return { text: view.save.message || 'Änderungen lokal bestätigt', kind: 'saved' };
  if (view.save.state === 'saving') return { text: view.save.message || 'Speichert …', kind: 'saving' };
  if (view.save.state === 'conflict') return { text: view.save.message || 'Änderungskonflikt – bitte erneut laden oder schließen', kind: 'error' };
  if (view.save.state === 'error') return { text: view.save.message || 'Speichern fehlgeschlagen', kind: 'error' };
  return { text: view.save.message || 'Noch keine bestätigte Speicherung für dieses Blatt', kind: 'idle' };
}

export function mountUi(root: HTMLElement, actions: AppActions): MountedUi {
  root.replaceChildren();
  const shell = el('div', 'shell');
  const sidebar = el('aside', 'sidebar');
  const brand = el('div', 'brand', 'Meine Hefte');
  brand.prepend(glyph('book'));
  const navSection = el('div', 'side-label', 'Bibliothek');
  const tree = el('nav', 'tree'); tree.setAttribute('aria-label', 'Ordner und Arbeitshefte');
  const mobileNav = el('nav', 'mobile-nav'); mobileNav.setAttribute('aria-label', 'Schnellnavigation');
  const spacer = el('div', 'sidebar-spacer');
  const storage = el('footer', 'storage-card');
  const storageTitle = el('div', 'storage-title');
  const storageMessage = el('div', 'storage-message');
  const storageDot = el('span', 'icon', icon('offline')); storageDot.setAttribute('aria-hidden', 'true');
  storageTitle.append(storageDot, document.createTextNode('Dieses Gerät'));
  const device = el('div', 'device-info');
  device.append(storageTitle, storageMessage);
  const links = el('nav', 'legal-links');
  links.setAttribute('aria-label', 'Rechtliches');
  links.append(el('span', 'beta-label', 'Betatest · Nur Beispieldaten'));
  for (const title of ['Impressum', 'Datenschutz']) {
    const link = el('a', '', title);
    link.href = '#' + title.toLowerCase();
    link.setAttribute('aria-haspopup', 'dialog');
    links.append(link);
  }
  storage.append(device, links);
  sidebar.append(brand, navSection, tree, mobileNav, spacer);

  const main = el('main', 'main');
  const toolbar = el('div', 'toolbar');
  const settings = el('dialog','panel settings');
  settings.setAttribute('aria-label','Einstellungen');
  const gear = button('Einstellungen','menu', () => settings.showModal(), 'gear');
  gear.replaceChildren(glyph('settings')); gear.title = 'Einstellungen';
  const dismiss = button('Einstellungen schließen','remove',()=>settings.close(),'panel-close');
  dismiss.textContent = '×';
  const keys = (e: KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key === ',' && !document.querySelector('dialog[open]')) {
      e.preventDefault(); settings.showModal();
    }
  };
  window.addEventListener('keydown', keys);
  const backupTools = el('div', 'backup-tools');
  const importInput = el('input', 'sr-only'); importInput.type = 'file'; importInput.accept = '.html,text/html'; importInput.setAttribute('aria-label', 'HTML-Arbeitsblatt auswählen');
  const importButton = button('Blatt öffnen', 'open', () => { importTarget = undefined; importInput.click(); });
  const createDialog = creator((content, title) => void invoke(() => actions.importWorksheet(new File([content], title + '.html', { type: 'text/html' }))));
  const createButton = button('Erstellen', 'edit', () => createDialog.showModal(), 'primary');
  const newFolderButton = button('Ordner', 'add', () => showCreate('folder'), 'folder-add');
  sidebar.append(newFolderButton);
  let looseMode = false;
  const collapsed = new Set<string>();
  let importTarget: string | undefined;
  const backupOut = button('Sicherung exportieren', 'export', actions.exportBackup);
  const backupIn = button('Sicherung importieren', 'import', () => backupInput.click());
  const backupInput = el('input', 'sr-only'); backupInput.type = 'file'; backupInput.accept = '.json,application/json'; backupInput.setAttribute('aria-label', 'Sicherungsdatei auswählen');
  // Some iPad file providers hide unknown extensions when accept is set.
  // Validate the actual package in the repository instead.
  const bookInput = el('input','sr-only');
  bookInput.type = 'file'; bookInput.setAttribute('aria-label','Heftdatei auswählen');
  const bringBook = button('Heft importieren','import',()=>bookInput.click(),'bring-book');
  bringBook.title = 'Eine .heft-Datei öffnen oder ein bestehendes Heft ergänzen';
  bringBook.firstChild?.replaceWith(glyph('importBook'));
  bookInput.onchange = () => {
    const file = bookInput.files?.[0]; bookInput.value = '';
    if (file) void invoke(() => actions.importBook(file, confirmBook));
  };
  toolbar.append(gear);
  backupTools.append(backupInput, backupIn, backupOut);
  const teacher = el('div','settings-row'); teacher.append(createButton,importButton);
  settings.append(dismiss,el('h2','','Einstellungen'),el('h3','','Für Lehrkräfte'),teacher,el('h3','','Sicherung'),backupTools);
  for (const control of [createButton,importButton,backupIn,backupOut]) control.addEventListener('click',()=>settings.close(), { capture:true });
  const errorBox = el('div', 'main-error'); errorBox.hidden = true; errorBox.setAttribute('role', 'alert');
  const importNotice = el('p', 'card-meta'); importNotice.hidden = true;
  const prototypeNote = el('p', 'card-meta prototype-note', 'Testversion · Bitte nur Beispieldaten verwenden.');
  const heading = el('div', 'heading-row');
  const headingCopy = el('div');
  const crumb = el('div', 'crumb');
  const title = el('h1', 'page-title', 'Alle Arbeitsblätter');
  headingCopy.append(crumb, title);
  const createNotebook = button('Arbeitsheft hinzufügen', 'add', () => showCreate('notebook'), 'book-new');
  createNotebook.replaceChildren(el('span', '', '+'), document.createTextNode('Arbeitsheft'));
  const createChapter = button('Kapitel hinzufügen', 'add', () => showCreate('chapter'), 'secondary');
  heading.append(headingCopy);
  const saveStatus = el('div', 'status-line'); saveStatus.setAttribute('role', 'status'); saveStatus.setAttribute('aria-live', 'polite');
  const library = el('div', 'library');
  const containersGrid = el('div', 'book-grid');
  const worksheetsGrid = el('div', 'book-pages');
  library.append(containersGrid, worksheetsGrid);
  const runnerWrap = el('section', 'runner-wrap'); runnerWrap.hidden = true;
  const runnerLabel = el('div', 'runner-label', 'Arbeitsblatt');
  const strip = el('nav', 'book-strip');
  strip.hidden = true;
  strip.setAttribute('aria-label', 'Im Arbeitsheft blättern');
  const before = el('button', '', '‹'), after = el('button', '', '›');
  before.setAttribute('aria-label', 'Vorheriges Arbeitsblatt');
  after.setAttribute('aria-label', 'Nächstes Arbeitsblatt');
  const bookLocation = el('strong', ''), position = el('span', '');
  strip.append(before, bookLocation, position, after);
  const editorActions = el('div', 'toolbar');
  const saveNow = button('Jetzt speichern', 'save', () => invoke(actions.saveNow));
  const workingCopy = button('Arbeitskopie anlegen', 'add', () => { if (latest?.openedId) return invoke(() => actions.copyWorksheet(latest!.openedId!)); });
  const share = button('Teilen', 'export', () => shareDialog(actions));
  const close = button('Blatt schließen','back',()=>invoke(actions.closeWorksheet));
  const viewport = el('div','sheet-viewport');
  for (const [control, type] of [[saveNow,'save'],[workingCopy,'copy'],[share,'share'],[close,'back']] as const) {
    control.replaceChildren(glyph(type)); control.title = control.getAttribute('aria-label')!;
  }
  saveNow.append(saveStatus);
  const minus = el('button', 'zoom-button', '−'), plus = el('button', 'zoom-button', '+');
  const fit = el('button', 'zoom-fit', '100 %');
  minus.setAttribute('aria-label', 'Verkleinern'); plus.setAttribute('aria-label', 'Vergrößern');
  fit.setAttribute('aria-label', 'Ganze Seite einpassen');
  const zoom = el('div', 'zoom-tools'); zoom.append(minus, fit, plus);
  const pager = el('div', 'page-turner'), pageLabel = el('span', 'reader-position');
  const previous = el('button', '', '‹'), next = el('button', '', '›');
  previous.setAttribute('aria-label', 'Vorherige Seite');
  next.setAttribute('aria-label', 'Nächste Seite');
  pageLabel.setAttribute('aria-live', 'polite');
  const pageMode = el('button', 'secondary');
  pager.hidden = pageMode.hidden = true;
  pager.append(previous, pageLabel, next);
  editorActions.append(close, runnerLabel, pager, saveNow, workingCopy, share);
  const runnerMount = el('div','runner-mount');
  viewport.append(runnerMount);
  const sizing = sheetViewport(viewport, runnerMount, fit, minus, plus, pager, previous, pageLabel, next, pageMode);
  const viewTools = el('div','view-tools');
  const zoomIn = button('Zoom öffnen','add',()=>plus.click(),'zoom-start'); zoomIn.replaceChildren(glyph('zoom'));
  const fitMode = el('button','fit-mode');
  const syncFit = () => {
    const wide = sizing.isWide();
    fitMode.replaceChildren(glyph(wide ? 'fit' : 'width'));
    fitMode.title = wide ? 'Ganze Seite' : 'An Breite anpassen';
    fitMode.setAttribute('aria-label', fitMode.title);
    zoom.hidden = !sizing.manual();
    zoomIn.hidden = !zoom.hidden;
  };
  fitMode.onclick = () => { if (sizing.isWide()) fit.click(); else sizing.width(); syncFit(); };
  const zoomWatch = new MutationObserver(syncFit);
  zoomWatch.observe(fit, {childList:true});
  syncFit();
  viewTools.append(pageMode,zoomIn,zoom,fitMode);
  runnerWrap.append(editorActions, viewport, strip, viewTools);
  const release = el('footer', 'release');
  const version = el('details', 'display-version');
  version.append(el('summary', '', 'V.' + document.documentElement.dataset.displayVersion),
    el('span', 'card-meta', 'Build ' + document.documentElement.dataset.appVersion));
  const updateMessage = el('span', 'card-meta'); updateMessage.setAttribute('role', 'status');
  const checkUpdate = button('Nach Updates suchen', 'search', actions.checkUpdate, 'quiet');
  const reload = button('Neue Version öffnen', 'open', () => {
    if (!latest?.busy && !latest?.openedId) location.reload();
  }, 'secondary');
  checkUpdate.replaceChildren(glyph('refresh')); checkUpdate.title = 'Nach Updates suchen';
  release.append(version, checkUpdate, reload, updateMessage);
  sidebar.append(release);
  settings.append(importNotice,prototypeNote);
  settings.addEventListener('close', () => sidebar.append(release));
  const settingsWatch = new MutationObserver(() => {
    if (settings.open && shell.classList.contains('reading')) settings.append(release);
  });
  settingsWatch.observe(settings,{attributes:true,attributeFilter:['open']});
  main.append(toolbar, errorBox, heading, runnerWrap, library);
  shell.append(sidebar, main, storage, importInput, bookInput); root.append(shell, createDialog,settings);
  const legal = document.querySelector<HTMLDialogElement>('#legal-info')!;
  const legalHeading = legal.querySelector('h2')!;
  function syncLegal() {
    const privacy = location.hash === '#datenschutz';
    if (!privacy && location.hash !== '#impressum') {
      if (legal.open) legal.close();
      return;
    }
    legalHeading.textContent = privacy ? 'Datenschutz' : 'Impressum';
    legal.querySelector<HTMLElement>('.privacy-info')!.hidden = !privacy;
    legal.querySelector<HTMLElement>('.legal-body')!.scrollTop = 0;
    if (!legal.open) legal.showModal();
  }
  legal.querySelector('button')!.onclick = () => legal.close();
  legal.onclose = () => {
    if (!legal.open && ['#impressum', '#datenschutz'].includes(location.hash)) {
      history.replaceState(history.state, '', location.pathname + location.search);
    }
  };
  window.addEventListener('hashchange', syncLegal);
  syncLegal();
  function reader(on: boolean) {
    if (shell.classList.contains('reading') === on) return;
    shell.classList.toggle('reading', on);
    if (on) window.scrollTo(0,0);
  }
  let latest: AppView | null = null;

  async function invoke(work: () => Promise<void>): Promise<void> {
    try { await work(); }
    catch (error) { errorBox.hidden = false; errorBox.textContent = error instanceof Error ? error.message : 'Aktion fehlgeschlagen'; }
  }
  function showCreate(kind: ContainerKind | 'chapter'): void {
    if (!latest || latest.busy) return;
    const book = notebookOf(latest.containers, latest.selectedContainerId);
    if (kind === 'notebook') {
      const parent = latest.selectedContainerId;
      design('', String(latest.containers.filter(c=>c.kind==='notebook').length % 8) + '-0', (name,cover) => {
        looseMode = false;
        void invoke(() => actions.createContainer('notebook',name,parent,cover));
      });
      return;
    }
    const label = kind === 'chapter' ? 'Kapitels' : 'Ordners';
    const name = window.prompt('Name des ' + label)?.trim();
    if (!name) return;
    const parent = kind === 'chapter' ? book?.id : null;
    if (parent === undefined) return;
    looseMode = false;
    void invoke(() => actions.createContainer(kind === 'chapter' ? 'folder' : kind, name, parent));
  }
  function editTitle(item: ContainerView | WorksheetView, isContainer: boolean): void {
    if ('kind' in item && item.kind === 'notebook') {
      design(item.title, item.cover ?? '0-0', (name,cover) => void invoke(() => actions.renameContainer(item.id,name,item.metadataRevision,cover)));
      return;
    }
    const value = window.prompt('Neuer Titel', item.title);
    if (value === null || !value.trim() || value.trim() === item.title) return;
    const work = isContainer
      ? actions.renameContainer(item.id, value.trim(), item.metadataRevision)
      : actions.renameWorksheet(item.id, value.trim(), item.metadataRevision);
    void invoke(() => work);
  }
  function moveItem(item: ContainerView | WorksheetView, isContainer: boolean): void {
    if (!latest) return;
    const items = latest.containers;
    const modal = el('dialog', 'creator move-dialog');
    modal.setAttribute('aria-label', 'Verschieben');
    const destination = el('select');
    destination.setAttribute('aria-label', 'Ziel');
    const current = 'parentId' in item ? item.parentId : item.containerId;
    const chapter = 'kind' in item && item.kind === 'folder' && notebookOf(items, item.id);
    function option(id: string | null, label: string) {
      const entry = el('option', '', label);
      entry.value = id ?? ''; entry.selected = current === id; destination.append(entry);
    }
    if (!chapter) option(null, isContainer ? 'Alle Arbeitshefte' : 'Lose Seiten');
    for (const candidate of items.slice().sort(chapterOrder)) {
      const book = notebookOf(items, candidate.id);
      if (isContainer && (chapter ? candidate.kind !== 'notebook' : !!book)) continue;
      if (!isContainer && !book) continue;
      const path = [candidate];
      while (path[0].parentId) {
        const parent = items.find(c => c.id === path[0].parentId);
        if (!parent) break;
        path.unshift(parent);
      }
      if (path.some(c => c.id === item.id)) continue;
      option(candidate.id, path.map(c => c.title).join(' › '));
    }
    const row = el('div', 'creator-actions');
    const submit = button('Verschieben', 'move', () => {
      const target = destination.value || null;
      modal.close();
      if (target === current) return;
      if (target) collapsed.delete(target);
      void invoke(() => isContainer
        ? actions.moveContainer(item.id, target, item.metadataRevision)
        : actions.moveWorksheet(item.id, target, item.metadataRevision));
    }, 'primary');
    submit.disabled = !destination.options.length;
    row.append(button('Abbrechen', 'remove', () => modal.close()), submit);
    modal.append(el('h2', '', 'Verschieben'), el('p', '', item.title), destination, row);
    modal.onclose = () => modal.remove();
    root.append(modal); modal.showModal();
  }
  function deleteItem(item: ContainerView | WorksheetView, isContainer: boolean): void {
    if (!window.confirm(`„${item.title}“ löschen? ${isContainer ? 'Es können nur leere Ordner oder Hefte gelöscht werden.' : 'Dabei werden auch die gespeicherten Antworten dieses Blatts entfernt.'}`)) return;
    const work = 'headRevision' in item
      ? actions.deleteWorksheet(item.id, item.metadataRevision, item.headRevision)
      : actions.deleteContainer(item.id, item.metadataRevision);
    void invoke(() => work);
  }
  function render(view: AppView): void {
    reader(!!view.openedId && !['error', 'conflict'].includes(view.save.state));

    importNotice.hidden = !view.openedId || !view.importNotice;
    importNotice.textContent = view.importNotice ?? '';
    updateMessage.textContent = (view.update?.message ?? '') + (view.update?.available && view.openedId ? ' Bitte zuerst das Blatt speichern und schließen.' : '');
    checkUpdate.disabled = !!view.update?.checking;
    reload.hidden = !view.update?.available;
    reload.disabled = view.busy || !!view.openedId;
    latest = view; errorBox.hidden = !view.error; errorBox.textContent = view.error ?? '';
    const saving = saveText(view); saveStatus.textContent = saving.text; saveStatus.dataset.kind = saving.kind;
    saveStatus.title = saving.text;
    saveStatus.dataset.short = saving.kind === 'saved' ? 'Gespeichert' : saving.kind === 'saving' ? 'Speichert …' : 'Lädt …';
    saveStatus.hidden = !view.openedId && view.save.state === 'idle' && !view.save.message;
    saveNow.dataset.kind = saving.kind;
    saveNow.title = saving.text;
    storageMessage.textContent = view.offline.ready ? view.offline.message : view.offline.message || 'Offline-Bereitschaft nicht bestätigt';
    storage.dataset.ready = String(view.offline.ready);
    importInput.onchange = () => { const file = importInput.files?.[0]; const target = importTarget; importTarget = undefined;
      if (file) void invoke(() => actions.importWorksheet(file, target)); importInput.value = ''; };
    backupInput.onchange = () => { const file = backupInput.files?.[0]; if (file) void invoke(() => actions.importBackup(file)); backupInput.value = ''; };
    for (const btn of [gear, bringBook, createButton, importButton, newFolderButton, backupIn, backupOut, createNotebook, createChapter]) btn.disabled = view.busy;
    for (const btn of [saveNow, workingCopy, share, close]) btn.disabled = view.busy || !view.openedId;
    const items = view.containers;
    const selected = items.find(c => c.id === view.selectedContainerId);
    const book = notebookOf(items, view.selectedContainerId);
    toolbar.hidden = !!book;
    const pages = [...view.worksheets].sort(chronological);
    function groupsOf(notebook: ContainerView) {
      const sections = [notebook];
      function collect(parent: string) {
        for (const child of items.filter(c => c.kind === 'folder' && c.parentId === parent).sort(chapterOrder)) {
          sections.push(child); collect(child.id);
        }
      }
      collect(notebook.id);
      return sections.map(section => ({ section, rows: pages.filter(w => w.containerId === section.id) }));
    }
    const current = pages.find(w => w.id === view.openedId);
    const activeBook = current && notebookOf(items, current.containerId);
    strip.hidden = true;
    if (activeBook && current && !['error', 'conflict'].includes(view.save.state)) {
      const order = groupsOf(activeBook).flatMap(group => group.rows);
      const n = order.indexOf(current);
      const chapter = items.find(c => c.id === current.containerId);
      strip.hidden = n < 0 || order.length < 2;
      bookLocation.textContent = activeBook.title + (chapter && chapter !== activeBook ? '  /  ' + chapter.title : '');
      position.textContent = 'Blatt ' + (n + 1) + ' von ' + order.length;
      for (const [control, target] of [[before, order[n - 1]], [after, order[n + 1]]] as const) {
        control.disabled = view.busy || !target;
        control.title = target?.title ?? '';
        control.onclick = () => { if (target && !view.busy) void invoke(() => actions.openWorksheet(target.id)); };
      }
    }
    const loose = pages.filter(w => !notebookOf(items, w.containerId));
    if (!view.busy && view.openedId && !book) looseMode = true;
    if (!view.busy && (book || !loose.length)) looseMode = false;
    const showingLoose = looseMode && !book;
    const navigate = (id: string | null, free = false) => {
      if (view.busy) return;
      looseMode = free;
      void invoke(() => actions.selectContainer(id));
    };
    const folderId = book ? book.parentId : selected?.id ?? null;
    title.textContent = view.openedId ? view.openedTitle : book?.title ?? (showingLoose ? 'Lose Seiten' : selected?.title ?? 'Alle Arbeitshefte');
    crumb.replaceChildren();
    if (book && !view.openedId) {
      const parent = items.find(c => c.id === book.parentId);
      crumb.append(button(parent?.title ?? 'Alle Arbeitshefte', 'back', () => navigate(book.parentId), 'back-link'));
    } else crumb.textContent = view.openedId ? book?.title ?? 'Lose Seiten' : 'Bibliothek';
    tree.replaceChildren(); mobileNav.replaceChildren();
    const navIcon = (key: string) => glyph(key === 'home' ? 'grid' : 'folder');
    function nav(label: string, id: string | null, active: boolean, glyph: string, depth = 0, free = false) {
      for (const host of [tree, mobileNav]) {
        const node = button(label, glyph, () => navigate(id, free), active ? 'nav selected' : 'nav');
        if (glyph === 'home' || glyph === 'folder') node.firstChild?.replaceWith(navIcon(glyph));
        if (active) node.setAttribute('aria-current', 'page');
        node.disabled = view.busy;
        node.style.setProperty('--indent', (10 + Math.min(depth, 5) * 12) + 'px');
        host.append(node);
      }
    }
    nav('Alle Arbeitshefte', null, !folderId && !showingLoose, 'home');
    if (loose.length) nav('Lose Seiten', null, showingLoose, 'sheet', 0, true);
    function folderNav(parent: string | null, depth: number) {
      for (const folder of items.filter(c => c.kind === 'folder' && c.parentId === parent).sort(chronological)) {
        nav(folder.title, folder.id, folder.id === folderId && !showingLoose, 'folder', depth);
        folderNav(folder.id, depth + 1);
      }
    }
    folderNav(null, 0);
    const books = items.filter(c => c.kind === 'notebook' && (!selected || c.parentId === selected.id)).sort(chronological);
    const count = (n: number) => n === 1 ? '1 Seite' : n + ' Seiten';
    const tools = (item: ContainerView | WorksheetView) => {
      const container = 'kind' in item;
      const row = el('div','item-tools');
      const trigger = button('Aktionen für ' + item.title, 'menu', () => {
        const menu = el('div','item-menu');
        menu.setAttribute('popover','auto');
        const control = (label: string, run: () => void) => {
          const action = el('button','',label);
          action.onclick = () => { menu.hidePopover(); run(); };
          menu.append(action);
        };
        control('Bearbeiten', () => editTitle(item,container));
        control('Verschieben', () => moveItem(item,container));
        if (container && item.kind === 'notebook') control('Als .heft exportieren', () => void invoke(() => actions.exportBook(item.id)));
        if (!container) control('Kopie erstellen', () => void invoke(() => actions.copyWorksheet(item.id)));
        control('Löschen', () => deleteItem(item,container));
        const r = trigger.getBoundingClientRect();
        menu.addEventListener('toggle',()=>{ if (!menu.matches(':popover-open')) menu.remove(); });
        root.append(menu); menu.showPopover();
        menu.style.left = Math.max(6, Math.min(innerWidth-menu.offsetWidth-6,r.right-menu.offsetWidth))+'px';
        menu.style.top = (r.bottom + menu.offsetHeight < innerHeight ? r.bottom : Math.max(6,r.top-menu.offsetHeight))+'px';
        menu.querySelector('button')?.focus();
      },'tool');
      trigger.textContent = '⋮'; trigger.disabled = view.busy; trigger.setAttribute('aria-haspopup','true');
      row.append(trigger);
      return row;
    };
    heading.replaceChildren(headingCopy);
    containersGrid.replaceChildren(); worksheetsGrid.replaceChildren();
    containersGrid.hidden = !!book || showingLoose;
    if (!book && !showingLoose) {
      if (selected) heading.append(tools(selected));
      else heading.append(bringBook);
      for (const notebook of books) {
        const card = el('article', 'book-card');
        const open = button(notebook.title, 'notebook', () => navigate(notebook.id), 'book-open');
        paint(open, notebook.cover ?? '0-0');
        bookCover(open, notebook.title);
        const meta = el('div', 'book-bottom');
        const total = pages.filter(w => notebookOf(items, w.containerId)?.id === notebook.id).length;
        meta.append(el('span', 'card-meta', count(total)), tools(notebook));
        card.append(open, meta); containersGrid.append(card);
      }
      containersGrid.append(createNotebook);
    }
    const pageRow = (w: WorksheetView, index: number) => {
      const card = el('article', 'card page-row');
      const open = button('Öffnen', 'open', () => invoke(() => actions.openWorksheet(w.id)), 'page-open');
      const info = el('span', 'page-copy');
      info.append(el('span', 'card-title', w.title), el('span', 'card-meta', statusLabel(w.status)));
      open.replaceChildren(el('span', 'page-number', String(index).padStart(2, '0')), info);
      open.disabled = view.busy;
      card.append(open, tools(w));
      return card;
    };
    if (showingLoose) {
      loose.forEach((w, index) => worksheetsGrid.append(pageRow(w, index + 1)));
    }
    if (book) {
      heading.append(tools(book));
      const groups = groupsOf(book);
      const chapters = groups.slice(1).map(group => group.section);
      const total = groups.reduce((n, group) => n + group.rows.length, 0);
      const summary = el('div', 'book-summary');
      summary.append(el('span', 'card-meta', count(total) + ' · ' + chapters.length + ' Kapitel'));
      const foldable = groups.filter(g => g.section !== book || g.rows.length);
      const allClosed = foldable.every(g => collapsed.has(g.section.id));
      if (chapters.length) summary.append(button(allClosed ? 'Alle ausklappen' : 'Alle einklappen', allClosed ? 'right' : 'down', () => {
        for (const {section} of foldable) {
          if (allClosed) collapsed.delete(section.id); else collapsed.add(section.id);
        }
        render(view);
      }, 'quiet'));
      summary.append(createChapter);
      worksheetsGrid.append(summary);
      let number = 0;
      for (const {section, rows} of groups) {
        const intro = section === book;
        if (intro && !rows.length && chapters.length) continue;
        const panel = el('section', 'chapter-panel');
        const body = el('div', 'chapter-body');
        const label = intro ? 'Ohne Kapitel' : section.title;
        if (chapters.length) {
          const head = el('div', 'chapter-head');
          const closed = collapsed.has(section.id);
          const fold = button(label, closed ? 'right' : 'down', () => {
            if (closed) collapsed.delete(section.id); else collapsed.add(section.id);
            render(view);
            document.getElementById('fold-' + section.id)?.focus({ preventScroll: true });
          }, 'chapter-toggle');
          fold.id = 'fold-' + section.id; body.id = 'pages-' + section.id;
          fold.setAttribute('aria-controls', body.id); fold.setAttribute('aria-expanded', String(!closed));
          fold.append(el('span', 'card-meta', count(rows.length)));
          head.append(fold); if (!intro) head.append(tools(section));
          panel.append(head); body.hidden = closed;
        }
        for (const page of rows) {
          const position = ++number;
          const insert = button('Kapitel vor Seite ' + position + ' einfügen', 'add', () => {
            const name = window.prompt('Neues Kapitel ab Seite ' + position + '. Alle folgenden Seiten bis zum nächsten Kapitel gehören dazu.\nKapitelname');
            if (name?.trim()) void invoke(() => actions.splitChapter(name.trim(), section.id, page.id, {
              containers: items, worksheets: pages
            }));
          }, 'chapter-insert');
          insert.textContent = '+ Kapitel'; insert.disabled = view.busy;
          body.append(insert, pageRow(page, position));
        }
        const add = button('Seite hinzufügen', 'add', () => {
          importTarget = section.id;
          importInput.click();
        }, 'page-add');
        add.disabled = view.busy; body.append(add);
        panel.append(body); worksheetsGrid.append(panel);
      }
    }
    const editing = !!view.openedId && view.save.state !== 'error' && view.save.state !== 'conflict';
    library.hidden = editing;
    runnerWrap.hidden = !view.openedId;
    runnerLabel.textContent = view.openedTitle || 'Arbeitsblatt';
    runnerMount.hidden = !view.openedId;
  }
  return { render, runnerMount, measure: sizing.measure, dispose() { window.removeEventListener('hashchange', syncLegal); sizing.dispose(); zoomWatch.disconnect(); settingsWatch.disconnect(); window.removeEventListener('keydown',keys); root.replaceChildren(); } };
}
