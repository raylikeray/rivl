/* Team page (#team/<lk>/<id>[/<section>]), FotMob's team page: team colour band with the logo, name, record line and
   Follow, text tabs Overview, Games, Standings, Roster, Stats. Header option A, B or C comes from html.hdr-a|b|c.
   page() is shared with Unrivaled clubs (screens/unrivaled.js). */
import { html, nothing, key } from '../core/html.js';
import { query, peek } from '../core/data.js';
import * as follows from '../core/follows.js';
import * as ui from '../ui/components/index.js';
import { team as teamModel, seasonList, seasonCalendar } from '../models/team.js';
import { face, loadingPage, errorPage } from './player.js';
import { standingsBoard, groupsWith } from '../models/standings.js';

const ALIAS = { schedule: 'games', matches: 'games', table: 'standings', squad: 'roster', injuries: 'overview' };
export const sectionOf = (s) => ALIAS[s] || s || 'overview';
const LEAGUE_SHORT = { nba: 'NBA', wnba: 'WNBA', ncaam: "Men's college", ncaaw: "Women's college", unrivaled: 'Unrivaled' };

export function title(route) {
  const p = route.params || {};
  const e = p.league && p.id ? peek('team', p.league, p.id) : null;
  const t = e && e.data && e.data.header && e.data.header.team;
  return (t && (t.displayName || t.name)) || 'Team';
}

const num = (t) => { const v = parseFloat(t); return Number.isFinite(v) ? v : null; };
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');

function sections(m) {
  return [
    { key: 'overview', label: 'Overview' },
    { key: 'games', label: 'Games' },
    { key: 'standings', label: 'Standings', available: m.league === 'unrivaled' ? !!m.standing : true },
    { key: 'roster', label: 'Roster' },
    { key: 'stats', label: 'Stats', available: m.league !== 'unrivaled' || m.roster.length > 0 },
  ];
}

/* ---------- pieces ---------- */
function scoreOf(g, teamId) {
  const us = g.home && g.home.id === teamId ? g.home : g.away, them = us === g.home ? g.away : g.home;
  return us && them && us.score != null && them.score != null ? us.score + '-' + them.score : null;
}
function formItems(m) {
  return m.schedule.filter((g) => g.isFinal && g.won != null).slice(-5)
    .map((g) => ({ id: g.id, letter: g.won ? 'W' : 'L', scoreText: scoreOf(g, m.header.team.id), opponent: g.opponent, opponentText: g.opponentText, href: g.href }));
}
const resultOf = (g) => (g.isFinal && g.won != null ? (g.won ? 'W' : 'L') : null);

/* r3 (c): Top players read the same season line as the player page and Search (RV.player's seasonAverages, the freshest);
   the roster's numbers stand in only until that answer is in, or when it has none */
function freshStat(lk, r, k) {
  if (!r.player || !r.player.id) return null;
  const q = query('player', lk, String(r.player.id));
  const st = q.data && q.data.seasonAverages ? (q.data.seasonAverages.stats || []).find((x) => x.key === k) : null;
  return st && st.value != null && isFinite(+st.value) ? { value: +st.value, text: st.text || String(st.value) } : null;
}
function topCards(m) {
  const team = m.header.team; const lk = team.league;
  const by = (k, label) => {
    const rows = m.roster.filter((r) => num(r.stats[k]) != null && (num(r.stats.gp) == null || num(r.stats.gp) > 0))
      .sort((a, b) => num(b.stats[k]) - num(a.stats[k])).slice(0, 3)
      .map((r) => { const f = freshStat(lk, r, k); return f ? Object.assign({}, r, { stats: Object.assign({}, r.stats, { [k]: f.text }), fresh: f.value }) : r; })
      .sort((a, b) => num(b.stats[k]) - num(a.stats[k]));
    if (!rows.length) {
      const l = m.leaders.find((x) => x.key === k);
      return l ? { label, first: { player: face(l.player), team, value: l.valueText, href: l.player.href } } : null;
    }
    const [f, ...rest] = rows;
    return { label, first: { player: face(f.player), team, value: f.stats[k], href: f.player.href },
      rest: rest.slice(0, 2).map((r) => ({ player: face(r.player), team, value: r.stats[k], href: r.player.href })) };
  };
  return [by('pts', 'Points per game'), by('reb', 'Rebounds per game'), by('ast', 'Assists per game')].filter(Boolean);
}

function groupOf(st, teamId) {
  if (!st) return null;
  if (Array.isArray(st)) return { name: 'Unrivaled', rows: st };
  return (st.groups || []).find((g) => (g.rows || []).some((r) => r.team && r.team.id === teamId)) || null;
}

