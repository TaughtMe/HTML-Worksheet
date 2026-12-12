export function promptFor(topic: string, level: string, goal: string, choices: string[]) {
  return `Erstelle ein interaktives Arbeitsblatt für „Meine Arbeitsblätter“ auf Deutsch.
Thema: ${topic.trim() || '[Fach und Thema]'}
Lerngruppe: ${level.trim() || '[Schulart und Jahrgangsstufe]'}
Lernziel: ${goal.trim() || '[Was sollen die Lernenden am Ende können?]'}
${choices.length ? 'Gewünschte Elemente: ' + choices.join(', ') + '.' : 'Wähle passende Aufgabenformate.'}
Frage fehlende Angaben zuerst gebündelt ab. Verwende keine persönlichen Daten.

Didaktik und Bedienung
• Beginne mit einem verständlichen Ziel und einem kurzen Beispiel. Führe von einfachen Aufgaben zu einer Anwendung im Alltag. Gib bei Fehlern konkrete Tipps und ermögliche einen neuen Versuch. Beende das Blatt mit einer kurzen Reflexion.
• Gestalte es für iPad und Tastatur, im Hoch- und Querformat ohne horizontales Scrollen. Verwende gut lesbare Kontraste, beschriftete Felder, große Schaltflächen (mindestens 44 px) und eine Tipp-Alternative zu jeder Ziehbewegung. Nutze Farbe nie als einziges Signal.
• Prüfe Lösungen, Einheiten, Dezimalkomma, Rundungen und leere Eingaben. Bewerte freie Antworten nur mit nachvollziehbaren Kriterien.

Seitenaufbau
• Gliedere längere Blätter in einzelne Seiten. Verwende pro Seite ein direkt benachbartes <section data-worksheet-page> im selben main. Jede Seite soll als Ganzes gut lesbar sein. Halte Aufgaben, Eingaben und zugehörige Rückmeldung zusammen.
• Gestalte jede Seite wie eine Heftseite mit Kapitel, kurzer Überschrift, anschaulichem Material, Platz für die eigene Lösung und direkter Rückmeldung. Verwende kurze Aufgabenblöcke und keine langen Listen untereinander. Nutze das Querformat für zwei Spalten. Vermeide starre Höhen und eigene Scrollbereiche.
• Für einen geführten Lernweg setze data-worksheet-locked auf die jeweilige Seite, bis die vereinbarte Bedingung erfüllt ist. Zeige den Lernenden die Bedingung, eine Prüfen-Schaltfläche und gestufte Hilfen. Entferne das Attribut bei Erfolg. Setze beim Laden anhand des lokal gespeicherten Fortschritts auf der ersten offenen Seite data-worksheet-start. Lass die letzte Seite frei und gib dort einen Hinweis zum lokalen Speichern und freiwilligen PDF-Teilen über die App.
• Lass alle Seiten im HTML sichtbar. Die App übernimmt das Blättern. Verwende eindeutige Feldnamen über alle Seiten hinweg und data-no-swipe auf eigenen Wisch- oder Zeichenflächen.

Technische Regeln
• Liefere genau eine vollständige UTF-8-Datei mit der Endung .html, maximal 2 MiB. Nutze <!doctype html>, lang="de", Zeichensatz, Viewport, Titel, CSS in <style> und klassisches JavaScript in <script> am Ende des body. Keine weiteren Dateien. Wenn kein Download möglich ist, gib den vollständigen Quelltext in einem einzigen HTML-Codeblock aus.
• Alles muss offline funktionieren. Nutze Systemschriften, direkt eingebettetes SVG, Canvas, MathML oder kleine Bilder als <img src="data:image/png;base64,…"> (auch JPEG, GIF, WebP). Keine externen URLs, Bibliotheken, link-Tags, CSS-url(), @import, Module, API-Aufrufe, Frames, Plugins, Worker, eval, eigenen Nonces oder meta http-equiv.
• Nutze addEventListener statt onclick und anderer on…-Attribute. Buttons benötigen type="button". Keine Navigation, Formularübermittlung, Pop-ups, Downloads, Druck-, Kamera- oder Zwischenablagefunktionen im Blatt. Keine Zugriffe auf parent oder top. Setze Nutzereingaben nur als Text ein.
• Vergib eindeutige, dauerhafte IDs für input, textarea, select, details und reine Textbereiche mit contenteditable="plaintext-only". Die App stellt diese Felder wieder her. Keine Passwort- oder Dateifelder. Verwende für Freitext bevorzugt textarea.
• Speichere eigene Zustände (Zuordnungen, Punktestand, Positionen, Zeichnungen) kompakt als JSON in localStorage. Lies sie beim Start defensiv ein und baue die Ansicht daraus neu auf. Keine Bildpixel speichern. Keine zufällige Neusortierung beim Wiederöffnen. Vermeide konkurrierende Datenquellen. Bei Zurücksetzen auch die Felder und die gespeicherten Werte zurücksetzen.
• Speichere nur bei tatsächlichen Änderungen, niemals laufend pro Animationsbild. Gesamtzustand mit Formularwerten und Bericht unter 128 KiB halten. Für den PDF-Textbericht wichtige Ergebnisse und Diagrammwerte als sichtbaren Text ausgeben. Die App übernimmt Speichern und PDF-Export.
• Kontrolliere vor der Ausgabe Aufgaben, Lösungswege, alle Schaltflächen, Touch-Bedienung sowie das Wiederherstellen. Kennzeichne nicht ausgeführte Tests ehrlich.`;
}

