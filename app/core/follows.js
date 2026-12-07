/* The only writer of follows. Same keys and shapes as the old app, so both apps see the same picks:
     hw:favs           {nba: ['13', ...], wnba: [...], ncaam: [...], ncaaw: [...]}   (team ids as strings, in the order kept)
     hw:v5:players     [{lk, id, name, short, team, teamId, img, color}]             (a snapshot taken the day it was made)
     hw:v5:unrfav      ['Club name', ...]                                             (Unrivaled clubs, by name)
     hw:v5:recruits    ['girls-2027-jordyn-palmer', ...]                              (recruits, by row id; new app only)
   Writes go through HW.store (the engine's storage, which flags a browser that will not keep anything), then the iOS
   cookie carry is saved and `rivl:follow` is dispatched on document, as the old app does. */

const mem = {};
const store = {
  get(k, d) {
    const H = window.HW;
    if (H && H.store) return H.store.get(k, d);
    try { const v = localStorage.getItem('hw:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return k in mem ? mem[k] : d; }
  },
  set(k, v) {
    const H = window.HW;
    if (H && H.store) return H.store.set(k, v);
    try { localStorage.setItem('hw:' + k, JSON.stringify(v)); return true; } catch (e) { mem[k] = v; return false; }
  },
};
const LEAGUES = ['nba', 'wnba', 'ncaam', 'ncaaw'];

/* Round 5: one optimistic path for every follow and unfollow. The pick is stored and `rivl:follow` goes out in the
   tap's own task, so the button (and every list that shows the pick) is redrawn before anything else happens. The slow
   parts wait until that frame is on screen: the iOS cookie carry here, and the Games refresh in
   core/data.js. Reads are kept in memory between writes (a list asks hasTeam for every row). */
let memo = {};
const forget = () => { memo = {}; };
if (typeof window !== 'undefined') window.addEventListener('storage', forget);
const afterPaint = (fn) => { let done = false; const go = () => { if (!done) { done = true; fn(); } };
  if (typeof requestAnimationFrame === 'function' && document.visibilityState === 'visible') requestAnimationFrame(() => setTimeout(go, 0));
  setTimeout(go, 80); };
function changed(detail) {
  forget();
  document.dispatchEvent(new CustomEvent('rivl:follow', { detail: detail || {} }));
  afterPaint(() => { try { if (window.HW && window.HW.carry) window.HW.carry.save(); } catch (e) { /* cookie carry is best effort */ } });
}

/* ---------- teams ---------- */
/** All followed team ids by league. With nothing saved yet the engine's defaults apply (HW.favs.all does the same). */
/* the stored text is the memo's key, so a write from anywhere (the engine, the old app, a test) is seen at once */
const rawOf = (k) => { try { return localStorage.getItem('hw:' + k); } catch (e) { return undefined; } };
function memoed(name, k, read) {
  const raw = rawOf(k); const m = memo[name];
  if (m && raw !== undefined && m.raw === raw) return m.value;
  const value = read(); memo[name] = { raw, value }; return value;
}
export function teams() { return memoed('teams', 'favs', readTeams); }
function readTeams() {
  const H = window.HW;
  if (H && H.favs) return H.favs.all();
  const u = store.get('favs', null);
  if (u) return u;
  const o = {};
  LEAGUES.forEach((k) => { o[k] = []; });
  return o;
}
export const hasTeam = (lk, id) => (teams()[lk] || []).includes(String(id));
export function toggleTeam(lk, id) {
  const a = Object.assign({}, readTeams());
  id = String(id);
  const list = a[lk] || [];
  a[lk] = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  store.set('favs', a);
  const on = a[lk].includes(id);
  changed({ kind: 'team', lk, id, on });
  return on;
}
export function reorderTeams(lk, ids) {
  const a = Object.assign({}, readTeams());
  const cur = a[lk] || [];
  const want = ids.map(String).filter((id) => cur.includes(id));
  a[lk] = [...want, ...cur.filter((id) => !want.includes(id))];
  store.set('favs', a);
  changed({ kind: 'team', lk, reorder: true });
}

/* ---------- players ---------- */
const readPlayers = () => store.get('v5:players', []) || [];
export const players = () => memoed('players', 'v5:players', readPlayers);
/* round 11 F2 m2: the follows RV reads (RV.follows.all(), what the For you row and the feed rank by) count too while this
   phone has never written its own list. Live, RV reads the same stored list, so nothing changes; with RV's saved fixtures
   (?fx=) RV.follows holds the fixture's follows, and a player followed there showed Follow on his card. The first toggle
   writes that list out first, so an unfollow there takes. */
const rvPlayers = () => {
  if (store.get('v5:players', null) != null) return [];
  try { const f = window.RV && window.RV.follows ? window.RV.follows.all() : null; return ((f && f.players) || []).map((p) => ({ lk: p.league || p.lk, id: String(p.id), name: p.name || '', short: p.short || p.name || '', team: p.teamAbbr || '', teamId: p.teamId || '', img: p.photo || '', color: p.color || '' })); } catch (e) { return []; }
};
export const hasPlayer = (lk, id) => players().some((p) => p.lk === lk && p.id === String(id)) || rvPlayers().some((p) => p.lk === lk && p.id === String(id));

/** A follow snapshot from an RV player model (and its team model, when known). */
export function snapshot(lk, player, team) {
  const n = (player && player.name) || {};
  return {
    lk,
    id: String(player.id),
    name: n.full || '',
    short: n.short || n.full || '',
    team: (team && (team.short || team.abbr)) || '',
    teamId: team && team.id != null ? String(team.id) : '',
    img: player.photo || '',
    color: (team && team.color) || '',
  };
}
export function togglePlayer(p) {
  const a = (store.get('v5:players', null) != null ? readPlayers() : rvPlayers()).slice();
  const i = a.findIndex((x) => x.lk === p.lk && x.id === String(p.id));
  if (i >= 0) a.splice(i, 1); else a.push({ ...p, id: String(p.id) });
  store.set('v5:players', a);
  changed({ kind: 'player', lk: p.lk, id: String(p.id), on: i < 0 });
  return i < 0;
}
export function reorderPlayers(lk, ids) {
  const a = readPlayers();
  const mine = a.filter((p) => p.lk === lk);
  const byId = Object.fromEntries(mine.map((p) => [p.id, p]));
  const want = ids.map(String).filter((id) => byId[id]).map((id) => byId[id]);
  const rest = mine.filter((p) => !ids.map(String).includes(p.id));
  const ordered = [...want, ...rest];
  let i = 0;
  store.set('v5:players', a.map((p) => (p.lk === lk ? ordered[i++] : p)));
  changed({ kind: 'player', lk, reorder: true });
}
/** Bring a snapshot up to date (a trade, a new photo). Empty values never overwrite. */
export function updatePlayer(lk, id, patch) {
  const a = readPlayers().slice();
  const i = a.findIndex((x) => x.lk === lk && x.id === String(id));
  if (i < 0) return false;
  const cur = a[i];
  const next = { ...cur };
  let diff = false;
  Object.entries(patch).forEach(([k, v]) => { if (v != null && v !== '' && v !== cur[k]) { next[k] = v; diff = true; } });
  if (diff) { a[i] = next; store.set('v5:players', a); forget(); }
  return diff;
}

/* ---------- Unrivaled clubs ---------- */
export const clubs = () => store.get('v5:unrfav', []) || [];
export const hasClub = (name) => clubs().includes(name);
export function toggleClub(name) {
  const f = clubs();
  const on = !f.includes(name);
  store.set('v5:unrfav', on ? [...f, name] : f.filter((x) => x !== name));
  changed({ kind: 'club', name, on });
  return on;
}

/* ---------- recruits (new app only): hw:v5:recruits ['girls-2027-jordyn-palmer', ...], the recruit row ids ---------- */
export const recruits = () => store.get('v5:recruits', []) || [];
export const hasRecruit = (id) => recruits().includes(String(id));
export function toggleRecruit(id) {
  const f = recruits(); id = String(id);
  const on = !f.includes(id);
  store.set('v5:recruits', on ? [...f, id] : f.filter((x) => x !== id));
  changed({ kind: 'recruit', id, on });
  return on;
}

/** True when the browser refused the last write (private browsing on iOS): the UI should say so. */
export const broken = () => !!(window.HW && window.HW.store && window.HW.store.broken());

/* ---------- leagues (round 5, stream G): the star on a Games league card. localStorage 'rivl:follow:leagues', a JSON
   array of league keys ('nba', 'wnba', 'ncaam', 'ncaaw'). Followed leagues sort first on Games. ---------- */
const LEAGUE_KEY = 'rivl:follow:leagues';
let leagueMem = null;
/** followedLeagues() -> ['nba', ...] in the order they were followed */
export function followedLeagues() {
  try { const v = JSON.parse(localStorage.getItem(LEAGUE_KEY) || '[]'); return Array.isArray(v) ? v.map(String) : []; } catch (e) { return leagueMem ? leagueMem.slice() : []; }
}
/** isLeagueFollowed(league) -> boolean */
export const isLeagueFollowed = (lk) => followedLeagues().includes(String(lk));
/** toggleLeague(league) -> on: flips it at once (optimistic), then tells every screen through rivl:follow as team follows do */
export function toggleLeague(lk) {
  lk = String(lk); const f = followedLeagues(); const on = !f.includes(lk);
  const next = on ? [...f, lk] : f.filter((x) => x !== lk);
  leagueMem = next;
  try { localStorage.setItem(LEAGUE_KEY, JSON.stringify(next)); } catch (e) { /* private mode: this page only */ }
  changed({ kind: 'league', lk, on });
  return on;
}
