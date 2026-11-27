// Holt das Ergebnis der Online-Abstimmung in den Vault (Ordner ergebnisse/).
// Braucht .env.cloud mit FZ_API (Web-App-URL aus Apps Script) und LEITUNG_KEY.
// Ohne .env.cloud wird der lokale Server (http://localhost:8080) gefragt.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const env = {};
try {
  fs.readFileSync(path.join(DIR, '.env.cloud'), 'utf8').split('\n').forEach(z => {
    const m = /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(z); if (m) env[m[1]] = m[2];
  });
} catch {}

// Gleiche Export-Funktionen wie auf der Leitungsseite
vm.runInThisContext(fs.readFileSync(path.join(DIR, 'docs', 'export.js'), 'utf8'));
const { FzExport } = globalThis;

async function stand() {
  if (env.FZ_API) {
    const r = await fetch(env.FZ_API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ a: 'admin', key: env.LEITUNG_KEY || '' }) });
    const j = await r.json();
    if (j.fehler) throw new Error(j.fehler + (j.code === 401 ? ' (LEITUNG_KEY in .env.cloud prüfen)' : ''));
    return j;
  }
  const r = await fetch('http://localhost:8080/api/admin', { headers: env.LEITUNG_KEY ? { 'X-Leitung': env.LEITUNG_KEY } : {} });
  const j = await r.json();
  if (j.fehler) throw new Error(j.fehler);
  return j;
}

const s = await stand();
const stamp = new Date().toISOString().slice(0, 16).replace('T', '-').replace(':', '');
const ziel = path.join(DIR, 'ergebnisse');
fs.mkdirSync(ziel, { recursive: true });
const name = `gastbezirke-ergebnis-${stamp}`;
fs.writeFileSync(path.join(ziel, name + '.md'), FzExport.md(s));
fs.writeFileSync(path.join(ziel, name + '.json'), FzExport.json(s));
console.log(`\n  Gespeichert: ergebnisse/${name}.md (+ .json), ${s.stimmzettel} Zettel\n`);
