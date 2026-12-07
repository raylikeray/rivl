/* For you tab root (#foryou). Round 6 AB: Sofascore's "Never Miss" grid. Round 11 (Ray, Dec 7), stream F: the personal
   tab and an endless, rich feed.
     the green band (Search RIVL, Settings), then the pills For you and Popular (Popular: the same feed with no personal
     ranking and no follows row);
     For you: the followed teams and players in a sideways row (logo or photo; Add opens Search; Edit opens the Edit sheet
     with My teams and My players, their stars, Edit order and Add, from screens/following.js);
     today's games as the two-column grid of tiles (a tap opens the game);
     then the feed, today first and a day at a time back through the season: game recaps, stat lines, lineups on the
     court, top news, a row of Watch clips, injury updates, standings moves, big lines and recruit commitments, the
     follows' first (models/foryou.js ranks and mixes; no two cards of one kind back to back where another is left).
     Near the bottom a sentinel (IntersectionObserver) asks for the day before, with skeleton cards while it loads, until
     the season's first day, where a quiet note ends the feed. A day's cards are kept once drawn, so nothing above moves.
   Ray chose (Dec 7): the follows row at the top, then the feed, which puts their games and stats first; no separate
   Following pill. #following and the old #foryou/<teams|players|games|leagues> addresses open #foryou (Settings' My teams
   and My players, and the old list addresses, open the Edit sheet on that list).
   Data: RV.today() (today, tomorrow for lineups, each earlier day), RV.game() for the finals worth a stat line and the
   upcoming games worth a lineup, the news feed (models/news.js), the Watch feed (models/watch.js), RV.injuries() (the
   report's own log), RV.standings() and RV.recruits() (read against an earlier reading this phone kept, so a move or a
   commitment is dated the day it was first seen). Never ads, never betting. */
import { html, key, nothing } from '../core/html.js';
import { query, subscribe, load as loadData, prefetch } from '../core/data.js';
import * as ui from '../ui/components/index.js';
import * as F from '../ui/components/feed.js';
import { openSheet } from '../ui/overlay.js';
import { today as todayModel } from '../models/today.js';
import { game as gameModel } from '../models/game.js';
import { news as newsModel } from '../models/news.js';
import { watch as watchModel } from '../models/watch.js';
import { inSeason } from '../models/stats.js';
import { forYouFeed, MAX_TILES, bigness, finalScore, seasonStart, feedDays, dayCards, feed as feedOf, injuryUpdates, zonesOf, standingsMoves, commitsOf } from '../models/foryou.js';
import { addDays, basketballDay, dayOf, ymdOf } from '../models/util.js';
import { clipHref } from '../core/cliplink.js';   // round 10: a clip opens the clip that was tapped (#watch/<id>)
import { hides } from '../core/spoiler.js';   // round 10: Hide scores, as on Games
import { installReveal } from '../core/reveal.js';
import { followView, enter as enterFollow } from './following.js';

installReveal();

export const title = 'For you';

const VIEWS = [{ key: 'foryou', label: 'For you' }, { key: 'popular', label: 'Popular' }];
/* kept while the app is open: the view, the route last read, how many days back the feed reaches, the days already
   drawn (kept as drawn), the Edit sheet */
const S = { view: 'foryou', route: null, depth: 0, kept: {}, sheet: null, sheetTab: 'teams', busy: false, resumeAt: 0 };
/* a follow or an unfollow ranks the days again (the kept days were ranked for the old follows) */
if (typeof document !== 'undefined') document.addEventListener('rivl:follow', () => { S.kept = {}; });
const BOX_FINALS = 6;     // round 11 F2: finals whose game summary is read per day (the follows' always, then the best)
const LINEUP_GAMES = 3;   // upcoming games read for a lineup (today and tomorrow)
const STATS_LEAGUES = ['nba', 'wnba'];   // the leagues with playoff and play-in places

