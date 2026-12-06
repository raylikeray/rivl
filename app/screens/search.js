/* Search tab root, FotMob's search: the field at the top with a large clear X, recent searches when it is empty,
   then the direct answer card and results grouped Teams / Players / Games / Injuries / Recruits / Leagues.
   A school shows its Men's and Women's programmes side by side, labelled.
   The typed text lives here and on the history entry (app.setState). Leaving Search for another tab clears it;
   opening a result and coming Back keeps it. Data: query('search', text) (core/data.js loads next/search.js). */
import { html, nothing, key } from '../core/html.js';
import { query, peek } from '../core/data.js';
import * as ui from '../ui/components/index.js';
import { hides } from '../core/spoiler.js';
import { search as searchModel, recentSearches, rememberSearch, suggestions } from '../models/search.js';

export const title = 'Search';

const S = { typed: null, asked: '', timer: 0, wired: false };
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

/* leaving Search for another tab clears the field; a child page opened from Search keeps it */
function wire(app) {
  if (S.wired) return;
  S.wired = true;
  document.addEventListener('rivl:route', (e) => {
    const r = e.detail && e.detail.route;
    if (r && r.tab && r.name !== 'search' && (S.typed || S.asked)) { clearTimeout(S.timer); S.typed = ''; S.asked = ''; }
  });
}

function setQuery(app, text, { now = false } = {}) {
  S.typed = text;
  app.setState({ q: text });
  clearTimeout(S.timer);
  const t = text.trim();
  if (now || t.length < 2) { S.asked = t.length >= 2 ? t : ''; app.update(); return; }
  app.update();
  S.timer = setTimeout(() => { S.asked = S.typed.trim(); app.update(); }, 250);
}

/* a search model game row in the shape the kit's match row reads (RV's game row) */
function asGame(r) {
  const side = (s) => (s ? Object.assign({}, s, { displayName: s.name, score: s.scoreValue != null ? s.scoreValue : s.score, record: s.record }) : null);
  return { id: r.id, league: r.league, status: r.isOff ? r.status : r.isLive ? 'live' : r.isFinal ? 'final' : 'pre', statusText: r.statusText,
    clock: r.isLive ? { display: r.clockText || r.statusText, periodLabel: r.halftime ? 'Half' : null, text: r.statusText } : null,
    start: r.start ? { time: r.start.time ? r.timeText : null, timeTbd: !!r.timeTbd, text: [r.dayText, r.timeText].filter(Boolean).join(', ') } : null,
    tv: r.tvText ? { label: r.tvText } : null, note: r.note, away: side(r.away), home: side(r.home) };
}

const P = (p) => (p ? { name: { full: p.name }, photo: p.photo, jersey: p.number } : { name: { full: '' }, photo: null });

function group(g, app, onTap) {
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
  return html`<div class="sg" @click=${onTap}>${ui.secTitle(g.label)}${ui.card({ flush: true, body })}</div>`;
}

/* Hide scores: an answer that tells a started game's result (a score, a team's last game, a player's game) says only
   that the score is hidden, with the control that shows it */
function answerOf(card) {
  const A = card.data || {};
  const games = [A.game, A.live, A.last && (A.last.game || A.last), A.tile && A.tile.live, A.tile && A.tile.last && A.tile.last.game].filter(Boolean);
  const g = games.find(hides);
  return g ? Object.assign({}, card, { line: html`Score hidden ${ui.showScore(g.id)}`, note: null }) : card;
}

function results(m, app) {
  const run = (c) => setQuery(app, c.query, { now: true });
  const tapped = (e) => { if (e.target.closest('a[href]')) remember(S.asked); };
  if (m.error) return ui.card({ body: html`${ui.empty(m.errorText || 'Search did not load')}` });
  return html`
    ${m.correctedText ? html`<p class="s-cor">${m.correctedText}</p>` : nothing}
    ${m.card ? html`<div @click=${tapped}>${ui.answerCard(answerOf(m.card))}</div>` : nothing}
    ${m.alternatives.length ? ui.chips(m.alternatives, run, 'Also try') : nothing}
    ${m.groups.map((g) => key(g.key, group(g, app, tapped)))}
    ${m.empty ? html`${ui.card({ body: ui.empty(`Nothing for "${S.asked}"`) })}
      ${(m.near || []).length ? html`${ui.secTitle('Did you mean')}${ui.card({ flush: true, body: m.near.map((n) => ui.listRow({ title: n.label, sub: n.sub, href: n.href })) })}` : nothing}
      ${m.suggestions.length ? ui.chips(m.suggestions, run, 'Try') : nothing}` : nothing}`;
}

/* the empty field: recent searches, then things to ask (minor 11: the empty state offered nothing new). Followed teams'
   names come from the Games answer already in the cache (peek: no request from here). */
function recent(app) {
  const r = recentSearches(recentList());
  const t = peek('today', {}); const names = {};
  ((t && t.myTeams) || []).forEach((m) => { if (m.team) names[m.team.league + ':' + m.team.id] = m.team; });
  const ask = suggestions(window.RV && window.RV.follows ? window.RV.follows.all() : null, names);
  return html`${r.items.length ? html`${ui.secTitle('Recent searches', { action: { label: 'Clear', href: '#search' } })}
    ${ui.card({ flush: true, body: r.items.map((it) => key(it.query, html`<button type="button" class="lr rs" @click=${() => setQuery(app, it.query, { now: true })}>
      ${ui.glyph('history', { cls: 'gly rs-i' })}<span class="lr-text"><span class="lr-title">${it.label}</span></span></button>`)) })}` : nothing}
    ${ui.secTitle('Suggestions')}<div class="s-sug">${ui.chips(ask, (c) => setQuery(app, c.query, { now: true }), 'Suggestions')}</div>`;
}

export function view(route, app) {
  wire(app);
  if (S.typed === null) { S.typed = app.getState('q') || ''; S.asked = S.typed.trim().length >= 2 ? S.typed.trim() : ''; }
  const q = S.asked ? query('search', S.asked) : null;
  const m = q && q.data ? searchModel(q.data) : null;
  const clearRecent = (e) => { const a = e.target.closest('.st-a'); if (a) { e.preventDefault(); store().set(RECENT, []); app.update(); } };
  return html`<div class="pg pg--search">
    <header class="ph"><div class="ph-top"></div><h1 class="ph-title">Search</h1></header>
    <form class="s-bar" role="search" @submit=${(e) => { e.preventDefault(); const t = S.typed.trim(); if (t.length >= 2) { remember(t); setQuery(app, S.typed, { now: true }); } e.target.querySelector('input').blur(); }}>
      ${ui.searchField({ value: S.typed, placeholder: 'Teams, players, games, recruits',
        onInput: (e) => setQuery(app, e.target.value), onClear: (e) => { setQuery(app, '', { now: true }); const i = e.currentTarget.closest('.sf').querySelector('input'); if (i) i.focus(); } })}
    </form>
    <div class="stack" @click=${clearRecent}>
      ${!S.asked ? recent(app) : !q.data ? (q.status === 'error' ? ui.card({ body: ui.empty('Search did not load') }) : ui.card({ flush: true, body: ui.skeleton('list', 4) })) : results(m, app)}
    </div></div>`;
}
