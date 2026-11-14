// Holt das Ergebnis aus der Online-Abstimmung in den Vault (Ordner ergebnisse/).
// Braucht .env.cloud mit ABSTIMMUNG_URL und LEITUNG_KEY (steht nicht im Repo).
// Ohne .env.cloud wird der lokale Server (http://localhost:8080) gefragt.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const env = {};
try {
  fs.readFileSync(path.join(DIR, '.env.cloud'), 'utf8').split('\n').forEach(z => {
    const m = /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(z); if (m) env[m[1]] = m[2];
  });
} catch {}
const BASIS = (env.ABSTIMMUNG_URL || 'http://localhost:8080').replace(/\/$/, '');
const headers = env.LEITUNG_KEY ? { 'X-Leitung': env.LEITUNG_KEY } : {};
const ZIEL = path.join(DIR, 'ergebnisse');

async function hole(endung) {
  // Render schlaeft nach 15 Minuten, der erste Aufruf dauert bis zu einer Minute
  for (let i = 0; i < 10; i++) {
    try {
      const r = await fetch(`${BASIS}/api/admin/export.${endung}`, { headers, signal: AbortSignal.timeout(30000) });
      if (r.status === 401) throw new Error('Schlüssel fehlt oder stimmt nicht (LEITUNG_KEY in .env.cloud).');
      if (r.ok) return r.text();
      if (r.status < 500) throw new Error(`${r.status} ${await r.text()}`);
    } catch (e) {
      if (/Schlüssel|^4\d\d/.test(e.message)) throw e;
    }
    console.log('  warte auf den Server …');
    await new Promise(r => setTimeout(r, 6000));
  }
  throw new Error(`${BASIS} antwortet nicht.`);
}

const md = await hole('md');
const json = await hole('json');
const stamp = new Date().toISOString().slice(0, 16).replace('T', '-').replace(':', '');
fs.mkdirSync(ZIEL, { recursive: true });
const name = `gastbezirke-ergebnis-${stamp}`;
fs.writeFileSync(path.join(ZIEL, name + '.md'), md);
fs.writeFileSync(path.join(ZIEL, name + '.json'), json);
console.log(`\n  Gespeichert: ergebnisse/${name}.md (+ .json)\n  Quelle: ${BASIS}\n`);
