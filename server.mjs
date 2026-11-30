// Abstimmungs-Server Gastbezirke Froschzeit
// Lokal:  node server.mjs   (oder Doppelklick auf abstimmung-starten.command)
// Online laeuft die Seite auf GitHub Pages mit Google Apps Script (apps-script/Code.gs).
// Dieser Server ist nur noch zum lokalen Ausprobieren.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { randomUUID, timingSafeEqual, createHash } from 'node:crypto';
import { oeffneSpeicher, leer } from './speicher.mjs';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(DIR, 'docs');
const DATA = path.join(DIR, 'daten', 'stimmen.json');
const GEOJSON = path.join(PUBLIC, 'bezirke.geojson');
const PORT = Number(process.env.PORT || 8080);
const CLOUD = false; // nur noch lokal
// Schluessel fuer die Leitungsseite. Lokal ohne Schluessel: nur vom eigenen Rechner.
const LEITUNG_KEY = process.env.LEITUNG_KEY || '';

// ---------- Einstellungen ----------
// Nicht waehlbar: Lörrach ist gesetzt, Freiburg/Offenburg sind wir selbst
const GESETZT = ['Lörrach', 'Freiburg/Offenburg'];
const MAX_BEZIRKE = 3;                // Stimmen pro Person in Frage 2
const ANZAHL_OPTIONEN = [0, 1, 2, 3]; // Antworten auf Frage 1
// Eine Stimme pro Geraet: Browser-Speicher und Cookie, lokal zusaetzlich die IP.
// Online teilen sich viele Handys eine IP (gleiches WLAN, Mobilfunk), deshalb dort aus.
const IP_SPERRE = process.env.IP_SPERRE ? process.env.IP_SPERRE === '1' : !CLOUD;

// ---------- Bezirke aus der Karte ----------
const geo = JSON.parse(fs.readFileSync(GEOJSON, 'utf8'));
const ALLE_BEZIRKE = geo.features
  .filter(f => f.geometry.type !== 'Point')
  .map(f => f.properties.bezirk);
const WAEHLBAR = new Set(ALLE_BEZIRKE.filter(b => !GESETZT.includes(b)));

// ---------- Speicher ----------
const speicher = await oeffneSpeicher(DATA);
let state = await speicher.laden();

// Offen = von der Leitung geoeffnet und Frist (falls gesetzt) noch nicht vorbei
function istOffen() {
  return state.offen && !(state.ende && Date.now() >= Date.parse(state.ende));
}

// ---------- Auswertung ----------
// Frage 1: Median (bei gerader Anzahl die kleinere der beiden mittleren Stimmen)
// Frage 2: jede Stimme zaehlt gleich, Rangliste nach Stimmen
function auswertung() {
  const zettel = Object.values(state.stimmen);
  const anzahlVerteilung = Object.fromEntries(ANZAHL_OPTIONEN.map(n => [n, 0]));
  zettel.forEach(z => { if (z.anzahl !== null) anzahlVerteilung[z.anzahl]++; });
  const sortiert = zettel.map(z => z.anzahl).filter(a => a !== null).sort((a, b) => a - b);
  const median = sortiert.length ? sortiert[Math.floor((sortiert.length - 1) / 2)] : null;

  const zaehler = {};
  ALLE_BEZIRKE.forEach(b => { if (!GESETZT.includes(b)) zaehler[b] = 0; });
  zettel.forEach(z => z.bezirke.forEach(b => { zaehler[b]++; }));
  const rangliste = Object.entries(zaehler)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'de'))
    .map(([bezirk, stimmen]) => ({ bezirk, stimmen }));

  // Gleichstand an der Grenze erkennen
  let gleichstand = null;
  if (median && rangliste.length > median) {
    const grenze = rangliste[median - 1].stimmen;
    if (rangliste[median].stimmen === grenze) {
      gleichstand = rangliste.filter(r => r.stimmen === grenze).map(r => r.bezirk);
    }
  }
  const tie = new Set(gleichstand || []);
  rangliste.forEach((r, i) => { r.status = tie.has(r.bezirk) ? 'stichwahl' : i < (median || 0) ? 'anfragen' : 'nachruecker'; });

  // Anonyme Stimmzettel: ohne Geraete-Kennung und Zeit, nach Inhalt sortiert
  const anonym = zettel
    .map(z => ({ anzahl: z.anzahl, bezirke: [...z.bezirke].sort((a, b) => a.localeCompare(b, 'de')) }))
    .sort((a, b) => (a.anzahl ?? -1) - (b.anzahl ?? -1) || a.bezirke.join().localeCompare(b.bezirke.join(), 'de'));

  return {
    stimmzettel: zettel.length,
    anzahlVerteilung, median,
    bezirkeStimmen: zettel.reduce((s, z) => s + z.bezirke.length, 0),
    rangliste, gleichstand, zettel: anonym,
    nachrichten: zettel.map(z => z.nachricht).filter(Boolean).sort((a, b) => a.localeCompare(b, 'de')),
  };
}

