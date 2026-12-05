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
AR.theme = function () { return root.getAttribute('data-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); };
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
  else { bg = norm(tok('--ink')); how = 'neutral'; }
  var ink = inkOn(bg), quiet = mix(ink, bg, 0.8); if (contrast(quiet, bg) < 4.5) quiet = ink;
  return { bg: bg, ink: ink, quiet: quiet, how: how, ratio: contrast(bg, ink), edge: contrast(bg, g), style: '--f-bg:' + bg + ';--f-ink:' + ink + ';--f-quiet:' + quiet };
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
AR.miss = function (img) { var p = img.parentNode; if (!p) return; img.remove(); p.classList.add('is-empty'); };
function fb3(team) { var a = team && team.abbr; if (a && a.length <= 3) return a; var w = String(team && (team.location || team.short || team.name) || '?').split(/\s+/); return w.map(function (x) { return x.charAt(0); }).join('').slice(0, 3).toUpperCase(); }
AR.crest = function (team, size) {
  team = team || {}; var k = AR.key(team), st = k.color ? ' style="--k:' + k.color + ';--k-ink:' + inkOn(k.color) + '"' : '';
  return '<span class="crest' + (size ? ' crest--' + size : '') + (team.logo ? '' : ' is-empty') + '" data-fb="' + esc(fb3(team)) + '"' + st + '>' +
    (team.logo ? '<img src="' + esc(team.logo) + '" alt="" loading="lazy" onerror="AR.miss(this)">' : '') + '</span>';
};
AR.av = function (p, size) {
  p = p || {}; var name = p.name || {}, f = p.jersey ? '#' + p.jersey : (name.initials || '');
  return '<span class="av' + (size ? ' av--' + size : '') + (p.photo ? '' : ' is-empty') + '" data-fb="' + esc(f) + '">' +
    (p.photo ? '<img src="' + esc(p.photo) + '" alt="" loading="lazy" onerror="AR.miss(this)">' : '') + '</span>';
};
/* A numeral. size: hero, plate, row, cell. roll: digits get their own boxes so one digit can move alone. */
AR.n = function (text, size, o) {
  o = o || {}; text = text == null ? '' : String(text); var unit = '';
  if (/%$/.test(text)) { unit = '<span class="u">%</span>'; text = text.slice(0, -1); }
  var m = /^(.*\d)\s?(AM|PM)$/.exec(text); if (m) { text = m[1]; unit = '<span class="u">' + m[2] + '</span>'; }
  var body = o.roll ? text.split('').map(function (ch, i) { return '<span class="d" style="--i:' + i + '">' + esc(ch) + '</span>'; }).join('') : esc(text);
  return '<span class="n n--' + (size || 'cell') + (o.roll ? ' is-in' : '') + (o.cls ? ' ' + o.cls : '') + '"' + (o.id ? ' id="' + o.id + '"' : '') + '>' + body + unit + '</span>';
};
/* Number roll on update: only the digits that changed move. */
AR.roll = function (el, text) {
  if (!el) return; text = String(text); var old = [].map.call(el.querySelectorAll('.d'), function (d) { return d.textContent; }), pad = text.length - old.length;
  el.classList.remove('is-in');
  el.innerHTML = text.split('').map(function (ch, i) { var was = old[i - pad]; return '<span class="d' + (was !== ch ? ' is-roll' : '') + '">' + esc(ch) + '</span>'; }).join('');
};
AR.live = function (text) { return '<span class="live"><i class="pulse"></i>' + esc(text) + '</span>'; };
AR.watch = function (href, label) { return '<a class="watch" href="' + href + '">' + AR.ico('play') + esc(label || 'Watch') + '</a>'; };
AR.follow = function (on, what) { return '<button class="follow" data-follow aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="' + esc((on ? 'Following ' : 'Follow ') + (what || '')) + '">' + AR.ico(on ? 'check' : 'plus', 'ico--s') + '<span>' + (on ? 'Following' : 'Follow') + '</span></button>'; };
AR.btn = function (label, href, cls) { return '<a class="btn ' + (cls || '') + '" href="' + href + '">' + label + '</a>'; };

/* ============================== page chrome ============================== */
AR.ph = function (o) {
  o = o || {};
  return '<header class="ph">' + (o.back !== false ? '<button class="iconbtn" data-back aria-label="Back">' + AR.ico('back') + '</button>' : '') +
    '<div class="ph-title cut">' + (o.title ? esc(o.title) : '') + (o.sub ? ' <span class="q">' + esc(o.sub) + '</span>' : '') + '</div>' + (o.right || '') + '</header>';
};
AR.bigTitle = function (title, sub, right) { return '<header class="ph"><div class="ph-title"><h1 class="ph-big">' + esc(title) + '</h1>' + (sub ? '<p class="ph-sub">' + esc(sub) + '</p>' : '') + '</div>' + (right || '') + '</header>'; };
AR.bar = function (active) {
  var items = [['today', 'Today', 'today.html'], ['stats', 'Stats', 'stats.html'], ['watch', 'Watch', 'story.html'], ['search', 'Search', 'search.html']];
  return '<nav class="bar" aria-label="Main"><div class="bar-in">' + items.map(function (it) {
    return '<a href="' + AR.to(it[2]) + '"' + (it[0] === active ? ' aria-current="page"' : '') + '>' + AR.ico(it[0]) + '<span>' + it[1] + '</span></a>'; }).join('') + '</div></nav>';
};
AR.find = function (o) {
  o = o || {};
  if (o.link) return '<a class="find" href="' + o.link + '" role="search">' + AR.ico('search') + '<span>Search teams and players</span></a>';
  return '<label class="find">' + AR.ico('search') + '<span class="vh">Search</span><input id="find" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Search teams and players" value="' + esc(o.value || '') + '">' +
    (o.value ? '<button class="find-x" data-clear aria-label="Clear search">' + AR.ico('x', 'ico--s') + '</button>' : '') + '</label>';
};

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
AR.stamp = function (m) { var u = m && m.updatedAt; return '<p class="stamp">' + esc(u && u.text ? u.text : '') + (AR.fx ? (AR.fellBack ? '. No connection, showing sample data.' : '. Sample data.') : '') + '</p>'; };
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
  return '<' + tag + ' class="lr' + (o.tall ? ' lr--tall' : '') + '"' + (o.href && !o.over ? ' href="' + o.href + '"' : '') + '>' +
    (o.over && o.href ? '<a class="sr-go" href="' + o.href + '" aria-label="' + esc(o.title) + '"></a>' : '') +
    (o.rank != null ? '<span class="lr-rank">' + esc(o.rank) + '</span>' : '') + (o.lead || '') +
    '<span class="lr-main"><span class="lr-t cut" style="display:block">' + esc(o.title) + (o.titleNote ? ' <span class="q s">' + esc(o.titleNote) + '</span>' : '') + '</span>' +
    (o.sub ? '<span class="lr-s cut" style="display:block">' + esc(o.sub) + '</span>' : '') + (o.extra || '') + '</span>' +
    (o.value != null || o.word || o.end ? '<span class="lr-end">' + (o.end || '') + (o.word ? '<span class="lr-word">' + esc(o.word) + '</span>' : '') + (o.value != null ? AR.n(o.value, 'cell') : '') + (o.valueNote ? '<span class="q">' + esc(o.valueNote) + '</span>' : '') + '</span>' : '') +
    (o.chev ? AR.ico('chev', 'ico--s chev') : '') + (o.below ? '<span class="lr-below">' + o.below + '</span>' : '') + '</' + tag + '>';
};

/* ============================== score row ============================== */
function vs(g, teamId) { var H = g.home || {}, A = g.away || {}, home = H.id != null && String(H.id) === String(teamId), o = home ? A : H; return { opp: o, text: (g.neutral ? 'vs ' : home ? 'vs ' : 'at ') + (o.short || o.name || 'TBD'), home: home }; }
/* the clock is built from its parts, never from a ready-made string */
AR.clock = function (g) { var c = g && g.clock; return (c && [c.periodLabel, c.display].filter(Boolean).join(' ')) || (g && g.statusText) || 'Live'; };
AR.vs = vs;
AR.gameHref = function (g) { return AR.to('game.html', { l: g.league, id: g.id }); };
AR.scoreRow = function (g, o) {
  o = o || {}; if (o.board) AR.surface = tok('--board');
  g = Object.assign({}, g, { home: g.home || { tbd: true }, away: g.away || { tbd: true }, start: g.start || {} });
  var nm = function (t) { return t.short || t.name || 'TBD'; };
  var size = o.size || 'row', ks = AR.keys(g.away, g.home), live = g.status === 'live', fin = g.status === 'final', pre = !live && !fin;
  var nsize = size === 'row' ? 'row' : size;
  function line(t, k, other) {
    var lost = fin && !t.winner && other.winner, score = (live || fin) && t.score != null ? AR.n(t.score, nsize, { roll: size !== 'row', id: o.ids ? o.ids + (t === g.home ? 'h' : 'a') : null }) : '';
    var rk = t.rank ? '<span class="rk">' + t.rank + '</span>' : '', rec = t.record && (pre || size === 'hero') ? '<span class="rec">' + esc(t.record) + '</span>' : '';
    return '<div class="sr-t' + (lost ? ' is-lost' : '') + '">' + keyEl(k) + AR.crest(t, size === 'hero' ? '48' : size === 'plate' ? '40' : '') +
      '<span class="sr-name">' + (size === 'hero' ? '<span class="cut" style="max-width:100%">' + rk + (rk ? ' ' : '') + esc(nm(t)) + '</span>' + rec : rk + '<span class="cut">' + esc(nm(t)) + '</span>' + rec) + '</span>' + score + '</div>';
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
    var left = live ? AR.live(AR.clock(g)) : fin ? '<span>' + esc(g.statusText) + '</span>' :
      g.status === 'pre' ? (g.start.timeTbd ? '<span>Time TBD</span>' : AR.n(g.start.time, size, { roll: true })) : '<span>' + esc(g.statusText) + '</span>';
    top = '<div class="sr-top">' + left + '<span class="q cut">' + esc(right) + '</span></div>';
  }
  var bits = []; if (o.meta === false) g = Object.assign({}, g, { note: null, neutral: false, venue: null }); if (g.note) bits.push(g.note); if (g.neutral && !/neutral/i.test(g.note || '')) bits.push('Neutral site');
  if (size !== 'row' && g.venue && g.venue.name && bits.indexOf(g.venue.name) < 0) bits.push(g.venue.name + (g.venue.city ? ', ' + g.venue.city : ''));
  var watch = fin && g.hasHighlights && o.watch !== false && size === 'row' ? AR.watch(AR.to('story.html', { l: g.league, game: g.id }), 'Highlights') : '';
  var meta = bits.length || watch ? '<div class="sr-meta"><span class="cut">' + esc(bits.join(', ')) + '</span>' + watch + '</div>' : '';
  if (o.board) AR.surface = tok('--board'); var lines = line(g.away, ks[0], g.home) + line(g.home, ks[1], g.away); AR.surface = null;
  return '<div class="sr sr--' + size + '" data-game="' + esc(g.id) + '">' + (o.link === false ? '' : '<a class="sr-go" href="' + AR.gameHref(g) + '" aria-label="' + esc(nm(g.away) + ' at ' + nm(g.home) + ', ' + (g.statusText || '')) + '"></a>') +
    top + '<div class="sr-teams">' + lines + '</div>' + st + meta + '</div>';
};

/* two sides, one stat: leaders and team stats on a game page */
AR.cmpHead = function (away, home) { away = away || {}; home = home || {}; var ks = AR.keys(away, home); return '<div class="cmp-h"><span>' + keyEl(ks[0]) + esc(away.short || 'TBD') + '</span><span>' + esc(home.short || 'TBD') + keyEl(ks[1]) + '</span></div>'; };
AR.cmp = function (label, a, h, o) {
  o = o || {}; var side = function (x, up) { return '<span class="cmp-s">' + AR.n(x.text, 'cell', { cls: up ? 'is-up' : '' }) + (x.name ? '<span class="q f cut">' + esc(x.name) + '</span>' : '') + '</span>'; };
  var au = o.up == null ? true : o.up === 'a' || o.up === 'both', hu = o.up == null ? true : o.up === 'h' || o.up === 'both';
  return '<div class="cmp">' + side(a, au) + '<span class="cmp-l">' + esc(label) + '</span>' + side(h, hu) + '</div>';
};

/* ============================== stat table ============================== */
/* cols: RV columns. rows: [{name, sub, href, stats, wide, sum}]. Points is always the second, pinned column. */
AR.table = function (cols, rows, o) {
  o = o || {}; var pts = cols.filter(function (c) { return c.key === 'pts'; })[0], rest = cols.filter(function (c) { return c.key !== 'pts'; }), fmt = window.RV && RV.fmt && RV.fmt.stat;
  function cell(c, r) { var v = r.stats ? r.stats[c.key] : null; if (v == null) return '0' === String(v) ? '0' : '<span class="q">-</span>'; var t = fmt ? fmt(v, c.unit) : v; return esc(t == null ? v : t); }
  var head = '<tr><th class="c-name">' + esc(o.first || 'Player') + '</th>' + (pts ? '<th class="c-pts" title="Points">PTS</th>' : '') + rest.map(function (c) { return '<th title="' + esc(c.long || c.label) + '">' + esc(c.label) + '</th>'; }).join('') + '</tr>';
  var body = rows.map(function (r) {
    var name = '<td class="c-name">' + (r.href ? '<a href="' + r.href + '">' : '') + esc(r.name) + (r.sub ? '<span class="q">' + esc(r.sub) + '</span>' : '') + (r.href ? '</a>' : '') + '</td>';
    if (r.wide) return '<tr>' + name + '<td class="c-wide" colspan="' + (rest.length + (pts ? 1 : 0)) + '">' + esc(r.wide) + '</td></tr>';
    return '<tr' + (r.sum ? ' class="is-sum"' : '') + '>' + name + (pts ? '<td class="c-pts">' + cell(pts, r) + '</td>' : '') + rest.map(function (c) { return '<td>' + cell(c, r) + '</td>'; }).join('') + '</tr>';
  }).join('');
  return '<div class="tbl' + (o.narrow ? ' tbl--narrow' : '') + '" tabindex="0" role="region" aria-label="' + esc(o.label || 'Stats table') + '"><table><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>';
};

/* ============================== story circle ============================== */
AR.story = function (s, href) {
  var inner = s.kind === 'player' ? AR.av({ photo: s.image, name: { initials: (s.short || '').charAt(0) } }) : AR.crest(s.team || { logo: s.image, color: s.color, short: s.short, abbr: s.team && s.team.abbr });
  return '<a class="story' + (s.unseen ? '' : ' is-seen') + '" href="' + href + '" aria-label="' + esc(s.name + ', ' + s.clips.length + ' clips') + '"><span class="story-ring"><span class="story-in">' + inner + '</span></span><span class="story-l cut">' + esc(s.short || s.name) + '</span></a>';
};

/* ============================== skeletons: same boxes as the real thing ============================== */
AR.sk = function (kind) {
  var bar = function (w, h, g) { return '<div class="sk' + (g ? ' sk--g' : '') + '" style="width:' + w + ';height:' + h + 'px"></div>'; };
  var row = '<div class="lr">' + '<div class="sk" style="width:40px;height:40px;border-radius:50%"></div><div class="lr-main" style="display:grid;gap:8px">' + bar('60%', 16) + bar('40%', 12) + '</div></div>';
  var blk = function (n) { return '<section class="sec"><div class="sec-h">' + bar('40%', 28, 1) + '</div><div class="blk rows">' + new Array(n + 1).join(row) + '</div></section>'; };
  if (kind === 'field') return '<div class="ph">' + bar('44px', 44, 1) + '</div><div class="th">' + bar('48px', 48, 1) + '<div class="th-main" style="display:grid;gap:8px">' + bar('70%', 28, 1) + bar('40%', 16, 1) + '</div></div><div class="blk" style="height:196px"></div>' + blk(1) + blk(3);
  return '<div class="ph">' + bar('50%', 44, 1) + '</div>' + bar('100%', 52, 1) + blk(2) + blk(4);
};

/* ============================== boot and events ============================== */
AR.load = async function (fn) {
  var m = await fn();
  if (m && m.error && m.empty && !AR.fx && m.error.code !== 'not-found') { await RV.useFixtures(true); AR.fx = true; AR.fellBack = true; m = await fn(); }
  return m;
};
AR.boot = async function (screen, o) {
  o = o || {}; var app = document.getElementById('app');
  app.innerHTML = AR.sk(o.sk);
  try { if (AR.fx || !navigator.onLine) { AR.fx = true; await RV.useFixtures(true); } await screen(app); }
  catch (e) { console.error(e); app.innerHTML = AR.ph({}) + AR.blk(AR.empty('This page did not load', 'Check the connection and try again.', '<button class="btn" onclick="location.reload()">Try again</button>')); }
  document.documentElement.setAttribute('data-ready', '1');
};
document.addEventListener('click', function (e) {
  var t = e.target.closest('[data-seg],[data-follow],[data-back],[data-theme-toggle]'); if (!t) return;
  if (t.hasAttribute('data-seg')) {
    [].forEach.call(t.parentNode.children, function (b) { b.setAttribute('aria-pressed', b === t ? 'true' : 'false'); });
    var fn = AR.on[t.getAttribute('data-seg')]; if (fn) fn(t.getAttribute('data-v'), t);
  } else if (t.hasAttribute('data-follow')) {
    /* RV follows are read only in this build, so the mark shows the tap and does not save */
    var on = t.getAttribute('aria-pressed') !== 'true'; t.setAttribute('aria-pressed', on ? 'true' : 'false');
    t.innerHTML = AR.ico(on ? 'check' : 'plus', 'ico--s') + '<span>' + (on ? 'Following' : 'Follow') + '</span>';
  } else if (t.hasAttribute('data-back')) {
    if (history.length > 1 && document.referrer) history.back(); else location.href = AR.to('today.html');
  } else if (t.hasAttribute('data-theme-toggle')) {
    var p = new URLSearchParams(location.search); p.set('theme', AR.theme() === 'dark' ? 'light' : 'dark'); location.search = p.toString();
  }
});
})();
