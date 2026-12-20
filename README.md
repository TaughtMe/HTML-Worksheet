# HTML-Worksheet

## Vor dem Einsatz in LearningView

> **Für Lehrkräfte** · Kläre vor dem Einsatz mit echten Schülerdaten, welche Variante deine Schule erlaubt. Nutze bis dahin nur erfundene Testkonten. Die Bestätigung im Werkzeug ersetzt keine schulische Freigabe.

[Offizielle Einbindungslinks und HTML-Downloads](https://taughtme.github.io/HTML-Worksheet/)

| Variante | Wer aktualisiert das Werkzeug? | Was bedeutet das für den Datenschutz? |
| --- | --- | --- |
| LearningView per URL | Die veröffentlichte Version wird automatisch geladen. | GitHub Pages liefert den Code und protokolliert die IP-Adresse. Wer den Code veröffentlichen darf, kann in späteren Versionen ändern, wie freigegebene Daten verarbeitet werden. |
| HTML-Upload in LearningView | Die Lehrkraft ersetzt die Datei im bestehenden Plugin. | Die hochgeladene Version läuft ohne Abruf bei GitHub Pages. Prüfe die Herkunft vor jedem Upload. |
| [Eigenständige PWA](https://html-arbeitsblatt-app.pages.dev/) | Die App hat einen eigenen Updateweg. | Hefte bleiben im Browserprofil des Geräts. Es gibt keine Verbindung zu den LearningView-Kursdaten. |

**Welche Daten sind zugänglich?** Beide Plugins speichern Kursstruktur, Antworten und Rückmeldungen in LearningView. Die Anwendung verarbeitet sie im Browser im Klartext. Lernende erhalten gemeinsame Kursinhalte und ihre eigenen Daten. Lehrkräfte erhalten nach Freigabe Namen und Konto-IDs der Kursliste. Beim Öffnen von „Arbeitsstand“ lädt das Werkzeug die gespeicherten Datensätze der Kurskonten für dieses Plugin. Darin können Antworten aus mehreren Heften enthalten sein. Der aktuelle Code sendet diese Antworten nicht an GitHub.

**Bestätigung pro Lehrkraft, Kurs und Plugin.** LearningView prüft bei jedem Öffnen die Berechtigung und übermittelt nach eigener Freigabe die Lehrkraftkennung zusammen mit der Kursliste. Erst damit kann das Plugin die gespeicherte Bestätigung prüfen. Bei Abbruch sind Kennung und Kursliste bereits eingegangen. Hefte und Arbeitsstände werden dann nicht geladen.

- **Bestätigung merken** speichert einen aus der Kennung abgeleiteten Prüfwert und die bestätigte Version im gemeinsamen Lehrkraftbereich von LearningView. Das gilt auch auf einem anderen Gerät. Berechtigte Lehrkräfte können diesen Bereich technisch lesen und ändern. Der Eintrag ist eine Erinnerung und kein Nachweis einer Einwilligung.
- Beim **URL-Plugin** erscheint der Hinweis nach jedem Update der Anwendung erneut. Beim **HTML-Upload** erscheint er erneut, wenn sich die Datenschutzhinweise ändern. Ältere Dateien musst du zuerst im bestehenden Plugin ersetzen.
- **Nur diesmal** gilt bis zum Schließen. Fehlt die Lehrkraftkennung, kann das Plugin die Bestätigung nicht dauerhaft zuordnen. Über **? → Datenschutz und Bestätigung → Bestätigung zurücksetzen** kannst du deine gespeicherte Bestätigung für diesen Kurs entfernen.

**Wer kann den Code ändern?** Andere können den öffentlichen Code kopieren und veränderte Versionen anbieten. Für Änderungen an der offiziellen Veröffentlichung sind entsprechende Schreibrechte nötig. Das öffentliche Repository gibt keinen Zugriff auf die Kursdaten. Verwende nur Links unter `https://taughtme.github.io/HTML-Worksheet/`. Der Wechsel zu einer neuen Installation überträgt vorhandene Daten nicht automatisch.

[LearningView-Datenzugriff](https://learningview.org/tools-api.php) · [GitHub Pages und IP-Adressen](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) · [Repository-Rechte](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/repository-access-and-collaboration/permission-levels-for-a-personal-account-repository)

## Eigenständige App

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