const allFollows = () => (window.RV && window.RV.follows ? window.RV.follows.all() : { teams: [], players: [], clubs: [] });
const search = (chip) => import('./search.js').then((s) => s.openSearch({ chip })).catch((err) => console.error('[rivl] search did not open:', err));

/* ---------- what this phone keeps between visits (standings and recruit readings) ---------- */
const KEY = { zones: 'rivl:fy:zones', moves: 'rivl:fy:moves', recruits: 'rivl:fy:recruits' };
const load = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode: nothing kept */ } };
const readDone = new Set();   // each answer is read against the kept one once per load of it
/** standings moves: each league's zones now against the last reading before today; the moves are kept under today */
function readStandings(lk, st, ref) {
  const tag = lk + ':' + (st && st.updatedAt ? st.updatedAt.iso || st.updatedAt.text : '');
  if (!st || st.error || readDone.has(tag)) return; readDone.add(tag);
  const all = load(KEY.zones, {}); const was = all[lk] || null;
  const now = zonesOf(st); if (!Object.keys(now).length) return;
  const prev = was ? (was.ymd === ref ? was.prev : was.zones) : null;
  all[lk] = { ymd: ref, prev, zones: now }; save(KEY.zones, all);
  const moves = standingsMoves(prev, st, lk);
  const log = load(KEY.moves, []).filter((m) => !(m.ymd === ref && m.league === lk)).concat(moves.map((m) => Object.assign({ ymd: ref }, m)));
  save(KEY.moves, log.filter((m) => m.ymd >= addDays(ref, -200)).slice(-200));
}
/** recruit commitments: dated by the source, else the day first seen against the kept reading */
function readRecruits(ans, ref) {
  const tag = (ans && ans.gender) + ':' + (ans && ans.cls) + ':' + (ans && ans.updatedAt ? ans.updatedAt.iso || ans.updatedAt.text : '');
  if (!ans || ans.error || !Array.isArray(ans.rows) || readDone.has(tag)) return; readDone.add(tag);
  const kept = load(KEY.recruits, { before: null, log: [] });
  const r = commitsOf(ans.rows, kept.before, ref);
  const keys = new Set((kept.log || []).map((c) => c.key));
  const log = (kept.log || []).concat(r.commits.filter((c) => !keys.has(c.key)));
  save(KEY.recruits, { before: Object.assign({}, kept.before || {}, r.after), log: log.slice(-200) });
}

/* ---------- the follows row and the Edit sheet ---------- */
function followItems() {
  const f = allFollows(); const items = [];
  const tq = query('today', {});
  const known = {};   // a team's name and logo: from today's answer, else the followed team's own answer
  if (tq.data) (tq.data.myTeams || []).forEach((m) => { if (m.team) known[m.team.league + ':' + m.team.id] = m.team; });
  (f.teams || []).forEach((t) => {
    let team = known[t.league + ':' + t.id];
    if (!team) { const q = query('team', t.league, t.id); team = q.data && q.data.header ? q.data.header.team : null; }
    /* not known yet: an empty tile holds its place, so the row does not shift when the name arrives */
    if (!team) { items.push({ key: 't:' + t.league + ':' + t.id, kind: 'team', team: null, name: '', href: '#team/' + t.league + '/' + t.id }); return; }
    items.push({ key: 't:' + t.league + ':' + t.id, kind: 'team', team: Object.assign({ league: t.league }, team), name: team.short || team.name, href: '#team/' + t.league + '/' + t.id });
  });
  if ((f.clubs || []).length) {
    const uq = query('unrivaled'); const idx = {};
    ((uq.data && uq.data.clubs) || []).forEach((c) => { if (c && c.team) idx[c.team.name] = c.team; });
    f.clubs.forEach((name) => { const t = idx[name] || null;
      /* m7: a followed club opens its own club page */
      items.push({ key: 'c:' + name, kind: 'team', team: t ? Object.assign({ league: 'unrivaled' }, t) : null, name: (t && t.short) || name, href: t && t.id ? '#unr/club/' + t.id : '#unr' }); });
  }
  (f.players || []).forEach((p) => {
    const lk = p.league || p.lk; const nm = p.short || p.name || '';
    items.push({ key: 'p:' + lk + ':' + p.id, kind: 'player', player: { id: p.id, name: p.name, photo: p.photo || p.img || null }, team: null, name: nm.replace(/^\w\. /, '') || nm, href: '#player/' + lk + '/' + p.id });
  });
  return items;
}
let offFollow = null;
/** openEdit(app, tab): the Edit sheet: My teams, My players and My leagues (the followed grid with stars, Edit order, Add,
    Trending; screens/following.js draws each) */
