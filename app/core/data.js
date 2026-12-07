/* View model cache around RV (next/vm.js). RV fetches and shapes; this keeps the shaped answers.

   query(fn, ...args) -> entry, synchronously. Starts a load when there is no answer yet or the answer is past its time to
     live, and keeps showing the last answer meanwhile (stale while revalidate). entry:
       {key, fn, args, data, status, updatedAt, error}
       status: 'loading' (nothing yet) | 'fresh' | 'stale' (refreshing, or the last refresh failed) | 'error' (nothing to show)
   load(fn, ...args) -> Promise of the data (shares an in-flight request).
   refresh(filter?) -> refresh the entries in use now (or those matching filter(entry)).
   invalidate(filter) -> mark matching entries expired; the ones in use refresh at once.
   later(fn, ...args) -> entry, as query(), but a missing answer loads when the browser is idle, one at a time.
   subscribe(fn) -> unsubscribe. fn() is called (batched to one call per frame) after any entry changes.
   beginRender() / endRender() -> the shell brackets each screen render; entries queried in between are "in use", and
     only entries in use are polled.

   One timer for the whole app. It ticks every TICK ms while the page is visible and stops while it is hidden. On return
   after more than RESUME ms hidden, everything in use refreshes. A `rivl:final` event on document (detail {league, teams})
   expires today, that league's games, the teams' pages and standings. A final seen by this module (a game going from
   live to final between two answers) dispatches `rivl:final` itself. */

const TICK = 5000;
const RESUME = 60000;
const CAP = 40;
const S = 1000;
const MIN = 60 * S;

/* time to live per RV function, in ms; a function of the answer so live games poll faster */
const TTL = {
  today: (d) => (hasLive(d) ? 20 * S : 2 * MIN),
  game: (d) => (d && d.header && d.header.status === 'live' ? 15 * S : d && d.header && d.header.status === 'pre' ? 2 * MIN : Infinity),
  team: (d) => (hasLive(d) ? 30 * S : 10 * MIN),
  player: () => 10 * MIN,
  playerShots: () => 30 * MIN,
  gameReel: () => 5 * MIN,
  leaders: () => 30 * MIN,
  standings: () => 30 * MIN,
  recruits: () => 30 * MIN,
  recruit: () => 30 * MIN,
  injuries: () => 15 * MIN,
  unrivaled: () => 10 * MIN,
  watch: () => 5 * MIN,
  search: () => 5 * MIN,
  coach: () => 60 * MIN,
  transactions: () => 30 * MIN,
};

/* loaders that are not RV functions (News reads ESPN's news lists and articles itself): define(fn, loader, ttl) */
const LOCAL = {};
export function define(fn, loader, ttl) { LOCAL[fn] = loader; if (ttl) TTL[fn] = ttl; }

const entries = new Map();
const subs = new Set();
let inUse = new Set();
let rendering = null;
let ready = null;
let timer = 0;
let hiddenAt = 0;
let notifyQueued = false;

function hasLive(d) {
  if (!d) return false;
  let live = false;
  walkGames(d, (g) => { if (g.status === 'live') live = true; });
  return live;
}
/* every game row in an answer: today's leagues, my teams, a team's schedule, a game's header */
function walkGames(d, fn) {
  if (!d || typeof d !== 'object') return;
  if (Array.isArray(d.leagues)) d.leagues.forEach((l) => (l.games || []).forEach(fn));
  if (Array.isArray(d.myTeams)) d.myTeams.forEach((m) => { if (m.live) fn(m.live); });
  if (d.header && d.header.id && d.header.status) fn(d.header);
  if (Array.isArray(d.games)) d.games.forEach((g) => { if (g && g.status) fn(g); });
}

const keyOf = (fn, args) => fn + ':' + JSON.stringify(args.map((a) => (a === undefined ? null : a)));

/** Wait for RV (and its fixtures when the page asked for them with ?fx=1). */
export function whenReady() {
  if (ready) return ready;
  ready = (async () => {
    const RV = window.RV;
    if (!RV) throw new Error('RV is not loaded');
    let fx = false;
    try { fx = new URLSearchParams(location.search).get('fx') === '1'; } catch (e) { /* no location */ }
    if (fx) await RV.useFixtures(true);
    return RV;
  })();
  return ready;
}

/* RV functions that live in their own script under next/, loaded on first use: search.js (RV.search) and, round 12,
   people.js (RV.coach, RV.transactions) */
