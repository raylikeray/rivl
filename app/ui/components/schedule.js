/* Round 5, stream G: the season schedule, copied from Sofascore's team Games tab.
   A List / Calendar switch; the list is one season, opened at today, in compact rows (date over status on the left, the
   two teams stacked with the home side marked "@", the scores stacked on the right, a W or L circle for a final); a
   floating Today pill brings the list back to today; the calendar is a month grid of the same games.
   Rows read models/team.js schedRow(); the player row reads a game log row. Hide scores is honoured (core/spoiler.js). */
import { html, nothing, key } from '../../core/html.js';
import { hides } from '../../core/spoiler.js';
import { glyph } from './glyphs.js';
import { logo } from './util.js';
import { leagueMark, showScore } from './games.js';

/** schedSwitch({view, onPick}): Sofascore's two-part switch, List first. */
export function schedSwitch({ view = 'list', onPick }) {
  const item = (k, label) => html`<button type="button" class="sch-sw-i" role="radio" aria-checked=${view === k ? 'true' : 'false'} data-view=${k} @click=${(e) => onPick(k, e.currentTarget.closest('.sch'))}>${label}</button>`;
  return html`<div class="sch-sw" role="radiogroup" aria-label="Schedule view">${item('list', 'List')}${item('calendar', 'Calendar')}</div>`;
}

/** schedFilter({competitions, filter, onPick}): "All competitions" and only the competitions in the list. */
export function schedFilter({ competitions = [], filter = 'all', onPick }) {
  return html`<label class="sch-f"><span class="vh">Competition</span>
    <select class="sch-f-s" .value=${filter} @change=${(e) => onPick(e.currentTarget.value)}>
      <option value="all" ?selected=${filter === 'all'}>All competitions</option>
      ${competitions.map((c) => html`<option value=${c.key} ?selected=${filter === c.key}>${c.label}</option>`)}
    </select>${glyph('chevronDown', { cls: 'gly gly--s sch-f-g' })}</label>`;
}

const liveDot = (live) => (live ? html`<span class="live-dot" aria-hidden="true"></span>` : nothing);
const when = (top, bottom, live) => (bottom == null
  ? html`<span class="sr-when"><span class=${'sr-s sr-s--one' + (live ? ' is-live' : '')}>${liveDot(live)}${top}</span></span>`
  : html`<span class="sr-when"><span class="sr-d">${top}</span><span class=${'sr-s' + (live ? ' is-live' : '')}>${liveDot(live)}${bottom}</span></span>`);

function describe(r, hid) {
  const [a, h] = r.sides;
  const vs = a.name + (h.at ? ' at ' : ' and ') + h.name;
  if (r.isPre) return vs + ', ' + [r.top, r.bottom].filter(Boolean).join(', ');
  if (hid) return vs + ', ' + (r.isLive ? 'live' : 'final') + ', score hidden';
  const sc = a.score != null && h.score != null ? ', ' + a.score + ' to ' + h.score : '';
  return vs + ', ' + (r.isLive ? 'live, ' + (r.bottom || r.top) : 'final') + sc + (r.result ? ', ' + (r.result === 'W' ? 'won' : 'lost') : '');
}

/** schedRow(row, {anchor}): one compact row; row from models/team.js schedRow(). */
export function schedRow(r, { anchor = false } = {}) {
  const hid = hides(r);
  const showSc = !hid && (r.isLive || r.isFinal);
  const teams = html`<span class="sr-ts">${r.sides.map((s) => html`<span class=${'sr-t' + (!hid && s.lost ? ' is-lost' : '')}>${logo(s.team, 'xs')}<span class="sr-n">${s.at ? '@ ' : ''}${s.name}</span></span>`)}</span>`;
  const scores = showSc ? html`<span class=${'sr-sc' + (r.isLive ? ' is-live' : '')}>${r.sides.map((s) => html`<span class=${'sr-v' + (s.won ? ' is-win' : '') + (s.lost ? ' is-lost' : '')}>${s.score == null ? '-' : s.score}</span>`)}</span>` : nothing;
  const end = hid ? html`<span class="sr-end">${showScore(r.id, { short: true })}</span>`
    : r.result ? html`<span class="sr-end"><span class=${'sr-wl sr-wl--' + r.result} aria-hidden="true">${r.result}</span></span>` : html`<span class="sr-end"></span>`;
  return html`<a class=${'sr sr--' + r.status + (anchor ? ' is-anchor' : '')} href=${r.href || null} data-game=${r.id} ?data-anchor=${anchor} aria-label=${describe(r, hid)}>
    ${when(r.top, r.bottom, r.isLive && !hid)}${teams}${scores}${end}</a>`;
}