export function openEdit(app, tab = 'teams') {
  S.sheetTab = tab === 'players' || tab === 'leagues' ? tab : 'teams';
  if (S.sheet && !S.sheet.closed) { S.sheet.update(); return S.sheet; }
  const proxy = Object.assign({}, app, { update: () => { if (S.sheet) S.sheet.update(); app.update(); } });
  const paint = () => {
    enterFollow(S.sheetTab);
    const fv = followView(S.sheetTab, proxy);
    return html`<div class="sheet fy-ed" role="dialog" aria-modal="true" aria-label="Edit following">
      <span class="sheet-grab" aria-hidden="true"></span>
      <div class="sheet-h"><button type="button" class="sheet-done" @click=${() => S.sheet && S.sheet.close()}>Done</button><h2 class="sheet-t">Following</h2><span></span></div>
      <div class="segrow fy-ed-p"><div class="seg" role="tablist" aria-label="Following lists">${[['teams', 'My teams'], ['players', 'My players'], ['leagues', 'My leagues']].map(([k, label]) => html`
        <button type="button" role="tab" class="seg-i" data-view=${k} aria-selected=${S.sheetTab === k ? 'true' : 'false'} aria-checked=${S.sheetTab === k ? 'true' : 'false'} @click=${() => { S.sheetTab = k; S.sheet.update(); }}>${label}</button>`)}</div></div>
      ${S.sheetTab !== 'leagues' ? html`<div class="fy-ed-l">${fv.pills}</div>` : nothing}
      <div class="fy-ed-b fw">${fv.body}</div></div>`;
  };
  S.sheet = openSheet(paint, { label: 'Edit following', onClose: () => { S.sheet = null; if (offFollow) { offFollow(); offFollow = null; } app.update(); } });
  S.sheet.host.classList.add('ov--fy');
  const re = () => { if (S.sheet) S.sheet.update(); };
  document.addEventListener('rivl:follow', re);
  const un = subscribe(re); offFollow = () => { un(); document.removeEventListener('rivl:follow', re); };
  return S.sheet;
}

