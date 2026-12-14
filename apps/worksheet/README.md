# Funktionaler Worksheet-MVP

Die App unterstützt `strict-v1` und den neuen eingeschränkten `interactive-v1`-Pfad für eigenständige HTML-Arbeitsblätter mit Inline-JavaScript. Zielplattform ist zunächst iPad/Safari. Den noch auszuführenden realen Gerätetest beschreibt der [iPad-Probelauf](../../docs/IPAD-PROBELAUF.md). Der bisherige Sicherheitslaborpfad bleibt separat unter `npm start` erhalten. Es gibt keine Konten oder CDN-Laufzeitabhängigkeiten. Sicherheits-/Gerätefreigaben sind weiterhin offen; vorerst nur Beispieldaten verwenden. Siehe [Status und Prüfumfang](../../docs/STATUS.md#entwicklungsstand) und [MVP-Inventur](../../docs/FUNCTIONAL-MVP-INVENTORY.md).

```sh
npm ci
npm run build:app
npm run start:app
```

Die App öffnet auf `http://127.0.0.1:4174`. Service Worker benötigen HTTPS oder localhost. Es gibt keine CDN-Abhängigkeit und kein Serverkonto. Für einen ersten Versuch eignet sich [demo-strict-fields.html](../../tests/fixtures/demo-strict-fields.html).

## Blattansicht

Beim Öffnen bleibt oben eine schmale Leiste. „Zurück“ führt wieder zur Heftansicht. Die App passt kurze Blätter und einzelne gekennzeichnete Seiten automatisch ins Fenster ein. Lange Inhalte bleiben scrollbar. Die automatische Erkennung orientiert sich am Platzbedarf und an genau einem Element mit `data-worksheet-page`, `.page`, `.a4` oder `.sheet`.

- Das Speichersymbol oben bestätigt den aktuellen Stand. Rot zeigt eine noch ausstehende Bestätigung, Grün die lokal gespeicherte letzte Eingabe. Bei einem Konflikt die angezeigte Fehlermeldung beachten und über die Arbeitskopie die eigene Eingabe retten.
- Unten rechts wechselt das Symbol zwischen Seitenbreite und ganzer Seite. Die Lupe vergrößert das Blatt und blendet Minus, Prozentzahl und Plus ein. Die Schritte haben den Faktor 1,25. Die Prozentzahl setzt die Ansicht zurück.
- Bei sehr langen oder breiten Dokumenten begrenzen 12,5 bis 300 Prozent und 4096 CSS-Pixel pro Frameachse den Zoom. Individuelle HTML-Layouts mit eigenen Scrollbereichen können weiterhin Scrollen erfordern.

### Mehrseitige HTML-Blätter

Die App erkennt beim Öffnen 2 bis 200 sichtbare Seitenelemente mit demselben direkten Elternelement. Am zuverlässigsten ist diese Struktur im interaktiven HTML-Blatt.

```html
<main>
  <section data-worksheet-page><h2>Entdecken</h2><input name="idee"></section>
  <section data-worksheet-page><h2>Üben</h2><input name="ergebnis"></section>
</main>
```

Auch die Klassen `.page`, `.a4`, `.sheet`, `.worksheet-page` und `.print-page` werden erkannt. Verschachtelte Marker ergeben keine zusätzlichen Seiten. Bei unmarkiertem Fließtext, versteckten Registern oder bloßen Druckumbrüchen ist keine automatische Aufteilung vorgesehen. Elemente außerhalb der Seiten bleiben sichtbar. Die Seitengrenzen gelten innerhalb einer Datei.

Alle Seiten einer Gruppe nutzen bei gleicher Fensterbreite einen gemeinsamen Maßstab. Die App berücksichtigt die höchste Seite und den gemeinsamen Kopf- und Fußbereich. Beim Blättern bleibt auch ein manuell gewählter Zoom erhalten. Zusätzliche Inhalte wie spätere Tipps können per Scrollen erreicht werden. Nach einem Breitenwechsel misst die App die Gruppe neu. Bei einem neuen Abschnitt oder einer anderen Datei kann sich der Maßstab ändern.

Auf freier Fläche nach links zur nächsten Seite wischen, nach rechts zurück. Als Alternative dienen die Pfeile neben der Seitenzahl. Eigene Gestenbereiche mit `data-no-swipe` markieren. Unter „Weitere Aktionen“ schaltet „Fortlaufend scrollen“ auf die Gesamtansicht, „Einzelseiten anzeigen“ zurück zur zuletzt gewählten Seite. Beim erneuten Öffnen startet das Blatt ohne eigene Startmarkierung auf Seite 1. Der PDF-Textbericht erfasst im Rahmen der bestehenden Größenlimits auch die vom Leser ausgeblendeten Seiten.

### Geführtes Arbeiten

Die Seiten und Freigaben sind fachunabhängig. Beispielsweise kann eine Englischaufgabe eine Auswahl auswerten, während ein Deutschblatt Platz für eine Begründung bietet. Die Bewertung legt die HTML-Datei fest. Die App wertet Freitext nicht selbst aus. Zwei einfache Beispiele für das HTML-Format sind im [Fächertest](test/subjects.mjs) enthalten.

Mit „Erstellen“ und „Kreis-Heft ausprobieren“ wird eine eigene lokale Arbeitskopie im ausgewählten Bereich angelegt. Radius und Umfang werden mit Rückmeldung geprüft. Die dritte Seite enthält eine offene Begründung und eine Musterlösung zum Selbstvergleich. Die App speichert die Antworten lokal im aktuellen Browserprofil. „PDF teilen“ ruft, wenn unterstützt, die Systemauswahl auf. Andernfalls lädt die App den Textbericht herunter. Eine automatische Abgabe erfolgt nicht. Für die spätere Bearbeitung ist die Sicherung vorgesehen.

- Die obere Navigation blättert innerhalb einer Datei. Bei mindestens zwei Dateien im Heft springt die untere Leiste zum vorherigen oder nächsten Arbeitsblatt in Kapitelreihenfolge. Der Wechsel wartet auf die lokale Speicherbestätigung.
- Ohne explizite Seiten erkennt die App Gruppen von 2 bis 200 sichtbaren `.tasks > .task` mit gemeinsamem Elternknoten. Das funktioniert auch beim Nachladen von Stationen. „Fortlaufend scrollen“ zeigt die gesamte Gruppe. In der Kreis-Werkstatt bleiben Aufgabenprüfung und Stufenwahl Teil der Originaldatei.
- Für geführte HTML-Blätter begrenzt das Attribut `data-worksheet-locked` das Blättern auf die erste gesperrte Seite einschließlich. Vorherige Seiten sind erreichbar. Solange eine Sperre besteht, ist die fortlaufende Ansicht deaktiviert. Das Blatt entfernt das Attribut bei Erfolg und setzt es bei Bedarf nach einer Korrektur neu. Das ist eine Lernhilfe und kein Prüfungsschutz.
- Beim Laden markiert `data-worksheet-start` die gewünschte Einstiegsseite. Sie wird höchstens bis zur ersten Sperre geöffnet. Das Blatt rekonstruiert beide Attribute über seine lokal gespeicherten Werte, wie im [Kreis-Heft](src/workbook.ts).

## Hefte und Kapitel

Das Zahnrad für die Einstellungen steht oben rechts in der Übersicht. Im geöffneten Heft findest du dort das Dreipunktmenü für das Heft. Über den Zurück-Pfeil gelangst du wieder zu den Einstellungen.

- **Alle Arbeitshefte** zeigt alle vorhandenen Hefte, auch die aus Ordnern. Die App hat keinen separaten Archivstatus für Hefte. Ein Ordner zeigt seine direkt zugeordneten Hefte. Auf schmalen Bildschirmen stehen Ordner und Navigation oben.
- **+ Arbeitsheft** legt im ausgewählten Ordner ein Heft an und öffnet es. Name, eine von acht Farben und eines von acht Designs lassen sich beim Anlegen und später über das Dreipunktmenü unter **Bearbeiten** wählen. Die Vorschau zeigt Einfarbig, Karo, Punkte, Wellen, Blätter, Bögen, Berge und Sternbilder in der gewählten Farbe. Vor dem Import einer Sicherung mit einem der vier neuen Motive auf anderen Geräten zuerst auf V.0.1.8 oder höher aktualisieren. Das Menü enthält auch **Verschieben** und **Löschen**. Bei Ordnern steht es neben der Überschrift des geöffneten Ordners.
- **Lose Seiten** erscheint bei Blättern außerhalb von Heften. Über das Dreipunktmenü lässt sich eine Seite in ein Heft oder Kapitel verschieben. Vorhandene Antworten bleiben dabei am Blatt.
- **Seite hinzufügen** importiert eine HTML-Datei in den jeweiligen Abschnitt. Seiten werden je Abschnitt nach Erstellungszeit sortiert. **Kapitel hinzufügen** beginnt am Heftende ein leeres Kapitel. **+ Kapitel** unmittelbar vor einer Seite trennt dort den Abschnitt. Alle folgenden Seiten dieses Abschnitts gehören zum neuen Kapitel. Die bisherigen Antworten werden dabei weder kopiert noch neu geschrieben.
- **Alle einklappen** lässt die Abschnittsüberschriften stehen. Auch der Bereich **Ohne Kapitel** ist einklappbar. Der Klappzustand gilt bis zum Neuladen der App.
- Vor der Umstellung angelegte Hefte und Ordner bleiben lesbar. Ordner innerhalb eines Hefts erscheinen als Kapitel. Beim Aufteilen speichert die App die Reihenfolge der Geschwisterkapitel im optionalen Feld `chapterOrder`. Unnummerierte Kapitel folgen chronologisch. Die neue App liest alte Sicherungen, ältere Versionen mit strenger Feldprüfung können neue Sicherungen mit `chapterOrder` ablehnen. Für einen Import mindestens V.0.1.2 verwenden. Sicherungsexport und -import stehen am unteren Rand.

## Heft verteilen und ergänzen

**Lehrkraft**

1. Das Heft anlegen oder ein vorhandenes Heft öffnen. Kapitel einrichten und HTML-Dateien als Seiten hinzufügen.
2. Im Dreipunktmenü des Hefts **Als .heft exportieren** wählen. Die Datei enthält dieses Heft mit Einband, Kapiteln und den HTML-Originalen. Gespeicherte Eingaben und Bearbeitungsstände gehören nicht zur Vorlage. Was schon im HTML selbst steht, bleibt enthalten, auch vorgegebene Werte und Lösungen.
3. Die Datei beispielsweise über den Klassenordner bereitstellen. Für eine Ergänzung im selben Heft weiterarbeiten, erneut exportieren und die aktuelle Datei bereitstellen. Der Dateiname darf sich ändern. Die App lädt nichts selbstständig hoch und ruft keine Aktualisierungen ab.

**Lernende**

1. In **Alle Arbeitshefte** auf **Heft importieren** tippen und die Datei auswählen. Nur Vorlagen aus bekannter Quelle öffnen. Die Kennungen bestätigen keine Urheberschaft.
2. Die Vorschau prüfen. **Heft übernehmen** legt die erste Kopie auf dem Gerät an. Beim nächsten Mal zeigt **Heft ergänzen** nur fehlende Kapitel und Blätter. Enthält die Datei nichts Neues, öffnet **Heft öffnen** den vorhandenen Stand.
3. Bei jeder Ausgabe genügt die neueste vollständige Datei. In der Zwischenzeit ausgelassene Blätter sind enthalten, sofern die Lehrkraft sie im Heft belassen hat.

**Was bleibt erhalten?**

Die Zuordnung erfolgt über feste Kennungen. Umbenannte Hefte bleiben erkennbar. Ein neu angelegtes gleichnamiges Heft erhält seine eigene Kennung. Vorhandene Blätter behalten Inhalt, Antworten, Status und Zuordnung. Neue Kapitel und Blätter kommen am Ende des jeweiligen Abschnitts hinzu. Die App gleicht weder nachträgliche Verschiebungen noch Löschungen der Lehrkraft ab. Wer ein Blatt auf dem eigenen Gerät gelöscht hat, kann es beim nächsten Import als neue leere Kopie zurückbekommen. Für eine Korrektur die überarbeitete HTML-Datei als zusätzliches Blatt mit eindeutigem Titel anlegen.

**Gerätewechsel und Grenzen**

Die JSON-Sicherung überträgt den gesamten Bestand einschließlich Antworten, die Heftdatei verteilt Vorlagen. Die Zuordnung bleibt bei einer Wiederherstellung auf einem neuen Gerät erhalten. Existieren nach mehrfachem Einlesen einer Sicherung mehrere Kopien mit derselben Heftkennung, bricht der Heftimport ab. Erst die richtige Kopie bestimmen und den Bestand sichern. Alte App-Versionen kennen die neuen Zuordnungsdaten nicht. Vor der Übernahme auf V.0.1.9 oder höher aktualisieren.

Es gelten die Speichergrenzen der Bibliothek. Eine Heftdatei ist auf 32 MiB begrenzt. Passt die Ergänzung nicht vollständig oder ändert sich die Zuordnung während der Vorschau, wird nichts hinzugefügt.

## Arbeitsblätter erstellen

Mit **Einstellungen** (Zahnrad oben rechts) und **Erstellen** öffnet sich die lokale Vorbereitung für einen KI-Chat. Thema, Lerngruppe, Lernziel und Aufgabentypen sind optional. **Prompt kopieren** übernimmt den vollständigen Auftrag inklusive technischer Grenzen. Wenn der Browser die Zwischenablage sperrt, den markierten Text manuell kopieren. Erst beim Einfügen in einen externen Dienst verlassen die Angaben die App. Nur erfundene Beispiele verwenden. Die heruntergeladene HTML-Datei im Heft über **Seite hinzufügen** importieren und vor dem Unterricht Lösungen sowie Wiederöffnen prüfen.

**Prozentlabor ausprobieren** legt eine eigene Bearbeitung im aktuellen Bereich an. **Beispiel herunterladen** liefert die unabhängige HTML-Vorlage ohne Antworten. Das Beispiel zeigt Regler, SVG, Canvas, einen aufklappbaren Tipp und Klartext. Im interaktiven Modus speichert die App zusätzlich den Öffnungszustand von `details` und Eingaben in `contenteditable="plaintext-only"` mit eindeutiger, stabiler ID. Nur reine Textflächen verwenden, keine eingebetteten Steuerelemente oder Rich-Text-Editoren. Für mehrzeilige Antworten ist `textarea` ebenfalls geeignet. Eigenes JavaScript muss Canvas, Simulationen und Punktestände aus kompakten Werten in `localStorage` wieder aufbauen. Der PDF-Textbericht übernimmt sichtbaren Text und Feldwerte, keine Bildschirminhalte als Grafik.

Die Anzeige unten folgt der Paketversion in `package.json` und `package-lock.json`. Bei einem Release die Versionsnummer in beiden Dateien anheben. Ein Klick auf die Anzeige öffnet die genaue Buildnummer. Die automatische Update-Erkennung vergleicht weiterhin die Bauzeit.

## Hosting und Versionswechsel

Cloudflare Pages verwendet `npm run build:app` und das Ausgabeverzeichnis `apps/worksheet/dist/pages`. Der Pages-Worker liefert die Startseite mit frischer CSP-Nonce aus. Jeder Build erhält eine sichtbare Versionsnummer aus der UTC-Bauzeit. Der Service Worker prüft vor der Installation Dateityp und SHA-256-Prüfsumme für sechs Dateien. Dazu gehören Oberfläche, Programmdatei, Installationsmanifest und drei Symbole. Fehlt eine Datei im lokalen Cache, zeigt die App keine vollständige Offline-Bereitschaft an. Diese Prüfung sagt nichts über die Sicherung der Antworten aus.

Die automatisierten Tests laufen mit `npm run test:app:pwa` und `npm run test:app:pages-update` in Chromium. Für WebKit jeweils `:webkit` an den Skriptnamen anhängen. Die Tests verwenden lokale Server und simulieren auch deren Abschaltung. Den Gerätetest in Safari und über das Home-Bildschirm-Symbol separat durchführen.

Beim erneuten Öffnen oder Zurückkehren in die App sucht der Browser online nach Updates. Unten in der Bibliothek ist die Prüfung über **Nach Updates suchen** auch manuell möglich. Ein geöffnetes Blatt zuerst speichern und schließen, dann **Neue Version öffnen** wählen. Für den Zugriff auf dieselben lokalen Arbeitshefte immer dieselbe Produktionsadresse und dasselbe Browserprofil verwenden.

Der Regressionstest `node apps/worksheet/test/pages-update.mjs` baut zwei Versionen, wechselt bei geöffnetem Blatt zwischen den Releases und prüft die gespeicherte Antwort bei abgeschaltetem Server. Er verwendet Playwright Chromium oder, mit `BROWSER_ENGINE=webkit`, WebKit.

1. Ein Arbeitsheft und darin ein Kapitel anlegen. Kapitel werden als Ordner im gemeinsamen Containerbaum gespeichert.
2. **Seite hinzufügen** im Heft oder **Blatt öffnen** in den Einstellungen importiert eine neue unveränderliche Vorlage und eine unabhängige Bearbeitung. Später aus der Bibliothek öffnen, um dieselbe Bearbeitung fortzusetzen.
3. Text, Checkbox, Radiogruppe und Auswahlfelder bearbeiten. Die fest deklarierte Checkboxaktion funktioniert über den vertrauenswürdigen Adapter. Während eine Änderung bestätigt wird, sperrt dieser kurz die Felder und stellt den Fokus danach wieder her.
4. **Jetzt speichern** bestätigt einen aktuellen Snapshot. Erst eine abgeschlossene IndexedDB-Transaktion führt zu `committed` und einer sichtbaren Bestätigung. „Zuletzt lokal bestätigt“ beschreibt diesen Stand, nicht einen Schutz gegen Geräteschaden oder Browserlöschung.
5. **Teilen** öffnet die lokale Dateiausgabe. Name oder Kennung eingeben, Format wählen, **Datei vorbereiten** und **Vorschau** prüfen. Erst danach **Herunterladen** oder die verfügbare Systemfreigabe wählen. Die Kennung steht im Dateinamen und auf jeder Bildseite. Eine Kennung genügt, sie wird nicht als Benutzerprofil gespeichert.
6. Unter **Einstellungen** (Zahnrad in der Übersicht, alternativ Strg oder Cmd und Komma im App-Fenster) lädt **Sicherung exportieren** eine vollständige JSON-Sicherung des bestätigten Bestands herunter. **Sicherung importieren** fügt validierte Inhalte als neue Kopien mit frischen IDs hinzu. Der bisherige Bestand bleibt erhalten.

### Abgabe und Korrektur

**PDF – Seitenansicht** übernimmt pro geladener Seite ein Bild. **PNG** setzt diese Bilder untereinander. **HTML** enthält die Bilder als statisches Dokument ohne Arbeitsblatt-Skripte. Die PDF-Seiten lassen sich in einer App mit Stiftfunktion kommentieren. Zum Fortsetzen einer Bearbeitung dient die Sicherung.

- Nur die aktuelle Datei und die darin geladene Seitengruppe werden abgebildet. Bei dynamischen Stationen jede Station einzeln abgeben. Auch aktuell gesperrte Seiten der geladenen Gruppe können im Export erscheinen.
- Vor der Abgabe auf abgeschnittenen Text, verdeckte Bereiche, Grafiken und Rückmeldungen prüfen. Eingebettete Scrollbereiche, dynamische Styles und spezielle Grafiken können abweichen. Einfache Standardblätter im Profil `strict-v1` werden aus Text und Feldpositionen vereinfacht nachgezeichnet.
- Maximal 24 Seiten, zusammen 12 Millionen Bildpunkte, je Seite bis 4096 × 12000 Pixel. Bei sehr großen Dateien oder Darstellungsfehlern ist der **PDF-Textbericht** eine Alternative für Fragen und Antworten ohne Zeichnungen.


Die App-Dateien werden nach der ersten erfolgreichen Vorbereitung lokal gecacht. Die Anzeige „App-Dateien lokal verfügbar“ prüft den tatsächlichen Shell-/Bundlecache. Antworten bleiben getrennt in IndexedDB; der Service Worker cached keine Vorlagen oder Antworten. Zum Beenden vorsichtshalber **Jetzt speichern** verwenden. Solange ein editierbares Blatt offen ist, warnt die App beim Schließen auch während der noch unsichtbaren 500-ms-Eingabedebounce. Ein abruptes OS-Beenden kann sie nicht verhindern.

Bei einem Tabkonflikt, Speicherfehler oder fremder Löschung wird nichts automatisch überschrieben. Der zuletzt mögliche ungesicherte Kandidat bleibt begrenzt im Arbeitsspeicher. **Arbeitskopie anlegen** rettet ihn in eine unabhängige Bearbeitung; bei inzwischen entfernter Originalinstanz werden gebundene Vorlage und Antworten atomar mit neuen IDs in der Wurzel angelegt. Bewusstes Schließen kann diesen RAM-Kandidaten verwerfen.

## Unterstütztes Format und Grenzen

- Feste Standardfelder mit eindeutigen IDs, maximal 1.024 Felder, bis 2 MiB HTML und bis 256 KiB State. Genau ein `type="button"` mit `data-ws-action="toggle-checkbox"` und gültigem Checkboxziel gehört zu `strict-v1`.
- `strict-v1` bleibt das enge Standardfeldformat. Der zusätzliche `interactive-v1`-Pfad erlaubt begrenztes Inline-JavaScript und lokales CSS in einer isolierten Ausführung. Externe Skripte und Ressourcen, eingebettete Webseiten, eigene CSP-Metadaten und Inline-Eventattribute werden abgewiesen. Externe Google-Schriftlinks werden entfernt und durch verfügbare lokale Schriften ersetzt. Die App kennzeichnet interaktive Importe. Das ist keine Freigabe beliebigen Fremdcodes.
- Interaktiver Fortschritt wird über arbeitskopienspezifische `localStorage`-Werte und unterstützte Formularfelder gespeichert. Flüchtige JavaScript-Variablen, Canvas und beliebige DOM-Änderungen werden nicht automatisch rekonstruiert. Interaktiver Zustand einschließlich PDF-Bericht ist auf 128 KiB begrenzt; ein Fehler darf nicht als bestätigte Speicherung erscheinen.
- Vorlagen, Instanzen, bestätigte Revisionen und Container liegen getrennt in IDB-v1. CAS schützt Head- und Metadatenrevisionen; Blattlöschen prüft zusätzlich den angezeigten Head. Nichtleere Container werden nicht gelöscht. Mindestens Head und vorige Revision bleiben gespeichert.
- Die Bibliothek hält die Backupgrenzen atomar ein: maximal 32 Vorlagen, 256 Instanzen, 64 Hefte/256 Ordner, 16 MiB Originalquellen, 8 MiB bestätigte States und konservativ höchstens 32 MiB vollständig serialisierter Backupinhalt.
- Für den zusätzlichen PDF-Textbericht gelten eigene Grenzen. Die lokal eingebettete Open-Sans-Schrift, ihre Herkunft, Hash und Lizenz stehen unter [assets](assets/README.md). Nicht vorhandene Glyphen, mehr als 1 MiB Berichtstext oder mehr als 250 Seiten führen vor Dateiausgabe zu einem sichtbaren Fehler. Antworten bleiben gespeichert und sicherbar.
- Keine Synchronisation oder automatische externe Sicherung. IndexedDB/Cache können durch Browser/OS gelöscht werden. Heruntergeladene Sicherungen enthalten die Antworten.

## Historische Prüfung und damalige Grenzen

Die folgenden Ergebnisse stammen aus früheren Revisionen. Sie sind keine Abnahme des neuen interaktiven Pfads. Aktuelle Ergebnisse stehen in [STATUS.md](../../docs/STATUS.md).

- Native IDB: 5/5 Fälle; Modellprüfungen: 3/3; PDF-Daten-/Fehlerprüfungen: 2/2.
- Online-Produktaktion: alle Feldarten, feste Interaktion, tatsächlicher mehrseitiger PDF-Download und extrahierte Fragen/Antworten belegt.
- Neue Workflowregressionen: 4/4; echter UI-Backupdownload/Import und Labor-Memorydefault: 2/2.
- Separater Offline-Datenlauf: tatsächlicher persistenter Profilneustart, gestoppter Server, direkter `ECONNREFUSED`, ausschließlich SW-Antworten, alle Feldwerte wiederhergestellt und neue Revision 2 lokal bestätigt.
- **Vollständiger Offline-PDF-End-to-End-Test ist lokal blockiert.** System-Chromium 154.0.8037.57 schließt beim späteren Offline-Blobdownload den Browserprozess; auch eine einfache Textblob-Gegenkontrolle scheitert. Die vollständigen initialen Debug- und Textblob-Kontrolllogs sind lokal archiviert, aber nach automatischer Uploadprüfung nicht im Repo veröffentlicht; Hashes und Größen stehen im Manifest. Der veröffentlichte stabile Diagnose-Log und der separate Server-aus-Lauf bleiben verfügbar. SIGTRAP/SIGSEGV und Crashpad-Startprobleme belegen keine Ursache. Der alternative Server-aus-Lauf belegt einen geschlossenen Downloadkontext ohne zusätzlichen nativen Prozesslog. Kein Test wurde dadurch als bestanden umklassifiziert.
- Ein unabhängiger textueller CI-Review des Workflows fand keinen Blocker; integrierte Browserläufe sind noch offen. Firefox/WebKit und reale iPad-/Android-Geräte sind für diesen funktionalen MVP noch nicht ausgeführt. Playwright-WebKit wäre kein iPad-Nachweis. Native Dateifreigabe wurde nicht auf einem unterstützenden Gerät praktisch geprüft.

```sh
npm run test:app:model
npm run test:app:repository
npm run test:app:workflow
npm run test:app:smoke
npm run test:app:offline-state
BROWSER_ENGINE=chromium npm run test:app
# BROWSER_ENGINE=firefox oder webkit für den zentralen Integrationslauf
```

CI 42235649475 bestätigt den vollständigen fünfschrittigen Ablauf in Chromium 143.0.7499.4 und Firefox 144.0.2; unabhängiger Sol-Rohreview prüfte 22 Quellhashes je Engine, alle Stufen, PDFs/Extraktionen, Backup und Viewportgrenzen. WebKit 26.0 scheiterte vor Stage 1, da der aktivierte Worker-Cache leer war; Ursache ist offen. Das ist kein Drei-Engine-Pass und kein realer Geräte-/G1-Nachweis. Der vorangehende CI 42116489219 und sein Einzelbefund bleiben getrennt im [früheren Archiv](../../docs/reports/evidence/functional-ci-42116489219/manifest.json). [Aktueller Lauf und Belegliste](../../docs/reports/evidence/functional-ci-42235649475/manifest.json); weitere Daten/Quellhashes unter [functional-core-data](../../docs/reports/evidence/functional-core-data/) und [functional-core-app](../../docs/reports/evidence/functional-core-app/).

Die aktuelle lokale Prüfmatrix belegt native IDB 5/5, Modell 3/3, PDF-Modell 2/2, Workflow 4/4, Smoke 2/2 und Offline-State 1/1. Das ist kein vollständiger Offline-PDF-End-to-End-Pass und keine Firefox-/WebKit- oder Gerätefreigabe. Der Screenshotreview dieser Revision war wegen eines sofortigen Chromium-154-Prozessabbruchs in der verwalteten Umgebung nicht verfügbar; es wurde kein zusätzliches Funktionsszenario daraus abgeleitet.

Ein gezielter UI-Review auf Chromium 154.0.8037.57 bestätigte 13/13 Aktionsbuttons innerhalb der Viewports 390, 820 und 1440 px; die echten Arbeitsblattfelder und die feste Checkboxaktion waren sichtbar. Bei 390 px funktionierte Navigation zu „Alle Arbeitsblätter“, Heft und Kapitel. Die zugehörigen kanonischen Worksheet-Viewportbilder und der Bericht liegen unter [UI-Review](../../docs/reports/evidence/functional-ui-review-42116489219/manifest.json). Das ist kein physischer Gerätetest und ersetzt nicht die noch laufende integrierte Browsermatrix.
