# Abstimmung Gastbezirke Froschzeit

Abstimmungs-Tool im Stimmzettel-Look (Plakat-Schrift, Sticker, Stempel), mit Logo und Hintergrund aus dem Froschzeit-Programm ([[froschzeit-2026-programm]]). Bezirke und Karte kommen aus `docs/bezirke.geojson` (Kopie von `../nak-bezirke.geojson`, `karte-neu-bauen.command` aktualisiert beide). Hintergrund zur Entscheidung: [[protokoll-2026-10-01-jugendorga]] (B2 und B3, Mindestbelegung Langenhard 60 Personen).

## Wo läuft was

- **Abstimmen:** https://nak-frog.github.io/froschzeit-abstimmung/
- **Leitung:** https://nak-frog.github.io/froschzeit-abstimmung/admin.html (Schlüssel steht im Sheet, Blatt „Leitung“)
- **Stimmen:** Google Sheet „Ergebnisse Abstimmung Bezirke“ (Konto frogorgateam), Blatt „Stimmen“. Freigabe auf „Eingeschränkt“ lassen, das Blatt „Leitung“ enthält den Schlüssel.
- **Speicher-Logik:** Apps Script im Sheet (*Erweiterungen → Apps Script*), Code in `apps-script/Code.gs`, als Web-App bereitgestellt (Ausführen als: Ich, Zugriff: Jeder). `@OnlyCurrentDoc`: Das Skript darf nur dieses eine Sheet lesen und schreiben.
- **Seite:** GitHub Pages aus dem Ordner `docs/` im Repo `NAK-FROG/froschzeit-abstimmung`. Die Web-App-URL steht in `docs/config.js`.

Umgestellt am 27.11.2026: Vorher liefen Render und Turso. Turso hatte kein Volumen mehr (verbraucht vom Immobilien-Analyzer), deshalb jetzt Google Sheet. Vorteil: Die Seite lädt sofort, kein Einschlafen wie bei Render.

## Regeln

Auf der Seite stehen oben nur drei Punkte: anonym, Anfrage ist keine Zusage, Frist. Intern gilt:

1. Eine Stimme pro Gerät, nicht änderbar. Alle drei Fragen sind freiwillig, abstempeln geht ab einer Antwort. Zettel ohne Antwort bei Frage 1 zählen nicht für den Median.
2. **Frage 1:** Wie viele Bezirke zusätzlich zu Lörrach (0 bis 3)? Es gilt der Median, bei gerader Stimmenzahl die kleinere der beiden mittleren Stimmen.
3. **Frage 2:** Bis zu 3 Bezirke, jeder nur einmal. Lörrach (gesetzt) und Freiburg/Offenburg (wir selbst) sind nicht wählbar. Einstellbar über `GESETZT` und `WAEHLBAR` in `apps-script/Code.gs`.
4. **Frage 3 (freiwillig):** „Möchtest du uns noch etwas für die nächste Froschzeit mitgeben?“, bis 500 Zeichen. Nur die Leitung sieht die Nachrichten (Leitungsseite, Export, Spalte „Nachricht“ im Sheet), alphabetisch und ohne Bezug zum Zettel.
5. **Ergebnis:** Die N Bezirke mit den meisten Stimmen werden angefragt (N = Ergebnis Frage 1), der Rest rückt nach. Gleichstand an der Grenze: Das Frogerteam entscheidet.
6. Den Live-Stand sehen alle. Die einzelnen Zettel (anonym) erst nach Schluss.
7. **Frist:** Sonntag, 6. Dezember 2026, 23:59 Uhr (gesetzt am 27.11.2026). Danach schließt die Abstimmung von selbst. Änderbar auf der Leitungsseite.
8. Anfrage ist keine Zusage. Sagt ein Bezirk ab, wird der nächste auf der Rangliste gefragt.

## Grenzen

- **Eine Stimme pro Gerät** über den Browser-Speicher. Ein privates Fenster oder ein zweiter Browser erlaubt eine weitere Stimme. Bewusst so gelassen (Entscheidung 27.11.2026): Mehrfachabstimmen wird nicht technisch verhindert. Bei Bedarf die Zahl der Zettel mit der Zahl der Jugendlichen vergleichen.
- Gespeichert werden nur Zeit, eine zufällige Geräte-Kennung und die Antworten. Keine Namen, keine IP.
- Der Live-Stand aktualisiert sich alle 20 Sekunden (Google-Kontingent schonen).
- Leaflet, QR-Code und Schriften liegen in `docs/vendor/` (kein Google-Fonts-Abruf). Nur die Kartenkacheln kommen von OpenStreetMap.

## Ergebnis speichern

- Leitungsseite → „Ergebnis speichern“: Notiz (.md, Obsidian-fertig), Tabelle (.csv), Daten (.json). Geht jederzeit, auch als Zwischenstand.
- Direkt in den Vault: Doppelklick auf `ergebnis-sichern.command` legt `ergebnisse/gastbezirke-ergebnis-<datum-zeit>.md` und `.json` an. Braucht `.env.cloud` (nicht im Repo) mit `FZ_API=<Web-App-URL>` und `LEITUNG_KEY=<Schlüssel aus dem Blatt Leitung>`.
- Rohdaten stehen jederzeit im Blatt „Stimmen“. „Alles löschen“ kopiert sie vorher in ein Blatt „Sicherung <Datum>“.

## Ändern

- **Seite** (`docs/`): im Vault bearbeiten. Bei Änderungen an CSS/JS die Versionsnummer `?v=…` in `docs/index.html` und `docs/admin.html` hochzählen, sonst zeigen Handys bis zu 10 Minuten die alte Fassung (Cache von GitHub Pages). Dann committen, als NAK-FROG pushen: `gh auth switch -u NAK-FROG && git -c credential.helper='!gh auth git-credential' push; gh auth switch -u Oliver-Leder`. GitHub Pages ist nach etwa einer Minute aktuell.
- **Skript** (`apps-script/Code.gs`): im Apps-Script-Editor einfügen, speichern, dann *Bereitstellen → Bereitstellungen verwalten → Bearbeiten → Version: Neue Version → Bereitstellen*. Die URL bleibt gleich.
- **Lokal ausprobieren** ohne Google: `docs/config.js` vorübergehend auf `''` setzen, `abstimmung-starten.command` doppelklicken (Stimmen dann in `daten/stimmen.json`).
