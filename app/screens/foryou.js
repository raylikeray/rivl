/* For you tab root (#foryou), round 6 stream AB: Sofascore's "Never Miss" grid.
   The blue band (Search RIVL, Settings), the pills For you / Popular / My leagues, then a two-column grid of compact game
   tiles (league mark on top, the two logos left and right, the score or tip time big in the middle; a tap opens the
   game), with highlight clips (a tall tile; a tap opens that clip in Watch, #watch/<clip id>) and top stories (a full-width card) mixed in.
   Never ads, never betting. Ranking and mixing: models/foryou.js.
   Data: RV.today() (and yesterday's, for followed teams' recent finals), the news feed (models/news.js), the Watch feed
   (models/watch.js, the same For you answer Watch uses, so a tapped clip is already loaded there).
   Round 11 (Ray, Dec 7): For you is the personal tab. The Following tab is gone and its lists are views here, beside
   For you and Popular: My teams, My players, My games (the followed teams' season by day) and My leagues, each with its
   Edit and Add and the league pills that filter it (screens/following.js). #foryou/<view> opens one; the old
   #following addresses move to them. The old My leagues feed (the strip's league) left: Games and Leagues show it. */
import { html, key, nothing } from '../core/html.js';
import { query } from '../core/data.js';
import * as ui from '../ui/components/index.js';
import * as prefs from '../core/prefs.js';
import { today as todayModel } from '../models/today.js';
import { news as newsModel, forYou as forYouStories } from '../models/news.js';
import { watch as watchModel } from '../models/watch.js';
import { forYouFeed } from '../models/foryou.js';
import { addDays, basketballDay, pillOf } from '../models/util.js';
import { clipHref } from '../core/cliplink.js';   // round 10: a clip tile opens the clip that was tapped (#watch/<id>)
import { hides } from '../core/spoiler.js';   // round 10: Hide scores, as on Games
import { installReveal } from '../core/reveal.js';
import { followView, enter as enterFollow, FOLLOW_VIEWS } from './following.js';

installReveal();

export const title = 'For you';

const VIEWS = [{ key: 'foryou', label: 'For you' }, { key: 'teams', label: 'My teams' }, { key: 'players', label: 'My players' },
  { key: 'games', label: 'My games' }, { key: 'leagues', label: 'My leagues' }, { key: 'popular', label: 'Popular' }];
const S = { view: 'foryou', route: null };
const LEAGUES = ['nba', 'wnba', 'ncaam', 'ncaaw', 'unrivaled'];

/** the league picked in the Games strip: 'rivl:leagues:last' (raw or JSON), else the league pref, else all */
export function pickedLeague() {
  let v = null;
  try { const raw = localStorage.getItem('rivl:leagues:last'); if (raw) { try { v = JSON.parse(raw); } catch (e) { v = raw; } } } catch (e) { /* private mode */ }
  if (!LEAGUES.includes(v)) { const p = prefs.get('league'); v = LEAGUES.includes(p) ? p : 'all'; }
  return pillOf(v);
}

const allFollows = () => (window.RV && window.RV.follows ? window.RV.follows.all() : { teams: [], players: [], clubs: [] });
const search = (chip) => import('./search.js').then((s) => s.openSearch({ chip })).catch((err) => console.error('[rivl] search did not open:', err));