const EXTRA = { search: 'search.js', coach: 'people.js', transactions: 'people.js' };
const extraReady = {};
function needExtra(fn) {
  const file = EXTRA[fn];
  if (!file || (window.RV && typeof window.RV[fn] === 'function')) return Promise.resolve();
  if (!extraReady[file]) {
    extraReady[file] = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = new URL('../../next/' + file, import.meta.url).href;
      s.onload = () => res();
      s.onerror = () => { extraReady[file] = null; rej(new Error('could not load ' + file)); };
      document.head.append(s);
    });
  }
  return extraReady[file];
}
/** needSearch(): load next/search.js (RV.search, RV.searchLocal) once; Search asks for it when it opens. */
export const needSearch = () => needExtra('search');

/* ---------- kept answers (round 5): stale while revalidate across visits ----------
   Leaders and standings (per league and season: the arguments are the key) and the Games answer are written to
   localStorage after each good load and read back the first time they are asked for, so Stats and Games draw at once
   from the last visit while the fresh answer loads. A kept answer is shown as 'stale' and refreshed straight away.
   KEEP: how long an answer may be shown this way. The Games answer is only reused with the same follows. Fixture runs
   (?fx=) never keep anything. */
const KEEP = { leaders: 24 * 60 * MIN, standings: 24 * 60 * MIN, today: 10 * MIN };
const KEEP_MAX = 400000;      // characters per answer
const KEEP_PRE = 'rivl:dc:';
let keepOn = null;
function keeping() {
  if (keepOn == null) { try { keepOn = !/[?&]fx=/.test(location.search) && !!window.localStorage; } catch (err) { keepOn = false; } }
  return keepOn;
}
const followSig = () => { try { return (localStorage.getItem('hw:favs') || '') + '|' + (localStorage.getItem('hw:v5:players') || '').length; } catch (err) { return ''; } };
function keep(e) {
  if (!KEEP[e.fn] || !keeping() || !e.data || e.data.error) return;
  const run = () => {
    try {
      const text = JSON.stringify({ at: e.at, sig: e.fn === 'today' ? followSig() : '', data: e.data });
      if (text.length <= KEEP_MAX) localStorage.setItem(KEEP_PRE + e.key, text); else localStorage.removeItem(KEEP_PRE + e.key);
    } catch (err) { dropKept(); }
  };
  (window.requestIdleCallback || ((fn) => setTimeout(fn, 200)))(run);
}
function dropKept() {
  try { Object.keys(localStorage).filter((k) => k.startsWith(KEEP_PRE)).forEach((k) => localStorage.removeItem(k)); } catch (err) { /* nothing kept */ }
}
function kept(e) {
  if (!KEEP[e.fn] || !keeping()) return;
  try {
    const text = localStorage.getItem(KEEP_PRE + e.key); if (!text) return;
    const o = JSON.parse(text);
    if (!o || !o.data || !(Date.now() - o.at < KEEP[e.fn]) || o.at > Date.now() || (e.fn === 'today' && o.sig !== followSig())) { localStorage.removeItem(KEEP_PRE + e.key); return; }
    e.data = o.data; e.status = 'stale'; e.at = o.at; e.expires = 0; e.kept = true;
    e.updatedAt = (o.data && o.data.updatedAt) || new Date(o.at).toISOString();
  } catch (err) { /* unreadable: load as usual */ }
}

/* ---------- lazy loads (round 5) ----------
   later(fn, ...args) -> entry, like query(), but an answer that is not there yet is loaded when the browser is idle,
   one at a time, so a screen can draw what it has now and fill the rest in without a pile of work landing at once
   (Stats: the first league now, the other leagues after). Once the answer is in, it behaves exactly as query(). */
const lazyQueue = [];
let lazyBusy = false;
function lazyNext() {
  if (lazyBusy) return;
  const e = lazyQueue.shift(); if (!e) return;
  lazyBusy = true;
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 60));
  idle(() => {
    const p = e.promise || (e.data && Date.now() < e.expires ? null : start(e));
    const next = () => { lazyBusy = false; e.lazy = false; lazyNext(); };
    if (p) p.then(next, next); else next();
  }, { timeout: 600 });
}
export function later(fn, ...args) {
  const e = entryFor(fn, args);
  if (e.promise || e.data) { if (!e.promise && Date.now() >= e.expires && !e.lazy) { e.lazy = true; lazyQueue.push(e); lazyNext(); } return e; }
  if (e.status === 'loading' && !e.lazy) { e.lazy = true; lazyQueue.push(e); lazyNext(); }
  return e;
}

