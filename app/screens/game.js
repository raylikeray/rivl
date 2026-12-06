/* Game page (#game/<lk>/<id>[/p/<pid>|/<section>]): FotMob's match page for basketball.
   Header in both teams' colours (Sofascore's: date pill, logos with names and records, the big score or tip time with
   the status under it; it collapses into the top bar as the page scrolls), text tabs: Summary, Lineup, Box score,
   Plays, Shots, Team stats, Head to head once the game is on; Preview and Head to head before tip (and for a game that
   is postponed or canceled). Win chance in FotMob's "Who will win" card with its reasons in plain words, never a line.
   Every string comes from the game model (app/models/game.js). */
import { clipHref } from '../core/cliplink.js';   // round 6 AD: a video card opens that clip in Watch
import { html, key, nothing } from '../core/html.js';
import { query, later, _entries } from '../core/data.js';
import { formCard, h2hCard, missingCard, potgCard, eventCard } from '../ui/components/gamecards.js';
import { team as teamModel } from '../models/team.js';
import { leagueZones } from '../models/shotmap.js';
import * as so from '../ui/components/sofa.js';
import { teamStyle } from '../ui/color.js';
import { openPlayerCard } from '../ui/components/quickcard.js';
import * as ui from '../ui/components/index.js';
import { hides } from '../core/spoiler.js';
import { game as gameModel, recentForm } from '../models/game.js';
import { standingsBoard, groupsWith } from '../models/standings.js';

export const title = 'Game';

const S = { side: {}, period: {}, sbMode: {}, boxSort: {} };

const LIVE_TABS = [['summary', 'Summary'], ['lineup', 'Lineup'], ['box', 'Box score'], ['plays', 'Plays'], ['shots', 'Shots'], ['stats', 'Team stats'], ['meetings', 'Head to head']];
const PRE_TABS = [['preview', 'Preview'], ['lineup', 'Lineup'], ['meetings', 'Head to head']];