// ---------- Geraete-Erkennung ----------
function ipVon(req) {
  const fwd = CLOUD && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return (fwd || req.socket.remoteAddress || '').replace(/^::ffff:/, '');
}
function cookieVon(req) {
  const m = /(?:^|;\s*)fz_geraet=([a-z0-9-]{16,64})/i.exec(req.headers.cookie || '');
  return m ? m[1] : null;
}
function hatAbgestimmt(req, token) {
  const ip = ipVon(req), ck = cookieVon(req);
  if (token && state.stimmen[token]) return true;
  return Object.values(state.stimmen).some(z => (ck && z.cookie === ck) || (IP_SPERRE && z.ip && z.ip === ip));
}

// Oeffentlich: Live-Stand, sofern nicht verborgen. Die einzelnen Zettel erst nach Schluss,
// damit niemand am Sprung der Liste ablesen kann, was eine bestimmte Person gerade gewaehlt hat.
function oeffentlicherStatus(admin = false) {
  let ergebnis = null;
  if (state.ergebnisSichtbar || admin) {
    ergebnis = auswertung();
    if (istOffen() && !admin) ergebnis.zettel = null;
    if (!admin) delete ergebnis.nachrichten;
  }
  return {
    gesetzt: GESETZT, maxBezirke: MAX_BEZIRKE, anzahlOptionen: ANZAHL_OPTIONEN,
    offen: istOffen(), ende: state.ende, ergebnisSichtbar: state.ergebnisSichtbar,
    stimmzettel: Object.keys(state.stimmen).length,
    ergebnis,
  };
}

