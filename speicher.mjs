// Speicher fuer die Abstimmung.
// Lokal: daten/stimmen.json. In der Cloud (TURSO_DATABASE_URL gesetzt): Turso.
// Der Server haelt den Stand im Speicher und schreibt jede Aenderung sofort durch.

import fs from 'node:fs';
import path from 'node:path';

export function leer() {
  return { offen: true, ergebnisSichtbar: true, ende: null, stimmen: {} };
}

// ---------- Lokal: JSON-Datei ----------
function dateiSpeicher(datei) {
  const sichern = s => {
    fs.mkdirSync(path.dirname(datei), { recursive: true });
    const tmp = datei + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(s, null, 2));
    fs.renameSync(tmp, datei);
  };
  return {
    art: 'lokal',
    ort: datei,
    async laden() {
      try { return { ...leer(), ...JSON.parse(fs.readFileSync(datei, 'utf8')) }; } catch { return leer(); }
    },
    async stimmeDazu(s) { sichern(s); },
    async zustand(s) { sichern(s); },
    async loeschen(alt) {
      if (Object.keys(alt.stimmen).length) {
        fs.writeFileSync(datei.replace('.json', `-sicherung-${Date.now()}.json`), JSON.stringify(alt, null, 2));
      }
      sichern(leer());
    },
  };
}

// ---------- Cloud: Turso ----------
async function tursoSpeicher(url, authToken) {
  const { createClient } = await import('@libsql/client');
  const db = createClient({ url, authToken });
  await db.batch([
    `CREATE TABLE IF NOT EXISTS stimmen (token TEXT PRIMARY KEY, anzahl INTEGER NOT NULL, bezirke TEXT NOT NULL, zeit TEXT NOT NULL, cookie TEXT, ip TEXT)`,
    `CREATE TABLE IF NOT EXISTS zustand (k TEXT PRIMARY KEY, v TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS sicherungen (zeit TEXT PRIMARY KEY, stand TEXT NOT NULL)`,
  ], 'write');
  return {
    art: 'turso',
    ort: url.replace(/^libsql:\/\//, ''),
    async laden() {
      const s = leer();
      const z = await db.execute('SELECT k, v FROM zustand');
      z.rows.forEach(r => { if (r.k in s) s[r.k] = JSON.parse(r.v); });
      const st = await db.execute('SELECT * FROM stimmen');
      st.rows.forEach(r => {
        s.stimmen[r.token] = { anzahl: Number(r.anzahl), bezirke: JSON.parse(r.bezirke), zeit: r.zeit, cookie: r.cookie, ip: r.ip };
      });
      return s;
    },
    async stimmeDazu(s, token) {
      const z = s.stimmen[token];
      await db.execute({
        sql: 'INSERT INTO stimmen (token, anzahl, bezirke, zeit, cookie, ip) VALUES (?, ?, ?, ?, ?, ?)',
        args: [token, z.anzahl, JSON.stringify(z.bezirke), z.zeit, z.cookie || null, z.ip || null],
      });
    },
    async zustand(s) {
      await db.batch(['offen', 'ergebnisSichtbar', 'ende'].map(k => ({
        sql: 'INSERT INTO zustand (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v',
        args: [k, JSON.stringify(s[k])],
      })), 'write');
    },
    async loeschen(alt) {
      const n = leer();
      const schritte = [
        'DELETE FROM stimmen',
        ...['offen', 'ergebnisSichtbar', 'ende'].map(k => ({
          sql: 'INSERT INTO zustand (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v',
          args: [k, JSON.stringify(n[k])],
        })),
      ];
      if (Object.keys(alt.stimmen).length) {
        schritte.unshift({ sql: 'INSERT INTO sicherungen (zeit, stand) VALUES (?, ?)', args: [new Date().toISOString(), JSON.stringify(alt)] });
      }
      await db.batch(schritte, 'write');
    },
  };
}

export async function oeffneSpeicher(datei) {
  const url = process.env.TURSO_DATABASE_URL;
  if (url) return tursoSpeicher(url, process.env.TURSO_AUTH_TOKEN);
  return dateiSpeicher(datei);
}
