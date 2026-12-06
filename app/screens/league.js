/* League page (#league/<nba|wnba|ncaam|ncaaw>[/<section>]), Sofascore's competition page (round 5, stream U).
   The dark slate band with the league mark, name, scope line and Follow (core/follows.js toggleLeague), then text tabs:
     Overview   today's games (live first), the top of the standings, top players
     Games      the league's games by day (the day pills: yesterday, today, tomorrow; the day before and after by arrows)
     Standings  Sofascore's board (models/standings.js)
     Bracket    the league's knockout events (NBA Playoffs and NBA Cup, March Madness), see screens/bracket.js
     Stats      Players / Teams: a leader card per category with See all (the Stats tab's full list), and team leaders
                from the standings answer (points for, points against, margin, win percentage), See all opens the whole list
     Media      the league's videos and news
   #league/unrivaled is the Unrivaled hub (#unr). Data: query() from core/data.js, the same answers Games, Stats, Watch and
   News use. */
import { html, nothing, key } from '../core/html.js';
import { query } from '../core/data.js';
import * as follows from '../core/follows.js';
import * as ui from '../ui/components/index.js';
import { standingsBoard } from '../models/standings.js';
import { leaderBoard } from '../models/stats.js';
import { today as todayModel, gamesView, dayTabs } from '../models/today.js';
import { addDays, basketballDay, teamOf } from '../models/util.js';
import { watch as watchModel } from '../models/watch.js';
import { eventsOf, EVENTS } from '../models/bracket.js';
import { newsModel } from './news.js';

export const LEAGUES = ['nba', 'wnba', 'ncaam', 'ncaaw'];
const NAME = { nba: 'NBA', wnba: 'WNBA', ncaam: "NCAA Men's Basketball", ncaaw: "NCAA Women's Basketball" };
const SCOPE = { nba: 'USA', wnba: 'USA', ncaam: 'NCAA Division I', ncaaw: 'NCAA Division I' };
const BOARDS = ['pts', 'reb', 'ast'];
const CUTOUT = { nba: true, wnba: true };
const isCollege = (lk) => lk === 'ncaam' || lk === 'ncaaw';

export const title = (route) => NAME[route.params.league] || 'League';

/* screen state, per league: the day on Games, Players / Teams on Stats, the open team list */
const S = {};
const st = (lk) => S[lk] || (S[lk] = { ymd: null, stats: 'players', teamAll: null });

function sections(lk) {
  return [
    { key: 'overview', label: 'Overview' }, { key: 'games', label: 'Games' }, { key: 'standings', label: 'Standings' },
    { key: 'bracket', label: 'Bracket', available: eventsOf(lk).length > 0 },
    { key: 'stats', label: 'Stats' }, { key: 'media', label: 'Media' },
  ];
}

const P = (p) => (p ? { name: { full: p.name, first: p.first, last: p.last || p.name, suffix: null, short: p.short }, photo: p.photo, jersey: p.number } : { name: { full: '' }, photo: null });
const num = (v) => (typeof v === 'number' ? v : v && typeof v === 'object' ? +v.value : v == null ? NaN : parseFloat(v));
function val(r, stat) {
  const n = Number.isFinite(num(r.value)) ? num(r.value) : num(r.valueText);
  if (!Number.isFinite(n)) return r.valueText || '-';
  if (/Pct$/.test(stat) || /%/.test(r.valueText || '')) return n.toFixed(1) + '%';
  return n.toFixed(1);
}
const loading = (t) => ui.card({ title: t, flush: true, body: ui.skeleton('list', 3) });

/* ---------------------------------------------------------------- games */
function dayGames(lk, ymd) {
  const ref = basketballDay();
  const q = query('today', ymd === ref ? { league: lk } : { date: ymd, league: lk });
  const m = q.data ? todayModel(q.data, { league: lk }) : null;
  const v = m ? gamesView(m, {}) : null;
  const g = v ? v.groups.find((x) => x.key === lk) : null;
  return { q, games: g ? g.games : [], note: g ? g.note : null };
}
const gameCard = (lk, title, games, more) => ui.leagueCard({ one: true, compact: true, sofa: true, tone: lk, title, mark: ui.leagueMark(lk, 'league'), games, body: more || null });

