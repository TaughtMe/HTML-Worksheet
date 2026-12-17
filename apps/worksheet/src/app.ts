import { submission } from './submission.ts';
import { mountUi } from '../ui.ts';
import type { AppActions, AppView } from '../types.ts';
import { Repository } from './repository.ts';
import { DurableSession } from './session.ts';
import { createPdf } from './pdf.ts';
import { waitForActivated } from './offline.ts';
const scriptNonce = (document.currentScript as HTMLScriptElement | null)?.nonce;
if (!scriptNonce) throw Error('APP_NONCE_MISSING');
const nonce = scriptNonce;
const view: AppView = { containers: [], worksheets: [], selectedContainerId: null, openedId: null, openedTitle: '', save: { state: 'idle', message: '' }, offline: { ready: false, message: 'Offline-Dateien werden vorbereitet …' }, busy: true, error: null };
let repo: Repository, session: DurableSession | null = null, refreshTicket = 0, databaseReady = false;
const errors: Record<string, string> = {
  BOOK_INVALID: 'Diese Datei ist keine gültige Heftvorlage oder enthält ein nicht unterstütztes Blatt. Es wurde nichts übernommen.',
  BOOK_SIZE: 'Die Heftvorlage ist zu groß. Bitte in kleinere Hefte aufteilen.',
  BOOK_AMBIGUOUS: 'Dieses Heft oder Kapitel lässt sich nicht eindeutig zuordnen. Es wurde nichts geändert.',
  VISUAL_FAILED: 'Die Abbildung konnte nicht erstellt werden. Versuche es erneut oder wähle den Textbericht.',
  VISUAL_SIZE: 'Das Blatt ist für die Bildausgabe zu groß. Wähle den Textbericht.',
  STATE_BUSY: 'Das Blatt hat sich während des Speicherns weiter verändert. Es bleibt geöffnet. Bitte die laufende Interaktion beenden und erneut speichern oder schließen.',
  STATE_LIMIT: 'Der Fortschritt ist zu groß zum Speichern (maximal 128 KiB). Das Blatt bleibt offen. Bitte große Eingaben kürzen und erneut speichern.',
  INTERACTIVE_EXTERNAL: 'Diese Datei benötigt externe Inhalte. Bitte Skripte, Bilder und Styles direkt in die HTML-Datei einbetten. Google-Schriften werden durch lokale Ersatzschriften angezeigt.',
  INTERACTIVE_ATTRIBUTE: 'Diese Datei verwendet eingebettete Ereignisattribute oder eigene Sicherheitsattribute. Für Interaktionen bitte addEventListener in einem eingebetteten Skript verwenden.',
  INTERACTIVE_EMBED: 'Eingebettete Frames oder Plugins werden nicht unterstützt. Bitte den Inhalt direkt in die HTML-Datei integrieren.',
  INTERACTIVE_MODULE: 'Diese Datei benötigt ein Modulskript. Bitte eine einzelne HTML-Datei mit eingebettetem klassischem JavaScript exportieren.',
  INTERACTIVE_POLICY: 'Die Datei enthält eigene HTTP- oder Sicherheitsanweisungen. Bitte meta http-equiv aus dem Arbeitsblatt entfernen.',
  SECTION_CHANGED: 'Die Seiten oder Kapitel wurden inzwischen verändert. Bitte öffne das Heft erneut.',
  CONFLICT: 'Ein anderer Tab hat dieses Blatt geändert. Deine ungesicherte Antwort bleibt bis zum Schließen im Arbeitsspeicher. Lege eine Arbeitskopie an.',
  READ_ONLY: 'Dieses Blatt ist abgeschlossen. Zum Weiterarbeiten bitte eine Arbeitskopie anlegen.',
  CONTAINER_NOT_EMPTY: 'Dieser Ordner enthält noch Inhalte. Verschiebe oder lösche diese zuerst.',
  CONTAINER_CYCLE_DEPTH: 'Dieses Verschieben würde einen Kreis oder eine zu tiefe Ordnerstruktur erzeugen.',
  INVALID_TITLE: 'Bitte einen Namen mit höchstens 256 UTF-8-Bytes eingeben.',
  LIBRARY_BYTES_LIMIT: 'Die lokale Bibliothek ist für eine vollständige Sicherung zu groß. Exportiere zuerst eine Sicherung und entferne nicht benötigte Blätter.',
  LIBRARY_LIMIT: 'Die begrenzte Bibliothek ist voll. Sichere und entferne nicht benötigte Inhalte.',
  UNSAVED_CANDIDATE: 'Es gibt einen ungesicherten Stand. Lege eine Arbeitskopie an oder schließe das Blatt bewusst.',
  TIMEOUT: 'Der Speichervorgang konnte nicht rechtzeitig bestätigt werden. Bitte den letzten bestätigten Stand erneut öffnen.',
  STORAGE_ERROR: 'Die Änderung konnte nicht lokal bestätigt werden. Der letzte gespeicherte Stand bleibt erhalten; eine Arbeitskopie kann den ungesicherten Stand übernehmen.',
  NOT_FOUND: 'Dieses Blatt wurde inzwischen entfernt.',
  DATABASE_BLOCKED: 'Ein anderer Tab blockiert die lokale Datenbank. Schließe ihn und lade die App neu.'
};
function message(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  if (text.startsWith('STRICT_') || ['UNSUPPORTED_FIELD', 'RADIO_GROUP', 'MISSING_ID', 'AMBIGUOUS_ID'].includes(text)) return 'Diese HTML-Datei passt nicht zum unterstützten Format. Erlaubt sind feste Standardfelder und genau eine deklarierte Checkboxaktion; fremde Skripte und externe Inhalte werden nicht importiert.';
  if (text.startsWith('PDF_GLYPH')) return 'Die PDF-Schrift unterstützt ein enthaltenes Zeichen nicht: ' + text.slice(11) + '. Es wurde keine unvollständige PDF erzeugt.';
  if (text === 'PDF_TOO_LARGE') return 'Dieser Datenbericht ist zu groß (höchstens 1 MiB Text und 250 PDF-Seiten). Es wurde keine unvollständige PDF erzeugt.';
  if (error instanceof DOMException && ['QuotaExceededError', 'AbortError'].includes(error.name)) return 'Die lokale Speicherung ist fehlgeschlagen. Der letzte bestätigte Stand bleibt erhalten.';
  return errors[text] ?? 'Der Vorgang ist fehlgeschlagen: ' + text;
}
function render() { ui.runnerMount.inert = view.busy; ui.render(view); }
async function refresh() { const ticket = ++refreshTicket, data = await repo.list(); if (ticket !== refreshTicket) return; view.containers = data.containers; view.worksheets = data.worksheets; if (view.selectedContainerId && !data.containers.some(x => x.id === view.selectedContainerId)) view.selectedContainerId = null; const current = data.worksheets.find(x => x.id === view.openedId); if (current) view.openedTitle = current.title; render(); }
async function operation(work: () => Promise<void>) {
  if (view.busy) return; view.busy = true; view.error = null; render();
  try { await work(); await refresh(); } catch (error) { view.error = message(error); }
  finally { view.busy = false; render(); }
}
async function checkpoint(reason: 'checkpoint' | 'close' | 'export' = 'checkpoint') {
  if (!session) return; if (session.phase === 'closed') { if (session.unsaved) throw Error('UNSAVED_CANDIDATE'); throw Error('SESSION_CLOSED'); } await session.checkpoint(reason);
}
async function open(id: string, alreadySaved = false) {
  if (!alreadySaved && session) await checkpoint('close');
  const loaded = await repo.read(id); session?.close('REPLACED');
  view.openedId = id; view.openedTitle = loaded.instance.title;
  view.importNotice = loaded.parsed.mode === 'interactive-v1'
    ? 'Interaktives HTML · localStorage und benannte Formularfelder werden pro Arbeitskopie gesichert. Nach dem Skriptstart haben gespeicherte Formularwerte Vorrang; dynamische Felder benötigen stabile IDs oder Namen. PDF ist ein Textbericht der geöffneten Ansicht und Formulareingaben; lange Ansichten werden gekürzt. Grafik, Canvas und verborgene Stationen werden nicht abgebildet.' + (loaded.parsed.fontsRemoved ? ' Externe Google-Schriften werden durch lokale Ersatzschriften angezeigt.' : '') : '';
  view.save = { state: 'idle', message: 'Letzter bestätigter Stand wird geladen …' }; render();
  const current = new DurableSession(repo, loaded, nonce, ui.runnerMount, {
    measure: ui.measure,
    saving() { view.save = { state: 'saving', message: 'Änderung wird lokal bestätigt …' }; render(); },
    confirmed(revision) { view.save = { state: 'saved', message: `Zuletzt lokal bestätigt: Revision ${revision}. Weitere Eingaben werden automatisch übertragen.` }; render(); },
    failed(code) { view.save = { state: code === 'CONFLICT' ? 'conflict' : 'error', message: message(Error(code)) }; view.error = view.save.message; render(); }
  }); session = current; await current.ready;
}
function download(file: File) {
  const url = URL.createObjectURL(file), link = document.createElement('a'); link.href = url; link.download = file.name; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
}
const actions: AppActions = {
  checkUpdate: () => checkUpdate(true),
  selectContainer: id => operation(async () => { if (session) { await checkpoint('close'); session.close(); session = null; view.openedId = null; view.openedTitle = ''; view.save = { state: 'idle', message: '' }; } view.selectedContainerId = id; }),
  openWorksheet: id => operation(() => open(id)),
  importWorksheet: (file, target) => operation(async () => {
    const destination = target ?? view.selectedContainerId;
    const id = await repo.create(file, destination);
    await open(id);
    view.selectedContainerId = destination;
  }),
  createContainer: (kind, title, parentId, cover) => operation(async () => {
    if (session) { await checkpoint('close'); session.close(); session = null; view.openedId = null; view.openedTitle = ''; view.save = { state: 'idle', message: '' }; }
    view.selectedContainerId = await repo.createContainer(kind, title, parentId, cover);
  }),
  splitChapter: (title, section, before, snapshot) => operation(async () => {
    if (session) throw Error('CONFLICT');
    view.selectedContainerId = await repo.splitChapter(title, section, before, snapshot);
  }),
  renameContainer: (id, title, revision, cover) => operation(() => repo.editContainer(id, revision, { title, ...(cover ? { cover } : {}) })),
  moveContainer: (id, parentId, revision) => operation(() => repo.editContainer(id, revision, { parentId })),
  deleteContainer: (id, revision) => operation(() => repo.deleteContainer(id, revision)),
  renameWorksheet: (id, title, revision) => operation(() => repo.editWorksheet(id, revision, { title })),
  moveWorksheet: (id, containerId, revision) => operation(() => repo.editWorksheet(id, revision, { containerId })),
  deleteWorksheet: (id, revision, head) => operation(async () => { await repo.deleteWorksheet(id, revision, head); if (view.openedId === id) { session?.close(); session = null; view.openedId = null; view.openedTitle = ''; view.save = { state: 'idle', message: '' }; } }),
  copyWorksheet: id => operation(async () => {
    let candidate;
    if (session?.loaded.instance.id === id) { if (session.phase === 'closed' && session.unsaved) candidate = session.unsaved; else { await checkpoint(); candidate = session.state; } }
    else if (session) await checkpoint('close');
    let copied;
    try { copied = await repo.copy(id, candidate); }
    catch (error) {
      if (!(error instanceof Error) || error.message !== 'NOT_FOUND' || !candidate || session?.loaded.instance.id !== id) throw error;
      copied = await repo.recover(session.loaded.template, candidate, view.openedTitle); view.selectedContainerId = null;
    }
    await open(copied, true);
  }),
  saveNow: () => operation(() => checkpoint()),
  closeWorksheet: () => operation(async () => {
    if (session?.phase === 'closed') { if (session.unsaved && !confirm('Ungesicherten Stand verwerfen? Eine Arbeitskopie erhält ihn.')) return; }
    else if (session) await checkpoint('close');
    session?.close(); session = null; view.openedId = null; view.openedTitle = ''; view.save = { state: 'idle', message: '' };
  }),
  async prepareFile(format, name) {
    const current = session;
    if (!current || view.busy || !name.trim() || name.length > 64) throw Error('Bitte eine Kennung angeben.');
    const filename = (name.trim() + '-' + view.openedTitle).replace(/[^a-zA-Z0-9äöüÄÖÜß_-]+/g, '-').slice(0, 100);
    view.busy = true; render();
    try {
      const snapshot = await current.checkpoint('export');
      if (format === 'report') {
        const data = await createPdf(name.trim() + ' – ' + view.openedTitle, current.loaded.parsed.content, snapshot.state, current.loaded.parsed.mode === 'interactive-v1');
        return new File([new Uint8Array(data).buffer], filename + '-Textbericht.pdf', { type: 'application/pdf' });
      }
      return await submission(await current.raster(snapshot.revision), format, name.trim(), filename + '.' + format);
    } catch (e) { throw Error(message(e instanceof Error ? e : Error('VISUAL_FAILED'))); }
    finally { view.busy = false; render(); }
  },
  exportBook: id => operation(async () => { download(await repo.exportBook(id)); }),
  importBook: (file, confirm) => operation(async () => {
    if (session) throw Error('Bitte das geöffnete Blatt zuerst schließen.');
    const id = await repo.importBook(file, confirm);
    if (id) view.selectedContainerId = id;
  }),
  exportBackup: () => operation(async () => { if (session) await checkpoint('export'); const json = await repo.exportBackup(); download(new File([json], 'arbeitsblaetter-sicherung.json', { type: 'application/json' })); }),
  importBackup: file => operation(async () => { if (session) await checkpoint('close'); await repo.importBackup(file); })
};
const ui = mountUi(document.getElementById('app')!, actions); render();
addEventListener('beforeunload', event => {
  // The runner may still be in its quiet debounce, before the host has seen a candidate.
  if (session?.unsaved || session && session.phase !== 'closed' && session.loaded.instance.status !== 'completed') { event.preventDefault(); (event as BeforeUnloadEvent).returnValue = ''; }
});
let checking = false;
async function checkUpdate(manual: boolean) {
  if (checking) return;
  checking = true;
  if (manual) { view.update = { ...view.update, checking: true, message: 'Updates werden geprüft …' }; render(); }
  try {
    const registration = await navigator.serviceWorker.getRegistration('/');
    if (!registration) throw Error();
    await registration.update();
    const pending = registration.installing ?? registration.waiting;
    if (pending) await waitForActivated(pending, 30000);
    if (!registration.active) throw Error();
    const status = await cacheStatus(registration.active);
    if (!status.ready) throw Error();
    showVersion(status.version, manual);
  } catch {
    if (manual) view.update = { ...view.update, message: 'Updateprüfung fehlgeschlagen. Bitte online erneut versuchen.' };
  } finally {
    checking = false;
    if (view.update) view.update.checking = false;
    render();
  }
}
function showVersion(version: string, manual: boolean) {
  const available = version !== document.documentElement.dataset.appVersion;
  view.update = { available, message: available ? 'Version ' + version + ' ist bereit.' : manual ? 'Diese Version ist aktuell.' : '' };
}
function cacheStatus(worker: ServiceWorker): Promise<{ ready: boolean; version: string }> {
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => { channel.port1.close(); reject(Error('Offline-Cache nicht bestätigt.')); }, 13000);
    channel.port1.onmessage = event => {
      clearTimeout(timer); channel.port1.close(); resolve(event.data);
    };
    worker.postMessage({ type: 'CACHE_STATUS' }, [channel.port2]);
  });
}
async function offline() {
  try {
    const preparationDeadline = performance.now() + 10000;
    if (!('serviceWorker' in navigator)) throw Error('Service Worker nicht verfügbar.');
    const existing = await navigator.serviceWorker.getRegistration('/');
    if (!existing?.active) await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
    const registration = await Promise.race([navigator.serviceWorker.ready, new Promise<never>((_, reject) => setTimeout(() => reject(Error('Offline-Vorbereitung noch nicht bestätigt.')), Math.max(0, preparationDeadline - performance.now())))]);
    if (!registration.active) throw Error('Offline-Worker ist nicht aktiv.');
    await waitForActivated(registration.active, preparationDeadline - performance.now());
    if (!navigator.serviceWorker.controller) await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Offline-Steuerung noch nicht aktiv.')), 5000);
      navigator.serviceWorker.addEventListener('controllerchange', () => { clearTimeout(timer); resolve(); }, { once: true });
    });
    const readController = async () => {
      const controller = navigator.serviceWorker.controller;
      if (!controller) return;
      const status = await cacheStatus(controller);
      if (!status.ready) throw Error('Offline-Dateien fehlen. Bitte einmal online neu laden.');
      if (status.version) showVersion(status.version, false);
      render();
    };
    navigator.serviceWorker.addEventListener('controllerchange', () => { void readController().catch(() => {}); });
    await readController();
    view.offline = { ready: true, message: 'App-Dateien lokal verfügbar. Antworten werden separat auf diesem Gerät gespeichert.' };
    document.addEventListener('visibilitychange', () => { if (!document.hidden && navigator.onLine) void checkUpdate(false); });
    if (existing?.active && navigator.onLine) void checkUpdate(false);
  } catch (error) { view.offline = { ready: false, message: message(error) }; } render();
}
void (async () => {
  try { repo = await Repository.open(); repo.onChange = () => { void refresh().catch(error => { view.error = message(error); render(); }); }; await refresh(); databaseReady = true; }
  catch (error) { view.error = message(error); }
  finally { view.busy = !databaseReady; render(); }
  void offline();
})();