/* ---------- tiles (today's grid) ---------- */
const nameOf = (t) => (t ? t.short || t.name || t.abbr || 'TBD' : 'TBD');
function side(t) {
  return html`<span class="fy-tm">${t && t.logo ? ui.logo(t, 'fy') : html`<span class="fy-ab">${t ? t.abbr || nameOf(t).slice(0, 4).toUpperCase() : 'TBD'}</span>`}</span>`;
}
function gameLabel(g, hid = false) {
  const a = nameOf(g.away), h = nameOf(g.home);
  const teams = `${a} ${g.neutral ? 'versus' : 'at'} ${h}`;
  if (hid) return `${teams}, ${g.statusText}, score hidden`;
  if (g.isLive || g.isFinal) return `${teams}, ${a} ${g.away && g.away.score} ${h} ${g.home && g.home.score}, ${g.statusText}`;
  return `${teams}, ${g.timeTbd ? 'time to be decided' : g.timeText}${g.dayText ? ', ' + g.dayText : ''}`;
}
function gameTile(c) {
  const g = c.game;
  const hid = hides(g);   // Hide scores on: where the game stands (Live, Final) and "Tap to show score", never the result
  const scored = (g.isLive || g.isFinal) && g.away && g.home && g.away.score != null && g.home.score != null;
  const cls = (t) => 'fy-sc' + (g.isFinal && t && t.loser ? ' is-lose' : '');
  const mid = hid ? html`<span class="fy-st">${g.isLive ? 'Live' : g.statusText}</span>${ui.showScore(g.id, { short: true })}`
    : scored
    ? html`<span class="fy-v"><span class=${cls(g.away)}>${g.away.score}</span><span class="fy-dash" aria-hidden="true">-</span><span class=${cls(g.home)}>${g.home.score}</span></span>
      <span class="fy-st">${g.isLive ? html`<span class="live-dot" aria-hidden="true"></span>` : nothing}${g.statusText}</span>`
    : g.isOff ? html`<span class="fy-st fy-st--off">${g.statusText}</span>`
    : html`<span class="fy-v fy-v--t">${g.timeTbd ? 'TBD' : g.timeText || g.statusText}</span><span class="fy-st">${g.dayText || ''}</span>`;
  return html`<a class=${'fy-g' + (g.isLive ? ' is-live' : '') + (c.mine ? ' is-mine' : '')} href=${g.href} data-game=${g.id} data-league=${g.league} aria-label=${gameLabel(g, hid)}>
    <span class="fy-mk" aria-hidden="true">${ui.leagueMark(g.league, 'fym')}</span>
    <span class="fy-row" aria-hidden="true">${side(g.away)}<span class="fy-mid">${mid}</span>${side(g.home)}</span>
  </a>`;
}

/* ---------- a day of the feed ---------- */
const rowsOf = (m) => (m && m.groups ? m.groups.flatMap((g) => g.games || []) : []);
const gk = (r) => r.league + ':' + r.id;
const settled = (q) => !!q && q.status !== 'loading';
const mineRow = (r) => !!(r.followed || (r.home && r.home.followed) || (r.away && r.away.followed));

/** the shared answers every day reads (news, clips, injuries, standings, recruits); ready when all have answered */
function shared(ref) {
  const nq = query('newsFeed');
  const wq = query('watch', { feed: 'forYou', limit: 200 });
  const iq = query('injuries', {});
  STATS_LEAGUES.forEach((lk) => { if (!inSeason(lk)) return; const q = query('standings', lk); if (q.data) readStandings(lk, q.data, ref); });
  [{}, { gender: 'girls' }].forEach((o) => { const q = query('recruits', o); if (q.data) readRecruits(q.data, ref); });
  const nm = nq.data && nq.data.feeds ? newsModel(Object.assign({}, nq.data, { follows: allFollows() })) : null;
  const wm = wq.data ? watchModel(wq.data, {}) : null;
  return { ready: settled(nq) && settled(wq) && settled(iq), stories: nm ? nm.latest : [], clips: wm ? wm.items : [], injuries: iq.data && Array.isArray(iq.data.rows) ? iq.data.rows : [] };
}

/* ---------- round 11 F2: each final's game summary, on demand ----------
   The same summary the game page reads (RV.game, through core/data.js load(), so a tap into the game finds it there).
   A day asks for its finals' summaries as it comes into the feed; the day after it (the next one the scroll will reach)
   is read while the browser is idle. At most MAX_SUM requests run at once (idle ones only when nothing asked for now is
   waiting, and one at a time); each answer is kept here, cut to what the cards read, for the visit. */
const MAX_SUM = 3;
const SUM = new Map();   // 'league:id' -> {state: 'wait' | 'run' | 'done', idle, gm (cut game model or null)}
const sumQ = [];
let sumRun = 0; let sumIdle = false; let sumPaint = 0;
const cut = (gm) => (gm && gm.header ? { id: gm.id, league: gm.league, href: gm.href, isFinal: gm.isFinal, box: gm.box, recap: gm.recap || null, highlights: (gm.highlights || []).slice(0, 8),
  header: { away: { recordThen: gm.header.away ? gm.header.away.recordThen || null : null }, home: { recordThen: gm.header.home ? gm.header.home.recordThen || null : null } } } : null);
