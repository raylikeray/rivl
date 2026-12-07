/* Game page (#game/<lk>/<id>[/p/<pid>|/<section>]): Sofascore's game page for basketball (round 6, stream AC).
   Header in both teams' colours (stream L's: date pill, logos with names and records, the big score or tip time with
   the status under it, timeouts left under each logo while live; it collapses into the top bar as the page scrolls),
   text tabs in Sofascore's order: Details, Lineup (ours, the court), Box score, Statistics, Play-by-play, Standings,
   Games; before tip (and for a game that is postponed or canceled) Details, Lineup, Standings, Games. Old section
   addresses still open: summary and preview are Details, plays Play-by-play, shots and stats Statistics, meetings and
   h2h Games. No odds and no votes. Every string comes from the game model (app/models/game.js). */
import { clipHref } from '../core/cliplink.js';   // round 6 AD: a video card opens that clip in Watch
import { html, key, nothing } from '../core/html.js';
import { query, later, _entries } from '../core/data.js';
import { formCard, h2hCard, missingCard, potgCard, download } from '../ui/components/gamecards.js';
import { team as teamModel } from '../models/team.js';
import { leagueZones } from '../models/shotmap.js';
import { openPlayerCard } from '../ui/components/quickcard.js';
import * as ui from '../ui/components/index.js';
import * as gp from '../ui/components/gamepage.js';
import { dateText as gameDate } from '../ui/components/matchhead.js';
import { hides } from '../core/spoiler.js';
import { game as gameModel, recentForm } from '../models/game.js';
import { standingsBoard, groupsWith } from '../models/standings.js';

export const title = 'Game';

const S = { side: {}, period: {}, sbMode: {}, boxSort: {}, sq: {}, stPer: {}, games: {}, gAt: false, gComp: false, legend: false, detailed: false, shotVal: 'pct', formShown: {} };

/** the section an address names, old names included */
export const SECTION_ALIAS = { summary: 'details', preview: 'details', plays: 'play-by-play', shots: 'statistics', stats: 'statistics', team: 'statistics', meetings: 'games', h2h: 'games' };
const LABEL = { details: 'Details', lineup: 'Lineup', box: 'Box score', statistics: 'Statistics', 'play-by-play': 'Play-by-play', standings: 'Standings', games: 'Games' };

function tabsFor(m) {
  const on = m.isLive || m.isFinal;
  const has = { details: true, lineup: !m.isOff && m.lineup.available, box: on && m.box.available, statistics: on && (!!m.periodStats || m.teamStats.length > 0),
    'play-by-play': on && m.plays.count > 0, standings: standingsTab(m), games: true };
  return Object.keys(LABEL).filter((k) => has[k]).map((k) => ({ key: k, label: LABEL[k] }));
}

/* ---------- Standings tab (round 5, stream M): Sofascore's board, the away team green and the home team blue ---------- */
const SB_LEAGUES = ['nba', 'wnba', 'ncaam', 'ncaaw'];
const sideIds = (m) => [m.header.away, m.header.home].map((t) => (t && t.id != null ? String(t.id) : null));
/* the tab shows for NBA and WNBA games, and for college games whose teams are in a conference table we hold */
function standingsTab(m) {
  if (!SB_LEAGUES.includes(m.league) || !m.header) return false;
  const q = query('standings', m.league);
  if (m.league === 'nba' || m.league === 'wnba') return true;
  if (!q.data) return false;
  const b = standingsBoard(q.data, {});
  return !b.empty && groupsWith(b, sideIds(m).filter(Boolean)).length > 0;
}
function standingsSection(m, app) {
  const q = query('standings', m.league);
  if (!q.data) return q.status === 'error' ? ui.card({ title: 'Standings', body: ui.empty('Standings did not load') }) : ui.card({ title: 'Standings', body: ui.skeleton('list', 6) });
  const b = standingsBoard(q.data, { mode: S.sbMode[m.league] });
  if (b.empty) return ui.card({ title: 'Standings', body: ui.empty('No standings yet') });
  const [a, h] = sideIds(m); const hi = {}; if (a) hi[a] = 'away'; if (h) hi[h] = 'home';
  return ui.standingsBoard({ board: b, hi, groups: b.college ? groupsWith(b, [a, h].filter(Boolean)) : null, pills: !b.college,
    onMode: (k) => { S.sbMode[m.league] = k; app.update(); } });
}

