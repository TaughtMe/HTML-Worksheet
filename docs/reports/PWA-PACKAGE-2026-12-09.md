# PWA-Paket: gezielte Umsetzungsbelege

Auftrag `03ca8e88f6bd48cfb5bc3744154d5f3c`, Basis `394f213`, Branch `codex/ipad-pwa-package`. Der Hauptauftrag und die Gesamtprüfung bleiben beim koordinierenden Agenten im Haupt-Vault.

## Änderung und Schnittstelle

`apps/worksheet/src/pwa.ts` definiert die feste Route-/MIME-/Dateiliste für Build, lokalen Server und Pages. Der Build erzeugt daraus die SHA-256-Liste `dist/release-assets.json` und bettet dieselben sechs Einträge in den Service Worker ein. Die interne JSON-Datei ist keine öffentliche Route. `dist/pages/` enthält das verteilbare Pages-Paket samt `_worker.js`, Manifest und lokalen PNGs; kein Upload oder Deployment wurde ausgeführt.

Precache: `/shell-template`, `/app.js`, `/manifest.webmanifest`, `/icons/icon-192.png`, `/icons/icon-512.png`, `/icons/apple-touch-icon.png`. `/sw.js` bleibt ausschließlich Update-Netzwerkroute. Manifest: feste Identität `/`, Start `/`, Scope `/`, `standalone`; Icons 192/512 mit `purpose: any`, Apple-Touch-Icon 180. Die geometrischen PNGs wurden lokal mit Python-Standardbibliothek selbst erzeugt.

Die Installation prüft für jedes Asset Status, MIME und SHA-256, bevor der Releasecache geschrieben wird. Bei jedem Fehler wird der neue Cache entfernt; `skipWaiting` und Aktivierung folgen erst nach vollständiger Bereitschaft. `CACHE_STATUS` berücksichtigt alle sechs Assets. Erst erfolgreiche Aktivierung entfernt alte Releasecaches. Der vorhandene Updateknopf und die Sperre bei geöffnetem Blatt bleiben erhalten.

`shellResponse(template, origin)` erwartet jetzt die vertrauenswürdige HTTP(S)-Origin des Servers, Pages-Requests oder Service Workers. Host-CSP erlaubt ausschließlich konkrete absolute Manifest-/PNG-Pfade dieser Origin zusätzlich zum bisherigen Schutz. Untrusted HTML, Kind-CSP und Sandbox wurden nicht verändert.

## Ausgeführt

Umgebung: Windows, Node 24.23.0, TypeScript 5.9.3, Playwright 1.62.1, Chromium 151.0.7922.34 (expliziter vorhandener Chromium-1234-Pfad), Playwright-WebKit 26.5 (2336). Browserprofile liegen unter `apps/worksheet/test-results/`.

- `node node_modules/typescript/bin/tsc --noEmit`: bestanden.
- `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.worker.json`: bestanden.
- `node apps/worksheet/build.mjs`: bestanden; weitere Builds in den Browsertests.
- `node apps/worksheet/test/pwa.mjs`, Chromium: 10/10 Stufen bestanden.
- `BROWSER_ENGINE=webkit node apps/worksheet/test/pwa.mjs`: 10/10 Stufen bestanden.
- `node apps/worksheet/test/pages-update.mjs`, Chromium und `BROWSER_ENGINE=webkit`: beide bestanden, Online-Update bei geöffnetem Blatt, danach Offline-Neuladen und erhaltene Antwort.

PWA-Stufen: Manifestfelder, PNG-Signaturen/-Maße und Buildhashes; GET-/HEAD-MIME, nosniff, 405 und fremde 404-Pfade bei lokalem Server und Pages; jedes der sechs einzeln manipulierten Initialassets verhindert Installation und hinterlässt keinen Releasecache; echte PNG-Ladung ohne CSP-Verletzung; Chromium liest das Manifest ohne Fehler über `Page.getAppManifest`; jedes fehlende Cacheasset macht Bereitschaft falsch. Ein manipuliertes Update lässt die aktive alte vollständige Version und die bereits gespeicherte Antwort intakt. Nach nachgewiesener Serverabschaltung kommen alle sechs Assets aus dem SW, die Shell erhält einen frischen Nonce, die Antwort öffnet sich erneut.

Maschinenlesbare lokale Belege: `apps/worksheet/test-results/pwa-chromium.json` und `pwa-webkit.json` (ignorierte Laufartefakte). Für Wiederholung `PLAYWRIGHT_BROWSERS_PATH` auf den vorhandenen Browsercache setzen; Chromium wählt `CHROMIUM_PATH`, optional alle Browser `BROWSER_EXECUTABLE`. Node muss Version 24+ sein.

## Integration am 12. Dezember 2026

Der separate Codecheck fand keinen blockierenden Fehler. Auf dem gemeinsamen Stand wurden kurze Profilpfade unter `test-results/` verwendet. Alle 16 Prüfungen bestanden, darunter jeweils zehn PWA-Stufen und der erfolgreiche Pages-Versionswechsel in Chromium und WebKit. Die [Protokolle](../../Megamind-Vault/Pruefungen/) enthalten die Skriptnamen, Node-Version, Zeitpunkte und Ergebnisse. Weitere Details im [Integrationsbericht](INTERACTIVE-IPAD.md).

## Grenzen des Einzellaufs vom 9. Dezember

Keine vollständige Projektmatrix, kein eigenständiges Megamind-Gesamtgate, kein realer iPad-/Safari-Test und kein Home-Screen-Installationsnachweis. WebKit ist ein Playwright-Testbrowser; dies ist keine iPad-Kompatibilitäts- oder Sicherheitsfreigabe. Kritischer separater Review und Integrationsprüfung folgen beim koordinierenden Agenten.
