# Abstimmung Gastbezirke Froschzeit

Abstimmungs-Tool im Stimmzettel-Look (Plakat-Schrift, Sticker, Stempel), mit Logo und Hintergrund aus dem Froschzeit-Programm ([[froschzeit-2026-programm]]). Bezirke und Karte kommen aus `public/bezirke.geojson` (Kopie von `../nak-bezirke.geojson`, `karte-neu-bauen.command` aktualisiert beide). Hintergrund zur Entscheidung: [[protokoll-2026-10-01-jugendorga]] (B2 und B3, Mindestbelegung Langenhard 60 Personen).

## Starten

Die Abstimmung läuft **dauerhaft online** (siehe unten). Lokal zum Ausprobieren: Doppelklick auf `abstimmung-starten.command`, öffnet die Leitungsseite. Beenden: Terminal-Fenster schließen oder Ctrl+C.

- Abstimmen lokal: `http://localhost:8080/`
- Leitung: `http://localhost:8080/admin.html`, ohne Schlüssel nur auf dem Rechner, auf dem der Server läuft
- Stimmen: `daten/stimmen.json`. „Alle Stimmen löschen“ legt vorher eine Sicherung `daten/stimmen-sicherung-….json` an.

## Regeln (stehen auch auf der Seite)

1. Eine Stimme pro Gerät, anonym. Nicht änderbar.
2. **Frage 1:** Wie viele Bezirke zusätzlich zu Lörrach (0 bis 3)? Es gilt der Median, bei gerader Stimmenzahl die kleinere der beiden mittleren Stimmen. Lieber zu wenige anfragen als zu viele, nachfragen geht immer.
3. **Frage 2:** Bis zu 3 Bezirke, jeder nur einmal, alle Stimmen gleich viel wert. Lörrach (gesetzt) und Freiburg/Offenburg (wir selbst) sind nicht wählbar, auf der Karte orange markiert. Einstellbar über `GESETZT` in `server.mjs`.
4. **Ergebnis:** Die N Bezirke mit den meisten Stimmen werden angefragt (N = Ergebnis Frage 1). Der Rest bildet die Nachrückliste. Gleichstand an der Grenze: Die Jugendorga entscheidet.
5. Den Live-Stand (Median, Rangliste) sehen alle, sobald jemand abstimmt. Die einzelnen Zettel (anonym) erst, wenn die Leitung schließt. Die Leitung kann den Live-Stand auch verbergen.
6. **Frist:** Auf der Leitungsseite „Abstimmen bis …“ setzen. Danach schließt die Abstimmung von selbst, und alle Zettel werden sichtbar. „Wieder öffnen“ hebt eine abgelaufene Frist auf.
7. Anfrage ist keine Zusage. Sagt ein Bezirk ab, wird der nächste auf der Rangliste gefragt.

## Grenzen

- Eine Stimme pro Gerät: geprüft über Browser-Speicher, Cookie und IP-Adresse. Im lokalen WLAN hat jedes Gerät eine eigene IP, deshalb hilft auch ein privater Tab oder ein anderer Browser nicht. Ein zweites Gerät schon, daher die Zahl der Stimmen mit den Anwesenden abgleichen.
- Wer kein Handy hat, braucht ein fremdes Gerät, das noch nicht abgestimmt hat.
- Lokal gespeichert werden IP und Cookie (nur zur Sperre). Ergebnis, Stimmzettel-Liste und CSV enthalten sie nicht.
- Leaflet, QR-Code und Schriften liegen in `public/vendor/` (kein Google-Fonts-Abruf). Nur die Kartenkacheln kommen von OpenStreetMap. Ohne Internet bleibt die Karte grau, die Bezirksflächen und die Liste funktionieren.

## Ergebnis speichern

- Leitungsseite → „Ergebnis speichern“: Notiz (.md, Obsidian-fertig), Tabelle (.csv), Daten (.json). Geht jederzeit, auch als Zwischenstand.
- Direkt in den Vault: Doppelklick auf `ergebnis-sichern.command` legt `ergebnisse/gastbezirke-ergebnis-<datum-zeit>.md` und `.json` an. Braucht `.env.cloud` (siehe unten), sonst fragt es den lokalen Server.

## Online (Render + Turso)

Gleiches Muster wie der Immobilien-Analyzer ([[deployment-architektur-render]]): App kostenlos auf Render, Stimmen in Turso (SQLite in der Cloud), weil Render Free keine Festplatte hat.

- **Live:** https://froschzeit-abstimmung.onrender.com (Leitung: `/admin.html`) · Render-Dienst `srv-dbsd5vei0phs73cq0ulg` (Free, Frankfurt) · Turso-Datenbank `froschzeit-abstimmung` (Konto oliver-leder, AWS Frankfurt). Eingerichtet 14.11.2026.
- Repo: `NAK-FROG/froschzeit-abstimmung` (öffentlich, enthält keine Stimmen und keine Zugangsdaten). Git-Ordner liegt außerhalb von iCloud: `~/Code/git/froschzeit-abstimmung.git`.
- `render.yaml` legt den Dienst an (Free, Frankfurt). Render hängt über die öffentliche Repo-Adresse dran, weil die Render-GitHub-App nur Oliver-Leder sieht: **kein Auto-Deploy**, nach einem Push in Render auf *Manual Deploy* klicken.
- Umgebungsvariablen: `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` (aus Turso), `LEITUNG_KEY` (erzeugt Render, steht unter *Environment*).
- Online ist die IP-Sperre aus: Geschwister im selben Heim-WLAN oder viele Handys im Mobilfunk teilen sich eine IP und würden sich sonst gegenseitig sperren. Es zählen Browser-Speicher und Cookie. Wer es drauf anlegt (privates Fenster, zweiter Browser), kann mehrfach abstimmen. Deshalb die Zahl der Zettel mit der Zahl der Jugendlichen vergleichen.
- Nach 15 Minuten ohne Zugriff schläft der Dienst. Wer dann den Link öffnet, wartet bis zu einer Minute (Render zeigt eine Ladeseite). Danach geht es flüssig. Ein Dauer-Ping ist bewusst nicht eingerichtet: Render Free hat 750 Stunden pro Monat für alle Dienste zusammen, der Immobilien-Analyzer braucht davon auch etwas.
- „Alles löschen“ legt online vorher eine Sicherung in der Turso-Tabelle `sicherungen` an.

**Einmalig einrichten**

1. Turso (https://app.turso.tech): neue Datenbank `froschzeit-abstimmung`, Region Frankfurt. Dann „Create Token“ (Read & Write).
2. Render: *New → Blueprint* → Repo `NAK-FROG/froschzeit-abstimmung`. Bei der Abfrage `TURSO_DATABASE_URL` (`libsql://…turso.io`) und `TURSO_AUTH_TOKEN` einfügen.
3. Nach dem Deploy unter *Environment* den `LEITUNG_KEY` kopieren → Passwortmanager. Auf `<adresse>/admin.html` einmal eingeben.
4. Für `ergebnis-sichern.command` im Ordner `abstimmung/` eine Datei `.env.cloud` anlegen (steht in `.gitignore`):
   ```
   ABSTIMMUNG_URL=https://<dienst>.onrender.com
   LEITUNG_KEY=<Schlüssel aus Render>
   ```

**Code ändern:** im Vault bearbeiten, dann `git add -A && git commit -m …`. Pushen als NAK-FROG: `gh auth switch -u NAK-FROG && git -c credential.helper='!gh auth git-credential' push; gh auth switch -u Oliver-Leder`. Danach in Render *Manual Deploy → Deploy latest commit*.