/** schedHead(league, label): Sofascore's competition header, only where the competition changes. */
export const schedHead = (lk, label) => html`<div class="sr-h">${leagueMark(lk, 'flag')}<span>${label}</span></div>`;

/** seasonList({list, league, listKey}): the one list of the season, heads where the competition changes; the row at
    today's place carries data-anchor (the screen scrolls to it, syncSchedule below). */
export function seasonList({ list, league, listKey }) {
  if (!list.rows.length) return html`<div class="card sch-l" data-key=${listKey}><p class="sch-empty">No games on the schedule yet</p></div>`;
  return html`<div class="card sch-l" data-key=${listKey}>${list.rows.map((r, i) => key(r.id, html`${r.head ? schedHead(league, r.head) : nothing}${schedRow(r, { anchor: i === list.anchor })}`))}</div>`;
}

/** todayPill(): floats above the bottom bar while today's place is out of view (syncSchedule shows it). */
export const todayPill = () => html`<button type="button" class="sch-today" hidden aria-label="Back to today" @click=${(e) => toToday(e.currentTarget)}>Today${glyph('chevronDown', { cls: 'gly gly--s sch-today-g' })}</button>`;

/* ---------- calendar ---------- */
const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function tileLogo(t) {
  if (!t) return html`<span class="cl-lo"></span>`;
  const light = t.logo || null, dark = t.logoDark || t.logo || null;
  const hide = (e) => { e.currentTarget.hidden = true; };
  if (!light && !dark) return html`<span class="cl-lo"><span class="cl-ab">${t.abbr || (t.short || '').slice(0, 4)}</span></span>`;
  return html`<span class="cl-lo"><img class="cl-li" src=${light || dark} alt="" loading="lazy" decoding="async" @error=${hide}><img class="cl-di" src=${dark || light} alt="" loading="lazy" decoding="async" @error=${hide}></span>`;
}

function tile(c, lk) {
  if (!c.inMonth) return html`<span class="cl-d cl-d--out" aria-hidden="true"></span>`;
  const g = c.game;
  if (!g) return html`<span class=${'cl-d cl-d--none' + (c.today ? ' is-today' : '')}><span class="cl-n">${c.day}</span></span>`;
  const hid = hides(g);
  const opp = g.opponent ? g.opponent.short || g.opponent.name : 'Opponent';
  const foot = g.isFinal && !hid && g.result ? html`<span class=${'cl-r cl-r--' + g.result}>${g.scoreText}</span>`
    : g.isFinal ? html`<span class="cl-tm">Final</span>`
    : g.isLive ? html`<span class="cl-tm is-live">Live</span>`
    : g.isPre ? html`<span class="cl-tm">${g.timeText === 'TBD' ? 'TBD' : g.timeText}</span>` : html`<span class="cl-tm">${g.bottom}</span>`;
  const label = [c.day, (g.isHome ? 'vs ' : '@ ') + opp, g.isFinal && !hid && g.result ? (g.result === 'W' ? 'won ' : 'lost ') + g.scoreText : g.isPre ? g.timeText : g.isLive ? 'live' : 'final'].join(', ');
  return html`<a class=${'cl-d cl-d--' + (g.isHome ? 'home' : 'away') + (c.today ? ' is-today' : '')} href=${g.href} data-game=${g.id} aria-label=${label}>
    <span class="cl-n">${c.day}</span><span class="cl-lg">${leagueMark(g.league || lk, 'flag')}</span>${tileLogo(g.opponent)}${foot}</a>`;
}

