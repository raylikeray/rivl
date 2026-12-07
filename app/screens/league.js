/* League page (#league/<nba|wnba|ncaam|ncaaw>[/<section>]), Sofascore's competition page.
   Round 5, stream U built it; round 5, stream Z made it the Leagues tab's page (Ray, Dec 6: "Stats needs a complete
   redesign ... match the Sofa app"). The header is Sofascore's (ui/components/sofa.js sofaHead): back, the follow star, the
   league mark on a white disc, the name and its scope, a dark ombre from the league's colour, the tabs on the same paint.
   Under it the season chip (the seasons the leaders feed has). Tabs:
     Overview   live and today's games (or tomorrow's), the top 5 of the standings, Top players (RIVL rating), the newest
                story, the injury count (pro leagues)
     Games      the league's games by day
     Standings  Sofascore's board (models/standings.js)
     Stats      Players / Teams pills and a Quick find chip, a card per category (top 3, See all opens the ranked list
                #league/<lk>/stats/<stat>); Teams: team leaders from the standings answer
     Injuries   the league's injury report grouped by team (pro leagues; colleges publish none)
     News       ESPN's stories on the league as cards, then its videos
     Recruits   college only: new commitments, recruiting stories and the class rankings for that game
     Bracket    where the league has a knockout event (NBA Playoffs and NBA Cup, March Madness)
   The old Media tab is News (#league/<lk>/media still opens it). #league/unrivaled is the Unrivaled hub (#unr).
   Data: query() from core/data.js, the same answers Games, Watch and Search use; RIVL ratings from js/rating.js. */
import { clipHref } from '../core/cliplink.js';   // round 6 AD: a video card opens that clip in Watch
import { html, nothing, key } from '../core/html.js';
import { query, define, refresh } from '../core/data.js';
import * as follows from '../core/follows.js';
import * as ui from '../ui/components/index.js';
import * as so from '../ui/components/sofa.js';
import { standingsBoard } from '../models/standings.js';
import { leaderBoard, recruits as recruitsModel, standings as standingsModel } from '../models/stats.js';
import { today as todayModel, gamesView, dayTabs } from '../models/today.js';
import { addDays, basketballDay, teamOf } from '../models/util.js';
import { watch as watchModel } from '../models/watch.js';
import { eventsOf, EVENTS } from '../models/bracket.js';
import { newsModel, newsSection } from './news.js';

export const LEAGUES = ['nba', 'wnba', 'ncaam', 'ncaaw'];
export const NAME = { nba: 'NBA', wnba: 'WNBA', ncaam: "NCAA Men's Basketball", ncaaw: "NCAA Women's Basketball" };
export const SCOPE = { nba: 'USA', wnba: 'USA', ncaam: 'NCAA Division I', ncaaw: 'NCAA Division I' };
const BOARDS = ['pts', 'reb', 'ast'];
const isCollege = (lk) => lk === 'ncaam' || lk === 'ncaaw';
const GENDER = { ncaam: 'boys', ncaaw: 'girls' };
const ALIAS = { media: 'news', leaders: 'stats', table: 'standings' };

export const title = (route) => NAME[route.params.league] || 'League';

/* RIVL's player rating for a whole league (js/rating.js, the same number the player page shows), the best first */
define('leagueRatings', async (lk) => {
  const HW = window.HW; const RV = window.RV; const L = HW && HW.LEAGUES ? HW.LEAGUES[lk] : null;
  if (!L || !HW.rating || !RV || !RV._util) return { rows: [] };
  const U = RV._util;
  /* fixture runs have no team statistics file to read (the rating then leaves out the team's net rating, as it does
     whenever that file is missing) */
  const ts = HW.teamStats; if (RV.isFixtures && RV.isFixtures()) HW.teamStats = null;
  const rp = HW.rating.league(L).finally(() => { HW.teamStats = ts; });
  const [r, lg, ctx] = await Promise.all([rp, HW.hub && HW.hub.league ? HW.hub.league(L).catch(() => null) : null, U.baseCtx([lk])]);
  if (!r || !r.byId) return { rows: [] };
  const hub = {}; ((lg && lg.players) || []).forEach((p) => { hub[String(p.id)] = p; });
  const rows = Object.values(r.byId).filter((x) => x.qualified).sort((a, b) => b.ovr - a.ovr || (b.raw.pts || 0) - (a.raw.pts || 0)).slice(0, 60).map((x) => {
    const hp = hub[String(x.id)];
    const p = hp ? U.hubPlayer(L, hp, ctx) : Object.assign({ id: String(x.id), league: lk, name: U.personName(x.raw.name) }, U.photoOf(L, x.id, null));
    const team = x.raw.teamId ? U.teamByAbbr(L, x.raw.teamId, ctx) : null;
    return { player: { id: p.id, name: p.name.full, first: p.name.first, last: p.name.last, short: p.name.short, photo: p.photo, href: `#player/${lk}/${p.id}` }, team, ovr: x.ovr, early: !!x.early, gp: x.raw.gp || null };
  });
  return { rows, season: r.label || null };
}, () => 30 * 60000);

