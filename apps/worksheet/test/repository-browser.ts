import { Repository, DATABASE_NAME } from '../src/repository.ts';
import { check, emptyState } from '../src/model.ts';
const source = '<input id="answer" type="text"><input id="check" type="checkbox"><button id="toggle" type="button" data-ws-action="toggle-checkbox" data-ws-target="check">Toggle</button>';
const results: { name: string; result: string; elapsedMs: number; error?: string }[] = [];
const same = (a: unknown, b: unknown) => check(JSON.stringify(a) === JSON.stringify(b), 'ASSERT_EQUAL');
const fails = async (fn: () => Promise<unknown>, code: string) => { try { await fn(); } catch (error) { check(String(error).includes(code), 'WRONG_FAILURE:' + String(error)); return; } throw Error('EXPECTED_FAILURE:' + code); };
let repo: Repository;
async function reset() { repo?.close(); await new Promise<void>((resolve, reject) => { const r = indexedDB.deleteDatabase(DATABASE_NAME); r.onsuccess = () => resolve(); r.onerror = () => reject(r.error); r.onblocked = () => reject(Error('RESET_BLOCKED')); }); repo = await Repository.open(); }
async function run(name: string, work: () => Promise<void>) { const start = performance.now(); try { await reset(); await work(); results.push({ name, result: 'pass', elapsedMs: performance.now() - start }); } catch (error) { results.push({ name, result: 'fail', elapsedMs: performance.now() - start, error: String(error) }); } }
async function main() {
  await run('native IDB commit, CAS, stale delete and metadata conflict', async () => {
    const id = await repo.create(new File([source], 'A.html'), null), opened = await repo.read(id), next = emptyState(opened.template.adapterManifest); next.fields[0].value = 'confirmed';
    const other = await Repository.open();
    try {
      await repo.commit(id, opened.template.id, 0, next, opened.template.adapterManifest, new AbortController().signal);
      await fails(() => other.commit(id, opened.template.id, 0, next, opened.template.adapterManifest, new AbortController().signal), 'CONFLICT');
      await fails(() => other.deleteWorksheet(id, 0, 0), 'CONFLICT');
      await other.editWorksheet(id, 0, { title: 'Renamed' }); await fails(() => repo.editWorksheet(id, 0, { title: 'stale' }), 'CONFLICT');
      const saved = await repo.read(id); same(saved.revision.state, next); check(saved.instance.title === 'Renamed' && saved.instance.headRevision === 1);
    } finally { other.close(); }
    repo.close(); repo = await Repository.open(); same((await repo.read(id)).revision.state, next);
  });
  await run('native quota exception and aborted transaction preserve committed head and usage', async () => {
    const id = await repo.create(new File([source], 'A.html'), null), opened = await repo.read(id), next = emptyState(opened.template.adapterManifest); next.fields[0].value = 'must not commit';
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (...args: Parameters<IDBObjectStore['add']>) { if (this.name === 'revisions') throw new DOMException('Synthetic quota', 'QuotaExceededError'); return Reflect.apply(add, this, args); };
    try { await fails(() => repo.commit(id, opened.template.id, 0, next, opened.template.adapterManifest, new AbortController().signal), 'QuotaExceededError'); }
    finally { IDBObjectStore.prototype.add = add; }
    same((await repo.read(id)).revision.state, opened.revision.state);
    const controller = new AbortController(); controller.abort(); await fails(() => repo.commit(id, opened.template.id, 0, next, opened.template.adapterManifest, controller.signal), 'CANCELLED');
    await repo.commit(id, opened.template.id, 0, next, opened.template.adapterManifest, new AbortController().signal); same((await repo.read(id)).revision.state, next);
  });
  await run('35 import/delete cycles reclaim templates and backup accounting', async () => {
    for (let i = 0; i < 35; i++) { const id = await repo.create(new File([source], 'cycle.html'), null); await repo.deleteWorksheet(id, 0, 0); }
    const json = JSON.parse(await repo.exportBackup()); check(json.templates.length === 0 && json.instances.length === 0);
    await repo.create(new File([source], 'still usable.html'), null); check((await repo.list()).worksheets.length === 1);
  });
  await run('source capacity refuses the ninth import atomically and exports every admitted record', async () => {
    const wrapper = source + '<p></p>', large = source + '<p>' + 'q'.repeat(2 * 1024 * 1024 - wrapper.length) + '</p>';
    for (let i = 0; i < 8; i++) await repo.create(new File([large], `capacity-${i}.html`), null);
    await fails(() => repo.create(new File([source], 'overflow.html'), null), 'LIBRARY_BYTES_LIMIT');
    const json = await repo.exportBackup(), data = JSON.parse(json); check(data.templates.length === 8 && data.instances.length === 8 && new TextEncoder().encode(json).length <= 32 * 1024 * 1024);
    const first = (await repo.list()).worksheets[0]; await repo.deleteWorksheet(first.id, first.metadataRevision, first.headRevision); await repo.create(new File([source], 'capacity recovered.html'), null);
  });
  await run('backup merge remaps identities and malformed backup makes no partial writes', async () => {
    const folder = await repo.createContainer('notebook', 'Heft', null), id = await repo.create(new File([source], 'A.html'), folder), opened = await repo.read(id), next = emptyState(opened.template.adapterManifest); next.fields[0].value = 'Backup answer';
    await repo.commit(id, opened.template.id, 0, next, opened.template.adapterManifest, new AbortController().signal);
    const json = await repo.exportBackup(); await repo.importBackup(new File([json], 'backup.json'));
    const all = await repo.list(); check(all.worksheets.length === 2 && all.containers.length === 2); const copied = all.worksheets.find(x => x.id !== id)!;
    check(copied.templateVersionId !== opened.template.id && copied.containerId !== folder && copied.headRevision === 0); same((await repo.read(copied.id)).revision.state, next);
    const bad = JSON.parse(json); bad.revisions[0].stateHash = '0'.repeat(64); await fails(() => repo.importBackup(new File([JSON.stringify(bad)], 'bad.json')), 'STATE_HASH'); check((await repo.list()).worksheets.length === 2);
  });
  await run('chapter splits preserve order, reject stale membership, roll back and survive backup', async () => {
    const folder = await repo.createContainer('folder', 'Mathe', null);
    const book = await repo.createContainer('notebook', 'Klasse 8', folder);
    const last = await repo.createContainer('folder', 'Ende', book);
    const add = (name: string) => repo.create(new File([source], name + '.html'), book);
    const first = await add('A');
    const beforeAdd = await repo.list();
    const second = await add('B');
    await fails(() => repo.splitChapter('Stale', book, first, beforeAdd), 'SECTION_CHANGED');
    const beforeMove = await repo.list();
    await repo.editWorksheet(second, 0, { containerId: last });
    await fails(() => repo.splitChapter('Stale', book, first, beforeMove), 'SECTION_CHANGED');
    await repo.editWorksheet(second, 1, { containerId: book });
    const snapshot = await repo.list();
    const start = await repo.splitChapter('Start', book, first, snapshot);
    await fails(() => repo.splitChapter('Stale', book, first, snapshot), 'SECTION_CHANGED');
    const mid = await repo.splitChapter('Mitte', start, second, await repo.list());
    const all = await repo.list();
    same(all.containers.filter(c => c.parentId === book).sort((a,b) => a.chapterOrder! - b.chapterOrder!).map(c => c.id), [start, mid, last]);
    same((await repo.read(first)).instance.containerId, start);
    same((await repo.read(second)).instance.containerId, mid);
    const json = await repo.exportBackup();
    const bad = JSON.parse(json); bad.containers.find((c: any) => c.id === start).chapterOrder = -1;
    await fails(() => repo.importBackup(new File([JSON.stringify(bad)], 'bad.json')), 'INVALID_DATA');
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args: Parameters<typeof put>) {
      if (this.name === 'instances') throw new DOMException('Synthetic quota', 'QuotaExceededError');
      return Reflect.apply(put, this, args);
    };
    try { await fails(() => repo.splitChapter('Abort', start, first, all), 'QuotaExceededError'); }
    finally { IDBObjectStore.prototype.put = put; }
    same(await repo.list(), all);
    await repo.importBackup(new File([json], 'backup.json'));
    const restored = await repo.list();
    same(restored.containers.filter(c => c.title === 'Mitte').map(c => c.chapterOrder), [1,1]);
    for (const w of restored.worksheets.filter(w => w.title === 'B')) same(restored.containers.find(c => c.id === w.containerId)?.title, 'Mitte');
  });
  const yes = async () => true;
  const fixture = (name: string) => new File([source], name + '.html');
  const save = async (id: string, value: string) => {
    const { template } = await repo.read(id);
    const state = emptyState(template.adapterManifest); state.fields[0].value = value;
    await repo.commit(id, template.id, 0, state, template.adapterManifest, new AbortController().signal);
  };
  await run('book distribution skips editions, retains renamed work and restores teacher and student IDs', async () => {
    const book = await repo.createContainer('notebook','Mathe',null,'3-6');
    const chapter = await repo.createContainer('folder','Start',book);
    const first = await repo.create(fixture('A'), chapter);
    await repo.create(fixture('Unrelated'), null);
    await save(first, 'teacher answer');
    const v1 = await repo.exportBook(book);
    const raw = JSON.parse(await v1.text());
    same(raw.pages.length, 1); check(!JSON.stringify(raw).includes('teacher answer') && !raw.revisions);
    same(await repo.importBook(v1, yes), book);
    const backup = new File([await repo.exportBackup()], 'backup.json');
    await reset(); await repo.importBackup(backup);
    const teacher = (await repo.list()).containers.find(c => c.kind === 'notebook')!;
    same(JSON.parse(await (await repo.exportBook(teacher.id)).text()), raw);
    const start = (await repo.list()).containers.find(c => c.title === 'Start')!;
    await repo.create(fixture('B'), start.id);
    const v2 = await repo.exportBook(teacher.id);
    await repo.editContainer(teacher.id, 0, {title:'Mathe neu'});
    const next = await repo.createContainer('folder','Kreis',teacher.id);
    await repo.create(fixture('C'), next);
    const v3 = await repo.exportBook(teacher.id);
    await reset();
    const unrelated = await repo.createContainer('notebook','Mathe',null);
    const student = await repo.importBook(v1,yes);
    check(student && student !== unrelated && student !== book);
    const original = (await repo.list()).worksheets[0];
    check((await repo.read(original.id)).revision.state.fields[0].value === '');
    await save(original.id, 'student answer');
    await repo.editContainer(student,0,{title:'Mein Heft', cover:'7-7'});
    await repo.editWorksheet(original.id,0,{title:'Meine Seite',containerId:student});
    const before = await repo.read(original.id);
    const changed = JSON.parse(await v3.text());
    changed.sources[0].data = btoa('<p>changed</p>' + source);
    const update = new File([JSON.stringify(changed)],'renamed.heft');
    await repo.importBook(update,async info => {
      same(info,{title:'Mein Heft',existing:true,chapters:['Kreis'],pages:['B','C'],skipped:1}); return true;
    });
    const data = await repo.list();
    same(data.worksheets.length,3); same(data.containers.length,4);
    same(data.containers.find(c => c.id === student)?.cover,'7-7');
    same(JSON.parse(await repo.exportBackup()).templates.length,1);
    await repo.importBook(v2,yes); await repo.importBook(v3,yes); await repo.importBook(update,yes);
    same(await repo.list(), data);
    const after = await repo.read(original.id);
    same(after.instance, before.instance); same(after.revision,before.revision); same(after.template,before.template);
    const copy = new File([await repo.exportBackup()],'student.json');
    await reset(); await repo.importBackup(copy);
    const restored = await repo.list(); await repo.importBook(v3,yes); same(await repo.list(), restored);
    await repo.importBackup(copy);
    const double = await repo.list(); await fails(()=>repo.importBook(v3,yes),'BOOK_AMBIGUOUS');
    same(await repo.list(),double);
  });
  await run('book imports reject invalid, concurrent, cancelled and over-capacity writes atomically', async () => {
    const book = await repo.createContainer('notebook','Test',null);
    await repo.create(fixture('A'),book);
    const file = await repo.exportBook(book);
    await reset();
    const blank = await repo.list();
    await repo.importBook(file,async()=>false); same(await repo.list(),blank);
    const data = JSON.parse(await file.text());
    data.pages.push(data.pages[0]);
    await fails(()=>repo.importBook(new File([JSON.stringify(data)],'bad.heft'),yes),'BOOK_INVALID');
    data.pages.pop(); data.sources[0].data = btoa('<iframe src="https://invalid.invalid"></iframe>');
    await fails(()=>repo.importBook(new File([JSON.stringify(data)],'bad.heft'),yes),'BOOK_INVALID');
    same(await repo.list(),blank);
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (...args: Parameters<typeof add>) {
      if (this.name === 'revisions') throw new DOMException('Synthetic quota','QuotaExceededError');
      return Reflect.apply(add,this,args);
    };
    try { await fails(()=>repo.importBook(file,yes),'QuotaExceededError'); }
    finally { IDBObjectStore.prototype.add = add; }
    same(await repo.list(),blank);
    const other = await Repository.open();
    try {
      await fails(()=>repo.importBook(file,async()=>{ await other.importBook(file,yes); return true; }),'SECTION_CHANGED');
      same((await repo.list()).worksheets.length,1);
    } finally { other.close(); }
    await reset();
    for(let i=0;i<32;i++) await repo.create(new File(['<p>' + i + '</p>' + source], 'Full.html'), null);
    const full = await repo.list(); await fails(()=>repo.importBook(file,yes),'LIBRARY_LIMIT');
    same(await repo.list(),full);
  });
  repo?.close(); (globalThis as any).repositoryTestResult = results;
}
void main().catch(error => { repo?.close(); (globalThis as any).repositoryTestResult = [...results, { name: 'harness', result: 'fail', error: String(error) }]; });
