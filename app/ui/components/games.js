// Games: FotMob's league card with match rows, the live mark, form chips and the "Who will win" card.
// Match row, FotMob layout: status at the left, home name right-aligned, logo, score or time centred on the row,
// logo, away name. Basketball adds each team's record in quiet grey under its name.
import { html, nothing } from '../../core/html.js';
import { gameColors, sideStyle } from '../../ui/color.js';
import { logo, timeParts, teamName, rowName } from './util.js';
import { glyph } from './glyphs.js';

const OFF = { postponed: 'Postponed', cancelled: 'Canceled', suspended: 'Suspended', delayed: 'Delayed' };

/** liveMark(text): the red live mark (dot and clock). */
export const liveMark = (text) => html`<span class="live" data-live><span class="live-dot" aria-hidden="true"></span>${text}</span>`;

function team(t, role) {
  const tbd = !t || t.tbd;
  return html`<span class=${'mr-t mr-t--' + role}>
    <span class="mr-n">${t && t.rank ? html`<span class="mr-rank">${t.rank}</span>` : nothing}${tbd ? 'To be decided' : rowName(t)}</span>
    ${t && t.record ? html`<span class="mr-rec">${t.record}</span>` : nothing}</span>`;
}

function middle(g) {
  if (g.status === 'live' || g.status === 'final') return html`<span class="mr-score">${g.home.score} - ${g.away.score}</span>`;
  if (OFF[g.status]) return html`<span class="mr-time mr-off">${OFF[g.status]}</span>`;
  const t = g.start && !g.start.timeTbd ? timeParts(g.start.time) : null;
  const tv = g.tv && g.tv.label ? html`<span class="mr-tv">${g.tv.label}</span>` : nothing;
  return html`${t ? html`<span class="mr-time">${t.digits}<br>${t.unit}</span>` : html`<span class="mr-time">TBD</span>`}${tv}`;
}

function left(g) {
  if (g.status === 'live') {
    const c = g.clock || {};
    return html`<span class="mr-l mr-live" data-live><span>${c.periodLabel || 'Live'}</span><span>${c.display || ''}</span></span>`;
  }
  if (g.status === 'final') return html`<span class="mr-l"><span class="mr-badge">${g.statusText && g.statusText.length <= 5 ? g.statusText : 'Final'}</span></span>`;
  return html`<span class="mr-l"></span>`;
}

/** matchRow(game, {href, result}) result: 'W' | 'L' colours the score pill from one team's side (team schedule). */
export function matchRow(g, { href = null, result = null } = {}) {
  const mid = result && (g.status === 'final')
    ? html`<span class=${'mr-pill mr-pill--' + result}>${g.home.score} - ${g.away.score}</span>` : middle(g);
  const body = html`${left(g)}${team(g.home, 'home')}${logo(g.home && !g.home.tbd ? g.home : null, 'row')}
    <span class="mr-mid">${mid}</span>
    ${logo(g.away && !g.away.tbd ? g.away : null, 'row')}${team(g.away, 'away')}<span class="mr-r"></span>
    ${g.note ? html`<span class="mr-note">${g.note}</span>` : nothing}`;
  const label = describe(g);
  return href ? html`<a class=${'mr mr--' + g.status} href=${href} aria-label=${label}>${body}</a>`
    : html`<div class=${'mr mr--' + g.status} role="group" aria-label=${label}>${body}</div>`;
}

/** The sentence a screen reader hears for one row. */
export function describe(g) {
  const a = teamName(g.away), h = teamName(g.home);
  if (g.status === 'final') return `${h} ${g.home.score}, ${a} ${g.away.score}, final`;
  if (g.status === 'live') return `${h} ${g.home.score}, ${a} ${g.away.score}, ${g.clock ? g.clock.text : 'live'}`;
  if (OFF[g.status]) return `${a} at ${h}, ${OFF[g.status].toLowerCase()}`;
  return `${a} at ${h}, ${g.start && g.start.text ? g.start.text : 'time to be decided'}`;
}

/** leagueCard({league:{label, logo}, games, open, onToggle, href, rowHref}): FotMob's league card. */
export function leagueCard({ title, mark = null, games, open = true, onToggle = null, rowHref = null, kicker = null }) {
  return html`<section class="card lc" aria-label=${title}>
    <button type="button" class="lc-h" aria-expanded=${open ? 'true' : 'false'} @click=${onToggle}>
      <span class="lc-mark">${mark}</span><span class="lc-t">${title}</span>${kicker ? html`<span class="lc-k">${kicker}</span>` : nothing}
      ${glyph(open ? 'chevronUp' : 'chevronDown', { cls: 'gly gly--s lc-chev' })}</button>
    ${open ? html`<div class="lc-b">${games.map((g) => matchRow(g, { href: rowHref ? rowHref(g) : null }))}</div>` : nothing}
  </section>`;
}

/** formChips(results:['W','L',...], {latest}) newest last; the newest gets FotMob's underline. */
export function formChips(results, { label = 'Recent results' } = {}) {
  return html`<span class="form" role="img" aria-label=${label + ': ' + results.map((r) => (r === 'W' ? 'win' : r === 'L' ? 'loss' : 'draw')).join(', ')}>${results.map((r, i) => html`
    <span class=${'fc fc--' + r + (i === results.length - 1 ? ' is-last' : '')} aria-hidden="true">${r}</span>`)}</span>`;
}

/** whoWillWin({home, away, chance:{homePct, awayPct, live}, basis}): FotMob's "Who will win" card, two teams, one bar. */
export function whoWillWin({ home, away, chance, basis = null }) {
  const c = gameColors(home, away);
  const h = Math.round(chance.homePct), a = Math.round(chance.awayPct);
  const label = `Win chance${chance.live ? ', live' : ''}: ${home.short} ${h} percent, ${away.short} ${a} percent`;
  return html`<section class="card wc" aria-label=${label}>
    <div class="card-h"><h2 class="card-t">Who will win?</h2>${basis ? html`<span class="card-aside">${basis}</span>` : nothing}</div>
    <div class="wc-row">
      <span class=${'wc-side' + (h >= a ? ' is-fav' : '')}>${logo(home, 'table')}<span class="wc-pct">${h}%</span></span>
      <span class=${'wc-side wc-side--a' + (a > h ? ' is-fav' : '')}><span class="wc-pct">${a}%</span>${logo(away, 'table')}</span>
    </div>
    <svg class="wc-bar" aria-hidden="true" width="100%">
      <rect class="wc-h tc" style=${sideStyle(c, 'home')} x="0" y="0" height="100%" width=${h + '%'} rx="3"></rect>
      <rect class="wc-a tc" style=${sideStyle(c, 'away')} x=${h + '%'} y="0" height="100%" width=${a + '%'} rx="3"></rect>
    </svg>
  </section>`;
}
