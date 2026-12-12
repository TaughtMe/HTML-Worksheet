# Interaktive Arbeitsblätter und iPad-Vorbereitung

Datum: 9. Dezember 2026 (Europe/Berlin). Basis: `2247a67`. Megamind-Auftrag: `689f30f7895d4b70b08f0d36b7800178`.

## Korrekturen am 12. Dezember 2026

Der Stand vom 9. Dezember ist unten als Verlauf dokumentiert. Die zwölf damaligen Projektprüfungen bestanden auf `6db0286`. Der separate Sol-Review fand danach einen weiteren Verlustfall. Bei einer programmatischen Änderung von `input.value` ohne Eingabeereignis während des Datenbankschreibens blieb der alte Wert erhalten. Der neue Test löst die Änderung erst beim Start der nativen Schreibtransaktion aus und hält diese für 400 ms offen. Vor der Korrektur las Chromium nach erneutem Öffnen „Vor dem Commit“ statt „Ohne Eingabeereignis“.

Auftrag `cfb17ac3f9cc420ab49396ac9e2c0358`, Commit `7f939ea`. Nach der Schreibbestätigung erfasst der Runner den Zustand erneut und vergleicht ihn mit dem übermittelten Stand. Bei Abweichung sichert er den aktuellen Stand. Nach vier erfolglosen Versuchen bleibt das Blatt mit sichtbarem Hinweis geöffnet. Nach dem Anhalten der laufenden Änderungen lässt es sich erneut schließen. Der separate Sol-Deltareview fand im Fix keinen weiteren Blocker. Die Prüfung umfasst Änderungen bis zur letzten Erfassung. Sie garantiert weder später ausgelöste Timer noch unbestätigte Änderungen nach einem Timeout oder erzwungenen Prozessende.

Das [Installationspaket](PWA-PACKAGE-2026-12-09.md) wurde als `4a402e9` integriert. Der separate Sol-Codecheck von `ac14948` fand keinen blockierenden Fehler. Die vier fehlenden Browserprüfungen für Installation und Versionswechsel sind nun in [checks.json](../../Megamind-Vault/checks.json) registriert.

## Kreis-Werkstatt und integrierte Prüfungen

Auf dem gemeinsamen Stand `1a47032` bestanden alle 16 in Megamind registrierten Befehle mit synthetischen Testblättern. Windows, Node 24.23.0, Playwright 1.62.1, Chromium 151.0.7922.34, WebKit 26.5 (2336) und Poppler 26.09.0. Die [Prüfprotokolle dieses Stands](../../Megamind-Vault/Pruefungen/) werden je Durchlauf erneuert. Die ursprünglichen Protokolle bleiben im Commit erhalten.

Der anschließende Lauf mit `WORKSHEET_HTML` und dem Original `kreis-werkstatt.html` (SHA-256 `9a3502935606de66c4fe85c92c22844ea888555605801728a8ed61955d2f2150`) scheiterte zunächst in WebKit. Nach „Wirklich alles löschen?“ enthielt die Sicherung zehn zwischengespeicherte Formulareinträge statt null. Das Blatt überschreibt beim Zurücksetzen seinen eigenen Aufgabenspeicher. Bereits entfernte Eingabefelder bleiben für die allgemeine Wiederherstellung dynamischer Felder im Adapter hinterlegt.

Auftrag `a0af029c9a2e488b83c97f9ab6eae31c`, Commit `ba671e3`. Der Adapter erkennt im dauerhaften Schlüssel `kreis-werkstatt-v1` den Wechsel von vorhandenen Aufgaben zu einer leeren Aufgabenliste. Nach erfolgreicher Größenprüfung entfernt er ausschließlich die zu den vorherigen Aufgaben gehörenden Zahlenfelder. Der unabhängige Sol-Codecheck fand keinen weiteren Blocker. Ein synthetischer Test behält ein fremdes Feld über das Zurücksetzen und Wiederöffnen hinweg. Frühere Sicherungen mit bereits leerer Aufgabenliste und veralteten Formularwerten werden nicht automatisch bereinigt.

Der gezielte Aufruf `node apps/worksheet/test/interactive.mjs --webkit` mit gesetztem `WORKSHEET_HTML` bestand nach der Korrektur. Der Originaltest zählt die zehn Stationskarten, löst eine Aufgabe an Station 1, erzeugt ein PDF, bewegt ein Teil im Formenlabor an Station 10 und vergleicht den gespeicherten Zustand nach erneutem Öffnen. Nach dem Zurücksetzen prüft er die Sicherung sowie das leere Eingabefeld und die aufgehobene Erledigt-Markierung nach erneutem Öffnen. Kein vollständiger fachlicher Test aller Aufgaben. Originaldatei und Testprofile sind nicht Bestandteil des Repositorys.

### Integrierter Nachweis auf `ba671e3`

