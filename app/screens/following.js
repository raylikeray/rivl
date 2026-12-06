/* Following tab (#following), round 5 stream H, round 6 AD: Sofascore's Favorites. The blue band with Search and
   Settings, then the tab row Games, Teams, Leagues, Players (swipe between them: core/swipe.js, as every in-page tab row), then the league
   pills (All, NBA, WNBA, NCAAM, NCAAW; Unrivaled under WNBA) that filter the tab in view.
     Games:   the story circles, then one list of the followed teams' games by day, this season, past above and coming
              below; it opens at today (else the next day with a game) and a floating Today pill brings it back.
     Teams:   the followed teams in a two-column grid (filled star unfollows), the Add cell (Search on Teams), then
              Trending teams with outlined stars (best records; AP Top 25 for college). Edit moves a team earlier or later.
     Players: the same with round photos; Trending players are the points leaders.
     Leagues: the followed leagues, Add, then All leagues with stars (core/follows.js followedLeagues).
   Stories and injuries about follows live on the For you tab.
   Model: models/following.js. Data: RV.today(), RV.team() per followed team (its season schedule), RV.standings() and
   RV.leaders() for the Popular lists, the story circles. Writes go through core/follows.js. */
import { html, key, nothing } from '../core/html.js';
import { query } from '../core/data.js';
import * as ui from '../ui/components/index.js';
import * as follows from '../core/follows.js';
import { following as followingModel, moved } from '../models/following.js';
import { storyCircles } from '../models/watch.js';
import { openStory } from './watch.js';
import { TABS as BAR_TABS } from '../core/router.js';
import { holdBar } from '../core/barshrink.js';
import { installReveal, holdReveal } from '../core/reveal.js';

installReveal();   // round 5 X: the header (band, tabs, pills) hides on the way down and comes back on any scroll up

export const title = 'Following';

/* round 6 AD: Sofascore's Favorites order (Events, Teams, Competitions, Athletes). News left: stories about follows are
   on the For you tab (#foryou), and #following/news goes there. */
const TABS = [{ key: 'games', label: 'Games' }, { key: 'teams', label: 'Teams' }, { key: 'leagues', label: 'Leagues' }, { key: 'players', label: 'Players' }];
const MAX_TEAMS = 16;   // schedules asked for at most (each is one cached team answer)
/* kept while the app is open: the tab, the pill, the grid in Edit, whether the Games list still has to open at today,
   and the Today pill (shown, and which way today lies) */
const S = { lastRoute: null, tab: 'games', league: 'all', edit: null, anchor: true, hold: false, at: 0, pill: { show: false, up: true } };
const allFollows = () => (window.RV && window.RV.follows ? window.RV.follows.all() : { teams: [], players: [], clubs: [] });
const V = 'main > section:not([hidden]) ';
let APP = null;

/* one model per set of answers (the screen repaints often; the model is pure) */
let memo = { sig: null, model: null };
const known = {};   // teams seen in a Popular list: one followed from there is named in the grid before its answer loads
function modelOf(input) {
  input.known = known;
  const sig = [input.today, input.clubs, Object.keys(known).length, JSON.stringify(input.follows), input.leagues.join(), S.league,
    ...Object.values(input.schedules), ...Object.values(input.standings), ...Object.values(input.leaders)];
  if (!memo.sig || memo.sig.length !== sig.length || sig.some((x, i) => x !== memo.sig[i])) memo = { sig, model: followingModel(input, { league: S.league }) };
  return memo.model;
}

/* ---------- story circles (video only), at the top of Games ---------- */
function readSeen() { try { return JSON.parse(localStorage.getItem('hw:v5:storyseen') || '{}') || {}; } catch (e) { return {}; } }
function teamNames() {
  const o = {};
  follows.players().forEach((p) => { if (p && p.lk && p.teamId && p.team) o[p.lk + ':' + p.teamId] = p.team; });
  return o;
}
function circleRow(app, league = 'all') {
  const st = query('stories').data; const w = query('watch').data;
  const every = st || w ? storyCircles(st || {}, { watch: w, seen: readSeen(), teamNames: teamNames() }).circles : [];
  const circles = league === 'all' ? every : every.filter((c) => (c.league === 'unrivaled' ? 'wnba' : c.league) === league);
  if (!circles.length) return nothing;
  return html`<div class="fw-circles">${ui.strip(circles.map((c, i) => key(c.key, ui.storyCircle({ name: c.kind === 'player' ? c.short.split(' ').slice(-1)[0] : c.short, unseen: c.unseen,
    onOpen: () => openStory(circles, i, { app }),
    player: c.kind === 'player' ? { name: { full: c.label, short: c.short }, photo: c.image } : null,
    team: { logo: c.image, color: c.color }, mark: c.kind === 'league' ? ui.leagueMark(c.league, 'band') : null }))), 'Story circles')}</div>`;
}

