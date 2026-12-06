/* Game page (#game/<lk>/<id>[/p/<pid>|/<section>]): FotMob's match page for basketball.
   Header in both teams' colours (away left, home right, clock pill over the big score or tip time, records, scoring by
   period), text tabs: Summary, Lineup, Box score,
   Plays, Shots, Team stats, Head to head once the game is on; Preview and Head to head before tip (and for a game that
   is postponed or canceled). Win chance in FotMob's "Who will win" card with its reasons in plain words, never a line.
   Every string comes from the game model (app/models/game.js). */
import { html, key, nothing } from '../core/html.js';
import { query } from '../core/data.js';
import { openPlayerCard } from '../ui/components/quickcard.js';
import * as ui from '../ui/components/index.js';
import { hides } from '../core/spoiler.js';
import { game as gameModel } from '../models/game.js';

export const title = 'Game';

const S = { side: {}, period: {} };

const LIVE_TABS = [['summary', 'Summary'], ['lineup', 'Lineup'], ['box', 'Box score'], ['plays', 'Plays'], ['shots', 'Shots'], ['stats', 'Team stats'], ['meetings', 'Head to head']];
const PRE_TABS = [['preview', 'Preview'], ['lineup', 'Lineup'], ['meetings', 'Head to head']];

function tabsFor(m) {
  if (!m.isLive && !m.isFinal) return PRE_TABS.filter(([k]) => k !== 'lineup' || (!m.isOff && m.lineup.available)).map(([k, label]) => ({ key: k, label }));
  const has = { lineup: m.lineup.available, box: m.box.available, plays: m.plays.count > 0, shots: !!m.shots, stats: m.teamStats.length > 0 };
  return LIVE_TABS.filter(([k]) => has[k] !== false).map(([k, label]) => ({ key: k, label }));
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

function injuriesCard(m) {
  const h = m.header; const inj = m.injuries;
  if (!inj.away.length && !inj.home.length) return nothing;
  const part = (side) => {
    const list = inj[side]; const imp = inj.impact[side]; const t = h[side];
    return html`<div class="inj-h">${ui.logo(t, 'xs')}<span>${t.short}</span>${imp && imp.text ? html`<span class="lr-sub">${imp.text}</span>` : nothing}</div>
      ${list.length ? list.map((i) => key(i.player.id, ui.matchInjuryRow(i, t))) : ui.listRow({ title: 'No one listed' })}`;
  };
  return ui.card({ title: 'Injuries', body: html`${part('away')}${part('home')}` });
}

function infoCard(m) {
  const h = m.header;
  return ui.card({ title: 'Game info', body: ui.infoRows([
    { label: 'Tip', value: h.startText }, { label: 'Arena', value: h.venueText }, { label: 'Attendance', value: h.attendanceText },
    { label: 'TV', value: h.broadcastText }, { label: 'Officials', value: m.officialsText },
  ]) });
}

function highlightsCard(m) {
  if (!m.highlights.length) return nothing;
  return ui.card({ title: 'Highlights', href: '#watch', body: html`<div class="hls">${m.highlights.map((c) => key(c.id, html`<a class="hl" href="#watch">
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

/* ---------- sections ---------- */
function summary(m) {
  /* scoring by period sits in the header now (round 4), so Summary has no Scoring card */
  const scoring = nothing;
  /* live: the chance leads, as FotMob's live match facts; final: the highlights and the box first, the old chance later */
  return m.isFinal
    ? html`${highlightsCard(m)}${scoring}${leadersCard(m)}${flowCard(m)}${chanceCard(m)}${injuriesCard(m)}${infoCard(m)}`
    : html`${chanceCard(m)}${scoring}${flowCard(m)}${leadersCard(m)}${highlightsCard(m)}${injuriesCard(m)}${infoCard(m)}`;
}

function preview(m) {
  const off = m.isOff;
  return html`${off ? ui.card({ body: ui.empty(m.header.statusText + (m.header.note ? '. ' + m.header.note : '')) }) : nothing}
    ${off ? nothing : chanceCard(m)}${matchupCard(m)}${leadersCard(m)}${injuriesCard(m)}${infoCard(m)}`;
}

function sidePick(m, app, which) {
  const sel = S.side[which] || 'away';
  return { sel, toggle: ui.sideToggle({ away: m.header.away, home: m.header.home, selected: sel, onPick: (k) => { S.side[which] = k; app.update(); } }) };
}

function box(m, app, focus) {
  const { sel, toggle } = sidePick(m, app, 'box');
  const T = m.box.teams.find((t) => t.side === sel); const cols = m.box.columns;
  const rowOf = (r) => ({ name: r.player.short || r.player.name, sub: r.player.position, onTap: r.player.id ? () => openPlayerCard(m.league, r.player.id, { name: r.player.name, photo: r.player.photo, team: T.team, position: r.player.position, number: r.player.number }) : null, cells: Object.fromEntries(cols.map((c, i) => [c.key, r.cells[i]])), focus: focus && r.player.id === focus });
  const sections = [{ label: 'Starters', rows: T.starters.map(rowOf) }, { label: 'Bench', rows: [...T.bench.map(rowOf), ...T.dnp.map((d) => ({ name: d.player.short || d.player.name, reason: d.reasonText }))] }].filter((s) => s.rows.length);
  return ui.card({ flush: true, body: html`${toggle}${ui.statTable({ caption: `${T.team.name} box score`, columns: cols, sort: 'pts', sections,
    totals: { name: 'Totals', cells: Object.fromEntries(cols.map((c, i) => [c.key, T.totals[i]])) } })}${m.box.source ? html`<p class="wc-foot">${m.box.source}</p>` : nothing}` });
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

function shots(m, app) {
  const { sel, toggle } = sidePick(m, app, 'shots');
  const t = m.header[sel]; const pts = m.shots.points.filter((p) => p.side === sel);
  const zones = m.shots.zones[sel] || [];
  const noPlace = zones.find((z) => z.zone === 'none');   // M4: two-pointers the play log never placed: one quiet line, not a zone row
  const tot = m.shots.totals[sel] || null; const un = m.shots.unplaced[sel] || { attempts: 0 };
  const players = m.shots.players.filter((p) => p.side === sel);
  return html`${ui.card({ flush: true, body: html`${toggle}${ui.shotChart({ shots: pts, team: t, label: `${t.short} shots`, made: tot ? tot.made : null, attempts: tot ? tot.attempts : null, unplaced: un.attempts })}` })}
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

/* FotMob's match page: once the big score has scrolled under the pinned top bar, the bar shows a small score. One passive
   scroll listener for the module; it only looks at the game page on screen. */
const onScreen = () => document.querySelector('[data-child]:not([hidden]) > .gp');
function checkMini() {
  const gp = onScreen(); if (!gp) return;
  const top = gp.querySelector('.mh-top'), row = gp.querySelector('.mh-row'); if (!top || !row) return;
  gp.classList.toggle('is-mini', row.getBoundingClientRect().bottom <= top.getBoundingClientRect().bottom);
}
/* the selected tab is never cut off at the edge of the tab row */
function showTab() {
  const gp = onScreen(); const tabs = gp && gp.querySelector('.mh-tabs'); const t = tabs && tabs.querySelector('[aria-selected="true"]'); if (!t) return;
  const l = t.getBoundingClientRect().left - tabs.getBoundingClientRect().left + tabs.scrollLeft, r = l + t.offsetWidth, pad = 16;
  if (l - pad < tabs.scrollLeft) tabs.scrollLeft = Math.max(0, l - pad); else if (r + pad > tabs.scrollLeft + tabs.clientWidth) tabs.scrollLeft = r + pad - tabs.clientWidth;
}
let watching = false;
function watchScroll() {
  if (watching || typeof window === 'undefined') return;
  watching = true;
  let queued = false;
  window.addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; checkMini(); }); } }, { passive: true });
  document.addEventListener('rivl:route', () => requestAnimationFrame(checkMini));
}
/* after each draw: a tab row drawn anew, or another tab picked, shows its selected tab (once, so a row the person has
   scrolled sideways is left alone on a live refresh) */
function afterDraw(keyNow) {
  requestAnimationFrame(() => {
    const gp = onScreen(); const tabs = gp && gp.querySelector('.mh-tabs');
    if (tabs && tabs.dataset.shown !== keyNow) { tabs.dataset.shown = keyNow; showTab(); }
    checkMini();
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
    : sel === 'plays' ? plays(m, app, league + '/' + id) : sel === 'shots' ? shots(m, app) : sel === 'stats' ? teamStats(m) : headToHead(m);
  /* the header names the competition ("NBA Cup - Quarterfinals") and only a real playoff series; ESPN's regular season
     head to head ("MEM leads series 1-0") is said once, in Head to head */
  return html`<div class="gp">
    ${ui.matchHeader({ game: hg, sections: tabs, selected: sel, back: () => app.back(), note: h.note || null, line: h.seriesText || null, periods: m.periods, place: h.placeText,
      onPick: (k) => pickSection(app, league, id, k, sel) })}
    <h1 class="vh">${h.away.name} at ${h.home.name}</h1>
    <div class="stack">${body}</div>
  </div>`;
}
