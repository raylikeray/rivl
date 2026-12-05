/* RIVL Arena components. Every screen is assembled from the functions on window.AR. They return HTML strings
   built from RV view models. Nothing here holds data. */
(function () {
'use strict';
var q = new URLSearchParams(location.search);
var AR = window.AR = { q: q, fx: q.get('fx') === '1', on: {}, fellBack: false };
var root = document.documentElement;
if (q.get('theme') === 'light' || q.get('theme') === 'dark') root.setAttribute('data-theme', q.get('theme'));

function esc(s) { return s == null ? '' : String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
AR.esc = esc;
/* page parameters. The league may arrive as l= or league= */
AR.p = function (name) { return q.get(name) || (name === 'l' ? q.get('league') : null); };
/* Win chance stays off unless this is turned on. Betting lines are never drawn. */
AR.SHOW_WIN_CHANCE = false;
/* Follows saved for the session only, under a key of our own. The live app's follow keys are never written. */
var FKEY = 'arena-next:follows';
function fstore() { try { return JSON.parse(sessionStorage.getItem(FKEY) || '{}'); } catch (e) { return {}; } }
AR.followed = function (key, dflt) { var m = fstore(); return key in m ? !!m[key] : !!dflt; };
AR.setFollow = function (key, on) { var m = fstore(); m[key] = !!on; try { sessionStorage.setItem(FKEY, JSON.stringify(m));
  var t = JSON.parse(sessionStorage.getItem(FKEY + ':teams') || '{}'); if (on && AR.seen[key]) t[key] = AR.seen[key]; else delete t[key]; sessionStorage.setItem(FKEY + ':teams', JSON.stringify(t)); } catch (e) {} };
AR.seen = {};
/* teams followed in this session that RV does not list */
AR.sessionTeams = function () { try { var t = JSON.parse(sessionStorage.getItem(FKEY + ':teams') || '{}'), m = fstore(); return Object.keys(t).filter(function (k) { return m[k] && /^team:/.test(k); }).map(function (k) { return t[k]; }); } catch (e) { return []; } };
/* jersey numbers seen anywhere this session, so one player gets one fallback on every page */
var JKEY = 'arena-next:jerseys', jmap = null;
function jerseys() { if (!jmap) { try { jmap = JSON.parse(sessionStorage.getItem(JKEY) || '{}'); } catch (e) { jmap = {}; } } return jmap; }
AR.know = function (players) { var m = jerseys(), ch = false; (players || []).forEach(function (p) { if (p && p.id && p.jersey && m[p.league + ':' + p.id] !== p.jersey) { m[p.league + ':' + p.id] = p.jersey; ch = true; } }); if (ch) try { sessionStorage.setItem(JKEY, JSON.stringify(m)); } catch (e) {} };
AR.fkey = function (kind, league, id) { return kind + ':' + league + ':' + id; };
AR.theme = function (el) { var t = el && el.closest ? el.closest('[data-theme]') : null; return (t && t.getAttribute('data-theme')) || root.getAttribute('data-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); };
function tok(name, el) { return getComputedStyle(el || AR.scope || root).getPropertyValue(name).trim(); }
AR.tok = tok;
/* links keep the review switches (sample data, forced theme) */
AR.to = function (page, params) {
  var p = new URLSearchParams(params || {});
  if (q.get('fx')) p.set('fx', q.get('fx'));
  if (q.get('theme')) p.set('theme', q.get('theme'));
  var s = p.toString(); return page + (s ? '?' + s : '');
};

/* ============================== colour: the team colour rule ============================== */
function rgb(hex) { var m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return null; var n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function hex(c) { return '#' + c.map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }).join(''); }
function lum(h) { var c = rgb(h); if (!c) return 0; var f = c.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; }
function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
function hsl(h) { var c = rgb(h).map(function (v) { return v / 255; }), mx = Math.max.apply(0, c), mn = Math.min.apply(0, c), l = (mx + mn) / 2, d = mx - mn, s = 0, hh = 0;
  if (d) { s = d / (1 - Math.abs(2 * l - 1)); hh = mx === c[0] ? ((c[1] - c[2]) / d) % 6 : mx === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4; hh *= 60; if (hh < 0) hh += 360; }
  return [hh, s, l]; }
function unhsl(a) { var h = a[0], s = a[1], l = a[2], c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(h / 60 % 2 - 1)), m = l - c / 2, r = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return hex(r.map(function (v) { return (v + m) * 255; })); }
function mix(a, b, t) { var x = rgb(a), y = rgb(b); return hex(x.map(function (v, i) { return v * t + y[i] * (1 - t); })); }
function lab(h) { var c = rgb(h).map(function (v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  var X = (c[0] * 0.4124 + c[1] * 0.3576 + c[2] * 0.1805) / 0.95047, Y = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722, Z = (c[0] * 0.0193 + c[1] * 0.1192 + c[2] * 0.9505) / 1.08883;
  var f = function (t) { return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; }; X = f(X); Y = f(Y); Z = f(Z); return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)]; }
function dE(a, b) { var x = lab(a), y = lab(b); return Math.sqrt(Math.pow(x[0] - y[0], 2) + Math.pow(x[1] - y[1], 2) + Math.pow(x[2] - y[2], 2)); }
function norm(h) { var c = rgb(h); return c ? hex(c) : null; }
/* move lightness away from the surface, hue kept, until the contrast is met */
function shift(c, surface, min) { var a = hsl(c), up = lum(surface) < 0.4, i = 0; while (contrast(unhsl(a), surface) < min && i++ < 60) a[2] = Math.max(0, Math.min(1, a[2] + (up ? 0.02 : -0.02))); return unhsl(a); }
function inkOn(bg) { var w = tok('--f-white'), k = tok('--f-black'); return contrast(bg, w) >= 4.5 ? w : contrast(bg, k) >= contrast(bg, w) ? k : w; }
AR.color = { contrast: contrast, lum: lum, dE: dE, inkOn: inkOn, mix: mix };

/* A solid field for a page about ONE team or player.
   1. team colour if it stands off the ground by 1.3 to 1;  2. else the second colour;
   3. else, for a real hue, the lightness is moved until it does;  4. else (black, white, grey, none) a neutral ink field.
   Ink on the field is white when white reaches 4.5 to 1, otherwise near black. */
AR.field = function (team) {
  var g = tok('--ground'), c = norm(team && team.color), a = norm(team && team.altColor), bg, how;
  var ok = function (x) { return x && contrast(x, g) >= 1.3; };
  if (ok(c)) { bg = c; how = 'team colour'; }
  else if (ok(a) && hsl(a)[1] > 0.15) { bg = a; how = 'second colour'; }
  else if (c && hsl(c)[1] > 0.2) { bg = shift(c, g, 1.3); how = 'lightness moved'; }
  else { bg = norm(tok('--board')); how = 'neutral'; }
  var ink = inkOn(bg), quiet = mix(ink, bg, 0.8); if (contrast(quiet, bg) < 4.5) quiet = ink;
  return { bg: bg, ink: ink, quiet: quiet, how: how, ratio: contrast(bg, ink), edge: contrast(bg, g), style: '--f-bg:' + bg + ';--f-ink:' + ink + ';--f-quiet:' + quiet + (how === 'neutral' ? ';--f-out:var(--board-edge) solid var(--ink)' : '') };
};
/* A small colour key or fallback crest on a block. Needs 1.6 to 1 against the block. */
AR.key = function (team) {
  var s = AR.surface || tok('--block'), c = norm(team && team.color), a = norm(team && team.altColor);
  var ok = function (x) { return x && contrast(x, s) >= 1.6; };
  var k = ok(c) ? c : c && hsl(c)[1] > 0.2 && hsl(c)[2] > 0.12 ? shift(c, s, 1.6) : ok(a) ? a : c && hsl(c)[1] > 0.2 ? shift(c, s, 1.6) : null;
  return { color: k, alt: ok(a) ? a : null };
};
/* Two teams in one game: if their keys are too alike (Lab distance under 28), the away side takes its second
   colour when that is different enough, otherwise it is drawn hollow. */
AR.keys = function (away, home) {
  var A = AR.key(away), H = AR.key(home), out = [{ color: A.color, hollow: !A.color }, { color: H.color, hollow: !H.color }];
  if (A.color && H.color && dE(A.color, H.color) < 28) {
    if (A.alt && dE(A.alt, H.color) >= 28) out[0].color = A.alt; else out[0].hollow = true;
  }
  return out;
};
function keyEl(k) { return '<i class="key' + (k.hollow ? ' is-hollow' : '') + '"' + (k.color ? ' style="--k:' + k.color + '"' : '') + '></i>'; }

/* ============================== atoms ============================== */
var ICON = {
  today: '<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  stats: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
  watch: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M10 9l5 3-5 3z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  back: '<path d="M15 5l-7 7 7 7"/>', chev: '<path d="M9 5l7 7-7 7"/>',
  cal: '<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M8 15h3"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>', check: '<path d="M5 12l5 5 9-10"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  play: '<path d="M7 4l13 8-13 8z"/>', pause: '<path d="M8 5v14M16 5v14"/>',
  sound: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9a4 4 0 010 6"/>', mute: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/>',
  team: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>', person: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
  cap: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c2 2 10 2 12 0v-5"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'
};
AR.ico = function (name, cls) { var fill = name === 'play'; return '<svg class="ico' + (fill ? ' ico--fill' : '') + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (ICON[name] || '') + '</svg>'; };
/* every image has a way to fail: a second address if it has one, then the designed fallback in the same box */
AR.miss = function (img) { var p = img.parentNode; if (!p) return; var alt = img.getAttribute('data-alt'); if (alt) { img.removeAttribute('data-alt'); img.src = alt; return; } img.remove(); p.classList.add('is-empty'); p.classList.remove('crest--ct'); p.classList.remove('crest--cd'); };
function fb3(team) { var a = team && team.abbr; if (a && a.length <= 3) return a; var w = String(team && (team.location || team.short || team.name) || '?').split(/\s+/); return w.map(function (x) { return x.charAt(0); }).join('').slice(0, 3).toUpperCase(); }
/* LOGO RULE, stated once. A crest is always one chip of one size and one corner radius.
   1. Light neutral ground (light blocks, the page): the logo, plain.
   2. Dark neutral ground (dark theme, the board): the feed's dark logo (team.logoDark) when it exists; otherwise the
      normal logo with a hard 1 px light contour so a dark mark keeps its shape.
   3. On a team colour field or tile: the normal logo on a small WHITE rounded chip. No dark plates. The chip is the
      same shape as the lettered chip a team with no logo gets, so every crest reads as one kind of thing.
   On light grounds and on the white chip the logo also carries a faint dark hairline, so a white mark never vanishes.
   4. No logo, or the image fails: the same chip holds the team's letters (team colour on neutral ground, white on a field). */
AR.crest = function (team, size) {
  team = team || {}; var k = AR.key(team), st = k.color ? ' style="--k:' + k.color + ';--k-ink:' + inkOn(k.color) + '"' : '';
  var onField = !!AR.onField, dark = !onField && (AR.surface ? lum(AR.surface) < 0.2 : AR.theme(AR.scope) === 'dark');
  var src = team.logo, alt = null, ct = false;
  if (dark && team.logoDark) { src = team.logoDark; alt = team.logo; } else if (dark) ct = true;
  return '<span class="crest' + (size ? ' crest--' + size : '') + (src ? '' : ' is-empty') + (ct && src ? ' crest--ct' : '') + (!dark && src ? ' crest--cd' : '') + '" data-fb="' + esc(fb3(team)) + '"' + st + '>' +
    (src ? '<img src="' + esc(src) + '"' + (alt && alt !== src ? ' data-alt="' + esc(alt) + '"' : '') + ' alt="" decoding="async" onerror="AR.miss(this)">' : '') + '</span>';
};
/* Avatar. The disc is the team colour (ink when no team is known), never grey. With no photo it shows the
   jersey number, then initials, in the ink the contrast rule picks. Initials never sit behind a face. */
AR.av = function (p, size, team) {
  p = p || {}; var name = p.name || {}, jn = p.jersey || (p.id ? jerseys()[p.league + ':' + p.id] : null), f = jn ? '#' + jn : (name.initials || '');
  var k = team ? AR.key(team).color : null, st = k ? ' style="--k:' + k + ';--k-ink:' + inkOn(k) + '"' : '';
  return '<span class="av' + (size ? ' av--' + size : '') + (p.photo ? '' : ' is-empty') + '" data-fb="' + esc(f) + '"' + st + '>' +
    (p.photo ? '<img src="' + esc(p.photo) + '" alt="" decoding="async" onerror="AR.miss(this)">' : '') + '</span>';
};
/* A numeral. size: hero, plate, row, cell. roll: digits get their own boxes so one digit can move alone. */
AR.n = function (text, size, o) {
  o = o || {}; text = text == null ? '' : String(text); var unit = '';
  if (/%$/.test(text)) { unit = '<span class="u">%</span>'; text = text.slice(0, -1); }
  var m = /^(.*\d)\s?(AM|PM)$/.exec(text); if (m) { text = m[1]; unit = '<span class="u">' + m[2] + '</span>'; }
  var pair = /^\d+-\d+$/.test(text);
  var body = o.roll ? text.split('').map(function (ch, i) { return '<span class="d' + (pair && ch === '-' ? ' sep' : '') + '" style="--i:' + i + '">' + esc(ch) + '</span>'; }).join('') : pair ? esc(text).replace('-', '<span class="sep">-</span>') : esc(text);
  return '<span class="n n--' + (size || 'cell') + (o.roll ? ' is-in' : '') + (o.cls ? ' ' + o.cls : '') + '"' + (o.id ? ' id="' + o.id + '"' : '') + '>' + body + unit + '</span>';
};
/* Number roll on update: only the digits that changed move. */
AR.roll = function (el, text) {
  if (!el) return; text = String(text); var old = [].map.call(el.querySelectorAll('.d'), function (d) { return d.textContent; }), pad = text.length - old.length;
  el.classList.remove('is-in');
  el.innerHTML = text.split('').map(function (ch, i) { var was = old[i - pad]; return '<span class="d' + (ch === '-' ? ' sep' : '') + (was !== ch ? ' is-roll' : '') + '">' + esc(ch) + '</span>'; }).join('');
};
AR.words = function (text) { return String(text == null ? '' : text).split(/\s+/).filter(Boolean).map(function (w) { return w.split(/(?<=-)/).map(function (x) { return '<span class="w">' + esc(x) + '</span>'; }).join(''); }).join(' '); };
/* ONE number formatter. avg: a per-game average, always one decimal. count: a whole number. pct: one decimal and a sign. */
AR.num = function (v, kind) {
  if (v == null || v === '') return null; var n = typeof v === 'number' ? v : parseFloat(String(v).replace('%', '')); if (!isFinite(n)) return String(v);
  if (kind === 'count') return String(Math.round(n));
  if (kind === 'pct') return n.toFixed(1) + '%';
  if (kind === 'plusminus') return (n > 0 ? '+' : '') + n.toFixed(1);
  return n.toFixed(1);
};
/* NAME RULE for teams. A college team always carries its gender word ("USC Men"), and that word is never the part
   that gets cut: the school is shortened to its abbreviation first. A pro team shows its short name.
   AR.tname gives the text; AR.tnameHtml gives a one-line form where only the school can end in an ellipsis. */
AR.school = function (t, room) { var n = (t && (t.short || t.location || t.name)) || 'TBD'; return room && n.length > room && t.abbr ? t.abbr : n; };
AR.tname = function (t, room) { t = t || {}; var g = t.gender ? ' ' + t.gender : ''; return AR.school(t, room ? room - g.length : 0) + g; };
AR.tnameHtml = function (t, room) { t = t || {}; return '<span class="cut">' + esc(AR.school(t, room ? room - (t.gender ? t.gender.length + 1 : 0) : 0)) + '</span>' + (t.gender ? '<span class="gw">' + esc(t.gender) + '</span>' : ''); };
/* FIT RULE. An element with data-fit holds shorter versions of its text, longest first. After drawing, the first
   version that fits its box is used, so text is shortened by rule (abbreviation, then dropping the channel) and
   only cut as the very last step. */
AR.fit = function (root) { [].forEach.call((root || document).querySelectorAll('[data-fit]'), function (el) {
  var list; try { list = JSON.parse(el.getAttribute('data-fit')); } catch (e) { return; }
  for (var i = 0; i < list.length; i++) { el.textContent = list[i]; if (el.scrollWidth <= el.clientWidth + 1) return; }
  /* nothing fits on one line: the shortest version wraps instead of being cut */
  el.classList.remove('cut'); el.classList.add('clamp2'); }); };
AR.fitAttr = function (list) { var seen = {}, out = list.filter(function (x) { if (!x || seen[x]) return false; seen[x] = 1; return true; }); return ' data-fit="' + esc(JSON.stringify(out)) + '"'; };
AR.live = function (text) { return '<span class="live"><i class="pulse"></i>' + esc(text) + '</span>'; };
AR.watch = function (href, label) { return '<a class="watch" href="' + href + '">' + AR.ico('play') + esc(label || 'Watch') + '</a>'; };
AR.follow = function (on, what, key) {
  if (key) on = AR.followed(key, on);
  if (key && arguments[3]) AR.seen[key] = arguments[3];
  return '<button class="follow" data-follow' + (key ? ' data-fkey="' + esc(key) + '"' : '') + ' aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="' + esc((on ? 'Following ' : 'Follow ') + (what || '')) + '">' + AR.ico(on ? 'check' : 'plus', 'ico--s') + '<span>' + (on ? 'Following' : 'Follow') + '</span></button>'; };
AR.btn = function (label, href, cls) { return '<a class="btn ' + (cls || '') + '" href="' + href + '">' + label + '</a>'; };

/* ============================== page chrome ============================== */
AR.ph = function (o) {
  o = o || {};
  return '<header class="ph">' + (o.back !== false ? '<button class="iconbtn" data-back aria-label="Back">' + AR.ico('back') + '</button>' : '') +
    '<div class="ph-title cut">' + (o.title ? esc(o.title) : '') + (o.sub ? ' <span class="q">' + esc(o.sub) + '</span>' : '') + '</div>' + (o.right || '') + '</header>';
};
AR.bigTitle = function (title, sub, right) { return '<header class="ph"><div class="ph-title"><h1 class="ph-big">' + esc(title) + '</h1>' + (sub ? '<p class="ph-sub">' + esc(sub) + '</p>' : '') + '</div>' + (right || '') + '</header>'; };
AR.bar = function (active) {
  var items = [['today', 'Today', 'today.html'], ['stats', 'Stats', 'stats.html'], ['watch', 'Watch', 'watch.html'], ['search', 'Search', 'search.html']];
  return '<nav class="bar" aria-label="Main"><div class="bar-in">' + items.map(function (it) {
    return '<a href="' + AR.to(it[2]) + '"' + (it[0] === active ? ' aria-current="page"' : '') + '>' + AR.ico(it[0]) + '<span>' + it[1] + '</span></a>'; }).join('') + '</div></nav>';
};
AR.find = function (o) {
  o = o || {};
  if (o.link) return '<a class="find" href="' + o.link + '" role="search">' + AR.ico('search') + '<span>Search teams and players</span></a>';
  return '<label class="find">' + AR.ico('search') + '<span class="vh">Search</span><input id="find" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Search teams and players" value="' + esc(o.value || '') + '">' +
    (o.value ? '<button class="find-x" data-clear aria-label="Clear search">' + AR.ico('x', 'ico--s') + '</button>' : '') + '</label>';
};

/* A team tile: a solid team colour tile, used where the team itself is the answer. */
AR.teamTile = function (team, inner, href, cls) { var f = AR.field(team || {}); if (typeof inner === 'function') { AR.onField = true; inner = inner(); AR.onField = false; } return href ? '<a class="tile tile--team ' + (cls || '') + '" style="' + f.style + '" href="' + href + '">' + inner + '</a>' : '<div class="tile tile--team ' + (cls || '') + '" style="' + f.style + '">' + inner + '</div>'; };

/* ============================== section block ============================== */
AR.sec = function (title, body, o) {
  o = o || {};
  return '<section class="sec"' + (o.id ? ' id="' + o.id + '"' : '') + '><div class="sec-h"><h2 class="sec-t">' + esc(title) + '</h2>' + (o.note ? '<span class="sec-n">' + esc(o.note) + '</span>' : '') + '</div>' + body + '</section>';
};
AR.blk = function (inner, cls) { return '<div class="blk ' + (cls || '') + '">' + inner + '</div>'; };
AR.rows = function (list) { return '<div class="rows">' + list.join('') + '</div>'; };
AR.foot = function (label, href) { return '<a class="foot" href="' + href + '"><span>' + esc(label) + '</span>' + AR.ico('chev', 'ico--s') + '</a>'; };
AR.note = function (text, top) { return '<p class="note' + (top ? ' note--top' : '') + '">' + esc(text) + '</p>'; };
AR.empty = function (title, text, btn) { return '<div class="empty"><p class="empty-t">' + esc(title) + '</p>' + (text ? '<p class="q s">' + esc(text) + '</p>' : '') + (btn || '') + '</div>'; };
AR.stamp = function (m) { var u = m && m.updatedAt; return '<p class="stamp">' + esc(u && u.text ? u.text : '') + (AR.fx ? '. Sample data.' : '') + '</p>'; };
AR.seg = function (name, items, active) {
  return '<div class="seg" role="group" data-segname="' + name + '">' + items.map(function (it) {
    var v = it.value != null ? it.value : it.label; return '<button data-seg="' + name + '" data-v="' + esc(v) + '" aria-pressed="' + (String(v) === String(active) ? 'true' : 'false') + '">' + esc(it.label) + '</button>'; }).join('') + '</div>';
};
AR.figs = function (items, o) {
  o = o || {};
  return '<div class="figs' + (o.wrap ? ' figs--wrap' : '') + '">' + items.map(function (it) {
    return '<div class="fig">' + AR.n(it.value == null ? '0' : it.value, o.size || 'cell', { roll: o.roll }) + '<span class="fig-l">' + esc(it.label) + '</span></div>'; }).join('') + '</div>';
};

/* ============================== list row ============================== */
AR.row = function (o) {
  var tag = o.href && !o.over ? 'a' : 'div';
  return '<' + tag + ' class="lr' + (o.tall ? ' lr--tall' : '') + (o.cls ? ' ' + o.cls : '') + '"' + (o.href && !o.over ? ' href="' + o.href + '"' : '') + '>' +
    (o.over && o.href ? '<a class="sr-go" href="' + o.href + '" aria-label="' + esc(o.title) + '"></a>' : '') +
    (o.rank != null ? '<span class="lr-rank">' + esc(o.rank) + '</span>' : '') + (o.lead || '') +
    '<span class="lr-main">' + (o.titleHtml ? '<span class="lr-t lr-t--fx">' + o.titleHtml + (o.titleNote ? '<span class="q s gw">' + esc(o.titleNote) + '</span>' : '') + '</span>' : '<span class="lr-t ' + (o.full ? '' : 'clamp2') + '">' + (o.full ? esc(o.title) : AR.words(o.title)) + (o.titleNote ? ' <span class="q s">' + esc(o.titleNote) + '</span>' : '') + '</span>') +
    (o.sub ? (o.subFit ? '<span class="lr-s cut" style="display:block"' + AR.fitAttr([o.sub].concat(o.subFit)) + '>' + esc(o.sub) + '</span>' : '<span class="lr-s clamp2">' + esc(o.sub) + '</span>') : '') + (o.extra || '') + '</span>' +
    (o.value != null || o.word || o.end ? '<span class="lr-end">' + (o.end || '') + (o.word ? '<span class="lr-word">' + esc(o.word) + '</span>' : '') + (o.value != null ? AR.n(o.value, 'cell') : '') + (o.valueNote ? '<span class="q">' + esc(o.valueNote) + '</span>' : '') + '</span>' : '') +
    (o.chev ? AR.ico('chev', 'ico--s chev') : '') + (o.below ? '<span class="lr-below">' + o.below + '</span>' : '') + '</' + tag + '>';
};

/* ============================== score row ============================== */
/* "vs Maryland Women". GENDER RULE: a college name carries Men or Women everywhere, except inside a context that
   states it in plain sight (a games group under a "Men's College" or "Women's College" heading, a team page whose
   title carries the tag, a search tile headed Men or Women). ctx true means such a context. The short form keeps the
   word and abbreviates the school ("vs MD Women"). */
function vs(g, teamId, ctx) { var H = g.home || {}, A = g.away || {}, home = H.id != null && String(H.id) === String(teamId), o = home ? A : H, pre = g.neutral ? 'vs ' : home ? 'vs ' : 'at ', gw = o.gender && !ctx ? ' ' + o.gender : '';
  return { opp: o, text: pre + (o.short || o.name || 'TBD') + gw, short: pre + (o.abbr || o.short || o.name || 'TBD') + gw, home: home }; }
/* one Date, in the device zone (or the zone RV is told to use), gives the day and the time together */
AR.when = function (iso) { if (!iso) return null; var d = new Date(iso); if (isNaN(d)) return null; var z = window.RV && RV.config && RV.config.timeZone ? { timeZone: RV.config.timeZone } : {};
  var f = function (o) { return d.toLocaleString('en-US', Object.assign({}, z, o)); };
  return { day: f({ weekday: 'short', month: 'short', day: 'numeric', year: d.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined }), date: f({ month: 'short', day: 'numeric' }), time: f({ hour: 'numeric', minute: '2-digit' }) }; };
/* the clock is built from its parts, never from a ready-made string */
AR.clock = function (g) { var c = g && g.clock; return (c && [c.periodLabel, c.display].filter(Boolean).join(' ')) || (g && g.statusText) || 'Live'; };
AR.vs = vs;
AR.gameHref = function (g) { return AR.to('game.html', { l: g.league, id: g.id }); };
AR.scoreRow = function (g, o) {
  o = o || {}; if (o.board) AR.surface = tok('--board'); if (o.onField) AR.surface = o.onField;
  g = Object.assign({}, g, { home: g.home || { tbd: true }, away: g.away || { tbd: true }, start: g.start || {} });
  /* in a list under a league heading (o.ctx) the heading says Men or Women; everywhere else each college name carries the word */
  var gw = function (t) { return t.gender && !o.ctx ? t.gender : ''; };
  var nm = function (t) { var n = t.short || t.name || 'TBD'; return (o.size || 'row') === 'row' && (n + ' ' + gw(t)).length > 18 && t.abbr ? t.abbr : n; };
  var size = o.size || 'row', ks = AR.keys(g.away, g.home), live = g.status === 'live', fin = g.status === 'final', pre = !live && !fin;
  var nsize = size === 'row' ? 'row' : size;
  function line(t, k, other) {
    var lost = fin && !t.winner && other.winner, score = (live || fin) && t.score != null ? AR.n(t.score, nsize, { roll: size !== 'row', id: o.ids ? o.ids + (t === g.home ? 'h' : 'a') : null }) : '';
    var rk = t.rank ? '<span class="rk">' + t.rank + '</span>' : '', rec = t.record && (pre || size === 'hero') ? '<span class="rec">' + esc(t.record) + '</span>' : '';
    return '<div class="sr-t' + (lost ? ' is-lost' : '') + (o.owner && String(o.owner.id) === String(t.id) ? ' is-own' : '') + '">' + keyEl(k) + AR.crest(t, size === 'hero' ? '48' : size === 'plate' ? '40' : '') +
      '<span class="sr-name">' + (size === 'hero' ? '<span class="clamp2">' + rk + (rk ? ' ' : '') + AR.words((nm(t).length > 26 && t.abbr ? t.abbr : nm(t)) + (gw(t) ? ' ' + gw(t) : '')) + '</span>' + rec : rk + '<span class="cut"' + (t.abbr && t.abbr !== nm(t) ? AR.fitAttr([nm(t), t.abbr]) : '') + '>' + esc(nm(t)) + '</span>' + (gw(t) ? '<span class="gw">' + esc(gw(t)) + '</span>' : '') + rec) + '</span>' + score + '</div>';
  }
  AR.surface = null; var st = '', top = '', tvl = g.tv && g.tv.label ? (g.tv.national && g.tv.national[0] || g.tv.local && g.tv.local[0] || g.tv.label) : null;
  if (size === 'row') {
    var tv = tvl ? '<span class="q cut" style="max-width:96px">' + esc(tvl) + '</span>' : '';
    if (live) st = AR.live(AR.clock(g)) + tv;
    else if (fin) st = '<span>' + esc(g.statusText) + '</span>' + (o.day ? '<span class="q">' + esc(g.start.date || g.start.day) + '</span>' : '');
    else if (g.status === 'pre') st = (o.day ? '<span class="q">' + esc(g.start.day) + '</span>' : '') + '<span>' + esc(g.start.timeTbd ? 'Time TBD' : g.start.time) + '</span>' + tv;
    else st = '<span>' + esc(g.statusText || 'No score') + '</span>' + (g.start.day ? '<span class="q">' + esc(g.start.date || g.start.day) + '</span>' : '');
    st = '<div class="sr-st">' + st + '</div>';
  } else {
    var right = [g.status === 'pre' || fin ? g.start.day : null, tvl].filter(Boolean).join(', ');
    var left = live ? AR.live('Live, ' + AR.clock(g)) : fin ? '<span>' + esc(g.statusText) + '</span>' :
      g.status === 'pre' ? (g.start.timeTbd ? '<span>Time TBD</span>' : AR.n(g.start.time, size, { roll: true })) : '<span>' + esc(g.statusText) + '</span>';
    top = '<div class="sr-top">' + left + '<span class="q cut">' + esc(right) + '</span></div>';
  }
  var bits = []; if (o.meta === false) g = Object.assign({}, g, { note: null, neutral: false, venue: null }); if (g.note) bits.push(g.note); if (g.neutral && !/neutral/i.test(g.note || '')) bits.push('Neutral site');
  if (size !== 'row' && o.venue !== false && g.venue && g.venue.name && bits.indexOf(g.venue.name) < 0) bits.push(g.venue.name + (g.venue.city ? ', ' + g.venue.city : ''));
  var watch = fin && g.hasHighlights && o.watch !== false && size === 'row' ? AR.watch(AR.to('story.html', { l: g.league, game: g.id }), 'Highlights') : '';
  var meta = bits.length || watch ? '<div class="sr-meta"><span class="cut">' + esc(bits.join(', ')) + '</span>' + watch + '</div>' : '';
  if (o.board) AR.surface = tok('--board'); if (o.onField) AR.surface = o.onField; var lines = line(g.away, ks[0], g.home) + line(g.home, ks[1], g.away); AR.surface = null;
  var long = size === 'hero' && Math.max((nm(g.away) + ' ' + gw(g.away)).length, (nm(g.home) + ' ' + gw(g.home)).length) > 10;
  return '<div class="sr sr--' + size + (long ? ' is-long' : '') + '" data-game="' + esc(g.id) + '">' + (o.link === false ? '' : '<a class="sr-go" href="' + AR.gameHref(g) + '" aria-label="' + esc(nm(g.away) + ' at ' + nm(g.home) + ', ' + (g.statusText || '')) + '"></a>') +
    top + '<div class="sr-teams">' + lines + '</div>' + st + meta + '</div>';
};

/* The one loud panel of a game is a solid team colour field: the followed side's colour, or the home team's when
   neither side is followed (their floor, their colour). It is the neutral board only when both sides are followed
   or the owner has no usable colour. Two team colours never sit side by side. */
AR.owner = function (g) {
  var h = g.home || {}, a = g.away || {}, fh = h.id != null && AR.followed(AR.fkey('team', h.league || g.league, h.id), h.followed), fa = a.id != null && AR.followed(AR.fkey('team', a.league || g.league, a.id), a.followed);
  if (fh && fa) return null;
  var own = fh ? h : fa ? a : (h.id != null ? h : null);
  return own && AR.field(own).how !== 'neutral' ? own : null;
};
AR.panel = function (g, o) {
  o = Object.assign({ size: 'plate' }, o || {}); var own = AR.owner(g);
  if (own) { var f = AR.field(own); AR.surface = f.bg; o.owner = own; o.onField = f.bg; AR.onField = true; var inner = AR.scoreRow(g, o); AR.surface = null; AR.onField = false; return '<div class="field field--flush" style="' + f.style + '">' + inner + '</div>'; }
  o.board = true; return '<div class="blk board">' + AR.scoreRow(g, o) + '</div>';
};

/* two sides, one stat: leaders and team stats on a game page */
AR.cmpHead = function (away, home) { away = away || {}; home = home || {}; var ks = AR.keys(away, home); return '<div class="cmp-h"><span>' + keyEl(ks[0]) + esc(away.short || 'TBD') + '</span><span>' + esc(home.short || 'TBD') + keyEl(ks[1]) + '</span></div>'; };
AR.cmp = function (label, a, h, o) {
  o = o || {}; var side = function (x, up) { return '<span class="cmp-s">' + AR.n(x.text, 'cell', { cls: up ? 'is-up' : '' }) + (x.name ? '<span class="q f clamp2">' + AR.words(x.name) + '</span>' : '') + '</span>'; };
  var au = o.up == null ? true : o.up === 'a' || o.up === 'both', hu = o.up == null ? true : o.up === 'h' || o.up === 'both', bars = '';
  if (o.keys && isFinite(o.av) && isFinite(o.hv) && (o.av + o.hv) > 0) { var m = Math.max(o.av, o.hv);
    var one = function (k, v) { return '<i' + (k.color && !k.hollow ? ' style="--k:' + k.color + ';--v:' + (v / m * 100).toFixed(1) + '%"' : ' style="--v:' + (v / m * 100).toFixed(1) + '%"') + '></i>'; };
    bars = '<span class="cmp-bars" aria-hidden="true"><span>' + one(o.keys[0], o.av) + '</span><span>' + one(o.keys[1], o.hv) + '</span></span>'; }
  return '<div class="cmp">' + side(a, au) + '<span class="cmp-l">' + esc(label) + '</span>' + side(h, hu) + bars + '</div>';
};

/* ============================== charts: two only, flat, in team colour ============================== */
/* Game flow: the lead through the game as solid steps. Above the line the away team leads, below it the home team. */
function chartW() { return AR.chartWidth || Math.max(200, Math.min(430, window.innerWidth || 390) - 66); }
AR.flow = function (game) {
  var g = game.header, plays = (game.plays || []).filter(function (p) { return p.homeScore != null && p.awayScore != null; }); if (!g || plays.length < 8) return '';
  var ks = AR.keys(g.away, g.home), ink2 = tok('--ink2'), ca = ks[0].color || ink2, ch = ks[1].color || ink2, W = chartW(), H = 116;
  var len = {}; plays.forEach(function (p) { var m = /^(\d+):(\d+)/.exec(p.clock || ''), sec = m ? +m[1] * 60 + +m[2] : parseFloat(p.clock) || 0; p._s = sec; len[p.period] = Math.max(len[p.period] || 0, sec); });
  var periods = Object.keys(len).map(Number).sort(function (a, b) { return a - b; }), start = {}, total = 0;
  periods.forEach(function (n) { len[n] = Math.ceil(len[n] / 300) * 300 || 300; start[n] = total; total += len[n]; });
  var pts = plays.map(function (p) { return [start[p.period] + len[p.period] - p._s, p.awayScore - p.homeScore]; });
  var hi = Math.max.apply(0, pts.map(function (p) { return p[1]; })), lo = Math.min.apply(0, pts.map(function (p) { return p[1]; })), top = Math.max(hi, 3), bot = Math.min(lo, -3), plotH = H - 24, mid = +(4 + top / (top - bot) * plotH).toFixed(1);
  var x = function (t) { return (t / total * W).toFixed(1); }, y = function (d) { return (4 + (top - d) / (top - bot) * plotH).toFixed(1); };
  var d = 'M0,' + mid, last = 0; pts.forEach(function (p) { d += 'H' + x(p[0]) + 'V' + y(p[1]); last = p[1]; }); d += 'H' + x(pts[pts.length - 1][0]) + 'V' + mid + 'Z';
  var id = 'fl' + String(game.id || g.id).replace(/\W/g, '');
  var ticks = periods.map(function (n) { var p = plays.filter(function (q) { return q.period === n; })[0]; return (start[n] ? '<line x1="' + x(start[n]) + '" x2="' + x(start[n]) + '" y1="4" y2="' + (H - 20) + '" class="ax"/>' : '') + '<text x="' + ((+x(start[n]) + +x(start[n] + len[n])) / 2).toFixed(1) + '" y="' + (H - 2) + '" text-anchor="middle" class="tk">' + esc(p && p.periodLabel || n) + '</text>'; }).join('');
  var words = [hi > 0 ? (g.away.short || 'Away') + ' led by as many as ' + hi : null, lo < 0 ? (g.home.short || 'Home') + ' by as many as ' + (-lo) : null].filter(Boolean).join(', ');
  return '<figure class="chart"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc('Game flow. ' + words) + '"><defs><clipPath id="' + id + 'a"><rect width="' + W + '" height="' + mid + '"/></clipPath><clipPath id="' + id + 'b"><rect y="' + mid + '" width="' + W + '" height="' + H + '"/></clipPath></defs>' + ticks +
    '<g class="chart-in"><path d="' + d + '" fill="' + ca + '" clip-path="url(#' + id + 'a)"/><path d="' + d + '" fill="' + ch + '" clip-path="url(#' + id + 'b)"/></g><line x1="0" x2="' + W + '" y1="' + mid + '" y2="' + mid + '" class="base"/></svg>' +
    '<figcaption class="chart-cap"><span>' + keyEl(ks[0]) + esc((g.away.short || 'Away') + (hi > 0 ? ' led by up to ' + hi : ' never led')) + '</span><span>' + keyEl(ks[1]) + esc((g.home.short || 'Home') + (lo < 0 ? ' led by up to ' + (-lo) : ' never led')) + '</span></figcaption></figure>';
};
/* Last games: one solid bar a game, the value on the bar, the opponent under it, the season average as a labelled line. */
AR.bars = function (items, team, o) {
  o = o || {}; if (!items.length) return ''; var k = AR.key(team || {}).color || tok('--ink'), W = chartW(), H = 150, base = 112, top = 22, n = items.length, slot = W / n, bw = Math.min(34, slot - 8);
  var mx = Math.max.apply(0, items.map(function (i) { return i.value || 0; }).concat(o.avg || 0)) || 1, y = function (v) { return base - (v / mx) * (base - top); };
  var ay = o.avg ? y(o.avg) : null, kink = inkOn(k);
  var bars = items.map(function (it, i) { var cx = slot * i + slot / 2, yy = y(it.value || 0), ly = yy - 5, inside = false;
    /* a label is 13 px tall and sits on the bar. If the dashed average line would cross it, it moves inside the bar
       (in the ink the contrast rule picks), or above the line when the bar is too short to hold it. */
    if (ay != null && ay > ly - 14 && ay < ly + 4) { if (base - yy >= 22 && ay < yy + 2) { ly = yy + 15; inside = true; } else if (base - yy >= 22 && ay >= yy + 2 && ay < yy + 19) { ly = Math.min(ay, yy) - 6; } else ly = Math.min(ay, yy) - 6; }
    return '<rect class="chart-bar" style="--i:' + i + '" x="' + (cx - bw / 2).toFixed(1) + '" y="' + yy.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(1, base - yy).toFixed(1) + '" rx="2" fill="' + k + '"/><text x="' + cx.toFixed(1) + '" y="' + ly.toFixed(1) + '" text-anchor="middle" class="val"' + (inside ? ' style="fill:' + kink + '"' : '') + '>' + esc(it.text) + '</text><text x="' + cx.toFixed(1) + '" y="' + (base + 15) + '" text-anchor="middle" class="tk">' + esc(it.label || '') + '</text>' + (it.sub ? '<text x="' + cx.toFixed(1) + '" y="' + (base + 31) + '" text-anchor="middle" class="tk' + (it.sub === 'W' ? ' b' : '') + '">' + esc(it.sub) + '</text>' : ''); }).join('');
  var avg = o.avg ? '<line x1="0" x2="' + W + '" y1="' + y(o.avg).toFixed(1) + '" y2="' + y(o.avg).toFixed(1) + '" class="avg"/>' : '';
  return '<figure class="chart"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label || 'Last games') + '">' + bars + avg + '<line x1="0" x2="' + W + '" y1="' + base + '" y2="' + base + '" class="base"/></svg>' + (o.avg ? '<figcaption class="chart-cap"><span><i class="avg-key"></i>' + esc(o.avgLabel || 'Season average') + '</span></figcaption>' : '') + '</figure>';
};

/* ============================== sheet: one style, one way to close ============================== */
AR.sheet = function (title, body) {
  AR.closeSheet(); var el = document.createElement('div'); el.className = 'sheet-wrap'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', title);
  el.innerHTML = '<div class="sheet"><div class="sheet-h"><h2 class="sec-t">' + esc(title) + '</h2><button class="iconbtn" data-sheet-close aria-label="Close">' + AR.ico('x') + '</button></div><div class="sheet-b">' + body + '</div></div>';
  el.addEventListener('click', function (e) { if (e.target === el || e.target.closest('[data-sheet-close]')) AR.closeSheet(); });
  document.body.appendChild(el); return el;
};
AR.closeSheet = function () { var el = document.querySelector('.sheet-wrap'); if (el) el.remove(); };
/* swap the content under a segmented control with a short cross-slide */
AR.swap = function (el, html) { if (!el) return; el.innerHTML = html; AR.fit(el); el.classList.remove('is-swap'); void el.offsetWidth; el.classList.add('is-swap'); };

/* ============================== stat table ============================== */
/* cols: RV columns. rows: [{name, sub, href, stats, wide, sum}]. Points is always the second, pinned column. */
AR.table = function (cols, rows, o) {
  o = o || {}; var pts = cols.filter(function (c) { return c.key === 'pts'; })[0], rest = cols.filter(function (c) { return c.key !== 'pts'; }), fmt = window.RV && RV.fmt && RV.fmt.stat;
  function cell(c, r) { var v = r.stats ? r.stats[c.key] : null; if (v == null) return '<span class="q">-</span>'; var t = o.avg && c.unit === 'num' ? AR.num(v, 'avg') : fmt ? fmt(v, c.unit) : v; return esc(t == null ? v : t); }
  var head = '<tr><th class="c-name">' + esc(o.first || 'Player') + '</th>' + (pts ? '<th class="c-pts" title="' + esc(pts.long || 'Points') + '">' + esc(pts.label || 'PTS') + '</th>' : '') + rest.map(function (c) { return '<th title="' + esc(c.long || c.label) + '">' + esc(c.label) + '</th>'; }).join('') + '</tr>';
  var body = rows.map(function (r) {
    var name = '<td class="c-name">' + (r.href ? '<a href="' + r.href + '">' : '') + '<span class="clamp2">' + (r.key ? keyEl(r.key) : '') + AR.words(r.name) + '</span>' + (r.sub ? '<span class="q cut">' + esc(r.sub) + '</span>' : '') + (r.href ? '</a>' : '') + '</td>';
    if (r.wide) return '<tr>' + name + '<td class="c-wide" colspan="' + (rest.length + (pts ? 1 : 0)) + '">' + esc(r.wide) + '</td></tr>';
    return '<tr' + (r.sum ? ' class="is-sum"' : '') + '>' + name + (pts ? '<td class="c-pts">' + cell(pts, r) + '</td>' : '') + rest.map(function (c) { return '<td>' + cell(c, r) + '</td>'; }).join('') + '</tr>';
  }).join('');
  return '<div class="tbl' + (o.narrow ? ' tbl--narrow' : '') + (o.wide ? ' tbl--wide' : '') + '" tabindex="0" role="region" aria-label="' + esc(o.label || 'Stats table') + '"><table><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>';
};

/* ============================== story circle ============================== */
AR.story = function (s, href) {
  var team = s.team || { logo: s.kind === 'team' ? s.image : null, color: s.color, short: s.short };
  var inner = s.kind === 'player' ? AR.av({ photo: s.image, name: { initials: (s.name || '').split(/\s+/).map(function (w) { return w.charAt(0); }).join('').slice(0, 2) } }, null, team) : AR.crest(team);
  return '<a class="story' + (s.unseen ? '' : ' is-seen') + '" href="' + href + '" aria-label="' + esc(s.name + ', ' + s.clips.length + ' clips') + '"><span class="story-ring"><span class="story-in">' + inner + '</span></span><span class="story-l clamp2">' + AR.words(s.kind === 'team' && s.team ? AR.tname(s.team, 10) : (s.short || s.name)) + '</span></a>';
};

/* ============================== skeletons: same boxes as the real thing ============================== */
AR.sk = function (kind) {
  var bar = function (w, h, g) { return '<div class="sk' + (g ? ' sk--g' : '') + '" style="width:' + w + ';height:' + h + 'px"></div>'; };
  var row = function (h) { return '<div class="lr" style="min-height:' + (h || 60) + 'px"><div class="sk" style="width:40px;height:40px;border-radius:50%"></div><div class="lr-main" style="display:grid;gap:8px">' + bar('60%', 16) + bar('40%', 12) + '</div></div>'; };
  var many = function (n, h) { var o = ''; for (var i = 0; i < n; i++) o += row(h); return o; };
  var blk = function (n, h, title) { return '<section class="sec"><div class="sec-h">' + (title ? '<h2 class="sec-t">' + title + '</h2>' : bar('40%', 28, 1)) + '</div><div class="blk rows">' + many(n, h) + '</div></section>'; };
  var box = function (h) { return '<div class="blk sk-box" style="height:' + h + 'px"></div>'; };
  /* each skeleton holds the same boxes at the same heights as the page it stands in for, and the real fixed chrome */
  if (kind === 'today') return '<header class="ph ph--tight"><div class="ph-title"><h1 class="ph-big">Today</h1></div><span class="iconbtn">' + AR.ico('gear') + '</span></header>' + AR.find({ link: AR.to('search.html', { kb: 1 }) }) + '<div style="height:var(--s4)"></div>' + box(168) + blk(2, 66, 'My teams') +
    '<section class="sec"><div class="sec-h"><h2 class="sec-t">Games</h2></div><div class="blk" style="height:54px"></div></section><div class="after-ctl">' + blk(3, 96) + '</div>' + AR.bar('today');
  if (kind === 'game') return AR.ph({}) + box(300) + blk(1, 150, 'Game flow') + blk(2, 48, 'By quarter') + AR.bar('today');
  if (kind === 'field') return AR.ph({}) + '<div class="th"><div class="th-row">' + bar('48px', 48, 1) + bar('104px', 44, 1) + '</div>' + bar('70%', 30, 1) + '<div style="height:6px"></div>' + bar('50%', 18, 1) + '</div>' + box(168) + blk(1, 96) + blk(3) + AR.bar('today');
  if (kind === 'player') return AR.ph({}) + box(250) + '<p class="note">&nbsp;</p>' + blk(4, 48) + AR.bar('today');
  var tiles = '<section class="sec"><div class="sec-h">' + bar('45%', 28, 1) + '</div><div class="tiles"><div class="blk sk-box" style="height:154px"></div><div class="blk sk-box" style="height:154px"></div></div></section>';
  AR.skTiles = tiles;
  if (kind === 'search') return q.get('q') ? AR.find({ value: q.get('q') }) + '<div style="height:var(--s4)"></div>' + tiles + (q.get('kb') === '1' ? '' : AR.bar('search')) : AR.bigTitle('Search') + AR.find({}) + '<div style="height:var(--s4)"></div>' + blk(3, 60, 'My teams') + AR.bar('search');
  if (kind === 'watch') return AR.bigTitle('Watch', 'Video only') + box(154) + '<div style="height:var(--s2)"></div><div class="blk rows">' + many(1, 72) + '</div>' + '<section class="sec"><div class="sec-h"><h2 class="sec-t">Highlights</h2></div><div class="blk" style="height:126px"></div></section>' + blk(3, 60, 'Latest clips') + AR.bar('watch');
  if (kind === 'none') return '';
  return '<div class="ph">' + bar('50%', 44, 1) + '</div>' + bar('100%', 52, 1) + blk(2) + blk(4) + AR.bar('today');
};

/* ============================== boot and events ============================== */
AR.load = async function (fn) { return await fn(); };
/* a team, player or game that cannot be shown: a designed state with a way back, the same on every page */
AR.gone = function (what, m) {
  var off = m && m.error && m.error.code && m.error.code !== 'not-found';
  return AR.ph({ title: what }) + AR.blk(AR.empty(off ? 'This ' + what.toLowerCase() + ' did not load' : 'This ' + what.toLowerCase() + ' is not available', off ? 'Check the connection and try again.' : 'It may have moved, or the season has not started.',
    '<div style="display:flex;gap:var(--s2);flex-wrap:wrap;justify-content:center">' + (off ? '<button class="btn" onclick="location.reload()">Try again</button>' : '') + '<button class="btn' + (off ? ' btn--quiet' : '') + '" data-back>Go back</button>' + AR.btn('Search', AR.to('search.html'), 'btn--quiet') + '</div>')) + AR.bar('today');
};
AR.boot = async function (screen, o) {
  o = o || {}; var app = document.getElementById('app');
  app.innerHTML = AR.sk(o.sk);
  /* live by default. Sample data only when the address says ?fx=1. Nothing stored by the hub is read. */
  try { if (AR.fx) await RV.useFixtures(true); await screen(app); }
  catch (e) { console.error(e); app.innerHTML = AR.ph({}) + AR.blk(AR.empty('This page did not load', 'Check the connection and try again.', '<button class="btn" onclick="location.reload()">Try again</button>')); }
  AR.fit(app);
  app.classList.add('is-first'); setTimeout(function () { app.classList.remove('is-first'); }, 900);
  document.documentElement.setAttribute('data-ready', '1');
};
/* page transitions can be cut short by a fast second tap or Back; that is fine and must not surface as an error */
['pagereveal', 'pageswap'].forEach(function (n) { window.addEventListener(n, function (e) { var v = e.viewTransition; if (v) ['ready', 'finished', 'updateCallbackDone'].forEach(function (k) { if (v[k] && v[k].catch) v[k].catch(function () {}); }); }); });
document.addEventListener('click', function (e) {
  var t = e.target.closest('[data-seg],[data-follow],[data-back],[data-theme-toggle]'); if (!t) return;
  if (t.hasAttribute('data-seg')) {
    [].forEach.call(t.parentNode.children, function (b) { b.setAttribute('aria-pressed', b === t ? 'true' : 'false'); });
    var fn = AR.on[t.getAttribute('data-seg')]; if (fn) fn(t.getAttribute('data-v'), t);
  } else if (t.hasAttribute('data-follow')) {
    /* saved for the session under our own key; RV's follow lists are read only and are not written */
    var on = t.getAttribute('aria-pressed') !== 'true'; t.setAttribute('aria-pressed', on ? 'true' : 'false');
    if (t.getAttribute('data-fkey')) { AR.setFollow(t.getAttribute('data-fkey'), on); document.dispatchEvent(new CustomEvent('arena:follow')); }
    t.innerHTML = AR.ico(on ? 'check' : 'plus', 'ico--s') + '<span>' + (on ? 'Following' : 'Follow') + '</span>';
  } else if (t.hasAttribute('data-back')) {
    if (history.length > 1 && document.referrer) history.back(); else location.href = AR.to('today.html');
  } else if (t.hasAttribute('data-theme-toggle')) {
    var p = new URLSearchParams(location.search); p.set('theme', AR.theme() === 'dark' ? 'light' : 'dark'); location.search = p.toString();
  }
});
})();
