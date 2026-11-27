// Verbindung zum Speicher: Google Apps Script (online) oder lokaler Server.
// Alle Antworten kommen als {ok, code, j} zurueck.
(function () {
  var URL_ = window.FZ_API || '';
  function verpacke(r) {
    return r.json().then(function (j) {
      var code = URL_ ? (j.code || (j.fehler ? 400 : 200)) : r.status;
      return { ok: code < 300 && !j.fehler, code: code, j: j };
    });
  }
  function remote(body) {
    // text/plain vermeidet die CORS-Vorabfrage, Apps Script liest den Text als JSON
    return fetch(URL_, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'text/plain;charset=utf-8' } }).then(verpacke);
  }
  window.FzApi = {
    remote: Boolean(URL_),
    status: function (token) {
      if (URL_) return fetch(URL_ + '?a=status&token=' + encodeURIComponent(token || ''), { cache: 'no-store' }).then(verpacke);
      return fetch('api/status?token=' + encodeURIComponent(token || ''), { cache: 'no-store', credentials: 'same-origin' }).then(verpacke);
    },
    stimme: function (daten) {
      if (URL_) return remote({ a: 'stimme', token: daten.token, anzahl: daten.anzahl, bezirke: daten.bezirke, nachricht: daten.nachricht || '' });
      return fetch('api/stimme', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(daten) }).then(verpacke);
    },
    admin: function (key, body) {
      body = body || {};
      if (URL_) return remote({ a: 'admin', key: key, aktion: body.aktion, ende: body.ende });
      var h = { 'Content-Type': 'application/json' };
      if (key) h['X-Leitung'] = key;
      return fetch('api/admin', body.aktion ? { method: 'POST', headers: h, body: JSON.stringify(body), cache: 'no-store' } : { headers: h, cache: 'no-store' }).then(verpacke);
    },
  };
})();
