# Megamind im HTML-Worksheet-Projekt

Eingerichtet am 5. Dezember 2026 aus `Megamind-Prototyp.zip`. Die README der Vorlage liegt unter `tools/megamind/README.md`. CLI, Requirements und Workflowtests wurden ins App-Repository übernommen; der Beispielauftrag aus der ZIP wurde nicht als Projektauftrag übernommen. Windows verwendet einen Byte-Range-Lock mit `msvcrt`, andere Systeme weiterhin `fcntl`.

## Voraussetzungen und Aufruf

Im Verzeichnis `HTML-Worksheet` arbeiten. Python 3.10+ mit PyYAML (`python -m pip install -r tools/megamind/requirements.txt`), Node 24+ und die npm-Abhängigkeiten des Projekts werden benötigt. `node` muss im PATH die gewünschte Version liefern. Für Browserprüfungen Playwright-Chromium installieren (`npx playwright install chromium`) oder `CHROMIUM_PATH` auf ein vorhandenes Chromium setzen. Die vollständigen PDF-Browsertests benötigen zusätzlich `pdftotext` im PATH.

```powershell
python -X utf8 tools/megamind/megamind.py liste
python -X utf8 tools/megamind/megamind.py neu 'Auftragstitel' --risiko niedrig --ziel 'Beobachtbares Ergebnis'
python -X utf8 tools/megamind/megamind.py kontext ID
python -X utf8 tools/megamind/megamind.py weiter ID --phase bauen --rolle arbeiter --notiz 'Umsetzung und Belege'
python -X utf8 tools/megamind/megamind.py weiter ID --phase prüfen --rolle goldfisch --notiz 'Abnahmeziel und Grenzen geprüft'
```

Mittlere und hohe Risiken haben zusätzliche Phasen; siehe Vorlage. Rollen beschreiben Übergaben und ersetzen keinen unabhängigen Review. `python -X utf8 tools/megamind/megamind.py check` führt die Projektprüfungen ohne Statuswechsel aus. Die CLI kann mit `--projekt PFAD` vor dem Unterbefehl aus anderen Verzeichnissen aufgerufen werden.

`Megamind-Vault/checks.json` enthält die vorhandenen Projektprüfungen inklusive Builds. Der Adapter `tools/megamind/project-check.mjs` liest deren tatsächliche Befehle aus `package.json`, ergänzt den lokalen npm-Bin-Pfad und speichert Ausgabe und Exitcode in `Megamind-Vault/Pruefungen/`. Ein Fehler blockiert die Übergabe. Die CLI stoppt beim ersten fehlgeschlagenen Befehl; beim Einrichtungslauf wurden zusätzlich alle registrierten Befehle einzeln ausgeführt, damit auch spätere Fehler sichtbar werden. Die App-Modell-/PDF-Tests sind bereits in `test` enthalten.

Obsidian kann `Megamind-Vault` als Vault öffnen; `Start.md` zeigt mit aktiviertem Bases-Kernplugin das Dashboard. Optionale Claude-Profile lassen sich mit `init --claude` ergänzen. Für Codex gelten die Regeln in `AGENTS.md`.

## Prüfung am 5. Dezember 2026

Umgebung: Windows, Python 3.12.6, PyYAML 6.0.1, Node 24.23.0, Playwright 1.57.0, vorhandenes Chromium 151.0.7922.34. Node 24 wurde über `npm exec --package=node@24` bereitgestellt. Für diesen Lauf zeigte `CHROMIUM_PATH` auf `C:/Users/tobyb/AppData/Local/ms-playwright/chromium-1234/chrome-win64/chrome.exe`. Das ist ein explizit gewählter Browser, nicht die zu Playwright 1.57 gebündelte Version.

| Prüfung | Ergebnis |
|---|---|
| Megamind: `python -X utf8 -m unittest discover -s tools/megamind -v` | 4/4 bestanden: Risikopfade, Fehlergate, konkurrierende Übergaben, dateierhaltende Initialisierung |
| `typecheck` | Bestanden |
| `build`, `build:app` | Beide bestanden |
| `test` | 27/27 bestanden: 22 Labor-, 3 Modell- und 2 PDF-Tests |
| `test:app:repository` | 5/5 Browserprüfungen bestanden |
| `test:app:smoke` | 2/2 bestanden: tatsächlicher Backup-Download/Wiederimport erhält Antworten; bestehender Runner stellt Zustand wieder her |
| `test:app` | Fehlgeschlagen: 15-s-Timeout auf `.storage-card[data-ready="true"]` |
| `test:app:workflow` | Erste drei Stufen bestanden; anschließend `spawnSync pdftotext ENOENT` (Programm fehlt) |
| `test:app:offline-state` | Fehlgeschlagen: 15-s-Timeout auf Speicherbereitschaft, noch vor Serverabschaltung |

Der initiale Typecheck-Aufruf fand `tsc` nicht; nach Ergänzung von `node_modules/.bin` im Adapter bestand er. Die Timeoutursache wurde in diesem Einrichtungsauftrag nicht diagnostiziert. Die vorhandenen App-Codeänderungen wurden unverändert mitgeprüft. Keine Gesamt-, Offline- oder Produktfreigabe. Die weiteren Labor-Browser-/Ressourcenmatrizen wurden nicht ausgeführt.

Auftrag: `d2b7f07e7ccf491fbeb2832777298555`. Er bleibt wegen der fehlgeschlagenen Projektprüfung in `prüfen`. Die Einrichtung ist vorhanden; vor einer grünen Gesamtabnahme müssen die fehlende PDF-Voraussetzung und die Speicherbereitschafts-Timeouts geklärt werden. Rohlogs stehen in [Pruefungen](../Megamind-Vault/Pruefungen/).
