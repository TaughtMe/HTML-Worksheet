# Megamind

Megamind führt eine Entwicklungsaufgabe vom Abnahmeziel über die Umsetzung bis zur geprüften Übergabe. Jede Aufgabe ist eine Markdown-Datei. Der YAML-Kopf enthält den aktuellen Stand. Im Text darunter stehen die Übergaben mit Zeitpunkt, Rolle und Befund.

## In zwei Minuten ausprobieren

Im Projektverzeichnis mit Python 3.10+ auf Linux oder macOS ausführen. Die Referenzumgebung nutzt Linux, Python 3.12.14, Git 2.56.1 und PyYAML 6.0.3.

```sh
python3 -m venv .venv
. .venv/bin/activate
python3 -m pip install -r requirements.txt
python3 megamind.py liste
python3 megamind.py check
```

Der mitgelieferte Beispielauftrag dokumentiert einen abgeschlossenen Lauf. Eine eigene Aufgabe mit niedrigem Risiko durchläuft zwei Übergaben. Die Rolle gibt an, wessen Arbeitsergebnis die koordinierende Sitzung erfasst.

```sh
id=$(python3 megamind.py neu 'README prüfen' --risiko niedrig --ziel 'Der Startbefehl ist dokumentiert.')
python3 megamind.py kontext "$id"
python3 megamind.py weiter "$id" --phase bauen --rolle arbeiter --notiz 'Startbefehl im README nachgelesen.'
python3 megamind.py weiter "$id" --phase prüfen --rolle goldfisch --notiz 'Startbefehl mit dem dokumentierten Aufruf abgeglichen.'
```

| Risiko | Ablauf |
|---|---|
| niedrig | Bauen → Prüfen → Fertig |
| mittel | Planen → Bauen → Prüfen → Fertig |
| hoch | Planen → Planreview → Bauen → Prüfen → Abnehmen → Fertig |

Die CLI verlangt die erwartete Phase und Rolle. Beim Prüfen führt sie alle in `Megamind-Vault/checks.json` hinterlegten Befehle im Projektverzeichnis aus. Jeder Befehl ist eine Argumentliste und hat fünf Minuten Zeit. Eine leere Prüfliste, ein fehlender Befehl oder ein Fehlercode sperrt die Freigabe. Die fachliche Beurteilung des Abnahmeziels steht in der Übergabenotiz. Die Rollenangabe ist eine Prozessregel. Schreibberechtigte können die Markdown-Datei auch direkt bearbeiten.

## Eigenes Projekt

Mit `python3 megamind.py --projekt /pfad/zum/projekt init --claude` entstehen der Vault, die Dashboard-Ansicht und die fünf Claude-Profile. Bestehende Dateien bleiben beim Initialisieren erhalten. In einem neuen Projekt die tatsächlichen Testbefehle in `Megamind-Vault/checks.json` eintragen. Danach lässt sich die CLI mit demselben Projektargument aus jedem Verzeichnis nutzen. Zum Aktualisieren CLI und Requirements austauschen und Änderungen an lokal angepassten Profilen einzeln übernehmen.

In Obsidian den Ordner `Megamind-Vault` als Vault öffnen, das Kernplugin Bases aktivieren und `Start.md` öffnen. Das Dashboard liest die Eigenschaften direkt aus den Aufgabendateien.

## Git und parallele Arbeit

Ein Arbeiter kann mit `git worktree add ../projekt-aufgabe -b aufgabe/name` einen eigenen Arbeitsbaum erhalten. Die koordinierende Sitzung führt Aufgabenübergaben im Hauptarbeitsbaum. Vor Freigabe den zu prüfenden Code in den Arbeitsbaum der Prüfung übernehmen. Das Verzeichnis-Lock koordiniert CLI-Schreibvorgänge innerhalb desselben Vaults. Änderungen über mehrere Git-Kopien werden mit Git zusammengeführt.

Im Megamind-Repository aktiviert `git config --local core.hooksPath .githooks` den mitgelieferten Pre-Commit-Test. Ein bestehender Hook-Pfad kann projektspezifische Prüfungen enthalten. In diesem Fall den Aufruf `python3 megamind.py check` in den vorhandenen Ablauf integrieren.

Die Entscheidungen zur Framework-Auswahl und der Stand der Abnahme stehen in [Phase 0](PHASE-0.md).
