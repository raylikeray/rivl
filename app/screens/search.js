/* Search, FotMob style (round 4). It left the bottom bar: the magnifier at the top of every tab root opens it as a sheet
   over the page (openSearch), and #search still opens it as a page of its own. Both draw the same panel: back arrow and
   the field, the chips All, Teams, Players, Games, Leagues, then Recent and Suggestions while the field is empty, or the
   direct answer card on top and the results grouped under it. A school shows its Men's and Women's programmes side by
   side, labelled. Data: query('search', text) (core/data.js loads next/search.js). */
import { dragToClose } from '../ui/overlay.js';
import { html, render, nothing, key } from '../core/html.js';
import { query, peek, load, subscribe } from '../core/data.js';
import * as follows from '../core/follows.js';
import { buildIndex, localSearch, compareSplit } from '../models/searchindex.js';
import { team as teamModel } from '../models/team.js';
import { app as shell, openLayer } from '../core/router.js';
import * as ui from '../ui/components/index.js';
import { hides } from '../core/spoiler.js';
import { search as searchModel, goHref, recentSearches, rememberSearch, suggestions, filterGroups, CHIPS } from '../models/search.js';

export const title = 'Search';

const S = { typed: null, asked: '', timer: 0, wired: false, chip: 'all', sheet: null };
const RECENT = 'v5:xrecent';
const POOL = { stat: 'min', limit: 2000 };   // the same cached answer Player traits uses: every qualified player of a league
const POOL_LEAGUES = ['nba', 'wnba', 'ncaam', 'ncaaw'];

/* The local index (round 5): follows and the league lists already in the cache. Rebuilt only when one of them changes,
   so a keystroke costs one pass over a few hundred names. */
const IX = { sig: null, list: [] };
function index() {
  const pools = POOL_LEAGUES.map((lk) => peek('leaders', lk, POOL));
  const mine = follows.players(); const ft = follows.teams(); const today = peek('today', {});
  const fav = new Set(); Object.keys(ft || {}).forEach((lk) => { if (Array.isArray(ft[lk])) ft[lk].forEach((id) => fav.add(lk + ':' + id)); });
  const sig = [pools, mine.length, fav.size, today];
  if (IX.sig && sig.every((x, i) => (Array.isArray(x) ? x.every((y, j) => y === IX.sig[i][j]) : x === IX.sig[i]))) return IX.list;
  IX.sig = sig;
  IX.list = buildIndex({ players: mine, pools, followedTeams: fav, teams: ((today && today.myTeams) || []).filter((m) => m && m.team).map((m) => ({ team: m.team, followed: true })) });
  return IX.list;
}
/* fetch the two pro leagues' lists when Search opens, off the typing path; they stay cached for 30 minutes */
let warmed = false;
function warm() {
  if (warmed) return; warmed = true;
  const go = () => ['nba', 'wnba'].forEach((lk) => { if (!peek('leaders', lk, POOL)) load('leaders', lk, POOL).then(repaint, () => {}); });
  if (typeof requestIdleCallback === 'function') requestIdleCallback(go, { timeout: 1500 }); else setTimeout(go, 300);
}
/* what the network is asked: a nickname's full name when the index knows it ("steph" asks for Stephen Curry) */
const askFor = (text) => { const t = text.trim(); const l = localSearch(index(), t, 1); return l.expanded || t; };   // the old app's key, so both apps share recent searches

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

/* one repaint for both homes of the panel: the page (the router's) and the sheet (its own host) */
function repaint() { if (S.sheet) S.sheet.update(); else shell.update(); }

/* leaving Search for a tab root clears the field; a page opened from a result keeps it */
function wire() {
  if (S.wired) return;
  S.wired = true;
  document.addEventListener('rivl:route', (e) => {
    const r = e.detail && e.detail.route;
    /* round 5 Z: a tab can return to a page it was left on (a league page under Leagues), so a switch of tab clears it too */
    if (r && (r.tab || e.detail.type === 'tab') && (S.typed || S.asked)) { clearTimeout(S.timer); S.typed = ''; S.asked = ''; S.chip = 'all'; }
  });
}

function setQuery(text, { now = false } = {}) {
  S.typed = text;
  shell.setState({ q: text });
  clearTimeout(S.timer);
  const t = text.trim();
  if (now || t.length < 2) { S.asked = t.length >= 2 ? askFor(t) : ''; repaint(); return; }
  repaint();   // the local matches show in this same frame; the network is asked once typing pauses
  S.timer = setTimeout(() => { S.asked = askFor(S.typed); repaint(); }, 250);
}

