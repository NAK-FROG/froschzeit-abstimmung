// Ergebnis-Darstellung, genutzt von index.html und admin.html
(function () {
  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  window.renderErgebnis = function (el, status, titel) {
    const e = status.ergebnis;
    titel = titel || 'Ergebnis';
    if (!e || !e.stimmzettel) {
      el.innerHTML = '<div class="r-head"><h2>' + titel + '</h2></div><div class="r-body"><p class="fine">Noch keine Zettel.</p></div>';
      return;
    }
    const N = e.median;
    const maxA = Math.max(1, ...Object.values(e.anzahlVerteilung));
    const maxB = Math.max(1, ...e.rangliste.map(r => r.stimmen));
    const tie = new Set(e.gleichstand || []);

    let h = '<div class="r-head"><h2>' + titel + '</h2><div class="score">' +
      '<div><b>' + e.stimmzettel + '</b><span>Zettel</span></div>' +
      '<div><b>' + (N === null ? '–' : '+' + N) + '</b><span>Bezirke</span></div></div></div><div class="r-body">';

    h += '<div class="r-sub">01 · Wie viele zusätzlich?</div><div class="hist">';
    status.anzahlOptionen.forEach(n => {
      const v = e.anzahlVerteilung[n] || 0;
      h += '<div' + (n === N ? ' class="med"' : '') + '><i style="height:' + Math.max(3, v / maxA * 100) + '%"></i><b>' + n + '</b><span>' + v + ' Zettel' + (n === N ? ' · Median' : '') + '</span></div>';
    });
    h += '</div>';

    h += '<div class="r-sub">02 · Welche Bezirke?</div>';
    if (!e.rangliste.length) h += '<p class="fine">Kein Bezirk gewählt.</p>';
    else {
      h += '<ol class="rank">';
      e.rangliste.forEach((r, i) => {
        let cls = '', tag = '';
        if (tie.has(r.bezirk)) { cls = 'tie'; tag = 'STICHWAHL'; }
        else if (i < N) { cls = 'win'; tag = 'ANFRAGEN'; }
        h += '<li class="' + cls + '"><span class="pos">' + (i + 1) + '</span><div class="bar"><i style="width:' + (r.stimmen / maxB * 100) + '%"></i><span>' + esc(r.bezirk) +
          (tag ? '<em class="tag">' + tag + '</em>' : '') + '</span></div><span class="n">' + r.stimmen + '</span></li>';
      });
      h += '</ol>';
    }
    if (e.gleichstand) h += '<div class="callout">Gleichstand: ' + e.gleichstand.map(esc).join(', ') + '. ' + (status.offen ? 'Bleibt das so, entscheidet am Ende das Frogerteam.' : 'Das Frogerteam entscheidet.') + '</div>';
    h += '<p class="fine">Ohne Stempel = Nachrücker, in dieser Reihenfolge. Anfrage heißt nicht Zusage.</p>';

    if (e.nachrichten) {
      h += '<div class="r-sub">03 · Nachrichten (' + e.nachrichten.length + ', nur hier sichtbar)</div>';
      h += e.nachrichten.length ? '<ul class="msgs">' + e.nachrichten.map(n => '<li>' + esc(n.replace(/^'/, '')) + '</li>').join('') + '</ul>' : '<p class="fine">Noch keine.</p>';
    }
    if (!e.zettel) { el.innerHTML = h + '<p class="fine">Alle Zettel (anonym) gibt es, sobald die Abstimmung geschlossen ist.</p></div>'; return; }
    h += '<details><summary>Alle ' + e.stimmzettel + ' Zettel ansehen</summary><table><thead><tr><th>#</th><th>01</th><th>02</th></tr></thead><tbody>';
    e.zettel.forEach((z, i) => {
      h += '<tr><td>' + (i + 1) + '</td><td>' + (z.anzahl === null ? '–' : '+' + z.anzahl) + '</td><td>' + (z.bezirke.length ? z.bezirke.map(esc).join(', ') : '–') + '</td></tr>';
    });
    el.innerHTML = h + '</tbody></table></details></div>';
  };
})();
