/* Search, round 12 Q2: Sofascore's open, full screen, and everything the legacy search did (audit/r12/q/lost.md).

   Search is a page (#search) under the tab it was opened from. Opening it does not slide a sheet up: the band stays, its
   field stays where it was and gains a back arrow, and the page under it cross-fades to Search (router type 'fade',
   200 ms, the one easing; reduced motion: instant). Under the band: the pills (All, Teams, Players, Games, Leagues), then
   Recent, On now, Suggestions and Try asking while the field is empty, or the results.

   The query lives on Search's own history entry: Back from a result comes back to the same query and results; leaving
   Search (the arrow, the phone's Back, a tab) drops the entry, so the next opening is empty, as is a reload.

   Typing: names come from RV.searchLocal (next/search.js: the player file, the four team lists, recruits, Unrivaled; the
   legacy ranking) in the same task as the keystroke; the full answer (RV.search) is asked once typing pauses and fills
   in around them. RV.search has a deadline, and this screen never shows a skeleton when it has names to show. */
import { html, nothing, key } from '../core/html.js';
import { query, peek, later, invalidate, needSearch } from '../core/data.js';
import { app as shell, navigate } from '../core/router.js';
import * as ui from '../ui/components/index.js';
import { hides } from '../core/spoiler.js';
import { team as teamModel } from '../models/team.js';
import { compareSplit } from '../models/searchindex.js';
import { search as searchModel, goHref, recentSearches, rememberSearch, suggestions, filterGroups, CHIPS } from '../models/search.js';

export const title = 'Search';

const S = { entry: null, typed: '', asked: '', chip: 'all', timer: 0, seed: null, askedAt: 0, slow: 0 };
const RECENT = 'v5:xrecent';   // the old app's key, so both apps share recent searches
const ASK_MS = 250;            // the full answer is asked once typing pauses this long
const SLOW_MS = 9000;          // past this with no answer, say so and offer Try again (RV.search's own deadline is 7 s)