/* screen state, per league: the day on Games, Players / Teams on Stats, the open team list, the season, per game or totals */
const S = {};
const st = (lk) => S[lk] || (S[lk] = { ymd: null, stats: 'players', teamAll: null, season: null, mode: 'perGame', gender: null, cls: {} });

function sections(lk) {
  return [
    { key: 'overview', label: 'Overview' }, { key: 'games', label: 'Games' }, { key: 'standings', label: 'Standings' },
    { key: 'stats', label: 'Stats' }, { key: 'injuries', label: 'Injuries', available: !isCollege(lk) },
    { key: 'news', label: 'News' }, { key: 'recruits', label: 'Recruits', available: isCollege(lk) },
    { key: 'bracket', label: 'Bracket', available: eventsOf(lk).length > 0 },
  ];
}

const P = (p) => (p ? { name: { full: p.name, first: p.first, last: p.last || p.name, suffix: null, short: p.short }, photo: p.photo, jersey: p.number } : { name: { full: '' }, photo: null });
const face = (p) => (p ? { name: typeof p.name === 'string' ? { full: p.name } : p.name, photo: p.photo } : { name: { full: '' }, photo: null });
const num = (v) => (typeof v === 'number' ? v : v && typeof v === 'object' ? +v.value : v == null ? NaN : parseFloat(String(v).replace(/,/g, '')));
/* one format per stat: per game one decimal, percentages one decimal with the sign, totals and counts whole numbers */
const COUNT = { dd: true, td: true };
function val(r, stat, mode) {
  const pct = /Pct$/.test(stat) || /%/.test(r.valueText || '');
  const n = pct && /%/.test(r.valueText || '') ? num(r.valueText) : Number.isFinite(num(r.value)) ? num(r.value) : num(r.valueText);
  if (!Number.isFinite(n)) return r.valueText || '-';
  if (pct) return n.toFixed(1) + '%';
  if (COUNT[stat] || mode === 'totals') return Math.round(n).toLocaleString('en-US');
  return n.toFixed(1);
}
const shortSeason = (t) => { const m = /\d{4}(-\d{2})?/.exec(t || ''); return m ? m[0] : null; };
const loading = (t) => ui.card({ title: t, flush: true, body: ui.skeleton('list', 3) });
const emptyCard = (t, text) => ui.card({ title: t, body: ui.empty(text) });
const tier = (o) => (o >= 90 ? 'top' : o >= 82 ? 'great' : o >= 74 ? 'good' : o >= 66 ? 'fair' : o >= 58 ? 'mid' : 'low');
const rating = (o) => html`<span class="badge badge--player rbx lz-rt" data-tier=${tier(o)} aria-label=${'RIVL rating ' + o}>${o}</span>`;

/** one ranked row in Sofascore's league cards: rank, headshot (no badge on the face), name, the team with its logo, the value */
function rankRow(i, player, team, value, href) {
  const t = team ? teamOf(team, team.league) : null;
  return html`<a class="lz-r" href=${href || null} .rvSeed=${team ? { team } : null}><span class="lz-n">${i + 1}</span>${ui.avatar(player, null, 'm')}
    <span class="lz-tx"><span class="lz-nm">${player.name.full}</span>${t ? html`<span class="lz-tm">${ui.logo(t, 'xs')}<span>${t.short || t.name}</span></span>` : nothing}</span>
    <span class="lz-v">${value}</span></a>`;
}
const zCard = ({ title, id = null, aside = null, rows, more = null }) => html`<section class="card lz" id=${id} aria-label=${title}>
  <div class="lz-h"><h2 class="lz-t">${title}</h2>${aside ? html`<span class="lz-a">${aside}</span>` : nothing}</div>${rows}${more || nothing}</section>`;
const seeLink = (href, label = 'See all') => html`<a class="see lz-see" href=${href}>${label}</a>`;

/* ---------------------------------------------------------------- leaders */
function leadersOpts(lk, stat, extra) {
  const o = { stat }; const s = st(lk);
  if (s.season) o.season = s.season;
  if (extra && extra.mode === 'totals') o.mode = 'totals';
  return o;
}
/* every category's per-game answer for one league and season; in totals mode, the totals answer where the feed has one */
function categoryBoard(lk, stat) {
  const s = st(lk);
  const per = query('leaders', lk, leadersOpts(lk, stat));
  if (!per.data) return { status: per.status, board: null };
  const pm = leaderBoard(per.data);
  const totalsOk = pm.modes.some((x) => x.key === 'totals' && x.available);
  if (s.mode === 'totals' && totalsOk) {
    const tot = query('leaders', lk, leadersOpts(lk, stat, { mode: 'totals' }));
    if (!tot.data) return { status: tot.status, board: null, per: pm };
    return { status: tot.status, board: leaderBoard(tot.data, { mode: 'totals' }), per: pm, totals: true };
  }
  return { status: per.status, board: pm, per: pm, perGameOnly: s.mode === 'totals' && !totalsOk };
}
const baseBoard = (lk) => { const q = query('leaders', lk, leadersOpts(lk, 'pts')); return { q, b: q.data ? leaderBoard(q.data) : null }; };

