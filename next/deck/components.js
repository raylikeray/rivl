/* RIVL Deck: the component set. One builder per job; screens.js assembles pages from these and nothing else.
   Every builder takes RV models (see ../vm.js) and returns a DOM node. No builder holds data of its own. */
(function (root) {
'use strict';
const D = document;
const Q = new URLSearchParams(location.search);
const DK = { q: Q, sample: false };

/* ------------------------------------------------------------------ small DOM helper */
function h(tag, attrs) {
  const m = tag.split('.'); const n = D.createElement(m[0] || 'div');
  if (m.length > 1) n.className = m.slice(1).join(' ');
  if (attrs) for (const k of Object.keys(attrs)) {
    const v = attrs[k]; if (v == null || v === false) continue;
    if (k === 'style' && typeof v === 'object') { for (const p of Object.keys(v)) if (v[p] != null) n.style.setProperty(p, v[p]); }
    else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v);
    else if (k === 'text') n.textContent = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (let i = 2; i < arguments.length; i++) add(n, arguments[i]);
  return n;
}
function add(n, c) {
  if (c == null || c === false) return;
  if (Array.isArray(c)) { c.forEach(x => add(n, x)); return; }
  n.appendChild(typeof c === 'object' ? c : D.createTextNode(String(c)));
}
const t = (cls, text) => h('span.' + cls, { text: text });
const has = v => v != null && v !== '';

/* ------------------------------------------------------------------ links between screens */
function href(page, params) {
  const p = new URLSearchParams();
  if (params) for (const k of Object.keys(params)) if (has(params[k])) p.set(k, params[k]);
  if (Q.get('fx') === '1') p.set('fx', '1');
  const s = p.toString(); return page + '.html' + (s ? '?' + s : '');
}
const link = {
  team: tm => (!tm || tm.tbd || !tm.id ? null : tm.league === 'unrivaled' ? href('unrivaled', { club: tm.id }) : tm && tm.id ? href('team', { league: tm.league, id: tm.id }) : null),
  player: p => (p && p.id && p.league !== 'unrivaled' ? href('player', { league: p.league, id: p.id }) : null),
  game: g => (g && g.id && g.league !== 'unrivaled' ? href('game', { league: g.league, id: g.id }) : null),
  reel: g => href('story', { reel: g.league + '/' + g.id }),
  story: key => href('story', { subject: key })
};

/* ------------------------------------------------------------------ colour: how a raw team colour becomes a card face
   Rule (same in light and dark, because faces do not change with the theme):
   1. Take the team colour. Its luminance must sit between 0.035 and 0.50, so the face keeps at least 1.5 to 1 against
      the black ground and against the light ground. Too dark: it is lifted toward white in small steps (navy stays
      navy). Too light: the second colour is used when it fits, otherwise the colour is lowered toward black.
   2. Ink on the face is white when white reaches 4.5 to 1, otherwise black. One of the two always does.
   3. Quiet ink is the ink mixed toward the face, kept at 4.5 to 1 or better. Never grey.
   4. The jersey number art takes the team's second colour when that reaches 3 to 1 on the face, otherwise ink.
   5. No colour at all: the slate face.
   6. Two teams in one game: if the two faces are closer than 0.14 in OKLab, the away team moves to its second colour
      when that fits and is far enough, otherwise its face is shifted lighter or darker until it is. */
const hex2rgb = x => { x = String(x || '').replace('#', ''); if (x.length === 3) x = x.replace(/./g, c => c + c); const n = parseInt(x, 16); return /^[0-9a-f]{6}$/i.test(x) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : null; };
const rgb2hex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const lum = c => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
function oklab(c) {
  const r = lin(c[0]), g = lin(c[1]), b = lin(c[2]);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
const apart = (a, b) => { const x = oklab(a), y = oklab(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
const WHITE = [255, 255, 255], BLACK = [0, 0, 0], SLATE = [46, 49, 56];
const LO = 0.035, HI = 0.5;
const fits = c => { const y = lum(c); return y >= LO && y <= HI; };
function fitFace(c) {
  let k = 0, out = c;
  while (lum(out) < LO && k < 1) { k += 0.02; out = mix(c, WHITE, k); }
  while (lum(out) > HI && k < 1) { k += 0.02; out = mix(c, BLACK, k); }
  return out;
}
function faceOf(team) {
  const a = team && hex2rgb(team.color), b = team && hex2rgb(team.altColor);
  if (!a) return { face: SLATE, alt: null, source: 'slate' };
  if (fits(a)) return { face: a, alt: b, source: 'team colour' };
  if (lum(a) > HI && b && fits(b)) return { face: b, alt: a, source: 'second colour' };
  return { face: fitFace(a), alt: b, source: lum(a) < LO ? 'lifted' : 'lowered' };
}
function inks(face, alt) {
  const ink = ratio(WHITE, face) >= 4.5 ? WHITE : BLACK;
  let soft = mix(ink, face, 0.28), k = 0.28;
  while (ratio(soft, face) < 4.5 && k > 0) { k -= 0.04; soft = mix(ink, face, Math.max(k, 0)); }
  const art = alt && ratio(alt, face) >= 3 ? alt : ink;
  const tone = mix(face, ink === WHITE ? BLACK : WHITE, 0.16);
  return { ink, soft, art, tone };
}
function paint(team, against) {
  const f = faceOf(team); let face = f.face, source = f.source, alt = f.alt;
  if (against && apart(face, against) < 0.14) {
    if (alt && fits(alt) && apart(alt, against) >= 0.14) { const old = face; face = alt; alt = old; source = 'second colour, to stay apart'; }
    else {
      const to = lum(face) < 0.12 ? WHITE : BLACK; let k = 0, out = face;
      while (apart(out, against) < 0.14 && k < 0.6) { k += 0.04; out = fitFace(mix(face, to, k)); }
      face = out; source = 'shifted, to stay apart';
    }
  }
  const i = inks(face, alt);
  return { rgb: face, face: rgb2hex(face), ink: rgb2hex(i.ink), soft: rgb2hex(i.soft), art: rgb2hex(i.art), tone: rgb2hex(i.tone), source,
    inkRatio: ratio(i.ink, face), softRatio: ratio(i.soft, face), artRatio: ratio(i.art, face) };
}
const paintVars = p => ({ '--face': p.face, '--ink': p.ink, '--ink-2': p.soft, '--art': p.art, '--tone': p.tone });
DK.colour = { paint, ratio, hex2rgb, lum, apart, rgb2hex };

/* ------------------------------------------------------------------ icons: one family, 24 grid, 2 px round stroke */
const ICONS = {
  today: '<rect x="3.5" y="5" width="17" height="15.5" rx="3.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  'today-on': '<path class="fill" d="M7 2a1 1 0 0 1 2 0v1.5h6V2a1 1 0 1 1 2 0v1.6A4.5 4.5 0 0 1 21.5 8v1h-19V8A4.5 4.5 0 0 1 7 3.6zM2.5 11h19v6a4.5 4.5 0 0 1-4.5 4.5H7A4.5 4.5 0 0 1 2.5 17z"/>',
  stats: '<path d="M5 20v-7M12 20V4M19 20v-10"/>',
  'stats-on': '<path class="fill" d="M3.2 13a1.8 1.8 0 0 1 3.6 0v7a1.8 1.8 0 0 1-3.6 0zM10.2 4a1.8 1.8 0 0 1 3.6 0v16a1.8 1.8 0 0 1-3.6 0zM17.2 10a1.8 1.8 0 0 1 3.6 0v10a1.8 1.8 0 0 1-3.6 0z"/>',
  watch: '<rect x="3" y="4.5" width="18" height="15" rx="4"/><path d="M10.2 9.2v5.6l4.8-2.8z"/>',
  'watch-on': '<path class="fill" fill-rule="evenodd" d="M7 3.5h10a5 5 0 0 1 5 5v7a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5v-7a5 5 0 0 1 5-5zm3 5.2v6.6a.8.8 0 0 0 1.2.7l5.6-3.3a.8.8 0 0 0 0-1.4l-5.6-3.3a.8.8 0 0 0-1.2.7z"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/>',
  'search-on': '<circle cx="10.5" cy="10.5" r="6.5" stroke-width="3.2"/><path d="M15.5 15.5 21 21" stroke-width="3.2"/>',
  back: '<path d="M14.5 5 8 12l6.5 7"/>',
  next: '<path d="M9.5 5 16 12l-6.5 7"/>',
  play: '<path class="fill" d="M7 4.9v14.2a1 1 0 0 0 1.5.9l12-7.1a1 1 0 0 0 0-1.8l-12-7.1A1 1 0 0 0 7 4.9z"/>',
  pause: '<path class="fill" d="M6 5a1.5 1.5 0 0 1 1.5-1.5h1A1.5 1.5 0 0 1 10 5v14a1.5 1.5 0 0 1-1.5 1.5h-1A1.5 1.5 0 0 1 6 19zM14 5a1.5 1.5 0 0 1 1.5-1.5h1A1.5 1.5 0 0 1 18 5v14a1.5 1.5 0 0 1-1.5 1.5h-1A1.5 1.5 0 0 1 14 19z"/>',
  sound: '<path d="M4 9.5h3l5-4v13l-5-4H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',
  mute: '<path d="M4 9.5h3l5-4v13l-5-4H4zM16 9.5l5 5M21 9.5l-5 5"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M5 12.5 10 17.5 19 7"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="3.5"/><path d="M3.5 10h17M8 3v4M16 3v4M8 14h2M14 14h2"/>',
  team: '<path d="M12 3 4.5 6v6c0 4.5 3.2 7.6 7.5 9 4.3-1.4 7.5-4.5 7.5-9V6z"/>',
  person: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c1-4 4-5.5 7.5-5.5s6.5 1.5 7.5 5.5"/>',
  rank: '<path d="M4 20h16M6 20v-6h4v6M10 20V8h4v12M14 20v-9h4v9"/>',
  star: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/>',
  sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'
};
function icon(name) {
  const s = D.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'icon'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = ICONS[name] || ''; return s;
}

/* ------------------------------------------------------------------ crest: a team logo, always on paper, with a made fallback */
const darkNow = () => { const f = D.documentElement.getAttribute('data-theme'); return f ? f === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; };
function mono(team, cls, size) {
  const p = paint(team); let label = (team && (team.abbr || (team.short || team.name || '?').slice(0, 3)) || '?').toUpperCase().slice(0, 4);
  if ((size || 32) < 44) label = label.slice(0, 1);     /* a small mark carries one letter, so no text falls under 13 px */
  return h('span.' + cls + (label.length > 3 ? '.is-long' : ''), { style: paintVars(p), 'aria-hidden': 'true', text: label });
}
function crest(team, size) {
  const box = h('span.crest.crest--' + (size || 32));
  if (!team || !team.logo) { box.appendChild(mono(team, 'crest__mono', size)); return box; }
  const img = h('img.crest__img', { alt: '', decoding: 'async' });
  /* ESPN keeps a second drawing of each logo for dark grounds. Try it in dark, fall back to the standard one. Not verified live. */
  const std = team.logo, alt = /espncdn\.com\/i\/teamlogos\/[a-z]+\/500\//.test(std) ? std.replace('/500/', '/500-dark/') : null;
  let stage = darkNow() && alt ? 0 : 1;
  img.onerror = () => { if (stage === 0) { stage = 1; img.src = std; } else { img.remove(); box.appendChild(mono(team, 'crest__mono', size)); } };
  img.src = stage === 0 ? alt : std; box.appendChild(img); return box;
}

/* ------------------------------------------------------------------ the picture on a card face: a photo, or the jersey itself */
function jerseyText(player) {
  if (!player) return '';
  if (has(player.jersey)) return String(player.jersey);
  const n = player.name || {}; return n.initials || (n.full || '?').slice(0, 1);
}
function art(player, kind) {
  const txt = jerseyText(player);
  return h('span.card__art' + (txt.length > 2 ? '.is-long' : ''), { 'aria-hidden': 'true', text: txt });
}
/* fills a face with the photo when one loads, the jersey art otherwise; the corner number shows only beside a photo */
function picture(face, player, corner) {
  const fallback = () => { face.classList.add('is-jersey'); face.appendChild(art(player)); };
  if (!player || !player.photo) { fallback(); return; }
  const img = h('img.card__photo', { alt: '', decoding: 'async' });
  img.onerror = () => { img.remove(); const c = face.querySelector('.card__num'); if (c) c.remove(); fallback(); };
  if (has(corner)) face.appendChild(h('span.card__num.num', { text: corner }));
  img.src = player.photo; face.appendChild(img);
}

/* ------------------------------------------------------------------ avatar: a person in a circle (rows, story circles) */
function avatar(player, team, size) {
  const p = paint(team), box = h('span.avatar.avatar--' + (size || 44), { style: paintVars(p) });
  const txt = () => box.appendChild(h('span.avatar__txt.num', { text: jerseyText(player) }));
  if (player && player.photo) { const img = h('img.avatar__img', { alt: '', decoding: 'async' }); img.onerror = () => { img.remove(); txt(); }; img.src = player.photo; box.appendChild(img); }
  else txt();
  return box;
}

/* ------------------------------------------------------------------ small parts */
function live(text) { return h('span.live', null, h('span.live__dot', { 'aria-hidden': 'true' }), 'Live', text ? h('span.live__clock.num', { text: text }) : null); }
function button(label, o) {
  o = o || {};
  const tag = o.href ? 'a' : 'button';
  return h(tag + '.btn.btn--' + (o.kind || 'secondary') + (o.block ? '.btn--block' : ''), { href: o.href, type: o.href ? null : 'button', onclick: o.onclick, 'aria-label': o.aria, 'aria-pressed': o.pressed }, o.icon ? icon(o.icon) : null, h('span', { text: label }));
}
/* follow mark: one design everywhere. RV never writes follows, so in this preview the change lasts for the visit only. */
function follow(on, what) {
  const b = h('button.follow' + (on ? '.is-on' : ''), { type: 'button', 'aria-pressed': on ? 'true' : 'false' });
  const draw = () => { b.textContent = ''; add(b, [icon(on ? 'check' : 'plus'), h('span', { text: on ? 'Following' : 'Follow' })]); b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.setAttribute('aria-label', (on ? 'Following ' : 'Follow ') + (what || '')); };
  b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); on = !on; draw(); });
  draw(); return b;
}
/* the one "pick one of a few": filled segment, no sliding box */
function seg(items, active, onpick, label) {
  const box = h('div.seg', { role: 'tablist', 'aria-label': label || null });
  items.forEach(it => {
    const b = h('button.seg__item' + (it.key === active ? '.is-on' : ''), { type: 'button', role: 'tab', 'aria-selected': it.key === active ? 'true' : 'false', text: it.label });
    b.addEventListener('click', () => {
      if (b.classList.contains('is-on')) return;
      box.querySelectorAll('.seg__item').forEach(x => { x.classList.remove('is-on'); x.setAttribute('aria-selected', 'false'); });
      b.classList.add('is-on'); b.setAttribute('aria-selected', 'true'); if (onpick) onpick(it.key);
    });
    box.appendChild(b);
  });
  return box;
}

/* ------------------------------------------------------------------ section block and paper group */
function section(title, o) {
  o = o || {};
  const s = h('section.sec' + (o.primary ? '.sec--primary' : ''), { 'aria-label': title },
    h('header.sec__head', null, h('h2.sec__title', { text: title }), o.aside ? (typeof o.aside === 'string' ? h('span.sec__aside', { text: o.aside }) : o.aside) : null));
  for (let i = 2; i < arguments.length; i++) add(s, arguments[i]);
  return s;
}
function group() { const g = h('div.group'); for (let i = 0; i < arguments.length; i++) add(g, arguments[i]); return g; }
/* list row: lead (crest, avatar or rank), two lines, a trailing value or mark */
function row(o) {
  const tag = o.href ? 'a' : 'div';
  return h(tag + '.row' + (o.foot ? '.row--foot' : ''), { href: o.href },
    o.rank != null ? h('span.row__rank.num', { text: o.rank }) : null,
    o.lead || null,
    h('span.row__body', null, h('span.row__title', { text: o.title }), o.sub ? h('span.row__sub', { text: o.sub }) : null),
    o.value != null ? h('span.row__value' + (o.plain ? '' : '.num'), { text: o.value }) : null,
    o.trail || null,
    o.href && !o.trail && o.value == null ? h('span.row__go', null, icon('next')) : null);
}
const more = (label, url) => h('a.row.row--foot', { href: url }, h('span.row__body', null, h('span.row__title', { text: label })), h('span.row__go', null, icon('next')));
/* a row of equal figures: record splits, season averages. primary: the one loud set on a screen */
function figures(items, o) {
  o = o || {};
  return h('div.figs' + (o.primary ? '.figs--primary' : ''), { style: { '--n': String(o.columns || items.length) } }, items.map(it =>
    h('div.figs__cell', null, h('span.figs__value.num', { text: has(it.value) ? it.value : 'None' }), h('span.figs__label', { text: it.label }))));
}
function note(text) { return h('p.note', { text: text }); }

/* ------------------------------------------------------------------ score row: the one design for every list of games */
/* What a game shows is decided from its status, never from whether a score is present: the feed sends 0 for games
   that were never played. */
const PLAYED = { live: 1, final: 1, suspended: 1 };
const played = g => !!(g && PLAYED[g.status]);
const clockText = g => (g && /half|end of/i.test(g.statusText || '') ? g.statusText : null) || (g && g.clock ? [g.clock.periodLabel, g.clock.display].filter(Boolean).join(' ') : null) || (g && g.statusText) || 'Live';
const STATE = { postponed: 'Postponed', cancelled: 'Cancelled', suspended: 'Suspended', delayed: 'Delayed' };
const teamName = tm => (tm && !tm.tbd && (tm.short || tm.name)) || 'To be decided';
function side(tm, g) {
  tm = tm || { tbd: true };
  const final = g.status === 'final', lost = final && !tm.winner, show = played(g) && tm.score != null;
  return h('span.score__team' + (lost ? '.is-lost' : ''), null, tm.tbd || !tm.id ? h('span.crest.crest--24') : crest(tm, 24),
    h('span.score__name', null, tm.rank ? h('span.score__rank.num', { text: tm.rank }) : null, teamName(tm)),
    show ? h('span.score__pts.num', { text: tm.score }) : (tm.record && !tm.tbd ? h('span.score__rec.num', { text: tm.record }) : null));
}
function statusOf(g) {
  const tv = g.tv && g.tv.label ? t('score__tv', g.tv.label) : null;
  if (g.status === 'live') return h('span.score__status', null, live(), h('span.score__clock.num', { text: clockText(g) }), tv);
  if (g.status === 'final') return h('span.score__status', null, t('score__main', g.statusText || 'Final'), g.hasHighlights ? h('span.score__play', null, icon('play'), 'Highlights') : null);
  if (g.status === 'pre') return h('span.score__status', null, h('span.score__main.num', { text: g.start && g.start.time ? g.start.time : 'Time not set' }), tv);
  return h('span.score__status', null, t('score__main', STATE[g.status] || g.statusText || 'Not played'), g.status === 'delayed' && g.start && g.start.time ? t('score__tv', 'Was ' + g.start.time) : null);
}
function scoreRow(g, o) {
  o = o || {};
  const notes = o.bare ? '' : [o.day && g.start ? g.start.day : null, g.note, g.neutral ? 'Neutral site' : null].filter(Boolean).join(', ');
  return h('a.score' + (g.status === 'live' ? '.is-live' : '') + (o.big ? '.score--big' : ''), { href: link.game(g) },
    h('span.score__teams', null, side(g.away, g), side(g.home, g), notes ? t('score__note', notes) : null), statusOf(g));
}

/* ------------------------------------------------------------------ the card. One component, four cuts:
   tile (a player in a set), ticket (a team with its answer), score (one side of a game), full (the page header). */
function nameLines(n) { return n ? [n.first, (n.last || n.full) + (n.suffix ? ' ' + n.suffix : '')] : [null, 'Unknown']; }
function lift(card) { card.addEventListener('click', () => { const hero = D.querySelector('.card--full'); if (hero) hero.style.viewTransitionName = 'none'; card.style.viewTransitionName = 'hero'; }); return card; }

/* tile: o = {player, team, corner, meta, value, unit, href} */
function tile(o) {
  const p = paint(o.team), face = h('span.card__face');
  picture(face, o.player, o.corner != null ? o.corner : (o.player && o.player.jersey));
  const n = o.player && o.player.name;
  const c = h((o.href ? 'a' : 'div') + '.card.card--tile', { href: o.href, style: paintVars(p) }, face,
    h('span.card__plate', null,
      h('span.card__name' + (n && ((n.last || n.full) + (n.suffix ? ' ' + n.suffix : '')).length > 9 ? '.is-long' : ''), { text: n ? (n.last || n.full) + (n.suffix ? ' ' + n.suffix : '') : 'Unknown' }),
      o.meta ? h('span.card__meta', { text: o.meta }) : null,
      has(o.value) ? h('span.card__value', null, h('b.num', { text: o.value }), o.unit && !/%$/.test(String(o.value)) ? ' ' + o.unit : null) : null));
  return o.href ? lift(c) : c;
}
/* ticket: a team, its record on the face, its answer on the plate. o = {team, record, label, lines:[node], action, href} */
function ticket(o) {
  const p = paint(o.team);
  return h('article.card.card--ticket', { style: paintVars(p) },
    h('span.card__face', null, h('b.card__rec.num' + (String(o.record || '').length > 4 ? '.is-long' : ''), { text: o.record || 'New' }), o.label ? h('span.card__tag', { text: o.label }) : null),
    h('div.card__plate', null,
      h('a.card__head', { href: o.href || link.team(o.team) }, crest(o.team, 24), h('span.card__name', { text: o.title || o.team.short || o.team.name })),
      o.lines, o.action || null));
}
/* score card: one side of a game header. The number sits on the colour, the logo and the words on paper. */
function scoreCard(tm, o) {
  return h((link.team(tm) ? 'a' : 'div') + '.card.card--score' + (o.compact ? '.card--compact' : ''), { href: link.team(tm), style: paintVars(o.paint) },
    h('span.card__face', null, h('b.card__big.num' + (o.small ? '.is-small' : ''), { text: o.big }), o.tag ? h('span.card__tag', { text: o.tag }) : null),
    h('span.card__plate', null, tm.tbd || (!tm.id && !tm.logo && !tm.name) ? null : crest(tm, 32),
      h('span.card__who', null, h('span.card__name', null, tm.rank ? h('span.score__rank.num', { text: tm.rank }) : null, teamName(tm)), h('span.card__meta', { text: o.meta || '' }))));
}
/* game header: two equal cards with a gap, never bands. Works live, final and before the game. */
function duel(g) {
  const home = g.home || { tbd: true }, away = g.away || { tbd: true };
  const hp = paint(home.tbd ? null : home), ap = paint(away.tbd ? null : away, home.tbd || away.tbd ? null : hp.rgb);
  const pre = !played(g), final = g.status === 'final';
  const mk = (tm, p, where) => scoreCard(tm, { paint: p, big: pre ? (tm.tbd ? '?' : (tm.record || 'New')) : (tm.score != null ? tm.score : 0), small: pre, tag: pre ? (tm.tbd ? null : 'Record') : (final && tm.winner ? 'Won' : null), meta: pre ? where : [tm.record, where].filter(Boolean).join(', ') });
  const state = g.status === 'pre' ? ([g.start && g.start.day, g.start && g.start.time].filter(Boolean).join(', ') || 'Time not set') : (g.status === 'final' ? (g.statusText || 'Final') : (STATE[g.status] || g.statusText || 'Not played'));
  const status = g.status === 'live' ? live(clockText(g)) : h('span.duel__state', { text: state });
  const foot = [g.status !== 'pre' && g.start ? g.start.day : null, g.tv && g.tv.label && !final ? 'On ' + g.tv.label : null, g.venue && g.venue.name, g.neutral ? 'Neutral site' : null, g.note].filter(Boolean).join(', ');
  return h('div.duel', { 'aria-label': 'Score' }, h('div.duel__status', null, status),
    h('div.duel__cards', null, mk(away, ap, g.neutral ? null : 'Away'), mk(home, hp, g.neutral ? null : 'Home')),
    foot ? h('p.duel__foot', { text: foot }) : null);
}
/* full card: the header of a team or a player page. Finished with or without a photo.
   o = {team, player, kicker, title, sub, big, bigLabel, followed, answer: node} */
function hero(o) {
  const p = paint(o.team), face = h('div.card__face');
  if (o.player) picture(face, o.player, o.player.jersey);
  else add(face, [h('span.card__word', null, o.kicker ? h('span.card__kicker', { text: o.kicker }) : null, h('h1.card__title' + ((o.title || '').length > 11 ? '.is-long' : ''), { text: o.title })),
    has(o.big) ? h('span.card__stamp', null, h('b.card__big.num', { text: o.big }), o.bigLabel ? h('span.card__tag', { text: o.bigLabel }) : null) : null]);
  const id = o.player
    ? h('div.card__id', null, h('div.card__idtext', null, h('span.card__kicker', { text: nameLines(o.player.name)[0] || '' }), h('h1.card__title' + (nameLines(o.player.name)[1].length > 11 ? '.is-long' : ''), { text: nameLines(o.player.name)[1] }), o.sub ? h('span.card__meta', null, o.team ? crest(o.team, 24) : null, o.sub) : null), follow(!!o.followed, o.player.name && o.player.name.full))
    : h('div.card__id', null, o.plain ? null : crest(o.team, 44), h('div.card__idtext', null, o.sub ? h('span.card__meta', { text: o.sub }) : null), o.plain ? null : follow(!!o.followed, o.team.name));
  return h('header.card.card--full' + (o.player ? '.card--person' : '.card--team'), { style: paintVars(p) }, face, h('div.card__plate', null, id, o.answer ? h('div.card__answer', null, o.answer) : null));
}
/* the answer block that sits on a full card's plate: a label in words, then the content */
function answer(label, node, state) { return [h('div.answer__head', null, state || null, h('h2.answer__label', { text: label })), node]; }

/* ------------------------------------------------------------------ story circle: the chip cut of the card */
function story(sub, o) {
  o = o || {};
  const isTeam = sub.kind === 'team';
  const inner = isTeam ? crest({ logo: sub.image, abbr: sub.team && sub.team.abbr, short: sub.short, color: sub.color }, 44)
    : avatar({ photo: sub.image, name: { initials: (sub.name || '?').split(' ').map(w => w[0]).join('').slice(0, 2) } }, { color: sub.color }, 64);
  return h('a.story' + (sub.unseen ? '.is-new' : ''), { href: link.story(sub.key), 'aria-label': sub.name + (sub.unseen ? ', new highlights' : ', watched') },
    h('span.story__ring' + (isTeam ? '.story__ring--team' : ''), null, inner), h('span.story__name', { text: sub.short || sub.name }));
}

/* ------------------------------------------------------------------ stat table: name pinned, Points pinned beside it, the rest scrolls */
function table(o) {
  /* o = {lead:'Player', columns:[{key,label,long,unit}], rows:[{lead:node|string, sub, stats, href, strong}], pin:'pts', foot: row} */
  const pin = o.pin === undefined ? 'pts' : o.pin, cols = o.columns.slice();
  const pi = cols.findIndex(c => c.key === pin); let pinned = null; if (pi >= 0) pinned = cols.splice(pi, 1)[0];
  const cell = (r, c) => { const v = r.stats ? r.stats[c.key] : null; return v == null ? (r.blank || '0') : (c.unit && root.RV ? root.RV.fmt.stat(v, c.unit) : String(v)); };
  const tb = h('table.tbl' + (o.wide ? '.tbl--wide' : '') + (o.columns.length < 4 ? '.tbl--few' : ''));
  tb.appendChild(h('thead', null, h('tr', null, h('th.tbl__lead', { scope: 'col', text: o.lead || '' }), pinned ? h('th.tbl__pin', { scope: 'col', title: pinned.long, text: pinned.label }) : null, cols.map(c => h('th', { scope: 'col', title: c.long, text: c.label })))));
  const body = h('tbody');
  (o.rows || []).forEach(r => {
    const leadKids = [typeof r.lead === 'string' ? h('span.tbl__name', { text: r.lead }) : r.lead, r.sub ? h('span.tbl__sub', { text: r.sub }) : null];
    const lead = h('th.tbl__lead', { scope: 'row' }, r.href ? h('a.tbl__link', { href: r.href }, leadKids) : leadKids);
    if (r.reason) body.appendChild(h('tr.tbl__out', null, lead, h('td.tbl__reason', { colspan: String(cols.length + (pinned ? 1 : 0)), text: r.reason.charAt(0).toUpperCase() + r.reason.slice(1).toLowerCase() })));
    else body.appendChild(h('tr' + (r.strong ? '.is-strong' : ''), null, lead, pinned ? h('td.tbl__pin.num', { text: cell(r, pinned) }) : null, cols.map(c => h('td.num', { text: cell(r, c) }))));
  });
  tb.appendChild(body);
  return h('div.tblwrap', { tabindex: '0', role: 'region', 'aria-label': o.label || 'Stats table. Swipe sideways for more columns.' }, tb);
}

/* ------------------------------------------------------------------ page header, search field, bottom bar */
function pageHeader(o) {
  if (o.large) return h('header.top.top--large', null, h('div.top__text', null, h('h1.top__title', { text: o.title }), o.sub ? h('p.top__sub', { text: o.sub }) : null), o.action || null);
  return h('header.top', null,
    h('a.top__back', { href: o.back || href('today'), onclick: e => { if (history.length > 1 && D.referrer && new URL(D.referrer).origin === location.origin) { e.preventDefault(); history.back(); } } }, icon('back'), h('span', { text: o.backLabel || 'Back' })),
    o.title ? h('span.top__name', { text: o.title }) : null, o.action || h('span.top__pad'));
}
function searchField(o) {
  o = o || {};
  if (o.link) return h('a.field', { href: o.link, role: 'search' }, icon('search'), h('span.field__ph', { text: 'Search teams, players, games' }));
  const input = h('input.field__input', { type: 'search', enterkeyhint: 'search', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'Search teams, players, games', 'aria-label': 'Search', value: o.value || '' });
  const clear = h('button.field__clear', { type: 'button', 'aria-label': 'Clear search' }, icon('close'));
  const f = h('form.field', { role: 'search', onsubmit: e => { e.preventDefault(); if (o.onsubmit) o.onsubmit(input.value.trim()); } }, icon('search'), input, clear);
  const sync = () => f.classList.toggle('has-text', !!input.value);
  input.addEventListener('input', () => { sync(); if (o.oninput) o.oninput(input.value.trim()); });
  clear.addEventListener('click', () => { input.value = ''; sync(); input.focus(); if (o.oninput) o.oninput(''); });
  sync(); return f;
}
function bottomBar(active) {
  const items = [['today', 'Today', href('today')], ['stats', 'Stats', href('stats')], ['watch', 'Watch', href('story')], ['search', 'Search', href('search')]];
  return h('nav.bar', { 'aria-label': 'Main' }, items.map(it => h('a.bar__item' + (it[0] === active ? '.is-on' : ''), { href: it[2], 'aria-current': it[0] === active ? 'page' : null,
    onclick: e => { if (it[0] === active) { e.preventDefault(); scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } } },
    icon(it[0] === active ? it[0] + '-on' : it[0]), h('span.bar__label', { text: it[1] }))));
}

/* ------------------------------------------------------------------ loading and empty */
function skeleton(kind, n) {
  const bone = c => h('span.bone.' + c);
  if (kind === 'hero') return h('div.skel.skel--hero', { 'aria-hidden': 'true' }, bone('bone--face'), bone('bone--line'), bone('bone--line.bone--short'), bone('bone--figs'));
  if (kind === 'tickets') return h('div.skel.skel--tickets', { 'aria-hidden': 'true' }, Array.from({ length: n || 4 }, () => bone('bone--ticket')));
  if (kind === 'tiles') return h('div.skel.skel--tiles', { 'aria-hidden': 'true' }, Array.from({ length: n || 3 }, () => bone('bone--tile')));
  if (kind === 'duel') return h('div.skel.skel--duel', { 'aria-hidden': 'true' }, bone('bone--score'), bone('bone--score'));
  return h('div.skel.skel--rows', { 'aria-hidden': 'true' }, Array.from({ length: n || 4 }, () => bone('bone--row')));
}
function empty(o) {
  return h('div.empty', { role: 'status' }, h('span.empty__mark', { 'aria-hidden': 'true' }, icon(o.icon || 'clock')), h('h2.empty__title', { text: o.title }), o.text ? h('p.empty__text', { text: o.text }) : null,
    o.action ? button(o.action.label, { href: o.action.href, onclick: o.action.onclick, kind: 'primary' }) : null);
}
function stamp(model) {
  const u = model && model.updatedAt; const parts = [u && u.text, (root.RV && root.RV.isFixtures()) ? 'Sample data' : null].filter(Boolean);
  return parts.length ? h('p.stamp', { text: parts.join('. ') + '.' }) : null;
}

/* ------------------------------------------------------------------ boot: theme, fixtures or live, the page frame */
function theme(set) {
  if (set !== undefined) { if (set) sessionStorage.setItem('dk:theme', set); else sessionStorage.removeItem('dk:theme'); }
  const v = Q.get('theme') || sessionStorage.getItem('dk:theme');
  if (v === 'light' || v === 'dark') D.documentElement.setAttribute('data-theme', v); else D.documentElement.removeAttribute('data-theme');
  return v || 'phone';
}
theme();
async function boot() {
  if (!root.RV) return;
  if (Q.get('fx') === '1' || navigator.onLine === false) { await root.RV.useFixtures(true); DK.sample = true; }
}
/* ask RV; if the live call fails for lack of a network, answer from the sample data and say so */
async function ask(fn) {
  let m = await fn();
  if (m && m.error && m.error.code !== 'not-found' && !root.RV.isFixtures()) { await root.RV.useFixtures(true); DK.sample = true; m = await fn(); }
  return m;
}
/* mount: page frame with skeleton first (only if the answer takes over 200 ms), then the built screen */
async function mount(o) {
  const main = D.getElementById('app'); const bar = o.bar === false ? null : bottomBar(o.tab);
  if (bar) D.body.appendChild(bar);
  const wait = setTimeout(() => { if (!main.dataset.ready && o.skeleton) { main.textContent = ''; add(main, o.skeleton()); } }, 200);
  try { await boot(); const nodes = await o.build(); clearTimeout(wait); main.textContent = ''; add(main, nodes); main.dataset.ready = '1'; }
  catch (e) { clearTimeout(wait); main.textContent = ''; add(main, empty({ title: 'This page did not load', text: 'Check the connection and try again.', action: { label: 'Try again', onclick: () => location.reload() } })); main.dataset.ready = '1'; console.error(e); }
  D.documentElement.classList.add('is-ready');
}
/* recents for Search: kept for the visit only, in this preview's own key */
const recent = {
  all: () => { try { return JSON.parse(sessionStorage.getItem('dk:recent') || '[]'); } catch (e) { return []; } },
  push: it => { try { const l = recent.all().filter(x => x.href !== it.href); l.unshift(it); sessionStorage.setItem('dk:recent', JSON.stringify(l.slice(0, 8))); } catch (e) { /* private mode */ } },
  clear: () => sessionStorage.removeItem('dk:recent')
};

Object.assign(DK, { h, add, t, has, href, link, icon, crest, avatar, live, button, follow, seg, section, group, row, more, figures, note, scoreRow, tile, ticket, scoreCard, duel, hero, answer,
  story, table, pageHeader, searchField, bottomBar, skeleton, empty, stamp, theme, boot, ask, mount, recent, paintVars, jerseyText, played, clockText, teamName });
root.DK = DK;
})(window);