function repaint() { if (sumPaint) return; sumPaint = requestAnimationFrame(() => { sumPaint = 0; if (APP && document.documentElement.dataset.page === 'foryou') APP.update(); }); }
function pump() {
  while (sumRun < MAX_SUM) {
    const i = sumQ.findIndex((e) => !e.idle);
    if (i < 0) break;
    go(sumQ.splice(i, 1)[0]);
  }
  if (!sumRun && !sumIdle && sumQ.length) {   // only idle asks left: one, when the browser is idle
    sumIdle = true;
    (window.requestIdleCallback || ((fn) => setTimeout(fn, 120)))(() => { sumIdle = false; if (!sumRun && sumQ.length) go(sumQ.shift()); else pump(); }, { timeout: 2000 });
  }
}
function go(e) {
  e.state = 'run'; sumRun += 1;
  const done = (d) => { sumRun -= 1; e.state = 'done'; e.gm = d && !d.error && d.header ? cut(gameModel(d)) : null; if (!e.idle) repaint(); pump(); };
  loadData('game', e.league, e.id).then(done, () => done(null));
}
/** summary(league, id, idle) -> the kept entry; asks for it when it is not there (idle: only while nothing else waits) */
function summary(league, id, idle = false) {
  const k = league + ':' + id; let e = SUM.get(k);
  if (!e) { e = { league, id, state: 'wait', idle, gm: null }; SUM.set(k, e); sumQ.push(e); queueMicrotask(pump); }
  else if (!idle && e.idle && e.state === 'wait') { e.idle = false; queueMicrotask(pump); }   // now wanted: ahead of the idle asks
  return e;
}

