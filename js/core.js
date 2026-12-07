/* Tipoff — data layer: fetching, parsing, the forecast model, shared state. */
(function () {
'use strict';
const HW = window.HW;
const { LEAGUES, ORDER, SPORTS, ESPN, TZ } = HW;
/* the worker is one small service on a free plan: if a proxied call ever fails, the same call is made straight to ESPN instead,
   so a hiccup at Cloudflare costs a few milliseconds rather than the screen */
const directOf = url => { if (!HW.WORKER || !HW.DIRECT || !String(url).startsWith(HW.WORKER + '/espn/')) return ''; const k = String(url).slice((HW.WORKER + '/espn/').length); const seg = k.slice(0, k.indexOf('/')); return HW.DIRECT[seg] ? HW.DIRECT[seg] + k.slice(seg.length + 1) : ''; };

/* ---------- small utilities ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cache = new Map();
/* a warm start: the service worker keeps the last copy of every feed answer, so in the first seconds after the app opens a
   screen paints from that copy at once instead of a placeholder; the copy is dated when it was fetched, so the next
   call for it goes to the network as usual and the live answer replaces it */
const BOOT = Date.now(); let warmC = null;
async function lastCopy(url) {
  try { if (typeof caches === 'undefined') return null; const r = await (await caches.open('rivl-data')).match(url); if (!r) return null; const t = +(r.headers.get('x-rivl-t') || 0); return t ? { t, v: await r.json() } : null; } catch { return null; }
}
async function warm(url) {
  if (typeof caches === 'undefined' || Date.now() - BOOT > 8000) return null;
  try {
    if (!warmC) warmC = caches.open('rivl-data');
    const r = await (await warmC).match(url); if (!r) return null;
    const t = +(r.headers.get('x-rivl-t') || 0); if (!t || Date.now() - t > 12 * 3600000) return null;   // only a stamped copy, and nothing older than half a day
    return { t, v: await r.json() };
  } catch { return null; }
}
/* v506: two parts of a page that ask for the same address at the same moment share one request (Home was asking for
   each league's standings and yesterday's scoreboard twice) */
const flying = new Map();
function j(url, ttl = 60000) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.t < ttl) return Promise.resolve(hit.v);
  const now = flying.get(url); if (now) return now;
  const p = jAsk(url, ttl, hit).finally(() => { if (flying.get(url) === p) flying.delete(url); }); flying.set(url, p); return p;
}
async function jAsk(url, ttl, hit) {
  if (!hit) { const w = await warm(url); if (w) { cache.set(url, w); return w.v; } }
  const ctl = new AbortController();
  const to = setTimeout(() => ctl.abort(), 25000);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
    const v = await r.json();
    /* v386: an old copy handed back by the service worker (the network failed) keeps its real age, so the next poll asks
       again instead of treating hours-old scores as fresh */
    const st = +(r.headers.get('x-rivl-t') || 0);
    cache.set(url, { t: st && Date.now() - st > 30000 ? st : Date.now(), v });
    return v;
  } catch (err) {
    const d = directOf(url);   // a proxied call that failed: try ESPN itself once, and keep the answer under the url that was asked for
    if (d) { try { const v = await j(d, ttl); cache.set(url, { t: Date.now(), v }); return v; } catch { } }
    /* v387: neither the proxy nor ESPN answered. Show the last copy this phone kept, and flag it, so the screen says the
       scores are old instead of passing them off as current */
    const old = await lastCopy(url);
    if (old) { cache.set(url, old); HW.feedStaleAt = Math.min(HW.feedStaleAt || Infinity, old.t); HW.feedStaleSeen = Date.now(); return old.v; }
    throw err;
  } finally { clearTimeout(to); }
}
async function jSoft(url, ttl) { try { return await j(url, ttl); } catch { return null; } }

/* ---------- Wikipedia ----------
   ESPN's feeds name a venue and the officials and stop there. Wikipedia carries the rest — a photo, when it was built, how many
   it holds — under a free licence and with CORS open, so the app reads it directly. Nothing here guesses: a page is used only
   when it is the thing we asked for, and whatever is missing is simply not shown. Every fact keeps a link back to its article. */
const WIKI = 'https://en.wikipedia.org/w/api.php';
const wikiPage = async (title, ttl = 7 * 86400000) => {
  const q = `${WIKI}?action=query&format=json&origin=*&redirects=1&prop=pageimages|extracts|pageprops&piprop=original|thumbnail&pithumbsize=1024&exintro=1&explaintext=1&titles=${encodeURIComponent(title)}`;
  const d = await jSoft(q, ttl); const pages = d && d.query && d.query.pages;
  if (!pages) return null;
  const pg = Object.values(pages)[0];
  if (!pg || pg.missing !== undefined || !pg.title) return null;
  // the 1024px thumbnail, NOT `original` — originals on Commons run to 4000px and several megabytes, which is what made the
  // arena photo arrive band by band down the screen. The thumbnail is already wider than any phone shows it.
  return { title: pg.title, extract: pg.extract || '', img: (pg.thumbnail && pg.thumbnail.source) || (pg.original && pg.original.source) || '',
    id: pg.pageprops && pg.pageprops.wikibase_item || '', url: `https://en.wikipedia.org/wiki/${encodeURIComponent(pg.title.replace(/ /g, '_'))}` };
};
/* the numbers worth having exactly, from Wikidata rather than read out of prose: capacity, when it opened, who it is named for */
const wikiFacts = async id => {
  if (!id) return {};
  const d = await jSoft(`https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&origin=*&props=claims&ids=${encodeURIComponent(id)}`, 30 * 86400000);
  const cl = d && d.entities && d.entities[id] && d.entities[id].claims; if (!cl) return {};
  const first = p => { const c = cl[p] && cl[p].find(x => x.mainsnak && x.mainsnak.datavalue); return c ? c.mainsnak.datavalue.value : null; };
  const out = {};
  const cap = first('P1083'); if (cap && cap.amount) out.capacity = Math.round(Math.abs(+cap.amount));
  const op = first('P571'); if (op && op.time) { const m = /^\+(\d{4})/.exec(op.time); if (m) out.opened = +m[1]; }
  return out;
};
/* a person: only when the article is plainly about the official we asked about, never a famous namesake */
const wikiPerson = async (name, words) => {
  const d = await jSoft(`${WIKI}?action=query&format=json&origin=*&list=search&srlimit=5&srsearch=${encodeURIComponent(name + ' ' + words)}`, 7 * 86400000);
  const hits = d && d.query && d.query.search || [];
  const want = String(name).toLowerCase();
  for (const h of hits) {
    const t = String(h.title || '');
    if (!t.toLowerCase().startsWith(want.split(' ')[0].toLowerCase())) continue;          // the article is about someone of this name
    const bare = t.replace(/\s*\(.*\)$/, '').toLowerCase();
    if (bare !== want) continue;                                                          // ...the same name, not a longer one
    const pg = await wikiPage(t); if (!pg) continue;
    const head = (pg.extract || '').slice(0, 400).toLowerCase();
    if (!/referee|official|umpire/.test(head)) continue;                                  // ...and plainly an official, not a namesake
    return pg;
  }
  return null;
};


const ymdFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const hourFmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', hour12: false });
/* round 11: the day turns at midnight on the viewer's clock (Ray's pick); a late game from the night before that is still
   being played is carried onto today's Live list by RV.today (lateHours says when to look for one) */
function todayCT() { return ymdFmt.format(new Date()); }
function lateHours() { return (+hourFmt.format(new Date()) % 24) < 6; }
function addDays(ymd, n) { const [y, m, d] = ymd.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); }
const compact = ymd => ymd.replace(/-/g, '');
const expand = c => `${c.slice(0, 4)}-${c.slice(4, 6)}-${c.slice(6, 8)}`;
const ymdOf = iso => ymdFmt.format(new Date(iso));
function dayLabel(ymd, opts = { weekday: 'long', month: 'short', day: 'numeric' }) { const [y, m, d] = ymd.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString('en-US', { ...opts, timeZone: 'UTC' }); }
function relDay(ymd) { const t = todayCT(); if (ymd === t) return 'Tonight'; if (ymd === addDays(t, 1)) return 'Tomorrow'; if (ymd === addDays(t, -1)) return 'Last night'; return dayLabel(ymd); }
const tip = iso => new Date(iso).toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });
/* The zone the times are in, named: "CT", "ET", "GMT+1". shortGeneric drops the standard/daylight split, which is how a
   schedule is normally written — CT all year, not CST in winter and CDT in summer. A zone that only resolves to a numeric
   offset is left unnamed rather than printing "GMT-6" after every tip. */