function store() {
  const H = window.HW;
  if (H && H.store) return H.store;
  return {
    get: (k, d) => { try { const v = localStorage.getItem('hw:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: (k, v) => { try { localStorage.setItem('hw:' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  };
}
const recentList = () => store().get(RECENT, []) || [];
const remember = (q) => store().set(RECENT, rememberSearch(recentList(), q));
const forget = (q) => store().set(RECENT, recentList().filter((x) => String(x).toLowerCase() !== String(q).toLowerCase()));

/* ---------- the local names ---------- */
let localOn = false;
function local() {
  const L = window.RV && window.RV.searchLocal;
  if (!L) {
    if (!localOn) { localOn = true; needSearch().then(() => { const R = window.RV.searchLocal; R.subscribe(() => shell.update()); R.warm(); shell.update(); }, () => {}); }
    return null;
  }
  if (!localOn) { localOn = true; L.subscribe(() => shell.update()); }
  L.warm();
  return L;
}
const findLocal = (text) => { const L = local(); return L ? L.find(text, 8) : { items: [], near: [], corrected: null, ready: false }; };

/* ---------- search stats, this phone only (legacy XS): counts, never the words typed ---------- */
const XS = (() => {
  const K = 'v5:xstats';
  const get = () => store().get(K, null) || { searches: 0, zero: 0, taps: { 1: 0, 2: 0, 3: 0, more: 0, answer: 0 }, rewrites: 0, ttSum: 0, ttN: 0, since: new Date().toISOString().slice(0, 10) };
  let t0 = 0, lastAt = 0, tapped = false, counted = '';
  return {
    key(v) { if (!t0 && v.trim()) t0 = Date.now(); },
    result(q, zero) { const n = q.trim().toLowerCase(); if (!n || n === counted) return; const s = get(); s.searches++; if (zero) s.zero++; if (counted && lastAt && Date.now() - lastAt < 30000 && !tapped) s.rewrites++; counted = n; lastAt = Date.now(); tapped = false; store().set(K, s); },
    tap(row) { const s = get(); tapped = true; if (t0) { s.ttSum += Date.now() - t0; s.ttN++; t0 = 0; } if (row > 0) s.taps[row <= 3 ? row : 'more']++; else s.taps.answer++; store().set(K, s); },
    lines() { const s = get(); const pc = (n) => (s.searches ? Math.round((n / s.searches) * 100) + '%' : 'none yet');
      return [['Since', s.since], ['Searches', String(s.searches)], ['Nothing found', `${s.zero} (${pc(s.zero)})`], ['Rewritten within 30 s', `${s.rewrites} (${pc(s.rewrites)})`],
        ['Taps on rows 1, 2, 3, lower', `${s.taps[1]}, ${s.taps[2]}, ${s.taps[3]}, ${s.taps.more}`], ['Taps on an answer', String(s.taps.answer)], ['First key to first tap', s.ttN ? (s.ttSum / s.ttN / 1000).toFixed(1) + ' s' : 'none yet']]; },
    reset() { store().set(K, null); },
  };
})();

/* ---------- the query on this history entry ---------- */
function sync() {
  const n = shell.getState('n');
  if (S.entry === n && n != null) return;
  S.entry = n; clearTimeout(S.timer);
  const seed = S.seed || (window.HW && window.HW.xqSeed ? { q: window.HW.xqSeed } : null);
  if (window.HW && window.HW.xqSeed) window.HW.xqSeed = '';
  S.seed = null;
  S.typed = seed && seed.q ? seed.q : shell.getState('q') || '';
  S.chip = (seed && seed.chip) || shell.getState('chip') || 'all';
  if (!CHIPS.some((c) => c.key === S.chip)) S.chip = 'all';
  S.asked = S.typed.trim().length >= 2 ? S.typed.trim() : '';
  if (seed) shell.setState({ q: S.typed, chip: S.chip });
  S.showStats = false;
}

function setQuery(text, { now = false } = {}) {
  S.typed = text; XS.key(text);
  shell.setState({ q: text });
  clearTimeout(S.timer);
  const t = text.trim();
  if (now || t.length < 2) { S.asked = t.length >= 2 ? t : ''; S.askedAt = Date.now(); shell.update(); return; }
  shell.update();   // the names show in this same task; the full answer is asked once typing pauses
  S.timer = setTimeout(() => { S.asked = S.typed.trim().length >= 2 ? S.typed.trim() : ''; S.askedAt = Date.now(); shell.update(); }, ASK_MS);
}
const setChip = (c) => { S.chip = c; shell.setState({ chip: c }); shell.update(); };

/* ---------- small pieces ---------- */
const P = (p) => (p ? { name: { full: p.name && p.name.full ? p.name.full : p.name || '' }, photo: p.photo || null, jersey: p.jersey || p.number || null } : { name: { full: '' }, photo: null });
const hrefOf = (go) => (go && go.to === 'unrivaled' ? (go.club ? shell.href('team', { league: 'unrivaled', id: go.club }) : '#unr') : goHref(go));
const sideName = (t) => (t ? t.abbr || t.short || t.name : '');
const gameWhen = (g) => (g && g.start ? [g.start.day, g.start.time].filter(Boolean).join(', ') || g.start.text || '' : '');
/* a game said from one team's side: "W 85-70 vs Texas", "at Texas, Sat, Dec 6, 7:00 PM", "Live 52-48" */
function lineFor(g, id, kind) {
  if (!g || !g.home || !g.away) return null;
  const home = String(g.home.id) === String(id); const us = home ? g.home : g.away, them = home ? g.away : g.home;
  const vs = (home ? 'vs ' : 'at ') + sideName(them);
  if (hides(g) && g.status !== 'pre') return `${vs}, score hidden`;
  const sc = (x) => (x.score != null ? x.score : x.scoreValue);
  if (g.status === 'live') return `Live ${sc(us)}-${sc(them)} ${vs}`;
  if (g.status === 'final' || kind === 'last') { const a = +sc(us), b = +sc(them); if (!isFinite(a) || !isFinite(b)) return vs; return `${a > b ? 'W' : 'L'} ${a}-${b} ${vs}`; }
  return [vs, gameWhen(g)].filter(Boolean).join(', ');
}
/* the game a team plays today, from the Games answer already in the cache (legacy enrich: no request from here) */
function todayLine(team) {
  const t = peek('today', {}); if (!t || !team) return null;
  for (const l of t.leagues || []) for (const g of l.games || []) {
    if (g.league !== team.league || !g.home || !g.away) continue;
    if (String(g.home.id) === String(team.id) || String(g.away.id) === String(team.id)) return { text: lineFor(g, team.id), live: g.status === 'live' };
  }
  return null;
}
/* a player's injury tag, from the league injury report when it is already here (asked for once, while idle) */
function injuryTag(row) {
  if (row.league !== 'nba' && row.league !== 'wnba') return null;
  const v = later('injuries', {}).data; const rows = (v && v.rows) || [];
  const hit = rows.find((r) => r.player && String(r.player.id) === String(row.id) && r.league === row.league);
  if (!hit) return null;
  return html`<span class=${'inj inj--' + (hit.severity >= 3 ? 'out' : 'q')}>${hit.statusWord || hit.status}</span>`;
}

/* ---------- a school's two teams, side by side (Dec 4 rule; Ray chose: record, AP rank, conference place, last, next) ---------- */
function pairCell(label, team, tile, href) {
  if (!team) return html`<span class="spx-c is-none"><span class="sp-l">${label}</span><span class="spx-k">No team</span></span>`;
  const rank = tile && tile.rank ? 'No. ' + tile.rank + (tile.rankPoll ? ' ' + tile.rankPoll.replace(/ Poll$/, '') : '') : null;
  const rec = tile && tile.record && tile.record.text ? tile.record.text : null;
  const last = tile && tile.last ? lineFor(tile.last.game || tile.last, team.id, 'last') : null;
  const now = tile && tile.live ? lineFor(tile.live, team.id) : null;
  const next = tile && !tile.live && tile.next ? lineFor(tile.next, team.id) : null;
  const fact = (k, v) => (v ? html`<span class="spx-f"><span class="spx-k">${k}</span><span class="spx-v">${v}</span></span>` : nothing);
  return html`<a class="spx-c" href=${href} data-side=${label}>
    <span class="sp-l">${label}</span>${ui.logo(team, 'list')}<span class="spx-n">${team.displayName || team.name}</span>
    <span class="spx-rec">${[rank, rec].filter(Boolean).join(', ') || (tile ? 'No record yet' : html`<span class="sks spx-sk"></span>`)}</span>
    ${fact('Conference', tile && tile.standingText ? tile.standingText.replace(/ Conference$/, '') : null)}
    ${now ? fact('Now', now) : nothing}${fact('Last', last)}${fact('Next', next)}</a>`;
}
function pairBlock(school, men, women, tiles) {
  const tileOf = (t) => (t && tiles ? tiles.find((x) => x && x.team && String(x.team.id) === String(t.id) && x.team.league === t.league) : null);
  const hrefT = (t) => (t ? shell.href('team', { league: t.league, id: t.id }) : null);
  return html`<div class="spx" data-pair><p class="sp-h">${school}</p><div class="sp-row">
    ${pairCell('Men', men, tileOf(men), hrefT(men))}${pairCell('Women', women, tileOf(women), hrefT(women))}</div></div>`;
}

/* ---------- each answer kind's own body (SEARCH.md), under the answer's title and line ---------- */
const val = (x) => (x == null ? null : typeof x === 'object' ? x.text != null ? x.text : x.value : x);
function strip(stats) {
  const s = (stats || []).filter((x) => x && val(x) != null).slice(0, 6);
  return s.length ? html`<div class="sxs">${s.map((x) => html`<span class="sxs-c"><span class="sxs-v">${val(x)}</span><span class="sxs-k">${x.short || x.label || x.key}</span></span>`)}</div>` : nothing;
}
const pairs = (list) => { const l = (list || []).filter((f) => f && f.label && f.value != null && f.value !== ''); return l.length ? html`<dl class="sxf">${l.slice(0, 8).map((f) => html`<div><dt>${f.label}</dt><dd>${val(f.value)}</dd></div>`)}</dl>` : nothing; };
const rowsOf = (rows, fn) => ((rows || []).length ? html`<div class="sxr">${rows.map(fn)}</div>` : nothing);
function kindBody(A, kind) {
  switch (kind) {
    case 'player': return html`${strip(A.stats)}${pairs(A.facts)}${A.rating && A.rating.text ? html`<p class="ans-n">RIVL rating ${A.rating.text}</p>` : nothing}`;
    case 'playerStats': case 'career': return html`${A.total ? html`<p class="sxbig">${A.total.text}<span class="sxs-k">${A.stat ? A.stat.label : ''}</span></p>` : nothing}${strip(A.stats || (A.perGame ? [{ label: 'Per game', text: A.perGame.text }] : []))}`;
    case 'bio': return pairs(A.facts);
    case 'team': return (A.news || []).length ? html`<ul class="sxn">${A.news.slice(0, 3).map((n) => html`<li>${n.headline}${n.when && n.when.text ? html` <span class="sxs-k">${n.when.text}</span>` : nothing}</li>`)}</ul>` : nothing;
    case 'leaders': case 'nightLeaders': return rowsOf((A.rows || []).slice(0, 10), (r, i) => ui.statRow({ rank: r.rank || i + 1, player: P(r.player), team: r.team, title: r.player ? (r.player.name && r.player.name.full) || r.player.name : '', sub: r.team ? r.team.displayName || r.team.name : null, value: r.text || val(r.value), href: hrefOf(r.go) || (r.player && r.player.href) || null }));
    case 'rankings': return rowsOf(((A.poll && A.poll.rows) || []).slice(0, 25), (r) => ui.listRow({ rank: r.rank, lead: { team: r.team }, title: r.team ? r.team.displayName || r.team.name : '', trail: r.record || null, href: r.team ? shell.href('team', { league: r.team.league, id: r.team.id }) : null }));
    case 'standings': return html`${(A.tables || []).slice(0, 3).map((t) => html`<p class="sxs-k sxh">${t.group ? t.group.name : t.leagueLabel}</p>${rowsOf((t.rows || []).slice(0, 8), (r, i) => ui.listRow({ rank: r.position || i + 1, lead: { team: r.team }, title: r.team ? r.team.displayName || r.team.name : '', trail: [r.wins, r.losses].every((x) => x != null) ? `${r.wins}-${r.losses}` : null, href: r.team ? shell.href('team', { league: r.team.league, id: r.team.id }) : null }))}`)}`;
    case 'record': return rowsOf(A.rows, (r, i) => ui.listRow({ rank: r.position || i + 1, lead: { team: r.team }, title: r.team ? r.team.displayName || r.team.name : '', trail: [r.wins, r.losses].every((x) => x != null) ? `${r.wins}-${r.losses}` : null, href: r.team ? shell.href('team', { league: r.team.league, id: r.team.id }) : null }));
    case 'champion': return rowsOf((A.rows || []).slice(0, 8), (r) => ui.listRow({ title: `${r.year} ${r.champion || ''}`.trim(), sub: [r.result && r.runnerUp ? `${r.result} over ${r.runnerUp}` : r.runnerUp ? 'over ' + r.runnerUp : null, r.mvp ? 'Finals MVP ' + r.mvp : null].filter(Boolean).join(', ') || null }));
    case 'roster': return html`${A.coach ? html`<p class="ans-n">Coach: ${A.coach}</p>` : nothing}${rowsOf((A.players || []).slice(0, 15), (r) => ui.statRow({ player: P(r.player), team: A.team, title: r.player ? (r.player.name && r.player.name.full) || r.player.name : '', sub: [r.height, r.classYear].filter(Boolean).join(', ') || null, value: r.stats && r.stats.pts != null ? r.stats.pts + ' PPG' : '', href: r.player && r.player.href }))}`;
    case 'glossary': return rowsOf(A.words, (w) => ui.listRow({ title: w.word, sub: w.meaning }));
    case 'whatIf': return html`<div class="sxs"><span class="sxs-c"><span class="sxs-v">${A.withPct}%</span><span class="sxs-k">With</span></span><span class="sxs-c"><span class="sxs-v">${A.withoutPct}%</span><span class="sxs-k">Without</span></span></div>`;
    case 'facts': return html`${(A.sentences || []).length ? html`<ul class="sxn">${A.sentences.slice(0, 4).map((x) => html`<li>${x.text}</li>`)}</ul>` : nothing}${(A.people || []).length ? html`<p class="ans-n">${A.people.map((x) => x.name + (x.age != null ? ' (' + x.age + ')' : '')).join(', ')}</p>` : nothing}${A.source && A.source.name ? html`<p class="fnote">From ${A.source.name}${A.source.title ? ', ' + A.source.title : ''}</p>` : nothing}`;
    case 'unrivaled': return rowsOf(A.clubs, (c) => ui.listRow({ lead: { team: c.team }, title: c.team ? c.team.displayName || c.team.name : '', trail: c.record ? c.record.text || c.record : null, href: hrefOf(c.go) }));
    default: return nothing;
  }
}
/* Hide scores: an answer that tells a started game's result says only that the score is hidden */
function answer(card) {
  const A = card.data || {};
  const games = [A.game, A.live, A.last && (A.last.game || A.last), A.tile && A.tile.live, A.tile && A.tile.last && A.tile.last.game].filter(Boolean);
  const g = games.find(hides);
  const c = g ? Object.assign({}, card, { line: html`Score hidden ${ui.showScore(g.id)}`, note: null }) : card;
  return html`${ui.answerCard(c)}${g ? nothing : html`<div class="sxb">${kindBody(A, card.kind)}</div>`}`;
}

/* ---------- comparison (round 5): players and teams side by side ---------- */
function meetings(a, b) {
  const q = query('team', a.team.league, a.team.id);
  const m = q && q.data ? teamModel(q.data) : null;
  if (!m || !Array.isArray(m.schedule)) return nothing;
  const vs = m.schedule.filter((g) => g.opponent && String(g.opponent.id) === String(b.team.id));
  const last = vs.filter((g) => g.isFinal).slice(-1)[0], next = vs.find((g) => !g.isFinal && !g.isLive);
  const when = (g) => [g.dayText, !g.isFinal && g.timeText ? g.timeText : null].filter(Boolean).join(', ');
  if (!last && !next) return nothing;
  return html`<div class="cmp-m">${last ? ui.listRow({ title: 'Last meeting', sub: when(last), href: last.href, trail: hides(last) ? 'Score hidden' : [a.team.abbr, last.resultText].filter(Boolean).join(' ') }) : nothing}
    ${next ? ui.listRow({ title: 'Next meeting', sub: (next.isHome ? 'vs ' : 'at ') + (b.team.short || b.team.name), href: next.href, trail: when(next) }) : nothing}</div>`;
}
const CMP_ROWS = ['pts', 'reb', 'ast', 'stl', 'blk', 'fg', 'tp', 'ft', 'gp'];
const CMP_SHORT = { pts: 'PTS', reb: 'REB', ast: 'AST', stl: 'STL', blk: 'BLK', fg: 'FG%', tp: '3P%', ft: 'FT%', gp: 'GP' };
function fullCompare(list) {
  const g = (list || []).map((x) => x && x.go).filter((x) => x && x.to === 'player');
  if (list.length !== 2 || g.length !== 2 || !/^\d+$/.test(String(g[0].id)) || !/^\d+$/.test(String(g[1].id)) || g.some((x) => !['nba', 'wnba', 'ncaam', 'ncaaw'].includes(x.league))) return null;
  return html`<div class="cmp-m" data-compare-link>${ui.listRow({ title: 'Compare in full', sub: 'Season by season, every stat side by side', href: shell.href('compare', { league: g[0].league, id: g[0].id, league2: g[1].league, id2: g[1].id }) })}</div>`;
}
function compare(card) {
  const A = card.data; const teams = A.what === 'teams';
  const sides = (A.sides || []).map((x) => (teams ? { team: x.team, href: goHref(x.go) } : { player: { name: x.player.name, photo: x.player.photo, jersey: x.player.jersey }, team: x.team, href: goHref(x.go) }));
  if (sides.length < 2) return ui.answerCard(card);
  const rows = (A.rows || []).filter((r) => teams || CMP_ROWS.includes(r.key)).map((r) => ({ label: r.label, short: CMP_SHORT[r.key] || r.label, values: r.values }));
  return ui.compareCard({ what: A.what, title: card.title, sides, rows, split: compareSplit(S.typed), basisText: A.basisText, line: card.line, note: card.note, sourceText: card.sourceText,
    extra: teams && sides.length === 2 ? meetings(sides[0], sides[1]) : fullCompare(A.sides) });
}

/* ---------- the result groups the network adds ---------- */
function asGame(r) {
  const side = (s) => (s ? Object.assign({}, s, { displayName: s.name, score: s.scoreValue != null ? s.scoreValue : s.score, record: s.record }) : null);
  return { id: r.id, league: r.league, status: r.isOff ? r.status : r.isLive ? 'live' : r.isFinal ? 'final' : 'pre', statusText: r.statusText,
    clock: r.isLive ? { display: r.clockText || r.statusText, periodLabel: r.halftime ? 'Half' : null, text: r.statusText } : null,
    start: r.start ? { time: r.start.time ? r.timeText : null, timeTbd: !!r.timeTbd, text: [r.dayText, r.timeText].filter(Boolean).join(', ') } : null,
    note: r.note, away: side(r.away), home: side(r.home) };
}
function group(g) {
  let body;
  switch (g.key) {
    case 'teams': body = g.items.map((it, i) => key(i, it.kind === 'school' ? ui.schoolPair(it)
      : ui.listRow({ lead: { team: it.side.team }, title: it.side.team.displayName || it.side.team.name, sub: [it.side.rankText, it.side.recordText, it.side.stateText].filter(Boolean).join(', '), href: it.side.href }))); break;
    case 'players': body = g.items.map((p) => key(p.href || p.player.name, ui.statRow({ player: P(p.player), team: p.team, title: p.player.name, sub: [p.team ? p.team.name : null, p.leagueLabel].filter(Boolean).join(', '), value: p.lineText || '', href: p.href }))); break;
    case 'games': body = g.items.map((r) => key(r.league + r.id, ui.gameRow(asGame(r), { href: r.href, date: r.dayText || null, stream: 'search' }))); break;
    case 'injuries': body = g.items.map((p, i) => key(i, ui.statRow({ player: P(p.player), team: p.team, title: p.player ? p.player.name : '',
      sub: [p.team ? p.team.name : null, p.detail, p.returnText ? p.returnText.charAt(0).toLowerCase() + p.returnText.slice(1) : null].filter(Boolean).join(', '), value: html`<span class=${'inj inj--' + (p.severity >= 2 ? 'out' : 'q')}>${p.statusText}</span>`, href: p.href }))); break;
    case 'recruits': body = g.items.map((r, i) => key(i, ui.statRow({ player: { name: { full: r.name }, photo: r.photo, jersey: null }, team: null, title: r.name,
      sub: [r.classText, r.position, r.school].filter(Boolean).join(', '), value: html`<span class="rc-o">${r.rankText || ''}</span>`, href: r.href }))); break;
    case 'leagues': body = g.items.map((l) => key(l.key, html`<a class="lr" href=${l.href}>${ui.leagueMark(l.key, 'list')}<span class="lr-text"><span class="lr-title">${l.label}</span></span>${ui.glyph('chevronRight', { cls: 'gly gly--s card-chev' })}</a>`)); break;
    default: body = nothing;
  }
  return html`<div class="sg" data-group=${g.key}><h3 class="ss-h">${g.label}</h3>${ui.card({ flush: true, body })}</div>`;
}

/* ---------- the names found while typing ---------- */
function localRows(items, heading) {
  const f = S.chip === 'teams' ? items.filter((e) => e.kind === 'team') : S.chip === 'players' ? items.filter((e) => e.kind === 'player') : S.chip === 'all' ? items : [];
  if (!f.length) return nothing;
  const row = (e) => {
    const href = hrefOf(e.go);
    const sub = [e.sub, e.followed ? 'Following' : null].filter(Boolean).join(', ');
    if (e.kind === 'team') { const t = todayLine(e.team); return ui.listRow({ lead: { team: e.team }, title: e.name, sub, trail: t ? html`<span class=${'sx-t' + (t.live ? ' is-live' : '')}>${t.text}</span>` : null, href }); }
    return ui.statRow({ player: { name: { full: e.name }, photo: e.photo, jersey: null }, team: e.team && e.team.id ? e.team : null, title: e.name, sub,
      value: (e.kind === 'player' && injuryTag(e)) || (e.line && e.line.pts != null ? e.line.pts.toFixed(1) + ' PPG' : ''), href, lined: true });
  };
  return html`<div class="sg" data-group="local"><h3 class="ss-h">${heading}</h3>${ui.card({ flush: true, body: f.map((e) => key(e.key, row(e))) })}</div>`;
}
const dym = (name) => html`<p class="s-dym" data-dym>Did you mean <button type="button" class="s-dym-b" @click=${() => setQuery(name, { now: true })}>${name}</button>?</p>`;

function results(L) {
  const q = S.asked ? query('search', S.asked) : null;
  const m = q && q.data ? searchModel(q.data) : null;
  if (q && !q.data && q.status === 'loading' && !S.slow) S.slow = setTimeout(() => { S.slow = 0; shell.update(); }, SLOW_MS);
  const slow = q && !q.data && S.askedAt && Date.now() - S.askedAt >= SLOW_MS;
  const typed = S.typed.trim();

  /* a school at the top: the network's pair when it has one, else the school the names found, at once */
  const pairCard = m && m.card && m.card.kind === 'pair' ? m.card : null;
  const firstTeam = L.items.find((e) => e.kind === 'team');
  const school = pairCard ? pairCard.data : firstTeam && firstTeam.twin && L.items[0] === firstTeam ? firstTeam : null;
  let pair = nothing, pairKeys = new Set();
  if (school && S.chip !== 'players' && S.chip !== 'games' && S.chip !== 'leagues') {
    const tiles = pairCard ? pairCard.data.tiles : null;
    const teams = tiles ? tiles.map((t) => t.team) : [firstTeam.team, firstTeam.twin.team];
    const men = teams.find((t) => t && t.gender === 'Men') || null, women = teams.find((t) => t && t.gender === 'Women') || null;
    pair = pairBlock(pairCard ? pairCard.data.school : firstTeam.school, men, women, tiles);
    teams.forEach((t) => t && pairKeys.add('t:' + t.league + ':' + t.id));
  }
  const items = L.items.filter((e) => !pairKeys.has(e.key));
  const seen = new Set(L.items.map((e) => hrefOf(e.go)));

  let card = nothing, groups = [], alts = nothing, none = nothing;
  if (m && !m.error) {
    const isCompare = m.card && m.card.kind === 'compare';
    if (m.card && !pairCard) card = html`<div class="ss-ans" data-answer=${m.card.kind}>${isCompare ? compare(m.card) : answer(m.card)}</div>`;
    groups = m.groups.map((g) => (g.key === 'players' ? Object.assign({}, g, { items: g.items.filter((p) => !seen.has(p.href)) })
      : g.key === 'teams' ? Object.assign({}, g, { items: g.items.filter((t) => (t.kind === 'school' ? !pairCard && !school : !seen.has(t.side.href) && !pairKeys.has('t:' + t.side.team.league + ':' + t.side.team.id))) }) : g)).filter((g) => g.items.length);
    groups = filterGroups(groups, S.chip).groups;
    if (m.alternatives.length && S.chip === 'all') alts = ui.chips(m.alternatives, (c) => setQuery(c.query, { now: true }), 'Also try');
    /* round 12 audit 2 M1: one "Did you mean" only. The local closest names are listed above under that title; the
       remote near names add only the ones not already there, with no second title */
    const fixedName = L.corrected && norm(L.corrected) !== norm(typed);
    const localNear = new Set(L.items.length ? [] : L.near.map((e) => hrefOf(e.go)));
    const near = (m.near || []).filter((n) => !localNear.has(n.href));
    if (m.empty && !L.items.length) none = html`${ui.card({ body: ui.empty(`Nothing found for "${S.asked}"`) })}
      ${near.length ? html`${localNear.size ? nothing : html`<h3 class="ss-h" data-dym-h>${fixedName ? 'Closest names' : 'Did you mean'}</h3>`}${ui.card({ flush: true, body: near.map((n) => ui.listRow({ title: n.label, sub: n.sub, href: n.href })) })}` : nothing}
      ${m.suggestions.length ? ui.chips(m.suggestions, (c) => setQuery(c.query, { now: true }), 'Try') : nothing}`;
    if (q.status !== 'loading') XS.result(S.asked, m.empty && !L.items.length);
  }
  const fixed = L.corrected && norm(L.corrected) !== norm(typed) ? L.corrected : null;
  const showing = m && m.correctedText && !fixed ? html`<p class="s-cor">${m.correctedText}</p>` : nothing;
  const waiting = !m && !L.items.length && !L.near.length;
  return html`
    ${fixed ? dym(fixed) : showing}
    ${pair}${card}
    ${localRows(items, card !== nothing || pair !== nothing ? 'More matches' : 'Top matches')}
    ${!L.items.length && L.near.length ? localRows(L.near, fixed ? 'Closest names' : 'Did you mean') : nothing}
    ${alts}
    ${groups.map((g) => key(g.key, group(g)))}
    ${m && m.error ? ui.card({ body: html`${ui.empty('Search did not load')}<button type="button" class="pill" @click=${retry}>Try again</button>` }) : nothing}
    ${none}
    ${slow ? ui.card({ body: html`<p class="ans-n" data-slow>The full answer is taking longer than usual.</p><button type="button" class="pill" @click=${retry}>Try again</button>` }) : nothing}
    ${waiting && !slow && S.asked ? ui.card({ flush: true, body: ui.skeleton('list', 4) }) : nothing}`;
}
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
function retry() { const a = S.asked; invalidate((e) => e.fn === 'search' && e.args[0] === a); S.askedAt = Date.now(); shell.update(); }

/* ---------- the empty field ---------- */
function onNow() {
  const t = peek('today', {}); const fol = window.RV && window.RV.follows ? window.RV.follows.all() : null; if (!t || !fol) return [];
  const mine = new Set(((fol && fol.teams) || []).map((f) => f.league + ':' + f.id)); const out = [];
  (t.leagues || []).forEach((l) => (l.games || []).forEach((g) => ['home', 'away'].forEach((s) => { const x = g[s]; if (!x || !mine.has(g.league + ':' + x.id) || out.some((c) => c.id === x.id)) return;
    const n = x.short || x.name; out.push({ id: x.id, live: g.status === 'live', done: g.status === 'final', label: n, query: `${n} ${g.status === 'final' ? 'last game' : 'tonight'}` }); })));
  return out.sort((a, b) => (b.live - a.live) || (a.done - b.done)).slice(0, 6);
}
const TRY = [['Injuries', ['Who is hurt on the Celtics', 'Most severe injuries in the WNBA', 'What does day to day mean']],
  ['Last night', ['Who scored the most last night', 'Thunder box score last night']],
  ['Players and teams', ['Shai vs Luka', 'Wemby height', 'Duke schedule', 'UConn vs South Carolina']],
  ['Champions', ['Who won the 2024 NBA championship', 'WNBA champions']],
  ['Recruits', ['Top high school player', 'Flagg vs Acuff vs Harper']]];
function emptyField() {
  const r = recentSearches(recentList());
  const t = peek('today', {}); const names = {};
  ((t && t.myTeams) || []).forEach((m) => { if (m.team) names[m.team.league + ':' + m.team.id] = m.team; });
  const ask = suggestions(window.RV && window.RV.follows ? window.RV.follows.all() : null, names);
  const now = onNow();
  const run = (q) => () => { remember(q); setQuery(q, { now: true }); };
  return html`${r.items.length ? html`<div class="ss-h"><h3>Recent</h3><button type="button" class="ss-clear" @click=${() => { store().set(RECENT, []); shell.update(); }}>Clear</button></div>
    <div class="ss-rec">${r.items.map((it) => key(it.query, html`<div class="rs-row"><button type="button" class="lr rs" @click=${() => setQuery(it.query, { now: true })}>
      <span class="ss-ri">${ui.glyph('history', { cls: 'gly' })}</span><span class="lr-text"><span class="lr-title">${it.label}</span></span></button>
      <button type="button" class="ib rs-x" aria-label=${'Remove ' + it.label + ' from recent'} @click=${() => { forget(it.query); shell.update(); }}>${ui.glyph('close', { cls: 'gly gly--s' })}</button></div>`))}</div>` : nothing}
    ${now.length ? html`<h3 class="ss-h">${now.some((c) => c.live) ? 'On now' : 'Your teams today'}</h3>
      <div class="ss-tags" data-onnow>${now.map((c) => html`<button type="button" class="pill ss-tag" @click=${run(c.query)}>${c.live ? html`<span class="live-dot" aria-hidden="true"></span>` : nothing}<span>${c.label}${c.live ? ', live' : c.done ? ', final' : ''}</span></button>`)}</div>` : nothing}
    <h3 class="ss-h">Suggestions</h3>
    <div class="ss-tags">${ask.map((c) => key(c.query, html`<button type="button" class="pill ss-tag" @click=${run(c.query)}>${ui.glyph('trend', { cls: 'gly gly--s' })}<span>${c.label}</span></button>`))}</div>
    <h3 class="ss-h">Try asking</h3>
    ${TRY.map(([h, qs]) => html`<div class="ss-try" data-try><p class="ss-tryh">${h}</p><div class="ss-tags">${qs.map((q) => html`<button type="button" class="pill ss-tag" @click=${run(q)}><span>${q}</span></button>`)}</div></div>`)}`;
}
function statsCard() {
  return ui.card({ title: 'Search stats, this phone only', body: html`<dl class="sxf">${XS.lines().map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>
    <div class="ss-tags"><button type="button" class="pill" @click=${() => { XS.reset(); shell.update(); }}>Reset</button><button type="button" class="pill" @click=${() => { S.showStats = false; shell.update(); }}>Close</button></div>` });
}

/* ---------- voice (the phone's own recognizer, when it has one) ---------- */
const SR = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition || null : null;
function listen() {
  if (!SR) return; const r = new SR(); r.lang = 'en-US'; r.interimResults = true; r.maxAlternatives = 1; S.listening = true; shell.update();
  const stop = () => { S.listening = false; shell.update(); };
  r.onresult = (ev) => { const t = [...ev.results].map((x) => x[0].transcript).join(' ').trim(); if (ev.results[ev.results.length - 1].isFinal) { remember(t); setQuery(t, { now: true }); } else setQuery(t); };
  r.onerror = stop; r.onend = stop; try { r.start(); } catch (e) { stop(); }
}

/* a tap on a result: kept in Recent and counted (row number, or the answer) */
function tapped(e) {
  const a = e.target.closest('a[href]'); if (!a || !S.typed.trim()) return;
  remember(S.typed.trim());
  const row = a.closest('[data-group="local"] .card > *'); XS.tap(row ? [...row.parentElement.children].indexOf(row) + 1 : 0);
}
let press = 0;
const pressOn = () => { clearTimeout(press); press = setTimeout(() => { S.showStats = !S.showStats; shell.update(); }, 650); };
const pressOff = () => clearTimeout(press);

/** The page: the band with the back arrow and the field, the pills, the body. */
export function view(route, app) {
  sync();
  const L = S.typed.trim() ? findLocal(S.typed) : (local(), { items: [], near: [], corrected: null, ready: false });
  if (S.typed.trim() && L.ready === false && !S.asked && S.typed.trim().length >= 1) { /* names still loading: the answer is asked as usual */ }
  later('injuries', {});
  const submit = (e) => { e.preventDefault(); const t = S.typed.trim(); if (t.length >= 2) { remember(t); setQuery(S.typed, { now: true }); } const i = e.currentTarget.querySelector('input'); if (i) i.blur(); };
  const body = !S.typed.trim() ? emptyField() : results(L);
  return html`<div class="pg ss-page" @click=${tapped}>
    <header class="topb ss-band"><h1 class="vh">Search</h1><div class="topb-row ss-row">
      <button type="button" class="ib nav-back ss-back" aria-label="Close search" @click=${() => app.back()}>${ui.glyph('back')}</button>
      <form class="topb-sf ss-f" role="search" @submit=${submit}>
        <span class="ss-magw" @pointerdown=${pressOn} @pointerup=${pressOff} @pointerleave=${pressOff} @pointercancel=${pressOff}>${ui.glyph('search', { cls: 'gly topb-mag ss-mag' })}</span>
        <input class="ss-in" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Search"
          placeholder=${S.listening ? 'Listening' : 'Search RIVL'} .value=${S.typed} @input=${(e) => setQuery(e.target.value)} data-autofocus>
        ${S.typed ? html`<button type="button" class="ib ss-x" aria-label="Clear search" @click=${(e) => { const i = e.currentTarget.closest('form').querySelector('input'); setQuery('', { now: true }); if (i) i.focus(); }}>${ui.glyph('close')}</button>`
          : SR ? html`<button type="button" class="ib ss-mic" aria-label="Speak your search" @click=${listen}>${ui.glyph('mic')}</button>` : nothing}
      </form></div></header>
    <div class="ss-chips" role="tablist" aria-label="Show">${CHIPS.map((c) => html`<button type="button" role="tab" class="pill ss-chip" data-chip=${c.key}
      aria-selected=${c.key === S.chip ? 'true' : 'false'} @click=${() => setChip(c.key)}>${c.label}</button>`)}</div>
    <div class="ss-body">${S.showStats ? statsCard() : nothing}${body}</div></div>`;
}

/* the field takes the keyboard when Search opens (a fresh entry with nothing typed) */
document.addEventListener('rivl:route', (e) => {
  const r = e.detail && e.detail.route;
  if (!r || r.name !== 'search') return;
  requestAnimationFrame(() => { const i = document.querySelector('[data-child]:not([hidden]) .ss-in'); if (i && !i.value) { try { i.focus({ preventScroll: true }); } catch (err) { /* old browser */ } } });
});

/* Escape closes Search, as the sheet's did */
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.documentElement.dataset.page === 'search' && !document.querySelector('.ov, .ly')) shell.back(); });

/** openSearch({chip, q}): Search as a page over the current tab (the magnifier in every band, Following's Add cells). */
export function openSearch({ chip = 'all', q = '' } = {}) {
  S.seed = { chip, q }; S.entry = null;
  navigate('#search');
  return null;
}