function overview(lk, app) {
  const ref = basketballDay();
  const d = dayGames(lk, ref);
  const live = d.games.filter((g) => g.status === 'live');
  const shown = (live.length ? live.concat(d.games.filter((g) => g.status !== 'live')) : d.games).slice(0, 6);
  const parts = [];
  if (!d.q.data) parts.push(ui.card({ body: ui.skeleton('match', 3) }));
  else if (shown.length) parts.push(gameCard(lk, live.length ? 'Live and today' : 'Today', shown, d.games.length > shown.length ? ui.seeAll({ href: app.href('league', { league: lk, section: 'games' }) }) : null));
  else parts.push(ui.card({ title: 'Today', body: ui.empty(d.note || 'No games today') }));
  parts.push(standingsTop(lk, app));
  parts.push(topPlayers(lk, app));
  return parts;
}

function games(lk, app) {
  const s = st(lk); const ref = basketballDay(); const sel = s.ymd || ref;
  const items = dayTabs(sel);
  const d = dayGames(lk, sel);
  const pick = (k) => { s.ymd = k === ref ? null : k; app.update(); };
  return html`<div class="lgp-days">${ui.dayTabs({ items, onPick: pick })}</div>
    <div class="lgp-step"><button type="button" class="lgp-arr" aria-label="Day before" @click=${() => pick(addDays(sel, -1))}>${ui.glyph('left', { cls: 'gly' })}</button>
      <button type="button" class="lgp-arr" aria-label="Day after" @click=${() => pick(addDays(sel, 1))}>${ui.glyph('right', { cls: 'gly' })}</button></div>
    ${!d.q.data ? ui.card({ body: ui.skeleton('match', 4) }) : d.games.length ? gameCard(lk, NAME[lk], d.games) : ui.card({ body: ui.empty(d.note || 'No games on this day') })}`;
}

/* ---------------------------------------------------------------- standings */
function boardOf(lk, mode) {
  const q = query('standings', lk);
  return { q, b: q.data ? standingsBoard(q.data, { mode }) : null };
}
function standingsTop(lk, app) {
  const { q, b } = boardOf(lk);
  if (!b) return q.status === 'error' ? nothing : loading('Standings');
  if (b.empty) return nothing;
  const g = b.groups[0];
  const rows = g.sections.flatMap((x) => x.rows).slice(0, 5); const keep = new Set(rows);
  const cut = Object.assign({}, g, { sections: g.sections.map((x) => Object.assign({}, x, { rows: x.rows.filter((r) => keep.has(r)) })).filter((x) => x.rows.length) });
  return html`<div class="sb sb-ex"><div class="sb-grp">${ui.sbCard({ board: b, group: cut, followedHi: true })}${ui.seeAll({ href: app.href('league', { league: lk, section: 'standings' }) })}</div></div>`;
}
function standingsTab(lk, app) {
  const mode = app.getState('lgMode') || undefined;
  const { q, b } = boardOf(lk, mode);
  if (!b) return q.status === 'error' ? ui.card({ title: 'Standings', body: ui.empty('Standings did not load') }) : loading('Standings');
  if (b.empty) return ui.card({ title: 'Standings', body: ui.empty('No standings yet') });
  return ui.standingsBoard({ board: b, followedHi: true, pills: !b.college, onMode: (k) => { app.setState({ lgMode: k }); app.update(); } });
}

/* ---------------------------------------------------------------- stats */
function topPlayers(lk, app) {
  const qs = BOARDS.map((k) => query('leaders', lk, { stat: k }));
  if (qs.some((q) => !q.data && q.status === 'loading')) return loading('Top players');
  const cards = qs.map((q, i) => (q.data ? leaderBoard(q.data) : null)).map((b, i) => {
    if (!b || b.empty || !b.rows.length) return null;
    const [f, ...rest] = b.rows; const k = BOARDS[i];
    return { label: `${(b.stat && b.stat.long) || k} per game`, photo: CUTOUT[lk] ? 'cutout' : 'circle', href: app.href('stats', { league: lk, cat: k }),
      first: { player: P(f.player), team: f.team, value: val(f, k), href: f.href },
      rest: rest.slice(0, 2).map((r) => ({ player: P(r.player), team: r.team, value: val(r, k), href: r.href })) };
  }).filter(Boolean);
  return cards.length ? ui.topPlayers({ title: 'Top players', href: app.href('league', { league: lk, section: 'stats' }), cards }) : nothing;
}

