// The one score row, used for every list of games (Today, My teams, schedules, search, Unrivaled).
// Two stacked team lines and a status column behind a hairline. States: pre, live, final, postponed (and
// cancelled, suspended, delayed), and a team still to be decided.
// Final: winner semibold in ink with a filled caret in the winner's colour; loser regular, name in ink2, score in
// ink3 (digits 24 px only), logo dimmed. Live: leader in ink, trailing score dimmed, clock in live red.
import { html, nothing } from '../../core/html.js';
import { gameColors, sideStyle } from '../../ui/color.js';
import { icon, logo, timeParts, teamName, rowName } from './util.js';

const OFF = { postponed: 'Postponed', cancelled: 'Canceled', suspended: 'Suspended', delayed: 'Delayed' };

function side(t, role, g, colors) {
  const tbd = !t || t.tbd;
  const final = g.status === 'final';
  const live = g.status === 'live';
  const other = role === 'home' ? g.away : g.home;
  const won = final && t && t.winner;
  const lost = final && t && other && other.winner;
  const leading = live && t && other && t.score > other.score;
  const trailing = live && t && other && t.score < other.score;
  const hasScore = (final || live) && t && t.score != null;
  const wc = g.status === 'pre' && g.winChance ? g.winChance[role + 'Pct'] : null;
  const fav = wc != null && wc >= 50;
  const cls = ['sr-team', won && 'is-won', lost && 'is-lost', leading && 'is-lead', trailing && 'is-trail', tbd && 'is-tbd']
    .filter(Boolean).join(' ');
  return html`<div class=${cls}>
    ${logo(tbd ? null : t, 's', { dim: lost })}
    <span class="sr-name">
      ${t && t.rank ? html`<span class="sr-rank">${t.rank}</span>` : nothing}<span class="sr-label">${tbd ? 'To be decided' : rowName(t)}</span>${
        t && t.record ? html`<span class="sr-rec">${t.record}</span>` : nothing}
    </span>
    ${hasScore ? html`<span class="sr-score num n-row">${t.score}</span>` : nothing}
    ${fav ? html`<span class="sr-chance">${Math.round(wc)}%</span>` : nothing}
    <span class="sr-caret tc" style=${sideStyle(colors, role)}>${won ? icon('caret-left', { fill: true, size: 'xs' }) : nothing}</span>
  </div>`;
}

function status(g) {
  if (g.status === 'live') {
    const c = g.clock || {};
    return html`<div class="sr-status is-live" data-live>
      <span class="sr-st1"><span class="dot" aria-hidden="true"></span>${c.periodLabel || 'Live'}</span>
      <span class="sr-st2">${c.display || ''}</span></div>`;
  }
  if (g.status === 'final') {
    return html`<div class="sr-status"><span class="sr-st1">${g.statusText || 'Final'}</span>
      ${g.start && g.start.day && g.start.day !== 'Today' ? html`<span class="sr-st2">${g.start.day}</span>` : nothing}</div>`;
  }
  if (OFF[g.status]) {
    return html`<div class="sr-status is-off"><span class="sr-st1">${OFF[g.status]}</span>
      ${g.start && g.start.day ? html`<span class="sr-st2">${g.start.day}</span>` : nothing}</div>`;
  }
  const t = g.start && !g.start.timeTbd ? timeParts(g.start.time) : null;
  const tv = g.tv && g.tv.label;
  const day = g.start && g.start.day && g.start.day !== 'Today' ? g.start.day : null;
  return html`<div class="sr-status is-pre">
    ${t ? html`<span class="sr-time"><span class="num n-row">${t.digits}</span><span class="unit">${t.unit}</span></span>`
      : html`<span class="sr-st1">Time TBD</span>`}
    <span class="sr-st2">${day || tv || ''}</span>${day && tv ? html`<span class="sr-st2">${tv}</span>` : nothing}</div>`;
}

/** scoreRow(game, {href}) */
export function scoreRow(g, { href = null } = {}) {
  const colors = gameColors(g.home, g.away);
  const label = describe(g);
  const body = html`
    <div class="sr-teams">${side(g.away, 'away', g, colors)}${side(g.home, 'home', g, colors)}
      ${g.note ? html`<p class="sr-note">${g.note}</p>` : nothing}</div>
    ${status(g)}`;
  const c = `sr sr--${g.status}`;
  return href
    ? html`<a class=${c} href=${href} aria-label=${label}>${body}</a>`
    : html`<div class=${c} role="group" aria-label=${label}>${body}</div>`;
}

/** The sentence a screen reader hears for one row. */
export function describe(g) {
  const a = teamName(g.away), h = teamName(g.home);
  if (g.status === 'final') return `${a} ${g.away.score}, ${h} ${g.home.score}, final`;
  if (g.status === 'live') return `${a} ${g.away.score}, ${h} ${g.home.score}, ${g.clock ? g.clock.text : 'live'}`;
  if (OFF[g.status]) return `${a} at ${h}, ${OFF[g.status].toLowerCase()}`;
  return `${a} at ${h}, ${g.start && g.start.text ? g.start.text : 'time to be decided'}`;
}
