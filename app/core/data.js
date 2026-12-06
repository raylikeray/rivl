/* View model cache around RV (next/vm.js). RV fetches and shapes; this keeps the shaped answers.

   query(fn, ...args) -> entry, synchronously. Starts a load when there is no answer yet or the answer is past its time to
     live, and keeps showing the last answer meanwhile (stale while revalidate). entry:
       {key, fn, args, data, status, updatedAt, error}
       status: 'loading' (nothing yet) | 'fresh' | 'stale' (refreshing, or the last refresh failed) | 'error' (nothing to show)
   load(fn, ...args) -> Promise of the data (shares an in-flight request).
   refresh(filter?) -> refresh the entries in use now (or those matching filter(entry)).
   invalidate(filter) -> mark matching entries expired; the ones in use refresh at once.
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
  stories: () => 5 * MIN,
  watch: () => 5 * MIN,
  search: () => 5 * MIN,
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

let searchReady = null;
function needSearch() {
  if (window.RV && typeof window.RV.search === 'function') return Promise.resolve();
  if (!searchReady) {
    searchReady = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = new URL('../../next/search.js', import.meta.url).href;
      s.onload = () => res();
      s.onerror = () => { searchReady = null; rej(new Error('could not load search')); };
      document.head.append(s);
    });
  }
  return searchReady;
}

function entryFor(fn, args) {
  const key = keyOf(fn, args);
  let e = entries.get(key);
  if (!e) {
    e = { key, fn, args, data: null, status: 'loading', updatedAt: null, error: null, at: 0, expires: 0, promise: null, used: 0 };
    entries.set(key, e);
    trim();
  }
  e.used = Date.now();
  if (rendering) rendering.add(key);
  return e;
}

function start(e) {
  if (e.promise) return e.promise;
  if (e.data) e.status = 'stale';
  const before = e.data;
  e.promise = (async () => {
    let out;
    try {
      const RV = await whenReady();
      if (e.fn === 'search') await needSearch();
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
    if (e.fn === 'today' || e.fn === 'stories' || e.fn === 'watch') return true;
    const lk = e.args[0];
    if (d.league && lk !== d.league) return false;
    if (e.fn === 'standings' || e.fn === 'leaders') return true;
    if (e.fn === 'team') return !teams.length || teams.includes(String(e.args[1]));
    if (e.fn === 'game') return String(e.args[1]) === String(d.id);
    if (e.fn === 'player') return true;
    return false;
  });
});

document.addEventListener('rivl:follow', () => invalidate((e) => e.fn === 'today' || e.fn === 'stories'));

schedule();

/** For tests: drop everything. */
export function _reset() { entries.clear(); inUse = new Set(); }
export function _entries() { return [...entries.values()]; }