function playerStats(lk, app) {
  const first = query('leaders', lk, { stat: 'pts' });
  if (!first.data) return first.status === 'error' ? ui.card({ title: 'Leaders', body: ui.empty('Leaders did not load') }) : loading('Points');
  const base = leaderBoard(first.data);
  if (base.empty && base.error) return ui.card({ title: 'Leaders', body: ui.empty(base.error.message || 'No leaders yet') });
  const tabs = base.tabs && base.tabs.length ? base.tabs : BOARDS.map((k) => ({ key: k, label: k.toUpperCase() }));
  return tabs.map((t) => key(t.key, (() => {
    const q = t.key === 'pts' ? first : query('leaders', lk, { stat: t.key });
    const name = t.long || t.label;
    if (!q.data) return q.status === 'error' ? nothing : loading(name);
    const b = leaderBoard(q.data);
    if (b.empty || !b.rows.length) return nothing;
    return ui.card({ title: name, aside: (b.rows[0] && b.rows[0].unitText) || t.label, href: app.href('stats', { league: lk, cat: t.key }), flush: true,
      body: html`${b.rows.slice(0, 3).map((r, i) => ui.statRow({ compact: true, player: P(r.player), team: r.team, title: r.player ? r.player.name : '', value: val(r, t.key), top: i === 0, href: r.href }))}
        ${ui.seeAll({ href: app.href('stats', { league: lk, cat: t.key }) })}` });
  })()));
}

/* team leaders from the standings answer: real season figures per team */
const TEAM_CATS = [
  { key: 'pf', label: 'Points per game', get: (r) => num(r.pointsFor), fmt: (v) => v.toFixed(1), desc: true },
  { key: 'pa', label: 'Fewest points allowed', get: (r) => num(r.pointsAgainst), fmt: (v) => v.toFixed(1), desc: false },
  { key: 'mg', label: 'Point margin', get: (r) => num(r.margin), fmt: (v) => (v > 0 ? '+' : v < 0 ? '-' : '') + Math.abs(v).toFixed(1), desc: true },
  { key: 'pct', label: 'Win percentage', get: (r) => (r.pct ? num(r.pct.value != null ? r.pct.value : r.pct) : NaN), fmt: (v) => v.toFixed(3).replace(/^0/, ''), desc: true },
];
function teamStats(lk, app) {
  const q = query('standings', lk);
  if (!q.data) return q.status === 'error' ? ui.card({ title: 'Teams', body: ui.empty('Team figures did not load') }) : loading('Teams');
  const rows = (q.data.groups || []).flatMap((g) => g.rows || []).filter((r) => r.team && (r.wins || 0) + (r.losses || 0) > 0);
  const s = st(lk);
  const cards = TEAM_CATS.map((c) => {
    const list = rows.map((r) => ({ r, v: c.get(r) })).filter((x) => Number.isFinite(x.v)).sort((a, b) => (c.desc ? b.v - a.v : a.v - b.v));
    if (list.length < 3) return null;
    const open = s.teamAll === c.key;
    const shown = open ? list : list.slice(0, 3);
    return key(c.key, ui.card({ title: c.label, aside: open ? `${list.length} teams` : null, flush: true,
      body: html`${shown.map((x, i) => { const t = teamOf(x.r.team, lk); return ui.listRow({ rank: String(i + 1), lead: { team: t }, title: t ? t.name : '', trail: c.fmt(x.v), href: t ? t.href : null }); })}
        <button type="button" class="lgp-all" aria-expanded=${open ? 'true' : 'false'} @click=${() => { s.teamAll = open ? null : c.key; app.update(); }}>${open ? 'Show fewer' : 'See all'}</button>` }));
  }).filter(Boolean);
  return cards.length ? cards : ui.card({ title: 'Teams', body: ui.empty('No team figures yet this season') });
}
function stats(lk, app) {
  const s = st(lk);
  const pills = [{ key: 'players', label: 'Players' }, { key: 'teams', label: 'Teams' }];
  return html`${ui.choicePills(pills, s.stats, (k) => { s.stats = k; app.update(); }, 'Stats')}
    ${s.stats === 'teams' ? teamStats(lk, app) : playerStats(lk, app)}`;
}