Mit gesetztem `WORKSHEET_HTML` bestanden alle 16 Projektbefehle der [Prüfliste](../../Megamind-Vault/checks.json). Der Commit `e9ca726` enthält die vollständigen JSON-Protokolle in `Megamind-Vault/Pruefungen`. Das Originalblatt bestand in Chromium mit Profilneustart sowie in WebKit mit und ohne Profilneustart. Die Offline-Neustartprüfung öffnet ein synthetisches interaktives Blatt bei abgeschaltetem Server und speichert eine weitere Antwort. Die Kreis-Werkstatt wurde beim Originaltest innerhalb derselben Browsersitzung geschlossen und erneut geöffnet.

Auch der abschließende Standardlauf ohne externe HTML-Datei bestand mit 16 von 16 Befehlen. In allen drei interaktiven Läufen blieb das unabhängige Formularfeld nach dem Zurücksetzen erhalten. Die [aktuellen Protokolle](../../Megamind-Vault/Pruefungen/) stammen aus diesem Standardlauf.

## Auftrag und Umfang

Die bereits im Arbeitsbaum vorhandene interaktive Erweiterung wird fertiggestellt und mit Import, lokaler Speicherung, Wiederöffnen, Arbeitskopien, Backup und PDF geprüft. Zielgeräte sind nach Nutzerklärung zunächst iPads mit Safari. Die vorbestehenden Änderungen wurden erhalten und in die Weiterarbeit aufgenommen. Dieses Paket ersetzt keine unabhängige menschliche Sicherheitsprüfung und keinen realen iPad-Test.

## Ausgangsumgebung am 9. Dezember