/* Round 5, stream M: Sofascore's standings board, this team's row green. The Overview shows its conference card cut to
   five rows around the team; the Standings tab shows the whole board with its pills (college: the team's conference). */
function boardOf(m, ctx) {
  if (m.league === 'unrivaled' || !ctx.standings || Array.isArray(ctx.standings)) return null;
  const b = standingsBoard(ctx.standings, { mode: ctx.getState('sbMode') || undefined });
  return b.empty ? null : b;
}
function boardExcerpt(m, ctx) {
  const b = standingsBoard(ctx.standings, {}); const id = String(m.header.team.id);
  const g = groupsWith(b, [id])[0]; if (!g) return nothing;
  const rows = g.sections.flatMap((x) => x.rows); const i = Math.max(0, rows.findIndex((r) => r.teamId === id));
  const from = Math.max(0, Math.min(i - 2, rows.length - 5)); const keep = new Set(rows.slice(from, from + 5));
  const cut = Object.assign({}, g, { sections: g.sections.map((x) => Object.assign({}, x, { rows: x.rows.filter((r) => keep.has(r)) })).filter((x) => x.rows.length) });
  return html`<div class="sb sb-ex"><div class="sb-grp">${ui.sbCard({ board: b, group: cut, hi: { [id]: 'mine' } })}${ui.seeAll({ href: ctx.sectionHref('standings') })}</div></div>`;
}
function boardTab(m, b, ctx) {
  const id = String(m.header.team.id);
  return ui.standingsBoard({ board: b, hi: { [id]: 'mine' }, groups: b.college ? groupsWith(b, [id]) : null, pills: !b.college,
    onMode: (k) => { ctx.setState({ sbMode: k }); ctx.update(); } });
}

function standingsCard(m, group, { excerpt, ctx }) {
  const id = m.header.team.id;
  const rows = group.rows;
  let show = rows;
  if (excerpt) {
    const i = Math.max(0, rows.findIndex((r) => r.team && r.team.id === id));
    const from = Math.max(0, Math.min(i - 2, rows.length - 5));
    show = rows.slice(from, from + 5);
  }
  const view = excerpt ? 'short' : ctx.getState('table') || 'short';
  const title = [LEAGUE_SHORT[m.league], group.name !== 'Unrivaled' ? group.name : null].filter(Boolean).join(', ');
  const teamHref = (t) => (t && t.id ? (m.league === 'unrivaled' ? `#unr/club/${t.id}` : `#team/${m.league}/${t.id}`) : null);
  const card = ui.card({ title, mark: ui.leagueMark(m.league), href: excerpt ? ctx.sectionHref('standings') : null, flush: true,
    body: html`${ui.standings({ rows: show, view, highlight: id, caption: title, teamHref })}${!excerpt && rows.some((r) => r.zone) ? ui.legend([{ zone: 'playoff', label: 'Playoffs' }, { zone: 'play-in', label: 'Play-in' }].filter((z) => rows.some((r) => r.zone === z.zone))) : nothing}` });
  if (excerpt) return card;
  return html`${ui.segmented({ items: [{ key: 'short', label: 'Short' }, { key: 'full', label: 'Full' }, { key: 'form', label: 'Form' }], selected: view, label: 'Table view',
    onPick: (k) => { ctx.setState({ table: k }); ctx.update(); } })}${card}`;
}

function injuriesCard(m) {
  if (!m.injuries.length) return nothing;
  return ui.card({ title: 'Injuries', aside: plural(m.injuries.length, 'player'), flush: true, body: m.injuries.map((r) => ui.injuryRow({
    player: face(r.player), team: m.header.team, name: r.player.name, status: r.statusText, severity: r.severity, detail: r.line, note: r.comment ? String(r.comment).replace(/\.$/, '') : null, trail: r.ppgText, href: r.player.href })) });
}

