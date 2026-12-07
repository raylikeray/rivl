/* Hash router and screen host.

   Routes keep the old app's grammar, so bookmarks, shared links, push links and the manifest shortcuts keep working:
     #today  (also '', #home, #scores, #daily, #daily/<x>)       Today tab root
     #nba | #wnba | #ncaam | #ncaaw  and  #today/<lk>            Today with that league pill
     #league/<lk>[/<section>]  #leagues[/<section>]              round 11: the Leagues tab root (the league from the address, else
                                                                  the strip's shared choice, prefs.league); section: standings,
                                                                  stats, injuries, news, bracket, recruits
     #stats  #stats/<lk>  #stats/<news|injuries|standings|recruits|leaders>  #standings  #record[/<lk>]
                                                                  moved to the Leagues tab (#leagues, #league/<lk>/<section>)
     #foryou[/<view>]                                             For you tab root; view: popular (teams, players, games, leagues: moved)
     #following[/<tab>]                                           round 11: the Following tab is gone; moved to For you's views
     #watch                                                       Watch tab root
     #search                                                      Search as a page (in the app it opens as a sheet)
     #game/<lk>/<id>[/p/<pid>|/<section>]                         child pages: they belong to the tab they were opened from
     #team/<lk>/<id>[/<section>]
     #player/<lk>/<id>[/<section>]
     #recruit/<boys|girls>/<year>/<slug>
     #unr  #unr/<club|game|player>/<id>                           Unrivaled
     #settings[/<cat>]
     #compare/<lk>/<id>[/<id2> | /<lk2>:<id2>]  #compare/<id>[/<id2>]  Player compare (round 5, stream Q)
     #compare-teams/<lk>/<id1>/<id2>                              Team compare (round 6, stream AC)
     #league/<nba|wnba|ncaam|ncaaw>[/<section>]  #league/<lk>/stats/<stat> (a full leader list)  #league/unrivaled (the hub)  #bracket/<nba|nbacup|ncaam|ncaaw>[/<season>]
     #league/<lk>/stats/<stat> (a full leader list, a child page under Games)  #league/unrivaled (the hub)  #bracket/<nba|nbacup|ncaam|ncaaw>[/<season>]
     #teams #players (the old app's pickers: Search)  #watch/<clip> (Watch)
   Anything else lands on Today.

     #news #news/<section>  (old)                                 moved: Following's News tab, Stats' News, Injuries, Recruits
   Behaviour: the four tab roots stay alive in the DOM (hidden when not shown), so a tab keeps its place, images and
   state. Child pages draw into one child slot. Scroll is restored per tab root and per history entry (Back lands where you
   were). Tapping the active tab at its root scrolls to the top and dispatches `rivl:retap`; at a child page it goes to the
   tab root. Tapping another tab returns to where you left that tab. back() uses history.back() only when the previous
   entry is ours; otherwise it goes to the tab root. */

import { fitWords, fitSelected } from '../ui/fit.js';
import { render } from './html.js';
import { swap } from './transition.js';
import * as data from './data.js';

/* Round 4: Games, Stats, Following, Watch, News. Search left the bar: it opens as a sheet over the page (screens/search.js
   openSearch) and #search stays an address of its own, a child page. */
/* Round 11 (Ray, Dec 7): Games, Leagues, For you, Watch. The GAMES / LEAGUES switch is gone: the LEAGUES side is its own
   tab (screens/leagues.js), on the league picked in the top strip (prefs.league, shared with Games). The Following tab is
   gone: followed teams, players, games and leagues are For you's views (screens/foryou.js), and its addresses move there. */
export const TABS = ['today', 'leagues', 'foryou', 'watch'];
export const CHILDREN = ['game', 'team', 'player', 'recruit', 'unrivaled', 'article', 'settings', 'search', 'compare', 'league', 'bracket', 'compareTeams'];
const LEAGUES = ['nba', 'wnba', 'ncaam', 'ncaaw', 'unrivaled'];
/* round 5 K: the old News addresses and where each now lives (Following's News tab; Stats' News, Injuries, Recruits) */
const LG = (section, league) => ['leagues', { league, section }];
const NEWS_HOME = { '': ['foryou', {}], foryou: ['foryou', {}], latest: LG('news'),
  injuries: LG('injuries'), recruiting: LG('recruits') };