/** seasonCalendar({cal, month, onMonth, league}): month name with a dropdown, prev and next arrows (season months only),
    Sunday to Saturday, a tile per day; home games light, away games dark; today ringed. */
export function seasonCalendar({ cal, month, onMonth, league }) {
  if (!cal.months.length) return html`<div class="card sch-cal"><p class="sch-empty">No games on the schedule yet</p></div>`;
  const i = Math.max(0, cal.months.findIndex((x) => x.key === month));
  const m = cal.months[i];
  const prev = i > 0 ? cal.months[i - 1].key : null, next = i < cal.months.length - 1 ? cal.months[i + 1].key : null;
  return html`<div class="card sch-cal">
    <div class="cl-top">
      <button type="button" class="cl-arr cl-arr--prev" aria-label="Previous month" ?disabled=${!prev} @click=${() => prev && onMonth(prev)}>${glyph('chevronRight', { cls: 'gly' })}</button>
      <label class="cl-m"><span class="vh">Month</span><select class="cl-m-s" .value=${m.key} @change=${(e) => onMonth(e.currentTarget.value)}>
        ${cal.months.map((x) => html`<option value=${x.key} ?selected=${x.key === m.key}>${x.label}</option>`)}</select>${glyph('chevronDown', { cls: 'gly gly--s cl-m-g' })}</label>
      <button type="button" class="cl-arr" aria-label="Next month" ?disabled=${!next} @click=${() => next && onMonth(next)}>${glyph('chevronRight', { cls: 'gly' })}</button>
    </div>
    <div class="cl-g" role="grid" aria-label=${m.label}>
      <div class="cl-wk cl-wk--h" role="row">${WEEK.map((d) => html`<span class="cl-wd" role="columnheader">${d}</span>`)}</div>
      ${m.weeks.map((w, wi) => key(m.key + ':' + wi, html`<div class="cl-wk" role="row">${w.map((c) => tile(c, league))}</div>`))}
    </div>
    <div class="cl-key"><span class="cl-k"><span class="cl-sw cl-sw--home" aria-hidden="true"></span>Home</span><span class="cl-k"><span class="cl-sw cl-sw--away" aria-hidden="true"></span>Away</span></div>
  </div>`;
}

/* ---------- player game log, the same compact row ---------- */
/** playerGames({rows, stats:[{key,label}], columns}): date and status left, opponent with @ or vs over the W or L pill
    with the score, then the player's PTS REB AST, under one small header row. rows: models/player.js game log rows. */
export function playerGames({ rows, columns, stats = [['pts', 'PTS'], ['reb', 'REB'], ['ast', 'AST']], dateOf }) {
  const idx = stats.map(([k]) => columns.findIndex((c) => c.key === k));
  return html`<div class="pg">
    <div class="pg-h" aria-hidden="true"><span class="pg-h-g">Game</span>${stats.map(([, l]) => html`<span class="pg-h-v">${l}</span>`)}</div>
    ${rows.map((r) => {
      const hid = r.resultText && hides({ id: r.gameId, isFinal: true });
      const res = r.resultText ? (hid ? showScore(r.gameId, { short: true }) : html`<span class=${'sr-pill sr-pill--' + (r.won ? 'W' : 'L')}>${r.resultText}</span>`) : html`<span class="sr-pill sr-pill--none">-</span>`;
      const vals = idx.map((i) => (i >= 0 && r.cells[i] != null ? r.cells[i] : '-'));
      const label = [r.opponentText, r.dayText, hid ? 'score hidden' : r.resultText, stats.map(([, l], j) => vals[j] + ' ' + l).join(', ')].filter(Boolean).join(', ');
      return key(r.gameId || r.dayText, html`<a class="sr pg-r" href=${r.href || null} data-game=${r.gameId} aria-label=${label}>
        ${when(dateOf(r) || '', 'FT', false)}
        <span class="pg-m"><span class="pg-o">${logo(r.opponent, 'xs')}<span class="sr-n">${r.opponentLong || r.opponentText || ''}</span></span>
        <span class="pg-res">${res}</span></span>
        ${vals.map((v, j) => html`<span class=${'pg-v' + (j === 0 ? ' is-pts' : '')}>${v}</span>`)}</a>`);
    })}</div>`;
}

