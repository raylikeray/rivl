/* RIVL real fixtures, loader. Serves the ESPN answers saved in espn/ (real answers read Dec 5 and 6 2026, see
   manifest.json) through the app's normal live path: window.fetch answers every ESPN address listed in the manifest
   from the saved file, and the clock is set to the moment of capture (then runs on). Nothing in RV changes: RV and HW
   fetch as they would on a phone. An ESPN address with no saved answer gets a 404 and is listed in RVREAL.misses.
   Loaded by boot.js when the address has ?fx=real, or by a test with a script tag of its own. */
(function (root) {
  'use strict';
  var cs = (document.currentScript && document.currentScript.src) || '';
  var base = root.RVREAL_BASE || (/loader\.js(\?.*)?$/.test(cs) ? cs.replace(/loader\.js(\?.*)?$/, '') : '');
  var x = new XMLHttpRequest(); x.open('GET', base + 'manifest.json', false); x.send();
  var M = JSON.parse(x.responseText);
  var R = root.RVREAL = { base: base, manifest: M, hits: [], misses: [], now: M.now };

  /* the clock: the capture moment, running from page load */
  var RealDate = root.Date, off = Date.parse(M.now) - RealDate.now();
  function FDate() { var a = Array.prototype.slice.call(arguments); if (!(this instanceof FDate)) return new RealDate(RealDate.now() + off).toString(); return a.length ? new (Function.prototype.bind.apply(RealDate, [null].concat(a)))() : new RealDate(RealDate.now() + off); }
  FDate.prototype = RealDate.prototype; FDate.now = function () { return RealDate.now() + off; }; FDate.parse = RealDate.parse; FDate.UTC = RealDate.UTC;
  root.Date = FDate;

  /* the address key: host + path + query with the parameters sorted */
  function key(u) {
    try { var p = new URL(u, location.href); var q = Array.from(p.searchParams.entries()).sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : (a[1] < b[1] ? -1 : 1); }); return p.host + p.pathname.replace(/\/+$/, '') + (q.length ? '?' + q.map(function (e) { return e[0] + '=' + e[1]; }).join('&') : ''); } catch (e) { return String(u); }
  }
  R.key = key;
  var map = {}; Object.keys(M.files).forEach(function (u) { map[key(u)] = M.files[u]; });
  var ESPN = /(^|\.)espn\.com$/;
  var realFetch = root.fetch.bind(root);
  root.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || String(input);
    var host = ''; try { host = new URL(url, location.href).host; } catch (e) { /* not a URL */ }
    if (!ESPN.test(host)) return realFetch(input, init);
    var k = key(url), f = map[k];
    if (!f) { R.misses.push(url); return Promise.resolve(new Response('{"code":404,"message":"not in the real fixture set"}', { status: 404, headers: { 'content-type': 'application/json' } })); }
    R.hits.push(url);
    return realFetch(base + 'espn/' + f).then(function (r) { return r.text(); }).then(function (t) { return new Response(t, { status: 200, headers: { 'content-type': 'application/json' } }); });
  };
}(window));
