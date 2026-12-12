# iPad-Probelauf vor der ersten Unterrichtsstunde

Stand: 12. Dezember 2026. Ziel ist zunächst iPad/Safari. Die folgenden Schritte sind ein noch auszuführender Gerätetest, kein bereits bestandener Nachweis. Bis zur dokumentierten Sicherheits- und Geräteabnahme ausschließlich erfundene Antworten verwenden.

## Vorbereitung durch die Lehrkraft

1. Die geprüfte App-Version unter einer erreichbaren HTTPS-Adresse bereitstellen. Auf dem iPad genau diese Adresse in Safari öffnen. `127.0.0.1:4174` verweist auf das iPad selbst, nicht auf den Entwicklungsrechner.
2. Dasselbe Browserprofil und dieselbe App-Adresse verwenden. Ein anderer Browser, privates Surfen oder eine andere Adresse stellt nicht automatisch dieselben Arbeitshefte bereit.
3. Das vorgesehene HTML-Arbeitsblatt in der Dateien-App verfügbar machen. Zuerst mit dem [synthetischen Beispielblatt](../tests/fixtures/demo-strict-fields.html), anschließend mit dem tatsächlich vorgesehenen Unterrichtsblatt und erfundenen Antworten testen.
4. App-Version, iPad-Modell, iPadOS-Version und verwendete Adresse im Prüfprotokoll unten eintragen. Prüfen, ob **App-Dateien lokal verfügbar** angezeigt wird. Diese Anzeige betrifft App-Dateien; Antwortsicherung ist ein eigener Vorgang.

## Installation auf dem Home-Bildschirm nach Bereitstellung