/* ---------------------------------------------------------------- games */
function dayGames(lk, ymd) {
  const ref = basketballDay();
  const q = query('today', ymd === ref ? { league: lk } : { date: ymd, league: lk });
  const m = q.data ? todayModel(q.data, { league: lk }) : null;
  const v = m ? gamesView(m, {}) : null;
  const g = v ? v.groups.find((x) => x.key === lk) : null;
  return { q, games: g ? g.games : [], note: g ? g.note : null };
}
const gameCard = (lk, title, games, more) => ui.leagueCard({ one: true, sofa: true, tone: lk, title, mark: ui.leagueMark(lk, 'league'), games, body: more || null });

function featured(lk, app) {
  const ref = basketballDay();
  const d = dayGames(lk, ref);
  if (!d.q.data) return ui.card({ body: ui.skeleton('match', 3) });
  const live = d.games.filter((g) => g.status === 'live');
  const all = live.length ? live.concat(d.games.filter((g) => g.status !== 'live')) : d.games;
  const more = (n) => (n > 6 ? ui.seeAll({ href: app.href('league', { league: lk, section: 'games' }) }) : null);
  if (all.length) return gameCard(lk, live.length ? 'Live and today' : 'Today', all.slice(0, 6), more(all.length));
  /* nothing today: tomorrow's games, the next ones the feed has */
  const t = dayGames(lk, addDays(ref, 1));
  if (t.q.data && t.games.length) return gameCard(lk, 'Tomorrow', t.games.slice(0, 6), more(t.games.length));
  return ui.card({ title: 'Today', body: ui.empty(d.note || 'No games today') });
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
/* round 6 AA: college standings open on the polls (Ray): AP Top 25, Coaches, Conferences pills; a poll row is rank, logo,
   team, record, points and the move since last week */
function pollCard(p) {
  return html`<section class="card lz pol" aria-label=${p.label}><div class="lz-h"><h2 class="lz-t">${p.label}</h2>${p.weekText ? html`<span class="lz-a">${p.weekText}</span>` : nothing}</div>
    <div class="pol-hd" aria-hidden="true"><span class="pol-n">#</span><span class="pol-tm">Team</span><span class="pol-rec">W-L</span><span class="pol-pts">Pts</span><span class="pol-mv"></span></div>
    ${p.rows.map((r) => key((r.team && r.team.id) || r.rank, html`<a class="pol-r" href=${r.href || null}><span class="pol-n">${r.rankText}</span>${ui.logo(r.team, 'list')}
      <span class="pol-tm"><span class="pol-nm">${r.team ? r.team.name : ''}</span>${r.firstVotesText ? html`<span class="pol-fv">${r.firstVotesText}</span>` : nothing}</span>
      <span class="pol-rec">${r.recordText || ''}</span><span class="pol-pts">${r.pointsText ? r.pointsText.replace(/ pts$/, '') : ''}</span>
      <span class=${'pol-mv' + (r.trend ? ' is-' + r.trend : '')} aria-label=${r.trend ? (r.trend === 'up' ? 'Up ' : 'Down ') + r.trendText.slice(1) : 'No change'}>${r.trend ? html`${ui.glyph(r.trend === 'up' ? 'chevronUp' : 'chevronDown', { cls: 'gly gly--s' })}${r.trendText.slice(1)}` : html`<span class="pol-eq" aria-hidden="true"></span>`}</span></a>`))}</section>`;
}
function standingsTab(lk, app) {
  if (isCollege(lk)) {
    const q = query('standings', lk);
    const m = q.data ? standingsModel(q.data) : null;
    const polls = m ? m.rankings.polls : [];
    if (polls.length) {
      const s = st(lk);
      const items = polls.map((p) => ({ key: p.key, label: p.key === 'ap' ? 'AP Top 25' : 'Coaches' })).concat([{ key: 'conf', label: 'Conferences' }]);
      const sel = items.some((x) => x.key === s.board) ? s.board : items[0].key;
      const p = polls.find((x) => x.key === sel);
      return html`${so.pills(items, sel, (k) => { s.board = k; app.update(); }, 'Standings')}${p ? pollCard(p) : conferenceTab(lk, app)}`;
    }
  }
  return conferenceTab(lk, app);
}
function conferenceTab(lk, app) {
  const mode = app.getState('lgMode') || undefined;
  const { q, b } = boardOf(lk, mode);
  const fail = () => ui.card({ title: 'Standings', body: ui.failNote({ text: 'Standings did not load', busy: !!q.promise, onRetry: () => { refresh((e) => e.fn === 'standings'); app.update(); } }) });
  if (!b) return q.status === 'error' ? fail() : loading('Standings');
  if (q.data.error && (b.empty || !(q.data.groups || []).length)) return fail();   // the feed did not answer: say so, with Try again
  if (b.empty) return emptyCard('Standings', 'No standings yet');
  return ui.standingsBoard({ board: b, followedHi: true, pills: !b.college, onMode: (k) => { app.setState({ lgMode: k }); app.update(); } });
}

/* ---------------------------------------------------------------- top players (RIVL rating) */
function topPlayers(lk, app, { limit = 3 } = {}) {
  const q = query('leagueRatings', lk);
  if (!q.data) return q.status === 'error' ? nothing : loading('Top players');
  const rows = q.data.rows || [];
  if (!rows.length) return nothing;
  return zCard({ title: 'Top players', aside: 'RIVL rating', rows: rows.slice(0, limit).map((r, i) => key(r.player.id, rankRow(i, P(r.player), r.team, rating(r.ovr), r.player.href))),
    more: rows.length > limit ? seeLink(app.href('league', { league: lk, section: 'stats', cat: 'rating' })) : null });
}

/* ---------------------------------------------------------------- stats */
function playerCards(lk, app) {
  const { q: first, b: base } = baseBoard(lk);
  /* while the first list loads the titles are already the words (Points, Rebounds, Assists), never the raw keys */
  if (!base) return first.status === 'error' ? emptyCard('Leaders', 'Leaders did not load') : html`${loading('Points')}${loading('Rebounds')}${loading('Assists')}`;
  if (base.empty && base.error) return emptyCard('Leaders', base.error.message || 'No leaders yet');
  const tabs = base.tabs && base.tabs.length ? base.tabs : BOARDS.map((k) => ({ key: k, label: k.toUpperCase(), long: k }));
  const rq = query('leagueRatings', lk);
  const hasRating = !st(lk).season && rq.data && rq.data.rows.length;
  const cats = [...(hasRating ? [{ key: 'rating', long: 'RIVL rating' }] : []), ...tabs];
  const jump = (k) => { const el = document.getElementById('lz-' + k); if (el) el.scrollIntoView({ block: 'start' }); };
  return html`${so.chips([{ label: 'Quick find', value: '', options: [{ key: '', label: 'Quick find' }].concat(cats.map((c) => ({ key: c.key, label: c.long || c.label }))), onPick: jump }])}
    ${cats.map((t) => key(t.key, (() => {
      const name = t.long || t.label; const all = app.href('league', { league: lk, section: 'stats', cat: t.key });
      if (t.key === 'rating') return zCard({ id: 'lz-rating', title: name, aside: shortSeason(rq.data.season), rows: rq.data.rows.slice(0, 3).map((r, i) => key(r.player.id, rankRow(i, P(r.player), r.team, rating(r.ovr), r.player.href))), more: seeLink(all) });
      const b = categoryBoard(lk, t.key);
      if (!b.board) return b.status === 'error' ? nothing : loading(name);
      if (b.board.empty || !b.board.rows.length) return nothing;
      const unit = b.board.mode === 'totals' ? 'Season totals' : (b.board.rows[0] && b.board.rows[0].unitText) || t.label;
      return zCard({ id: 'lz-' + t.key, title: name, aside: unit, rows: b.board.rows.slice(0, 3).map((r, i) => key((r.player && r.player.id) || i, rankRow(i, P(r.player), r.team, val(r, t.key, b.board.mode), r.href))), more: seeLink(all) });
    })()))}`;
}

/* team leaders from the standings answer: real season figures per team */
const TEAM_CATS = [
  { key: 'pf', label: 'Points per game', get: (r) => num(r.pointsFor), fmt: (v) => v.toFixed(1), desc: true },
  { key: 'pa', label: 'Fewest points allowed', get: (r) => num(r.pointsAgainst), fmt: (v) => v.toFixed(1), desc: false },
  { key: 'mg', label: 'Point margin', get: (r) => num(r.margin), fmt: (v) => (v > 0 ? '+' : v < 0 ? '-' : '') + Math.abs(v).toFixed(1), desc: true },
  { key: 'pct', label: 'Win percentage', get: (r) => (r.pct ? num(r.pct.value != null ? r.pct.value : r.pct) : NaN), fmt: (v) => v.toFixed(3).replace(/^0/, ''), desc: true },
];
function teamCards(lk, app) {
  const q = query('standings', lk);
  if (!q.data) return q.status === 'error' ? emptyCard('Teams', 'Team figures did not load') : loading('Teams');
  const rows = (q.data.groups || []).flatMap((g) => g.rows || []).filter((r) => r.team && (r.wins || 0) + (r.losses || 0) > 0);
  const s = st(lk);
  const cards = TEAM_CATS.map((c) => {
    const list = rows.map((r) => ({ r, v: c.get(r) })).filter((x) => Number.isFinite(x.v)).sort((a, b) => (c.desc ? b.v - a.v : a.v - b.v));
    if (list.length < 3) return null;
    const open = s.teamAll === c.key;
    const shown = open ? list : list.slice(0, 3);
    return key(c.key, html`<section class="card lz" id=${'lz-' + c.key} aria-label=${c.label}><div class="lz-h"><h2 class="lz-t">${c.label}</h2>${open ? html`<span class="lz-a">${list.length} teams</span>` : nothing}</div>
      ${shown.map((x, i) => { const t = teamOf(x.r.team, lk); return html`<a class="lz-r lr" href=${t ? t.href : null}><span class="lz-n">${i + 1}</span>${ui.logo(t, 'list')}<span class="lz-tx"><span class="lz-nm">${t ? t.name : ''}</span></span><span class="lz-v">${c.fmt(x.v)}</span></a>`; })}
      <button type="button" class="see lgp-all" aria-expanded=${open ? 'true' : 'false'} @click=${() => { s.teamAll = open ? null : c.key; app.update(); }}>${open ? 'Show less' : 'See all'}</button></section>`);
  }).filter(Boolean);
  if (!cards.length) return emptyCard('Teams', 'No team figures yet this season');
  const jump = (k) => { const el = document.getElementById('lz-' + k); if (el) el.scrollIntoView({ block: 'start' }); };
  return html`${so.chips([{ label: 'Quick find', value: '', options: [{ key: '', label: 'Quick find' }].concat(TEAM_CATS.map((c) => ({ key: c.key, label: c.label }))), onPick: jump }])}${cards}`;
}
function stats(lk, app) {
  const s = st(lk);
  return html`${so.pills([{ key: 'players', label: 'Players' }, { key: 'teams', label: 'Teams' }], s.stats, (k) => { s.stats = k; app.update(); }, 'Stats')}
    ${s.stats === 'teams' ? teamCards(lk, app) : playerCards(lk, app)}`;
}

/* #league/<lk>/stats/<stat>: the whole ranked list, with every category as text tabs */
function fullList(lk, cat, app) {
  const s = st(lk);
  const back = html`<a class="crumb" href=${app.href('league', { league: lk, section: 'stats' })}>${ui.glyph('back', { cls: 'gly gly--s' })}All ${NAME[lk]} stats</a>`;
  const { b: base } = baseBoard(lk);
  const rq = query('leagueRatings', lk);
  const tabs = [...(rq.data && rq.data.rows.length ? [{ key: 'rating', label: 'RIVL rating' }] : []), ...((base && base.tabs) || []).map((t) => ({ key: t.key, label: t.long || t.label }))];
  const pick = (k) => app.navigate(app.href('league', { league: lk, section: 'stats', cat: k }), { replace: true });
  const head = (titleText, unit) => html`${tabs.length ? ui.tabRow(tabs, cat, { onPick: pick, label: 'Categories' }) : nothing}
    <div class="card-h"><span class="card-mark">${ui.leagueMark(lk)}</span><h2 class="card-t">${titleText}</h2>${unit ? html`<span class="card-aside">${unit}</span>` : nothing}</div>`;
  if (cat === 'rating') {
    if (!rq.data) return html`${back}${rq.status === 'error' ? emptyCard('RIVL rating', 'Ratings did not load') : loading('RIVL rating')}`;
    return html`${back}<section class="card card--flush" aria-label="RIVL rating">${head('RIVL rating', shortSeason(rq.data.season))}
      ${rq.data.rows.map((r, i) => key(r.player.id, rankRow(i, P(r.player), r.team, rating(r.ovr), r.player.href)))}
      ${ui.footNote('Built only from box score stats, compared with players at the same position. Qualified players.')}</section>`;
  }
  const r = categoryBoard(lk, cat);
  const b = r.board;
  if (!b) return html`${back}${r.status === 'error' ? emptyCard('Leaders', 'Leaders did not load') : loading('Leaders')}`;
  const modes = [{ key: 'perGame', label: 'Per game' }, { key: 'totals', label: 'Totals' }];
  const unit = b.mode === 'totals' ? 'Season totals' : r.perGameOnly ? 'Per game only' : (b.rows[0] && b.rows[0].unitText) || null;
  return html`${back}${ui.toolRow(ui.segmented({ items: modes, selected: s.mode, label: 'Figures', onPick: (v) => { s.mode = v; app.update(); } }))}
    <section class="card card--flush" aria-label=${b.stat.long || b.stat.label}>${head([b.label, shortSeason(b.seasonText)].filter(Boolean).join(' '), unit)}
      ${b.empty ? ui.empty(b.error && b.error.message ? b.error.message : 'No qualified players yet') : b.rows.map((x, i) => key((x.player && x.player.id) || i, ui.statRow({ lined: true, rank: x.rankText, player: P(x.player), team: x.team,
        title: x.player ? x.player.name : '', sub: [x.teamText, x.gamesText].filter(Boolean).join(', '), value: val(x, b.stat.key, b.mode), href: x.href })))}
      ${ui.footNote([b.qualifierText, b.totalsBasis].filter(Boolean).join('. ') || null)}</section>`;
}

/* ---------------------------------------------------------------- injuries */
const statusCls = (r) => (r.severity >= 3 ? 'is-out' : 'is-dtd');
/* m3: the row hands its injury to the quick card, as team Details does (shown when the player feed has none) */
const injSeed = (r) => ({ statusText: r.statusWord || r.status, severity: r.severity, line: [r.detail, r.returnDate && r.returnDate.date ? 'until ' + r.returnDate.date : null].filter(Boolean).join(', ') || null });
/* round 12: college has no report at all (said plainly, not "No injuries reported"); an empty WNBA report says whose */
const NO_REPORT = 'College basketball has no official injury report. Schools post injuries in their own team news.';
function injuriesTab(lk) {
  if (isCollege(lk)) return emptyCard('Injuries', NO_REPORT);
  const q = query('injuries', { league: lk });
  if (!q.data) return q.status === 'error' ? emptyCard('Injuries', 'The injury report did not load') : loading('Injuries');
  const teams = (q.data.teams || []).filter((t) => t.rows && t.rows.length);
  if (!teams.length) return emptyCard('Injuries', q.data.note || (NAME[lk] ? 'The ' + NAME[lk] + ' injury report lists no players right now' : 'No injuries reported'));
  const c = q.data.counts || {};
  return html`<p class="lz-sum">${c.total} players on the report${c.out ? html`, <b class="lz-st is-out">${c.out} out</b>` : nothing}</p>
    ${teams.map((t) => key((t.team && t.team.id) || 'none', html`<section class="card lz lz-inj" aria-label=${t.team ? t.team.name : 'Injuries'}>
      <a class="lz-th" href=${t.team ? `#team/${lk}/${t.team.id}` : null}>${ui.logo(t.team, 'list')}<span class="lz-tt">${t.team ? t.team.name : ''}</span><span class="lz-a">${t.rows.length}</span></a>
      ${t.rows.map((r) => key(r.player.id, html`<a class="lz-r lz-ir" href=${`#player/${lk}/${r.player.id}`} data-qc .rvSeed=${{ team: t.team || null, injury: injSeed(r) }}>${ui.avatar(face(r.player), null, 'm')}
        <span class="lz-tx"><span class="lz-nm">${r.player.name.full}</span><span class="lz-why">${[r.detail, r.returnDate ? 'expected back ' + r.returnDate.date : null].filter(Boolean).join(', ')}</span></span>
        ${ui.statusBadge(r.statusWord || r.status, r.severity >= 3, 'lz-st ' + statusCls(r))}</a>`))}</section>`))}`;
}
function injuriesCard(lk, app) {
  if (isCollege(lk)) return nothing;
  const q = query('injuries', { league: lk });
  if (!q.data || !q.data.counts || !q.data.counts.total) return nothing;
  const c = q.data.counts;
  return html`<a class="card lz-ic" href=${app.href('league', { league: lk, section: 'injuries' })}><span class="lz-ic-t">Injuries</span>
    <span class="lz-ic-v">${c.total} players${c.out ? html`, <b class="lz-st is-out">${c.out} out</b>` : nothing}</span>${ui.glyph('chevronRight', { cls: 'gly gly--s card-chev' })}</a>`;
}

/* ---------------------------------------------------------------- news (stories and videos) */
function articles(lk) {
  const nq = query('newsFeed');
  const nm = nq.data && nq.data.feeds ? newsModel(nq.data) : null;
  return { nq, nm, list: nm && nm.byLeague ? (nm.byLeague[lk] || []).filter((a) => !a.wire) : [] };
}
const story = (a) => so.newsCard({ href: a.href, image: a.image ? a.image.url : null, headline: a.headline, description: a.description, dayText: a.publishedText });
function newsTab(lk) {
  const { nm, list } = articles(lk);
  const wq = query('watch', { feed: 'league:' + lk, limit: 12 });
  const w = wq.data ? watchModel(wq.data, {}) : null;
  const clips = w ? (w.items || w.clips || []).slice(0, 6) : [];
  return html`
    ${!nm ? loading('News') : list.length ? html`<div class="lz-news">${list.slice(0, 12).map((a) => key(a.id, story(a)))}</div>` : nothing}
    ${!w ? loading('Videos') : clips.length ? html`${ui.secTitle('Videos')}<div class="lz-vids">${clips.map((c) => key(c.id, so.mediaCard({ poster: c.poster, title: c.title, sub: c.dayText, href: clipHref(c) })))}</div>` : nothing}
    ${w && nm && !clips.length && !list.length ? emptyCard('News', 'No stories or videos yet') : nothing}`;
}
function newsTop(lk, app) {
  const { nm, list } = articles(lk);
  if (!nm || !list.length) return nothing;
  return html`${ui.secTitle('Latest news', { action: { label: 'See all', href: app.href('league', { league: lk, section: 'news' }) } })}${story(list[0])}`;
}

/* ---------------------------------------------------------------- recruits */
/** recruitsBlock(gender, app, {choose}): the class rankings for boys or girls (Boys / Girls pills when choose), the class
    dropdown and FotMob's list rows. Shared with the Leagues tab's High school recruits page. */
export function recruitsBlock(gender, app, { choose = false, state = null } = {}) {
  const s = state || st('ncaam');
  const g = choose ? s.gender || gender : gender;
  const opts = { gender: g };
  if (s.cls[g]) opts.cls = s.cls[g];
  const q = query('recruits', opts);
  const m = q.data ? recruitsModel(q.data) : null;
  const tools = ui.toolRow(choose ? ui.choicePills([{ key: 'boys', label: 'Boys' }, { key: 'girls', label: 'Girls' }], g, (k) => { s.gender = k; app.update(); }, 'Recruits') : null,
    m && m.classes.length ? ui.menuPill({ label: 'Class', value: m.cls, options: m.classes, onPick: (v) => { s.cls[g] = v; app.update(); } }) : null);
  if (!m) return html`${tools}${q.status === 'error' ? emptyCard('Recruits', 'Recruits did not load') : loading('Recruits')}`;
  return html`${tools}${ui.card({ title: `${m.genderLabel}, class of ${m.cls}`, aside: m.rows.length ? `${m.rows.length} players` : null, flush: true,
    body: html`${m.empty ? ui.empty('No rankings for this class yet') : m.rows.map((r) => key(r.id || r.rank + r.name, ui.statRow({
      rank: r.rankText, player: { name: { full: r.name }, photo: r.photo, jersey: null }, team: null, title: r.name,
      sub: [r.position, r.heightText, r.school].filter(Boolean).join(', '), href: r.href, value: ui.commitLine(r) })))}
      ${ui.footNote([m.sourceText, m.updatedText].filter(Boolean).join(', ') || null)}` })}`;
}
/** presetRecruitClass(lk, cls): the class the Recruits section of a college league opens on (round 6 AD: from a recruit's class card) */
export function presetRecruitClass(lk, cls) { if (GENDER[lk] && cls) st(lk).cls[GENDER[lk]] = String(cls); }
const recruitsTab = (lk, app) => html`${newsSection('recruiting', lk, app)}${recruitsBlock(GENDER[lk], app, { state: st(lk) })}`;

/* ---------------------------------------------------------------- bracket tab: a card per event that opens its bracket */
function bracketTab(lk) {
  return eventsOf(lk).map((ev) => key(ev, ui.card({ title: EVENTS[ev].label, mark: ui.leagueMark(lk), href: `#bracket/${ev}`,
    body: html`<p class="lgp-bt">${ev === 'nba' ? 'Every series, seeds and series scores. Before the playoffs: if the playoffs started today.' : ev === 'nbacup' ? 'The knockout rounds in Las Vegas.' : 'The tournament, round by round.'}</p>` })));
}