- Windows, Node 24.23.0, Playwright 1.57.0.
- Lokales Chromium 151.0.7922.34 (explizites `CHROMIUM_PATH`), WebKit 26.0 (`webkit-2227`). Playwright-WebKit ist keine Safari-/iPad-Installation.
- Poppler/pdftotext 26.09.0 lokal im ignorierten Testverzeichnis. Herkunft: [Windows-Paket 26.09.0-0](https://github.com/oschwartz10612/poppler-windows/releases/tag/v26.09.0-0). SHA256 des ZIP: `7a6f256a0ddf7536182246a5733331bf4677cbcc34f4663774947ad34556c8d0`.
- Node 24 und der Poppler-`Library/bin`-Ordner werden für die Prüfbefehle dem Prozess-PATH vorangestellt; keine globale Installation oder Änderung der Nutzereinstellungen.

## Reproduzierte Ausgangsfehler

`node tools/megamind/project-check.mjs test:app` scheiterte nach erfolgreichem Typecheck und App-Build bei `.storage-card[data-ready="true"]` nach 15 Sekunden. Die kontrollierte Untersuchung verglich flüchtige und persistente Browserkontexte: Ein Profil unter dem speziellen Sandbox-TEMP-Pfad blockierte IndexedDB; ein persistentes Profil im ignorierten Projekt-Testverzeichnis startete. Der Testprofilpfad wird korrigiert, ohne App-Sicherheitsregeln zu ändern.

Die vorher fehlende `pdftotext`-Voraussetzung ist für diesen Lauf vorhanden. Ausgangsbefunde des interaktiven Deltas: bloßes Lesen von localStorage deaktivierte Formularrestore; PDF-Ansicht wurde still gekürzt; eigene Tests waren nicht in den Standardprüfungen registriert. Gemischte eigene Speicherung und Formularwerte werden ebenfalls berücksichtigt: gespeicherte Formularwerte haben bei Wiederherstellung Vorrang. Die endgültigen Prüfergebnisse folgen unten.

## Zwischenstand vor der ersten Integration

Noch offen: Abschluss der Implementierung, unabhängiger Sol-Review und Goldfisch-Prüflauf. Dieser Zwischenbericht ist keine Abnahme.

## Reale Geräte und Veröffentlichung

Nicht ausgeführt: Test auf physischem iPad, native Safari-Dateifreigabe, iPadOS-Speicherdruck und echte Geräte-Neustarts. Eine vorhandene produktive HTTPS-Adresse wurde in diesem Auftrag noch nicht bestätigt; es wurde keine neue Version veröffentlicht. Die [iPad-Prüfanleitung](../IPAD-PROBELAUF.md) enthält den konkreten Ablauf mit synthetischen Daten und ein auszufüllendes Protokoll.

## Eskalation: persistentes Windows-WebKit-Profil

Sol meldet nach zwei unterschiedlichen Eingrenzungen: Direkte CacheStorage-Aufrufe im persistenten Windows-WebKit 26.0 (`cache.put`, danach `keys`/`match`) liefern ohne App bereits einen leeren Cache. Ein normaler Workspace-Profilpfad behebt den Chromium-Fehler, nicht den WebKit-Fehler; derselbe WebKit-Browser ist im flüchtigen Kontext funktionsfähig. App-Service-Worker und spezielle Sandbox-TEMP-Pfade erklären den WebKit-Befund damit nicht allein. Astra erhält den begrenzten Umgebungsauftrag, Minimalreproduktion und verfügbare Enginevarianten zu prüfen. Produktcode und Schutzregeln bleiben für diesen Vergleich unverändert. Kein persistenter WebKit-Pass wird durch einen flüchtigen Kontext ersetzt.

Astra-Abschluss: Mit dem passenden Playwright-1.62.1-Client und WebKit 26.5 r2336 bleiben Cache-Daten sofort, nach Reload und nach vollständigem Browser-Neustart erhalten. Der [Upstream-Fix #41701](https://github.com/microsoft/playwright/pull/41701) behebt einen unvollständigen Persistenzencoder ab r2328. Ein r2336-Override unter Client 1.57 meldet irreführend Version 26.0; deshalb wird die Testabhängigkeit samt Lockfile auf 1.62.1 aktualisiert. Der Vergleich ändert keinen Produktcode. Diagnosebelege: `apps/worksheet/test-results/webkit-environment/matrix.json` und `matrix-matched-client.json`.

## Planung des ergänzenden PWA-Auftrags

Auftrag `03ca8e88f6bd48cfb5bc3744154d5f3c`: Installationsmanifest, lokale App-Icons und iPad-Metadaten fehlten im bisherigen App-Shell-Build. Separater Sol-Planreview fordert eine feste Asset-/MIME-/Hashliste durch Build, Auslieferung, Service Worker und Bereitschaftsanzeige, atomare Installation, unveränderte Kind-CSP/Sandbox sowie Offline-/Update- und Integritätsprüfungen. Umsetzung und Codeabnahme stehen noch aus; die vorhandene Offline-Shell allein wurde nicht als vollständig installierbare PWA eingestuft.

## Integrationsprüfung auf 394f213

Root-Prüflauf mit Node24.23.0, Playwright1.62.1, Chromium151.0.7922.34 und passendem WebKit26.5. `weiter ... --phase prüfen --rolle goldfisch` stoppt bei `test:app`; nachfolgende unabhängige Befehle wurden einzeln über `project-check.mjs` ausgeführt, damit deren Resultate sichtbar bleiben.

| Prüfung | Resultat dieses Zwischenstands |
|---|---|
| typecheck, build, build:app | bestanden |
| test | 30/30 bestanden |
| test:app:repository | 5/5 bestanden |
| test:app | fehlgeschlagen: Radioauswahl `#r2` übernimmt Klick nicht |
| test:app:workflow | 4/4 bestanden |
| test:app:smoke | 2/2 bestanden |
| test:app:offline-state | fehlgeschlagen: Bereitschafts-Timeout vor Serverabschaltung |
| test:app:interactive | fehlgeschlagen: dynamisches Feld nach Klick nicht vorhanden |
| test:app:interactive:webkit | 8 Stufen bestanden, flüchtiger Kontext; kein Neustartnachweis |
| test:app:interactive:webkit:persistent | 8 Stufen bestanden einschließlich Offline-Profilneustart |

Die vorherigen grünen Einzelläufe ersetzen diese fehlgeschlagene Integration nicht. Der Megamind-Auftrag bleibt in `prüfen`.

Unabhängiger Sol-Review von `2247a67..394f213`: P1 bestätigt durch gezielte Reproduktion – bei direktem Schließen wird eine Skriptmutation während eines 400ms gehaltenen nativen IDB-Commits noch vor Frame-Abbau beobachtet, nach Wiederöffnen fehlt sie. Der Runner verschiebt das Dirty-Signal nach ACK in eine spätere Debounce, während der Host den Checkpoint schon auflöst und den Frame entfernt. Der bisherige Test verwendete zusätzliches Speichern vor dem Schließen und deckte dieses Fenster nicht ab. Keine weitere bestätigte Escape-Stelle im geprüften Delta; das ist keine vollständige Sicherheitsfreigabe. Korrektur und erneuter Deltareview sind erforderlich.

Die drei fehlgeschlagenen Integrationsbefehle und der passende WebKit-Minimalvergleich sind unter [Baseline-Belegen](evidence/ipad-20261209/baseline/) archiviert; lokale Benutzerpfade wurden darin durch `<USER_HOME>` ersetzt.

Die unabhängige Startup-Diagnose auf unverändertem Build `20261209.060211.302` konnte den Bereitschaftsfehler nicht erneut auslösen: frisches Profil mit identischen Offline-State-Optionen, interaktiven Optionen und eine Kopie des erhaltenen Fehlerprofils auf derselben Origin starteten jeweils erfolgreich. IDB und Cache waren konsistent, keine Browserfehler. Daher keine Ursachenbehauptung aus dem einmaligen Timeout; zusätzliche Fehlerdiagnostik wird ergänzt, die Fristen werden nicht pauschal erhöht.

Spätere gezielte Pfadkontrolle erklärt den Startup-Befund enger: identischer Chromium-/App-Stand mit tiefem Workspace-Profil (128 Zeichen) meldete Bereitschaft false und `Cache.put` warf `InvalidAccessError: Entry already exists`; ein kurzes Profil unter Root-`test-results` (92 Zeichen) meldete Bereitschaft true und erfolgreiches Cache.put/match. Die Testprofile werden deshalb verkürzt. Dies ist ein reproduzierter Windows-Harnessbefund, keine Verlängerung der Appfristen und keine Behauptung über iPad-Speicherverhalten.
