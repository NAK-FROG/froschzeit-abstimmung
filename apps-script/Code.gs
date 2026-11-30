/** @OnlyCurrentDoc */
// Das Skript darf nur auf dieses eine Sheet zugreifen, nicht auf andere Dateien im Drive.

/**
 * Abstimmung Gastbezirke Froschzeit – Speicher in diesem Google Sheet.
 *
 * Einrichten (einmalig):
 * 1. Dieses Skript im Sheet unter Erweiterungen → Apps Script einfügen, speichern.
 * 2. Oben die Funktion „einrichten“ auswählen → Ausführen → Zugriff erlauben.
 *    Danach gibt es die Blätter „Stimmen“ und „Leitung“ (dort steht der Leitungs-Schlüssel).
 * 3. Bereitstellen → Neue Bereitstellung → Typ „Web-App“
 *    Ausführen als: Ich · Zugriff: Jeder → Bereitstellen → Web-App-URL kopieren.
 *
 * Die Seite (GitHub Pages) spricht nur mit dieser Web-App. Die Stimmen stehen im Blatt „Stimmen“.
 * Nach einer Code-Änderung: Bereitstellen → Bereitstellungen verwalten → Bearbeiten → Neue Version.
 */

// ---------- Einstellungen ----------
const GESETZT = ['Lörrach', 'Freiburg/Offenburg']; // nicht wählbar
const MAX_BEZIRKE = 3;
const ANZAHL_OPTIONEN = [0, 1, 2, 3];
// Wählbare Bezirke (aus der Karte, ohne GESETZT). Ändert sich die Karte, hier anpassen.
const WAEHLBAR = ["Albstadt/Tübingen","Augsburg/Nördlingen","Backnang","Bietigheim-Bissingen","Bretten/Bruchsal","Calw","Dornhan/Villingen-Schwenningen","Erlangen/Würzburg","Esslingen/Stuttgart-Degerloch","Freudenstadt","Göppingen/Kirchheim","Heidelberg","Heidenheim","Heilbronn","Karlsruhe","Kempten","Lyon-Mulhouse","Mannheim/Weinheim","Memmingen","Merlebach","Nagold","Nürtingen","Pforzheim","Ravensburg","Reutlingen","Schwäbisch Gmünd","Schwäbisch Hall","Sindelfingen","Söllingen","Strasbourg","Stuttgart-Bad Cannstatt","Stuttgart/Fellbach","Stuttgart/Leonberg","Stuttgart/Ludwigsburg","Tuttlingen","Ulm"];

const KOPF = ['Zeit', 'Geräte-Kennung', 'Frage 1: zusätzliche Bezirke', 'Bezirk 1', 'Bezirk 2', 'Bezirk 3', 'Nachricht'];
const MAX_NACHRICHT = 500;
const P = PropertiesService.getScriptProperties();
const CACHE = CacheService.getScriptCache();
const CACHE_KEY = 'zettel';

// ---------- Einrichten ----------
function einrichten() {
  blatt();
  if (!P.getProperty('offen')) P.setProperty('offen', 'true');
  if (!P.getProperty('sichtbar')) P.setProperty('sichtbar', 'true');
  let key = P.getProperty('LEITUNG_KEY');
  if (!key) { key = Utilities.getUuid().replace(/-/g, ''); P.setProperty('LEITUNG_KEY', key); }
  const ss = SpreadsheetApp.getActive();
  const l = ss.getSheetByName('Leitung') || ss.insertSheet('Leitung');
  l.getRange('A1:B3').setValues([
    ['Leitungs-Schlüssel', key],
    ['Wofür', 'Auf der Leitungsseite (admin.html) einmal eingeben.'],
    ['Hinweis', 'Dieses Blatt nicht teilen. Neuer Schlüssel: Zelle leeren ist wirkungslos, stattdessen Funktion neuerSchluessel ausführen.'],
  ]);
  l.autoResizeColumns(1, 2);
  Logger.log('Fertig. Leitungs-Schlüssel steht im Blatt „Leitung“.');
}
function neuerSchluessel() {
  P.deleteProperty('LEITUNG_KEY');
  einrichten();
}