/* ---------------------------------------------------------------- media */
function media(lk) {
  const wq = query('watch', { feed: 'league:' + lk, limit: 12 });
  const w = wq.data ? watchModel(wq.data, {}) : null;
  const clips = w ? (w.items || w.clips || []).slice(0, 8) : [];
  const nq = query('newsFeed');
  const nm = nq.data && nq.data.feeds ? newsModel(nq.data) : null;
  const arts = nm && nm.byLeague ? (nm.byLeague[lk] || []).filter((a) => !a.wire).slice(0, 10) : [];
  return html`
    ${!w ? loading('Videos') : clips.length ? ui.card({ title: 'Videos', href: '#watch', body: html`<div class="cts">${clips.map((c) => key(c.id, ui.clipTile({ poster: c.poster, title: c.title, dayText: c.dayText, href: '#watch' })))}</div>` }) : nothing}
    ${!nm ? loading('News') : arts.length ? html`${ui.secTitle('News')}<div class="na-list">${arts.map((a) => key(a.id, ui.listArticle({ image: a.image ? a.image.url : null, headline: a.headline, source: 'ESPN', when: a.publishedText, href: a.href })))}</div>` : nothing}
    ${w && nm && !clips.length && !arts.length ? ui.card({ title: 'Media', body: ui.empty('No videos or news yet') }) : nothing}`;
}

/* ---------------------------------------------------------------- bracket tab: a card per event that opens its bracket */
function bracketTab(lk) {
  return eventsOf(lk).map((ev) => key(ev, ui.card({ title: EVENTS[ev].label, mark: ui.leagueMark(lk), href: `#bracket/${ev}`,
    body: html`<p class="lgp-bt">${ev === 'nba' ? 'Every series, seeds and series scores. Before the playoffs: if the playoffs started today.' : ev === 'nbacup' ? 'The knockout rounds in Las Vegas.' : 'The tournament, round by round.'}</p>` })));
}

/* ---------------------------------------------------------------- page */
export function view(route, app) {
  const lk = route.params.league;
  if (!LEAGUES.includes(lk)) return html`<div class="pf">${ui.card({ title: 'League', body: ui.empty('No such league') })}</div>`;
  const secs = sections(lk);
  const sel = secs.some((x) => x.key === route.params.section && x.available !== false) ? route.params.section : 'overview';
  const on = follows.isLeagueFollowed ? follows.isLeagueFollowed(lk) : follows.followedLeagues().includes(lk);
  const body = sel === 'games' ? games(lk, app) : sel === 'standings' ? standingsTab(lk, app) : sel === 'bracket' ? bracketTab(lk)
    : sel === 'stats' ? stats(lk, app) : sel === 'media' ? media(lk) : overview(lk, app);
  return html`<div class="pf lgp" data-league=${lk}>
    ${ui.bandShell({ team: null, title: NAME[lk], back: () => app.back(), following: on, onFollow: () => follows.toggleLeague(lk), noBell: true,
      tabs: secs, selected: sel, onPick: (k) => app.navigate(app.href('league', { league: lk, section: k === 'overview' ? undefined : k }), { replace: true }),
      small: html`<span class="lgp-mk lgp-mk--s">${ui.leagueMark(lk, 'league')}</span>`,
      cline: html`<span class="band-cl">${SCOPE[lk]}</span>`,
      ident: html`<span class="lgp-mk">${ui.leagueMark(lk, 'league')}</span><div class="band-t"><h1 class="band-name">${NAME[lk]}</h1><p class="band-sub">${SCOPE[lk]}</p></div>` })}
    <div class="stack">${body}</div></div>`;
}