const TZLABEL = (() => {
  const part = style => { try { return (new Intl.DateTimeFormat('en-US', { timeZone: TZ, timeZoneName: style }).formatToParts(new Date()).find(p => p.type === 'timeZoneName') || {}).value || ''; } catch (e) { return ''; } };
  const v = part('shortGeneric') || part('short') || '';
  return /^(GMT|UTC)?[+-]/.test(v) ? '' : v;
})();
/* a game's tip, or 'Time TBD' when the feed says the time isn't set (timeValid false — a Cup knockout, a playoff game not yet scheduled) */
const tipOf = g => g && g.timeValid === false ? 'Time TBD' : TZLABEL ? `${tip(g.date)} ${TZLABEL}` : tip(g.date);
const dateShort = iso => new Date(iso).toLocaleDateString('en-US', { timeZone: TZ, month: 'short', day: 'numeric' });
const timeCT = (d = new Date()) => d.toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit', second: '2-digit' });
function ago(iso) { const s = (Date.now() - new Date(iso)) / 1000; if (s < 3600) return Math.max(1, Math.round(s / 60)) + 'm ago'; if (s < 86400) return Math.round(s / 3600) + 'h ago'; return dateShort(iso); }
const pct = x => Math.round(x * 100) + '%';
const sign = x => (x > 0 ? '+' : '') + (+x).toFixed(1);
const ordinal = n => { n = +n; if (!n) return '—'; const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
function lum(hex) { const h = (hex || '').replace('#', ''); if (h.length < 6) return 0.3; const c = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
const hx = c => c ? (c.startsWith('#') ? c : '#' + c) : '#55606e';
/* a team color dark enough to carry white text */
function darkOf(a, b) { const A = hx(a), B = hx(b); const d = lum(A) <= lum(B) ? A : B; return lum(d) > 0.22 ? '#1d2633' : d; }
function erf(x) { const s = Math.sign(x); x = Math.abs(x); const t = 1 / (1 + 0.3275911 * x); const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return s * y; }
const Phi = z => 0.5 * (1 + erf(z / Math.SQRT2));
/* Writes used to fail in silence. In iOS private browsing localStorage.setItem throws, so a person could pick thirty teams,
   watch every one of them light up, and lose the lot on reload with nothing ever having said a word. A failed write now
   raises a flag the app can show. */
let storeBroken = false;
const store = {
  get(k, d) { try { const v = localStorage.getItem('hw:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('hw:' + k, JSON.stringify(v)); return true; } catch (e) { storeBroken = true; return false; } },
  broken() { return storeBroken; },
  // write, read back, remove: the only honest way to know this browser will keep anything
  check() { try { const t = 'hw:__probe'; localStorage.setItem(t, '1'); const ok = localStorage.getItem(t) === '1'; localStorage.removeItem(t); if (!ok) storeBroken = true; return ok; } catch (e) { storeBroken = true; return false; } }
};

/* iOS gives a Home Screen web app its own storage, kept apart from Safari's: nothing chosen in the browser is in it when
   the app first opens. Cookies are the one thing iOS copies across as the app is created, so a compact copy of the picks
   rides over in one — teams by id, players by id with a name to show until the feed refreshes them. Under 4KB or it is
   dropped by the browser, so the payload sheds the names, then the players, before it would overflow. */
const CARRY = 'rivl_picks';
const ckGet = n => { try { const m = String(document.cookie || '').match(new RegExp('(?:^|; )' + n + '=([^;]*)')); return m ? decodeURIComponent(m[1]) : ''; } catch (e) { return ''; } };
const ckSet = (n, v, days) => { try { document.cookie = `${n}=${encodeURIComponent(v)};path=/;max-age=${Math.round(days * 86400)};SameSite=Lax${location.protocol === 'https:' ? ';Secure' : ''}`; return true; } catch (e) { return false; } };
const carry = {
  save() {
    try {
      const f = store.get('favs', null); if (!f) return false;
      const p = store.get('v5:players', []) || [];
      const o = { v: 1, f, p: p.map(x => [x.lk, String(x.id), x.short || x.name || '', x.team || '']) };
      // measure what the browser actually stores: JSON punctuation roughly doubles under percent-encoding
      const room = s => encodeURIComponent(s).length + CARRY.length + 24 < 3800;
      // shed the least useful part first, so a long list keeps its names as far as it can: team, then name, then the players
      const shed = [a => [a[0], a[1], a[2]], a => [a[0], a[1]]];
      let s = JSON.stringify(o);
      for (let i = 0; i < shed.length && !room(s); i++) { o.p = o.p.map(shed[i]); s = JSON.stringify(o); }
      if (!room(s)) { o.p = []; s = JSON.stringify(o); }
      if (!room(s)) return false;                                                             // teams alone cannot reach this
      return ckSet(CARRY, s, 400);
    } catch (e) { return false; }
  },
  read() { const raw = ckGet(CARRY); if (!raw) return null; try { const o = JSON.parse(raw); return o && o.v === 1 && o.f ? o : null; } catch (e) { return null; } },
  works() { try { const t = 'rivl_ck'; ckSet(t, '1', 1); const ok = ckGet(t) === '1'; ckSet(t, '', -1); return ok; } catch (e) { return false; } }
};
const API = L => ESPN.site + L.path, API2 = L => ESPN.v2 + L.path, WEB = L => ESPN.web + L.path;
const logoUrl = (L, abbr) => `https://a.espncdn.com/i/teamlogos/${L.logo}/500/${String(abbr || '').toLowerCase()}.png`;
const sportOf = L => SPORTS.find(s => s.leagues.includes(L.key)) || SPORTS[0];
function seasonYear() { const now = new Date(); return now.getUTCMonth() >= 6 ? now.getUTCFullYear() + 1 : now.getUTCFullYear(); }

/* ---------- favorites (defaults from config, editable per viewer) ---------- */
const favs = {
  all() { const u = store.get('favs', null); if (u) return u; const o = {}; ORDER.forEach(k => o[k] = [...LEAGUES[k].favs]); return o; },
  has(lk, id) { return (this.all()[lk] || []).includes(String(id)); },
  toggle(lk, id) { const a = this.all(); a[lk] = a[lk] || []; id = String(id); a[lk] = a[lk].includes(id) ? a[lk].filter(x => x !== id) : [...a[lk], id]; store.set('favs', a); return a[lk].includes(id); },
  /* the order you keep them in: Home and the lists follow it */
  reorder(lk, ids) { const a = this.all(); const cur = a[lk] || []; const want = ids.map(String).filter(id => cur.includes(id)); a[lk] = [...want, ...cur.filter(id => !want.includes(id))]; store.set('favs', a); },
  reset() { store.set('favs', null); }
};

/* ---------- parsing ---------- */
/* the clock the way an app says it: "Q3 4:12", "1H 12:30", "OT 1:20", "End Q3"; anything else (Halftime, Final, a tip time) passes through */
const perName = (n, L) => (L.periods === 2 ? (n === 1 ? '1H' : n === 2 ? '2H' : `OT${n - 2 > 1 ? n - 2 : ''}`) : (n <= 4 ? `Q${n}` : `OT${n - 4 > 1 ? n - 4 : ''}`));
function prettyDetail(d, L, name) {
  const s = String(d || '').trim(); let m;
  const clock = c => /^\d{1,2}(\.\d)?$/.test(c) ? `0:${c.padStart(c.includes('.') ? 4 : 2, '0')}` : c;   // under a minute ESPN writes "33.9": read as 0:33.9
  /* A clock at zero: "Halftime" or "End Q2" only when the feed's own status says the period is over. ESPN's clock has
     been seen stuck at 0.0 mid-quarter (Knicks at 76ers read "0.0 - 2nd" with 7:23 left), so a bare zero with the game
     still in progress shows the period alone, never a break that isn't happening. */
  const zero = c => /^0{1,2}(?::00)?(?:\.0)?$/.test(c);
  const half = n => (L.periods === 2 ? n === 1 : n === 2);
  const over = /HALFTIME|END_PERIOD/.test(name || '');
  if ((m = s.match(/^(\d{1,2}(?::\d{2})?(?:\.\d)?)\s*-\s*(\d+)(?:st|nd|rd|th)$/i)) && zero(m[1])) return over ? (half(+m[2]) ? 'Halftime' : `End ${perName(+m[2], L)}`) : perName(+m[2], L);
  if ((m = s.match(/^(\d{1,2}(?::\d{2})?(?:\.\d)?)\s*-\s*(\d*)OT$/i)) && zero(m[1])) { const ot = `OT${m[2] && +m[2] > 1 ? m[2] : ''}`; return over ? `End ${ot}` : ot; }
  if ((m = s.match(/^(\d{1,2}(?::\d{2})?(?:\.\d)?)\s*-\s*(\d+)(?:st|nd|rd|th)$/i))) return `${perName(+m[2], L)} ${clock(m[1])}`;
  if ((m = s.match(/^(\d{1,2}(?::\d{2})?(?:\.\d)?)\s*-\s*(\d*)OT$/i))) return `OT${m[2] && +m[2] > 1 ? m[2] : ''} ${clock(m[1])}`;
  if ((m = s.match(/^End of (\d+)(?:st|nd|rd|th)$/i))) return `End ${perName(+m[1], L)}`;
  if ((m = s.match(/^End of (\d*)OT$/i))) return `End OT${m[1] && +m[1] > 1 ? m[1] : ''}`;
  return s;
}
function parseTeamSide(x, L) {
  const t = x.team || {};
  let sc = x.score && typeof x.score === 'object' ? (x.score.displayValue ?? x.score.value) : x.score;
  /* the feed has sent live games with no score at all (Hornets at Wizards at the half). The quarter-by-quarter line adds up
     to it, so when the total is missing and the quarters are there, the total is their sum */
  if ((sc == null || sc === '') && Array.isArray(x.linescores) && x.linescores.length) { const v = x.linescores.map(l => +(l.value ?? l.displayValue)); if (v.every(n => Number.isFinite(n))) sc = v.reduce((a, b) => a + b, 0); }
  const rank = x.curatedRank && x.curatedRank.current && x.curatedRank.current <= 25 ? x.curatedRank.current : null;
  return {
    id: String(t.id), abbr: t.abbreviation || t.shortDisplayName || '', name: t.displayName || t.name || '', short: t.shortDisplayName || t.name || t.displayName || '', loc: t.location || '',
    color: hx(t.color), alt: hx(t.alternateColor), logo: t.logo || (t.logos && t.logos[0] && t.logos[0].href) || logoUrl(L, t.abbreviation),
    score: sc != null && sc !== '' ? +sc : null, rank,
    /* the overall record: the scoreboard's records[0] is it; the summary's record[] lists splits too, so it is picked by type */
    rec: (x.records && x.records[0] && x.records[0].summary) || (Array.isArray(x.record) && (r => r && (r.displayValue || r.summary))(x.record.find(r => /^(total|overall)$/i.test(r.type || r.name || '')) || x.record[0])) || '',
    recIn: !!(x.records && x.records[0] && /^game$/i.test(x.records[0].abbreviation || '')),   // v516: ESPN marks the overall record "Game" once it includes this game ("Total" before)
    winner: !!x.winner, lines: (x.linescores || []).map(l => l.displayValue ?? l.value), leaders: x.leaders || [], conf: t.conferenceId,
    tbd: !t.id || +t.id < 0 || /^tbd$/i.test(t.abbreviation || t.displayName || '')   // a side not decided yet: ESPN files it as team -1 / -2, 'TBD'
  };
}
function tvOf(c) {
  const nat = [], loc = [];
  (c.geoBroadcasts || []).forEach(b => { const n = b.media && b.media.shortName; if (!n) return; ((b.market && b.market.type) === 'National' ? nat : loc).push(n); });
  (c.broadcasts || []).forEach(b => { const names = b.names && b.names.length ? b.names : (b.media && b.media.shortName ? [b.media.shortName] : []); const national = typeof b.market === 'string' ? b.market === 'national' : !!(b.market && /national/i.test(b.market.type || '')); names.forEach(n => (national ? nat : loc).push(n)); });   // scoreboard and game-summary shapes differ
  const u = a => [...new Set(a)];
  return { national: u(nat), local: u(loc), label: u(nat).join(' · ') || u(loc).filter(n => !/League Pass/i.test(n)).slice(0, 2).join(' · ') || (u(loc).length ? u(loc)[0] : '') };
}
function parseEvent(e, L) {
  const c = e.competitions[0];
  const st = c.status || e.status || {}; const t = st.type || {};
  const comp = c.competitors || [];
  const home = parseTeamSide(comp.find(x => x.homeAway === 'home') || comp[0] || {}, L);
  const away = parseTeamSide(comp.find(x => x.homeAway === 'away') || comp[1] || {}, L);
  // a game that isn't happening: ESPN files it as "post" with no score, so it needs its own word everywhere
  const offWord = /postpone/i.test(t.name || t.description || t.shortDetail || '') ? 'Postponed' : /cancel/i.test(t.name || t.description || t.shortDetail || '') ? 'Cancelled' : /suspend/i.test(t.name || t.description || t.shortDetail || '') ? 'Suspended' : /delay/i.test(t.name || t.description || '') ? 'Delayed' : '';
  return {
    lk: L.key, id: String(e.id), date: e.date, state: t.state || 'pre', detail: prettyDetail(t.shortDetail || t.detail || '', L, t.name), status: t.name || '', completed: !!t.completed, off: offWord,
    timeValid: c.timeValid !== false, tbd: !!(home.tbd || away.tbd), stype: (e.season && +e.season.type) || 0,
    period: st.period || 0, clock: st.displayClock || '', home, away,
    venue: c.venue && c.venue.fullName, city: c.venue && c.venue.address && [c.venue.address.city, c.venue.address.state].filter(Boolean).join(', '),
    tv: tvOf(c), neutral: !!c.neutralSite, confGame: !!c.conferenceCompetition,
    note: (c.notes && c.notes[0] && c.notes[0].headline) || (e.season && e.season.slug === 'post-season' ? 'Postseason' : ''),
    series: seriesOf(c, home, away),
    headline: c.headlines && c.headlines[0] && (c.headlines[0].shortLinkText || c.headlines[0].description) || '',
    sit: situationOf(c, L, t.state),
    odds: oddsOf(c.odds || e.pickcenter || [], home, away)
  };
}
/* A playoff series, as the feed states it: the round ("WNBA Finals"), its standing in ESPN's own words ("Series tied 3-3",
   "GS leads series 3-2", "GS wins series 4-3"), each side's wins, and which game this is. The game number is read from the
   event's headline ("WNBA Finals - Game 7"); only when that is missing is it taken as the games already won plus one. */
function seriesOf(c, home, away) {
  const s = c && c.series; if (!s || !(s.type || s.title || s.summary)) return null;
  const wins = t => { const x = (s.competitors || []).find(k => String(k.id) === String(t.id)); return x && x.wins != null ? +x.wins || 0 : null; };
  const hw = wins(home), aw = wins(away);
  const note = (c.notes && c.notes[0] && c.notes[0].headline) || '';
  const gm = (note.match(/game\s*(\d+)/i) || [])[1];
  const game = gm ? +gm : (hw != null && aw != null ? hw + aw + (s.completed ? 0 : 1) : 0);
  return { title: s.title || '', summary: s.summary || '', done: !!s.completed, total: +s.totalCompetitions || 0, hw, aw, game };
}
/* the market's line, from the home side: spread (negative when the home team is favoured), total, moneylines */
function oddsOf(list, home, away) {
  const o = Array.isArray(list) ? (list.find(x => x && (x.details || x.spread != null)) || null) : null; if (!o) return null;
  const det = String(o.details || '').trim(); let spread = null;
  const m = det.match(/^([A-Z]{2,5})\s*([+-]?\d+(?:\.\d+)?)$/i);
  const hFav = o.homeTeamOdds && o.homeTeamOdds.favorite === true, aFav = o.awayTeamOdds && o.awayTeamOdds.favorite === true;
  if (m) { const line = Math.abs(parseFloat(m[2])); const favHome = m[1].toUpperCase() === String(home.abbr || '').toUpperCase() || (hFav && !aFav); spread = favHome ? -line : line; }
  else if (o.spread != null && isFinite(+o.spread)) { const line = Math.abs(+o.spread); spread = hFav ? -line : aFav ? line : +o.spread; }
  else if (/^EVEN$/i.test(det) || /pick/i.test(det)) spread = 0;
  if (spread == null) return null;
  const ml = x => x && x.moneyLine != null && isFinite(+x.moneyLine) ? +x.moneyLine : null;
  return { spread, total: o.overUnder != null && isFinite(+o.overUnder) ? +o.overUnder : null, mlHome: ml(o.homeTeamOdds), mlAway: ml(o.awayTeamOdds), provider: o.provider && o.provider.name || '', details: det };
}
/* live situation: down and distance with the ball (football), outs and runners (baseball); null otherwise */
function situationOf(c, L, state) {
  const s = c.situation; if (!s || state !== 'in') return null;
  if (L.sport === 'football') { const txt = s.shortDownDistanceText || s.downDistanceText || ''; const poss = s.possession ? String(s.possession) : ''; return txt || poss ? { text: txt, short: txt, poss, redzone: !!s.isRedZone } : null; }
  if (L.sport === 'baseball') { const on = [s.onFirst, s.onSecond, s.onThird].map(Boolean); const outs = s.outs != null ? s.outs : null; return { text: `${outs == null ? '' : outs + ' out'}${on.some(Boolean) ? (outs == null ? '' : ' · ') + ['1st', '2nd', '3rd'].filter((_, i) => on[i]).join(', ') + ' on' : ''}`, short: outs == null ? '' : outs + ' out', on, outs, balls: s.balls, strikes: s.strikes }; }
  return null;
}
const isLive = g => g.state === 'in';
/* the word for a game that is over: "Final", "Final OT", "Final 2OT" — or why it isn't happening */
const finalWord = g => g.off ? g.off : (g.detail && /final/i.test(g.detail) ? g.detail.replace(/^Final\/?/, 'Final ').trim() : 'Final');
/* played to a result (not postponed, cancelled, or still without a score) */
const isDone = g => g.state === 'post' && !g.off && g.home.score != null && g.away.score != null;
const isFav = g => favs.has(g.lk, g.home.id) || favs.has(g.lk, g.away.id);
/* the wire: ESPN files its short news posts (a surgery, a benching, a signing — the insider reports) as HeadlineNews under the
   'news' topic; features, previews, recaps and game stories are typed otherwise or carry no news topic. Facts from the feed, nothing read into the words. */
const isWire = a => a && a.type === 'HeadlineNews' && (a.categories || []).some(c => c.type === 'topic' && /^news\b/i.test(c.description || ''));
/* a story worth listing is one the app can show whole: ESPN's feed carries the full text for its stories, headlines, recaps and
   previews; a clip (type Media) has no text, and an ESPN+ piece (premium) stops at the paywall — neither is listed anywhere */
const readable = a => !!(a && a.headline && !a.premium && !/^media$/i.test(a.type || '') && !((a.video || a.videos || []).length && !a.description));
const wireTeams = a => (a.categories || []).filter(c => c.type === 'team').map(c => String(c.teamId || (c.team && c.team.id) || '')).filter(Boolean);
const wirePlayers = a => (a.categories || []).filter(c => c.type === 'athlete').map(c => String(c.athleteId || (c.athlete && c.athlete.id) || '')).filter(Boolean);
const isRanked = g => g.home.rank || g.away.rank;
const order = g => g.state === 'in' ? 0 : g.state === 'pre' ? 1 : 2;
/* interest score: favorites, then ranked-vs-ranked, then ranked, then closeness later in the slate */
function interest(g) { let s = 0; if (isFav(g)) s += 100; if (g.home.rank && g.away.rank) s += 40 + (50 - g.home.rank - g.away.rank); else if (isRanked(g)) s += 20 + (26 - (g.home.rank || g.away.rank)) / 2; if (g.lk === 'nba') s += 10; if (g.tv.national.length) s += 5; return s; }

/* ---------- data access ---------- */
async function scoreboard(L, ymd, ttl) {
  const t = todayCT();
  // football is a weekly sport: the "today" slate is the current week's games (ESPN's default scoreboard); other dates still work by day
  const q = L.weekly && ymd === t ? `${API(L)}/scoreboard?${L.sbParams.replace(/^&/, '')}` : `${API(L)}/scoreboard?dates=${compact(ymd)}${L.sbParams}`;
  const d = await j(q, ttl ?? (ymd === t || (ymd === addDays(t, -1) && lateHours()) ? 25000 : (ymd < t ? 3600000 : 300000)));   // last night's board stays fresh while a late game may still be on
  /* out of season the feed answers a date that has no games with the last games it has, weeks old; a game more than a day
     off the date asked for is not that date's game */
  const near = new Set([addDays(ymd, -1), ymd, addDays(ymd, 1)]);
  const gs = (d.events || []).map(e => parseEvent(e, L)).filter(g => !g.date || near.has(ymdOf(g.date)) || (L.weekly && !/dates=/.test(q)));
  /* a live game the scoreboard sent without a score: the game's own summary is asked for it (its header carries the score
     and the quarters). Only for those games, only while live, and quietly: if it doesn't answer either, the card says so */
  await Promise.all(gs.filter(g => g.state === 'in' && (g.home.score == null || g.away.score == null)).map(async g => {
    try {
      const s = await j(`${API(L)}/summary?event=${encodeURIComponent(g.id)}`, 20000);
      const cs = (s && s.header && s.header.competitions && s.header.competitions[0] && s.header.competitions[0].competitors) || [];
      cs.forEach(c => { const side = c.homeAway === 'home' ? g.home : c.homeAway === 'away' ? g.away : null; if (!side || side.score != null) return; const p = parseTeamSide(c, L); if (p.score != null) side.score = p.score; if (!side.lines.length && p.lines.length) side.lines = p.lines; });
    } catch { }
  }));
  return gs.sort((a, b) => (order(a) - order(b)) || (new Date(a.date) - new Date(b.date)));
}
/* v418: college standings send every stat once per split (overall, home, road, vs ranked, vs conference), all under the
   same name and told apart only by `type` (wins, home_wins, ..., vsconf_wins). The overall one wins the plain name; a split
   fills it only when there is no overall. Keeping the last one read every team's conference record (0-0 in November). */
function statMap(stats) { const s = {}; (stats || []).forEach(x => { if (x.name) { const total = !x.type || String(x.type).toLowerCase() === String(x.name).toLowerCase(); if (total || !s[x.name]) s[x.name] = x; } if (x.type) s[x.type] = s[x.type] || x; if (x.displayName) s[x.displayName] = s[x.displayName] || x; if (x.abbreviation) s[x.abbreviation] = s[x.abbreviation] || x; }); return s; }
function parseStandingRow(en, L, grp) {
  const s = statMap(en.stats); const val = k => s[k] ? (s[k].value ?? parseFloat(s[k].displayValue)) : null; const dv = k => s[k] ? s[k].displayValue : '';
  const t = en.team || {};
  const w = val('wins') || 0, l = val('losses') || 0, ties = val('ties') || 0;
  const gp = w + l + ties;
  let diff = val('differential') ?? val('pointDifferential') ?? (val('avgPointsFor') != null && val('avgPointsAgainst') != null ? val('avgPointsFor') - val('avgPointsAgainst') : null);
  let ppg = val('avgPointsFor'), opp = val('avgPointsAgainst');
  if (L.diffIsTotal) { if (diff != null && gp) diff = +(diff / gp).toFixed(1); if (ppg == null && val('pointsFor') != null && gp) ppg = +(val('pointsFor') / gp).toFixed(1); if (opp == null && val('pointsAgainst') != null && gp) opp = +(val('pointsAgainst') / gp).toFixed(1); }
  /* v516: the NBA feed sends "differential" as points a game and "pointDifferential" as the season's total; the college
     feed has only the total (Duke +172 after nine games), and that total was being printed as the margin. The margin is
     points for minus points against a game whenever the row has both and the figure in hand does not match them; with
     no averages, a figure that came from the total is divided by the games played. */
  else if (diff != null) {
    if (ppg != null && opp != null) { if (Math.abs(diff - (ppg - opp)) > 0.2) diff = +(ppg - opp).toFixed(1); }
    else if (val('differential') == null && val('pointDifferential') != null && gp) diff = +(diff / gp).toFixed(1);
  }
  return {
    id: String(t.id), abbr: t.abbreviation, name: t.displayName, short: t.shortDisplayName || t.name, loc: t.location,
    logo: (t.logos && t.logos[0] && t.logos[0].href) || logoUrl(L, t.abbreviation),
    w, l, t: ties, pct: dv('winPercent') || (w + l ? (w / (w + l)).toFixed(3).replace(/^0/, '') : ''), gb: dv('gamesBehind'),
    home: dv('Home'), road: dv('Road') || dv('Away'), l10: dv('Last Ten Games'), strk: dv('streak'), conf: dv('vs. Conf.') || dv('vsConf') || dv('vs. Div.'),
    diff, ppg, opp, seed: val('playoffSeed') || null, clinch: dv('clincher') || '',
    group: grp.name, groupAbbr: grp.abbr
  };
}
/* ---------- v516: a record moves the moment a game ends ----------
   The finals ledger: what the scoreboard said about each of the last two days' games, kept on the phone so a game that
   ended while the app was closed still counts. For each game: both teams, each side's record before the tip (read while
   the game was still to come, or at first sight if it was already on), and once it is over the score and the record the
   scoreboard then prints. standings() lays this over the standings feed (below), so every screen that reads a record gets
   tonight's result without waiting for the standings feed to catch up. */
const FIN_KEY = 'v5:finals';
/* how long a record worked out here (the pregame record plus the result) is believed with nothing from ESPN to back it.
   The scoreboard prints the new record with the final and the standings follow within minutes; past this, a game that
   neither has counted is one that does not count (an exhibition) or one whose pregame record was read wrong, and only
   ESPN's own figures are shown. */
const FIN_GRACE = 30 * 60000;
const recOf = s => { const m = /^(\d+)-(\d+)$/.exec(String(s || '').trim()); return m ? { w: +m[1], l: +m[2] } : null; };
const gpOf = r => r.w + r.l;
const finals = {
  m: null, dirty: false, prov: {}, read: {},
  load() {
    const t = todayCT(), y = addDays(t, -1);
    if (!this.m) { const k = store.get(FIN_KEY, null); this.m = k && typeof k === 'object' ? k : {}; }
    for (const d of Object.keys(this.m)) if (d !== t && d !== y) { delete this.m[d]; this.dirty = true; }   // two basketball days are kept, no more
    return this.m;
  },
  save() { if (!this.dirty) return; this.dirty = false; store.set(FIN_KEY, this.m); },
  find(lk, id) { const m = this.load(); for (const d of Object.keys(m)) { const e = m[d][lk] && m[d][lk][id]; if (e) return e; } return null; },
  /* a pro game moves the standings only in the regular season, and a Cup final never does; every college game counts */
  counts(g) { const L = LEAGUES[g.lk]; if (!L || L.sport !== 'basketball') return false; if (L.standingsMode === 'conferences') return true; if (g.stype && g.stype !== 2) return false; const n = g.note || ''; return !(/cup/i.test(n) && /championship|\bfinals?\b/i.test(n) && !/semi|quarter/i.test(n)); },   // "NBA Cup - Semifinals" and "Quarterfinals" do count; only the title game does not
  /* one game from today's scoreboard. True when this call is the first to record it as over. */
  see(lk, g) {
    if (!g || !g.id || g.off || g.tbd || !g.home || !g.away) return false;
    let e = this.find(lk, g.id);
    const make = () => { const m = this.load(), t = todayCT(); m[t] = m[t] || {}; m[t][lk] = m[t][lk] || {}; this.dirty = true; return (m[t][lk][g.id] = { h: String(g.home.id), a: String(g.away.id), d: g.date || '' }); };
    if (g.state === 'pre' || g.state === 'in') {
      if (e && e.f) return false;   // the feed has been seen to step back from Final for a pass; what was recorded stands
      if (!e) e = make();
      /* the record before the game: refreshed while it is still to come; once it is on, only if none was caught earlier */
      [['ph', g.home.rec], ['pa', g.away.rec]].forEach(([k, r]) => { if (recOf(r) && e[k] !== r && (g.state === 'pre' || !e[k])) { e[k] = r; this.dirty = true; } });
      return false;
    }
    if (!isDone(g) || g.home.score === g.away.score) return false;
    const first = !e || !e.f;
    if (!e) e = make();
    if (first) { Object.assign(e, { f: 1, t: Date.now(), c: g.confGame ? 1 : 0, n: g.neutral ? 1 : 0, x: this.counts(g) ? 0 : 1 }); this.dirty = true; }
    if (e.hs !== +g.home.score || e.as !== +g.away.score) { e.hs = +g.home.score; e.as = +g.away.score; this.dirty = true; }   // a final ESPN later corrects (or one that went back to live and ended again) is followed
    /* the scoreboard's own record after the game, whenever it prints one; gh / ga once ESPN marks it as including this game */
    [['qh', 'gh', g.home], ['qa', 'ga', g.away]].forEach(([k, m, s]) => { if (recOf(s.rec) && e[k] !== s.rec) { e[k] = s.rec; this.dirty = true; } if (s.recIn && recOf(s.rec) && !e[m]) { e[m] = 1; this.dirty = true; } });
    return first;
  },
  /* the finished games of a league that count, oldest first */
  list(lk) { const m = this.load(), out = []; for (const d of Object.keys(m).sort()) { const g = m[d][lk] || {}; for (const id of Object.keys(g)) if (g[id].f && !g[id].x) out.push(g[id]); } return out.sort((a, b) => String(a.d).localeCompare(String(b.d)) || (a.t || 0) - (b.t || 0)); },
  /* Lay the ledger over a freshly parsed standings table. For each team with a finished game there are three records to
     choose from: the standings row, the record the scoreboard printed after the game, and the pregame record plus the
     result. A record only ever grows, so the one with the most games played is the newest. The row is only ever replaced
     by a record with more games than it has, so a game the standings already count is never counted twice, and nothing
     is remembered between reads: the moment the feed's row has as many games, the row stands as sent. */
  apply(L, st) {
    const by = {}; this.list(L.key).forEach(e => { (by[e.h] = by[e.h] || []).push([e, 1]); (by[e.a] = by[e.a] || []).push([e, 0]); });
    let n = 0; const now = Date.now();
    for (const id of Object.keys(by)) {
      const row = st.byId[id]; if (!row || row.t) continue;
      let cur = null; const steps = [];
      by[id].forEach(([e, home]) => {
        const won = home ? e.hs > e.as : e.as > e.hs;
        let pre = recOf(home ? e.ph : e.pa); const post = recOf(home ? e.qh : e.qa);
        let after = null;
        if (post && (home ? e.gh : e.ga)) after = post;   // ESPN's own count, marked as including this game: nothing is worked out here, so a wrong pregame snapshot cannot count the game twice
        else {
          if (cur && (!pre || gpOf(cur) > gpOf(pre))) pre = cur;   // an earlier game in the ledger already took the record past this snapshot
          if (pre && now - (e.t || 0) < FIN_GRACE) after = { w: pre.w + (won ? 1 : 0), l: pre.l + (won ? 0 : 1) };
          if (post && (!after || gpOf(post) >= gpOf(after))) after = post;   // level on games: the scoreboard's figure, not ours
        }
        if (!after || (cur && gpOf(after) <= gpOf(cur))) return;
        cur = after; steps.push({ e, home, won, gp: gpOf(after) });
      });
      if (!cur || gpOf(cur) <= gpOf(row)) continue;   // the standings feed has caught up (or was never behind)
      const had = gpOf(row);
      steps.filter(s => s.gp > had).forEach(s => {   // the splits move only for the games the row is missing
        const bump = (k, on) => { const r = on && recOf(row[k]); if (r) row[k] = `${r.w + (s.won ? 1 : 0)}-${r.l + (s.won ? 0 : 1)}`; };
        bump('conf', s.e.c); bump(s.home ? 'home' : 'road', !s.e.n);
        const m = /^([WL])(\d+)$/.exec(row.strk || ''); if (m) row.strk = (s.won ? 'W' : 'L') + (m[1] === (s.won ? 'W' : 'L') ? +m[2] + 1 : 1);
      });
      row.w = cur.w; row.l = cur.l; row.pct = (cur.w / (cur.w + cur.l)).toFixed(3).replace(/^0/, '');
      row.prov = true; row.asOf = Math.max(...steps.map(s => s.e.t || 0)); n++;
    }
    if (n) st.groups.forEach(g => { g.rows.sort(standSort).forEach((r, i) => { r.pos = i + 1; }); });
    st.prov = n; this.prov[L.key] = n; this.read[L.key] = Date.now();
    this.save();
    return st;
  }
};
const standSort = (a, b) => (a.seed || 99) - (b.seed || 99) || (b.w - b.l) - (a.w - a.l) || (b.diff || 0) - (a.diff || 0);
async function standings(L, season) {
  const url = `${API2(L)}/standings${season ? '?season=' + season : ''}${L.standingsMode === 'conferences' ? (season ? '&' : '?') + `group=${L.standingsGroup || 50}&level=3` : ''}`;
  const d = await j(url, 600000);
  const groups = [], byId = {};
  const addGroup = (name, abbr, entries) => {
    const rows = (entries || []).map(en => parseStandingRow(en, L, { name, abbr })).sort(standSort);
    rows.forEach((r, i) => { r.pos = i + 1; byId[r.id] = r; });
    groups.push({ name, abbr, rows });
  };
  const walk = node => {
    if (!node) return;
    if (node.standings && node.standings.entries && node.standings.entries.length) addGroup(node.name || L.label, node.abbreviation || node.name || L.short, node.standings.entries);
    (node.children || []).forEach(walk);
  };
  walk(d);
  if (!groups.length && d.standings) addGroup(L.label, L.short, d.standings.entries);
  const out = { groups, byId, season: d.seasonDisplayName || '' };
  if (!season) { try { finals.apply(L, out); } catch (e) { console.error(e); } }   // v516: tonight's finals, laid over this season's table
  return out;
}
async function priorStandings(L) { try { return await standings(L, seasonYear() - 1); } catch { return null; } }
/* Every poll in ESPN's site rankings feed (college: the AP Top 25 and the Coaches Poll), in the feed's order, each as
   {key ('ap' | 'coaches' | the feed's own type), name, week, date, ranks}. pollsFrom is the pure reader (fixtures use it). */
function pollKey(p) { const t = String(p.type || '').toLowerCase(), n = String(p.name || ''); return t === 'ap' || /\bAP\b/.test(n) ? 'ap' : t === 'usa' || /coach/i.test(n) ? 'coaches' : (t || null); }
function pollRank(r) { const t = r.team || {}; const loc = t.location || t.nickname || t.name || ''; const mascot = t.name && t.name !== loc ? t.name : ''; return { rank: r.current, prev: r.previous, trend: r.trend, team: { id: String(t.id), name: mascot ? `${loc} ${mascot}` : loc, short: t.nickname || loc, abbr: t.abbreviation, logo: (t.logos && t.logos[0] && t.logos[0].href) || t.logo || null }, rec: r.recordSummary || (r.record && r.record.summary) || null, pts: r.points, first: r.firstPlaceVotes }; }
function pollsFrom(d) { if (!d || !Array.isArray(d.rankings)) return []; return d.rankings.filter(p => p && Array.isArray(p.ranks) && p.ranks.length).map(p => ({ key: pollKey(p), name: p.name, week: (p.occurrence && p.occurrence.displayValue) || p.shortHeadline || p.headline || '', headline: p.headline || p.shortHeadline || '', date: p.date || null, ranks: p.ranks.map(pollRank) })); }
async function polls(L) { if (!L.hasRankings) return []; return pollsFrom(await jSoft(`${API(L)}/rankings`, 1800000)); }
/* the AP poll (or the feed's first poll when there is no AP poll at all), exactly as before: the old app's team pages
   and its "AP Top 25" list read this, so an AP poll with no ranks stays empty and is never filled from the Coaches Poll */
async function rankings(L) {
  if (!L.hasRankings) return null;
  const d = await jSoft(`${API(L)}/rankings`, 1800000);
  if (!d || !Array.isArray(d.rankings) || !d.rankings.length) return null;
  const raw = d.rankings.find(r => pollKey(r) === 'ap') || d.rankings[0];
  if (!raw) return null;
  return { name: raw.name, week: raw.headline || raw.shortHeadline || '', ranks: (raw.ranks || []).map(pollRank) };
}
async function ratings(L) { return jSoft(`${HW.DATA || 'data/'}${L.key}/ratings.json?d=${todayCT()}`, 900000); }
async function record(L) { return jSoft(`${HW.DATA || 'data/'}${L.key}/record.json?d=${todayCT()}`, 900000); }
async function params(L) { return jSoft(`${HW.DATA || 'data/'}${L.key}/params.json?d=${todayCT()}`, 900000); }
/* every team's four factors, pace and ratings with league ranks (nightly, NBA and WNBA) */
async function teamStats(L) { if (L.key !== 'nba' && L.key !== 'wnba') return null; const d = await jSoft(`${HW.DATA || 'data/'}${L.key}/teamstats.json?d=${todayCT()}`, 1800000); return d && d.teams && Object.keys(d.teams).length ? d : null; }
async function injuries(L) { if (!L.hasInjuries) return null; const d = await jSoft(`${API(L)}/injuries`, 600000); if (!d || !d.injuries) return null; const byTeam = {}; d.injuries.forEach(t => { const id = String(t.id || (t.injuries && t.injuries[0] && t.injuries[0].athlete && t.injuries[0].athlete.team && t.injuries[0].athlete.team.id) || ''); byTeam[id] = { name: t.displayName, list: t.injuries || [] }; }); return { teams: d.injuries, byTeam }; }

/* ---------- forecast model ----------
   Who is expected to win, and why. Inputs, all from feeds the app already reads:
   - RIVL's ratings: data/<league>/ratings.json (margin-based Elo, rebuilt nightly by the tipoff job), with the tuned home
     court, rest, spread and calibration in params.json. When the file is missing: this season's points a game for and
     against (standings) blended with last season's.
   - Injuries (ESPN's injury report, weighted by what each missing player produces) and rest (played yesterday).
   - The market's point spread when ESPN carries one: it is the best single forecast there is, so it anchors the number and
     RIVL's own margin pulls it. It is used here only; nothing in the app ever prints it.
   - ESPN's own pregame chance when the caller has the game's summary (opts.espn): it helps most where there is no spread
     (women's college).
   Everything is put on one scale, the points a game is expected to be won by (the "line scale", whose spread per league is
   MODEL[league].lineSd), before it is blended; the chance is the normal curve over that margin. In a game the chance follows
   the score and the time left.
   The constants below were fit on the tipoff record through 2026-12-03 (fit on each season's first half, checked on the
   second; see the model report). */
const MODEL = {
  nba:   { lineSd: 13.5, wEarly: 0.95, wSettled: 0.6, stretch: 1,   nonD1: 0,  espnLine: 0.25, espnNone: 0.5 },
  wnba:  { lineSd: 12,   wEarly: 0.8,  wSettled: 0.7, stretch: 1,   nonD1: 0,  espnLine: 0.25, espnNone: 0.5 },
  ncaam: { lineSd: 12.5, wEarly: 0.95, wSettled: 0.7, stretch: 0.8, nonD1: 28, nonD1Pts: 35, espnLine: 0.1,  espnNone: 0.7 },
  ncaaw: { lineSd: 12,   wEarly: 0.9,  wSettled: 0.75, stretch: 0.8, nonD1: 12, nonD1Pts: 30, espnLine: 0.25, espnNone: 0.7 }
};
const modelOf = L => MODEL[L && L.key] || { lineSd: (L && L.sd) || 12, wEarly: 0.9, wSettled: 0.6, stretch: 1, nonD1: 0, espnLine: 0.25, espnNone: 0.5 };
/* the inverse of the normal curve (Acklam's rational approximation, good to about 1e-9) */
function PhiInv(p) {
  p = Math.min(1 - 1e-9, Math.max(1e-9, p));
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const lo = 0.02425;
  if (p < lo) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 1 - lo) { const q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  const q = p - 0.5, r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}
/* College: a team outside Division I (a D2, D3 or NAIA school on a D1 team's schedule). The nightly job starts every team it
   has never seen at an average rating and they lose by 40 for weeks before it catches up, so they are spotted here instead:
   not in the Division I standings, and either not rated at all or rated only because they turned up ("unrated"). When the
   standings did not load, the nightly file (which lists every Division I team) decides. */
function isNonD1(L, id, ctx) {
  if (!L || L.standingsMode !== 'conferences') return false;
  const R = ctx && ctx.ratings && ctx.ratings.teams && ctx.ratings.teams[id];
  const byId = ctx && ctx.cur && ctx.cur.byId; const loaded = !!(byId && Object.keys(byId).length > 50);
  if (loaded && byId[id]) return false;
  if (R && R.prior !== 'unrated') return false;
  if (loaded) return true;
  // no standings: the nightly file lists every Division I team, so a team it does not list, or marks unrated, is outside it
  return !!(ctx && ctx.ratings && ctx.ratings.teams && Object.keys(ctx.ratings.teams).length > 50);
}
/* With no nightly ratings: this season's points a game for and against, blended with last season's by games played.
   A college row may carry the season's total margin rather than points a game (Duke +172 after nine games read as +172 a
   game made every college forecast 99 to 1): points for less points against wins whenever the row has both, a figure no
   team could average is divided by the games played, and what is left is held inside 30 points a game. */
function perGameDiff(L, r) {
  if (!r) return null;
  if (r.ppg != null && r.opp != null && isFinite(r.ppg) && isFinite(r.opp)) return +r.ppg - +r.opp;
  if (r.diff == null || !isFinite(r.diff)) return null;
  let d = +r.diff; const gp = (r.w || 0) + (r.l || 0) + (r.t || 0);
  if (L && L.standingsMode === 'conferences' && !r.diffPerGame && gp > 1 && Math.abs(d) > 35) d = d / gp;
  return Math.max(-30, Math.min(30, d));
}
function strengthFallback(L, id, cur, prior) {
  const r = cur && cur.byId && cur.byId[id]; const p = prior && prior.byId && prior.byId[id];
  const gp = r ? (r.w || 0) + (r.l || 0) : 0; const curDiff = perGameDiff(L, r) || 0; const pd = perGameDiff(L, p); const priorDiff = pd != null ? pd * 0.65 : 0;
  const w = gp / (gp + 10);
  const l10 = r && r.l10 && /^(\d+)-(\d+)$/.test(r.l10) ? r.l10.split('-').map(Number) : null;
  const form = l10 && (l10[0] + l10[1]) >= 5 ? ((l10[0] / (l10[0] + l10[1])) - 0.5) * 3 : 0;
  return { rating: w * curDiff + (1 - w) * priorDiff, gp, weight: w, form, source: 'margin', known: !!(r || p), l10: l10 ? l10.join('-') : '' };
}
/* the average Division I (or league) rating in a published ratings file, on the ratings' own scale, kept per file */
const meanBase = new WeakMap();
function ratingsMean(L, rt) {
  if (!rt || !rt.teams) return 0; if (meanBase.has(rt)) return meanBase.get(rt);
  const v = Object.values(rt.teams).filter(t => t && t.elo != null && t.prior !== 'unrated').map(t => (t.elo - 1500) / L.eloPerPoint);
  const m = v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; meanBase.set(rt, m); return m;
}
function strength(L, id, ctx) {
  const M = modelOf(L);
  const R = ctx.ratings && ctx.ratings.teams && ctx.ratings.teams[id];
  const non = isNonD1(L, id, ctx);
  if (R && R.elo != null) { const base = (R.elo - 1500) / L.eloPerPoint; return { rating: base - (non ? M.nonD1 : 0), base, gp: R.gp || 0, weight: 1, form: 0, source: 'elo', elo: R.elo, nonD1: non, known: true }; }
  const f = strengthFallback(L, id, ctx.cur, ctx.prior);
  if (ctx.ratings && ctx.ratings.teams && Object.keys(ctx.ratings.teams).length) {
    /* the file is there but this team is not in it (a school outside Division I that has barely played, a program new to
       the division): it is put on the ratings' own scale so the two sides compare like for like */
    const P = paramsOf(L, ctx);
    const base = non ? -1.5 : ratingsMean(L, ctx.ratings) + f.rating * P.sd / M.lineSd;
    return { rating: base - (non ? M.nonD1 : 0), base, gp: f.gp, weight: f.weight, form: 0, source: 'elo', nonD1: non, known: non || f.known, estimated: true };
  }
  return Object.assign(f, { base: f.rating, rating: f.rating - (non ? (M.nonD1Pts || 30) : 0), nonD1: non });
}
/* players ruled out, weighted by their scoring: about 0.18 points of margin per point per game, capped at 8.
   (The nightly record is scored without this, since injury reports aren't kept historically.) */
function starOut(L, side, ctx) {
  if (!ctx.inj || !ctx.inj.byTeam[side.id]) return null;
  const out = ctx.inj.byTeam[side.id].list.filter(x => /out|suspen/i.test(x.status || ''));
  if (!out.length) return null;
  if (L.sport === 'baseball') return null;   // IL moves are mostly a wash; the starting pitcher matters more and is ESPN's probable, not an injury
  if (L.sport === 'football') {               // a starting quarterback out is worth about four points; another listed leader about one
    const lead = {}; (side.leaders || []).forEach(l => { const a = l.leaders && l.leaders[0]; if (a && a.athlete) lead[a.athlete.displayName] = l.name || ''; });
    let total = 0; const names = [];
    out.forEach(x => { const n = x.athlete && x.athlete.displayName; if (!n || !lead[n]) return; total += /pass/i.test(lead[n]) ? 4 : 1.2; names.push(n.split(' ').pop()); });
    return names.length ? { name: names.join(', '), names, pts: -Math.min(6, total) } : null;
  }
  /* basketball: each missing player is worth what he produces above the team's own replacement level, scaled by the
     minutes he plays — a deep bench loses less than a thin one. Box value per 36 minutes (points, rebounds, assists,
     steals, blocks, less turnovers) stands in for impact, about half a point of plus-minus per point of value. Listed statuses short
     of Out count in part: doubtful ¾, questionable or a game-time decision ½, day-to-day ¼. Capped at 10 points. */
  const listed = ctx.inj.byTeam[side.id].list.filter(x => /out|suspen|doubt|quest|game.?time|day.?to.?day/i.test(x.status || ''));
  if (!listed.length) return null;
  const weightOf = st => /out|suspen/i.test(st) ? 1 : /doubt/i.test(st) ? .75 : /quest|game.?time/i.test(st) ? .5 : /day.?to.?day/i.test(st) ? .25 : 0;
  const roster = ctx.players && ctx.players[side.id] || [];
  const val36 = p => p && p.min >= 8 && p.gp >= 1 ? (p.pts + 0.7 * p.reb + 1.1 * p.ast + 1.5 * p.stl + 1.2 * p.blk - 1.2 * p.tov) / p.min * 36 : null;
  const rot = roster.filter(p => val36(p) != null && p.min >= 10).sort((a, b) => b.min - a.min);
  const tail = rot.slice(7, 11).map(val36); const repl = tail.length ? 0.5 * 22 + 0.5 * tail.reduce((a, b) => a + b, 0) / tail.length : 22;   // half a typical bench, half this team's own 8th–11th men
  const byName = {}; roster.forEach(p => { byName[(p.name || '').toLowerCase()] = p; });
  const L1 = (side.leaders || []).find(l => /points/i.test(l.name)); const top = L1 && L1.leaders && L1.leaders[0];
  let total = 0; const names = [], detail = [];
  listed.forEach(x => {
    const n = x.athlete && x.athlete.displayName; if (!n) return; const w = weightOf(x.status); if (!w) return;
    const p = byName[n.toLowerCase()]; let loss = null;
    if (p && val36(p) != null) loss = Math.max(0, val36(p) - repl) * p.min / 100;   // value above the bench, per minute he'd have played
    else if (top && top.athlete && top.athlete.displayName === n) loss = (parseFloat(top.displayValue) || 20) * 0.18;   // the scoring leader with no stat line yet
    if (loss == null || loss < 0.3) return;
    total += loss * w; names.push(n.split(' ').pop()); detail.push({ name: n, last: n.split(' ').pop(), pts: -loss * w, w, status: x.status || '' });
  });
  if (!names.length) return null;
  return { name: names.join(', '), names, pts: -Math.min(10, total), detail, repl };
}
/* tuned parameters (data/<league>/params.json, refit nightly) override the config defaults */
const paramsOf = (L, ctx) => { const P = ctx && ctx.params; return { hca: P && P.hca != null ? P.hca : L.hca, b2b: P && P.b2b != null ? P.b2b : L.b2b, sd: P && P.sd != null ? P.sd : L.sd, calib: P && P.calib ? P.calib : null }; };
const logit = p => Math.log(p / (1 - p)), sigm = z => 1 / (1 + Math.exp(-z));
const calibrate = (p, c) => { if (!c || !isFinite(c.a) || !isFinite(c.b)) return p; const q = Math.min(.995, Math.max(.005, p)); return sigm(c.a * logit(q) + c.b); };
const stretchP = (p, s) => (s == null || s === 1) ? p : sigm(s * logit(Math.min(.999, Math.max(.001, p))));
const AVG_TOTAL = { nba: 228, wnba: 166, ncaam: 146, ncaaw: 132 };
const EARLY_GP = 8, EARLY_W = 0.9;   // kept for older callers; the weights in use are MODEL[league].wEarly / wSettled
/* the home side's spread from a line ESPN wrote as text ("BOS -5.5", "EVEN"), for the record and the game summary */
function spreadFromText(det, homeAbbr, awayAbbr) {
  const s = String(det || '').trim(); if (!s) return null;
  if (/^(EVEN|PK|PICK)$/i.test(s)) return 0;
  const m = s.match(/^([A-Z0-9&.'-]{2,6})\s*([+-]?\d+(?:\.\d+)?)$/i); if (!m) return null;
  const v = Math.abs(parseFloat(m[2])); const ab = m[1].toUpperCase();
  if (ab === String(homeAbbr || '').toUpperCase()) return -v;
  if (ab === String(awayAbbr || '').toUpperCase()) return v;
  return null;
}
/* RIVL's pregame number from its parts, home side. Shared by the live forecast and the Record page's replay of the record. */
function blendPre(M, { q, own, mkt, early, wSettled, espn }) {
  // own: RIVL's margin on the line scale (ratings, home court, rest, injuries); q: the chance from the ratings alone
  const w = mkt == null ? 0 : early ? M.wEarly : (wSettled != null ? wSettled : M.wSettled);
  const margin = mkt == null ? own : w * mkt + (1 - w) * own;
  let p = Phi(margin / M.lineSd);
  let v = 0;
  if (espn != null && isFinite(espn) && espn > 0 && espn < 1) { v = mkt == null ? M.espnNone : M.espnLine; p = sigm(v * logit(Math.min(.995, Math.max(.005, espn))) + (1 - v) * logit(Math.min(.999, Math.max(.001, p)))); }
  return { p, margin, w, v };
}
function forecast(L, g, ctx, opts) {
  opts = opts || {};
  const M = modelOf(L);
  const H = strength(L, g.home.id, ctx), A = strength(L, g.away.id, ctx);
  const P = paramsOf(L, ctx);
  const hca = g.neutral ? 0 : P.hca;
  const restH = ctx.b2b && ctx.b2b.has(g.home.id) ? -P.b2b : 0, restA = ctx.b2b && ctx.b2b.has(g.away.id) ? -P.b2b : 0;
  const soH = starOut(L, g.home, ctx), soA = starOut(L, g.away, ctx);
  const inj = (soH ? soH.pts : 0) - (soA ? soA.pts : 0);
  /* the ratings' chance, exactly as the nightly job scores and calibrates it (rating gap, home court, rest), then put on the
     line scale; college ratings run a little over-sure and are eased by MODEL.stretch. Injuries and recent form are real
     points and are added after. */
  const elo = H.source === 'elo' && A.source === 'elo';
  const ratingGap = H.rating - A.rating;
  const sdR = elo ? P.sd : M.lineSd;   // the fallback's figures are real points a game, already on the line scale
  /* the calibration's intercept carries what home teams win beyond the ratings; on a neutral floor only its slope applies */
  const cal = elo && P.calib ? (g.neutral ? { a: P.calib.a, b: 0 } : P.calib) : null;
  const q = stretchP(calibrate(Phi((ratingGap + hca + (restH - restA)) / sdR), cal), elo ? M.stretch : 1);
  const toLine = M.lineSd / sdR;   // a point of the ratings' own margin, in line-scale points (for the reasons)
  const own = M.lineSd * PhiInv(q) + (H.form - A.form) + inj;
  const odds = opts.odds || g.odds || null;
  const mkt = odds && odds.spread != null && isFinite(odds.spread) ? -odds.spread : null;
  /* Early in a season the ratings have seen a handful of games and the market has seen everything, so the market carries
     more until both sides have eight games behind them. */
  const early = (H.gp || 0) < EARLY_GP || (A.gp || 0) < EARLY_GP;
  const espn = opts.espn != null && isFinite(opts.espn) ? +opts.espn : null;
  const pre = blendPre(M, { q, own, mkt, early, wSettled: ctx.params && ctx.params.mkt != null ? ctx.params.mkt : null, espn });
  const margin = pre.margin;
  // a projected score: both teams' scoring when the standings carry it, else the market total, else the league's typical game
  const rH = ctx.cur && ctx.cur.byId && ctx.cur.byId[g.home.id], rA = ctx.cur && ctx.cur.byId && ctx.cur.byId[g.away.id];
  const pace = rH && rA && rH.ppg && rA.ppg && rH.opp && rA.opp ? ((+rH.ppg + +rA.opp) / 2 + (+rA.ppg + +rH.opp) / 2) : null;
  const total = pace || (odds && odds.total) || AVG_TOTAL[L.key] || 150;
  const pm = M.lineSd * PhiInv(pre.p);   // the pregame margin the chance stands for (ESPN's number folded in)
  const proj = { home: Math.round((total + pm) / 2), away: Math.round((total - pm) / 2) };
  let p = pre.p, live = false, frac = null;
  if (g.state === 'in' && g.home.score != null && g.away.score != null) {
    frac = fracLeft(L, g);
    const lead = g.home.score - g.away.score;
    /* what is left of the game is a smaller game: the pregame edge shrinks with the time left and so does the spread of
       what can still happen; a point and a bit of spread stays for the last possessions */
    const sd = M.lineSd * Math.sqrt(frac) + 1.0;
    p = Phi((lead + pm * frac) / sd); live = true;
  }   // finals keep the pregame estimate so cards can show hit/miss
  return { pHome: p, pPre: pre.p, margin, own, mkt, w: pre.w, espnW: pre.v, espn, total, proj, odds, live, frac, H, A, hca, restH, restA, soH, soA, early,
    ratingGap, toLine, sdGame: M.lineSd, q, source: elo ? 'elo' : 'margin' };
}
/* Who wins the series. This game takes the game forecast as it stands — market, live score and all. The games after it
   are rated from the same pregame edge with home court moved to whichever building the format sends them to: 2-2-1-1-1 for
   a best-of-seven, 2-2-1 for a best-of-five, 1-1-1 for a best-of-three — the NBA's and the WNBA's formats, which is where
   series exist. Which team is the higher seed is read off this game: under the format, the team hosting game N. At 3-3 the
   series rides on one game and the two forecasts are the same number, as they should be. */
function seriesForecast(L, g, f, ctx) {
  const s = g.series; if (!s || s.done || !f || s.hw == null || s.aw == null) return null;
  const total = s.total || 7, need = Math.ceil(total / 2);
  if (s.hw >= need || s.aw >= need) return null;
  const fmt = total >= 7 ? 'AABBABA' : total >= 5 ? 'AABBA' : 'ABA';
  const n = Math.min(Math.max(s.game || (s.hw + s.aw + 1), 1), total);
  const hostIsA = fmt[n - 1] === 'A';
  const sdG = f.sdGame || paramsOf(L, ctx).sd;
  const hcaLine = f.hca * (f.toLine || 1), restLine = (f.restH - f.restA);
  const m0 = (f.sdGame ? sdG * PhiInv(f.pPre != null ? f.pPre : f.pHome) : f.margin) - hcaLine - restLine;   // tonight's edge with court and rest taken out
  const hc = (paramsOf(L, ctx).hca) * (f.toLine || 1);
  const atHome = Phi((m0 + hc) / sdG), away = Phi((m0 - hc) / sdG);       // this game's home team, at home and on the road
  const memo = new Map();
  const rec = (wh, wa, i) => {
    if (wh >= need) return 1; if (wa >= need) return 0; if (i >= total) return wh > wa ? 1 : 0;
    const k = wh + ',' + wa + ',' + i; if (memo.has(k)) return memo.get(k);
    const p = i === n - 1 ? f.pHome : ((fmt[i] === 'A') === hostIsA ? atHome : away);
    const v = p * rec(wh + 1, wa, i + 1) + (1 - p) * rec(wh, wa + 1, i + 1);
    memo.set(k, v); return v;
  };
  return { pHome: rec(s.hw, s.aw, n - 1), need, total, game: n, atHome, away };
}
/* share of the game still to be played, by sport. Under a minute ESPN writes the clock as seconds ("33.9"), which is
   seconds, not 33.9 minutes. */
function clockMinutes(c) {
  const s = String(c == null ? '' : c).trim(); if (!s) return 0;
  if (s.includes(':')) { const [mm, ss] = s.split(':').map(Number); return (isFinite(mm) ? mm : 0) + (isFinite(ss) ? ss : 0) / 60; }
  const v = parseFloat(s); return isFinite(v) ? v / 60 : 0;
}
function fracLeft(L, g) {
  const per = g.period || 1;
  if (L.sport === 'baseball') return Math.max(0, (L.periods - Math.min(per, L.periods) + 0.5)) / L.periods;
  const perLen = L.minutes / L.periods;
  const left = Math.min(clockMinutes(g.clock), per <= L.periods ? perLen : 5);
  const rem = per <= L.periods ? (L.periods - per) * perLen + left : left;
  return Math.max(rem, 0) / L.minutes;
}
/* ---------- win chance: the stable shape the screens read ----------
   HW.winChance(L, g, ctx, opts) → null, or
   { version: 2, homePct, awayPct, favorite: 'home' | 'away' | null, live, final, margin, reasons: [{ key, text, side }],
     basis: 'model' | 'ratings' | 'estimate', confidence: 'normal' | 'low' }
   homePct + awayPct = 100, each 1 to 99. margin: the points the home side is expected to win by (negative: lose by), one
   decimal; in a game, the expected final margin. reasons: up to three short plain-language lines; the favourite's
   strongest first, then at most one for the other side, each for the side named in `side`; none when nothing of
   RIVL's own favours the favourite (see reasonsOf). They never name the line, the market, ESPN or other forecasts. final: the game is over;
   the numbers are then the pregame call (for a hit or a miss). opts.espn (ESPN's pregame chance for the home side, 0 to 1)
   and opts.odds (a line from the game summary when the scoreboard had none) are optional; forecastExtras(summary) reads
   both from a game summary. Returns null for a game with an undecided side, a postponed or cancelled game, or no context. */
const NUMW = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];
const ordP = n => n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
function liveWhen(L, g, frac) {
  const per = +g.period || 0; const st = String(g.status || ''), d = String(g.detail || '');
  const halves = L.periods === 2;
  if (/HALFTIME/.test(st) || /^half/i.test(d)) return 'at halftime';
  if (per > L.periods) return 'in overtime';
  const name = per ? `${ordP(per)} ${halves ? 'half' : 'quarter'}` : '';
  if (/END_PERIOD/.test(st) || /^end/i.test(d)) return name ? `after the ${name}` : '';
  const mins = clockMinutes(g.clock);
  if (per === L.periods && mins < 5 && mins > 0) { const m = Math.floor(mins), s = Math.round((mins - m) * 60); return `with ${m}:${String(s === 60 ? 59 : s).padStart(2, '0')} left`; }
  return name ? `in the ${name}` : '';
}
/* Why the number is what it is, in RIVL's own terms only: the rating gap, home court, rest, players out, recent form, a
   school outside Division I. Each is a factor in points on the line scale, signed for the home side. The line and ESPN's
   number move the percent but are never a reason (Ray, Dec 5). The favourite's strongest factors come first, then at most
   one for the other side, marked with that side. If none favour the favourite, no reasons are given rather than reasons
   that read as the opposite of the number; if the listed ones for the other side outweigh the favourite's, they are
   dropped. */
function factorsOf(L, g, f) {
  const out = []; const tl = f.toLine || 1;
  const nm = s => { const t = s === 'home' ? g.home : g.away; return t.short || t.name || (s === 'home' ? 'The home team' : 'The away team'); };
  const add = (key, v, text) => { if (v) out.push({ key, side: v > 0 ? 'home' : 'away', pts: Math.abs(v), text: typeof text === 'function' ? text(v > 0 ? 'home' : 'away') : text }); };
  const div = f.H.nonD1 !== f.A.nonD1;
  if (div) add('division', f.A.nonD1 ? 30 : -30, s => `${nm(s === 'home' ? 'away' : 'home')} is not a Division I team`);
  const gap = ((f.H.base != null ? f.H.base : f.H.rating) - (f.A.base != null ? f.A.base : f.A.rating)) * tl;
  if (!div && Math.abs(gap) >= 1.5) { const n = Math.round(Math.abs(gap)); add('rating', gap, `Better rating by ${n} point${n === 1 ? '' : 's'}`); }
  if (!g.neutral && f.hca > 0) { const h = f.hca * tl; if (h >= 1 || Math.abs(f.margin) < h + 0.5) add('home', Math.max(h, 1), 'Home court'); }
  const rest = (f.restH - f.restA) * tl;
  if (Math.abs(rest) >= 0.25) add('rest', rest, s => `${nm(s === 'home' ? 'away' : 'home')} played last night`);
  [['home', f.soH], ['away', f.soA]].forEach(([miss, so]) => {
    if (!so || !(so.pts <= -1)) return;
    const d = (so.detail || []).filter(x => x.w >= 0.75).sort((a, b) => a.pts - b.pts);
    const n = d.length || (so.names || []).length; const who = nm(miss);
    add('injuries', miss === 'home' ? so.pts : -so.pts, n === 1 ? `${who} without ${(d[0] && d[0].name) || so.names[0]}` : `${NUMW[Math.min(n, 6)] || n} key players out for ${who}`);
  });
  const form = (f.H.form || 0) - (f.A.form || 0);
  if (Math.abs(form) >= 0.9) { const T = form > 0 ? f.H : f.A; if (T.l10) { const [w, l] = T.l10.split('-').map(Number); if (w + l) add('form', form, `Won ${w} of the last ${w + l}`); } }
  return out;
}
function reasonsOf(L, g, f, favSide) {
  if (!favSide) return [{ key: 'even', text: 'Even matchup', side: null }];
  const all = factorsOf(L, g, f).sort((a, b) => b.pts - a.pts);
  const pro = all.filter(r => r.side === favSide), con = all.filter(r => r.side !== favSide);
  if (!pro.length) return [];
  const against = con.length ? con.slice(0, 1) : [];
  const forList = pro.slice(0, against.length ? 2 : 3);
  const sum = a => a.reduce((t, r) => t + r.pts, 0);
  while (against.length && sum(against) > sum(forList)) against.pop();
  const top = forList.length < 3 && !against.length ? pro.slice(0, 3) : forList;
  return [...top, ...against].map(({ key, text, side }) => ({ key, text, side }));
}
function winChance(L, g, ctx, opts) {
  if (!L || !g || !g.home || !g.away || !ctx || g.tbd || g.off) return null;
  if (!g.home.id || !g.away.id) return null;
  let f; try { f = forecast(L, g, ctx, opts); } catch (e) { return null; }
  if (!f || !isFinite(f.pHome) || !isFinite(f.pPre)) return null;
  const final = isDone(g);
  const p = final ? f.pPre : f.pHome;
  const h = Math.min(99, Math.max(1, Math.round(p * 100)));
  const favorite = h > 50 ? 'home' : h < 50 ? 'away' : null;
  const sdG = f.sdGame || 12;
  const expMargin = f.live ? (g.home.score - g.away.score) + sdG * PhiInv(f.pPre) * (f.frac || 0) : sdG * PhiInv(f.pPre);
  let reasons;
  if (f.live && !final) {
    const lead = g.home.score - g.away.score; const when = liveWhen(L, g, f.frac);
    const side = favorite || (lead > 0 ? 'home' : lead < 0 ? 'away' : null);
    const mine = side === 'home' ? lead : -lead;
    const scoreText = lead === 0 ? `Tied${when ? ' ' + when : ''}` : mine > 0 ? `Up ${mine}${when ? ' ' + when : ''}` : `Down ${-mine}${when ? ' ' + when : ''}`;
    const preSide = f.pPre > 0.5 ? 'home' : f.pPre < 0.5 ? 'away' : null;
    const pre = side && preSide === side ? reasonsOf(L, g, Object.assign({}, f, { live: false }), side).filter(r => r.side === side && r.key !== 'even') : [];
    reasons = [{ key: 'score', text: scoreText, side }, ...pre].slice(0, 3);
  } else reasons = reasonsOf(L, g, f, favorite);
  const lowInfo = f.source !== 'elo' || f.H.known === false || f.A.known === false;
  const basis = f.mkt != null || f.espn != null ? 'model' : f.source === 'elo' ? 'ratings' : 'estimate';
  const confidence = lowInfo && f.mkt == null && f.espn == null ? 'low' : (f.early && f.mkt == null && f.espn == null ? 'low' : 'normal');
  return { version: 2, homePct: h, awayPct: 100 - h, favorite, live: !!(f.live && !final), final, margin: Math.round(expMargin * 10) / 10, reasons, basis, confidence };
}
/* what a game summary adds: ESPN's pregame chance for the home side (predictor.homeTeam.gameProjection, or 100 less the away
   side's), and the first line in pickcenter, parsed like the scoreboard's */
function forecastExtras(summary, g) {
  const out = { espn: null, odds: null }; if (!summary) return out;
  const pr = summary.predictor;
  const num = v => { const x = parseFloat(v); return isFinite(x) ? x : null; };
  if (pr) { const h = num(pr.homeTeam && (pr.homeTeam.gameProjection ?? pr.homeTeam.teamPredWinPct)); const a = num(pr.awayTeam && (pr.awayTeam.gameProjection ?? pr.awayTeam.teamPredWinPct)); const v = h != null ? h : a != null ? 100 - a : null; if (v != null && v > 0 && v < 100) out.espn = v / 100; }
  if (g && g.home && Array.isArray(summary.pickcenter) && summary.pickcenter.length) out.odds = oddsOf(summary.pickcenter, g.home, g.away);
  return out;
}
/* The Record page's replay: what the app would have shown for one game on the record (the nightly keeps the ratings' chance
   `p`, the line seen that morning `line0` and at the close `line`, and each side's games played) */
function recordChance(L, r, params, ratings) {
  if (!r || r.p == null) return null;
  const M = modelOf(L); const P = paramsOf(L, { params });
  const ln = r.line0 || r.line; const mkt = ln ? (() => { const s = spreadFromText(ln, r.h, r.a); return s == null ? null : -s; })() : null;
  let q = r.p;
  const nonOf = id => { if (L.standingsMode !== 'conferences' || !ratings || !ratings.teams) return false; const R = ratings.teams[id]; return !R || R.prior === 'unrated'; };
  const nh = nonOf(r.hid), na = nonOf(r.aid);
  const cal = P.calib && r.n ? { a: P.calib.a, b: 0 } : P.calib;
  if (nh !== na && r.m != null) q = calibrate(Phi((r.m + M.nonD1 * ((na ? 1 : 0) - (nh ? 1 : 0))) / P.sd), cal);
  else if (r.n && P.calib && r.m != null) q = calibrate(Phi(r.m / P.sd), cal);
  q = stretchP(q, M.stretch);
  const early = r.gh != null && r.ga != null ? (r.gh < EARLY_GP || r.ga < EARLY_GP) : !!r.early;
  return blendPre(M, { q, own: M.lineSd * PhiInv(q), mkt, early, wSettled: params && params.mkt != null ? params.mkt : null, espn: null }).p;
}
const ctxCache = new Map();
async function forecastCtx(L, ymd) {
  const k = L.key + ymd; const hit = ctxCache.get(k); if (hit && Date.now() - hit.t < 300000) return hit.v;
  const [rt, cur, yday, inj, lp, params] = await Promise.all([ratings(L), standings(L).catch(() => null), scoreboard(L, addDays(ymd, -1)).catch(() => []), injuries(L), L.hasInjuries && L.sport === 'basketball' ? leaguePlayers(L).catch(() => null) : null, jSoft(`${HW.DATA || 'data/'}${L.key}/params.json?d=${todayCT()}`, 900000)]);
  const prior = rt ? null : await priorStandings(L);
  const b2b = new Set(); yday.forEach(g => { if (g.state !== 'pre') { b2b.add(g.home.id); b2b.add(g.away.id); } });
  const ppg = {}, players = {}; if (lp) lp.rows.forEach(r => { ppg[(r.name || '').toLowerCase()] = { pts: r.pts, teamId: r.teamId }; (players[r.teamId] = players[r.teamId] || []).push(r); });
  const v = { ratings: rt, cur, prior, b2b, inj, ppg, players, params };
  ctxCache.set(k, { t: Date.now(), v }); return v;
}

/* ---------- stat categories (football, baseball): the API's own columns ---------- */
const STAT_CATS = {
  football: [['passing', 'Passing', 'passing.passingYards:desc'], ['rushing', 'Rushing', 'rushing.rushingYards:desc'], ['receiving', 'Receiving', 'receiving.receivingYards:desc'], ['defensive', 'Defense', 'defensive.totalTackles:desc']],
  baseball: [['batting', 'Batting', 'batting.homeRuns:desc'], ['pitching', 'Pitching', 'pitching.ERA:asc']]
};
async function statCategory(L, cat, sort, limit = 50, season) {
  const u = `${WEB(L)}/statistics/byathlete?region=us&lang=en&contentorigin=espn&isqualified=true&page=1&limit=${limit}&category=${cat}&sort=${encodeURIComponent(sort)}${season ? `&season=${season}&seasontype=2` : ''}`;
  const d = await jSoft(u, 900000); if (!d || !d.athletes) return null;
  const meta = (d.categories || []).find(c => c.name === cat) || (d.categories || [])[0] || {};
  const labels = meta.labels || meta.names || [], names = meta.names || [], full = meta.displayNames || meta.descriptions || [];
  const rows = (d.athletes || []).map(a => { const c = (a.categories || []).find(x => x.name === cat) || (a.categories || [])[0] || {}; const at = a.athlete || {}; return { id: String(at.id), name: at.displayName, team: at.teamShortName || at.teamName || '', teamId: String(at.teamId || ''), pos: at.position && at.position.abbreviation || '', img: at.headshot && at.headshot.href, vals: c.displayValues || (c.values || []).map(v => v == null ? '' : String(v)), nums: c.values || [] }; });
  return { cat, labels, names, full, rows, label: (d.requestedSeason && (d.requestedSeason.displayName || d.requestedSeason.year)) || (d.currentSeason && d.currentSeason.displayName) || '' };
}

/* ---------- league player list ---------- */
const lpMem = {};
async function leaguePlayers(L, season) {
  // the season's list is kept on the device for six hours: stats move nightly, and every page is a request the feed may refuse
  const key = `v5:lp:${L.key}${season ? ':' + season : ''}`;
  if (lpMem[key] && Date.now() - lpMem[key].t < 6 * 3600000) return lpMem[key].v;
  const kept = store.get(key, null); if (kept && kept.t && Date.now() - kept.t < 6 * 3600000 && kept.v && kept.v.rows && kept.v.rows.length) { lpMem[key] = kept; return kept.v; }
  const base = `${WEB(L)}/statistics/byathlete?region=us&lang=en&contentorigin=espn&isqualified=false&limit=100&sort=offensive.avgPoints:desc${season ? `&season=${season}&seasontype=2` : ''}`;
  const first = await j(base + '&page=1', 600000);
  const pages = Math.min((first.pagination && first.pagination.pages) || 1, L.key.startsWith('ncaa') ? 8 : 5);   // 500 covers every pro player who has played
  const rest = await Promise.all(Array.from({ length: pages - 1 }, (_, i) => jSoft(base + '&page=' + (i + 2), 600000)));
  const idx = {}; (first.categories || []).forEach(c => { idx[c.name] = c.names || []; });
  const rows = [];
  [first, ...rest].filter(Boolean).forEach(pg => (pg.athletes || []).forEach(a => {
    const v = {}; (a.categories || []).forEach(c => (idx[c.name] || []).forEach((n, i) => { if (!(n in v)) v[n] = c.values ? c.values[i] : parseFloat(c.totals && c.totals[i]); }));
    const at = a.athlete || {};
    const pts = v.avgPoints || 0, fga = v.avgFieldGoalsAttempted || 0, fta = v.avgFreeThrowsAttempted || 0;
    rows.push({ id: String(at.id), name: at.displayName, short: at.shortName, team: at.teamShortName || at.teamName || '', teamId: String(at.teamId || ''), pos: at.position && at.position.abbreviation || '', img: at.headshot && at.headshot.href,
      gp: v.gamesPlayed || 0, min: v.avgMinutes || 0, pts, reb: v.avgRebounds || 0, ast: v.avgAssists || 0, stl: v.avgSteals || 0, blk: v.avgBlocks || 0, tov: v.avgTurnovers || 0,
      fg: v.fieldGoalPct || 0, tp: v.threePointFieldGoalPct || 0, ft: v.freeThrowPct || 0, tpm: v.avgThreePointFieldGoalsMade || 0,
      fga: v.avgFieldGoalsAttempted ?? null, fgm: v.avgFieldGoalsMade ?? null, fta: v.avgFreeThrowsAttempted ?? null, ftm: v.avgFreeThrowsMade ?? null, tpa: v.avgThreePointFieldGoalsAttempted ?? null, ts: (fga + 0.44 * fta) > 0 ? pts / (2 * (fga + 0.44 * fta)) * 100 : 0 });
  }));
  /* Which season these numbers actually describe. Before a season tips off the feed keeps serving the last completed one,
     so a college list in October is last year's — a player drafted in June is still listed with his old school and his old
     average. The feed says which season it is; `stale` is true when that is not the season now under way, and the screens
     say so instead of passing old numbers off as current. The year comes from the feed, never from a guess: when it is
     missing, `stale` stays false and nothing is claimed. */
  const rs = (first.requestedSeason && first.requestedSeason.year ? first.requestedSeason : first.currentSeason) || {};
  const year = +(rs.year || 0) || 0;
  const label = rs.displayName || (year ? String(year) : '') || '';
  const stale = year > 0 && year < seasonYear();
  const v = { rows, label, year, stale }; lpMem[key] = { t: Date.now(), v };
  if (!L.key.startsWith('ncaa')) { try { store.set(key, { t: Date.now(), v }); } catch { } }   // the college lists are too big to keep
  return v;
}

/* ---------- where to watch ----------
   SERVICES: every app a game can be watched in. `match` = channel names the service itself streams; `channels` = what a
   live-TV bundle carries. The viewer picks the services they pay for (store key `watch`, in priority order); a game's
   options are their services that carry its channel first, then the channel's own app. On Android the link is an
   intent: URL that launches the installed app (falls back to the web page when it isn't installed); elsewhere it is the
   service's live page. Sling's web player refuses to play inside an installed web app, so the app launch matters there. */
const NAT = {
  espnFam: /^(ESPN ?[23]?|ESPNU|ESPNEWS|ESPN Deportes|ESPN3|ESPN App|SECN|SEC Network|ACCN|ACCNX|ACC Network( Extra)?|Longhorn Network|LHN)$/i,
  cable: /^(TNT|TBS|truTV|NBA ?TV|FS1|FS2|FOX Sports ?[12]|USA( Network)?|NFL Network|NFLN|NFL RedZone|MLB Network|MLBN|BTN|Big Ten Network|CBSSN|CBS Sports Network)$/i,
  bcast: /^(FOX|NBC|ABC)$/i,
  regional: /FanDuel Sports|FDSN|^YES|^MSG|^NESN|^SNY$|Marquee|Spectrum SportsNet|^NBCS|^NBC Sports (Bay Area|Boston|California|Philadelphia|Chicago)|ROOT Sports|Monumental|Altitude|Space City|CHSN|Chicago Sports Network|Gulf Coast Sports/i
};
const any = (...res) => ({ test: n => res.some(r => r.test(n)) });
const SERVICES = {
  // live-TV bundles
  sling:     { label: 'Sling TV', short: 'Sling', web: 'https://watch.sling.com', android: 'com.sling', hosts: ['watch.sling.com/1/browse/sports', 'watch.sling.com/', 'www.sling.com/'], schemes: ['slingtv', 'sling'], bundle: true, channels: any(NAT.espnFam, NAT.cable, NAT.bcast) },
  youtubetv: { label: 'YouTube TV', short: 'YouTube TV', web: 'https://tv.youtube.com', android: 'com.google.android.youtube.tvunplugged', hosts: ['tv.youtube.com/'], schemes: ['youtubetv'], bundle: true, channels: any(NAT.espnFam, NAT.cable, NAT.bcast, /^(CBS|ION|The CW|CW)$/i) },
  hululive:  { label: 'Hulu + Live TV', short: 'Hulu', web: 'https://www.hulu.com/live-tv', android: 'com.hulu.plus', hosts: ['www.hulu.com/live-tv', 'www.hulu.com/'], schemes: ['hulu'], bundle: true, channels: any(NAT.espnFam, NAT.cable, NAT.bcast, /^(CBS|ION|The CW|CW|ESPN\+)$/i) },
  fubo:      { label: 'Fubo', short: 'Fubo', web: 'https://www.fubo.tv', android: 'tv.fubo.mobile', hosts: ['www.fubo.tv/'], schemes: ['fubotv', 'fubo'], bundle: true, channels: any(NAT.espnFam, /^(NBA ?TV|FS1|FS2|USA( Network)?|NFL Network|NFLN|NFL RedZone|MLB Network|MLBN|BTN|Big Ten Network|CBSSN|CBS Sports Network|CBS|ION|The CW|CW)$/i, NAT.bcast, NAT.regional) },
  directv:   { label: 'DirecTV Stream', short: 'DirecTV', web: 'https://stream.directv.com', android: 'com.att.tv', hosts: ['stream.directv.com/'], schemes: ['dtvstream'], bundle: true, channels: any(NAT.espnFam, NAT.cable, NAT.bcast, /^(CBS|ION|The CW|CW)$/i, NAT.regional) },
  // networks' own apps and streamers
  abc:       { label: 'ABC', short: 'ABC', web: 'https://abc.com/watch-live', android: 'com.disney.datg.videoplatforms.android.abc', hosts: ['abc.com/watch-live', 'abc.com/'], schemes: ['abc'], match: /^ABC$/i },
  // no ESPN app here: a game on ESPN still says so in its TV line (that is where it airs), but RIVL never points anyone to ESPN to watch it
  peacock:   { label: 'Peacock', short: 'Peacock', web: 'https://www.peacocktv.com/sports', android: 'com.peacocktv.peacockandroid', hosts: ['www.peacocktv.com/sports', 'www.peacocktv.com/'], schemes: ['peacock'], match: /^(Peacock|NBC|USA( Network)?)$/i },
  nbc:       { label: 'NBC', short: 'NBC', web: 'https://www.nbc.com/live', android: 'com.nbcuni.nbc', hosts: ['www.nbc.com/live', 'www.nbc.com/'], schemes: ['nbc'], match: /^NBC$/i },
  fox:       { label: 'FOX Sports', short: 'FOX', web: 'https://www.foxsports.com/live', android: 'com.foxsports.android', hosts: ['www.foxsports.com/live', 'www.foxsports.com/'], schemes: ['foxsports'], match: /^(FOX|FS1|FS2|FOX Sports ?[12]?|FOX Deportes|FOX One|BTN|Big Ten Network)$/i },
  paramount: { label: 'Paramount+', short: 'Paramount+', web: 'https://www.paramountplus.com/live-tv/', android: 'com.cbs.app', hosts: ['www.paramountplus.com/live-tv/', 'www.paramountplus.com/'], schemes: ['cbsaa', 'paramountplus'], match: /^(CBS|Paramount\+|CBSSN|CBS Sports Network)$/i },
  max:       { label: 'Max', short: 'Max', web: 'https://play.max.com', android: 'com.wbd.stream', hosts: ['play.max.com/', 'www.max.com/'], schemes: ['hbomax', 'max'], match: /^(TNT|TBS|truTV|Max|HBO Max|TNT Sports)$/i },
  prime:     { label: 'Prime Video', short: 'Prime', web: 'https://www.amazon.com/primevideo', webBy: { basketball: 'https://www.amazon.com/nba', football: 'https://www.amazon.com/tnf' }, android: 'com.amazon.avod.thirdpartyclient', hosts: ['app.primevideo.com/', 'www.amazon.com/gp/video/storefront'], schemes: ['aiv'], match: /^(Prime Video|Amazon Prime Video|Amazon|Prime)$/i },
  netflix:   { label: 'Netflix', short: 'Netflix', web: 'https://www.netflix.com', android: 'com.netflix.mediaclient', hosts: ['www.netflix.com/'], schemes: ['nflx'], match: /^Netflix$/i },
  appletv:   { label: 'Apple TV', short: 'Apple TV', web: 'https://tv.apple.com', android: 'com.apple.atve.androidtv.appletv', hosts: ['tv.apple.com/'], schemes: ['videos'], match: /^Apple TV\+?$/i },
  nba:       { label: 'NBA app · League Pass', short: 'NBA app', web: 'https://www.nba.com/watch', android: 'com.nbaimd.gametime.nba2011', hosts: ['www.nba.com/watch', 'www.nba.com/'], schemes: ['gametime'], match: /^((NBA )?League Pass|NBA ?TV)$/i },
  wnba:      { label: 'WNBA app · League Pass', short: 'WNBA app', web: 'https://www.wnba.com/watch', match: /^((WNBA )?League Pass|ION)$/i },
  nfl:       { label: 'NFL+', short: 'NFL+', web: 'https://www.nfl.com/plus/', android: 'com.gotv.nflgamecenter.us.lite', hosts: ['www.nfl.com/plus/', 'www.nfl.com/'], schemes: ['nflmobile', 'nfl'], match: /^(NFL Network|NFLN|NFL\+|NFL RedZone)$/i },
  youtube:   { label: 'YouTube · Sunday Ticket', short: 'YouTube', web: 'https://www.youtube.com', android: 'com.google.android.youtube', hosts: ['www.youtube.com/'], schemes: ['youtube', 'vnd.youtube'], match: /^(YouTube|NFL Sunday Ticket)$/i },
  mlb:       { label: 'MLB.TV', short: 'MLB.TV', web: 'https://www.mlb.com/tv', android: 'com.bamnetworks.mobile.android.gameday.atbat', hosts: ['www.mlb.com/tv', 'www.mlb.com/'], schemes: ['atbat'], match: /^(MLB\.TV|MLB Network|MLBN)$/i },
  cw:        { label: 'The CW', short: 'CW', web: 'https://www.cwtv.com/live', match: /^(The CW|CW)$/i },
  ion:       { label: 'ION', short: 'ION', web: 'https://iontelevision.com', match: /^ION$/i },
  regional:  { label: 'Regional network', short: 'Regional', web: '', match: NAT.regional }
};
/* the regional networks' own sites, when the viewer has no bundle that carries them */
const REGIONAL = [[/FanDuel Sports|FDSN/i, 'FanDuel Sports Network', 'https://www.fanduelsportsnetwork.com'], [/^YES/i, 'YES Network', 'https://www.yesnetwork.com'], [/^MSG/i, 'MSG Networks', 'https://www.msgnetworks.com'], [/^NESN/i, 'NESN', 'https://nesn.com'], [/^SNY$/i, 'SNY', 'https://sny.tv'], [/Marquee/i, 'Marquee Sports Network', 'https://www.marqueesportsnetwork.com'], [/Spectrum SportsNet/i, 'Spectrum SportsNet', 'https://www.spectrumsportsnet.com'], [/^NBCS|^NBC Sports/i, 'NBC Sports regional', 'https://www.nbcsports.com/regional'], [/ROOT Sports/i, 'ROOT Sports', 'https://www.rootsports.com'], [/Monumental/i, 'Monumental Sports Network', 'https://monumentalsportsnetwork.com'], [/Altitude/i, 'Altitude', 'https://www.altitudesports.net'], [/Space City/i, 'Space City Home Network', 'https://spacecityhn.com'], [/CHSN|Chicago Sports Network/i, 'Chicago Sports Network', 'https://chsn.com'], [/Gulf Coast Sports/i, 'Gulf Coast Sports', 'https://www.gulfcoastsports.com']];
/* the chooser: what the viewer can say they have */
const SERVICE_GROUPS = [
  { label: 'Live TV', ids: ['sling', 'youtubetv', 'hululive', 'fubo', 'directv'] },
  { label: 'Streaming', ids: ['espn', 'prime', 'peacock', 'paramount', 'max', 'netflix', 'appletv'] },
  { label: 'League passes', ids: ['nba', 'wnba', 'nfl', 'youtube', 'mlb'] }
];
const myServices = () => (store.get('watch', []) || []).filter(id => SERVICES[id]);
const IS_ANDROID = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent || '');
/* the service's web page (the anchor's href everywhere; on Android the click handler tries the app first) */
function serviceHref(id, L, webOverride) { const s = SERVICES[id]; if (!s) return webOverride || ''; return webOverride || (s.webBy && L && s.webBy[L.sport]) || s.web; }
/* Android app launches to try, in order: the app's own web hosts as intents aimed at its package, then its custom schemes.
   Chrome only launches activities an app marks browsable, and each app claims different URLs, so the click handler walks
   this list until the page loses focus (an app took over) and opens the web page if nothing does. */
function launchTries(id) {
  const s = SERVICES[id]; if (!s || !s.android) return [];
  const pkg = s.android;
  return [...(s.hosts || []).map(h => `intent://${h}#Intent;scheme=https;package=${pkg};end`), ...(s.schemes || []).map(sc => `intent://open#Intent;scheme=${sc};package=${pkg};end`)];
}
/* a game's watch options: the viewer's own services that carry it (their order), then the channel's own app */
function watchFor(g, L) {
  if (!g || !g.tv) return [];
  const names = [...(g.tv.national || []), ...(g.tv.local || [])].filter(n => n && !/radio|sirius/i.test(n));
  if (!names.length) return [];
  const out = []; const push = (id, net, web) => { if (!out.some(o => o.id === id)) out.push({ id, net, bundle: !!SERVICES[id].bundle, label: SERVICES[id].label, short: SERVICES[id].short, url: serviceHref(id, L, web), href: serviceHref(id, L, web), launch: IS_ANDROID && !!SERVICES[id].android, mine: myServices().includes(id) }); };
  const otherLeague = id => (id === 'nba' && L && L.key !== 'nba') || (id === 'wnba' && L && L.key !== 'wnba');   // "League Pass" means a different app in each league
  myServices().forEach(id => { if (otherLeague(id)) return; const s = SERVICES[id]; const net = names.find(n => (s.bundle ? s.channels : s.match).test(n)); if (net) push(id, net); });
  names.forEach(n => { for (const [id, s] of Object.entries(SERVICES)) { if (s.bundle || otherLeague(id) || !s.match.test(n)) continue; if (id === 'regional') { const r = REGIONAL.find(x => x[0].test(n)); if (r) { if (!out.some(o => o.url === r[2])) out.push({ id: 'regional', net: n, label: r[1], short: r[1], url: r[2], href: r[2], launch: false, mine: false }); } } else push(id, n); break; } });
  return out.filter(o => o.href);
}
const watchLink = (name, L) => watchFor({ tv: { national: [name], local: [] } }, L)[0] || null;

/* ---------- v516: dropping what a finished game made old ----------
   HW.invalidate({ lk, teamIds, eventId, minAge, teamMinAge, only }) forgets the answers that game changed: the league's
   standings (kept if they were read from the network less than minAge ms ago, so a night of finals cannot turn into a
   stream of standings requests; the ledger above corrects the copy in hand meanwhile), each team's schedule and team
   record (kept if younger than teamMinAge), the game's summary, the forecast context, and the league's player list once
   it is a quarter of an hour old. only: 'standings' touches the standings and nothing else; soft: true leaves the
   forecast context and the player list alone.
   HW.flushAll() is pull to refresh: every memory of every feed goes, here and in the files that registered with HW.onFlush. */
const flushers = [];
function dropPlayers(lk, minAge) {
  const pre = `v5:lp:${lk}`;
  for (const k of Object.keys(lpMem)) if (k === pre || k.startsWith(pre + ':')) { if (!minAge || Date.now() - lpMem[k].t > minAge) delete lpMem[k]; }
  try { for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (k === 'hw:' + pre || (k && k.startsWith('hw:' + pre + ':'))) { const v = minAge ? store.get(k.slice(3), null) : null; if (!v || !v.t || Date.now() - v.t > minAge) localStorage.removeItem(k); } } } catch { }
}
function invalidate(o) {
  o = o || {}; const L = LEAGUES[o.lk]; if (!L) return;
  const path = '/' + L.path + '/', ids = (o.teamIds || []).map(String), now = Date.now();
  for (const [k, hit] of [...cache]) {
    if (!k.includes(path)) continue;
    if (/\/standings(\?|$)/.test(k)) { if (!/[?&]season=/.test(k) && (!o.minAge || now - hit.t > o.minAge)) cache.delete(k); continue; }
    if (o.only) continue;
    if (o.eventId && k.includes(`/summary?event=${encodeURIComponent(o.eventId)}`)) { cache.delete(k); continue; }
    if (ids.some(id => k.includes(`/teams/${id}/schedule`) || k.endsWith(`/teams/${id}`)) && (!o.teamMinAge || now - hit.t > o.teamMinAge)) cache.delete(k);
  }
  if (o.only || o.soft) return;   // soft: the request answers above only; the forecast context and the player list stay
  for (const k of [...ctxCache.keys()]) if (k.startsWith(L.key + '2')) ctxCache.delete(k);   // keys are league + date, and a date starts with the year
  dropPlayers(L.key, 15 * 60000);
}
function flushAll() {
  cache.clear(); flying.clear(); ctxCache.clear();
  ORDER.forEach(k => dropPlayers(k, 0));
  flushers.forEach(f => { try { f(); } catch (e) { console.error(e); } });
}

/* ---------- shared state ---------- */
const S = { today: {}, todayYmd: null, lastOk: 0, err: false, timer: null, route: null, open: new Set(), prevScores: {}, league: 'nba' };
ORDER.forEach(k => S.today[k] = []);
const allToday = () => ORDER.flatMap(k => S.today[k]);

function clockOf(g, L) { const per = +g.period || 0, d = String(g.detail || ''), st = String(g.status || ''); if (!per) return d || 'Live'; if (/HALFTIME/.test(st) || /^half/i.test(d)) return 'Halftime'; const reg = L && L.periods === 2 ? 2 : 4; const ord = n => n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`; const nm = per <= reg ? (reg === 2 ? `${ord(per)} half` : ord(per)) : (per - reg > 1 ? `${per - reg}OT` : 'OT'); if (/END_PERIOD/.test(st) || /^end/i.test(d)) return `End of ${nm}`; const c = String(g.clock || '').trim(); return c && !/^0{1,2}(?::00)?(?:\.0)?$/.test(c) ? `${nm} ${c}` : nm; }
Object.assign(HW, { clockOf, watchLink, watchFor, SERVICES, SERVICE_GROUPS, myServices, serviceHref, launchTries, IS_ANDROID, sportOf, fracLeft, statCategory, STAT_CATS, esc, j, jSoft, cache, todayCT, lateHours, addDays, compact, expand, ymdOf, dayLabel, relDay, tip, tipOf, TZLABEL, dateShort, timeCT, ago, pct, sign, ordinal, hx, darkOf, Phi, store, carry, API, API2, WEB, logoUrl, seasonYear, favs,
  EARLY_GP, EARLY_W, parseEvent, prettyDetail, isLive, isDone, finalWord, isFav, isWire, readable, wireTeams, wirePlayers, wikiPage, wikiFacts, wikiPerson, isRanked, order, interest, scoreboard, standings, priorStandings, rankings, polls, pollsFrom, ratings, record, params, teamStats, injuries, forecast, seriesForecast, forecastCtx, leaguePlayers, S, allToday, strength, paramsOf, calibrate, finals, invalidate, flushAll, winChance, forecastExtras, recordChance, MODEL, modelOf, PhiInv, oddsOf, spreadFromText, isNonD1, onFlush: f => { flushers.push(f); } });
})();
