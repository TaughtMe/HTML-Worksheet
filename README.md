# HTML-Worksheet

Lokale Arbeitsblatt-App mit Arbeitsheften, gespeicherten Bearbeitungen, Sicherungsdateien und PDF-Berichten. Antworten liegen im Browserprofil des jeweiligen Geräts; es gibt keine Konten und keine Synchronisation.

**Zielgerät: iPad mit Safari. Die technische Umsetzung ist noch keine Freigabe für echte Schülerdaten.** Ein automatisierter WebKit-Test ersetzt keinen Test auf dem iPad. Den aktuellen Prüfumfang und offene Grenzen beschreibt [STATUS.md](docs/STATUS.md).

## Start am Entwicklungsrechner

Node.js 24 oder neuer und installierte npm-Abhängigkeiten werden benötigt:

```sh
npm ci
npm run build:app
npm run start:app
```

Öffne anschließend <http://127.0.0.1:4174>. Diese Adresse funktioniert nur auf dem Rechner, auf dem der Server läuft. Für iPads benötigt die App eine erreichbare HTTPS-Adresse. Das Cloudflare-Pages-Build liegt unter `apps/worksheet/dist/pages`.

## Hefte organisieren

Links über **+ Ordner** einen Ordner anlegen, rechts über **+ Arbeitsheft** ein Heft erstellen. Im geöffneten Heft fügt **Seite hinzufügen** ein HTML-Blatt in den jeweiligen Abschnitt ein. **+ Kapitel** vor einer Seite verschiebt sie und die folgenden Seiten bis zum nächsten Kapitel in einen neuen Abschnitt. Die Kapitelüberschrift klappt diesen Abschnitt auf oder zu. [Navigation und Sicherungen](apps/worksheet/README.md#hefte-und-kapitel).

## Ausprobieren und vorbereiten

Über **Erstellen** kannst du einen [Startprompt vorbereiten](apps/worksheet/README.md#arbeitsblätter-erstellen), das Prozentlabor direkt ausprobieren oder als HTML-Vorlage herunterladen. Unten zeigt die App die Versionsnummer. Ein Klick darauf zeigt die technische Buildnummer.

- [iPad-Probelauf und Unterrichtsvorbereitung](docs/IPAD-PROBELAUF.md)
- [Funktionen, Formate und technische Grenzen](apps/worksheet/README.md)
- [Beispielarbeitsblatt ohne externe Ressourcen](tests/fixtures/demo-strict-fields.html)
- [Entwicklungsstand und Nachweise](docs/STATUS.md)
- [Megamind-Aufträge und Projektprüfungen](docs/MEGAMIND.md)

Mit **Blatt öffnen** wird eine neue Bearbeitung angelegt. Eine vorhandene Bearbeitung über ihre Karte in der Bibliothek öffnen. Vor dem Beenden **Jetzt speichern** verwenden und die lokale Bestätigung abwarten. Regelmäßig eine **Sicherung exportieren**; ein PDF ersetzt keine wiederherstellbare Sicherung.

Das separate Sicherheitslabor startet mit `npm run build` und `npm start`. Seine [historische Testanleitung](docs/ERSTER-TEST.md) beschreibt den RAM-Laborpfad, nicht die persistente Arbeitsblatt-App.

Keine echten Schülerantworten, Zugangsdaten oder vertraulichen Materialien in Repository, Testberichte oder Beispieldateien aufnehmen. Browserdaten können gelöscht werden; Sicherungen müssen außerhalb des Browserprofils aufbewahrt werden.