/** the finals of a day whose summary is read: the follows' (For you), then the best others, BOX_FINALS in all */
function finalsOf(tm, personal) {
  const rows = tm ? rowsOf(tm) : [];
  const fg = new Set(tm ? tm.followedPlayers.map((p) => /^#game\/([a-z]+)\/([A-Za-z0-9]+)/.exec(p.gameHref || '')).filter(Boolean).map((m) => m[1] + ':' + m[2]) : []);
  const mine = (r) => personal && (mineRow(r) || fg.has(gk(r)));
  const finals = rows.filter((r) => r.isFinal && !hides(r));
  const own = finals.filter(mine);
  return own.concat(finals.filter((r) => !mine(r)).sort((a, b) => finalScore(b) - finalScore(a)).slice(0, Math.max(3, BOX_FINALS - own.length)));
}
/** warm(ymd, personal): the day the scroll reaches next: its games now (idle), then its finals' summaries (idle) */
function warm(ymd, personal) {
  const e = prefetch('today', { date: ymd, feed: true });
  if (!e.data || e.data.error) return;
  finalsOf(todayModel(e.data, { league: 'all' }), personal).forEach((r) => summary(r.league, r.id, true));
}

/** the game models a day's cards need: its finals' summaries (the follows' and the best few) and, today, the upcoming
    games worth a lineup (today's and tomorrow's) */
function dayInputs(ymd, i, ref, personal) {
  const q = i === 0 ? query('today', {}) : query('today', { date: ymd, feed: true });
  if (!settled(q)) return { ready: false };
  const tm = q.data && !q.data.error ? todayModel(q.data, { league: 'all' }) : null;
  const rows = tm ? rowsOf(tm) : [];
  const followedGames = tm ? tm.followedPlayers.map((p) => /^#game\/([a-z]+)\/([A-Za-z0-9]+)/.exec(p.gameHref || '')).filter(Boolean).map((m) => m[1] + ':' + m[2]) : [];
  const fg = new Set(followedGames);
  const mine = (r) => personal && (mineRow(r) || fg.has(gk(r)));
  let ready = true; const boxes = {};
  finalsOf(tm, personal).forEach((r) => { const e = summary(r.league, r.id); if (e.state !== 'done') ready = false; else if (e.gm) boxes[gk(r)] = e.gm; });
  const lineups = [];
  if (i === 0) {
    const tq = query('today', { date: addDays(ref, 1), feed: true });
    if (!settled(tq)) ready = false;
    const tmr = tq.data && !tq.data.error ? rowsOf(todayModel(tq.data, { league: 'all' })) : [];
    const pre = rows.concat(tmr).filter((r) => r.isPre);
    pre.filter(mine).concat(pre.filter((r) => !mine(r)).sort((a, b) => bigness(b) - bigness(a))).slice(0, LINEUP_GAMES).forEach((r) => {
      const g = query('game', r.league, r.id);
      if (!settled(g)) ready = false;
      else if (g.data && !g.data.error) { const gm = gameModel(g.data); if (gm.lineup && gm.lineup.hasCourt && gm.isPre) lineups.push(Object.assign({}, gm, { row: r })); }
    });
  }
  return { ready, tm, rows, boxes, lineups, followedGames };
}

function cardsOf(ymd, i, ref, sh, personal, tiles) {
  const keep = S.view + ':' + ymd;
  if (i > 0 && S.kept[keep]) return { ready: true, cards: S.kept[keep] };
  const d = dayInputs(ymd, i, ref, personal);
  if (!d.ready || !sh.ready) return { ready: false, cards: [], tm: d.tm };
  const f = allFollows();
  const injuries = injuryUpdates(sh.injuries, ymd, { ref, pick: personal ? (r) => !!(r.team && r.team.followed) : (r) => (r.pointsPerGame || 0) >= 20 });
  const moves = load(KEY.moves, []).filter((m) => m.ymd === ymd);
  const recs = load(KEY.recruits, { log: [] });
  const commits = (recs.log || []).filter((c) => c.ymd === ymd);
  const stories = sh.stories.filter((a) => a.sortMs && ymdOf(a.sortMs) === ymd);
  const clips = sh.clips.filter((c) => c.clip && c.clip.at && c.clip.at.ymd === ymd);
  const cards = dayCards({ ymd, ref, view: S.view, rows: d.rows, boxes: d.boxes, lineups: d.lineups, stories, clips, injuries, moves, commits, follows: personal ? f : null, followedGames: d.followedGames, tiles: i === 0 ? tiles : [] })
    .filter((c) => !((c.kind === 'line' || c.kind === 'milestone') && hides(c.game)) && !(c.kind === 'story' && c.story.gameRow && hides(c.story.gameRow)));
  if (i > 0) S.kept[keep] = cards;
  return { ready: true, cards, tm: d.tm };
}

function card(c) {
  switch (c.kind) {
    case 'recap': return F.recap(c, { hidden: hides(c.game) });
    case 'line': return F.line(c);
    case 'milestone': return F.milestone(c);
    case 'lineup': return F.lineup(c);
    case 'story': return F.story(c);
    case 'clips': return F.clips(c, clipHref);
    case 'injury': return F.injury(c);
    case 'move': return F.move(c);
    case 'recruit': return F.recruit(c);
    default: return nothing;
  }
}

/* ---------- endless: the sentinel ---------- */
let io = null; let APP = null; let lastEnd = true; let lastReady = false; let lastPaused = false;
const NEAR = 3;   // the next day loads while the feed's end is within three screens (the observer's margin: 200% under the screen)
function more(seen = false) {
  if (!APP || lastEnd || lastPaused || !lastReady || document.documentElement.dataset.page !== 'foryou') return;
  const s = document.querySelector('main > section[data-tab="foryou"] .fd-sent');
  if (!s) return;
  const r = s.getBoundingClientRect();
  if (!seen && (!r.height && !r.width ? true : r.top > innerHeight * NEAR)) return;
  S.depth += 1; lastReady = false; APP.update();
}
function watchSentinel() {
  requestAnimationFrame(() => {
    const s = document.querySelector('main > section[data-tab="foryou"] .fd-sent');
    if (!s) return;
    if (!io && 'IntersectionObserver' in window) io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) more(true); }, { rootMargin: '0% 0% 200% 0%' });
    if (io && !s.dataset.watched) { io.disconnect(); io.observe(s); s.dataset.watched = '1'; }
    more();   // a short page (an empty day, a day still loading above) keeps asking while the sentinel is near
  });
}