const overview = (lk, app) => html`${featured(lk, app)}${standingsTop(lk, app)}${topPlayers(lk, app)}${newsTop(lk, app)}${injuriesCard(lk, app)}`;

/* the season chip under the header: the seasons the leaders feed has (Stats follows it) */
function seasonChip(lk, app) {
  const { b } = baseBoard(lk);
  if (!b || !b.seasons || !b.seasons.length) return nothing;
  const s = st(lk);
  const cur = String(s.season || b.seasons[0].year);
  const label = (x) => shortSeason(x.label) || x.label;
  return so.chips([{ label: 'Season', lead: ui.leagueMark(lk), value: cur, options: b.seasons.map((x) => ({ key: String(x.year), label: label(x) })),
    onPick: (v) => { const yr = +v; s.season = yr === b.seasons[0].year ? null : yr; app.update(); } }]);
}

/* ---------------------------------------------------------------- page */
export function view(route, app) {
  const lk = route.params.league;
  if (!LEAGUES.includes(lk)) return html`<div class="pf">${ui.card({ title: 'League', body: ui.empty('No such league') })}</div>`;
  const secs = sections(lk);
  const want = ALIAS[route.params.section] || route.params.section;
  const sel = secs.some((x) => x.key === want && x.available !== false) ? want : 'overview';
  const cat = sel === 'stats' ? route.params.cat : null;
  const on = follows.isLeagueFollowed(lk);
  const body = cat ? fullList(lk, cat, app) : sel === 'games' ? games(lk, app) : sel === 'standings' ? standingsTab(lk, app) : sel === 'bracket' ? bracketTab(lk)
    : sel === 'stats' ? stats(lk, app) : sel === 'injuries' ? injuriesTab(lk) : sel === 'news' ? newsTab(lk) : sel === 'recruits' ? recruitsTab(lk, app) : overview(lk, app);
  return html`<div class="pf lgp" data-league=${lk}>
    ${so.sofaHead({ kind: 'league', back: () => app.back(), name: NAME[lk], noBell: true, following: on, onFollow: () => follows.toggleLeague(lk),
      lead: html`<span class="lgp-mk">${ui.leagueMark(lk, 'league')}</span>`, mini: ui.leagueMark(lk, 'xs'), sub: so.scopeLine(SCOPE[lk], !isCollege(lk)),
      tabs: secs, selected: sel, onPick: (k) => app.navigate(app.href('league', { league: lk, section: k === 'overview' ? undefined : k }), { replace: true }) })}
    ${sel === 'overview' || sel === 'stats' ? seasonChip(lk, app) : nothing}
    <div class="stack">${body}</div></div>`;
}

