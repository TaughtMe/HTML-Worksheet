// This example takes the same isolated import and storage path as user files.
export const workbook = `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><title>Kreis-Heft</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#e8e8e4;color:#163347;font:18px/1.45 system-ui}
main{max-width:980px;margin:auto}section{background:#fffef9;padding:clamp(20px,4vw,48px);border-left:8px solid #185f60;border-radius:4px;box-shadow:0 6px 20px #21354918}
header,footer{display:flex;justify-content:space-between;align-items:center;gap:12px;color:#186769;font:bold 14px/1.4 system-ui;letter-spacing:.04em}
header{border-bottom:2px solid #184f5a;padding-bottom:12px}h1{font:700 clamp(28px,4vw,42px)/1.13 Georgia,serif;margin:26px 0 12px}
p{margin:12px 0}.spread{display:grid;grid-template-columns:38% 1fr;gap:5%;align-items:center}
figure{margin:12px 0;background-color:#f0f7f5;background-image:linear-gradient(#21626610 1px,transparent 1px),linear-gradient(90deg,#21626610 1px,transparent 1px);background-size:18px 18px;border-radius:12px;padding:12px}
svg{display:block;width:100%;max-height:245px}figcaption{text-align:center;font-size:15px}label{display:block;font-weight:650;margin-bottom:12px}
input,textarea,button{font:inherit;color:inherit}input{width:7em;padding:8px 10px;background:#fff;border:1px solid #97adaf;border-bottom:2px solid #186769}
button{border:0;border-radius:8px;background:#185f60;color:white;padding:11px 20px;cursor:pointer;margin:8px 0}
output{display:block;margin:10px 0;color:#884514;min-height:3em;font-size:16px}
.done output{color:#176348}footer{margin-top:22px;border-top:1px solid #b2c7c4;padding-top:14px;letter-spacing:0}
textarea{width:100%;min-height:110px;line-height:32px;background:repeating-linear-gradient(transparent 0 31px,#bbcfd3 31px 32px);border:0;padding:0 4px}
aside{background:#f9edcf;padding:12px 18px;border-radius:8px;margin:12px 0}summary{cursor:pointer;color:#175a60}details{margin:14px 0}
@media(max-width:620px){.spread{display:block}svg{max-height:150px}body{font-size:16px}header{font-size:12px}}
</style></head><body><main>
<section data-worksheet-page data-worksheet-locked>
<header><span>MATHEMATIK · KREISE</span><span>01 / 03</span></header>
<h1>Ein Rad für den Schulweg</h1>
<p>Wie weit fährt dein Fahrrad bei einer Radumdrehung? Bestimme zuerst den Radius des Rades.</p>
<div class="spread"><figure>
<svg viewBox="0 0 260 230" role="img" aria-label="Rad mit einem Durchmesser von 70 Zentimetern">
<circle cx="130" cy="115" r="104" fill="#fffffa" stroke="#1b3747" stroke-width="9"/>
<path d="M130 14V216M58 43L202 187M58 187L202 43" stroke="#b1c6c7" stroke-width="3"/>
<path d="M29 115H231" stroke="#c15d2f" stroke-width="4"/><circle cx="130" cy="115" r="7" fill="#185f60"/>
<text x="130" y="95" text-anchor="middle" fill="#813d1e" font-size="18" font-weight="bold">d = 70 cm</text></svg>
<figcaption>Der Durchmesser verläuft durch die Mitte.</figcaption></figure>
<div><label for="radius">1 · Wie groß ist der Radius?</label>
<input id="radius" inputmode="decimal" autocomplete="off"> cm
<details id="tipp1"><summary>Tipp anzeigen</summary>Vom Mittelpunkt bis zum Rand ist es halb so weit wie von Rand zu Rand.</details>
<button type="button">Prüfen</button><output role="status">Löse die Aufgabe, um Seite 2 freizuschalten.</output></div></div>
<footer><span>Grundlagen</span><span>Radius und Durchmesser</span></footer></section>
<section data-worksheet-page data-worksheet-locked>
<header><span>MATHEMATIK · KREISE</span><span>02 / 03</span></header>
<h1>Eine Umdrehung</h1>
<p>Rolle das Rad einmal ab. Der Weg auf dem Boden entspricht seinem Umfang.</p>
<aside>Rechne mit π ≈ 3,14 und dem Durchmesser von 70 cm.</aside>
<div class="spread"><figure><svg viewBox="0 0 280 150" role="img" aria-label="Ein Rad rollt vom Start bis zum Ziel">
<g fill="none" stroke="#185f60" stroke-width="4"><circle cx="47" cy="60" r="42"/><circle cx="233" cy="60" r="42" stroke-dasharray="6 5"/><path d="M47 60V102M233 60V102M106 60H174L162 48M174 60L162 72"/></g>
<path d="M47 103H233" stroke="#bb5928" stroke-width="5"/><text x="25" y="132">Start</text><text x="214" y="132">Ziel</text></svg><figcaption>Skizze · nicht maßstabsgetreu</figcaption></figure>
<div><label for="umfang">2 · Wie weit rollt das Rad?</label>
<input id="umfang" inputmode="decimal" autocomplete="off"> cm
<details id="tipp2"><summary>Tipp anzeigen</summary>U = 2 · π · r oder U = π · d</details>
<button type="button">Prüfen</button><output role="status">Prüfe dein Ergebnis, um weiterzublättern.</output></div></div>
<footer><span>Anwenden</span><span>Umfang</span></footer></section>
<section data-worksheet-page><header><span>MATHEMATIK · KREISE</span><span>03 / 03</span></header>
<h1>Dein Ergebnis</h1>
<aside id="result"></aside>
<label for="grund">3 · Ein zweites Rad hat den doppelten Durchmesser. Was ändert sich am Weg pro Umdrehung? Begründe.</label>
<textarea id="grund" placeholder="Ich vermute …, weil …"></textarea>
<details id="vergleich"><summary>Mit der Musterlösung vergleichen</summary>Der Weg verdoppelt sich auf 439,6 cm. In U = π · d verdoppelt sich d, während π gleich bleibt.</details>
<footer><span>Reflexion</span><span>Abschluss</span></footer>
<p>Dein Stand wird lokal gespeichert. Prüfe oben den Speicherstatus. Für die Abgabe kannst du über das Menü „PDF teilen“ wählen oder die PDF herunterladen.</p>
</section></main>
<script>
const pages = Array.from(document.querySelectorAll('section'));
const solved = [35,219.8];
const saved = solved.map((n,i)=>localStorage.getItem('ok'+i)===String(n));
function render(){
  const first = saved.indexOf(false);
  pages.forEach((s,i)=>s.toggleAttribute('data-worksheet-start',i===(first<0?2:first)));
  document.getElementById('result').textContent=first<0?'Beide Rechnungen stimmen. Radius 35 cm · Umfang 219,8 cm.':'Schließe zuerst beide Rechnungen ab.';
}
solved.forEach((n,i)=>{
  const s=pages[i], field=s.querySelector('input'), note=s.querySelector('output');
  function mark(ok){
    saved[i]=ok;
    s.toggleAttribute('data-worksheet-locked',!ok);
    s.classList.toggle('done',ok);
    if(ok) note.textContent=(i?'Richtig! 70 · 3,14 = 219,8 cm.':'Richtig! 70 : 2 = 35 cm.')+' Blättere jetzt nach links zur nächsten Seite.';
    render();
  }
  if(saved[i]) {field.value=String(n).replace('.',',');mark(true)}
  field.addEventListener('input',()=>{
    if(saved[i]){localStorage.removeItem('ok'+i);mark(false)}
    note.textContent='Prüfe deine Eingabe.';
  });
  s.querySelector('button').addEventListener('click',()=>{
    const raw=field.value.trim().replace(',','.');
    if(!raw||!Number.isFinite(Number(raw))){note.textContent='Gib eine Zahl in Zentimetern ein.';return}
    if(Number(raw)===n){localStorage.setItem('ok'+i,String(n));mark(true)}
    else note.textContent=i?'Prüfe, ob du den Durchmesser mit 3,14 multipliziert hast.':'Der Radius reicht nur bis zur Mitte. Halbiere den Durchmesser.';
  });
});
render();
</script></body></html>`;