/* ---------- today: scroll and the floating pill ---------- */
const anchored = new Set();
let io = null, ioEl = null, ioPill = null;
const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const shown = (el) => !!el && el.getClientRects().length > 0;

function stuckBottom(sch) {
  const bar = sch.querySelector('.sch-bar');
  if (!bar) return 0;
  const top = parseFloat(getComputedStyle(bar).top);
  return (Number.isFinite(top) ? top : 0) + bar.offsetHeight;
}
/* the row above today's (the last result) goes to the top of the view, today's place right under it */
function targetY(anchor) {
  const sch = anchor.closest('.sch');
  const prev = anchor.previousElementSibling;
  const el = prev && prev.classList.contains('sr') ? prev : anchor;
  return Math.max(0, Math.round(window.scrollY + el.getBoundingClientRect().top - stuckBottom(sch)));
}
function toToday(pill) {
  const sch = pill.closest('.sch'); const anchor = sch && sch.querySelector('.sch-l [data-anchor]');
  if (!anchor) return;
  window.scrollTo({ top: targetY(anchor), behavior: reduce() ? 'auto' : 'smooth' });
}

function watch(anchor, pill, sch) {
  if (io && ioEl === anchor && ioPill === pill) return;
  if (io) io.disconnect();
  io = null; ioEl = anchor; ioPill = pill;
  if (!anchor || !pill || typeof IntersectionObserver !== 'function') { if (pill) pill.hidden = true; return; }
  const top = stuckBottom(sch);
  const barH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bar-h')) || 0;
  io = new IntersectionObserver((entries) => {
    const e = entries[entries.length - 1];
    if (!shown(anchor)) { pill.hidden = true; return; }
    pill.hidden = e.isIntersecting;
    const up = e.boundingClientRect.top < top;
    pill.classList.toggle('is-up', up);
  }, { rootMargin: `-${Math.round(top)}px 0px -${Math.round(barH)}px 0px`, threshold: 0 });
  io.observe(anchor);
}

/** syncSchedule(): after a render of the team Games tab. The first time a list is shown for this history entry (and
    filter), the page scrolls to today's place; then the Today pill follows whether that place is in view. A return to
    the page with Back keeps the place the router restored. */
export function syncSchedule() {
  const sch = [...document.querySelectorAll('.sch')].find(shown);
  const list = sch && sch.querySelector('.sch-l');
  const pill = sch && sch.querySelector('.sch-today');
  if (!sch || !list) { watch(null, pill, sch); return; }
  const anchor = list.querySelector('[data-anchor]');
  const k = list.dataset.key + '|' + (history.state && history.state.n != null ? history.state.n : location.hash);
  if (anchor && !anchored.has(k)) { anchored.add(k); window.scrollTo(0, targetY(anchor)); }
  watch(anchor, pill, sch);
}
/** toTop(sch): after a view change, the switch comes back to the top of the view when the page had scrolled past it. */
export function schedTop(sch) {
  requestAnimationFrame(() => { if (!sch || !sch.isConnected) return; const t = sch.getBoundingClientRect().top; if (t < 0) window.scrollTo(0, Math.round(window.scrollY + t)); });
}
/** forgetSchedule(listKey): the list opens at today again next time (a filter or view change). */
export function forgetSchedule(listKey) { [...anchored].forEach((k) => { if (k.startsWith(listKey + '|')) anchored.delete(k); }); }