/* ---------------------------------------------------------------- round 6 AA: the Games tab's LEAGUES side
   Ray (Dec 6): no Leagues tab; the Games tab's GAMES / LEAGUES switch shows the league picked in the band's strip
   directly. Its sections are this page's without Overview and Games (the GAMES side has them): Standings, Leaders,
   Injuries (pro leagues), News, Bracket (where the league has one), Recruits (college), as a secondary pill row that
   reopens on the last one used. */
const SIDE_KEY = 'rivl:leagues:section';
export function sideSections(lk) {
  return [{ key: 'standings', label: 'Standings' }, { key: 'stats', label: 'Leaders' }, { key: 'injuries', label: 'Injuries' },
    { key: 'news', label: 'News' }, { key: 'bracket', label: 'Bracket', available: eventsOf(lk).length > 0 }, { key: 'recruits', label: 'Recruits', available: isCollege(lk) }]
    .filter((x) => x.available !== false);
}
const lastSection = () => { try { return localStorage.getItem(SIDE_KEY); } catch (e) { return null; } };
const keepSection = (k) => { try { localStorage.setItem(SIDE_KEY, k); } catch (e) { /* private mode */ } };
/** leagueSide(lk, section, app, onSection): the section pills and the chosen section for one league. section: the
    address's (else the last one used, else Standings); onSection(key) moves the address. */
