// Ergebnis als Notiz (.md), Tabelle (.csv) oder Daten (.json).
// Laeuft im Browser (Leitungsseite) und in Node (ergebnis-sichern.mjs).
(function (g) {
  var STATUS_TXT = { anfragen: 'anfragen', stichwahl: 'Stichwahl', nachruecker: 'Nachrücker' };
  function fmt(d) {
    return new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Berlin' }).format(d);
  }
  function csv(s) {
    var e = s.ergebnis;
    var q = function (x) { return '"' + String(x).replace(/"/g, '""') + '"'; };
    var z = ['Stimmzettel;Anzahl zusaetzlicher Bezirke;Bezirk 1;Bezirk 2;Bezirk 3'];
    e.zettel.forEach(function (t, i) { z.push([i + 1, t.anzahl === null ? '' : t.anzahl].concat([0, 1, 2].map(function (k) { return q(t.bezirke[k] || ''); })).join(';')); });
    z.push('', 'Platz;Bezirk;Stimmen;Status');
    e.rangliste.forEach(function (r, i) { z.push([i + 1, q(r.bezirk), r.stimmen, STATUS_TXT[r.status]].join(';')); });
    if (e.nachrichten && e.nachrichten.length) {
      z.push('', 'Nachricht');
      e.nachrichten.forEach(function (n) { z.push(q(n.replace(/^'/, ''))); });
    }
    return '\uFEFF' + z.join('\r\n');
  }
  function json(s) {
    var e = s.ergebnis;
    return JSON.stringify(Object.assign({ stand: new Date().toISOString(), offen: s.offen, ende: s.ende, gesetzt: s.gesetzt }, e), null, 2);
  }
  function md(s) {
    var e = s.ergebnis, heute = new Date().toISOString().slice(0, 10);
    var z = [
      '---', 'datum: ' + heute, 'tags: [froschzeit, jugendorga, abstimmung]', '---', '',
      '# Abstimmung Gastbezirke Froschzeit 2027', '',
      'Stand ' + fmt(new Date()) + ' · Abstimmung ' + (s.offen ? '**noch offen**, Zwischenstand' : 'geschlossen') +
        (s.ende ? ' · Frist ' + fmt(new Date(s.ende)) : '') + ' · ' + e.stimmzettel + ' Stimmzettel', '',
      'Gesetzt: ' + s.gesetzt.join(', ') + '. Bezug: [[protokoll-2026-10-01-jugendorga]], [[froschzeit-2026-programm]].', '',
      '## Frage 1: Wie viele Bezirke zusätzlich?', '', '| Antwort | Zettel |', '|---|---|',
    ];
    s.anzahlOptionen.forEach(function (n) { z.push('| +' + n + (n === e.median ? ' (Median)' : '') + ' | ' + (e.anzahlVerteilung[n] || 0) + ' |'); });
    z.push('', '**Ergebnis: ' + (e.median === null ? '–' : '+' + e.median) + ' ' + (e.median === 1 ? 'Bezirk' : 'Bezirke') +
      '** (Median, bei gerader Anzahl die kleinere mittlere Stimme).', '', '## Frage 2: Welche Bezirke?', '');
    if (!e.rangliste.length) z.push('Kein Bezirk gewählt.');
    else {
      z.push('| Platz | Bezirk | Stimmen | Status |', '|---|---|---|---|');
      e.rangliste.forEach(function (r, i) { z.push('| ' + (i + 1) + ' | ' + r.bezirk + ' | ' + r.stimmen + ' | ' + STATUS_TXT[r.status] + ' |'); });
    }
    if (e.gleichstand) z.push('', '> Gleichstand an der Grenze: ' + e.gleichstand.join(', ') + '. Das Frogerteam entscheidet.');
    z.push('', 'Anfrage heißt nicht Zusage. Sagt ein Bezirk ab, wird der nächste auf der Rangliste gefragt.',
      '', '## Alle Stimmzettel (anonym)', '', '| # | Frage 1 | Frage 2 |', '|---|---|---|');
    e.zettel.forEach(function (t, i) { z.push('| ' + (i + 1) + ' | ' + (t.anzahl === null ? '–' : '+' + t.anzahl) + ' | ' + (t.bezirke.join(', ') || '–') + ' |'); });
    if (e.nachrichten && e.nachrichten.length) {
      z.push('', '## Nachrichten für die Froschzeit 2027 (anonym)', '');
      e.nachrichten.forEach(function (n) { z.push('- ' + n.replace(/^'/, '')); });
    }
    z.push('');
    return z.join('\n');
  }
  g.FzExport = { csv: csv, json: json, md: md };
})(typeof window !== 'undefined' ? window : globalThis);
