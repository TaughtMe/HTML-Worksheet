# Arbeitsregeln

## Megamind-Aufträge

- Jeden Entwicklungsauftrag vor der Umsetzung in Megamind mit Risiko und beobachtbarem Abnahmeziel erfassen. Vom Projektordner aus `python -X utf8 tools/megamind/megamind.py liste` aufrufen; passende offene Aufgabe mit `kontext ID` lesen oder mit `neu TITEL --risiko niedrig|mittel|hoch --ziel ZIEL` anlegen.
- Übergaben mit `weiter ID --phase PHASE --rolle ROLLE --notiz BEFUND` protokollieren. Vor Abschluss die Phase `prüfen` mit Rolle `goldfisch` ausführen; sie führt die Projektprüfungen aus `Megamind-Vault/checks.json` aus. Fehlgeschlagene oder nicht ausführbare Prüfungen halten den Auftrag offen. Erst nach bestandenen Prüfungen und erfülltem Abnahmeziel als abgeschlossen melden.
- Einrichtung, Testvoraussetzungen und Befehle stehen in [docs/MEGAMIND.md](docs/MEGAMIND.md). Prüfbelege und offene Grenzen in der Aufgabenübergabe verlinken; bestehende unabhängige Sicherheitsreviews bleiben erforderlich.

## Umfang und Reihenfolge

- **Aktuelle Nutzerpriorität (5. November 2026):** den funktionalen MVP-Durchstich vom lokalen Speichern über Wiederöffnen bis zu PDF/offline und der Arbeitsheft-UI vorantreiben. Diese Priorität ersetzt die frühere Blockierung „erst vollständiges G1/G3, dann UI“ für die Entwicklungsreihenfolge. Sie erteilt keine Sicherheits-, Realgeräte- oder Produktfreigabe; deren Schutzregeln und Nachweise bleiben bestehen. Siehe [MVP-Inventur und Abnahmegrenzen](docs/FUNCTIONAL-MVP-INVENTORY.md) sowie den aktuellen Plan.

- Ausgangspunkt sind README.md und docs/PLAN.md; tatsächlicher Fortschritt steht in docs/STATUS.md und den Prüfberichten. Ein begrenzter lokaler RAM-Prototyp ist vorhanden. Keine vollständige technische Sicherheitsabnahme behaupten.
- Kleine Aufträge mit eigener ID, Abhängigkeiten, Dateibereich und beobachtbaren Abnahmekriterien verwenden. Ein Auftrag ist kein ganzer Meilenstein.
- Sicherheitsprototyp vor Persistenz; Persistenz vor PDF-Abnahme; PDF vor vollständiger Produktoberfläche.
- Sicherheitsmechanismen niemals für Kompatibilität lockern. Fehlgeschlagene Sicherheitskriterien blockieren die betroffene Freigabe.
- Untrusted HTML und Metadaten niemals in den privilegierten Host-DOM als ausführbaren Inhalt übernehmen.
- Keine Schülerdaten, Telemetrie, Secrets oder echten personenbezogenen Testdaten.

## Agenten

- Sol: gpt-6.1-sol. Standard medium, für Sicherheitscode und Persistenz high, für ungeklärte Isolations- und Browsergrenzen xhigh.
- Luna: gpt-6-luna. Standard low, für spezifizierte Testfixtures und abgegrenzte UI-Arbeit medium. Keine eigenständige Freigabe von Sicherheitsarchitektur, Migrationen oder Exportgrenzen.
- Astra: gpt-6-astra. Koordination nach Bedarf; technische Untersuchung nur bei dokumentierter Eskalation. Kein routinemäßiges Schreiben oder Review aller Dateien.
- Erst Luna → Sol eskalieren. Sol erhöht bei Bedarf von medium auf high/xhigh. Nach zwei erfolglosen, unterschiedlichen Lösungsversuchen oder einem ungelösten Architekturkonflikt an Astra übergeben. Keine riskanten Versuche erzwingen, um diese Zahl zu erreichen.
- Kritischen Code durch einen separaten Sol-Reviewauftrag prüfen. Das ersetzt weder unabhängige menschliche Sicherheitsprüfung noch reale Gerätetests.