/* a search model game row in the shape the one game row reads (RV's game row) */
function asGame(r) {
  const side = (s) => (s ? Object.assign({}, s, { displayName: s.name, score: s.scoreValue != null ? s.scoreValue : s.score, record: s.record }) : null);
  return { id: r.id, league: r.league, status: r.isOff ? r.status : r.isLive ? 'live' : r.isFinal ? 'final' : 'pre', statusText: r.statusText,
    clock: r.isLive ? { display: r.clockText || r.statusText, periodLabel: r.halftime ? 'Half' : null, text: r.statusText } : null,
    start: r.start ? { time: r.start.time ? r.timeText : null, timeTbd: !!r.timeTbd, text: [r.dayText, r.timeText].filter(Boolean).join(', ') } : null,
    note: r.note, away: side(r.away), home: side(r.home) };
}

const P = (p) => (p ? { name: { full: p.name }, photo: p.photo, jersey: p.number } : { name: { full: '' }, photo: null });

function group(g, onTap) {
  let body;
  switch (g.key) {
    case 'teams': body = g.items.map((it, i) => key(i, it.kind === 'school' ? ui.schoolPair(it)
      : ui.listRow({ lead: { team: it.side.team }, title: it.side.team.name, sub: [it.side.rankText, it.side.recordText, it.side.stateText].filter(Boolean).join(', '), href: it.side.href }))); break;
    case 'players': body = g.items.map((p) => key(p.href || p.player.name, ui.statRow({ player: P(p.player), team: p.team, title: p.player.name,
      sub: [p.team ? p.team.name : null, p.leagueLabel].filter(Boolean).join(', '), value: p.lineText || '', href: p.href }))); break;
    case 'games': body = g.items.map((r) => key(r.league + r.id, ui.gameRow(asGame(r), { href: r.href, date: r.dayText || null, stream: 'search' }))); break;
    case 'injuries': body = g.items.map((p, i) => key(i, ui.statRow({ player: P(p.player), team: p.team, title: p.player ? p.player.name : '',
      sub: [p.team ? p.team.name : null, p.detail, p.returnText ? p.returnText.charAt(0).toLowerCase() + p.returnText.slice(1) : null].filter(Boolean).join(', '), value: html`<span class=${'inj inj--' + (p.severity >= 2 ? 'out' : 'q')}>${p.statusText}</span>`, href: p.href }))); break;
    case 'recruits': body = g.items.map((r, i) => key(i, ui.statRow({ player: { name: { full: r.name }, photo: r.photo, jersey: null }, team: null, title: r.name,
      sub: [r.classText, r.position, r.school].filter(Boolean).join(', '), value: html`<span class="rc-o">${r.rankText || ''}</span>`, href: r.href }))); break;
    case 'leagues': body = g.items.map((l) => key(l.key, html`<a class="lr" href=${l.href}>${ui.leagueMark(l.key, 'list')}<span class="lr-text"><span class="lr-title">${l.label}</span></span>${ui.glyph('chevronRight', { cls: 'gly gly--s card-chev' })}</a>`)); break;
    default: body = nothing;
  }
  return html`<div class="sg" data-group=${g.key} @click=${onTap}><h3 class="ss-h">${g.label}</h3>${ui.card({ flush: true, body })}</div>`;
}

/* Hide scores: an answer that tells a started game's result (a score, a team's last game, a player's game) says only
   that the score is hidden, with the control that shows it */
function answerOf(card) {
  const A = card.data || {};
  const games = [A.game, A.live, A.last && (A.last.game || A.last), A.tile && A.tile.live, A.tile && A.tile.last && A.tile.last.game].filter(Boolean);
  const g = games.find(hides);
  return g ? Object.assign({}, card, { line: html`Score hidden ${ui.showScore(g.id)}`, note: null }) : card;
}

/* the rows the local index found, drawn at once */
function localRows(items) {
  const f = S.chip === 'teams' ? items.filter((e) => e.kind === 'team') : S.chip === 'players' ? items.filter((e) => e.kind === 'player') : S.chip === 'all' ? items : [];
  if (!f.length) return nothing;
  return html`<div class="sg" data-group="local" @click=${(e) => { if (e.target.closest('a[href]')) remember(S.typed.trim()); }}><h3 class="ss-h">Top matches</h3>${ui.card({ flush: true, body: f.map((e) => key(e.key, e.kind === 'team'
    ? ui.listRow({ lead: { team: e.team }, title: e.name, sub: [e.sub, e.followed ? 'Following' : null].filter(Boolean).join(', '), href: e.href })
    : ui.statRow({ player: { name: { full: e.name }, photo: e.photo, jersey: null }, team: e.team && e.team.id ? e.team : null, title: e.name, sub: [e.sub, e.followed ? 'Following' : null].filter(Boolean).join(', '), value: e.valueText || '', href: e.href, lined: true }))) })}</div>`;
}
const didYouMean = (near) => (near.length ? html`<p class="s-dym" data-dym>Did you mean ${near.map((e, i) => html`${i ? ', ' : ''}<button type="button" class="s-dym-b" @click=${() => setQuery(e.name, { now: true })}>${e.name}</button>`)}?</p>` : nothing);

