/* Team page (#team/<lk>/<id>[/<section>]), FotMob's team page: team colour band with the logo, name, record line and
   Follow, text tabs Overview, Games, Standings, Roster, Stats. Header option A, B or C comes from html.hdr-a|b|c.
   page() is shared with Unrivaled clubs (screens/unrivaled.js). */
import { clipHref } from '../core/cliplink.js';   // round 6 AD: a video card opens that clip in Watch
import { html, nothing, key } from '../core/html.js';
import { teamName } from '../ui/components/util.js';
import { query, peek, later } from '../core/data.js';
import { coachRow, openCoachCard, transactionsView } from '../ui/components/people.js';
import * as follows from '../core/follows.js';
import * as ui from '../ui/components/index.js';
import { team as teamModel, seasonList, seasonCalendar } from '../models/team.js';
import { face, loadingPage, errorPage } from './player.js';
import * as so from '../ui/components/sofa.js';
import { standingsBoard as boardModel, groupsWith } from '../models/standings.js';
import { clipItem } from '../models/watch.js';

const ALIAS = { overview: 'details', schedule: 'games', matches: 'games', table: 'standings', squad: 'roster', injuries: 'details', stats: 'statistics', top: 'top', videos: 'media', news: 'media' };
export const sectionOf = (s) => ALIAS[s] || s || 'details';
const LEAGUE_SHORT = { nba: 'NBA', wnba: 'WNBA', ncaam: "Men's college", ncaaw: "Women's college", unrivaled: 'Unrivaled' };

export function title(route) {
  const p = route.params || {};
  const e = p.league && p.id ? peek('team', p.league, p.id) : null;
  const t = e && e.data && e.data.header && e.data.header.team;
  return (t && (t.displayName || t.name)) || 'Team';
}

const num = (t) => { const v = parseFloat(t); return Number.isFinite(v) ? v : null; };
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many || one + 's');