/* ---------- team answers (loaded when the browser is idle): form, standing, season numbers ---------- */
function teamsOf(m) {
  const out = {};
  ['away', 'home'].forEach((s) => { const t = m.header[s]; if (!t || t.id == null) { out[s] = null; return; } const q = later('team', m.league, String(t.id)); out[s] = q.data && !q.data.empty ? teamModel(q.data) : null;
    if (!q.data && q.status === 'loading') out.pending = true; });   // round 12: a card that waits on these keeps its place and size
  return out;
}
const perGame = (tm, k) => { const x = tm && tm.stats.perGame.find((r) => r.key === k); return x ? x.text : null; };
const num = (t) => { const n = parseFloat(String(t == null ? '' : t).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : null; };
const better = (a, b, lower) => { const x = num(a), y = num(b); return x == null || y == null || x === y ? null : (lower ? x < y : x > y) ? 'away' : 'home'; };
/* last N finals of a team before this game: [{won, us, them}] newest first */
function lastFinals(tm, m, n) {
  if (!tm) return [];
  const before = m.header.sortMs;
  return tm.schedule.filter((g) => g.isFinal && g.won != null && g.id !== m.id && (!isFinite(before) || g.sortMs < before)).slice(-n).reverse().map((g) => {
    const sc = /(\d+)-(\d+)/.exec(g.resultText || ''); return { won: g.won, us: sc ? +sc[1] : null, them: sc ? +sc[2] : null, game: g };
  });
}

/* ---------- Details ---------- */
const WAITED = new Set();   // games whose court card was first drawn while the team answers loaded
function slides(m, T) {
  const h = m.header, A = h.away, H = h.home, on = m.isLive || m.isFinal;
  const out = [];
  /* round 12 audit m4: while the team answers load (T.pending) the slides that wait on them are drawn with their rows
     empty ("-"), so the court card keeps its slides and each panel its size when the numbers land (no layout shift) */
  /* a game whose slides were drawn waiting keeps them (empty) if the answers then come back with nothing, so nothing
     is taken away under the finger either */
  if (T.pending) WAITED.add(m.id);
  const keep = WAITED.has(m.id);
  /* round 11: no Game summary slide (it repeated the header: league, date, clock, score) */
  /* Current form: last 10 and the streak */
  const f = { away: lastFinals(T.away, m, 10), home: lastFinals(T.home, m, 10) };
  const streak = (T.away && T.away.record.streakText) || (T.home && T.home.record.streakText);
  if (f.away.length || f.home.length || streak || keep) {
    const rec = (l) => (l.length ? l.filter((x) => x.won).length + '-' + l.filter((x) => !x.won).length : null);
    const five = (l) => l.slice(0, 5).reverse();
    out.push({ key: 'form', title: 'Current form', body: html`${gp.ctTeams(A, H)}${gp.ctRow(rec(f.away), 'Last ' + (Math.max(f.away.length, f.home.length) || 10), rec(f.home))}
      <div class="ct-r"><span class="ct-v">${gp.ctForm(five(f.away))}</span><span class="ct-l">Form</span><span class="ct-v">${gp.ctForm(five(f.home))}</span></div>
      ${gp.ctRow(T.away && T.away.record.streakText, 'Streak', T.home && T.home.record.streakText)}` });
  }
  /* Standings */
  const st = (tm) => (tm && tm.standing ? tm.standing.positionText + ' ' + String(tm.standing.group || '').replace(/ Conference$/, '') : null);
  out.push({ key: 'standings', title: 'Standings', body: html`${gp.ctTeams(A, H)}${gp.ctRow(A.record, 'Record', H.record)}
    ${st(T.away) || st(T.home) || keep ? gp.ctRow(st(T.away), 'Conference', st(T.home)) : nothing}
    ${T.away || T.home || keep ? gp.ctRow(T.away && (A.id === H.id ? null : T.away.record.roadText), 'Away / Home', T.home && T.home.record.homeText) : nothing}` });
  /* Offense / Defense: the season's points scored and allowed per game */
  const pf = [perGame(T.away, 'pointsFor'), perGame(T.home, 'pointsFor')], pa = [perGame(T.away, 'pointsAgainst'), perGame(T.home, 'pointsAgainst')];
  if (pf.some(Boolean) || pa.some(Boolean) || keep) {
    const bar = (a, b) => (num(a) == null && num(b) == null ? (keep ? gp.ctBarWait() : nothing) : gp.ctBar(num(a), num(b), A, H));
    out.push({ key: 'offdef', title: 'Offense / Defense', body: html`${gp.ctTeams(A, H)}${gp.ctRow(pf[0], 'Points scored per game', pf[1], better(pf[0], pf[1]))}${bar(pf[0], pf[1])}
      ${gp.ctRow(pa[0], 'Points allowed per game', pa[1], better(pa[0], pa[1], true))}${bar(pa[0], pa[1])}` });
  }
  if (on && m.periodStats) {
    const all = m.periodStats.by.all;
    const rg = all.rings.filter((r) => r.key !== 'fg');
    const pct = (x) => (x && x.att ? html`${x.pct}%<span class="ct-ma">${x.text}</span>` : '-');
    out.push({ key: 'scoring', title: 'Scoring statistics', body: html`${gp.ctTeams(A, H)}${rg.map((r) => html`<div class="ct-r"><span class="ct-v">${pct(r.away)}</span><span class="ct-l">${r.label}</span><span class="ct-v">${pct(r.home)}</span></div>`)}` });
    const gen = all.bars.filter((r) => ['rebounds', 'assists', 'steals', 'blocks', 'turnovers'].includes(r.key));
    if (gen.length) out.push({ key: 'general', title: 'General stats', body: html`${gp.ctTeams(A, H)}${gen.map((r) => gp.ctRow(r.away.text, r.label, r.home.text, r.better))}` });
  }
  if (on && m.leaders.rows.length) out.push({ key: 'leaders', title: 'Team leaders', body: html`${gp.ctTeams(A, H)}${m.leaders.rows.map((r) => gp.ctLeader(r.away, r.label, r.home))}` });
  const L = m.periodStats && m.periodStats.lead;
  if (on && L) out.push({ key: 'lead', title: 'Time in lead', body: html`${gp.ctTeams(A, H)}${gp.ctRow(L.away.text, 'Time spent in the lead', L.home.text, better(L.away.minutes, L.home.minutes))}
    ${gp.ctRow(L.biggest.away, 'Biggest lead', L.biggest.home, better(L.biggest.away, L.biggest.home))}${gp.ctRow(L.run.away, 'Max points in a row', L.run.home, better(L.run.away, L.run.home))}` });
  return out;
}

function highlightsCard(m) {
  if (!m.highlights.length) return nothing;
  return ui.card({ title: 'Highlights', href: clipHref(m.highlights[0]), body: html`<div class="hls">${m.highlights.map((c) => key(c.id, html`<a class="hl" href=${clipHref(c)}>
    <span class="hl-img">${c.poster ? html`<img src=${c.poster} alt="" loading="lazy" decoding="async" @error=${(e) => { e.currentTarget.hidden = true; }}>` : nothing}${c.durationText ? html`<span class="hl-d">${c.durationText}</span>` : nothing}</span>
    <span class="hl-t">${c.title}</span></a>`))}</div>` });
}

/* before tip there is no chart: RIVL's own pregame chance as a plain line of numbers (no vote, no odds) */
function chanceLine(m) {
  const w = m.winChance; if (!w || m.isLive || m.isFinal) return nothing;
  const h = m.header;
  return ui.card({ title: 'Win probability', body: html`<div class="gwpp"><span class="gwpp-t">${ui.logo(h.away, 'xs')}<b>${w.awayText}</b></span><span class="gwpp-l">RIVL model</span><span class="gwpp-t"><b>${w.homeText}</b>${ui.logo(h.home, 'xs')}</span></div>` });
}

const LEAGUE_TEXT = { nba: 'NBA', wnba: 'WNBA', ncaam: 'NCAA Men', ncaaw: 'NCAA Women', unrivaled: 'Unrivaled' };

/* ---------- round 11: the pieces of Details, each from real data only (no data, no card) ---------- */
const ab = (t) => (t && (t.abbr || t.short)) || '';
/** every play of the game, newest first (the model keeps periods latest first, plays latest first) */
const allPlays = (m) => m.plays.periods.slice().sort((a, b) => b.period - a.period).flatMap((q) => q.plays);
function rightNowOf(m) {
  const h = m.header, A = h.away, H = h.home, P = m.periods, F = m.flow;
  const tiles = [];
  if (P && P.away.cells.length) {
    const i = P.away.cells.length - 1; const a = +P.away.cells[i], b = +P.home.cells[i];
    if (isFinite(a) && isFinite(b)) tiles.push({ label: P.labels[i] + ' so far', value: a > b ? ab(A) + ' ' + a + '-' + b : b > a ? ab(H) + ' ' + b + '-' + a : 'Tied ' + a + '-' + b });
  }
  if (F && F.available && F.maxLead) {
    const a = +F.maxLead.away || 0, b = +F.maxLead.home || 0;
    if (a || b) tiles.push({ label: 'Biggest lead', value: a >= b ? ab(A) + ' by ' + a : ab(H) + ' by ' + b });
    if (F.leadChanges != null) tiles.push({ label: 'Lead changes', value: String(F.leadChanges) });
  }
  const run = m.plays.runs && m.plays.runs[0];
  const last = allPlays(m).find((x) => x.text);
  const rows = [run ? { label: 'Run', text: run.text + ', ' + run.spanText } : null,
    last ? { label: 'Last play', text: [last.clockText ? last.clockText + ' ' + (last.periodLabel || '') : null, last.text].filter(Boolean).join(': ').replace(/\s+:/, ':') } : null];
  return gp.rightNow({ tiles, rows, updated: m.updatedText });
}
/* two a side by points, from the box score; the rating box once the game is on */
function performersOf(m) {
  const cols = m.box.columns.map((c) => c.key); const at = (r, k) => { const i = cols.indexOf(k); return i < 0 ? null : r.cells[i]; };
  const out = [];
  m.box.teams.forEach((T) => {
    const list = [...T.starters, ...T.bench].filter((r) => r.player && at(r, 'pts') != null && isFinite(+at(r, 'pts')))
      .sort((a, b) => (+at(b, 'pts') - +at(a, 'pts')) || ((b.rating ? b.rating.value : 0) - (a.rating ? a.rating.value : 0))).slice(0, 2);
    list.forEach((r) => {
      const rest = [['reb', 'REB'], ['ast', 'AST']].map(([k, l]) => (at(r, k) != null ? at(r, k) + ' ' + l : null)).filter(Boolean).join(' · ');
      const fg = at(r, 'fg');
      out.push({ player: r.player, team: T.team, pts: at(r, 'pts'), rest, rating: r.minutes >= 6 ? r.rating : null,
        sub: [T.team.short || T.team.name, fg ? fg + ' FG' : null].filter(Boolean).join(' · ') });
    });
  });
  return gp.topPerformers({ rows: out });
}
/* the rows that explain the score, ESPN's team stats, in this order when present */
const CMP = [['fieldGoalPct', 'Field goals'], ['threePointFieldGoalPct', '3 pointers'], ['freeThrowPct', 'Free throws'], ['rebounds', 'Rebounds'], ['offensiveRebounds', 'Offensive rebounds'],
  ['assists', 'Assists'], ['pointsInPaint', 'Points in the paint'], ['fastBreakPoints', 'Fast break points'], ['turnoverPoints', 'Points off turnovers'], ['turnovers', 'Turnovers']];
const LOWER = new Set(['turnovers']);
function comparisonOf(m, href) {
  const by = new Map(m.teamStats.map((r) => [r.key, r]));
  const rows = CMP.map(([k, label]) => { const r = by.get(k); if (!r || r.away.text == null || r.home.text == null) return null;
    const a = num(r.away.text), b = num(r.home.text); if (a == null || b == null) return null;
    return { key: k, label, away: { text: r.away.text, value: a }, home: { text: r.home.text, value: b }, better: a === b ? null : (LOWER.has(k) ? a < b : a > b) ? 'away' : 'home' }; }).filter(Boolean);
  return gp.teamComparison({ rows, away: m.header.away, home: m.header.home, href });
}
function flowCard(m) {
  const w = m.winChance && m.isLive ? m.winChance : null;
  const fav = w && w.favorite ? { side: w.favorite, text: w.favorite === 'away' ? w.awayText : w.homeText } : null;
  return gp.wpChart({ wp: m.leadChart, away: m.header.away, home: m.header.home,
    aside: fav ? html`Win chance <b>${ab(m.header[fav.side])} ${fav.text}</b>` : null });
}
function quarterTable(m) {
  if (!m.periods) return nothing;
  const p = m.isLive ? Object.assign({}, m.periods, { liveAt: m.periods.away.cells.length - 1 }) : m.periods;
  return html`<section class="card card--flush qt" aria-label="Scoring by quarter">${ui.lineScore(p)}</section>`;
}
const playsHref = (m) => '#game/' + m.league + '/' + m.id + '/play-by-play';

/* Details per state (round 11, the information order; audit r9 game.md section 3):
   live: Right now, Game flow, Top performers, quarter table, Latest plays, Team comparison, then the context;
   final: Player of the game and Top performers, quarter table, Game flow, Team comparison, the plays link, then the context;
   before tip: Head to head, Team form, Missing players, Season leaders, then the win chance, the season comparison and
   where and when. The court card keeps the slides that the header does not say (no Game summary). */
function details(m, app, T) {
  const h = m.header, id = m.id;
  const info = m.eventInfo;
  const tv = (h.broadcastText || '').split(/,\s*|\s+·\s+/).map((x) => x.trim()).filter(Boolean);
  const lkHref = m.league === 'unrivaled' ? '#unr' : '#league/' + m.league;
  const cmpHref = h.away.id != null && h.home.id != null ? '#compare-teams/' + m.league + '/' + h.away.id + '/' + h.home.id : null;
  const form = steadyForm(m, app, T);
  /* m6: before tip the form slide is dropped only when the Team form card above shows the form; with no form data there
     the slide stays (when it has its own data) so a pre game never loses form completely */
  const court = gp.courtCard({ slides: slides(m, T).filter((x) => !(m.isPre && x.key === 'form' && form !== nothing)) });
  const context = html`${gp.eventInfo({ info, leagueHref: lkHref, leagueText: ['Basketball', 'USA', LEAGUE_TEXT[m.league] || h.leagueLabel].join(', '), dateText: gameDate(h), onCalendar: info && info.ics ? () => download(info.ics) : null })}
    ${gp.watchCard({ list: tv })}`;
  const h2h = h2hCard({ h2h: m.h2hRows, away: h.away, home: h.home });
  const missing = missingCard({ missing: m.missingPlayers, away: h.away, home: h.home });
  if (m.isLive) {
    return html`${rightNowOf(m)}${flowCard(m)}${performersOf(m)}${quarterTable(m)}
      ${gp.latestPlays({ plays: allPlays(m).slice(0, 5), href: playsHref(m) })}
      ${comparisonOf(m, cmpHref)}${highlightsCard(m)}${court}${missing}${context}${h2h}${form}`;
  }
  if (m.isFinal) {
    const sq = S.sq[id] || new Set();   // on a final every quarter starts closed (reference, not a first read)
    return html`${potgCard({ potg: m.potg })}${performersOf(m)}${quarterTable(m)}${flowCard(m)}${comparisonOf(m, cmpHref)}
      ${m.plays.count ? ui.card({ title: 'Play-by-play', aside: m.plays.count + ' plays', href: playsHref(m), body: nothing }) : nothing}
      ${highlightsCard(m)}
      ${gp.scoringByQ({ groups: m.scoringPlays, open: sq, away: h.away, home: h.home, onToggle: (p) => { const n = new Set(sq); if (n.has(p)) n.delete(p); else n.add(p); S.sq[id] = n; app.update(); } })}
      ${court}${context}${h2h}${missing}${form}`;
  }
  return html`${h2h}${form}${missing}${gp.leadersCard({ leaders: m.leaders, away: h.away, home: h.home })}
    ${chanceLine(m)}${court}${cmpHref ? gp.compareButton(cmpHref) : nothing}${context}`;
}
/* round 12 (Ray: cards landing late shifted the page under the finger): Team form keeps its place and its final size from
   the first paint (skeleton while the team answers load). If it then has nothing to show and the person can see it, it
   stays as it is until it leaves the screen, then collapses; one off screen collapses at once (below: nothing visible
   moves; above: the browser's scroll anchoring keeps the view still). */
let formWatch = null;
const formSlot = (c) => html`<div class="gx-slot" data-slot="form">${c}</div>`;
function steadyForm(m, app, T) {
  const h = m.header, id = m.id; const f = formOf(m, T);
  const card = formCard({ away: h.away, home: h.home, form: f, pending: !!T.pending });
  if (card !== nothing) { S.formShown[id] = true; return formSlot(card); }
  const el = S.formShown[id] && typeof document !== 'undefined' ? document.querySelector('[data-slot="form"]') : null;
  const r = el ? el.getBoundingClientRect() : null;
  if (r && r.bottom > 0 && r.top < innerHeight && typeof IntersectionObserver !== 'undefined') {
    /* watched after this render lands (the same slot element stays), collapsed once it is off screen */
    if (!formWatch) requestAnimationFrame(() => { const now = document.querySelector('[data-slot="form"]'); if (!now || formWatch) return;
      formWatch = new IntersectionObserver((es) => { if (es.some((e) => !e.isIntersecting)) { formWatch.disconnect(); formWatch = null; S.formShown[id] = false; app.update(); } });
      formWatch.observe(now); });
    return formSlot(formCard({ away: h.away, home: h.home, form: f, keep: true }));
  }
  S.formShown[id] = false;
  return nothing;
}
function formOf(m, T) {
  const f = {}; ['away', 'home'].forEach((s) => { f[s] = T[s] ? recentForm(T[s], m, s) : null; }); return f;
}

/* ---------- Box score: Sofascore's (team switch, Detailed view, Legend, Starter badge, the rating box first) ---------- */
const POS = { G: 'Guard', F: 'Forward', C: 'Center', PG: 'Guard', SG: 'Guard', SF: 'Forward', PF: 'Forward', 'G-F': 'Guard-Forward', 'F-G': 'Forward-Guard', 'F-C': 'Forward-Center', 'C-F': 'Center-Forward' };
const sortVal = (r, k) => { if (k === 'rt') return r.rating ? r.rating.value : -1; const t = r.cells[k];
  if (t == null) return -Infinity; const n = parseFloat(String(t).replace(/^\+/, '')); return isFinite(n) ? n : -Infinity; };
function box(m, app, focus) {
  const h = m.header; const sel = S.side.box || 'both';
  const base = m.box.columns;
  const cols = [{ key: 'rt', label: 'SR', long: 'RIVL game rating' }, ...base];
  const srt = S.boxSort[m.id] || null;
  const rowOf = (r, T, dnp) => ({ id: T.side + (r.player.id || r.player.name), player: r.player, team: T.team, starter: !dnp && r.starter, number: r.player.number ? String(r.player.number).replace('#', '') : null,
    position: POS[String(r.player.position || '').toUpperCase()] || r.player.position || null, rating: !dnp && r.rating && r.minutes >= 6 ? r.rating : null,
    cells: dnp ? {} : Object.fromEntries(base.map((c, i) => [c.key, r.cells[i]])), focus: focus && r.player.id === focus,
    onTap: r.player.id ? () => openPlayerCard(m.league, r.player.id, { name: r.player.name, photo: r.player.photo, team: T.team, position: r.player.position, number: r.player.number }) : null });
  const teams = m.box.teams.filter((t) => sel === 'both' || t.side === sel);
  let rows = [...teams.flatMap((T) => T.starters.map((r) => rowOf(r, T))), ...teams.flatMap((T) => T.bench.map((r) => rowOf(r, T)))];
  if (srt) rows = rows.slice().sort((a, b) => (sortVal(b, srt.key) - sortVal(a, srt.key)) * (srt.dir === 'asc' ? -1 : 1));
  rows = rows.concat(teams.flatMap((T) => T.dnp.map((d) => rowOf(d, T, true))));
  const onSort = (k) => { const cur = S.boxSort[m.id]; S.boxSort[m.id] = { key: k, dir: cur && cur.key === k && cur.dir === 'desc' ? 'asc' : 'desc' }; app.update(); };
  const cap = sel === 'both' ? 'Box score, both teams' : h[sel].name + ' box score';
  return html`${gp.boxScore({ away: h.away, home: h.home, sel, onSide: (k) => { S.side.box = k; app.update(); }, columns: cols, detailed: S.detailed, onDetailed: (v) => { S.detailed = v; app.update(); },
      legendOpen: S.legend, onLegend: () => { S.legend = !S.legend; app.update(); }, rows, sort: srt ? srt.key : null, sortDir: srt ? srt.dir : 'desc', onSort, caption: cap, source: m.box.source })}
    ${gp.injuriesCard({ away: h.away, home: h.home, list: m.missingPlayers })}`;
}

/* ---------- Statistics: pills, the shooting rings, the comparison bars, the Team Event Shotmap ---------- */
function statistics(m, app) {
  const h = m.header; const P = m.periodStats;
  const tabs = P ? P.tabs : [{ key: 'all', label: 'ALL' }];
  const sel = tabs.some((t) => t.key === S.stPer[m.id]) ? S.stPer[m.id] : 'all';
  const d = P ? P.by[sel] : null;
  const rows = d ? d.bars : m.teamStats.filter((r) => r.away.text != null || r.home.text != null).map((r) => ({ key: r.key, label: r.label, away: { text: r.away.text, value: r.away.value || 0 }, home: { text: r.home.text, value: r.home.value || 0 }, better: r.better }));
  return html`${gp.statsPills({ tabs, sel, onPick: (k) => { S.stPer[m.id] = k; app.update(); } })}
    ${d && d.rings.length ? html`<section class="card rgs" aria-label="Shooting">${d.rings.map((r) => gp.ringPair(r, h.away, h.home))}</section>` : nothing}
    ${rows.length ? html`<section class="card sts" aria-label="Team statistics">${gp.barRows(rows, h.away, h.home)}</section>` : nothing}
    ${shotmapCard(m, app, sel)}`;
}
function shotmapCard(m, app, per) {
  if (!m.shots) return nothing;
  const h = m.header; const open = S.shotOpen !== false;
  const lz = leagueZones(m.league, _entries());
  const pts = (side) => m.shots.points.filter((p) => p.side === side && (per === 'all' || String(p.period) === per));
  const court = (side) => html`<div class="tes-c" data-side=${side}><span class="tes-lg">${ui.logo(h[side], 's')}</span>${ui.zoneCourt({ lk: m.league, shots: pts(side), league: lz, values: S.shotVal, onValues: (k) => { S.shotVal = k; app.update(); }, label: h[side].short + ' shots' })}</div>`;
  return html`<section class="card tes" aria-label="Team Event Shotmap">
    <button type="button" class="tes-h" aria-expanded=${open ? 'true' : 'false'} @click=${() => { S.shotOpen = !open; app.update(); }}><span class="tes-t">Team Event Shotmap</span>${ui.glyph(open ? 'chevronUp' : 'chevronDown', { cls: 'gly gly--s' })}</button>
    ${open ? html`${court('away')}${court('home')}
      <p class="shm-cap">The colors represent the teams shooting percentage compared to the league average by each area.</p>
      ${!lz || !lz.enough ? html`<p class="shm-note" data-neutral>Not enough games loaded for league averages yet, so the zones are not shaded.</p>` : nothing}
      <p class="shm-tip">Tap the graph to swap values</p>` : nothing}</section>`;
}

/* ---------- Games: away | H2H | home ---------- */
const avg = (l, f) => (l.length ? (l.reduce((a, x) => a + f(x), 0) / l.length).toFixed(1).replace(/\.0$/, '') : null);
const streakWord = (t) => { const x = /^([WL])(\d+)$/.exec(t || ''); return x ? { label: x[1] === 'W' ? 'Wins' : 'Losses', n: x[2] } : null; };
function games(m, app, T) {
  const h = m.header, A = h.away, H = h.home;
  const sel = S.games[m.id] || 'h2h';
  const sw = gp.gamesSwitch({ away: A, home: H, sel, onPick: (k) => { S.games[m.id] = k; app.update(); } });
  if (sel !== 'h2h') {
    const tm = T[sel]; const t = h[sel];
    if (!tm) return html`${sw}${ui.card({ title: t.name, body: ui.skeleton('list', 4) })}`;
    const list = tm.schedule.filter((g) => g.isFinal || g.isLive).slice(-15).reverse();
    return html`${sw}${ui.card({ title: 'Recent games', aside: t.short, flush: true, body: list.length ? html`<div class="gxh-l">${list.map((g) => key(g.id, ui.gameRow(g, { href: g.href, teamId: t.id, date: g.start ? String(g.start.short || g.start.day || '').replace(/, \d{4}$/, '') : null })))}</div>` : ui.empty('No games yet') })}`;
  }
  /* H2H: the filters, the streak cards, the record, the meetings */
  const cur = m.isLive || m.isFinal ? Object.assign({}, h, { href: m.href, tag: m.h2hRows ? m.h2hRows.tag : null }) : null;
  const rows0 = [...(m.h2hRows ? m.h2hRows.games : []), ...(cur ? [cur] : [])];
  const tag = m.h2hRows ? m.h2hRows.tag : null;
  const rows = rows0.filter((g) => (!S.gAt || (g.home && String(g.home.id) === String(H.id))) && (!S.gComp || !tag || g.tag === tag)).sort((a, b) => (b.sortMs || 0) - (a.sortMs || 0));
  const fin = rows.filter((g) => g.status === 'final');
  const winsOf = (t) => fin.filter((g) => (g.away.winner && String(g.away.id) === String(t.id)) || (g.home.winner && String(g.home.id) === String(t.id))).length;
  /* Streaks: each team's current streak; last 10 games: points scored and game total */
  const l10 = { away: lastFinals(T.away, m, 10), home: lastFinals(T.home, m, 10) };
  const sk = (s) => { const w = T[s] && streakWord(T[s].record.streakText); return w ? { team: h[s], label: w.label, text: w.n } : null; };
  const pts = (s) => (l10[s].length ? { team: h[s], label: 'Average points scored', text: avg(l10[s], (x) => x.us) } : null);
  const tot = (s) => (l10[s].length ? { team: h[s], label: 'Average game total', text: avg(l10[s], (x) => x.us + x.them) } : null);
  const streaks = gp.streaksCard({ title: 'Streaks', groups: [{ label: null, rows: [sk('away'), sk('home')].filter(Boolean) }, { label: 'Last 10 games', rows: [pts('away'), pts('home'), tot('away'), tot('home')].filter(Boolean) }] });
  /* Head-to-head streaks: the current run of wins in these meetings, and the last 10 meetings' scoring */
  let run = null; for (const g of fin) { const w = g.away.winner ? g.away : g.home.winner ? g.home : null; if (!w) break; if (!run) run = { team: String(w.id) === String(A.id) ? A : H, n: 1 }; else if (String(w.id) === String(run.team.id)) run.n++; else break; }
  const last = fin.slice(0, 10); const sc = (g, t) => (String(g.away.id) === String(t.id) ? +g.away.score : +g.home.score);
  const h2hStreaks = gp.streaksCard({ title: 'Head-to-head streaks', groups: [{ label: null, rows: run ? [{ team: run.team, label: 'Wins', text: String(run.n) }] : [] },
    { label: 'Last ' + last.length + (last.length === 1 ? ' game' : ' games'), rows: last.length ? [{ team: A, label: 'Average points scored', text: avg(last, (g) => sc(g, A)) }, { team: H, label: 'Average points scored', text: avg(last, (g) => sc(g, H)) }, { team: [A, H], label: 'Average game total', text: avg(last, (g) => +g.away.score + +g.home.score) }] : [] }] });
  return html`${sw}
    <div class="gm-cks">${gp.checkBox('At ' + (H.short || H.name), S.gAt, (v) => { S.gAt = v; app.update(); })}${gp.checkBox('This competition', S.gComp, (v) => { S.gComp = v; app.update(); })}</div>
    ${streaks}${h2hStreaks}
    ${fin.length ? gp.h2hRecord({ away: A, home: H, awayWins: winsOf(A), homeWins: winsOf(H), label: 'Last ' + fin.length + (fin.length === 1 ? ' game' : ' games') }) : nothing}
    ${ui.card({ title: 'Meetings', aside: m.lastMeetings && m.lastMeetings.summaryText ? m.lastMeetings.summaryText : null, flush: true, body: rows.length
      ? html`<div class="gxh-l">${rows.map((g) => key(g.id, ui.gameRow(g, { href: g.href, date: g.dayText || (g.start ? String(g.start.short || g.start.day || '').replace(/, \d{4}$/, '') : null) })))}</div>`
      : ui.empty(S.gAt || S.gComp ? 'No meetings match these filters' : 'No meetings this season yet') })}`;
}

/* Plays: Sofascore's play-by-play. A white strip under the tabs holds the period control (Q1 to Q4, OT when played;
   the latest period by default, so a live game opens on the current one and follows it into the next unless the person
   picked another); below, newest first, each play its own card on the grey page. A live refresh that brings new plays
   keeps the card the person is reading where it was (keepPlace) and the new ones fade in at the top. */
const seenPlays = new Map();   // game id -> ids already drawn, so only plays that arrive on a refresh animate in
function plays(m, app, id) {
  const P = m.plays;
  /* every period the line score says has been played, even one whose plays have not come in yet */
  const ls = m.periods ? m.periods.labels.slice(0, -1) : [];
  const byN = new Map(P.periods.map((q) => [q.period, q]));
  ls.forEach((label, i) => { if (!byN.has(i + 1)) byN.set(i + 1, { period: i + 1, label, plays: [] }); });
  const pers = [...byN.values()].sort((a, b) => a.period - b.period);
  /* open on the latest period that has plays, never on an empty one (a live game whose newest period has none in yet) */
  const latest = [...pers].reverse().find((q) => q.plays.length) || pers[pers.length - 1];
  const pick = S.period[id] && pers.find((p) => String(p.period) === S.period[id]);
  const cur = pick || latest;
  const seen = seenPlays.get(id); const fresh = new Set();
  if (seen) cur.plays.forEach((x) => { if (!seen.has(x.id)) fresh.add(x.id); });
  const all = seen || new Set(); P.periods.forEach((q) => q.plays.forEach((x) => all.add(x.id))); seenPlays.set(id, all);
  if (fresh.size) keepPlace();
  return html`<div class="pbp"><div class="pbp-bar"><div class="seg pbp-seg" role="radiogroup" aria-label="Period">${pers.map((q) => html`<button type="button" role="radio" class="seg-i"
      aria-checked=${q === cur ? 'true' : 'false'} @click=${() => { S.period[id] = String(q.period); app.update(); }}>${q.label}</button>`)}</div></div>
    ${cur.plays.length ? html`<ol class="pbp-list" aria-label=${cur.label + ' plays, newest first'}>${cur.plays.map((x) => key(x.id, ui.playRow(x, { fresh: fresh.has(x.id) })))}</ol>`
      : html`<p class="pbp-none">No plays in ${cur.label} yet</p>`}</div>`;
}
/* before the redraw that adds plays at the top: note the first card on screen and its place; right after the redraw (a
   microtask, before paint) scroll by however far it moved, so nothing the person reads jumps */
function keepPlace() {
  if (typeof document === 'undefined') return;
  const gp = onScreen(); const rows = gp ? [...gp.querySelectorAll('.pbp-list .pl')] : [];
  const pin = gp && gp.querySelector('.mh-tabs'); const edge = pin ? pin.getBoundingClientRect().bottom : 0;
  /* a person at the newest play sees the new ones arrive; one further down keeps his place */
  const a = rows.find((r) => r.getBoundingClientRect().bottom > edge); if (!a || a === rows[0]) return;
  const pid = a.dataset.id, top = a.getBoundingClientRect().top;
  queueMicrotask(() => {
    const b = gp.querySelector('.pbp-list .pl[data-id="' + CSS.escape(pid) + '"]'); if (!b) return;
    const d = b.getBoundingClientRect().top - top; if (Math.abs(d) >= 1) window.scrollBy(0, d);
  });
}

/* while loading: Back and the match skeleton; a game that could not be found (round 12 audit 2 m11): Back alone, no
   skeleton under the message */
function headerSkeleton(app, loading = true) {
  return html`<header class="mh">${ui.navBar({ back: () => app.back() })}${loading ? html`<div class="mh-row mh-row--sk">${ui.skeleton('match', 1)}</div>` : nothing}</header>`;
}

/* Sofascore's collapse, tied to the scroll position: over the header's own height the logos and the score shrink and rise
   into the top bar, everything else in the header fades, and at the end the small copy in the bar takes over where they
   land (.is-mini). Paused Web Animations on transform and opacity only, their time set from the scroll position, so the
   browser never lays the page out again while scrolling; measured once per draw. Reduced motion: the same fade, no
   movement. One passive scroll listener for the module; it only looks at the game page on screen. */
const onScreen = () => document.querySelector('[data-child]:not([hidden]) > .gp');
const T = 1000;   // the animations' length: their time is the collapse progress in thousandths
let C = null;     // {gp, mh, dist, anims}
const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
function morphFrames(el, to, sy, dist) {
  const a = el.getBoundingClientRect(), b = to.getBoundingClientRect();
  const k = b.height / (a.height || 1);
  const dx = (b.left + b.width / 2) - (a.left + a.width / 2);
  const dy = (b.top + b.height / 2) - (a.top + a.height / 2 + sy - dist);   // where it would sit once scrolled by dist
  return [{ transform: 'none', opacity: 1 }, { opacity: 1, offset: 0.94 }, { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${k})`, opacity: 0 }];
}
function setup() {
  if (C) C.anims.forEach((a) => a.cancel());
  C = null;
  const gp = onScreen(); if (!gp) return;
  const mh = gp.querySelector('.mh'), top = gp.querySelector('.mh-top'), mini = gp.querySelector('.mh-mini'); if (!mh || !top || !mini || !mh.animate) return;
  const sy = window.scrollY;
  const dist = Math.max(1, mh.offsetHeight);
  const anims = []; const add = (el, frames) => { const a = el.animate(frames, { duration: T, fill: 'both', easing: 'linear' }); a.pause(); anims.push(a); };
  const calm = still();
  const lgs = [...mh.querySelectorAll('.mh-team .gh-lg')], mlg = [...mini.querySelectorAll('.mh-mini-lg')];
  const mid = mh.querySelector('.mh-mid'), mm = mini.querySelector('.mh-mini-m');
  if (calm) [...lgs, mid].forEach((el) => el && add(el, [{ opacity: 1 }, { opacity: 0, offset: 0.6 }, { opacity: 0 }]));
  else {
    lgs.forEach((el, i) => { if (mlg[i]) add(el, morphFrames(el, mlg[i], sy, dist)); });
    if (mid && mm) add(mid, morphFrames(mid, mm, sy, dist));
  }
  mh.querySelectorAll('.mh-fade').forEach((el) => add(el, calm ? [{ opacity: 1 }, { opacity: 0, offset: 0.4 }, { opacity: 0 }]
    : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translate3d(0, ${-dist * 0.08}px, 0)`, offset: 0.4 }, { opacity: 0, transform: `translate3d(0, ${-dist * 0.08}px, 0)` }]));
  top.querySelectorAll('.nav-act').forEach((el) => add(el, [{ opacity: 1 }, { opacity: 0, offset: 0.35 }, { opacity: 0 }]));
  add(mini, calm ? [{ opacity: 0 }, { opacity: 0, offset: 0.6 }, { opacity: 1 }] : [{ opacity: 0 }, { opacity: 0, offset: 0.94 }, { opacity: 1 }]);
  C = { gp, mh, dist, anims };
}
function checkMini() {
  const gp = onScreen(); if (!gp) return;
  if (!C || C.gp !== gp || !C.mh.isConnected) setup();
  if (!C) return;
  const k = Math.min(1, Math.max(0, window.scrollY / C.dist));
  C.anims.forEach((a) => { a.currentTime = k * T; });
  gp.classList.toggle('is-mini', k >= 1);
}
/* the selected tab is never cut off at the edge of the tab row */
function showTab() {
  const gp = onScreen(); const tabs = gp && gp.querySelector('.mh-tabs'); const t = tabs && tabs.querySelector('[aria-selected="true"]'); if (!t) return;
  const l = t.getBoundingClientRect().left - tabs.getBoundingClientRect().left + tabs.scrollLeft, r = l + t.offsetWidth, pad = 16;
  if (l - pad < tabs.scrollLeft) tabs.scrollLeft = Math.max(0, l - pad); else if (r + pad > tabs.scrollLeft + tabs.clientWidth) tabs.scrollLeft = r + pad - tabs.clientWidth;
}
/* measure again (a new draw, a new size): start from the header's resting state so the boxes measured are the real ones */
function remeasure() { if (C) { C.anims.forEach((a) => a.cancel()); C = null; } }
let watching = false;
function watchScroll() {
  if (watching || typeof window === 'undefined') return;
  watching = true;
  let queued = false;
  window.addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; checkMini(); }); } }, { passive: true });
  window.addEventListener('resize', () => requestAnimationFrame(() => { remeasure(); checkMini(); }), { passive: true });
  document.addEventListener('rivl:route', () => requestAnimationFrame(() => { remeasure(); checkMini(); }));
}
/* after each draw: a tab row drawn anew, or another tab picked, shows its selected tab (once, so a row the person has
   scrolled sideways is left alone on a live refresh) */