/* two teams: their last and next meeting, from the first team's schedule (asked for once the comparison is on screen) */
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
/* two players: the full compare screen (round 5, stream Q, #compare) */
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

function results(m, local) {
  const run = (c) => setQuery(c.query, { now: true });
  const tapped = (e) => { if (e.target.closest('a[href]')) remember(S.asked); };
  if (m.error) return html`${localRows(local.items)}${ui.card({ body: html`${ui.empty(m.errorText || 'Search did not load')}` })}`;
  /* the direct answer (or the comparison) always sits at the top, above the local matches (round 5 F); what the local rows
     already show is not listed twice */
  const seen = new Set(local.items.map((e) => e.href));
  const groups = m.groups.map((g) => (g.key === 'players' ? Object.assign({}, g, { items: g.items.filter((p) => !seen.has(p.href)) })
    : g.key === 'teams' ? Object.assign({}, g, { items: g.items.filter((t) => !(t.kind === 'team' && seen.has(t.side.href))) }) : g)).filter((g) => g.items.length);
  const f = filterGroups(groups, S.chip);
  const isCompare = m.card && m.card.kind === 'compare';
  const nothingAtAll = m.empty && !local.items.length;
  /* a near miss the network already put right says whom it shows */
  const cor = m.correctedText || (local.near[0] && m.card && m.card.title === local.near[0].name ? 'Showing ' + local.near[0].name : null);
  return html`
    ${cor ? html`<p class="s-cor">${cor}</p>` : nothing}
    ${isCompare ? html`<div class="ss-ans" @click=${tapped}>${compare(m.card)}</div>` : nothing}
    ${m.card && !isCompare ? html`<div class="ss-ans" @click=${tapped}>${ui.answerCard(answerOf(m.card))}</div>` : nothing}
    ${localRows(local.items)}
    ${m.alternatives.length && S.chip === 'all' ? ui.chips(m.alternatives, run, 'Also try') : nothing}
    ${f.groups.map((g) => key(g.key, group(g, tapped)))}
    ${!m.empty && !f.groups.length && !local.items.length && S.chip !== 'all' ? ui.card({ body: ui.empty(`No ${f.label.toLowerCase()} for "${S.asked}"`) }) : nothing}
    ${nothingAtAll ? html`${ui.card({ body: ui.empty(`Nothing for "${S.asked}"`) })}
      ${didYouMean(local.near)}
      ${(m.near || []).length ? html`<h3 class="ss-h">Did you mean</h3>${ui.card({ flush: true, body: m.near.map((n) => ui.listRow({ title: n.label, sub: n.sub, href: n.href })) })}` : nothing}
      ${m.suggestions.length ? ui.chips(m.suggestions, run, 'Try') : nothing}` : nothing}`;
}

/* the empty field: Recent (what was searched before, one tap to run it again), then Suggestions: things to ask, built
   from the follows. Followed teams' names come from the Games answer already in the cache (peek: no request from here).
   Nothing here is a made-up "popular" list: the feed has no such figure. */
function recent() {
  const r = recentSearches(recentList());
  const t = peek('today', {}); const names = {};
  ((t && t.myTeams) || []).forEach((m) => { if (m.team) names[m.team.league + ':' + m.team.id] = m.team; });
  const ask = suggestions(window.RV && window.RV.follows ? window.RV.follows.all() : null, names);
  return html`${r.items.length ? html`<div class="ss-h"><h3>Recent</h3><button type="button" class="ss-clear" @click=${() => { store().set(RECENT, []); repaint(); }}>Clear</button></div>
    <div class="ss-rec">${r.items.map((it) => key(it.query, html`<button type="button" class="lr rs" @click=${() => setQuery(it.query, { now: true })}>
      <span class="ss-ri">${ui.glyph('history', { cls: 'gly' })}</span><span class="lr-text"><span class="lr-title">${it.label}</span></span></button>`))}</div>` : nothing}
    <h3 class="ss-h">Suggestions</h3>
    <div class="ss-tags">${ask.map((c) => key(c.query, html`<button type="button" class="pill ss-tag" @click=${() => setQuery(c.query, { now: true })}>${ui.glyph('trend', { cls: 'gly gly--s' })}<span>${c.label}</span></button>`))}</div>`;
}

