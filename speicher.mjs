// Speicher fuer die Abstimmung.
// Nur fuer den lokalen Server: daten/stimmen.json. Online speichert Google Apps Script (apps-script/Code.gs).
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

export async function oeffneSpeicher(datei) {
  return dateiSpeicher(datei);
}
