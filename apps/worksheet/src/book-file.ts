import { exact } from '../../security-lab/src/contract.ts';
import { base64, check, emptyState, imported, initialInstance, initialRevision, title, unbase64, uuid, validId, validateInstance, validateTree } from './model.ts';
import type { ContainerRecord, InstanceRecord, Records, TemplateRecord } from './model.ts';
import type { BookPreview } from '../types.ts';
import { chapterOrder, chronological, notebookOf } from './structure.ts';

type Library = { containers: ContainerRecord[]; worksheets: InstanceRecord[] };
const fileLimit = 32 * 1024 * 1024;
function identity(record: ContainerRecord | InstanceRecord, book: string) {
  return record.origin?.book === book ? record.origin.item : record.id;
}

// Whitelist the published fields. No revision, saved state or other book enters this file.
export function bookFile(bookId: string, data: Library, templates: TemplateRecord[]) {
  validateTree(data.containers);
  const root = data.containers.find(c => c.id === bookId);
  check(root?.kind === 'notebook', 'NOT_FOUND');
  const id = root.origin?.book ?? root.id;
  const chapters: {id:string; parent:string; title:string}[] = [];
  const pages: {id:string; parent:string; title:string; source:number}[] = [];
  const sources: {encoding:string; data:string}[] = [];
  const indices = new Map<string, number>();
  const seen = new Set([id]);
  function visit(section: ContainerRecord) {
    const parent = identity(section, id);
    for (const w of data.worksheets.filter(w => w.containerId === section.id).sort(chronological)) {
      validateInstance(w);
      const item = identity(w, id);
      check(!seen.has(item), 'BOOK_AMBIGUOUS'); seen.add(item);
      let source = indices.get(w.templateVersionId);
      if (source === undefined) {
        const t = templates.find(t => t.id === w.templateVersionId);
        check(t, 'MISSING_TEMPLATE');
        source = sources.length; indices.set(t.id, source);
        sources.push({ encoding: 'base64', data: base64(t.sourceBytes) });
      }
      pages.push({ id: item, parent, title: w.title, source });
    }
    for (const c of data.containers.filter(c => c.kind === 'folder' && c.parentId === section.id).sort(chapterOrder)) {
      const item = identity(c, id);
      check(!seen.has(item), 'BOOK_AMBIGUOUS'); seen.add(item);
      chapters.push({ id: item, parent, title: c.title }); visit(c);
    }
  }
  visit(root);
  const text = JSON.stringify({ format: 'html-worksheet-book', version: 1, id, title: root.title,
    cover: root.cover ?? '0-0', chapters, pages, sources });
  const name = root.title.replace(/[^\p{L}\p{N}_-]+/gu, '-').slice(0, 80);
  const file = new File([text], name + '.heft', { type: 'application/octet-stream' });
  check(file.size <= fileLimit, 'BOOK_SIZE');
  return file;
}