/** The panel both homes draw. onBack: the back arrow (closes the sheet, or leaves the page). */
function panel(onBack) {
  wire();
  if (S.typed === null) { S.typed = shell.getState('q') || ''; S.asked = S.typed.trim().length >= 2 ? S.typed.trim() : ''; }
  warm();
  const q = S.asked ? query('search', S.asked) : null;
  const m = q && q.data ? searchModel(q.data) : null;
  const typed = S.typed.trim();
  const local = typed ? localSearch(index(), typed) : { items: [], near: [], expanded: null };
  const submit = (e) => { e.preventDefault(); const t = S.typed.trim(); if (t.length >= 2) { remember(t); setQuery(S.typed, { now: true }); } e.currentTarget.querySelector('input').blur(); };
  return html`
    <header class="plh ss-plh"><button type="button" class="ib nav-back ss-back" aria-label="Close search" @click=${onBack}>${ui.glyph('back')}</button><h1 class="plh-t">Search</h1></header>
    <form class="ss-f" role="search" @submit=${submit}>
      ${ui.glyph('search', { cls: 'gly ss-mag' })}
      <input class="ss-in" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Search"
        placeholder="Search teams, players, games" .value=${S.typed} @input=${(e) => setQuery(e.target.value)}>
      ${S.typed ? html`<button type="button" class="ib ss-x" aria-label="Clear search" @click=${(e) => { const i = e.currentTarget.closest('form').querySelector('input'); setQuery('', { now: true }); if (i) i.focus(); }}>${ui.glyph('close')}</button>` : nothing}
    </form>
    <div class="ss-chips" role="tablist" aria-label="Show">${CHIPS.map((c) => html`<button type="button" role="tab" class="pill ss-chip" data-chip=${c.key}
      aria-selected=${c.key === S.chip ? 'true' : 'false'} @click=${() => { S.chip = c.key; repaint(); }}>${c.label}</button>`)}</div>
    <div class="ss-body">
      ${!S.asked ? html`${localRows(local.items)}${local.items.length ? nothing : recent()}`
        : !q.data ? html`${localRows(local.items)}${didYouMean(local.near)}${q.status === 'error' ? ui.card({ body: ui.empty('Search did not load') }) : local.items.length ? nothing : ui.card({ flush: true, body: ui.skeleton('list', 4) })}`
        : results(m, local)}
    </div>`;
}

/** openSearch(): Search as a sheet over the page it was opened from. Back, Escape, the arrow and a tap outside close it;
    a result opens its page (the router closes the sheet on the way). Opens with an empty field. Round 5 (stream H):
    {chip} opens it on that chip (Following's Add cells: 'teams', 'players', 'leagues'). */
export function openSearch({ chip = 'all' } = {}) {
  if (S.sheet) return S.sheet;
  clearTimeout(S.timer); S.typed = ''; S.asked = ''; S.chip = CHIPS.some((c) => c.key === chip) ? chip : 'all';
  const host = document.createElement('div');
  host.className = 'ss';
  document.body.append(host);
  document.documentElement.classList.add('ss-on');
  const before = document.activeElement;
  let gone = false; let off = null;
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const teardown = () => {
    gone = true; S.sheet = null;
    document.removeEventListener('keydown', onKey); if (off) off();
    document.documentElement.classList.remove('ss-on');
    host.remove();
    if (before && before.focus && before.isConnected) before.focus({ preventScroll: true });
  };
  const entry = openLayer(() => { if (!gone) teardown(); });
  function close() { if (gone) return; teardown(); entry.release(); }
  const update = () => { if (!gone) render(html`<div class="ss-dim" @click=${close}></div>
    <div class="ss-sheet" role="dialog" aria-modal="true" aria-label="Search">${panel(close)}</div>`, host); };
  S.sheet = { update, close, host };
  update();
  off = subscribe(update);
  document.addEventListener('keydown', onKey);
  dragToClose(host, { sheet: '.ss-sheet', dim: '.ss-dim', close });   // round 5: swipe down on the field row (or the list at its top) closes Search
  requestAnimationFrame(() => { if (gone) return; host.classList.add('is-in'); const i = host.querySelector('.ss-in'); if (i) i.focus({ preventScroll: true }); });
  return S.sheet;
}

/** The same panel as a page (#search: a typed address, an old bookmark, the old app's pickers). */
export function view(route, app) {
  return html`<div class="pg ss-page"><div class="ss-sheet">${panel(() => app.back())}</div></div>`;
}