const STATS_VIEWS = ['leaders', 'news', 'injuries', 'recruits', 'standings'];   // the old #stats/<view> addresses
/* round 6 AA: the LEAGUES side's sections (Ray: no Overview, no Games, the Games side has them); old names map in */
export const LEAGUE_SECTIONS = ['standings', 'stats', 'injuries', 'news', 'bracket', 'recruits'];
const SECTION_ALIAS = { leaders: 'stats', media: 'news', table: 'standings' };
const sectionOf = (x) => { const k = SECTION_ALIAS[x] || x; return LEAGUE_SECTIONS.includes(k) ? k : undefined; };
const leaguesSide = (league, section) => R('leagues', { league, section: sectionOf(section) });
const moved = (r) => Object.assign(r, { moved: true });
const FOLLOW_TABS = ['games', 'teams', 'players', 'leagues', 'news'];
/* round 11: For you's views (screens/foryou.js): the feed (no word) and Popular. Round 11 F: the Following lists left
   the pills (the follows row and the Edit sheet hold them); their old view words still open For you */
export const FORYOU_VIEWS = ['popular'];
const OLD_VIEWS = ['teams', 'players', 'games', 'leagues'];
const EDITS = ['teams', 'players', 'leagues'];

/* ---------- grammar ---------- */

const R = (name, params) => ({ name, tab: TABS.includes(name), params: params || {} });