Die freigegebene HTTPS-Adresse in Safari öffnen. Über **Teilen** und gegebenenfalls **Mehr** den Eintrag **Zum Home-Bildschirm** wählen. Die Menübezeichnung kann mit der iPadOS-Version variieren; siehe [Apple: Website auf dem iPad in eine App verwandeln](https://support.apple.com/de-at/guide/ipad/ipad8f1f7a29/ipados). Anschließend die App über das neue Symbol öffnen und den vollständigen Probelauf dort wiederholen. Die Installation selbst beweist weder Offline-Bereitschaft noch die Übernahme eines zuvor in Safari gespeicherten Arbeitshefts; bei Bedarf die exportierte Sicherung in diesem App-Kontext importieren.

## Vollständiger Probelauf

| Schritt | Beobachtbares Ergebnis |
|---|---|
| Arbeitsheft und Kapitel anlegen, **Blatt öffnen**, HTML-Datei wählen | Titel und Aufgaben erscheinen; keine Fehlermeldung. |
| Text, Auswahlfelder und die tatsächlichen interaktiven Aufgaben bearbeiten | Alle vorgesehenen Bedienelemente reagieren auf Berührung, auch mit geöffneter Bildschirmtastatur. Hoch- und Querformat ausprobieren. |
| Bei einem interaktiven Blatt eine Antwort ändern und sofort **Blatt schließen** wählen, danach erneut öffnen | Die letzte Antwort ist erhalten. Falls das Blatt fortlaufend schreibt, bleibt es bei der Fehlermeldung geöffnet. Die laufende Aktion beenden und erneut schließen. |
| **Jetzt speichern**, Bestätigung abwarten, **Blatt schließen** | Keine unbestätigten Änderungen oder Fehlermeldungen bleiben offen. |
| Dasselbe Blatt über seine Bibliothekskarte öffnen | Jede eingegebene Antwort und jeder benötigte Aufgabenfortschritt ist erhalten. Nicht erneut über **Blatt öffnen** importieren. |
| Safari vollständig schließen, erneut öffnen und das Blatt öffnen | Bestätigte Antworten sind weiterhin vorhanden. |
| **Arbeitskopie anlegen**, dort eine Antwort ändern | Original und Kopie bleiben unabhängig. |
| **PDF herunterladen** bzw. **PDF teilen** | Die Datei lässt sich in Dateien speichern und öffnen; alle benötigten Antworten sind lesbar und vollständig. Ein Datenbericht muss nicht dem HTML-Layout entsprechen. |
| **Sicherung exportieren**, Datei in Dateien aufbewahren, **Sicherung importieren** | Zusätzliche Kopien mit denselben Antworten erscheinen. Bestehende Bearbeitungen bleiben erhalten. |
| Nach erfolgreicher Vorbereitung Netzverbindungen ausschalten; Safari schließen und App erneut öffnen | App und gespeichertes Blatt öffnen ohne Netz. Eine weitere Antwort speichern, erneut öffnen und PDF herunterladen. Alle drei Aktionen funktionieren. |
| Netz wieder einschalten, Update bei geschlossenem Blatt prüfen | Nach einem tatsächlichen Versionswechsel bleiben Arbeitshefte und bestätigte Antworten erhalten. Ohne verfügbare neue Version ist dieser Schritt nicht geprüft. |

Bei einem Fehler diesen Ablauf nicht als bestanden markieren. Den betroffenen Schritt, die angezeigte Meldung und eine synthetische Beispieldatei festhalten. Keine echten Schülerantworten an Testberichte anhängen.

## Ablauf für Schülerinnen und Schüler nach Freigabe

1. Die von der Lehrkraft angegebene App-Adresse in Safari öffnen.
2. Das Arbeitsblatt einmal importieren und bearbeiten. Später über die Bibliothek weiterarbeiten.
3. Vor dem Verlassen **Jetzt speichern** antippen und die Bestätigung abwarten.
4. Zum Abgeben das PDF nach Vorgabe der Lehrkraft speichern oder teilen.
5. Zusätzlich regelmäßig **Sicherung exportieren**. Eine PDF-Datei kann nicht als bearbeitbares Arbeitsheft zurückimportiert werden.

Eine lokale Speicherbestätigung schützt nicht vor Geräteverlust, dem Löschen von Safari-Daten oder Speicherbereinigung durch das Betriebssystem. Auf gemeinsam genutzten Geräten gehören Browserprofil, Sicherungsablage und Löschverfahren zur Unterrichtsorganisation; die App hat keine Nutzerkonten oder Zugriffstrennung zwischen Personen desselben Profils.

## Grenzen des Arbeitsblattformats

- Nicht jede HTML-Datei ist kompatibel. Externe Skripte, eingebettete Webseiten und externe Medien werden nicht als allgemeines Unterrichtsformat unterstützt.
- Interaktive Blätter müssen ihren Fortschritt über unterstützte Formularfelder oder ihre eigene `localStorage`-Logik abbilden. Flüchtige JavaScript-Variablen, Canvas-Zeichnungen und beliebige DOM-Änderungen sind keine automatisch wiederherstellbaren Antworten.
- Der PDF-Export ist ein Text-/Antwortbericht. Grafiken, Canvas und das Originalseitenlayout werden nicht vollständig reproduziert. Deshalb das konkret verwendete Arbeitsblatt vorab einschließlich PDF prüfen.
- iPad-Dateiauswahl, native Freigabe, Speicherdruck und echte Offline-Neustarts sind nur durch einen realen Gerätetest nachweisbar.

## Prüfprotokoll

```text
Datum / prüfende Person:
App-Version / Commit:
HTTPS-Adresse:
iPad-Modell / iPadOS-Version:
Safari oder installierte Web-App:
Arbeitsblattdatei (nur synthetische Daten):
Import / Touch / Bildschirmtastatur:
Speichern / Wiederöffnen / Safari-Neustart:
Unabhängige Arbeitskopie:
PDF-Inhalt / Speichern in Dateien / Teilen:
Sicherungsdatei exportiert / wieder importiert:
Offline-Neustart / neue Antwort / Offline-PDF:
Tatsächliches Versionsupdate:
Fehler und noch nicht ausgeführte Schritte:
```
