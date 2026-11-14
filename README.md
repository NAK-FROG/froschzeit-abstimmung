# Abstimmung Gastbezirke Froschzeit

Abstimmungs-Tool im Stimmzettel-Look (Plakat-Schrift, Sticker, Stempel), mit Logo und Hintergrund aus dem Froschzeit-Programm ([[froschzeit-2026-programm]]). Bezirke und Karte kommen aus `public/bezirke.geojson` (Kopie von `../nak-bezirke.geojson`, `karte-neu-bauen.command` aktualisiert beide). Hintergrund zur Entscheidung: [[protokoll-2026-10-01-jugendorga]] (B2 und B3, Mindestbelegung Langenhard 60 Personen).

## Starten

Doppelklick auf `abstimmung-starten.command`. Öffnet die Leitungsseite mit QR-Code. Handys im selben WLAN scannen den Code und stimmen ab. Beenden: Terminal-Fenster schließen oder Ctrl+C.

- Abstimmen: `http://localhost:8080/` (bzw. die WLAN-Adresse auf der Leitungsseite)
- Leitung: `http://localhost:8080/admin.html`, ohne Schlüssel nur auf dem Rechner, auf dem der Server läuft
- Stimmen: `daten/stimmen.json`. „Alle Stimmen löschen“ legt vorher eine Sicherung `daten/stimmen-sicherung-….json` an.

## Regeln (stehen auch auf der Seite)

1. Eine Stimme pro Gerät, anonym. Nicht änderbar.
2. **Frage 1:** Wie viele Bezirke zusätzlich zu Lörrach (0 bis 3)? Es gilt der Median, bei gerader Stimmenzahl die kleinere der beiden mittleren Stimmen. Lieber zu wenige anfragen als zu viele, nachfragen geht immer.
3. **Frage 2:** Bis zu 3 Bezirke, jeder nur einmal, alle Stimmen gleich viel wert. Lörrach (gesetzt) und Freiburg/Offenburg (wir selbst) sind nicht wählbar, auf der Karte orange markiert. Einstellbar über `GESETZT` in `server.mjs`.
4. **Ergebnis:** Die N Bezirke mit den meisten Stimmen werden angefragt (N = Ergebnis Frage 1). Der Rest bildet die Nachrückliste. Gleichstand an der Grenze: Stichwahl per Handzeichen.
5. Den Live-Stand (Median, Rangliste) sehen alle, sobald jemand abstimmt. Die einzelnen Zettel (anonym) erst, wenn die Leitung schließt. Die Leitung kann den Live-Stand auch verbergen.
6. Anfrage ist keine Zusage. Sagt ein Bezirk ab, wird der nächste auf der Rangliste gefragt.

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
- Online ist die IP-Sperre aus: Am Abend hängen alle Handys im selben WLAN an einer IP. Es zählen Browser-Speicher und Cookie. Deshalb: Zahl der Zettel mit den Anwesenden abgleichen.
- Nach 15 Minuten ohne Zugriff schläft der Dienst, der erste Aufruf dauert dann bis zu einer Minute. Vor der Abstimmung die Leitungsseite einmal öffnen.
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
