/* Search, FotMob style (round 4). It left the bottom bar: the magnifier at the top of every tab root opens it as a sheet
   over the page (openSearch), and #search still opens it as a page of its own. Both draw the same panel: back arrow and
   the field, the chips All, Teams, Players, Games, Leagues, then Recent and Suggestions while the field is empty, or the
   direct answer card on top and the results grouped under it. A school shows its Men's and Women's programmes side by
   side, labelled. Data: query('search', text) (core/data.js loads next/search.js). */
import { dragToClose } from '../ui/overlay.js';
import { html, render, nothing, key } from '../core/html.js';
import { query, peek, subscribe } from '../core/data.js';
import { app as shell, openLayer } from '../core/router.js';
import * as ui from '../ui/components/index.js';
import { hides } from '../core/spoiler.js';
import { search as searchModel, recentSearches, rememberSearch, suggestions, filterGroups, CHIPS } from '../models/search.js';

export const title = 'Search';

const S = { typed: null, asked: '', timer: 0, wired: false, chip: 'all', sheet: null };
const RECENT = 'v5:xrecent';   // the old app's key, so both apps share recent searches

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
    if (r && r.tab && (S.typed || S.asked)) { clearTimeout(S.timer); S.typed = ''; S.asked = ''; S.chip = 'all'; }
  });
}

function setQuery(text, { now = false } = {}) {
  S.typed = text;
  shell.setState({ q: text });
  clearTimeout(S.timer);
  const t = text.trim();
  if (now || t.length < 2) { S.asked = t.length >= 2 ? t : ''; repaint(); return; }
  repaint();
  S.timer = setTimeout(() => { S.asked = S.typed.trim(); repaint(); }, 250);
}

/* a search model game row in the shape the kit's match row reads (RV's game row) */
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
    case 'games': body = g.items.map((r) => key(r.league + r.id, ui.matchRow(asGame(r), { href: r.href }))); break;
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

function results(m) {
  const run = (c) => setQuery(c.query, { now: true });
  const tapped = (e) => { if (e.target.closest('a[href]')) remember(S.asked); };
  if (m.error) return ui.card({ body: html`${ui.empty(m.errorText || 'Search did not load')}` });
  const f = filterGroups(m.groups, S.chip);
  return html`
    ${m.correctedText ? html`<p class="s-cor">${m.correctedText}</p>` : nothing}
    ${m.card ? html`<div class="ss-ans" @click=${tapped}>${ui.answerCard(answerOf(m.card))}</div>` : nothing}
    ${m.alternatives.length && S.chip === 'all' ? ui.chips(m.alternatives, run, 'Also try') : nothing}
    ${f.groups.map((g) => key(g.key, group(g, tapped)))}
    ${!m.empty && !f.groups.length ? ui.card({ body: ui.empty(`No ${f.label.toLowerCase()} for "${S.asked}"`) }) : nothing}
    ${m.empty ? html`${ui.card({ body: ui.empty(`Nothing for "${S.asked}"`) })}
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
    <div class="ss-tags">${ask.map((c) => key(c.query, html`<button type="button" class="ss-tag" @click=${() => setQuery(c.query, { now: true })}>${ui.glyph('trend', { cls: 'gly gly--s' })}<span>${c.label}</span></button>`))}</div>`;
}

/** The panel both homes draw. onBack: the back arrow (closes the sheet, or leaves the page). */
function panel(onBack) {
  wire();
  if (S.typed === null) { S.typed = shell.getState('q') || ''; S.asked = S.typed.trim().length >= 2 ? S.typed.trim() : ''; }
  const q = S.asked ? query('search', S.asked) : null;
  const m = q && q.data ? searchModel(q.data) : null;
  const submit = (e) => { e.preventDefault(); const t = S.typed.trim(); if (t.length >= 2) { remember(t); setQuery(S.typed, { now: true }); } e.currentTarget.querySelector('input').blur(); };
  return html`
    <form class="ss-f" role="search" @submit=${submit}>
      <button type="button" class="ib ss-back" aria-label="Close search" @click=${onBack}>${ui.glyph('arrowBack')}</button>
      <input class="ss-in" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Search"
        placeholder="Search teams, players, games" .value=${S.typed} @input=${(e) => setQuery(e.target.value)}>
      ${S.typed ? html`<button type="button" class="ib ss-x" aria-label="Clear search" @click=${(e) => { const i = e.currentTarget.closest('form').querySelector('input'); setQuery('', { now: true }); if (i) i.focus(); }}>${ui.glyph('close')}</button>` : nothing}
    </form>
    <div class="ss-chips" role="tablist" aria-label="Show">${CHIPS.map((c) => html`<button type="button" role="tab" class="ss-chip" data-chip=${c.key}
      aria-selected=${c.key === S.chip ? 'true' : 'false'} @click=${() => { S.chip = c.key; repaint(); }}>${c.label}</button>`)}</div>
    <div class="ss-body">
      ${!S.asked ? recent() : !q.data ? (q.status === 'error' ? ui.card({ body: ui.empty('Search did not load') }) : ui.card({ flush: true, body: ui.skeleton('list', 4) })) : results(m)}
    </div>`;
}

/** openSearch(): Search as a sheet over the page it was opened from. Back, Escape, the arrow and a tap outside close it;
    a result opens its page (the router closes the sheet on the way). Opens with an empty field. */
export function openSearch() {
  if (S.sheet) return S.sheet;
  clearTimeout(S.timer); S.typed = ''; S.asked = ''; S.chip = 'all';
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
  return html`<div class="pg ss-page"><h1 class="vh">Search</h1><div class="ss-sheet">${panel(() => app.back())}</div></div>`;
}