// ---------- Web-App ----------
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.a === 'status') return aus(status(false, p.token));
  return aus({ fehler: 'Unbekannte Anfrage.', code: 400 });
}
function doPost(e) {
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (err) { return aus({ fehler: 'Anfrage konnte nicht gelesen werden.', code: 400 }); }
  if (b.a === 'stimme') return aus(stimme(b));
  if (b.a === 'admin') return aus(admin(b));
  return aus({ fehler: 'Unbekannte Anfrage.', code: 400 });
}
function aus(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// ---------- Daten ----------
function blatt() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName('Stimmen');
  if (!sh) {
    sh = ss.insertSheet('Stimmen', 0);
    sh.appendRow(KOPF);
    sh.setFrozenRows(1);
    sh.getRange('1:1').setFontWeight('bold');
  }
  // Spalte „Nachricht“ nachrüsten, falls das Blatt älter ist
  if (sh.getRange(1, KOPF.length).getValue() !== KOPF[KOPF.length - 1]) sh.getRange(1, 1, 1, KOPF.length).setValues([KOPF]);
  return sh;
}
function zettelFrisch() {
  const sh = blatt();
  const n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, KOPF.length).getValues()
    .filter(r => r[1] !== '')
    .map(r => ({ token: String(r[1]), anzahl: r[2] === '' ? null : Number(r[2]), bezirke: [r[3], r[4], r[5]].map(String).filter(x => x), nachricht: String(r[6] || '') }));
}
function zettel() {
  const c = CACHE.get(CACHE_KEY);
  if (c) return JSON.parse(c);
  const z = zettelFrisch();
  try { CACHE.put(CACHE_KEY, JSON.stringify(z), 30); } catch (err) {}
  return z;
}
function zustand() {
  const ende = P.getProperty('ende') || null;
  const offen = P.getProperty('offen') !== 'false' && !(ende && Date.now() >= Date.parse(ende));
  return { offen: offen, ende: ende, sichtbar: P.getProperty('sichtbar') !== 'false' };
}

// ---------- Auswertung ----------
// Frage 1: Median (bei gerader Anzahl die kleinere der beiden mittleren Stimmen)
// Frage 2: jede Stimme zählt gleich, Rangliste nach Stimmen
function auswertung(liste) {
  const anzahlVerteilung = {};
  ANZAHL_OPTIONEN.forEach(n => { anzahlVerteilung[n] = 0; });
  // Frage 1 ist freiwillig: nur beantwortete Zettel zählen für Verteilung und Median
  liste.forEach(z => { if (z.anzahl !== null) anzahlVerteilung[z.anzahl]++; });
  const sortiert = liste.map(z => z.anzahl).filter(a => a !== null).sort((a, b) => a - b);
  const median = sortiert.length ? sortiert[Math.floor((sortiert.length - 1) / 2)] : null;

  const zaehler = {};
  liste.forEach(z => z.bezirke.forEach(b => { zaehler[b] = (zaehler[b] || 0) + 1; }));
  const rangliste = Object.keys(zaehler)
    .map(b => ({ bezirk: b, stimmen: zaehler[b] }))
    .sort((a, b) => b.stimmen - a.stimmen || a.bezirk.localeCompare(b.bezirk, 'de'));

  let gleichstand = null;
  if (median && rangliste.length > median) {
    const grenze = rangliste[median - 1].stimmen;
    if (rangliste[median].stimmen === grenze) gleichstand = rangliste.filter(r => r.stimmen === grenze).map(r => r.bezirk);
  }
  const tie = gleichstand || [];
  rangliste.forEach((r, i) => { r.status = tie.indexOf(r.bezirk) >= 0 ? 'stichwahl' : i < (median || 0) ? 'anfragen' : 'nachruecker'; });

  const anonym = liste
    .map(z => ({ anzahl: z.anzahl, bezirke: z.bezirke.slice().sort((a, b) => a.localeCompare(b, 'de')) }))
    .sort((a, b) => (a.anzahl === null ? -1 : a.anzahl) - (b.anzahl === null ? -1 : b.anzahl) || a.bezirke.join().localeCompare(b.bezirke.join(), 'de'));

  return {
    stimmzettel: liste.length, anzahlVerteilung: anzahlVerteilung, median: median,
    bezirkeStimmen: liste.reduce((s, z) => s + z.bezirke.length, 0),
    rangliste: rangliste, gleichstand: gleichstand, zettel: anonym,
    // Nachrichten alphabetisch, damit die Reihenfolge nichts über die Zettel verrät
    nachrichten: liste.map(z => z.nachricht).filter(x => x).sort((a, b) => a.localeCompare(b, 'de')),
  };
}

// Öffentlich: Live-Stand, die einzelnen Zettel erst nach Schluss
function status(istAdmin, token) {
  const z = zustand();
  const liste = zettel();
  let ergebnis = null;
  if (z.sichtbar || istAdmin) {
    ergebnis = auswertung(liste);
    if (z.offen && !istAdmin) ergebnis.zettel = null;
    if (!istAdmin) delete ergebnis.nachrichten; // Nachrichten liest nur das Frogerteam
  }
  return {
    gesetzt: GESETZT, maxBezirke: MAX_BEZIRKE, anzahlOptionen: ANZAHL_OPTIONEN,
    offen: z.offen, ende: z.ende, ergebnisSichtbar: z.sichtbar,
    stimmzettel: liste.length, ergebnis: ergebnis,
    abgestimmt: Boolean(token) && liste.some(x => x.token === token),
    speicher: 'google',
  };
}