/* ---------- tabs ---------- */
function overview(m, ctx) {
  const g = m.live || m.next;
  const form = formItems(m);
  const tops = topCards(m);
  const group = groupOf(ctx.standings, m.header.team.id);
  const news = m.news.slice(0, 3);
  return html`
    ${g ? ui.card({ title: m.live ? 'Live now' : 'Next game', aside: m.live ? null : g.dayText, href: g.href, body: ui.nextCard({ game: g, href: g.href }) })
      : ui.card({ title: 'Next game', body: ui.empty(m.schedule.length ? 'No game left on the schedule' : 'No games on the schedule yet') })}
    ${form.length ? ui.card({ title: 'Team form', href: ctx.sectionHref('games'), body: ui.teamForm(form) }) : nothing}
    ${m.last ? ui.card({ title: 'Last game', aside: m.last.dayText, href: m.last.href, flush: true, body: ui.matchRow(m.last, { href: m.last.href, result: resultOf(m.last) }) }) : nothing}
    ${tops.length ? ui.topPlayers({ title: 'Top players', href: ctx.sectionHref('stats'), cards: tops }) : nothing}
    ${boardOf(m, ctx) ? boardExcerpt(m, ctx) : group ? standingsCard(m, group, { excerpt: true, ctx }) : nothing}
    ${injuriesCard(m)}
    ${news.length ? html`${ui.secTitle('News')}<div class="na-list">${news.map((n) => ui.listArticle({ image: n.image, headline: n.headline, source: 'ESPN', when: n.dayText, href: `#article/${m.league}/${n.id}` }))}</div>` : nothing}`;
}

/* Round 5, stream G: Sofascore's Games tab. List (first) or Calendar; the list is the whole season the schedule feed
   sends, opened at today, with a filter of the competitions in it; the calendar is a month grid. */
const SCH = new Map();   // per team: {view, filter, month}
function games(m, ctx) {
  const k = m.league + ':' + m.id;
  const S = SCH.get(k) || { view: 'list', filter: 'all', month: null }; SCH.set(k, S);
  const list = seasonList(m, { filter: S.filter });
  const listKey = k + ':' + list.filter;
  const pick = (v, sch) => { if (v === S.view) return; S.view = v; if (v === 'list') ui.forgetSchedule(listKey); ctx.update(); if (v === 'calendar') ui.schedTop(sch); };
  const filt = (f) => { S.filter = f; ui.forgetSchedule(k + ':' + f); ctx.update(); };
  let body;
  if (S.view === 'calendar') {
    const cal = seasonCalendar(m, {});
    const month = S.month && cal.months.some((x) => x.key === S.month) ? S.month : cal.current;
    body = ui.seasonCalendar({ cal, month, league: m.league, onMonth: (x) => { S.month = x; ctx.update(); } });
  } else body = ui.seasonList({ list, league: m.league, listKey });
  if (ctx.afterRender) ctx.afterRender();
  return html`<div class="sch" data-view=${S.view}>
    <div class="sch-bar">${ui.schedSwitch({ view: S.view, onPick: pick })}
      ${S.view === 'list' && list.competitions.length ? ui.schedFilter({ competitions: list.competitions, filter: list.filter, onPick: filt }) : nothing}</div>
    ${body}${ui.todayPill()}</div>`;
}

function standingsTab(m, ctx) {
  const b = boardOf(m, ctx);
  if (b && groupsWith(b, [String(m.header.team.id)]).length) return boardTab(m, b, ctx);
  const group = groupOf(ctx.standings, m.header.team.id);
  if (group) return standingsCard(m, group, { excerpt: false, ctx });
  if (ctx.standingsLoading) return ui.card({ title: 'Standings', body: ui.skeleton('list', 5) });
  return ui.card({ title: 'Standings', body: ui.empty(m.standing && m.standing.text ? m.standing.text : 'Not in a standings table') });
}

const POS = [['G', 'Guards'], ['F', 'Forwards'], ['C', 'Centers']];
function roster(m) {
  const team = m.header.team;
  if (!m.roster.length) return ui.card({ title: 'Roster', body: ui.empty('No roster yet') });
  const groupKey = (r) => { const p = String(r.player.position || r.position || '').toUpperCase(); return p.startsWith('G') || p === 'PG' || p === 'SG' ? 'G' : p.startsWith('F') || p === 'SF' || p === 'PF' ? 'F' : p.startsWith('C') ? 'C' : '?'; };
  const groups = [...POS, ['?', 'Players']].map(([k, label]) => ({ label, rows: m.roster.filter((r) => groupKey(r) === k) })).filter((g) => g.rows.length);
  return html`${groups.map((g) => ui.card({ title: g.label, aside: String(g.rows.length), flush: true, body: g.rows.map((r) => key(r.player.id || r.player.name, ui.squadRow({
    player: face(r.player), team, title: r.player.name, href: r.player.href,
    sub: [g.label === 'Players' ? r.position : null, r.heightText, r.ageText ? r.ageText + ' years' : r.classText, r.ratingText ? 'Rating ' + r.ratingText : null].filter(Boolean).join(', ') || null,
    number: r.number ? r.number.replace('#', '') : null, badge: r.injury ? r.injury.statusText : null }))) }))}
    ${m.rosterNote ? html`<p class="pf-note">${m.rosterNote}</p>` : nothing}`;
}