// ---------- Leitung ----------
const fehlversuche = new Map(); // ip -> [zeitpunkte]
function istLokal(req) {
  const a = req.socket.remoteAddress || '';
  return !CLOUD && (a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1');
}
function gleich(a, b) {
  const h = s => createHash('sha256').update(String(s)).digest();
  return timingSafeEqual(h(a), h(b));
}
function leitung(req) {
  const key = req.headers['x-leitung'];
  if (LEITUNG_KEY && key) {
    const ip = ipVon(req), jetzt = Date.now();
    const liste = (fehlversuche.get(ip) || []).filter(t => jetzt - t < 10 * 60 * 1000);
    if (liste.length >= 10) return 'gesperrt';
    if (gleich(key, LEITUNG_KEY)) return 'ok';
    liste.push(jetzt); fehlversuche.set(ip, liste);
    return 'falsch';
  }
  return istLokal(req) ? 'ok' : 'fehlt';
}

function oeffentlicheAdresse() {
  return process.env.OEFFENTLICHE_URL || process.env.RENDER_EXTERNAL_URL || '';
}
function lanAdressen() {
  const pub = oeffentlicheAdresse();
  if (pub) return [pub.replace(/\/?$/, '/')];
  return Object.values(os.networkInterfaces()).flat()
    .filter(i => i && i.family === 'IPv4' && !i.internal).map(i => `http://${i.address}:${PORT}/`);
}

// ---------- Exporte ----------
const STATUS_TXT = { anfragen: 'anfragen', stichwahl: 'Stichwahl', nachruecker: 'Nachrücker' };
function csv() {
  const e = auswertung();
  const q = s => '"' + String(s).replace(/"/g, '""') + '"';
  const zeilen = ['Stimmzettel;Anzahl zusaetzlicher Bezirke;Bezirk 1;Bezirk 2;Bezirk 3'];
  e.zettel.forEach((z, i) => zeilen.push([i + 1, z.anzahl ?? '', ...[0, 1, 2].map(k => q(z.bezirke[k] || ''))].join(';')));
  zeilen.push('', 'Platz;Bezirk;Stimmen;Status');
  e.rangliste.forEach((r, i) => zeilen.push([i + 1, q(r.bezirk), r.stimmen, STATUS_TXT[r.status]].join(';')));
  return '﻿' + zeilen.join('\r\n');
}
function fristText(iso) {
  return new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Berlin' }).format(new Date(iso));
}
function zeitstempel() {
  return new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Berlin' }).format(new Date());
}
function exportJson() {
  return JSON.stringify({ stand: new Date().toISOString(), offen: istOffen(), ende: state.ende, gesetzt: GESETZT, ...auswertung() }, null, 2);
}
function markdown() {
  const e = auswertung();
  const heute = new Date().toISOString().slice(0, 10);
  const z = [
    '---',
    `datum: ${heute}`,
    'tags: [froschzeit, jugendorga, abstimmung]',
    '---',
    '',
    '# Abstimmung Gastbezirke Froschzeit 2027',
    '',
    `Stand ${zeitstempel()} · Abstimmung ${istOffen() ? '**noch offen**, Zwischenstand' : 'geschlossen'}${state.ende ? ' · Frist ' + fristText(state.ende) : ''} · ${e.stimmzettel} Stimmzettel`,
    '',
    `Gesetzt: ${GESETZT.join(', ')}. Bezug: [[protokoll-2026-10-01-jugendorga]], [[froschzeit-2026-programm]].`,
    '',
    '## Frage 1: Wie viele Bezirke zusätzlich?',
    '',
    '| Antwort | Zettel |', '|---|---|',
    ...ANZAHL_OPTIONEN.map(n => `| +${n}${n === e.median ? ' (Median)' : ''} | ${e.anzahlVerteilung[n]} |`),
    '',
    `**Ergebnis: ${e.median === null ? '–' : '+' + e.median} ${e.median === 1 ? 'Bezirk' : 'Bezirke'}** (Median, bei gerader Anzahl die kleinere mittlere Stimme).`,
    '',
    '## Frage 2: Welche Bezirke?',
    '',
  ];
  if (!e.rangliste.length) z.push('Kein Bezirk gewählt.');
  else z.push('| Platz | Bezirk | Stimmen | Status |', '|---|---|---|---|',
    ...e.rangliste.map((r, i) => `| ${i + 1} | ${r.bezirk} | ${r.stimmen} | ${STATUS_TXT[r.status]} |`));
  if (e.gleichstand) z.push('', `> Gleichstand an der Grenze: ${e.gleichstand.join(', ')}. Das Frogerteam entscheidet.`);
  z.push('', 'Anfrage heißt nicht Zusage. Sagt ein Bezirk ab, wird der nächste auf der Rangliste gefragt.',
    '', '## Alle Stimmzettel (anonym)', '', '| # | Frage 1 | Frage 2 |', '|---|---|---|',
    ...e.zettel.map((s, i) => `| ${i + 1} | ${s.anzahl === null ? '–' : '+' + s.anzahl} | ${s.bezirke.join(', ') || '–'} |`), '');
  return z.join('\n');
}

// ---------- HTTP ----------
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpeg': 'image/jpeg', '.jpg': 'image/jpeg', '.json': 'application/json', '.geojson': 'application/geo+json', '.woff2': 'font/woff2' };

function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}
function datei(res, typ, name, inhalt) {
  res.writeHead(200, { 'Content-Type': typ, 'Cache-Control': 'no-store', 'Content-Disposition': `attachment; filename="${name}"` });
  res.end(inhalt);
}
function body(req) {
  return new Promise((resolve, reject) => {
    let d = '';
    req.on('data', c => { d += c; if (d.length > 10000) { reject(new Error('zu gross')); req.destroy(); } });
    req.on('end', () => { try { resolve(JSON.parse(d || '{}')); } catch (e) { reject(e); } });
  });
}
function adminAntwort() {
  return { ...oeffentlicherStatus(true), adressen: lanAdressen(), speicher: speicher.art };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  if (p === '/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('ok'); }
  if (!cookieVon(req)) {
    res.setHeader('Set-Cookie', `fz_geraet=${randomUUID()}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax${CLOUD ? '; Secure' : ''}`);
  }
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  try {
    if (p === '/api/status' && req.method === 'GET') {
      return json(res, 200, { ...oeffentlicherStatus(false), abgestimmt: hatAbgestimmt(req, url.searchParams.get('token')) });
    }
    if (p === '/api/stimme' && req.method === 'POST') {
      if (!istOffen()) return json(res, 403, { fehler: 'Die Abstimmung ist geschlossen.' });
      const b = await body(req);
      const token = String(b.token || '');
      const anzahl = (b.anzahl === null || b.anzahl === undefined || b.anzahl === '') ? null : Number(b.anzahl);
      const bezirke = Array.isArray(b.bezirke) ? b.bezirke.map(String) : [];
      const nachricht = String(b.nachricht || '').replace(/\s+/g, ' ').trim().slice(0, 500);
      if (!/^[a-z0-9-]{16,64}$/i.test(token)) return json(res, 400, { fehler: 'Ungültige Geräte-Kennung.' });
      if (anzahl !== null && !ANZAHL_OPTIONEN.includes(anzahl)) return json(res, 400, { fehler: 'Ungültige Antwort bei Frage 1.' });
      if (bezirke.length > MAX_BEZIRKE) return json(res, 400, { fehler: `Höchstens ${MAX_BEZIRKE} Bezirke.` });
      if (new Set(bezirke).size !== bezirke.length) return json(res, 400, { fehler: 'Jeder Bezirk nur einmal.' });
      const fix = bezirke.find(b => GESETZT.includes(b));
      if (fix) return json(res, 400, { fehler: `${fix} ist schon gesetzt.` });
      if (!bezirke.every(x => WAEHLBAR.has(x))) return json(res, 400, { fehler: 'Unbekannter Bezirk.' });
      if (hatAbgestimmt(req, token)) return json(res, 409, { fehler: 'Von diesem Gerät wurde bereits abgestimmt.' });
      // Erst im Speicher eintragen (sperrt sofort doppelte Anfragen), dann dauerhaft sichern
      if (anzahl === null && !bezirke.length && !nachricht) return json(res, 400, { fehler: 'Bitte mindestens eine Frage beantworten.' });
      state.stimmen[token] = { anzahl, bezirke, nachricht, zeit: new Date().toISOString(), cookie: cookieVon(req), ip: IP_SPERRE ? ipVon(req) : null };
      try { await speicher.stimmeDazu(state, token); }
      catch (err) {
        delete state.stimmen[token];
        console.error('Speichern fehlgeschlagen:', err.message);
        return json(res, 503, { fehler: 'Speichern hat nicht geklappt. Bitte nochmal abstempeln.' });
      }
      return json(res, 200, { ok: true, stimmzettel: Object.keys(state.stimmen).length });
    }

    // ---- Leitung ----
    if (p === '/admin') { res.writeHead(302, { Location: '/admin.html' }); return res.end(); }
    if (p.startsWith('/api/admin')) {
      const l = leitung(req);
      if (l === 'gesperrt') return json(res, 429, { fehler: 'Zu viele Fehlversuche. In 10 Minuten nochmal.', schluessel: true });
      if (l !== 'ok') return json(res, 401, { fehler: l === 'falsch' ? 'Schlüssel stimmt nicht.' : 'Leitungs-Schlüssel nötig.', schluessel: Boolean(LEITUNG_KEY) });
      const tag = new Date().toISOString().slice(0, 10);
      if (p === '/api/admin' && req.method === 'GET') return json(res, 200, adminAntwort());
      if (p === '/api/admin' && req.method === 'POST') {
        const { aktion, ende } = await body(req);
        if (aktion === 'zuruecksetzen') {
          await speicher.loeschen(state);
          state = leer();
        } else {
          if (aktion === 'ende') {
            if (ende && isNaN(Date.parse(ende))) return json(res, 400, { fehler: 'Ungültige Frist.' });
            state.ende = ende ? new Date(ende).toISOString() : null;
            if (state.ende && Date.parse(state.ende) > Date.now()) state.offen = true;
          }
          else if (aktion === 'oeffnen') {
            state.offen = true;
            if (state.ende && Date.parse(state.ende) <= Date.now()) state.ende = null; // abgelaufene Frist aufheben
          }
          else if (aktion === 'schliessen') state.offen = false;
          else if (aktion === 'zeigen') state.ergebnisSichtbar = true;
          else if (aktion === 'verbergen') state.ergebnisSichtbar = false;
          else return json(res, 400, { fehler: 'Unbekannte Aktion.' });
          await speicher.zustand(state);
        }
        return json(res, 200, adminAntwort());
      }
      if (p === '/api/admin/export.csv') return datei(res, 'text/csv; charset=utf-8', `gastbezirke-stimmen-${tag}.csv`, csv());
      if (p === '/api/admin/export.json') return datei(res, 'application/json; charset=utf-8', `gastbezirke-ergebnis-${tag}.json`, exportJson());
      if (p === '/api/admin/export.md') return datei(res, 'text/markdown; charset=utf-8', `gastbezirke-ergebnis-${tag}.md`, markdown());
      return json(res, 404, { fehler: 'Nicht gefunden.' });
    }

    // ---- Dateien ----
    const pfad = path.normalize(path.join(PUBLIC, p === '/' ? 'index.html' : decodeURIComponent(p)));
    if (!pfad.startsWith(PUBLIC) || !fs.existsSync(pfad) || fs.statSync(pfad).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Nicht gefunden');
    }
    const ext = path.extname(pfad);
    const lange = p.startsWith('/vendor/') || ext === '.jpeg' || ext === '.png';
    res.writeHead(200, { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': lange ? 'public, max-age=604800' : 'no-cache' });
    fs.createReadStream(pfad).pipe(res);
  } catch (e) {
    if (!res.headersSent) json(res, 400, { fehler: 'Anfrage konnte nicht gelesen werden.' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('\n  Abstimmung Gastbezirke läuft\n');
  if (CLOUD) {
    console.log(`  Cloud-Betrieb, Speicher: ${speicher.art} (${speicher.ort})`);
    console.log(`  Leitung: ${LEITUNG_KEY ? '/admin.html mit Schlüssel' : 'AUS – LEITUNG_KEY fehlt'}`);
  } else {
    console.log(`  Leitung (dieser Rechner):      http://localhost:${PORT}/admin.html`);
    console.log(`  Abstimmen auf diesem Rechner:  http://localhost:${PORT}/`);
    lanAdressen().forEach(a => console.log(`  Abstimmen im selben WLAN:      ${a}`));
    console.log(`\n  Stimmen: ${speicher.ort}\n  Beenden: Ctrl+C\n`);
  }
});