/* ---------- tiles ---------- */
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
      <span class="fy-st">${g.statusText}</span>`
    : g.isOff ? html`<span class="fy-st fy-st--off">${g.statusText}</span>`
    : html`<span class="fy-v fy-v--t">${g.timeTbd ? 'TBD' : g.timeText || g.statusText}</span><span class="fy-st">${g.dayText || ''}</span>`;
  return html`<a class=${'fy-g' + (g.isLive ? ' is-live' : '') + (c.mine ? ' is-mine' : '')} href=${g.href} data-game=${g.id} data-league=${g.league} aria-label=${gameLabel(g, hid)}>
    <span class="fy-mk" aria-hidden="true">${ui.leagueMark(g.league, 'fym')}</span>
    <span class="fy-row" aria-hidden="true">${side(g.away)}<span class="fy-mid">${mid}</span>${side(g.home)}</span>
  </a>`;
}
function clipTile(c, app) {
  const it = c.clip;
  return html`<a class="fy-c" href=${clipHref(it)} data-clip=${it.id} aria-label=${'Play clip: ' + it.title}>
    ${it.poster ? html`<img class="fy-c-im" src=${it.poster} alt="" loading="lazy" decoding="async" @error=${(e) => { e.currentTarget.hidden = true; }}>` : nothing}
    <span class="fy-c-pl" aria-hidden="true">${ui.wglyph('play', 'gly fy-c-g')}</span>
    <span class="fy-c-tx" aria-hidden="true"><span class="fy-c-t">${it.title}</span>
      <span class="fy-c-m">${[it.team ? it.team.short || it.team.name : it.leagueLabel, it.durationText].filter(Boolean).join(' · ')}</span></span>
  </a>`;
}
function storyCard(c) {
  const s = c.story;
  return html`<a class="fy-s" href=${s.href} data-story=${s.id}>
    ${s.image ? html`<span class="fy-s-im"><img src=${s.image} alt="" loading="lazy" decoding="async" @error=${(e) => { e.currentTarget.hidden = true; }}></span>` : nothing}
    <span class="fy-s-tx"><span class="fy-s-h">${s.headline}</span><span class="fy-s-m">${[s.tagText, s.whenText].filter(Boolean).join(' · ')}</span></span>
  </a>`;
}

/* ---------- page ---------- */
/* the view pills are the page's tab row: a sideways swipe on the page moves to the next or previous view (core/swipe.js),
   as Following's tab row did */
const viewPills = (pick) => html`<div class="pills pills--lg fy-pills" role="tablist" aria-label="For you views" data-swipe>${VIEWS.map((v) => key(v.key, html`
    <button type="button" role="tab" class="pill" data-view=${v.key} aria-selected=${v.key === S.view ? 'true' : 'false'} @click=${() => pick(v.key)}>${v.label}</button>`))}</div>`;

export function view(route, app) {
  /* the address's view (#foryou/<view>, an old #following address) is taken once per route; a pill moves the address */
  if (route !== S.route) {
    S.route = route;
    const want = VIEWS.some((v) => v.key === route.params.view) ? route.params.view : 'foryou';
    if (want !== S.view) { S.view = want; if (FOLLOW_VIEWS.includes(want)) enterFollow(want); }
  }
  const pick = (k) => {
    if (k === S.view) return;
    S.view = k;
    if (FOLLOW_VIEWS.includes(k)) enterFollow(k);
    if (scrollY > 0 && k !== 'games') window.scrollTo({ top: 0, behavior: 'instant' });
    app.navigate(app.href('foryou', { view: k === 'foryou' ? undefined : k }), { replace: true });
  };
  if (FOLLOW_VIEWS.includes(S.view)) {
    const fv = followView(S.view, app);
    return html`<div class="fy fw" data-fy-view=${S.view} data-fw-tab=${S.view}>
      ${ui.rootHead({ title: 'For you', cls: 'fy-head', pin: viewPills(pick), slide: [{ cls: 'fw-pills', body: fv.pills }] })}
      <div class="fw-body">${fv.body}</div></div>`;
  }
  return feedView(app, pick);
}

function feedView(app, pick) {
  const f = allFollows();
  const anyFollow = !!((f.teams || []).length || (f.players || []).length || (f.clubs || []).length);
  const ref = basketballDay();
  const tq = query('today', {});
  const tm = tq.data ? todayModel(tq.data, { league: 'all' }) : null;
  const yq = S.view === 'foryou' && anyFollow ? query('today', { date: addDays(ref, -1) }) : null;
  const ym = yq && yq.data ? todayModel(yq.data, { league: 'all' }) : null;
  const nq = query('newsFeed');
  const nm = nq.data && nq.data.feeds ? newsModel(nq.data) : null;
  const wq = query('watch', { feed: 'forYou', limit: 200 });
  const wm = wq.data ? watchModel(wq.data, {}) : null;
  const fy = nm && S.view === 'foryou' && anyFollow ? forYouStories(nm, null, { follows: f }) : null;
  const league = pickedLeague();
  const followedGames = tm ? tm.followedPlayers.map((p) => /^#game\/([a-z]+)\/([A-Za-z0-9]+)/.exec(p.gameHref || '')).filter(Boolean).map((m) => m[1] + ':' + m[2]) : [];
  const feed = tm ? forYouFeed({ today: tm, yesterday: ym, news: nm ? { latest: nm.latest, forYouStories: fy ? fy.stories : null } : null,
    clips: wm ? wm.items : [], follows: f, view: S.view, league, followedGames }) : null;

  const pills = viewPills(pick);

  let lead = nothing;
  if (S.view === 'foryou' && !anyFollow) {
    lead = html`<div class="card fy-note"><p class="fy-note-t">Follow teams and players and their games come first here.</p>
      <button type="button" class="btn btn--brand fy-btn" @click=${() => search('teams')}>Find teams</button></div>`;
  }

  let body;
  if (!feed) body = tq.status === 'error' ? ui.card({ body: ui.empty('Games could not load') }) : html`<div class="fy-grid fy-grid--skel" aria-busy="true" aria-label="Loading">${[0, 1, 2, 3, 4, 5].map(() => html`<span class="fy-g fy-g--skel"></span>`)}</div>`;
  else if (feed.empty) body = ui.card({ body: ui.empty(feed.emptyText) });
  else {
    body = html`<div class="fy-grid">${feed.cells.map((c) => key(c.key, c.kind === 'game' ? gameTile(c) : c.kind === 'clip' ? clipTile(c, app) : storyCard(c)))}</div>`;
  }
  return html`<div class="fy" data-fy-view=${S.view}>
    ${ui.rootHead({ title: 'For you', cls: 'fy-head', pin: pills })}
    <div class="fy-body">${lead}${body}</div>
  </div>`;
}