const PCOLS = [['gp', 'GP'], ['min', 'MIN'], ['pts', 'PTS'], ['reb', 'REB'], ['ast', 'AST'], ['stl', 'STL'], ['blk', 'BLK'], ['fgPct', 'FG%'], ['tpPct', '3P%'], ['ftPct', 'FT%']];
function stats(m) {
  const team = m.header.team, st = m.stats;
  const parts = [];
  if (m.leaders.length) parts.push(ui.card({ title: 'Team leaders', flush: true, body: m.leaders.map((l) => ui.listRow({ lead: { player: face(l.player), team }, title: l.player.name, sub: l.label, trail: l.valueText, href: l.player.href })) }));
  if (st.ratings) parts.push(ui.statCard({ title: 'Ratings', aside: st.ratings.paceText ? 'Pace ' + st.ratings.paceText : null, items: [{ label: 'Offense', value: st.ratings.offenseText }, { label: 'Defense', value: st.ratings.defenseText }, { label: 'Net', value: st.ratings.netText, pill: true }] }));
  if (st.perGame.length) parts.push(ui.statCard({ title: 'Per game', items: st.perGame.map((x) => ({ label: x.label, value: x.text })) }));
  st.groups.forEach((g) => parts.push(ui.card({ title: g.label, aside: st.ofText ? 'Rank ' + st.ofText : null, flush: true, body: g.rows.map((r) => ui.listRow({ title: r.label, sub: r.rankText, trail: r.text })) })));
  if (m.splits.length) parts.push(ui.card({ title: 'Record', flush: true, body: m.splits.map((x) => ui.listRow({ title: x.label, trail: x.text })) }));
  const players = m.roster.filter((r) => PCOLS.some(([k]) => k !== 'gp' && r.stats[k] != null));
  if (players.length) {
    const columns = PCOLS.map(([k, label]) => ({ key: k, label }));
    parts.push(ui.card({ title: 'Player stats', aside: m.roster[0] && m.roster[0].seasonLabel ? m.roster[0].seasonLabel : null, flush: true, body: ui.statTable({ caption: 'Player stats', columns, sort: 'pts',
      sections: [{ label: 'Player', rows: players.slice().sort((a, b) => (num(b.stats.pts) || 0) - (num(a.stats.pts) || 0)).map((r) => ({ name: r.player.short || r.player.name, cells: r.stats })) }] }) }));
  }
  return parts.length ? parts : ui.card({ title: 'Stats', body: ui.empty('No stats yet this season') });
}

/** page(model, ctx): ctx {section, onSection, sectionHref, back, following, onFollow, standings, standingsLoading, getState, setState, update} */
export function page(m, ctx) {
  const h = m.header;
  const secs = sections(m);
  const sel = secs.some((s) => s.key === ctx.section && s.available !== false) ? ctx.section : 'overview';
  const line = [h.rankText && m.league !== 'unrivaled' ? h.rankText : null, h.recordText, h.standingText].filter(Boolean).join(', ') || h.leagueLabel;
  const body = sel === 'games' ? games(m, ctx) : sel === 'standings' ? standingsTab(m, ctx) : sel === 'roster' ? roster(m) : sel === 'stats' ? stats(m) : overview(m, ctx);
  return html`<div class="pf">
    ${ui.teamHeader({ team: h.team, line, sections: secs, selected: sel, onPick: ctx.onSection, following: ctx.following, onFollow: ctx.onFollow, back: ctx.back })}
    <div class="stack">${body}</div></div>`;
}

export function view(route, app) {
  const { league: lk, id } = route.params;
  const back = () => app.back();
  const q = query('team', lk, id);
  if (!q.data) return q.status === 'error' ? errorPage(back, 'This team could not be loaded') : loadingPage(back);
  const m = teamModel(q.data);
  if (!m.header) return errorPage(back, 'No team found');
  const section = sectionOf(route.params.section);
  const sq = section === 'overview' || section === 'standings' ? query('standings', lk) : null;
  return page(m, {
    section, back,
    onSection: (k) => app.navigate(app.href('team', { league: lk, id, section: k === 'overview' ? undefined : k }), { replace: true }),
    sectionHref: (k) => app.href('team', { league: lk, id, section: k }),
    following: follows.hasTeam(lk, id),
    onFollow: () => follows.toggleTeam(lk, id),
    standings: sq && sq.data, standingsLoading: !!sq && sq.status === 'loading',
    getState: (k) => app.getState(k), setState: (p) => app.setState(p), update: () => app.update(),
    afterRender: () => requestAnimationFrame(ui.syncSchedule),
  });
}