/* ---------- round 11: what the next screen will need, ready before it is asked for ----------
   prefetch(fn, ...args): loads an answer when the browser is idle (as later()) without making it "in use" (it is not
   polled), and once it is here fetches every logo in it as an image (new Image()), so a screen drawn from it later
   (the Games day a swipe brings in) has its data and its logos from its first frame. Safe to call on every render. */
import { logoSet, warmLogos as warmSet } from './logoset.js';
const warmed = new Set();
const DARK_OF = /^(https:\/\/a\.espncdn\.com\/i\/teamlogos\/[a-z]+)\/500\/([^/?]+\.png)$/;
function logosIn(d, out = [], depth = 0) {
  if (!d || typeof d !== 'object' || depth > 8) return out;
  if (Array.isArray(d)) { d.forEach((x) => logosIn(x, out, depth + 1)); return out; }
  for (const k in d) { const v = d[k]; if (k === 'logo' && typeof v === 'string' && /^https?:/.test(v)) out.push(v); else if (v && typeof v === 'object') logosIn(v, out, depth + 1); }
  return out;
}
/** warmLogos(data): fetch the logos in an answer as images (each once). */
export function warmLogos(d) {
  if (typeof Image === 'undefined') return;
  /* on a dark page a logo draws ESPN's dark-page cut (ui/components/util.js darkLogoOf), so that one is warmed too */
  const dark = typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark';
  const urls = [];
  for (const src of logosIn(d)) { urls.push(src); const m = dark && DARK_OF.exec(src); if (m) urls.push(m[1] + '/500-dark/' + m[2]); }
  for (const src of urls) { if (warmed.has(src)) continue; warmed.add(src); warmSet.add(src); const im = new Image(); im.decoding = 'async'; const set = logoSet(src); if (set) { im.sizes = '2.5rem'; im.srcset = set; } im.src = src; }
}
export function prefetch(fn, ...args) {
  const was = rendering; rendering = null;   // not in use: a neighbour day is not polled
  try {
    const e = entryFor(fn, args);
    if (e.data) { warmLogos(e.data); if (Date.now() < e.expires || e.promise || e.lazy) return e; }
    if (!e.lazy) { e.lazy = true; lazyQueue.push(e); lazyNext(); }
    return e;
  } finally { rendering = was; }
}

function entryFor(fn, args) {
  const key = keyOf(fn, args);
  let e = entries.get(key);
  if (!e) {
    e = { key, fn, args, data: null, status: 'loading', updatedAt: null, error: null, at: 0, expires: 0, promise: null, used: 0 };
    kept(e);
    entries.set(key, e);
    trim();
  }
  e.used = Date.now();
  if (rendering) rendering.add(key);
  return e;
}

/* after the frame that is being drawn now has reached the screen (or 60 ms, when no frame is coming) */
const afterPaint = () => new Promise((res) => {
  let done = false; const go = () => { if (!done) { done = true; res(); } };
  if (typeof requestAnimationFrame === 'function' && document.visibilityState === 'visible') requestAnimationFrame(() => setTimeout(go, 0));
  setTimeout(go, 60);
});

function start(e) {
  if (e.promise) return e.promise;
  if (e.data) e.status = 'stale';
  const before = e.data;
  /* round 5: a load asked for while a screen is being drawn waits for that paint. RV shapes cached answers in the same
     task, which used to hold the new screen's first frame back by hundreds of ms on a phone */
  const wait = !!rendering;
  e.promise = (async () => {
    let out;
    try {
      if (wait) await afterPaint();
      const RV = await whenReady();
      await needExtra(e.fn);
      if (LOCAL[e.fn]) out = await LOCAL[e.fn](...e.args);
      else if (typeof RV[e.fn] !== 'function') throw new Error('RV.' + e.fn + ' does not exist');
      else out = await RV[e.fn](...e.args);
    } catch (err) {
      out = { error: { code: 'client', message: String((err && err.message) || err) } };
    }
    e.promise = null;
    e.at = Date.now();
    const failed = !out || (out.error && (out.empty !== false));
    if (failed && e.data) {
      e.status = 'stale';
      e.error = out && out.error;
      e.expires = e.at + 30 * S;            // try again soon, keep showing the last good answer
    } else {
      e.data = out;
      e.error = (out && out.error) || null;
      e.status = out && out.error && !hasContent(out) ? 'error' : 'fresh';
      e.updatedAt = (out && out.updatedAt) || new Date(e.at).toISOString();
      const ttl = (TTL[e.fn] || (() => 5 * MIN))(out);
      e.expires = ttl === Infinity ? Infinity : e.at + ttl;
      seeFinals(before, out);
      keep(e);
    }
    notify();
    return e.data;
  })();
  notify();
  return e.promise;
}
const hasContent = (d) => d && d.empty === false;