/* ---------- Games: open at today, and the Today pill ---------- */
function dayEl(m) { return m && m.games.anchor ? document.querySelector(V + `.fw-day[data-day="${m.games.anchor}"]`) : null; }
/* where the header ends on screen (round 5 X: the whole header sticks, and is out of view while hidden) */
function barBottom() { const b = document.querySelector(V + '.fw-head'); return b ? Math.max(0, b.getBoundingClientRect().bottom) : 0; }
const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return true; } };
function toToday(m, smooth) {
  const el = dayEl(m); if (!el) return false;
  const y = el.getBoundingClientRect().top + scrollY - barBottom();
  holdBar();   // round 5 K: the page's own jump leaves the bottom bar as it is
  holdReveal(smooth ? 1200 : 300);   // round 5 X: and the header
  window.scrollTo({ top: Math.max(0, y), behavior: smooth && !reduced() ? 'smooth' : 'instant' });
  return true;
}
let lastModel = null;
function checkPill() {
  const m = lastModel;
  const on = document.documentElement.dataset.page === 'following' && S.tab === 'games' && m && !m.empty;
  let show = false, up = true;
  if (on) {
    const el = dayEl(m);
    if (el) { const r = el.getBoundingClientRect(); const top = barBottom(); const h = r.top < top - 8 ? 'above' : r.top > innerHeight - 40 ? 'below' : null; show = !!h; up = h === 'above'; }
  }
  if (show !== S.pill.show || up !== S.pill.up) { S.pill = { show, up }; if (APP) APP.update(); }
}
let wired = false;
function wire() {
  if (wired) return; wired = true;
  let ticking = false;
  window.addEventListener('scroll', () => { if (ticking) return; ticking = true; requestAnimationFrame(() => { ticking = false; checkPill(); }); }, { passive: true });
  /* the list stays opened at today while what sits above it loads (the story circles), until the person scrolls */
  const letGo = () => { S.hold = false; };
  ['touchstart', 'wheel', 'keydown', 'pointerdown'].forEach((t) => window.addEventListener(t, letGo, { passive: true, capture: true }));
}
/* after a paint: open the list at today once its games are in (and again after a pill or a tab pick) */
function afterPaint(m) {
  requestAnimationFrame(() => setTimeout(() => {
    if (document.documentElement.dataset.page !== 'following' || S.tab !== 'games') return;
    /* held: still where it was put (content that loaded above pushed today down), so it is put back; a scroll since lets go */
    if (S.hold && Math.abs(scrollY - S.at) > 2) S.hold = false;
    if ((S.anchor || S.hold) && !m.games.loading && toToday(m, false)) { S.anchor = false; S.hold = true; S.at = scrollY; }
    checkPill();
  }, 0));
}

/* ---------- grids: unfollow, reorder ---------- */
function unfollow(kind, it) {
  if (kind === 'team') { if (it.kind === 'club') follows.toggleClub(it.id); else follows.toggleTeam(it.league, it.id); }
  else if (kind === 'player') follows.togglePlayer({ lk: it.league, id: it.id });
  else follows.toggleLeague(it.key);
}
/* teams are kept per league and players in one list per league (core/follows.js): a tile moves past its neighbours of
   the same league; clubs and leagues keep their order */
function sameLeague(items, it) { return items.filter((x) => x.league === it.league && x.kind !== 'club'); }
function canMove(items, it, by) {
  if (it.kind === 'club') return false;
  const same = sameLeague(items, it); const i = same.findIndex((x) => x.key === it.key);
  return i + by >= 0 && i + by < same.length;
}
function move(kind, items, it, by) {
  if (!canMove(items, it, by)) return;
  const ids = moved(sameLeague(items, it).map((x) => x.id), it.id, by);
  if (kind === 'team') follows.reorderTeams(it.league, ids); else follows.reorderPlayers(it.league, ids);
}
const search = (chip) => import('./search.js').then((s) => s.openSearch({ chip })).catch((err) => console.error('[rivl] search did not open:', err));

function gridTab(app, kind, part, { title: t, add, popular, popularTitle }) {
  const items = part.items;
  const movable = kind !== 'league' && items.filter((x) => x.kind !== 'club').length > 1;
  const editing = S.edit === kind && movable;
  const cells = [
    ...items.map((it) => key(it.key, ui.favTile({ kind, item: it, onStar: () => unfollow(kind, it),
      edit: editing && it.kind !== 'club' ? { canMove: (by) => canMove(items, it, by), onMove: (by) => move(kind, items, it, by) } : null }))),
    key('add', ui.addTile({ aria: add.aria, onClick: () => search(add.chip) })),
  ];
  return html`${ui.followingSection(t, movable ? { action: { label: editing ? 'Done' : 'Edit', onClick: () => { S.edit = editing ? null : kind; app.update(); } } } : {})}
    ${ui.favGrid(cells, t)}
    ${popular.length ? html`${ui.followingSection(popularTitle)}
      <section class="card fw-pop" aria-label=${popularTitle}>${popular.map((it) => key(it.key, ui.favRow({ kind, item: it, on: !!it.on, onStar: it.onStar })))}</section>` : nothing}`;
}