function sections(m, ctx) {
  return [
    { key: 'details', label: 'Details' },
    { key: 'games', label: 'Games' },
    { key: 'standings', label: 'Standings', available: m.league === 'unrivaled' ? !!m.standing : true },
    { key: 'roster', label: 'Roster' },
    { key: 'top', label: 'Top players', available: m.roster.length > 0 || m.leaders.length > 0 },
    { key: 'statistics', label: 'Stats',   /* round 6 AD: one word per thing (Stats, News); the keys stay, so old addresses work */
      available: !!(m.stats.groups.length || m.stats.perGame.length || m.stats.ratings) },
    { key: 'media', label: 'News', available: m.news.length > 0 || (ctx && ctx.videos && ctx.videos.length > 0) },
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

/* r3 (c): Top players read the same season line as the player page and Search (RV.player's seasonAverages, the freshest);
   the roster's numbers stand in only until that answer is in, or when it has none */
function freshStat(lk, r, k) {
  if (!r.player || !r.player.id) return null;
  const q = query('player', lk, String(r.player.id));
  const st = q.data && q.data.seasonAverages ? (q.data.seasonAverages.stats || []).find((x) => x.key === k) : null;
  return st && st.value != null && isFinite(+st.value) ? { value: +st.value, text: st.text || String(st.value) } : null;
}
function groupOf(st, teamId) {
  if (!st) return null;
  if (Array.isArray(st)) return { name: 'Unrivaled', rows: st };
  return (st.groups || []).find((g) => (g.rows || []).some((r) => r.team && r.team.id === teamId)) || null;
}

/* Round 5, stream M: Sofascore's standings board, this team's row green. The Overview shows its conference card cut to
   five rows around the team; the Standings tab shows the whole board with its pills (college: the team's conference). */
function boardExcerpt(m, ctx) {
  const b = ctx.board || boardModel(ctx.standings, {}); const id = String(m.header.team.id);
  const g = groupsWith(b, [id])[0]; if (!g) return nothing;
  const rows = g.sections.flatMap((x) => x.rows); const i = Math.max(0, rows.findIndex((r) => r.teamId === id));
  const from = Math.max(0, Math.min(i - 2, rows.length - 5)); const keep = new Set(rows.slice(from, from + 5));
  const cut = Object.assign({}, g, { sections: g.sections.map((x) => Object.assign({}, x, { rows: x.rows.filter((r) => keep.has(r)) })).filter((x) => x.rows.length) });
  return html`<div class="sb sb-ex"><div class="sb-grp">${ui.sbCard({ board: b, group: cut, hi: { [id]: 'mine' } })}${ui.seeAll({ href: ctx.sectionHref('standings') })}</div></div>`;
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
const USA = ['nba', 'wnba', 'unrivaled'];
function scopeText(m) {
  const h = m.header;
  if (USA.includes(m.league)) return 'USA';
  return h.conferenceText || (h.standingText ? h.standingText.replace(/^.* in (the )?/, '') : null) || h.leagueLabel || LEAGUE_SHORT[m.league];
}

/* Team leaders (round 11): the first four of the team's leaders (points, rebounds, assists, then the next), value and who,
   each opening the player; the head opens Stats */
function leadersCard(m, ctx) {
  const L = (m.leaders || []).filter((l) => l && l.player && l.valueText != null).slice(0, 4);
  if (!L.length) return nothing;
  const href = sections(m, ctx).some((x) => x.key === 'top' && x.available !== false) ? ctx.sectionHref('top') : null;
  return ui.card({ title: 'Team leaders', aside: href ? 'All' : null, href, body: html`<div class="tld">${L.map((l) => key(l.label, html`<a class="tld-i" href=${l.player.href || null}>
    <span class="tld-k">${l.label}</span><b class="tld-v">${l.valueText}</b><span class="tld-p">${l.player.short || l.player.name}</span></a>`))}</div>` });
}

/* round 11 (the information order): Details reads the next game (or the live one) and the last game, Injuries, Team
   leaders, Form, the team's own conference table, then videos and the record splits. The Info card is gone: record,
   standing and streak are in the header. */
function details(m, ctx) {
  const team = m.header.team;
  const first = m.live || m.next;
  const last = m.last && (!first || m.last.id !== first.id) ? m.last : null;
  const form = formItems(m);
  const vids = ctx.videos || [];
  const big = (g, text) => so.bigGame({ game: g, teamId: team.id, href: g.href, head: { mark: ui.leagueMark(m.league), text } });
  const board = ctx.board;
  const mine = board ? groupsWith(board, [String(m.header.team.id)]) : [];
  return html`<div class="stack">
    ${first ? big(first, m.live ? 'Live now' : 'Next game') : nothing}
    ${last ? big(last, 'Last game') : nothing}
    ${!first && !last ? ui.card({ title: 'Next game', body: ui.empty(m.schedule.length ? 'No game left on the schedule' : 'No games on the schedule yet') }) : nothing}
    ${injuriesCard(m)}
    ${leadersCard(m, ctx)}
    ${form.length ? so.recentForm(form) : nothing}
    ${mine.length ? boardExcerpt(m, ctx)
      : ctx.standings && Array.isArray(ctx.standings) ? (() => { const gr = groupOf(ctx.standings, team.id); return gr ? standingsCard(m, gr, { excerpt: true, ctx }) : nothing; })() : nothing}
    ${vids.length ? so.explore({ text: 'Explore videos, news, facts, and more about this team.', href: ctx.sectionHref('media'),
      clips: vids.slice(0, 2).map((v) => ({ poster: v.poster, title: v.title, href: clipHref(v) })), more: Math.max(0, vids.length - 2) }) : nothing}
    ${m.splits.length ? so.rowsCard('Record', m.splits.map((x) => ({ label: x.label, value: x.text }))) : nothing}
  </div>`;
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
  const board = ctx.board;
  if (board && board.groups.length) {
    const id = String(m.header.team.id);
    /* round 11: the team's own conference (or division) first; college shows only its own */
    const own = groupsWith(board, [id]);
    const order = board.college ? own : own.length ? [...own, ...board.groups.filter((g) => !own.includes(g))] : null;
    return html`<div class="pf-sb">${ui.standingsBoard({ board, hi: { [id]: 'mine' }, groups: order, pills: !board.college,
      onMode: (k) => { ctx.setState({ sbMode: k }); ctx.update(); },
      teamHref: (r) => (r.teamId ? `#team/${m.league}/${r.teamId}` : null) })}</div>`;
  }
  const group = groupOf(ctx.standings, m.header.team.id);
  if (group) return html`<div class="stack">${standingsCard(m, group, { excerpt: false, ctx })}</div>`;
  if (ctx.standingsLoading) return html`<div class="stack">${ui.card({ title: 'Standings', body: ui.skeleton('list', 5) })}</div>`;
  return html`<div class="stack">${ui.card({ title: 'Standings', body: ui.empty(m.standing && m.standing.text ? m.standing.text : 'Not in a standings table') })}</div>`;
}

/* ---------- Roster (round 11): Depth chart (NBA, first), General, Age, Height, Previous club; a coach card on top of the
   lists; rows: white-disc headshot, name, number, position and the country's round flag with its code ---------- */
const POS = [['G', 'Guard'], ['F', 'Forward'], ['C', 'Center']];
const groupKey = (r) => { const p = String(r.player.position || r.position || '').toUpperCase(); return /^G|PG|SG/.test(p) ? 'G' : /^F|SF|PF/.test(p) ? 'F' : /^C/.test(p) ? 'C' : '?'; };
const inches = (t) => { const x = /(\d+)'\s*(\d+)/.exec(String(t || '')); return x ? +x[1] * 12 + +x[2] : null; };
const sevOf = (r) => (r && r.injury ? (/out/i.test(r.injury.statusText || '') ? 'is-out' : 'is-dtd') : '');
const flag = (c) => (c ? html`<span class="rr-fl"><span class="rr-flg" aria-hidden="true"><span>${c.flag}</span></span><span class="rr-flc" title=${c.name}>${c.code}</span></span>` : nothing);
/* m2: what a roster row already knows goes to the quick card, so it opens with the name, photo and team colour */
const cardSeed = (m, r) => ({ name: r.player.name, photo: r.player.photo || null, team: m.header.team, position: r.position || r.player.position || null, number: r.number || null,
  injury: r.injury ? { statusText: r.injury.statusText, severity: sevOf(r) === 'is-out' ? 3 : 1, line: r.injury.detail || null } : null });
function rosterRow(m, r, sub, ctx, withFlag) {
  const lk = m.league; const pid = r.player.id;
  const sev = sevOf(r);
  const on = pid && lk !== 'unrivaled' ? follows.hasPlayer(lk, pid) : false;
  const seed = cardSeed(m, r);
  return key(pid || r.player.name, html`<div class="rr"><a class="rr-a" href=${r.player.href || null} .rvSeed=${seed}>${ui.avatar(face(r.player), null, 'm')}</a>
    <a class="rr-tx" href=${r.player.href || null} .rvSeed=${seed}><span class="rr-n">${r.player.name}</span>${sub || (withFlag && r.country) ? html`<span class="rr-s">${sub ? html`<span>${sub}</span>` : nothing}${withFlag ? flag(r.country) : nothing}</span>` : nothing}
      ${r.injury ? html`<span class="rr-s rr-inj">${ui.statusBadge(r.injury.statusText, sev === 'is-out', 'rr-st ' + sev)}${r.injury.detail ? html`<span>${r.injury.detail}</span>` : nothing}</span>` : nothing}</a>
    ${pid && lk !== 'unrivaled' ? ui.starButton({ on, label: r.player.name, onToggle: () => { follows.togglePlayer(follows.snapshot(lk, { id: pid, name: r.player.name, photo: r.player.photo }, m.header.team)); ctx.update(); } }) : nothing}</div>`);
}
/* round 12: the coach card opens the coach sheet; its face is ESPN's coach photo when RV.coach matched this exact name
   and team (loaded when the browser is idle), else the initials */
function coachCard(m, c) {
  if (!c) return nothing;
  const team = m.header.team;
  const q = c.id && team && team.id ? later('coach', m.league, team.id, c.id, c.name) : null;
  return coachRow({ coach: c, data: q && q.data, extra: flag(c.country), onOpen: () => openCoachCard(m.league, team, c, m.header.recordText) });
}
const TX_LEAGUES = ['nba', 'wnba', 'ncaam', 'ncaaw'];
/* Sofascore's depth chart: columns Starters to 5th, rows PG to C; an injured player has a ring and a cross at the top left */
const DEPTH_COLS = ['Starters', '2nd', '3rd', '4th', '5th'];
function depthCell(m, r) {
  if (!r) return html`<span class="dc-c dc-c--none" aria-label="No player">-</span>`;
  const sev = sevOf(r);
  return key(r.player.id, html`<a class=${'dc-c' + (sev ? ' ' + sev : '')} href=${r.player.href || null} .rvSeed=${cardSeed(m, r)} aria-label=${r.player.name + (r.injury ? ', ' + r.injury.statusText : '')}>
    <span class="dc-av">${ui.avatar(face(r.player), null, 'm')}${sev ? html`<span class="dc-x" aria-hidden="true">${ui.glyph('cross')}</span>` : nothing}</span>
    <span class="dc-n">${r.player.short || r.player.name}</span></a>`);
}
function depthChart(m) {
  return html`<section class="card dc" aria-label="Depth chart"><div class="dc-g" role="table" aria-label="Depth chart">
    <div class="dc-r dc-r--h" role="row"><span class="dc-p" role="columnheader"></span>${DEPTH_COLS.map((c) => html`<span class="dc-hc" role="columnheader">${c}</span>`)}</div>
    ${m.depth.map((p) => html`<div class="dc-r" role="row"><span class="dc-p" role="rowheader" title=${p.name || p.label}>${p.label}</span>${p.slots.map((r) => html`<span role="cell">${depthCell(m, r)}</span>`)}</div>`)}</div>
    <ul class="dc-key" aria-label="Key">${[['is-out', 'Out'], ['is-dtd', 'Day to day']].map(([k, t]) => html`<li class=${'dc-k ' + k}><span class="dc-ki" aria-hidden="true">${ui.glyph('cross')}</span>${t}</li>`)}</ul></section>`;
}
function roster(m, ctx) {
  if (!m.roster.length) return html`<div class="stack">${coachCard(m, m.coach)}${ui.card({ title: 'Roster', body: ui.empty('No roster yet') })}</div>`;
  const R = m.roster;
  const views = [m.depth ? { key: 'depth', label: 'Depth chart' } : null, { key: 'general', label: 'General' },
    R.some((r) => r.ageText) ? { key: 'age', label: 'Age' } : null,
    R.some((r) => inches(r.heightText)) ? { key: 'height', label: 'Height' } : null,
    R.some((r) => r.college) ? { key: 'prev', label: 'Previous club' } : null,
    TX_LEAGUES.includes(m.league) ? { key: 'tx', label: 'Transactions' } : null].filter(Boolean);
  const v = views.some((x) => x.key === ctx.getState('rosterView')) ? ctx.getState('rosterView') : views[0].key;
  const pills = so.pills(views, v, (k) => { ctx.setState({ rosterView: k }); ctx.update(); }, 'Roster view');
  if (v === 'tx') return html`${pills}${transactionsView({ entry: query('transactions', m.league, m.header.team.id), side: ctx.getState('txSide') === 'out' ? 'out' : 'in', onSide: (k) => { ctx.setState({ txSide: k }); ctx.update(); } })}`;
  if (v === 'depth') return html`${pills}<div class="stack">${coachCard(m, m.coach)}${depthChart(m)}${m.rosterNote ? html`<p class="pf-note">${m.rosterNote}</p>` : nothing}</div>`;
  const groups = [...POS, ['?', 'Players']].map(([k, label]) => ({ label, rows: R.filter((r) => groupKey(r) === k) })).filter((g) => g.rows.length);
  const subOf = (r) => (v === 'age' ? (r.ageText ? r.ageText + ' yrs' : null) : v === 'height' ? r.heightText : v === 'prev' ? r.college
    : [r.number ? '#' + r.number.replace('#', '') : null, r.position, r.classText].filter(Boolean).join(' · ') || null);
  let avg = null;
  if (v === 'age') { const a = R.map((r) => parseFloat(r.ageText)).filter(isFinite); if (a.length) avg = ['Average age', (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) + ' yrs']; }
  if (v === 'height') { const a = R.map((r) => inches(r.heightText)).filter((x) => x); if (a.length) { const n = Math.round(a.reduce((x, y) => x + y, 0) / a.length); avg = ['Average height', Math.floor(n / 12) + "'" + (n % 12) + '"']; } }
  return html`${pills}
    <div class="stack">${coachCard(m, m.coach)}${avg ? html`<section class="card rr-avg" aria-label=${avg[0]}><span>${avg[0]}</span><b>${avg[1]}</b></section>` : nothing}
    ${groups.map((g) => html`<section class="card" aria-label=${g.label}><h2 class="rr-h">${g.label}</h2>${g.rows.map((r) => rosterRow(m, r, subOf(r), ctx, v === 'general'))}</section>`)}
    ${m.rosterNote ? html`<p class="pf-note">${m.rosterNote}</p>` : nothing}</div>`;
}

/* ---------- Top players: one card per stat we have, the top three, See all for the whole ranked list ---------- */
const TOP = [['pts', 'Points'], ['reb', 'Rebounds'], ['ast', 'Assists'], ['min', 'Minutes per game'], ['fgPct', 'Field goal %'], ['ftPct', 'Free throw %'], ['tpPct', 'Three point %'], ['stl', 'Steals'], ['blk', 'Blocks']];
function topTab(m, ctx) {
  const lk = m.header.team.league;
  const ok = (r) => num(r.stats.gp) == null || num(r.stats.gp) > 0;
  const cats = TOP.map(([k, label]) => ({ k, label, rows: m.roster.filter((r) => ok(r) && num(r.stats[k]) != null).map((r) => { const f = freshStat(lk, r, k); return f ? Object.assign({}, r, { v: f.value, t: f.text }) : Object.assign({}, r, { v: num(r.stats[k]), t: r.stats[k] }); })
    .sort((a, b) => b.v - a.v) })).filter((c) => c.rows.length);
  if (!cats.length) {
    if (!m.leaders.length) return html`<div class="stack">${ui.card({ title: 'Top players', body: ui.empty('No player numbers yet') })}</div>`;
    return html`<div class="stack">${ui.card({ title: 'Team leaders', flush: true, body: m.leaders.map((l) => ui.listRow({ lead: { player: face(l.player), team: m.header.team }, title: l.player.name, sub: l.label, trail: l.valueText, href: l.player.href })) })}</div>`;
  }
  const all = ctx.getState('topAll') || null;
  const jump = (k) => { const el = document.getElementById('tp-' + k); if (el) el.scrollIntoView({ block: 'start' }); };
  return html`${so.chips([{ label: 'League', lead: ui.leagueMark(m.league), value: m.league, options: [{ key: m.league, label: LEAGUE_SHORT[m.league] || 'League' }] },
      { label: 'Quick find', value: '', options: [{ key: '', label: 'Quick find' }].concat(cats.map((c) => ({ key: c.k, label: c.label }))), onPick: jump }])}
    <div class="stack">${cats.map((c) => { const open = all === c.k; const rows = open ? c.rows : c.rows.slice(0, 3);
      return html`<section class="card" id=${'tp-' + c.k} aria-label=${c.label}><h2 class="rr-h">${c.label}</h2>
        ${rows.map((r, i) => key(r.player.id || r.player.name, html`<div class="rr"><span class="rr-s">${i + 1}</span>${ui.avatar(face(r.player), null, 'm')}
          <a class="rr-tx" href=${r.player.href || null}><span class="rr-n">${r.player.name}</span>${r.position ? html`<span class="rr-s">${r.position}</span>` : nothing}</a><span class="rr-v">${r.t}</span></div>`))}
        ${c.rows.length > 3 ? html`<button type="button" class="see" @click=${() => { ctx.setState({ topAll: open ? null : c.k }); ctx.update(); }}>${open ? 'Show less' : 'See all'}</button>` : nothing}</section>`; })}</div>`;
}

/* ---------- Statistics: Value and the league rank badge ---------- */
function statistics(m) {
  const st = m.stats;
  const of = (st.ofText && parseInt(String(st.ofText).replace(/[^\d]/g, ''), 10)) || (m.league === 'nba' ? 30 : m.league === 'wnba' ? 15 : 360);
  const parts = [];
  if (st.perGame.length) parts.push(so.rowsCard('Summary', st.perGame.map((x) => ({ label: x.label, value: x.text }))));
  st.groups.forEach((g) => parts.push(html`<div class="stt">${so.rowsCard(g.label, g.rows.map((r) => ({ label: r.label, value: r.text, badge: so.rankBadge(r.rank, of) })))}</div>`));
  if (st.ratings) parts.push(so.rowsCard('Ratings', [{ label: 'Offensive rating', value: st.ratings.offenseText }, { label: 'Defensive rating', value: st.ratings.defenseText }, { label: 'Net rating', value: st.ratings.netText }, { label: 'Pace', value: st.ratings.paceText }].filter((x) => x.value)));
  const players = m.roster.filter((r) => PCOLS.some(([k]) => k !== 'gp' && r.stats[k] != null));
  if (players.length) {
    const columns = PCOLS.map(([k, label]) => ({ key: k, label }));
    parts.push(ui.card({ title: 'Player stats', aside: m.roster[0] && m.roster[0].seasonLabel ? m.roster[0].seasonLabel : null, flush: true, body: ui.statTable({ caption: 'Player stats', columns, sort: 'pts',
      sections: [{ label: 'Player', rows: players.slice().sort((a, b) => (num(b.stats.pts) || 0) - (num(a.stats.pts) || 0)).map((r) => ({ name: r.player.short || r.player.name, cells: r.stats })) }] }) }));
  }
  return html`<div class="stack">${parts.length ? parts : ui.card({ title: 'Stats', body: ui.empty('No stats yet this season') })}</div>`;
}
const PCOLS = [['gp', 'GP'], ['min', 'MIN'], ['pts', 'PTS'], ['reb', 'REB'], ['ast', 'AST'], ['stl', 'STL'], ['blk', 'BLK'], ['fgPct', 'FG%'], ['tpPct', '3P%'], ['ftPct', 'FT%']];

/* ---------- Media: All, Highlights, News ---------- */
function media(m, ctx) {
  const vids = ctx.videos || [];
  const have = [{ key: 'all', label: 'All' }, vids.length ? { key: 'clips', label: 'Highlights' } : null, m.news.length ? { key: 'news', label: 'News' } : null].filter(Boolean);
  const sel = have.some((x) => x.key === ctx.getState('tmMedia')) ? ctx.getState('tmMedia') : 'all';
  const v = sel !== 'news' ? vids.map((c) => so.mediaCard({ poster: c.poster, title: c.title, sub: c.dayText, href: clipHref(c) })) : [];
  const n = sel !== 'clips' ? m.news.map((x) => so.newsCard(Object.assign({ href: `#article/${m.league}/${x.id}` }, x))) : [];
  return html`${so.pills(have, sel, (k) => { ctx.setState({ tmMedia: k }); ctx.update(); }, 'News')}<div class="stack">${v}${n}</div>`;
}

/* ---------- the header (round 10): "NBA · Western Conference", then record, standing, streak and last 10 ---------- */
const LEAGUE_ABBR = { nba: 'NBA', wnba: 'WNBA', ncaam: 'NCAA Men', ncaaw: 'NCAA Women', unrivaled: 'Unrivaled' };
function confOf(m) {
  const h = m.header;
  return h.conferenceText || (h.standingText && / in (the )?/.test(h.standingText) ? h.standingText.replace(/^.* in (the )?/, '') : null);
}
function headLine(m) { const c = confOf(m); return [LEAGUE_ABBR[m.league] || m.header.leagueLabel, c && c !== 'Unrivaled' ? c : null].filter(Boolean).join(' \u00B7 '); }
const confShort = (c) => String(c || '').replace(/\s+Conference$/i, '').replace(/^Western$/i, 'West').replace(/^Eastern$/i, 'East');
function headCells(m) {
  const h = m.header, r = m.record || {}, st = m.standing;
  const sx = r.streakText || h.streakText || '', w = /^([WL])(\d+)$/.exec(sx), streak = w ? [sx, w[1], w[2]] : /^(Won|Lost)\s+(\d+)/i.exec(sx);
  const conf = confShort(confOf(m));
  return [
    { label: 'RECORD', value: h.recordText },
    { label: conf && conf !== 'Unrivaled' ? 'IN ' + conf.toUpperCase() : 'STANDING', value: st && st.positionText ? st.positionText : null },
    { label: 'STREAK', value: streak ? streak[1][0].toUpperCase() + streak[2] : null },
    { label: 'LAST 10', value: r.last10Text || null },
  ];
}

/** page(model, ctx): ctx {section, onSection, sectionHref, back, following, onFollow, standings, board, videos, standingsLoading, getState, setState, update} */
export function page(m, ctx) {
  const h = m.header;
  const secs = sections(m, ctx);
  const sel = secs.some((s) => s.key === ctx.section && s.available !== false) ? ctx.section : 'details';
  const body = sel === 'games' ? html`<div class="stack">${games(m, ctx)}</div>` : sel === 'standings' ? standingsTab(m, ctx) : sel === 'roster' ? roster(m, ctx) : sel === 'top' ? topTab(m, ctx)
    : sel === 'statistics' ? statistics(m) : sel === 'media' ? media(m, ctx) : details(m, ctx);
  const name = teamName(h.team);
  return html`<div class="pf pf--so">
    ${so.sofaHead({ kind: 'team', team: h.team, back: ctx.back, name, lead: ui.bandLogo(h.team, 'band'), mini: ui.bandLogo(h.team, 'xs'), strip: headCells(m),
      sub: so.scopeLine(headLine(m), false, m.league === 'unrivaled' ? '#unr' : '#league/' + m.league, (LEAGUE_SHORT[m.league] || scopeText(m)) + ', open the league'), tabs: secs, selected: sel, onPick: ctx.onSection,
      following: ctx.following, onFollow: ctx.onFollow })}
    <div class="pf-b" data-sec=${sel}>${body}</div></div>`;
}

export function view(route, app) {
  const { league: lk, id } = route.params;
  const back = () => app.back();
  const q = query('team', lk, id);
  if (!q.data) return q.status === 'error' ? errorPage(back, 'This team could not be loaded') : loadingPage(back);
  const m = teamModel(q.data);
  if (!m.header) return errorPage(back, 'No team found');
  const section = sectionOf(route.params.section);
  const sq = section === 'details' || section === 'standings' ? query('standings', lk) : null;
  /* the team's own clips from Watch (the same feed and the same cache as the Watch tab) */
  const wq = query('watch', { feed: 'forYou', limit: 200 });
  const videos = wq.data && Array.isArray(wq.data.clips) ? wq.data.clips.filter((c) => c.league === lk && (c.teamIds || []).map(String).includes(String(id))).map((c) => clipItem(c)).filter((c) => c.title) : [];
  let board = null;
  try { board = sq && sq.data ? boardModel(sq.data, { mode: app.getState('sbMode') }) : null; } catch (e) { board = null; }
  return page(m, {
    section, back, board, videos,
    onSection: (k) => app.navigate(app.href('team', { league: lk, id, section: k === 'details' ? undefined : k }), { replace: true }),
    sectionHref: (k) => app.href('team', { league: lk, id, section: k }),
    following: follows.hasTeam(lk, id),
    onFollow: () => follows.toggleTeam(lk, id),
    standings: sq && sq.data, standingsLoading: !!sq && sq.status === 'loading',
    getState: (k) => app.getState(k), setState: (p) => app.setState(p), update: () => app.update(),
    afterRender: () => requestAnimationFrame(ui.syncSchedule),
  });
}