export const example = `<!doctype html><html lang="de"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Prozentlabor</title>
<style>
*{box-sizing:border-box}body{max-width:680px;margin:auto;padding:5%;color:#183e39;font:17px/1.5 system-ui;background:#f5f8f3}
h1{line-height:1.15;margin:8px 0}small{font-weight:bold;letter-spacing:.1em}section{padding:18px;border:1px solid #cddcd1;border-radius:20px;background:white}
figure{margin:0;display:flex;align-items:center;justify-content:space-evenly;gap:12px}
svg,canvas{width:42%;max-width:180px;height:auto}output{display:block;font-size:1.35rem;font-weight:bold;text-align:center}
input{width:100%;height:44px;accent-color:#147363}button{background:#15584c;color:white;border:0;border-radius:12px;padding:12px 20px;font:inherit}
summary{cursor:pointer;padding:12px 0;font-weight:bold}#note{background:white;border:1px solid #78968a;border-radius:12px;padding:12px;min-height:88px;white-space:pre-wrap;overflow-wrap:anywhere}
</style></head><body>
<small>MATHEMATIK · PROZENTE</small><h1>Wie viel ist drei Viertel?</h1>
<p>Ein Kreis und 100 Kästchen zeigen denselben Anteil. Stelle mit dem Regler drei Viertel ein.</p>
<section><figure><svg viewBox="0 0 120 120" aria-label="Kreisanteil" role="img">
<circle cx="60" cy="60" r="48" stroke="#e5eee7" stroke-width="21" fill="none"/>
<circle id="ring" cx="60" cy="60" r="48" stroke="#147363" stroke-width="21" fill="none" transform="rotate(-90 60 60)"/></svg>
<canvas width="300" height="300" id="grid" aria-label="Hunderterfeld"></canvas></figure>
<output id="value" for="slider"></output><input id="slider" aria-label="Anteil in Prozent" type="range" min="0" max="100" step="5" value="25">
<button type="button" id="check">Prüfen</button><p id="feedback" role="status"></p>
<details id="tip"><summary>Tipp anzeigen</summary>Ein Viertel von 100 sind 25. Wie viel sind drei solcher Gruppen?</details></section>
<p id="question">Woran erkennst du drei Viertel im Hunderterfeld?</p>
<div id="note" role="textbox" aria-multiline="true" aria-labelledby="question" contenteditable="plaintext-only"></div>
<script>
const byId=id=>document.getElementById(id);
const slider=byId('slider'), ctx=byId('grid').getContext('2d');
slider.value=localStorage.getItem('percent') || '25';
function draw(){
 const n=Number(slider.value), length=96*Math.PI;
 byId('value').textContent=n+' % · '+n+' von 100';
 byId('ring').setAttribute('stroke-dasharray',n*length/100+' '+length);
 for(let i=0;i<100;i++){ctx.fillStyle=i<n?'#147363':'#e5eee7';ctx.fillRect(i%10*30,Math.floor(i/10)*30,27,27)}
 byId('feedback').textContent='';
}
slider.addEventListener('input',()=>{draw();localStorage.setItem('percent',slider.value)});
byId('check').addEventListener('click',()=>{const n=Number(slider.value);byId('feedback').textContent=n===75?'Richtig! Drei Viertel sind 75 von 100.':n<75?'Noch zu wenig. Zähle drei Gruppen mit je 25 Kästchen.':'Zu viel. Ein Viertel soll frei bleiben.'});
draw();
</script></body></html>`;