/* a game that was live in the last answer and is final in this one */
function seeFinals(before, after) {
  if (!before || !after) return;
  const was = new Map();
  walkGames(before, (g) => was.set(g.league + ':' + g.id, g.status));
  const finals = [];
  walkGames(after, (g) => { if (g.status === 'final' && was.get(g.league + ':' + g.id) === 'live') finals.push(g); });
  finals.forEach((g) => {
    const teams = [g.home && g.home.id, g.away && g.away.id].filter(Boolean).map(String);
    setTimeout(() => document.dispatchEvent(new CustomEvent('rivl:final', { detail: { league: g.league, id: g.id, teams } })), 0);
  });
}

export function query(fn, ...args) {
  const e = entryFor(fn, args);
  if (!e.promise && (e.status === 'loading' || Date.now() >= e.expires)) start(e);
  return e;
}

export function load(fn, ...args) {
  const e = entryFor(fn, args);
  if (e.promise) return e.promise;
  if (e.data && Date.now() < e.expires) return Promise.resolve(e.data);
  return start(e);
}

/** Read without starting anything: the cached answer or null. */
export function peek(fn, ...args) {
  const e = entries.get(keyOf(fn, args));
  return e ? e.data : null;
}

export function refresh(filter) {
  const list = [...entries.values()].filter(filter || ((e) => inUse.has(e.key)));
  return Promise.all(list.map((e) => start(e)));
}

export function invalidate(filter) {
  for (const e of entries.values()) {
    if (!filter(e)) continue;
    e.expires = 0;
    if (inUse.has(e.key) && !e.promise) start(e);
  }
}

export function subscribe(fn) {
  subs.add(fn);
  return () => subs.delete(fn);
}

function notify() {
  if (notifyQueued) return;
  notifyQueued = true;
  const run = () => {
    notifyQueued = false;
    for (const fn of [...subs]) { try { fn(); } catch (err) { console.error('[rivl] data subscriber failed:', err); } }
  };
  if (typeof requestAnimationFrame === 'function' && document.visibilityState === 'visible') requestAnimationFrame(run);
  else setTimeout(run, 0);
}

export function beginRender() { rendering = new Set(); }
export function endRender() {
  if (rendering) inUse = rendering;
  rendering = null;
}

function trim() {
  if (entries.size <= CAP) return;
  const old = [...entries.values()].filter((e) => !inUse.has(e.key) && !e.promise).sort((a, b) => a.used - b.used);
  while (entries.size > CAP && old.length) entries.delete(old.shift().key);
}

function tick() {
  timer = 0;
  if (document.visibilityState !== 'visible') return;
  const now = Date.now();
  for (const key of inUse) {
    const e = entries.get(key);
    if (e && !e.promise && now >= e.expires) start(e);
  }
  schedule();
}
function schedule() {
  if (!timer && document.visibilityState === 'visible') timer = setTimeout(tick, TICK);
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    const away = hiddenAt ? Date.now() - hiddenAt : 0;
    hiddenAt = 0;
    if (away > RESUME) refresh();
    schedule();
  } else {
    hiddenAt = Date.now();
    clearTimeout(timer); timer = 0;
  }
});

document.addEventListener('rivl:final', (ev) => {
  const d = (ev && ev.detail) || {};
  const teams = (d.teams || []).map(String);
  invalidate((e) => {
    if (e.fn === 'today' || e.fn === 'watch') return true;
    const lk = e.args[0];
    if (d.league && lk !== d.league) return false;
    if (e.fn === 'standings' || e.fn === 'leaders') return true;
    if (e.fn === 'team') return !teams.length || teams.includes(String(e.args[1]));
    if (e.fn === 'game') return String(e.args[1]) === String(d.id);
    if (e.fn === 'player') return true;
    return false;
  });
});

/* round 5: the follow button is redrawn first; Games is asked for again once that frame is on screen */
document.addEventListener('rivl:follow', () => { afterPaint().then(() => invalidate((e) => e.fn === 'today')); });

schedule();

/** For tests: drop everything. */
export function _reset() { entries.clear(); inUse = new Set(); lazyQueue.length = 0; dropKept(); }
export function _entries() { return [...entries.values()]; }
