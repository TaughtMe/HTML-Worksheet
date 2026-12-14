import { additions, bookFile, readBook } from './book-file.ts';
import type { BookPreview } from '../types.ts';
import { chapterOrder, chronological, notebookOf, sectionSignature } from './structure.ts';
import type { SectionSnapshot } from '../types.ts';
import { backupString, check, emptyState, fitTitle, imported, initialInstance, initialRevision, now, parseBackup, recordBytes, templateBytes, stateHash, title, uuid, validateContainer, validateInstance, validateRecords, validateRevision, validateState, validateTemplate, validateTree } from './model.ts';
import type { ContainerKind, ContainerRecord, InstanceRecord, Records, RevisionRecord, State, TemplateRecord, Field } from './model.ts';
import { unpackInteractive } from './interactive-state.ts';
export const DATABASE_NAME = 'html-worksheet-v1';
const stores = ['templates', 'instances', 'revisions', 'containers', 'meta'];
interface Usage { key: 'usage'; sourceBytes: number; stateBytes: number; exportBytes: number }
async function capacity(tx: IDBTransaction, sourceDelta: number, stateDelta: number, exportDelta: number) {
  const usage: Usage = await request(tx.objectStore('meta').get('usage'));
  check(usage && Number.isSafeInteger(usage.sourceBytes) && Number.isSafeInteger(usage.stateBytes) && Number.isSafeInteger(usage.exportBytes), 'DATABASE_USAGE');
  const next = { ...usage, sourceBytes: usage.sourceBytes + sourceDelta, stateBytes: usage.stateBytes + stateDelta, exportBytes: usage.exportBytes + exportDelta };
  check(next.sourceBytes >= 0 && next.stateBytes >= 0 && next.exportBytes >= 1024 && next.sourceBytes <= 16 * 1024 * 1024 && next.stateBytes <= 8 * 1024 * 1024 && next.exportBytes <= 32 * 1024 * 1024, 'LIBRARY_BYTES_LIMIT'); tx.objectStore('meta').put(next);
}
const stateSize = (state: State) => new TextEncoder().encode(JSON.stringify(state)).length;
const request = <T>(value: IDBRequest<T>): Promise<T> => new Promise((resolve, reject) => { value.onsuccess = () => resolve(value.result); value.onerror = () => reject(value.error ?? Error('IDB_REQUEST')); });
async function transaction<T>(db: IDBDatabase, names: string[], mode: IDBTransactionMode, work: (tx: IDBTransaction) => Promise<T>, signal?: AbortSignal): Promise<T> {
  check(!signal?.aborted, 'CANCELLED');
  const tx = mode === 'readwrite' ? db.transaction(names, mode, { durability: 'strict' }) : db.transaction(names, mode);
  const done = new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onabort = () => reject(tx.error ?? Error('IDB_ABORT')); tx.onerror = () => {}; });
  void done.catch(() => {}); const abort = () => { try { tx.abort(); } catch { /* already complete */ } }; signal?.addEventListener('abort', abort, { once: true });
  try { const value = await work(tx); await done; return value; }
  catch (error) { abort(); await done.catch(() => {}); throw error; }
  finally { signal?.removeEventListener('abort', abort); }
}
export class Repository {
  db: IDBDatabase;
  channel: BroadcastChannel | null;
  onChange: () => void = () => {};
  constructor(db: IDBDatabase) {
    this.db = db; this.channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('html-worksheet-invalidation-v1') : null;
    if (this.channel) this.channel.onmessage = () => this.onChange(); // Invalidation only. All data comes from IndexedDB.
    db.onversionchange = () => { this.close(); this.onChange(); };
  }
  static async open(): Promise<Repository> {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open(DATABASE_NAME, 1); let refused = false;
      open.onblocked = () => { refused = true; reject(Error('DATABASE_BLOCKED')); };
      open.onerror = () => reject(open.error ?? Error('DATABASE_OPEN'));
      open.onupgradeneeded = event => {
        if (event.oldVersion !== 0) { open.transaction!.abort(); return; }
        const db = open.result;
        for (const name of stores) db.createObjectStore(name, { keyPath: name === 'revisions' ? ['instanceId', 'revision'] : name === 'meta' ? 'key' : 'id' });
        open.transaction!.objectStore('meta').add({ key: 'schema', dbVersion: 1, schemaVersion: 1 });
        open.transaction!.objectStore('meta').add({ key: 'usage', sourceBytes: 0, stateBytes: 0, exportBytes: 1024 });
      };
      open.onsuccess = () => { if (refused) open.result.close(); else resolve(open.result); };
    });
    const meta = await transaction(db, ['meta'], 'readonly', tx => request(tx.objectStore('meta').get('schema')));
    check(meta?.dbVersion === 1 && meta.schemaVersion === 1, 'DATABASE_VERSION'); return new Repository(db);
  }
  close() { this.channel?.close(); this.channel = null; this.db.close(); }
  changed() { this.channel?.postMessage({ type: 'changed' }); this.onChange(); }
  async list(): Promise<{ containers: ContainerRecord[]; worksheets: InstanceRecord[] }> {
    const result = await transaction(this.db, ['containers', 'instances'], 'readonly', async tx => ({ containers: await request<ContainerRecord[]>(tx.objectStore('containers').getAll()), worksheets: await request<InstanceRecord[]>(tx.objectStore('instances').getAll()) }));
    validateTree(result.containers); result.worksheets.forEach(validateInstance); return result;
  }
  async read(id: string) {
    const result = await transaction(this.db, ['instances', 'templates', 'revisions'], 'readonly', async tx => {
      const instance: InstanceRecord = await request(tx.objectStore('instances').get(id)); check(instance, 'NOT_FOUND');
      const template: TemplateRecord = await request(tx.objectStore('templates').get(instance.templateVersionId)); check(template, 'MISSING_TEMPLATE');
      const revision: RevisionRecord = await request(tx.objectStore('revisions').get([id, instance.headRevision])); check(revision, 'MISSING_STATE'); return { instance, template, revision };
    });
    validateInstance(result.instance); const parsed = await validateTemplate(result.template); await validateRevision(result.revision, result.instance, result.template); return { ...result, parsed };
  }
  async create(file: File, containerId: string | null) {
    const { template } = await imported(file), instance = initialInstance(template, containerId), revision = await initialRevision(instance.id, emptyState(template.adapterManifest), template.adapterId);
    await this.insertNew(template, instance, revision); return instance.id;
  }
  private async insertNew(template: TemplateRecord, instance: InstanceRecord, revision: RevisionRecord) {
    await transaction(this.db, ['templates', 'instances', 'revisions', 'containers', 'meta'], 'readwrite', async tx => {
      if (instance.containerId !== null) check(await request(tx.objectStore('containers').get(instance.containerId)), 'MISSING_PARENT');
      check(await request(tx.objectStore('templates').count()) < 32 && await request(tx.objectStore('instances').count()) < 256, 'LIBRARY_LIMIT');
      await capacity(tx, template.sourceBytes.length, stateSize(revision.state), templateBytes(template) + recordBytes(instance) + recordBytes(revision));
      tx.objectStore('templates').add(template); tx.objectStore('instances').add(instance); tx.objectStore('revisions').add(revision);
    }); this.changed();
  }
  async recover(original: TemplateRecord, candidate: State, name: string) {
    await validateTemplate(original);
    const template: TemplateRecord = { ...original, id: uuid(), sourceBytes: original.sourceBytes.slice(), createdAt: now() }, instance = initialInstance(template, null);
    instance.title = title(fitTitle(name, 250) + ' Kopie');
    const revision = await initialRevision(instance.id, validateState(candidate, template.adapterManifest), template.adapterId);
    await this.insertNew(template, instance, revision); return instance.id;
  }
  async copy(id: string, candidate?: State) {
    const original = await this.read(id), instance = initialInstance(original.template, original.instance.containerId);
    instance.title = title(fitTitle(original.instance.title, 250) + ' Kopie');
    const revision = await initialRevision(instance.id, candidate ? validateState(candidate, original.template.adapterManifest) : original.revision.state, original.template.adapterId);
    await transaction(this.db, ['instances', 'revisions', 'containers', 'meta'], 'readwrite', async tx => {
      check(await request(tx.objectStore('instances').get(id)), 'NOT_FOUND');
      if (instance.containerId !== null) check(await request(tx.objectStore('containers').get(instance.containerId)), 'MISSING_PARENT');
      check(await request(tx.objectStore('instances').count()) < 256, 'LIBRARY_LIMIT'); await capacity(tx, 0, stateSize(revision.state), recordBytes(instance) + recordBytes(revision)); tx.objectStore('instances').add(instance); tx.objectStore('revisions').add(revision);
    }); this.changed(); return instance.id;
  }
  async commit(id: string, templateId: string, baseRevision: number, input: State, manifest: Field[], signal: AbortSignal): Promise<{ revision: number; state: State }> {
    const state = validateState(input, manifest), hash = await stateHash(state);
    const result = await transaction(this.db, ['instances', 'revisions', 'meta'], 'readwrite', async tx => {
      const instance: InstanceRecord = await request(tx.objectStore('instances').get(id)); check(instance, 'NOT_FOUND'); validateInstance(instance);
      check(instance.templateVersionId === templateId, 'TEMPLATE_CHANGED'); check(instance.headRevision === baseRevision, 'CONFLICT');
      const previous: RevisionRecord = await request(tx.objectStore('revisions').get([id, baseRevision])); check(previous, 'MISSING_STATE');
      if (previous.adapterId === 'interactive-storage') unpackInteractive(state);
      if (previous.stateHash === hash && JSON.stringify(previous.state) === JSON.stringify(state)) return { revision: baseRevision, state };
      check(instance.status !== 'completed', 'READ_ONLY');
      check(Number.isSafeInteger(baseRevision + 1), 'REVISION_OVERFLOW'); const committedAt = now(), revision = baseRevision + 1;
      const next: RevisionRecord = { schemaVersion: 1, instanceId: id, revision, adapterId: previous.adapterId, adapterVersion: 1, state, stateHash: hash, committedAt };
      const nextInstance: InstanceRecord = { ...instance, headRevision: revision, status: 'in-progress', updatedAt: committedAt };
      await capacity(tx, 0, stateSize(state) - stateSize(previous.state), recordBytes(next) - recordBytes(previous) + recordBytes(nextInstance) - recordBytes(instance));
      tx.objectStore('revisions').add(next); tx.objectStore('instances').put(nextInstance);
      if (baseRevision > 0) tx.objectStore('revisions').delete([id, baseRevision - 1]); return { revision, state };
    }, signal);
    this.changed(); return result;
  }
  async createContainer(kind: ContainerKind, value: string, parentId: string | null, cover?: string) {
    const time = now(), container: ContainerRecord = { id: uuid(), schemaVersion: 1, kind, parentId, ...(cover ? { cover } : {}), title: title(value), metadataRevision: 0, createdAt: time, updatedAt: time };
    await transaction(this.db, ['containers', 'meta'], 'readwrite', async tx => {
      const all: ContainerRecord[] = await request(tx.objectStore('containers').getAll()); check(all.filter(x => x.kind === kind).length < (kind === 'notebook' ? 64 : 256), 'LIBRARY_LIMIT'); validateTree([...all, container]); await capacity(tx, 0, 0, recordBytes(container)); tx.objectStore('containers').add(container);
    }); this.changed(); return container.id;
  }
  async splitChapter(value: string, section: string, before: string, snapshot: SectionSnapshot) {
    const expected = sectionSignature(snapshot, section);
    const id = uuid(), time = now(), label = title(value);
    await transaction(this.db, ['containers', 'instances', 'meta'], 'readwrite', async tx => {
      const folders = tx.objectStore('containers'), sheets = tx.objectStore('instances');
      const containers: ContainerRecord[] = await request(folders.getAll());
      const worksheets: InstanceRecord[] = await request(sheets.getAll());
      validateTree(containers); worksheets.forEach(validateInstance);
      const source = containers.find(c => c.id === section);
      check(source && notebookOf(containers, section) && expected && expected === sectionSignature({ containers, worksheets }, section), 'SECTION_CHANGED');
      check(containers.filter(c => c.kind === 'folder').length < 256, 'LIBRARY_LIMIT');
      const parentId = source.kind === 'notebook' ? section : source.parentId;
      const siblings = containers.filter(c => c.parentId === parentId && c.kind === 'folder').sort(chapterOrder);
      const pages = worksheets.filter(w => w.containerId === section).sort(chronological);
      const index = pages.findIndex(w => w.id === before);
      check(index >= 0, 'SECTION_CHANGED');
      const chapter: ContainerRecord = { id, schemaVersion: 1, kind: 'folder', parentId, title: label, createdAt: time, updatedAt: time, metadataRevision: 0 };
      siblings.splice(source.kind === 'notebook' ? 0 : siblings.indexOf(source) + 1, 0, chapter);
      const changes = new Map<string, ContainerRecord>();
      let delta = 0;
      siblings.forEach((item, position) => {
        if (item.chapterOrder === position) return;
        const next = { ...item, chapterOrder: position, updatedAt: time, metadataRevision: item === chapter ? 0 : item.metadataRevision + 1 };
        changes.set(item.id, next);
        delta += recordBytes(next) - (item === chapter ? 0 : recordBytes(item));
      });
      validateTree([...containers.map(c => changes.get(c.id) ?? c), changes.get(id)!]);
      const moved = pages.slice(index).map(w => {
        const next = { ...w, containerId: id, metadataRevision: w.metadataRevision + 1, updatedAt: time };
        validateInstance(next); delta += recordBytes(next) - recordBytes(w); return next;
      });
      await capacity(tx, 0, 0, delta);
      for (const item of changes.values()) {
        if (item.id === id) folders.add(item); else folders.put(item);
      }
      for (const page of moved) sheets.put(page);
    });
    this.changed(); return id;
  }
  async editContainer(id: string, expected: number, patch: { title?: string; parentId?: string | null; cover?: string }) {
    await transaction(this.db, ['containers', 'meta'], 'readwrite', async tx => {
      const all: ContainerRecord[] = await request(tx.objectStore('containers').getAll()), current = all.find(x => x.id === id); check(current, 'NOT_FOUND'); check(current.metadataRevision === expected, 'CONFLICT');
      const next = { ...current, ...patch, metadataRevision: expected + 1, updatedAt: now() };
      if (next.parentId !== current.parentId) delete next.chapterOrder;
      validateContainer(next); validateTree(all.map(x => x.id === id ? next : x)); await capacity(tx, 0, 0, recordBytes(next) - recordBytes(current)); tx.objectStore('containers').put(next);
    }); this.changed();
  }
  async deleteContainer(id: string, expected: number) {
    await transaction(this.db, ['containers', 'instances', 'meta'], 'readwrite', async tx => {
      const all: ContainerRecord[] = await request(tx.objectStore('containers').getAll()), current = all.find(x => x.id === id); check(current, 'NOT_FOUND'); check(current.metadataRevision === expected, 'CONFLICT');
      check(!all.some(x => x.parentId === id) && !(await request<InstanceRecord[]>(tx.objectStore('instances').getAll())).some(x => x.containerId === id), 'CONTAINER_NOT_EMPTY'); await capacity(tx, 0, 0, -recordBytes(current)); tx.objectStore('containers').delete(id);
    }); this.changed();
  }
  async editWorksheet(id: string, expected: number, patch: { title?: string; containerId?: string | null }) {
    await transaction(this.db, ['instances', 'containers', 'meta'], 'readwrite', async tx => {
      const current: InstanceRecord = await request(tx.objectStore('instances').get(id)); check(current, 'NOT_FOUND'); check(current.metadataRevision === expected, 'CONFLICT');
      const next = { ...current, ...patch, metadataRevision: expected + 1, updatedAt: now() }; validateInstance(next);
      if (next.containerId !== null) check(await request(tx.objectStore('containers').get(next.containerId)), 'MISSING_PARENT'); await capacity(tx, 0, 0, recordBytes(next) - recordBytes(current)); tx.objectStore('instances').put(next);
    }); this.changed();
  }
  async deleteWorksheet(id: string, expected: number, expectedHead: number) {
    await transaction(this.db, ['instances', 'revisions', 'templates', 'meta'], 'readwrite', async tx => {
      const current: InstanceRecord = await request(tx.objectStore('instances').get(id)); check(current, 'NOT_FOUND'); check(current.metadataRevision === expected, 'CONFLICT');
      check(current.headRevision === expectedHead, 'CONFLICT');
      const head: RevisionRecord = await request(tx.objectStore('revisions').get([id, current.headRevision])); check(head, 'MISSING_STATE');
      const others: InstanceRecord[] = await request(tx.objectStore('instances').getAll()); let removedSource = 0, removedTemplateBytes = 0;
      if (!others.some(x => x.id !== id && x.templateVersionId === current.templateVersionId)) {
        const template: TemplateRecord = await request(tx.objectStore('templates').get(current.templateVersionId)); check(template, 'MISSING_TEMPLATE'); removedSource = template.sourceBytes.length; removedTemplateBytes = templateBytes(template); tx.objectStore('templates').delete(template.id);
      }
      await capacity(tx, -removedSource, -stateSize(head.state), -removedTemplateBytes - recordBytes(current) - recordBytes(head));
      const revisions = await request<RevisionRecord[]>(tx.objectStore('revisions').getAll()); for (const r of revisions) if (r.instanceId === id) tx.objectStore('revisions').delete([id, r.revision]); tx.objectStore('instances').delete(id);
    }); this.changed();
  }
  async exportBackup(): Promise<string> {
    const data = await transaction(this.db, ['templates', 'instances', 'containers', 'revisions'], 'readonly', async tx => {
      const templates = await request<TemplateRecord[]>(tx.objectStore('templates').getAll()), instances = await request<InstanceRecord[]>(tx.objectStore('instances').getAll()), containers = await request<ContainerRecord[]>(tx.objectStore('containers').getAll()), all = await request<RevisionRecord[]>(tx.objectStore('revisions').getAll());
      return { templates, instances, containers, revisions: instances.map(i => { const r = all.find(r => r.instanceId === i.id && r.revision === i.headRevision); check(r, 'MISSING_STATE'); return r; }) };
    }); return backupString(data);
  }
  async importBackup(file: File) {
    const data = await parseBackup(file), remap = new Map([...data.templates, ...data.instances, ...data.containers].map(x => [x.id, uuid()]));
    // A restore gives every local record a fresh UUID. Retain the publication
    // identity of a teacher's original as well as that of imported copies.
    function lineage(record: ContainerRecord | InstanceRecord) {
      if (record.origin) return {};
      const parent = 'kind' in record ? record.id : record.containerId;
      const root = notebookOf(data.containers, parent);
      if (!root) return {};
      const book = data.containers.find(c => c.id === root.id)!.origin?.book ?? root.id;
      return { origin: { book, item: record.id } };
    }
    const copied: Records = {
      templates: data.templates.map(t => ({ ...t, id: remap.get(t.id)! })),
      containers: data.containers.map(c => ({ ...c, ...lineage(c), id: remap.get(c.id)!, parentId: c.parentId === null ? null : remap.get(c.parentId)!, metadataRevision: 0 })),
      instances: data.instances.map(i => ({ ...i, ...lineage(i), id: remap.get(i.id)!, templateVersionId: remap.get(i.templateVersionId)!, containerId: i.containerId === null ? null : remap.get(i.containerId)!, headRevision: 0, metadataRevision: 0 })),
      revisions: data.revisions.map(r => ({ ...r, instanceId: remap.get(r.instanceId)!, revision: 0 }))
    };
    await validateRecords(copied);
    await transaction(this.db, stores, 'readwrite', tx => appendRecords(tx, copied));
    this.changed();
  }
  async exportBook(id: string) {
    return transaction(this.db, ['containers', 'instances', 'templates'], 'readonly', async tx => {
      const library = await bookLibrary(tx);
      return bookFile(id, library, await request(tx.objectStore('templates').getAll()));
    });
  }
  async importBook(file: File, confirm: (info: BookPreview) => Promise<boolean>) {
    const pkg = await readBook(file).catch(error => {
      if (error instanceof Error && error.message === 'BOOK_SIZE') throw error;
      throw Error('BOOK_INVALID');
    });
    const preview = additions(pkg, await this.list());
    if (!await confirm(preview.info)) return;
    if (!preview.records.containers.length && !preview.records.instances.length) return preview.target;
    await transaction(this.db, stores, 'readwrite', async tx => {
      const plan = additions(pkg, await bookLibrary(tx));
      check(plan.signature === preview.signature, 'SECTION_CHANGED');
      // A teacher can distribute a fresh exercise using the same HTML as a
      // previous one. Only the immutable source is reusable, never the answers.
      const saved: TemplateRecord[] = await request(tx.objectStore('templates').getAll());
      const added: TemplateRecord[] = [];
      for (const t of plan.records.templates) {
        const same = [...saved, ...added].find(s => s.sourceHash === t.sourceHash && s.adapterId === t.adapterId
          && s.adapterVersion === t.adapterVersion && JSON.stringify(s.adapterManifest) === JSON.stringify(t.adapterManifest)
          && s.sourceBytes.length === t.sourceBytes.length && s.sourceBytes.every((v,i) => v === t.sourceBytes[i]));
        if (!same) added.push(t);
        else for (const p of plan.records.instances) if (p.templateVersionId === t.id) p.templateVersionId = same.id;
      }
      await appendRecords(tx, { ...plan.records, templates: added });
    });
    this.changed();
    return preview.target;
  }
}

