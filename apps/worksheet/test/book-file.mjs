import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';
import { startAppServer } from '../server.mjs';
import { importWorksheet } from './functional-ui.mjs';
import { addBook } from './controls.mjs';
import { readFile } from 'node:fs/promises';

const host = await startAppServer(0);
try {
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch({executablePath:engine === chromium ? process.env.CHROMIUM_PATH : undefined});
    try {
      const teacher = await browser.newPage({viewport:{width:1024,height:820}});
      const pupil = await browser.newPage({viewport:{width:390,height:844}});
      const ready = p => p.locator('.storage-card[data-ready="true"]').waitFor();
      const btn = (p,name) => p.getByRole('button',{name,exact:true});
      const click = (p,name) => btn(p,name).click();
      const field = p => p.frameLocator('iframe').locator('#answer');
      const book = async p => {
        await p.getByRole('heading',{name:'Mathe',exact:true}).waitFor();
        assert.equal(await btn(p,'Einstellungen').count(),0);
        assert(await btn(p,'Aktionen für Mathe').isVisible());
      };
      const back = async p => {
        await p.locator('.back-link').click();
        await btn(p,'Heft importieren').waitFor();
        assert(await btn(p,'Einstellungen').isVisible());
      };
      const fits = async p => assert(await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
      for (const p of [teacher,pupil]) {
        p.setDefaultTimeout(10000); await p.goto(host.origin); await ready(p); await fits(p);
      }
      for (const p of [teacher,pupil]) {
        const footer = p.locator('footer.storage-card');
        assert.match(await footer.innerText(), /Betatest · Nur Beispieldaten/);
        for (const name of ['Impressum','Datenschutz']) {
          await footer.getByRole('link',{name,exact:true}).click();
          const info = p.getByRole('dialog',{name,exact:true});
          await info.waitFor();
          assert(await info.locator('a[href^="mailto:"]').isVisible());
          assert.equal(await info.getByText(/Cloudflare Pages/).isVisible(),name === 'Datenschutz');
          assert(await info.evaluate(el => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().bottom <= innerHeight));
          if (name === 'Impressum') await p.keyboard.press('Escape');
          else await info.getByRole('button',{name:'Schließen'}).click();
          await p.waitForURL(host.origin + '/');
          assert(!await info.isVisible());
        }
      }
      const publish = async () => {
        await click(teacher,'Aktionen für Mathe');
        const event = teacher.waitForEvent('download');
        await click(teacher,'Als .heft exportieren');
        const file = await event;
        assert.equal(file.suggestedFilename(),'Mathe.heft');
        const buffer = await readFile(await file.path());
        assert(!buffer.toString().includes('Lehrereingabe'));
        return {name:'Material.heft',mimeType:'application/octet-stream',buffer};
      };
      const add = async title => {
        await importWorksheet(teacher,{name:title+'.html',mimeType:'text/html',
          buffer:Buffer.from('<h1>'+title+'</h1><input id="answer"><script>document.title="Math"</script>')},'Seite hinzufügen');
        await field(teacher).fill('Lehrereingabe');
        await click(teacher,'Blatt schließen'); await book(teacher);
      };
      const preview = async file => {
        await importWorksheet(pupil,file,'Heft importieren');
        await pupil.locator('dialog.book-preview[open]').waitFor(); await fits(pupil);
      };
      await addBook(teacher,'Mathe'); await book(teacher); await add('Radius');
      const v1 = await publish();
      await preview(v1); await click(pupil,'Heft übernehmen'); await book(pupil);
      await click(pupil,'Öffnen'); await field(pupil).waitFor();
      assert.equal(await field(pupil).inputValue(),'');
      await field(pupil).fill('35 cm'); await click(pupil,'Blatt schließen'); await back(pupil);
      await add('Umfang');
      const v2 = await publish();
      await preview(v2);
      const dialog = pupil.locator('dialog.book-preview[open]');
      assert.match(await dialog.innerText(),/Umfang/); assert.doesNotMatch(await dialog.innerText(),/Radius/);
      await click(pupil,'Abbrechen'); await preview(v2); await click(pupil,'Heft ergänzen'); await book(pupil);
      assert.deepEqual(await pupil.locator('.card-title').allTextContents(),['Radius','Umfang']);
      await back(pupil); await preview(v2); assert.match(await dialog.innerText(),/Heft ist aktuell/);
      await click(pupil,'Heft öffnen'); await book(pupil);
      await pupil.locator('article.card').filter({hasText:'Radius'}).getByRole('button',{name:'Öffnen',exact:true}).click();
      await field(pupil).waitFor(); assert.equal(await field(pupil).inputValue(),'35 cm');
      console.log(engine.name(),'PASS isolated teacher/pupil, interactive .heft download, cancel, append, reimport and retained answer');
    } finally { await browser.close(); }
  }
} finally { host.server.closeAllConnections(); host.server.close(); }