function afterDraw(keyNow) {
  requestAnimationFrame(() => {
    const gp = onScreen(); const tabs = gp && gp.querySelector('.mh-tabs');
    if (tabs && tabs.dataset.shown !== keyNow) { tabs.dataset.shown = keyNow; showTab(); }
    remeasure(); checkMini();
  });
}

/* A tab tap keeps the header where it is if it is still in view; if the page has scrolled past it, the new section starts
   at its top, right under the pinned tab row (FotMob). */
function pickSection(app, league, id, k, sel) {
  if (k === sel) return;
  const gp = document.querySelector('[data-child]:not([hidden]) > .gp');
  const anchor = gp && gp.querySelector('.mh-anchor'), top = gp && gp.querySelector('.mh-top');
  const target = anchor && top ? Math.max(0, Math.round(anchor.getBoundingClientRect().top + window.scrollY - top.offsetHeight)) : null;
  const done = () => { const r = app.route; if (r && r.name === 'game' && r.params.id === id && target != null && window.scrollY > target) window.scrollTo(0, target); };
  document.addEventListener('rivl:route', done, { once: true });
  app.navigate(app.href('game', { league, id, section: k }), { replace: true });
}

export function view(route, app) {
  watchScroll();
  const { league, id } = route.params;
  const q = query('game', league, id);
  const m = q.data && !q.data.empty ? gameModel(q.data) : null;
  if (!m || !m.header) {
    return html`<div class="gp">${headerSkeleton(app, q.status === 'loading')}<div class="stack">${q.status === 'loading' ? ui.card({ body: ui.skeleton('list', 4) })
      : ui.card({ body: ui.empty('This game could not be found') })}</div></div>`;
  }
  const tabs = tabsFor(m);
  const want = route.params.player ? 'box' : SECTION_ALIAS[route.params.section] || route.params.section;
  const sel = tabs.some((t) => t.key === want) ? want : tabs[0].key;
  const h = m.header;
  afterDraw(league + '/' + id + '/' + sel);
  /* Hide scores: a started game whose result is hidden shows its header (teams, Live or Final) and one quiet card; every
     section (leaders, game flow, box score, plays, shots, team stats, meetings) would give the result away */
  const hg = Object.assign({ id }, h); const hid = hides(hg);
  const T = teamsOf(m);
  const body = hid ? ui.card({ title: 'Score hidden', body: html`<p class="sc-hid">${ui.showScore(id)}</p>` })
    : sel === 'details' ? details(m, app, T) : sel === 'lineup' ? ui.lineupTab({ lineup: m.lineup }) : sel === 'box' ? box(m, app, route.params.player)
    : sel === 'play-by-play' ? plays(m, app, league + '/' + id) : sel === 'statistics' ? statistics(m, app) : sel === 'standings' ? standingsSection(m, app) : games(m, app, T);
  /* the header names the competition ("NBA Cup - Quarterfinals") and only a real playoff series; ESPN's regular season
     head to head ("MEM leads series 1-0") is said once, in Head to head */
  return html`<div class="gp">
    ${ui.matchHeader({ game: hg, sections: tabs, selected: sel, back: () => app.back(), note: h.note || null, line: h.seriesText || null, timeouts: hid ? null : m.timeouts, fouls: hid ? null : m.fouls,
      onPick: (k) => pickSection(app, league, id, k, sel) })}
    <h1 class="vh">${h.away.name} at ${h.home.name}</h1>
    <div class="stack">${body}</div>
  </div>`;
}