// All expensive parsing, fresh local IDs and initial answer hashes precede any write.
export async function readBook(file: File) {
  check(file.size > 0 && file.size <= fileLimit, 'BOOK_SIZE');
  const input = await file.arrayBuffer();
  check(input.byteLength === file.size);
  const pkg: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(input));
  check(exact(pkg, ['format','version','id','title','cover','chapters','pages','sources'])
    && pkg.format === 'html-worksheet-book' && pkg.version === 1 && validId(pkg.id)
    && Array.isArray(pkg.chapters) && pkg.chapters.length <= 256
    && Array.isArray(pkg.pages) && pkg.pages.length <= 256
    && Array.isArray(pkg.sources) && pkg.sources.length <= 32);
  const book = pkg.id;
  const seen = new Set([book]), parents = new Set([book]);
  const data: Records = { containers: [], instances: [], templates: [], revisions: [] };
  let clock = Date.now();
  function section(item: string, label: string, parentId: string | null): ContainerRecord {
    const time = new Date(clock++).toISOString();
    return { id: uuid(), origin: { book, item }, kind: parentId ? 'folder' : 'notebook',
      schemaVersion: 1, title: title(label), parentId, createdAt: time, updatedAt: time, metadataRevision: 0 };
  }
  const root = section(book, pkg.title, null);
  root.cover = pkg.cover;
  data.containers.push(root);
  const local = new Map([[book, root.id]]);
  for (const c of pkg.chapters) {
    check(exact(c, ['id','title','parent']) && validId(c.id) && !seen.has(c.id) && parents.has(c.parent));
    const chapter = section(c.id, c.title, local.get(c.parent)!);
    seen.add(c.id); parents.add(c.id); local.set(c.id, chapter.id); data.containers.push(chapter);
  }
  validateTree(data.containers);
  let size = 0;
  for (const source of pkg.sources) {
    const bytes = unbase64(source);
    size += bytes.length; check(size <= 16 * 1024 * 1024, 'BOOK_SIZE');
    const { template } = await imported(new File([new Uint8Array(bytes).buffer], 'Blatt.html', { type: 'text/html' }));
    data.templates.push(template);
  }
  const used = new Set<number>();
  for (const p of pkg.pages) {
    check(exact(p, ['id','title','parent','source']) && validId(p.id) && !seen.has(p.id)
      && parents.has(p.parent) && Number.isInteger(p.source) && p.source >= 0 && p.source < data.templates.length);
    seen.add(p.id); used.add(p.source);
    const t = data.templates[p.source];
    const page = initialInstance(t, local.get(p.parent)!);
    page.origin = { book, item: p.id }; page.title = title(p.title);
    page.createdAt = page.updatedAt = new Date(clock++).toISOString();
    validateInstance(page);
    data.instances.push(page);
    data.revisions.push(await initialRevision(page.id, emptyState(t.adapterManifest), t.adapterId));
  }
  check(used.size === data.templates.length);
  return data;
}

export function additions(pkg: Records, library: Library) {
  validateTree(library.containers); library.worksheets.forEach(validateInstance);
  const root = pkg.containers[0], book = root.origin!.book;
  const matches = library.containers.filter(c => c.kind === 'notebook' && identity(c, book) === book);
  check(matches.length <= 1, 'BOOK_AMBIGUOUS');
  const existing = matches[0];
  const target = existing ?? root;
  const info: BookPreview = { title: target.title, existing: !!existing, chapters: [], pages: [], skipped: 0 };
  const containers = existing ? [] : [root];
  const instances: InstanceRecord[] = [];
  const local = new Map([[root.id, target.id]]);
  const known = new Map<string, ContainerRecord | InstanceRecord>();
  for (const record of [...library.containers, ...library.worksheets]) {
    const parent = 'kind' in record ? record.parentId : record.containerId;
    if (record.origin?.book !== book && !(existing && notebookOf(library.containers, parent)?.id === existing.id)) continue;
    const key = identity(record, book);
    check(!known.has(key), 'BOOK_AMBIGUOUS'); known.set(key, record);
  }
  for (const c of pkg.containers.slice(1)) {
    const old = known.get(c.origin!.item);
    if (old) {
      check('kind' in old && old.kind === 'folder' && notebookOf(library.containers, old.id)?.id === target.id, 'BOOK_AMBIGUOUS');
      local.set(c.id, old.id);
    } else {
      local.set(c.id, c.id); info.chapters.push(c.title);
      containers.push({ ...c, parentId: local.get(c.parentId!)! });
    }
  }
  for (const p of pkg.instances) {
    const old = known.get(p.origin!.item);
    if (old) { check(!('kind' in old), 'BOOK_AMBIGUOUS'); info.skipped++; continue; }
    info.pages.push(p.title);
    instances.push({ ...p, containerId: local.get(p.containerId!)! });
  }
  const ids = new Set(instances.map(p => p.id));
  const sources = new Set(instances.map(p => p.templateVersionId));
  const records = { containers, instances, templates: pkg.templates.filter(t => sources.has(t.id)),
    revisions: pkg.revisions.filter(r => ids.has(r.instanceId)) };
  const signature = JSON.stringify([target.id, info, containers, instances, [...local]]);
  return { info, target: target.id, records, signature };
}