function tabsFor(m) {
  const sb = standingsTab(m) ? [{ key: 'standings', label: 'Standings' }] : [];   // round 5, stream M: after the main tabs
  if (!m.isLive && !m.isFinal) return PRE_TABS.filter(([k]) => k !== 'lineup' || (!m.isOff && m.lineup.available)).map(([k, label]) => ({ key: k, label })).concat(sb);
  const has = { lineup: m.lineup.available, box: m.box.available, plays: m.plays.count > 0, shots: !!m.shots, stats: m.teamStats.length > 0 };
  return LIVE_TABS.filter(([k]) => has[k] !== false).map(([k, label]) => ({ key: k, label })).concat(sb);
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

/* ---------- cards ---------- */
function chanceCard(m) {
  const w = m.winChance; if (!w) return nothing;
  const h = m.header;
  const reasons = (w.reasons || []).map((r) => ({ text: r.text, against: !!r.against, team: r.favors === 'home' ? h.home : r.favors === 'away' ? h.away : null }));
  const foot = [w.pregame ? w.pregame.text : null, w.projected ? w.projected.text : null, w.confidenceText].filter(Boolean).join('. ') || null;
  return ui.whoWillWin({ home: h.home, away: h.away, chance: w, title: w.final ? 'Before tip' : 'Who will win?', basis: w.live ? 'Live' : null, reasons, foot });
}

function leadersCard(m) {
  if (!m.leaders.rows.length) return nothing;
  return ui.card({ title: m.leaders.label, body: ui.leaderRows({ rows: m.leaders.rows, away: m.header.away, home: m.header.home }) });
}

function highlightsCard(m) {
  if (!m.highlights.length) return nothing;
  return ui.card({ title: 'Highlights', href: clipHref(m.highlights[0]), body: html`<div class="hls">${m.highlights.map((c) => key(c.id, html`<a class="hl" href=${clipHref(c)}>
    <span class="hl-img">${c.poster ? html`<img src=${c.poster} alt="" loading="lazy" decoding="async" @error=${(e) => { e.currentTarget.hidden = true; }}>` : nothing}${c.durationText ? html`<span class="hl-d">${c.durationText}</span>` : nothing}</span>
    <span class="hl-t">${c.title}</span></a>`))}</div>` });
}

function matchupCard(m) {
  if (!m.matchup || !m.matchup.length) return nothing;
  const rows = m.matchup.map((r) => ({ key: r.key, label: r.label, away: { text: r.away }, home: { text: r.home }, better: r.better }));
  return ui.card({ title: 'Season so far', body: ui.statRows({ rows, away: m.header.away, home: m.header.home }) });
}

function flowCard(m) {
  if (!m.flow.available) return nothing;
  return ui.card({ title: 'Game flow', aside: 'Score margin' + (m.flow.throughText ? ', ' + m.flow.throughText : ''), flush: true,
    body: ui.gameFlow({ flow: m.flow, away: m.header.away, home: m.header.home, id: m.id }) });
}

/* ---------- round 5, stream T: Sofascore's Details cards ---------- */
/* Team form reads each team's schedule (the team answer, loaded when the browser is idle); a team whose schedule has not
   come, or has no finals before this game, is left out of the card */
function formOf(m) {
  const f = {};
  ['away', 'home'].forEach((s) => { const t = m.header[s]; if (!t || t.id == null) return; const q = later('team', m.league, String(t.id)); f[s] = q.data && !q.data.empty ? recentForm(teamModel(q.data), m, s) : null; });
  return f;
}
const teamFormCard = (m) => formCard({ away: m.header.away, home: m.header.home, form: formOf(m) });
const h2hCompact = (m) => h2hCard({ h2h: m.h2hRows, away: m.header.away, home: m.header.home });
const missingPlayersCard = (m) => missingCard({ missing: m.missingPlayers, away: m.header.away, home: m.header.home });

/* ---------- sections ---------- */
function summary(m) {
  /* scoring by period: a card here (round 5 stream L took it out of the header, Sofascore's clean header) */
  const scoring = m.periods ? ui.card({ title: 'Scoring', flush: true, body: ui.lineScore(m.periods) }) : nothing;
  /* live: the chance leads, as FotMob's live match facts; final: the highlights, the player of the game and the box
     first, the old chance later. Round 5 T: Missing players replaces Injuries, Event info replaces Game info. */
  return m.isFinal
    ? html`${highlightsCard(m)}${potgCard({ potg: m.potg })}${scoring}${leadersCard(m)}${flowCard(m)}${chanceCard(m)}${h2hCompact(m)}${teamFormCard(m)}${missingPlayersCard(m)}${eventCard({ info: m.eventInfo })}`
    : html`${chanceCard(m)}${scoring}${flowCard(m)}${leadersCard(m)}${highlightsCard(m)}${missingPlayersCard(m)}${h2hCompact(m)}${teamFormCard(m)}${eventCard({ info: m.eventInfo })}`;
}

function preview(m) {
  const off = m.isOff;
  return html`${off ? ui.card({ body: ui.empty(m.header.statusText + (m.header.note ? '. ' + m.header.note : '')) }) : nothing}
    ${off ? nothing : chanceCard(m)}${teamFormCard(m)}${h2hCompact(m)}${matchupCard(m)}${leadersCard(m)}${missingPlayersCard(m)}${eventCard({ info: m.eventInfo })}`;
}

function sidePick(m, app, which) {
  const sel = S.side[which] || 'away';
  return { sel, toggle: ui.sideToggle({ away: m.header.away, home: m.header.home, selected: sel, onPick: (k) => { S.side[which] = k; app.update(); } }) };
}

/* round 5, stream T: Sofascore's rating box as the first column (RIVL's game rating, app/models/game.js), and every column
   sorts: a tap sorts high to low (minutes, rating, points ...), the same column again flips it; starters and bench sort
   apart, players who did not play stay last. ESPN's order until the person picks a column. */
const sortVal = (r, k, cols) => { if (k === 'rt') return r.rating ? r.rating.value : -1; const i = cols.findIndex((c) => c.key === k); const t = i < 0 ? null : r.cells[i];
  if (t == null) return -Infinity; const n = parseFloat(String(t).replace(/^\+/, '')); return isFinite(n) ? n : -Infinity; };
function box(m, app, focus) {
  const { sel, toggle } = sidePick(m, app, 'box');
  const T = m.box.teams.find((t) => t.side === sel); const base = m.box.columns;
  const rated = m.box.teams.some((t) => [...t.starters, ...t.bench].some((r) => r.rating));
  const cols = rated ? [{ key: 'rt', label: 'RT', long: 'Game rating' }, ...base] : base;
  const srt = S.boxSort[m.id] || null;
  const order = (rows) => (srt ? rows.slice().sort((a, b) => (sortVal(b, srt.key, base) - sortVal(a, srt.key, base)) * (srt.dir === 'asc' ? -1 : 1)) : rows);
  const rowOf = (r) => ({ name: r.player.short || r.player.name, sub: r.player.position, onTap: r.player.id ? () => openPlayerCard(m.league, r.player.id, { name: r.player.name, photo: r.player.photo, team: T.team, position: r.player.position, number: r.player.number }) : null,
    cells: Object.assign(Object.fromEntries(base.map((c, i) => [c.key, r.cells[i]])), rated ? { rt: r.rating ? ui.ratingBadge(r.rating) : null } : {}), focus: focus && r.player.id === focus });
  const sections = [{ label: 'Starters', rows: order(T.starters).map(rowOf) }, { label: 'Bench', rows: [...order(T.bench).map(rowOf), ...T.dnp.map((d) => ({ name: d.player.short || d.player.name, reason: d.reasonText }))] }].filter((s) => s.rows.length);
  const onSort = (k) => { const cur = S.boxSort[m.id]; S.boxSort[m.id] = { key: k, dir: cur && cur.key === k && cur.dir === 'desc' ? 'asc' : 'desc' }; app.update(); };
  return ui.card({ flush: true, body: html`${toggle}${ui.statTable({ caption: `${T.team.name} box score`, columns: cols, sort: srt ? srt.key : 'pts', sortDir: srt ? srt.dir : 'desc', onSort, sections,
    totals: { name: 'Totals', cells: Object.fromEntries(base.map((c, i) => [c.key, T.totals[i]])) } })}${m.box.source ? html`<p class="wc-foot">${m.box.source}</p>` : nothing}` });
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
  const latest = pers[pers.length - 1];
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

/* Shots (round 5, stream W): Sofascore's Shotmap card, open by default: the team pills, a player picker (All players or one
   player of that team), Made / Total / Missed over the heat court, the box score key, then the zone court shaded against
   the league's average per zone (models/shotmap.js leagueZones). By zone and Shooting stay under it: the box score's
   numbers. */
function shots(m, app) {
  const { sel, toggle } = sidePick(m, app, 'shots');
  const t = m.header[sel]; const side = m.shots.points.filter((p) => p.side === sel);
  const zones = m.shots.zones[sel] || [];
  const noPlace = zones.find((z) => z.zone === 'none');   // M4: two-pointers the play log never placed: one quiet line, not a zone row
  const tot = m.shots.totals[sel] || null; const un = m.shots.unplaced[sel] || { attempts: 0 };
  const players = m.shots.players.filter((p) => p.side === sel);
  const who = S.shotWho && S.shotWho.side === sel && players.some((p) => String(p.player.id) === S.shotWho.id) ? S.shotWho.id : '';
  const one = who ? players.find((p) => String(p.player.id) === who) : null;
  const pts = one ? side.filter((p) => String(p.playerId) === who) : side;
  const made = one ? one.made : tot ? tot.made : pts.filter((p) => p.made).length, att = one ? one.attempts : tot ? tot.attempts : pts.length;
  const picker = players.length ? html`<div class="shm-pick"><select class="shm-sel" aria-label="Player" @change=${(e) => { S.shotWho = { side: sel, id: e.target.value }; app.update(); }}>
    <option value="" ?selected=${!who}>All players</option>${players.map((p) => html`<option value=${String(p.player.id)} ?selected=${who === String(p.player.id)}>${p.player.name} (${p.text})</option>`)}</select></div>` : nothing;
  const foot = html`<div class="shc-key"><span><span class="shc-k shc-k--make" aria-hidden="true"></span>Made <span class="w-semi">${made}</span></span>
    <span><span class="shc-k shc-k--miss" aria-hidden="true"></span>Missed <span class="w-semi">${att - made}</span></span></div>
    ${!one && un.attempts > 0 ? html`<p class="shc-fn">${un.attempts === 1 ? '1 shot had no court location' : un.attempts + ' shots had no court location'}</p>` : nothing}`;
  const open = S.shotOpen !== false;
  const body = html`${toggle}${picker}${ui.shotmapBody({ lk: m.league, shots: pts, mode: S.shotMode || 'total', onMode: (k) => { S.shotMode = k; app.update(); },
    values: S.shotVal || 'pct', onValues: (k) => { S.shotVal = k; app.update(); }, league: leagueZones(m.league, _entries()), label: (one ? one.player.name : t.short) + ' shots', foot })}`;
  return html`<div class="tc" style=${teamStyle(t)}>${so.collapse({ title: 'Shotmap', icon: html`<span class="clp-ic">${so.mark('court')}</span>`, open, body, onToggle: () => { S.shotOpen = !open; app.update(); } })}</div>
    ${zones.length ? ui.card({ title: 'By zone', body: html`<div class="zones">${zones.filter((z) => z.zone !== 'none').map((z) => html`<div class="zone"><span>${z.label}</span><span class="zone-n">${z.text}</span><span class="zone-p">${z.pctText || '-'}</span></div>`)}</div>
      ${noPlace ? html`<p class="zone-note">Two-pointers with no court location: <span class="zone-n">${noPlace.text}</span></p>` : nothing}` }) : nothing}
    ${players.length ? ui.card({ title: 'Shooting', body: html`${players.map((p) => key(p.player.id, ui.listRow({ lead: { player: p.player, team: t }, title: p.player.name, sub: p.threesText ? p.threesText + ' from three' : null, trail: p.text, href: p.player.href })))}` }) : nothing}`;
}

function teamStats(m) {
  const rows = m.teamStats.filter((r) => r.away.text != null || r.home.text != null);
  const h = m.header;
  /* minor 7: FotMob's stats head: each team's logo over its own column, the title between them */
  return ui.card({ body: html`<div class="ts-hd">${ui.logo(h.away, 's')}<h2 class="card-t ts-t">Team stats</h2>${ui.logo(h.home, 's')}</div>${ui.statRows({ rows, away: h.away, home: h.home })}` });
}

function headToHead(m) {
  const L = m.lastMeetings; const h = m.header;
  if (!L || (!L.games.length && !L.upcoming.length)) return ui.card({ title: 'Head to head', body: ui.empty('No meetings this season yet') });
  const conv = (g) => {
    const sc = g.scoreText ? g.scoreText.split('-').map(Number) : null;
    return { id: g.id, href: g.href, dayText: g.dayText, away: g.away, home: g.home, awayScore: sc ? sc[0] : null, homeScore: sc ? sc[1] : null, winner: g.winner || null,
      current: g.current, live: g.isLive, statusText: g.statusText, tag: g.tag, timeText: ((/\d{1,2}:\d{2}\s*[AP]M/i.exec(g.resultText || '') || [])[0]) || null };
  };
  return ui.h2h({ away: h.away, home: h.home, awayWins: L.awayWins, homeWins: L.homeWins, games: L.games.map(conv), upcoming: L.upcoming.map(conv), series: L.summaryText });
}

function headerSkeleton(app) {
  return html`<header class="mh">${ui.navBar({ back: () => app.back() })}<div class="mh-row mh-row--sk">${ui.skeleton('match', 1)}</div></header>`;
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
    return html`<div class="gp">${headerSkeleton(app)}<div class="stack">${q.status === 'loading' ? ui.card({ body: ui.skeleton('list', 4) })
      : ui.card({ body: ui.empty('This game could not be found') })}</div></div>`;
  }
  const tabs = tabsFor(m);
  const want = route.params.player ? 'box' : route.params.section === 'team' ? 'stats' : route.params.section;
  const sel = tabs.some((t) => t.key === want) ? want : tabs[0].key;
  const h = m.header;
  afterDraw(league + '/' + id + '/' + sel);
  /* Hide scores: a started game whose result is hidden shows its header (teams, Live or Final) and one quiet card; every
     section (leaders, game flow, box score, plays, shots, team stats, meetings) would give the result away */
  const hg = Object.assign({ id }, h); const hid = hides(hg);
  const body = hid ? ui.card({ title: 'Score hidden', body: html`<p class="sc-hid">${ui.showScore(id)}</p>` })
    : sel === 'summary' ? summary(m) : sel === 'lineup' ? ui.lineupTab({ lineup: m.lineup }) : sel === 'preview' ? preview(m) : sel === 'box' ? box(m, app, route.params.player)
    : sel === 'plays' ? plays(m, app, league + '/' + id) : sel === 'shots' ? shots(m, app) : sel === 'stats' ? teamStats(m) : sel === 'standings' ? standingsSection(m, app) : headToHead(m);
  /* the header names the competition ("NBA Cup - Quarterfinals") and only a real playoff series; ESPN's regular season
     head to head ("MEM leads series 1-0") is said once, in Head to head */
  return html`<div class="gp">
    ${ui.matchHeader({ game: hg, sections: tabs, selected: sel, back: () => app.back(), note: h.note || null, line: h.seriesText || null,
      onPick: (k) => pickSection(app, league, id, k, sel) })}
    <h1 class="vh">${h.away.name} at ${h.home.name}</h1>
    <div class="stack">${body}</div>
  </div>`;
}