export function parse(hash) {
  const h = decodeURIComponent(String(hash || '').replace(/^#/, '')).replace(/\/+$/, '');
  let m;
  if (h === '' || h === 'home' || h === 'scores' || h === 'today' || /^daily(\/[a-z]+)?$/.test(h)) return R('today');
  if (LEAGUES.includes(h)) return R('today', { league: h });
  if ((m = h.match(/^today\/([a-z]+)$/)) && LEAGUES.includes(m[1])) return R('today', { league: m[1] });
  /* round 11: the Leagues tab is back as a tab of its own; the old Stats addresses open it (rewritten in place) */
  if (h === 'stats') return moved(leaguesSide());
  if (h === 'leagues') return leaguesSide();
  if ((m = h.match(/^leagues\/([a-z]+)$/)) && sectionOf(m[1])) return leaguesSide(undefined, m[1]);
  if ((m = h.match(/^stats\/([a-z]+)$/)) && LEAGUES.includes(m[1])) return moved(m[1] === 'unrivaled' ? R('unrivaled') : leaguesSide(m[1], 'stats'));
  if ((m = h.match(/^stats\/([a-z]+)\/([a-zA-Z]+)$/)) && LEAGUES.includes(m[1])) return moved(m[1] === 'unrivaled' ? R('unrivaled') : R('league', { league: m[1], section: 'stats', cat: m[2] }));   // a full leader list
  if (h === 'standings') return moved(leaguesSide(undefined, 'standings'));
  if ((m = h.match(/^record(?:\/([a-z]+))?$/))) return m[1] && LEAGUES.includes(m[1]) ? moved(m[1] === 'unrivaled' ? R('unrivaled') : leaguesSide(m[1], 'standings')) : moved(leaguesSide(undefined, 'standings'));
  if ((m = h.match(/^news(?:\/([a-z]+))?$/))) { const to = NEWS_HOME[m[1] || ''] || NEWS_HOME['']; return Object.assign(R(to[0], to[1]), { moved: true }); }
  if ((m = h.match(/^stats\/([a-z]+)$/)) && STATS_VIEWS.includes(m[1])) return moved(leaguesSide(undefined, m[1]));
  /* round 11: no Following tab; #following and #following/<tab> open the same list on For you (rewritten in place) */
  if (h === 'following/news') return moved(R('foryou'));   // round 6: stories about follows live on For you
  /* round 11 F (Ray): no Following pill either; For you opens on the feed with the follows row at the top. The old
     lists' addresses open #foryou; My teams, My players and My leagues open the Edit sheet on that list (params.edit) */
  if (h === 'following') return moved(R('foryou'));
  if ((m = h.match(/^following\/([a-z]+)$/)) && FOLLOW_TABS.includes(m[1])) return moved(R('foryou', EDITS.includes(m[1]) ? { edit: m[1] } : {}));
  if ((m = h.match(/^foryou\/([a-z]+)$/)) && OLD_VIEWS.includes(m[1])) return moved(R('foryou', EDITS.includes(m[1]) ? { edit: m[1] } : {}));
  if ((m = h.match(/^foryou\/([a-z]+)$/)) && FORYOU_VIEWS.includes(m[1])) return R('foryou', { view: m[1] });
  if ((m = h.match(/^article\/([a-z]+)\/([A-Za-z0-9-]+)$/))) return R('article', { league: m[1], id: m[2] });
  if (h === 'watch') return R('watch');
  if (h === 'foryou') return R('foryou');
  if (h === 'search') return R('search');
  if ((m = h.match(/^game\/([a-z]+)\/([A-Za-z0-9]+)(?:\/p\/(\d+)|\/([a-z0-9-]+))?$/))) return R('game', { league: m[1], id: m[2], player: m[3], section: m[4] });
  if ((m = h.match(/^(team|player)\/([a-z]+)\/([A-Za-z0-9]+)(?:\/([a-z]+))?$/))) return R(m[1], { league: m[2], id: m[3], section: m[4] });
  if ((m = h.match(/^recruit\/(boys|girls)\/(\d{4})\/([a-z0-9-]+)$/))) return R('recruit', { gender: m[1], year: m[2], slug: m[3] });
  if (h === 'unr') return R('unrivaled');
  if ((m = h.match(/^unr\/(club|game|player)\/([a-z0-9-]+)$/))) return R('unrivaled', { kind: m[1], id: m[2] });
  if ((m = h.match(/^settings(?:\/([a-z]+))?$/))) return R('settings', { cat: m[1] });
  if ((m = h.match(/^compare-teams\/([a-z]+)\/([A-Za-z0-9]+)\/([A-Za-z0-9]+)$/)) && LEAGUES.includes(m[1])) return R('compareTeams', { league: m[1], id: m[2], id2: m[3] });   // round 6, stream AC
  if ((m = h.match(/^compare\/([a-z]+)\/(\d+)(?:\/(?:([a-z]+):)?(\d+))?$/)) && LEAGUES.includes(m[1]) && m[1] !== 'unrivaled') return R('compare', { league: m[1], id: m[2], league2: m[3] && LEAGUES.includes(m[3]) ? m[3] : undefined, id2: m[4] });
  if ((m = h.match(/^compare\/(\d+)(?:\/(\d+))?$/))) return R('compare', { id: m[1], id2: m[2] });
  /* round 5, stream U: league pages and brackets (Unrivaled's league page is its hub) */
  if (h === 'league/unrivaled') return R('unrivaled');
  /* round 6 AA: a full leader list stays a child page; a league with a section is the LEAGUES side; its Games section is the GAMES side */
  if ((m = h.match(/^league\/(nba|wnba|ncaam|ncaaw)\/stats\/([a-zA-Z]+)$/))) return R('league', { league: m[1], section: 'stats', cat: m[2] });
  if ((m = h.match(/^league\/(nba|wnba|ncaam|ncaaw)\/games$/))) return moved(R('today', { league: m[1] }));   // its games are on Games
  if ((m = h.match(/^league\/(nba|wnba|ncaam|ncaaw)(?:\/([a-z]+))?$/))) { const r = leaguesSide(m[1], m[2]); return m[2] && r.params.section !== m[2] ? moved(r) : r; }   // an old name (overview, media) is rewritten
  if ((m = h.match(/^bracket\/(nba|nbacup|ncaam|ncaaw)(?:\/(\d{4}))?$/))) return R('bracket', { event: m[1], season: m[2] });
  /* the old app's other addresses (bookmarks, shared links, the design switch carrying the hash across): its team and
     player pickers are Search here, a clip address is Watch, a venue page has no screen of its own (Games) */
  if (h === 'teams' || h === 'players') return R('search');
  if ((m = h.match(/^watch\/(.+)$/))) return R('watch', { clip: m[1] });   // round 6 AD: Watch at that clip
  return R('today');
}

const clean = (parts) => parts.filter((x) => x != null && x !== '').join('/');

/** The tab a page belongs to when it is opened straight from an address (a shared link, a typed address, a reload with
    no history): a tab root is its own tab; an article belongs to News, a recruit to Stats (Recruits), everything else
    (games, teams, players, Unrivaled, Settings) to Games. A page opened by a tap inside the app belongs to the tab it was
    opened from, as in FotMob, and stays lit as that tab. */
export function ownerTab(route) {
  if (!route) return 'today';
  if (route.tab) return route.name;
  if (route.name === 'league' || route.name === 'bracket' || route.name === 'recruit') return 'leagues';   // round 11: full leader lists, brackets, recruits
  return 'today';
}

/** href(route) or href(name, params): the canonical hash for a route. */
export function href(route, params) {
  if (typeof route === 'string') route = { name: route, params: params || {} };
  const p = route.params || {};
  switch (route.name) {
    case 'today':
      if (p.view === 'leagues') return href('leagues', p);   // round 6 AA's LEAGUES side: the Leagues tab now
      return '#' + (p.league ? p.league : 'today');
    case 'leagues': return p.league && p.league !== 'all' ? '#' + clean(['league', p.league, sectionOf(p.section)]) : '#' + clean(['leagues', sectionOf(p.section)]);
    case 'stats': return '#leagues';   // the old Stats tab
    case 'article': return '#' + clean(['article', p.league, p.id]);
    case 'watch': return '#' + clean(['watch', p.clip]);
    case 'foryou': return '#' + clean(['foryou', FORYOU_VIEWS.includes(p.view) ? p.view : null]);
    case 'following': return '#foryou';   // round 11: Following's lists live on For you (the follows row and the Edit sheet)
    case 'search': return '#search';
    case 'game': return '#' + clean(['game', p.league, p.id, p.player ? 'p/' + p.player : p.section]);
    case 'team': case 'player': return '#' + clean([route.name, p.league, p.id, p.section]);
    case 'recruit': return '#' + clean(['recruit', p.gender, p.year, p.slug]);
    case 'unrivaled': return '#' + clean(['unr', p.kind, p.id]);
    case 'settings': return '#' + clean(['settings', p.cat]);
    case 'compare': return '#' + clean(['compare', p.league, p.id, p.id2 ? (p.league2 && p.league2 !== p.league ? p.league2 + ':' : '') + p.id2 : null]);
    case 'league': return p.league === 'unrivaled' ? '#unr' : '#' + clean(['league', p.league, p.cat ? 'stats' : sectionOf(p.section), p.cat]);
    case 'bracket': return '#' + clean(['bracket', p.event, p.season]);
    case 'compareTeams': return '#' + clean(['compare-teams', p.league, p.id, p.id2]);   // round 6, stream AC
    default: return '#today';
  }
}

/** The same page (ignoring the section), for telling a section change from a new page. */
const pageKey = (r) => r.name + '|' + JSON.stringify({ ...r.params, section: undefined, player: undefined, cat: r.params.cat ? 1 : undefined });   // a full list's category tabs swap in place

/* ---------- the host ---------- */

const st = {
  started: false,
  route: null,
  tab: 'today',
  n: 0,
  curN: 0,
  seq: 0,
  tabLast: {},
  scroll: new Map(),
  screens: {},
  loaders: {},
  roots: {},
  child: null,
  bar: null,
  painted: null,     // {container, name, route}
};

const SCROLL_KEY = 'rivl:app:scroll';
function loadScroll() {
  try { const o = JSON.parse(sessionStorage.getItem(SCROLL_KEY) || '{}'); Object.entries(o).forEach(([k, v]) => st.scroll.set(k, v)); } catch (e) { /* none */ }
}
function saveScroll() {
  try { sessionStorage.setItem(SCROLL_KEY, JSON.stringify(Object.fromEntries([...st.scroll].slice(-60)))); } catch (e) { /* full */ }
}
/* a tab root keeps one place per tab (a tab returns to where you left it); a full list opened from it (See all,
   #stats/<lk>/<stat>) and every child page keep theirs per history entry, so Back lands exactly where you were */
const scrollKey = (route, n) => (route.tab && !route.params.cat ? 'tab:' + route.name : 'entry:' + n);

function ensureScreen(name) {
  if (st.screens[name]) return Promise.resolve(st.screens[name]);
  const load = st.loaders[name];
  if (!load) return Promise.reject(new Error('no screen for ' + name));
  return load().then((mod) => { st.screens[name] = mod; return mod; });
}

/* the object every screen view gets as its second argument */
export const app = {
  get route() { return st.route; },
  get tab() { return st.tab; },
  href,
  navigate,
  back,
  update: () => repaint(),
  /** merge into the current history entry's state (search keeps its typed query here) */
  setState(patch) { try { history.replaceState({ ...(history.state || {}), ...patch }, ''); } catch (e) { /* ignore */ } },
  getState: (k) => (history.state || {})[k],
};

function paint(container, route) {
  const mod = st.screens[route.name];
  let out;
  data.beginRender();
  try {
    out = mod.view(route, app);
  } catch (e) {
    console.error('[rivl] screen ' + route.name + ' failed:', e);
    out = null;
  } finally {
    data.endRender();
  }
  render(out, container);
  fitWords(container);
  fitSelected(container);
  st.painted = { container, route };
  const t = typeof mod.title === 'function' ? mod.title(route, app) : mod.title;
  document.title = t ? t + ' · RIVL' : 'RIVL';
}

let fitTimer = 0;
window.addEventListener('resize', () => { clearTimeout(fitTimer); fitTimer = setTimeout(() => { const p = st.painted; if (p && !p.container.hidden) fitWords(p.container); }, 100); });

function repaint() {
  const p = st.painted;
  if (p && st.route && p.route === st.route && !p.container.hidden) paint(p.container, p.route);
}

function setBar(tab) {
  if (!st.bar) return;
  st.bar.querySelectorAll('[data-tab]').forEach((a) => {
    if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

function apply(route, tab, dir) {
  // the latest navigation wins: an older transition's late update draws the current route
  route = st.route; tab = st.tab;
  const isRoot = route.tab;
  for (const t of TABS) st.roots[t].hidden = !(isRoot && t === tab);
  st.child.hidden = isRoot;
  const container = isRoot ? st.roots[tab] : st.child;
  document.documentElement.dataset.page = route.name;
  paint(container, route);
  setBar(tab);
  if (dir === 'swap') return;
  const k = scrollKey(route, st.n);
  const y = dir === 'pop' || dir === 'none' || k.startsWith('tab:') ? st.scroll.get(k) || 0 : 0;
  window.scrollTo(0, y);
  if (!isRoot && dir !== 'none') { try { container.focus({ preventScroll: true }); } catch (e) { /* old browser */ } }
}

async function go(route, dir, uaAnimated) {
  const my = ++st.seq;
  /* an old News address: the address becomes the new home's, in place (no new history entry) */
  if (route.moved) { try { history.replaceState(history.state, '', href(route)); } catch (e) { /* ignore */ } }
  if (layers.length) closeLayers();
  const prev = st.route;
  const prevKey = prev ? scrollKey(prev, st.curN) : null;
  if (prev) { st.scroll.set(prevKey, window.scrollY); saveScroll(); }
  const hs = history.state || {};
  const tab = route.tab ? route.name : hs.tab && TABS.includes(hs.tab) ? hs.tab : st.tab;
  if (!route.tab && hs.tab !== tab) app.setState({ tab });
  try { await ensureScreen(route.name); } catch (e) { console.error('[rivl] could not load screen ' + route.name + ':', e); return; }
  if (my !== st.seq) return;
  let type;
  if (!prev) type = 'none';
  else if (prev.tab && route.tab) type = prev.name === route.name ? 'swap' : 'tab';
  else if (pageKey(prev) === pageKey(route)) type = 'swap';
  else if (st.tab !== tab) type = 'tab';
  /* round 12 Q2: Search opens and closes as Sofascore's does: the band stays, the page under it cross-fades (no slide) */
  else if (prev.name === 'search' || route.name === 'search') type = 'fade';
  else type = dir === 'pop' ? 'pop' : 'push';
  // a full list and the tab root it was opened from share the tab's section, but each has its own place
  const ownPlace = type === 'swap' && prev && prevKey !== scrollKey(route, st.n);
  const moveDir = type === 'swap' && !ownPlace ? 'swap' : type === 'none' ? 'none' : dir;
  st.route = route;
  st.tab = tab;
  st.curN = st.n;
  st.tabLast[tab] = location.hash || '#' + tab;
  await swap(type, () => apply(route, tab, moveDir), { uaAnimated });
  if (my === st.seq) document.dispatchEvent(new CustomEvent('rivl:route', { detail: { route, type } }));
}

function onPop(e) {
  const hs = history.state;
  if (skipPops > 0) {
    // the pop of an overlay that closed itself: the page under it is already showing
    skipPops -= 1;
    if (hs && typeof hs.n === 'number') st.n = hs.n;
    const q = afterPop; afterPop = [];
    q.forEach((fn) => fn());
    return;
  }
  if (layers.length) {
    // Back with an overlay open: close it (and any opened over it) and stay on the page
    closeLayers(hs && hs.ov);
    if (hs && typeof hs.n === 'number') st.n = hs.n;
    if (st.route && href(parse(location.hash)) === href(st.route)) return;
  } else if (hs && hs.ov) {
    // Forward into the entry of an overlay that has closed: nothing to show there, step back over it
    skipPops += 1;
    history.back();
    return;
  }
  let dir = 'push';
  if (hs && typeof hs.n === 'number') { dir = hs.n < st.n ? 'pop' : 'push'; st.n = hs.n; }
  else {
    // an address typed or set with location.hash: a new entry
    st.n += 1;
    const r = parse(location.hash);
    app.setState({ n: st.n, tab: r.tab ? undefined : ownerTab(r) });
  }
  go(parse(location.hash), dir, !!(e && e.hasUAVisualTransition));
}

/* ---------- layers (sheets and the story viewer) ----------
   Every overlay owns one history entry at the same address, pushed when it opens. Back (the browser's, Android's, an
   iOS swipe) pops that entry and closes the overlay and nothing else. Closing it in the page (X, Done, Escape, the
   backdrop, a swipe down) pops the entry with history.back(). A navigation while an overlay is open closes it and
   takes over its entry, so Back from the new page lands on the page under the overlay. Any route change closes every
   overlay: none outlives its page. */
const layers = [];   // [{id, close}] newest last; close() tears the overlay down without touching history
let layerSeq = 0;
let skipPops = 0;    // pops we caused ourselves (closing an overlay in the page)
let afterPop = [];   // navigations asked for while such a pop was on its way

function closeLayers(keepId) {
  while (layers.length && layers[layers.length - 1].id !== keepId) {
    const l = layers.pop();
    try { l.close(); } catch (e) { console.error('[rivl] overlay close failed:', e); }
  }
}

/** openLayer(close) -> {release()}: register an overlay that is opening. close() is called when Back or a route change
    closes it (tear down only). Call release() when the overlay closes itself; it pops the overlay's history entry. */
export function openLayer(close) {
  const id = ++layerSeq;
  st.n += 1;
  try { history.pushState({ ...(history.state || {}), n: st.n, ov: id }, '', location.href); } catch (e) { /* no history: Back leaves the page */ }
  layers.push({ id, close });
  return {
    id,
    release() {
      const i = layers.findIndex((l) => l.id === id);
      if (i < 0) return;
      layers.splice(i, 1);
      if ((history.state || {}).ov === id) { skipPops += 1; history.back(); }
    },
  };
}
export const openLayers = () => layers.length;

/** closeOverlays(then): close every open overlay and pop its history entry, then run then(). For a control inside an
    overlay that opens another one (Add teams and players in the Edit sheet opens the Search sheet): the first closes,
    the second takes its place, and Back from the second leaves the page with nothing open. */
export function closeOverlays(then) {
  const n = layers.length;
  const onTop = n > 0 && (history.state || {}).ov === layers[n - 1].id;
  closeLayers();
  if (onTop) { skipPops += 1; afterPop.push(then); history.go(-n); }
  else if (skipPops > 0) afterPop.push(then);
  else then();
}

/** navigate('#team/nba/13') or navigate(route). opts.replace: rewrite the current entry instead of adding one.
    opts.tab: the tab a child page belongs to (default: the tab in use).
    Uses pushState, so the browser never jumps the page to the top before the scroll is saved. */
export function navigate(to, opts) {
  const hash = typeof to === 'string' ? (to.startsWith('#') ? to : '#' + to) : href(to);
  if (skipPops > 0) { afterPop.push(() => navigate(to, opts)); return; }
  const route = parse(hash);
  const tab = route.tab ? undefined : (opts && opts.tab) || st.tab;
  if (layers.length) {
    // a link inside an overlay (Go to game, a follow row): close it and let the new page take its entry
    const onLayer = (history.state || {}).ov != null;
    closeLayers();
    if (onLayer) opts = { ...(opts || {}), replace: true };
  }
  if (opts && opts.replace) {
    try { const { ov, ...keep } = history.state || {}; history.replaceState({ ...keep, n: st.n, tab }, '', hash); } catch (e) { /* ignore */ }
    go(route, 'push', false);
    return;
  }
  if (location.hash === hash || (!location.hash && hash === '#today' && st.route && st.route.name === 'today' && !st.route.params.league)) return;
  st.n += 1;
  try { history.pushState({ n: st.n, tab }, '', hash); } catch (e) { location.hash = hash; return; }
  go(route, 'push', false);
}

/* in-app links: <a href="#..."> without a target or modifier keys */
function onLinkClick(e) {
  if (e.defaultPrevented || e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest && e.target.closest('a[href^="#"]');
  if (!a || a.target || a.hasAttribute('download') || (st.bar && st.bar.contains(a))) return;
  e.preventDefault();
  navigate(a.getAttribute('href'));
}

/* Round 5: a finger going down on a link starts that page's work before the tap ends (about 70 to 120 ms earlier): the
   screen's module, and the answer its first paint asks for. A screen can export prefetch(route); games, teams, players
   and articles are asked for here. Nothing is drawn and nothing is marked in use. */
const PREFETCH = { game: (p) => ['game', p.league, p.id], team: (p) => ['team', p.league, p.id], player: (p) => ['player', p.league, p.id], article: (p) => ['newsArticle', p.league, p.id] };
let lastPress = '';
function onPress(e) {
  const a = e.target && e.target.closest ? e.target.closest('a[href^="#"]') : null;
  if (!a || a.target) return;
  const hash = a.getAttribute('href');
  if (hash === lastPress || hash === '#search') return;
  lastPress = hash; setTimeout(() => { if (lastPress === hash) lastPress = ''; }, 1500);
  const route = parse(hash);
  ensureScreen(route.name).then((mod) => {
    if (mod && typeof mod.prefetch === 'function') { mod.prefetch(route, app); return; }
    const args = PREFETCH[route.name] && route.params.league && route.params.id ? PREFETCH[route.name](route.params) : null;
    if (args) data.load(...args).catch(() => {});
  }).catch(() => {});
}

/** Back inside the app: history when the previous entry is ours, else the tab root. */
export function back() {
  const hs = history.state;
  if (hs && typeof hs.n === 'number' && hs.n > 0) history.back();
  else navigate('#' + st.tab, { replace: true });
}

function onBarClick(e) {
  const a = e.target.closest && e.target.closest('a[data-tab]');
  if (!a || e.defaultPrevented || e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
  const tab = a.dataset.tab;
  e.preventDefault();
  if (tab === st.tab) {
    if (st.route && st.route.tab && st.route.name === tab && ((!st.route.params.league && !st.route.params.view) || tab === 'today' || tab === 'leagues' || tab === 'foryou')) {   // Games and Leagues keep the strip's league (one shared choice), For you its view
      window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      document.dispatchEvent(new CustomEvent('rivl:retap', { detail: { tab } }));
    } else barGo(tab, '#' + tab);   // a child page of this tab: back to its root, no new entry
    return;
  }
  /* round 11: Games and Leagues share the strip's league (prefs.league). Back on either root, the shared choice wins over
     the league in the address it was left at (its section is remembered by screens/league.js); a child page left open
     there comes back as it was */
  const last = st.tabLast[tab];
  barGo(tab, last && (tab === 'today' || tab === 'leagues') && parse(last).tab ? '#' + tab : last || '#' + tab);
}

/* Round 10 (quality finding 7): bottom-tab taps never pile up in Back. Leaving Games adds one entry over it; every other
   tab switch rewrites that entry (going back to it first when pages were opened on top), and Games itself is the entry
   under it, so Back from any tab root goes to Games, and Back on Games leaves the app. gamesN: the history n of the
   Games entry the other tabs sit on (null when the app was opened on another tab: then each switch only rewrites). */
let gamesN = null;
function backTo(n, then) {
  if (n <= 0) { then(); return; }
  skipPops += 1; afterPop.push(then); history.go(-n);
}
function barGo(tab, hash) {
  if (gamesN != null && gamesN > st.n) gamesN = null;   // Back has already gone below it
  if (tab === 'today') {
    if (gamesN != null && st.n > gamesN) { const n = st.n - gamesN; backTo(n, () => navigate(hash, { replace: true, tab })); return; }
    navigate(hash, { replace: true, tab });
    return;
  }
  if (st.tab === 'today') { gamesN = st.n; navigate(hash, { tab }); return; }
  if (gamesN != null && st.n > gamesN + 1) { backTo(st.n - gamesN - 1, () => navigate(hash, { replace: true, tab })); return; }
  navigate(hash, { replace: true, tab });
}

/** Start the router. screens: {name: () => import('...')} for every tab and child name. */
export async function start({ main, bar, screens }) {
  if (st.started) return;
  st.started = true;
  st.loaders = screens;
  st.bar = bar;
  for (const t of TABS) {
    let s = main.querySelector('[data-tab="' + t + '"]');
    if (!s) { s = document.createElement('section'); s.dataset.tab = t; main.append(s); }
    st.roots[t] = s;
  }
  st.child = main.querySelector('[data-child]');
  if (!st.child) { st.child = document.createElement('section'); st.child.dataset.child = ''; main.append(st.child); }
  st.child.tabIndex = -1;
  try { history.scrollRestoration = 'manual'; } catch (e) { /* old browser */ }
  loadScroll();
  const hs = history.state;
  st.n = hs && typeof hs.n === 'number' ? hs.n : 0;
  if (hs && hs.ov) { const { ov, ...rest } = hs; try { history.replaceState(rest, ''); } catch (e) { /* ignore */ } }   // reloaded with an overlay open: it is gone
  const first = parse(location.hash);
  if (!first.tab) st.tab = (hs && hs.tab && TABS.includes(hs.tab)) ? hs.tab : ownerTab(first); // a shared article link opens under Stats
  app.setState({ n: st.n, tab: first.tab ? undefined : st.tab });
  window.addEventListener('popstate', onPop);
  document.addEventListener('click', onLinkClick);
  document.addEventListener('pointerdown', onPress, { passive: true, capture: true });
  document.addEventListener('touchstart', onPress, { passive: true, capture: true });
  if (bar) bar.addEventListener('click', onBarClick);
  data.subscribe(repaint);
  document.addEventListener('rivl:follow', repaint);
  document.addEventListener('rivl:prefs', repaint);
  window.addEventListener('pagehide', () => { if (st.route) { st.scroll.set(scrollKey(st.route, st.n), window.scrollY); saveScroll(); } });
  await go(first, 'none', false);
  // load the other screens when the browser is idle, so the first tap on them is instant
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 300));
  idle(() => Object.keys(st.loaders).forEach((n) => ensureScreen(n).catch(() => {})));
}

/** For tests: the router's state. */
export const _state = () => ({ route: st.route, tab: st.tab, n: st.n, tabLast: { ...st.tabLast }, layers: layers.length });