## Zusammenarbeit und Abnahme

- Parallel nur nach festgelegtem Schnittstellenvertrag und mit getrennten Dateibereichen. Isolierte Branches/Worktrees verwenden; gemeinsame Schnittstellen sequenziell ändern.
- Zunächst höchstens zwei ausführende Agenten plus Koordination. Mehr Parallelität nur bei wirklich unabhängigen Aufgaben.
- Pro Auftrag Commit und Prüfbericht mit Befehlen, Ergebnissen, Browser-/Toolversionen und offenen Grenzen liefern. Nicht ausgeführte Tests ausdrücklich so kennzeichnen.
- Kritische Funktionen durch Regressionstests absichern. Screenshots und Dokumentation sind kein Sicherheitsnachweis.
- Abhängigkeiten und Lockfile gemeinsam ändern; CI-Aktionen auf überprüfte Commit-SHAs pinnen.
- Keine pauschale Aussage „sicher“, „offline-fähig“ oder „iPad-kompatibel“ ohne konkret zugehörige Testevidenz.
- Bei einer Eskalation unabhängige Arbeit fortsetzen; nur abhängige Aufgaben pausieren. Entscheidungen dokumentieren, keine zusätzliche Nutzerfreigabe für Routinearbeit erfinden.

## Aufwand und Wiederholbarkeit

- Neue Agenten erhalten standardmäßig nur Auftrag, relevante Dateipfade, Basiscommit und Abnahmekriterien (`fork_turns="none"`), nicht den gesamten Chat. Vorhandene Agenten für fachlich zusammenhängende Folgeaufträge wiederverwenden.
- Rückmeldungen auf Ergebnis, Commit, ausgeführte Prüfungen und Blocker begrenzen. Rohlogs in Artefakten ablegen; im Chat nur relevante Ausschnitte. Keine zusätzlichen Berichte, wenn ein bestehender Status-/Prüfbericht genügt.
- Zusammengehörige Fälle kohärent bündeln, statt Arbeit in vermeidbare Ein- oder Zwei-Testschritt-Pakete zu teilen. Evidenz und Status möglichst im Abschlusscommit festhalten; Zwischenberichte nur bei Blockern oder absehbar längeren Unterbrechungen.
- Inkrementelle Reviews auf ungeprüfte Deltas und relevante Schnittstellen konzentrieren; verpflichtende Sicherheitsreviews bleiben bestehen. Routinechecks und Logausgaben nicht unnötig wiederholen. Vorhandene Agenten/Checkpoints wiederverwenden und höchstens zwei ausführende Agenten mit getrennten Dateibereichen einsetzen.
- Bei einem Kontingentfehler denselben Agenten erneut prüfen und starten. Wird er erneut gesperrt, Auftrag pausieren; keine automatische Übernahme oder Modellersetzung ohne Nutzervorgabe.
- Modell und Reasoning-Stufe nach Aufgabenrisiko wählen. Routinearbeit Luna low/medium, gewöhnliche Integration Sol medium; high/xhigh nur für entsprechend anspruchsvolle Aufgaben. Ein unabhängiger Review kritischen Codes bleibt verpflichtend.
- Einmal erfolgreiche Checks für unveränderten Code nicht wiederholen. Nach Dokumentänderungen Links/Whitespace prüfen, nach Codeänderungen die betroffenen Regressionen; vollständigen Satz am Integrationsstand ausführen.
- Netzwerkoperationen getrennt von lokalen Änderungen ausführen. Kurze Requesttimeouts, keine automatischen Wiederholungen bei Berechtigungsfehlern. Nach dem ersten Blocker Ursache melden; eine fehlende Freigabe ist kein langsamer Download.
- Prozesssitzungen, Testharness und Installationscache wiederverwenden; keine parallelen Paketinstallationen. Tests automatisieren, statt Browserfälle wiederholt manuell abzuarbeiten.
- Agentenaufträge und zuletzt belegte Ergebnisse kurz in docs/STATUS.md führen. Geplante Einsparungen nicht als gemessene Tokenersparnis ausgeben.