// ---------- Stimme abgeben ----------
function stimme(b) {
  const token = String(b.token || '');
  const anzahl = (b.anzahl === null || b.anzahl === undefined || b.anzahl === '') ? null : Number(b.anzahl);
  const bezirke = Array.isArray(b.bezirke) ? b.bezirke.map(String) : [];
  let nachricht = String(b.nachricht || '').replace(/\s+/g, ' ').trim().slice(0, MAX_NACHRICHT);
  if (/^[=+\-@]/.test(nachricht)) nachricht = "'" + nachricht; // keine Formeln im Sheet
  if (anzahl === null && !bezirke.length && !nachricht) return { fehler: 'Bitte mindestens eine Frage beantworten.', code: 400 };
  if (!zustand().offen) return { fehler: 'Die Abstimmung ist geschlossen.', code: 403 };
  if (!/^[a-z0-9-]{16,64}$/i.test(token)) return { fehler: 'Ungültige Geräte-Kennung.', code: 400 };
  if (anzahl !== null && ANZAHL_OPTIONEN.indexOf(anzahl) < 0) return { fehler: 'Ungültige Antwort bei Frage 1.', code: 400 };
  if (bezirke.length > MAX_BEZIRKE) return { fehler: 'Höchstens ' + MAX_BEZIRKE + ' Bezirke.', code: 400 };
  if (new Set(bezirke).size !== bezirke.length) return { fehler: 'Jeder Bezirk nur einmal.', code: 400 };
  const fix = bezirke.find(x => GESETZT.indexOf(x) >= 0);
  if (fix) return { fehler: fix + ' ist schon gesetzt.', code: 400 };
  if (!bezirke.every(x => WAEHLBAR.indexOf(x) >= 0)) return { fehler: 'Unbekannter Bezirk.', code: 400 };

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return { fehler: 'Gerade viel los. Bitte nochmal abstempeln.', code: 503 };
  try {
    const liste = zettelFrisch();
    if (liste.some(x => x.token === token)) return { fehler: 'Von diesem Gerät wurde bereits abgestimmt.', code: 409 };
    const zeile = [new Date(), token, anzahl === null ? '' : anzahl].concat([0, 1, 2].map(i => bezirke[i] || ''), [nachricht]);
    blatt().appendRow(zeile);
    SpreadsheetApp.flush();
    CACHE.remove(CACHE_KEY);
    return { ok: true, stimmzettel: liste.length + 1 };
  } finally {
    lock.releaseLock();
  }
}

// ---------- Leitung ----------
function admin(b) {
  const key = P.getProperty('LEITUNG_KEY');
  if (!key || String(b.key || '') !== key) {
    Utilities.sleep(800); // bremst Raten
    return { fehler: b.key ? 'Schlüssel stimmt nicht.' : 'Leitungs-Schlüssel nötig.', code: 401, schluessel: true };
  }
  const a = b.aktion;
  if (a === 'oeffnen') {
    P.setProperty('offen', 'true');
    const ende = P.getProperty('ende');
    if (ende && Date.parse(ende) <= Date.now()) P.deleteProperty('ende'); // abgelaufene Frist aufheben
  } else if (a === 'schliessen') P.setProperty('offen', 'false');
  else if (a === 'zeigen') P.setProperty('sichtbar', 'true');
  else if (a === 'verbergen') P.setProperty('sichtbar', 'false');
  else if (a === 'ende') {
    if (b.ende && isNaN(Date.parse(b.ende))) return { fehler: 'Ungültige Frist.', code: 400 };
    if (b.ende) {
      P.setProperty('ende', new Date(b.ende).toISOString());
      if (Date.parse(b.ende) > Date.now()) P.setProperty('offen', 'true');
    } else P.deleteProperty('ende');
  } else if (a === 'zuruecksetzen') {
    const lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
      const sh = blatt();
      if (sh.getLastRow() > 1) {
        const name = 'Sicherung ' + Utilities.formatDate(new Date(), 'Europe/Berlin', 'yyyy-MM-dd HH:mm:ss');
        sh.copyTo(SpreadsheetApp.getActive()).setName(name);
        sh.getRange(2, 1, sh.getLastRow() - 1, KOPF.length).clearContent();
      }
      P.setProperty('offen', 'true');
      P.setProperty('sichtbar', 'true');
      P.deleteProperty('ende');
      CACHE.remove(CACHE_KEY);
    } finally { lock.releaseLock(); }
  } else if (a) return { fehler: 'Unbekannte Aktion.', code: 400 };
  return status(true, null);
}