async function bookLibrary(tx: IDBTransaction) {
  const containers: ContainerRecord[] = await request(tx.objectStore('containers').getAll());
  const worksheets: InstanceRecord[] = await request(tx.objectStore('instances').getAll());
  return { containers, worksheets };
}

async function appendRecords(tx: IDBTransaction, copied: Records) {
  check(await request(tx.objectStore('templates').count()) + copied.templates.length <= 32 && await request(tx.objectStore('instances').count()) + copied.instances.length <= 256, 'LIBRARY_LIMIT');
  const containers = await request<ContainerRecord[]>(tx.objectStore('containers').getAll());
  check(containers.filter(c => c.kind === 'folder').length + copied.containers.filter(c => c.kind === 'folder').length <= 256 && containers.filter(c => c.kind === 'notebook').length + copied.containers.filter(c => c.kind === 'notebook').length <= 64, 'LIBRARY_LIMIT'); validateTree([...containers, ...copied.containers]);
  await capacity(tx, copied.templates.reduce((n, t) => n + t.sourceBytes.length, 0), copied.revisions.reduce((n, r) => n + stateSize(r.state), 0), copied.templates.reduce((n, t) => n + templateBytes(t), 0) + [...copied.instances, ...copied.containers, ...copied.revisions].reduce((n, x) => n + recordBytes(x), 0));
  for (const name of ['templates', 'instances', 'containers', 'revisions'] as const) for (const record of copied[name]) tx.objectStore(name).add(record);
}