function gamesTab(app, m) {
  const f = allFollows();
  if (!(f.teams || []).length) {
    return html`${circleRow(app, m.league)}${ui.card({ body: html`<p class="fw-note">Follow a team and its games of the season show here, by day.</p>
      <div class="fw-none-b"><button type="button" class="fw-btn" @click=${() => search('teams')}>Find teams</button></div>` })}`;
  }
  const days = m.games.days;
  const body = days.length ? ui.fwDays({ days })
    : m.games.loading ? ui.card({ body: ui.skeleton('list', 4) })
    : ui.card({ body: html`<p class="fw-note">${m.league === 'all' ? 'No games on the schedules of your teams this season.' : 'No games of your teams in this league.'}</p>` });
  return html`${circleRow(app, m.league)}${body}
    <div class="fw-today-w" ?hidden=${!S.pill.show}>${ui.followTodayPill({ up: S.pill.up, onClick: () => { toToday(m, true); } })}</div>`;
}

export function view(route, app) {
  APP = app; wire();
  /* round 5 K: #following/<tab> (and the old #news, #news/foryou) opens that tab */
  if (route !== S.lastRoute) {
    S.lastRoute = route;
    if (TABS.some((t) => t.key === route.params.tab)) S.tab = route.params.tab;
    /* round 6 AD: the old News tab (#following/news, #news, #news/foryou) opens For you once that tab is on the bar */
    if (route.params.tab === 'news' && BAR_TABS.includes('foryou')) { queueMicrotask(() => app.navigate('#foryou', { replace: true })); }
  }
  const f = allFollows();
  const lfol = follows.followedLeagues();
  const tq = query('today', {});
  const uq = (f.clubs || []).length ? query('unrivaled') : null;
  /* each followed team's season (the Games list, and the name of a team that does not play today) */
  const schedules = {};
  (f.teams || []).slice(0, MAX_TEAMS).forEach((t) => { const q = query('team', t.league, t.id); if (q.data) schedules[t.league + ':' + t.id] = q.data; });
  /* the Popular lists, only on their tab and only for the leagues in view */
  const standings = {}, leaders = {};
  const lks = ['nba', 'wnba', 'ncaam', 'ncaaw'].filter((lk) => S.league === 'all' || lk === S.league);
  if (S.tab === 'teams') lks.forEach((lk) => { const q = query('standings', lk); if (q.data) standings[lk] = q.data; });
  if (S.tab === 'players') lks.forEach((lk) => { const q = query('leaders', lk); if (q.data) leaders[lk] = q.data; });
  const m = modelOf({ today: tq.data || null, follows: f, leagues: lfol, clubs: uq && uq.data ? uq.data.clubs || null : null, schedules, standings, leaders });
  lastModel = m;
  m.teams.popular.forEach((it) => { if (!known[it.key]) known[it.key] = it.team; });

  const top = ui.topBand({ title: 'Following' });   // round 5 K: Sofascore's band
  /* a new tab starts at its top; Games opens at today again */
  const pick = (k) => {
    if (k === S.tab) return; S.tab = k; S.edit = null; S.hold = false; S.pill = { show: false, up: true };
    if (k === 'games') S.anchor = true;
    else if (scrollY > 0) { holdReveal(300); window.scrollTo({ top: 0, behavior: 'instant' }); }
    app.update();
  };
  const pills = ui.leaguePills(m.pills, m.league, (k) => { S.league = k; S.anchor = true; app.update(); });

  let body;
  if (S.tab === 'teams') {
    body = gridTab(app, 'team', m.teams, { title: 'My teams', add: { chip: 'teams', aria: 'Add teams' }, popularTitle: 'Trending teams',
      popular: m.teams.popular.map((it) => Object.assign({}, it, { onStar: () => follows.toggleTeam(it.league, it.id) })) });
  } else if (S.tab === 'players') {
    body = gridTab(app, 'player', m.players, { title: 'My players', add: { chip: 'players', aria: 'Add players' }, popularTitle: 'Trending players',
      popular: m.players.popular.map((it) => Object.assign({}, it, { onStar: () => follows.togglePlayer(it.snap) })) });
  } else if (S.tab === 'leagues') {
    body = gridTab(app, 'league', m.leagues, { title: 'My leagues', add: { chip: 'leagues', aria: 'Add leagues' }, popularTitle: 'Trending leagues',
      popular: m.leagues.all.map((it) => Object.assign({}, it, { on: it.followed, onStar: () => follows.toggleLeague(it.key) })) });
  } else {
    body = gamesTab(app, m);
    afterPaint(m);
  }
  return html`<div class="fw" data-fw-tab=${S.tab}><div class="fw-head" data-reveal>${top}
    <div class="fw-bar">${ui.bandTabs(TABS, S.tab, { onPick: pick, label: 'Following sections' })}</div>
    <div class="fw-pills">${pills}</div></div>
    <div class="fw-body">${body}</div>
  </div>`;
}