/* m8: after this many empty days in a row the feed stops asking by itself (each day costs a scoreboard read; a stretch with
   no games, an off season, would fire dozens) and offers Show earlier days */
const EMPTY_RUN = 7;
/* M2: how many tiles today's grid held last time (kept for the visit and on this phone), so the first frame's skeleton
   holds the same room the grid will take; nothing below the grid is drawn until the grid is known */
const TILES_KEY = 'rivl:fy:tiles';

/* ---------- page ---------- */
const viewPills = (pick) => html`<div class="pills pills--lg fy-pills" role="tablist" aria-label="For you views" data-swipe>${VIEWS.map((v) => key(v.key, html`
    <button type="button" role="tab" class="pill" data-view=${v.key} aria-selected=${v.key === S.view ? 'true' : 'false'} @click=${() => pick(v.key)}>${v.label}</button>`))}</div>`;

export function view(route, app) {
  APP = app;
  if (route !== S.route) {
    S.route = route;
    const want = route.params.view === 'popular' ? 'popular' : 'foryou';
    if (want !== S.view) { S.view = want; S.depth = 0; S.resumeAt = 0; }
    /* Settings' My teams and My players (and the old addresses of those lists) open the Edit sheet on that list */
    if (['teams', 'players', 'leagues'].includes(route.params.edit)) { const t = route.params.edit; requestAnimationFrame(() => openEdit(app, t)); }
  }
  const pick = (k) => {
    if (k === S.view) return;
    S.view = k; S.depth = 0; S.resumeAt = 0;
    if (scrollY > 0) window.scrollTo({ top: 0, behavior: 'instant' });
    app.navigate(app.href('foryou', { view: k === 'foryou' ? undefined : k }), { replace: true });
  };
  const personal = S.view === 'foryou';
  const f = allFollows();
  const anyFollow = !!((f.teams || []).length || (f.players || []).length || (f.clubs || []).length);
  const ref = basketballDay();
  const H = window.HW || {};
  const start = seasonStart(H.LEAGUES || {}, (lk) => inSeason(lk));
  const { days, end } = feedDays(ref, S.depth, start);
  const sh = shared(ref);

  /* today's tiles */
  const tq = query('today', {});
  const tm = tq.data ? todayModel(tq.data, { league: 'all' }) : null;
  const followedGames = tm ? tm.followedPlayers.map((p) => /^#game\/([a-z]+)\/([A-Za-z0-9]+)/.exec(p.gameHref || '')).filter(Boolean).map((m) => m[1] + ':' + m[2]) : [];
  const grid = tm ? forYouFeed({ today: tm, follows: f, view: S.view, followedGames }) : null;
  const tileKeys = grid ? grid.cells.map((c) => gk(c.game)) : [];
  let tiles;
  if (!grid) {
    /* M2: the skeleton reserves what will come: the last known count of tiles and its link, else the most there can be */
    const known = S.tiles || load(TILES_KEY, null) || { n: MAX_TILES[S.view] || 8, more: true };
    tiles = tq.status === 'error' ? ui.card({ body: ui.empty('Games could not load') }) : html`<div class="fy-grid fy-grid--skel" aria-busy="true" aria-label="Loading">${Array.from({ length: known.n }, () => html`<span class="fy-g fy-g--skel"></span>`)}</div>${known.more ? html`<span class="fy-allg fy-allg--skel" aria-hidden="true"></span>` : nothing}`;
  } else {
    const now = { n: grid.empty ? 0 : grid.cells.length, more: !grid.empty && grid.games > grid.cells.length };
    if (!S.tiles || S.tiles.n !== now.n || S.tiles.more !== now.more) { S.tiles = now; save(TILES_KEY, now); }
    if (grid.empty) tiles = nothing;
    else tiles = html`<div class="fy-grid">${grid.cells.map((c) => key(c.key, gameTile(c)))}</div>
      ${now.more ? html`<a class="fd-more-l fy-allg" href="#today"><span>All of today's games</span>${ui.lineIcon('right', 'gly gly--s fd-chev')}</a>` : nothing}`;
  }

  /* the feed, a day at a time; nothing under the tiles until they are known (M2: no shift on the first load) */
  const blocks = []; let ready = !!grid;
  for (let i = 0; grid && i < days.length; i++) {
    const r = cardsOf(days[i], i, ref, sh, personal, tileKeys);
    if (!r.ready) { ready = false; blocks.push({ ymd: days[i], cards: null }); break; }
    blocks.push({ ymd: days[i], cards: r.cards });
  }
  const shown = feedOf(blocks.filter((b) => b.cards));
  /* m8: empty days in a row at the end (since the last Show earlier days) pause the feed */
  let run = 0;
  for (let i = shown.length - 1; i >= Math.max(1, S.resumeAt); i--) { if (shown[i].cards.length) break; run += 1; }
  const paused = ready && !end && run >= EMPTY_RUN;
  lastEnd = end; lastReady = ready; lastPaused = paused;
  /* the day the scroll reaches next is read while the browser is idle */
  if (ready && !end && !paused) warm(addDays(days[days.length - 1], -1), personal);
  const head = (ymd, i) => { if (!i) return nothing; const d = dayOf(ymd, ref); return F.dayHead(d ? d.day : ymd); };
  const startText = start ? dayOf(start, ref) : null;
  const loading = blocks.find((b) => !b.cards);
  const earlier = () => { S.resumeAt = days.length; S.depth += 1; lastPaused = false; app.update(); };
  const tail = !grid ? nothing
    : !ready ? key('sk:' + (loading ? loading.ymd : ''), F.skeletons(2))
    : end ? F.endNote(startText ? 'That is everything since the season started, ' + startText.short + '.' : 'That is everything for now.')
    : paused ? F.earlier(earlier)
    : html`<div class="fd-sk-w" aria-hidden="true"></div>`;

  let lead = nothing;
  if (personal && !anyFollow) {
    lead = html`<div class="card fy-note"><p class="fy-note-t">Follow teams and players and their games and stats come first here.</p>
      <button type="button" class="btn btn--brand fy-btn" @click=${() => search('teams')}>Find teams</button></div>`;
  }
  const row = personal && anyFollow ? F.followsRow({ items: followItems(), onAdd: () => search('teams'), onEdit: () => openEdit(app, 'teams') }) : nothing;
  watchSentinel();
  return html`<div class="fy" data-fy-view=${S.view}>
    ${ui.rootHead({ title: 'For you', cls: 'fy-head', pin: viewPills(pick) })}
    <div class="fy-body">${lead}${row}
      ${tiles}
      ${grid ? html`<div class="fd-feed" aria-label="Feed">${shown.map((b, i) => key(b.ymd, html`<section class="fd-dayb" data-day=${b.ymd}>${b.cards.length ? head(b.ymd, i) : nothing}${b.cards.map((c) => key(c.key + (c.lead ? ':lead' : ''), html`<div class="fd-w" data-kind=${c.kind} data-key=${c.key} data-mine=${c.mine ? '1' : '0'} data-lead=${c.lead ? '1' : '0'}>${card(c)}</div>`))}</section>`))}</div>
      ${tail}<span class="fd-sent" aria-hidden="true"></span>` : nothing}
    </div>
  </div>`;
}