export function leagueSide(lk, section, app, onSection) {
  const secs = sideSections(lk);
  const ok = (k) => secs.some((x) => x.key === k);
  if (section && ok(section) && section !== lastSection()) keepSection(section);
  const want = section && ok(section) ? section : lastSection();
  const sel = ok(want) ? want : 'standings';
  const body = sel === 'standings' ? standingsTab(lk, app) : sel === 'stats' ? stats(lk, app) : sel === 'injuries' ? injuriesTab(lk)
    : sel === 'news' ? newsTab(lk) : sel === 'bracket' ? bracketTab(lk) : recruitsTab(lk, app);
  return html`<div class="lgs" data-league=${lk} data-section=${sel}>
    ${so.pills(secs, sel, (k) => { keepSection(k); onSection(k); }, NAME[lk] + ' sections')}
    ${sel === 'stats' ? seasonChip(lk, app) : nothing}
    <div class="lgs-b">${body}</div></div>`;
}

/* With All in the strip: a compact list of the leagues; a tap picks that league in the strip (its address is the
   LEAGUES side for that league, and the strip's choice follows the address) */
const SIDE_LIST = [
  { key: 'nba', name: 'NBA', scope: 'USA, men' },
  { key: 'wnba', name: 'WNBA', scope: 'USA, women' },
  { key: 'unrivaled', name: 'Unrivaled', scope: 'USA, women, 3-on-3 winter league', href: '#unr', sub: true },
  { key: 'ncaam', name: 'NCAAM', scope: "NCAA Division I men's" },
  { key: 'ncaaw', name: 'NCAAW', scope: "NCAA Division I women's" },
  { key: 'hs', name: 'High school recruits', scope: 'Boys and girls, class rankings and commitments', href: '#leagues/recruits' },
];
export function leagueList(app, section) {
  const keep = section && section !== 'recruits' ? section : undefined;
  const pro = section === 'injuries';
  return html`<section class="card lgl" aria-label="Leagues">${SIDE_LIST.filter((l) => !pro || l.key === 'nba' || l.key === 'wnba').map((l) => key(l.key, html`
    <a class=${'lgl-r' + (l.sub ? ' is-sub' : '')} href=${l.href || app.href('leagues', { league: l.key, section: keep })} data-league=${l.key}>
      <span class="lgl-mk">${l.key === 'hs' ? html`<span class="lgl-hs">${ui.icon('graduation-cap')}</span>` : ui.leagueMark(l.key, 'league')}</span>
      <span class="lgl-tx"><span class="lgl-nm">${l.name}</span><span class="lgl-sc">${l.scope}</span></span>
      ${ui.glyph('chevronRight', { cls: 'gly gly--s lgl-chev' })}</a>`))}</section>`;
}

/* High school recruits (the list's last row, #leagues/recruits, the old #stats/recruits): commitments, stories and the
   class rankings for boys and girls */
const HS = { gender: null, cls: {} };
export const hsRecruits = (app) => html`<div class="lgs" data-section="recruits">${newsSection('recruiting', 'all', app)}${recruitsBlock('boys', app, { choose: true, state: HS })}</div>`;
