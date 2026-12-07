/* Game page, Sofascore's tabs (round 6, stream AC). Used by app/screens/game.js and the team compare screen only.
     wpChart        Details: the "Time left" chart (win probability, or the score margin), away above, home below
     courtCard      Details: the swipeable card on the orange court with page dots (Game summary, Current form ...)
     scoringByQ     Details: the scoring plays by quarter, each quarter a collapsible group with the running score
     compareButton  Details: "Compare teams"
     eventInfo      Details: league (chevron to the league), date and time (Add to calendar), arena, city
     watchCard      Details: Where to watch (the game's broadcasters)
     boxScore       Box score: team switch, Detailed view, Legend, rows with headshot, Starter badge, rating box
     injuriesCard   Box score: Injuries and suspensions (Out in red, Doubtful in orange)
     ringPair, barRows, statsPills  Statistics
     streaksCard, h2hRecord         Games
     timeoutBars    the header: timeouts left as small bars under each logo (live, when ESPN sends them)
   Bars and rings are SVG drawn from numbers (attributes, no inline lengths); team colours come from gameColors(). */
import { html, svg, key, nothing } from '../../core/html.js';
import { logo, shortName, rowName } from './util.js';
import { avatar } from './avatar.js';
import { card, statusBadge } from './blocks.js';
import { glyph, calendarGlyph } from './glyphs.js';
import { ratingBadge, tapPlayer } from './lineup.js';
import { gameColors, sideStyle } from '../../ui/color.js';

const both = (away, home) => gameColors(home, away);

/* ---------- Details: the Time left chart ---------- */
/** wpChart({wp, away, home}): wp from the game model (winProb). */
export function wpChart({ wp, away, home }) {
  if (!wp || wp.points.length < 2) return nothing;
  const c = both(away, home); const W = 300, H = 96, M = H / 2, A = 44;
  const xs = (x) => (x * W).toFixed(1);
  const area = (sign) => { const pts = wp.points.map((p) => xs(p.x) + ' ' + (M - Math.max(0, p.v * sign) * A * sign).toFixed(1));
    return 'M0 ' + M + ' L' + pts.join(' L') + ' L' + xs(wp.points[wp.points.length - 1].x) + ' ' + M + 'Z'; };
  const cols = []; for (let i = 1; i < 4; i++) cols.push(svg`<line class="gwp-g" x1=${(W * i) / 4} x2=${(W * i) / 4} y1="0" y2=${H}></line>`);
  return html`<section class="card gwp" aria-label=${wp.label}>
    <div class="gwp-h"><span class="gwp-t">${wp.label}</span><span class="gwp-lg">${logo(away, 'xs')}<span>${away.abbr || away.short}</span></span><span class="gwp-lg">${logo(home, 'xs')}<span>${home.abbr || home.short}</span></span></div>
    <div class="gwp-b"><svg class="gwp-svg" viewBox=${'0 0 ' + W + ' ' + H} preserveAspectRatio="none" role="img" aria-label=${wp.label + ' over the game, ' + (away.short || '') + ' above, ' + (home.short || '') + ' below'}>
      <rect class="gwp-bg" x="0" y="0" width=${W} height=${H}></rect>${cols}
      <path class="gwp-a tc" style=${sideStyle(c, 'away')} d=${area(1)}></path><path class="gwp-a tc" style=${sideStyle(c, 'home')} d=${area(-1)}></path>
      <line class="gwp-m" x1="0" x2=${W} y1=${M} y2=${M}></line>
      ${wp.end < 1 ? svg`<line class="gwp-now" x1=${xs(wp.end)} x2=${xs(wp.end)} y1="0" y2=${H}></line>` : nothing}</svg>
      <span class="gwp-y" aria-hidden="true"><span>${wp.top}</span><span>${wp.mid}</span><span>${wp.bottom}</span></span></div>
    <div class="gwp-x" aria-hidden="true"><span>${wp.startText || ''}</span><span>${wp.endText || ''}</span></div></section>`;
}

/* ---------- Details: the court card ---------- */
const COURT = svg`<g class="ct-ln"><rect x="2" y="2" width="296" height="146" rx="2"></rect><line x1="150" y1="2" x2="150" y2="148"></line><circle cx="150" cy="75" r="18"></circle>
  <rect x="2" y="52" width="38" height="46"></rect><rect x="260" y="52" width="38" height="46"></rect><path d="M2 14H18A62 62 0 0 1 18 136H2M298 14H282A62 62 0 0 0 282 136H298"></path>
  <circle cx="10" cy="75" r="2.5"></circle><circle cx="290" cy="75" r="2.5"></circle></g>`;
function onCourtScroll(e) {
  const el = e.currentTarget; const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
  const dots = el.parentElement.querySelectorAll('.ct-dot'); dots.forEach((d, k) => d.setAttribute('aria-current', k === i ? 'true' : 'false'));
}
function goSlide(e, d, abs = false) {
  const box = e.currentTarget.closest('.ct'); const tr = box && box.querySelector('.ct-tr'); if (!tr) return;
  const n = tr.children.length; const i = Math.round(tr.scrollLeft / Math.max(1, tr.clientWidth));
  const to = Math.max(0, Math.min(n - 1, abs ? d : i + d));
  tr.scrollTo({ left: to * tr.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
/** courtCard({slides:[{key, title, body}]}) */
export function courtCard({ slides }) {
  const list = slides.filter(Boolean); if (!list.length) return nothing;
  return html`<section class="card ct" aria-label="Game card" aria-roledescription="carousel">
    <svg class="ct-court" viewBox="0 0 300 150" preserveAspectRatio="none" aria-hidden="true">${COURT}</svg>
    <div class="ct-tr" @scroll=${onCourtScroll}>${list.map((s, i) => key(s.key, html`<div class="ct-s" data-slide=${s.key} role="group" aria-roledescription="slide" aria-label=${s.title + ', ' + (i + 1) + ' of ' + list.length}>
      <div class="ct-p"><h3 class="ct-t">${s.title}</h3>${s.body}</div></div>`))}</div>
    <div class="ct-nav"><button type="button" class="ct-arr" aria-label="Previous" @click=${(e) => goSlide(e, -1)}>${glyph('left', { cls: 'gly gly--s' })}</button>
      <span class="ct-dots">${list.map((s, i) => html`<button type="button" class="ct-dot" aria-label=${'Show ' + s.title} aria-current=${i === 0 ? 'true' : 'false'} @click=${(e) => goSlide(e, i, true)}></button>`)}</span>
      <button type="button" class="ct-arr" aria-label="Next" @click=${(e) => goSlide(e, 1)}>${glyph('right', { cls: 'gly gly--s' })}</button></div>
  </section>`;
}
/* slide bodies: two numbers with a label between, Sofascore's dark panel rows */
export const ctRow = (a, label, b, best = null) => html`<div class="ct-r"><span class=${'ct-v' + (best === 'away' ? ' is-best' : '')}>${a == null ? '-' : a}</span><span class="ct-l">${label}</span><span class=${'ct-v' + (best === 'home' ? ' is-best' : '')}>${b == null ? '-' : b}</span></div>`;
/** ctBar(a, b, away, home): a split bar, each side its share of the two numbers */
export function ctBar(a, b, away, home) {
  const s = (+a || 0) + (+b || 0); if (!s) return nothing; const c = both(away, home); const w = (100 * (+a || 0)) / s;
  return html`<svg class="ct-bar" viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true"><rect class="tc ct-bf" style=${sideStyle(c, 'away')} x="0" y="0" width=${Math.max(0, w - 0.6)} height="4"></rect>
    <rect class="tc ct-bf" style=${sideStyle(c, 'home')} x=${Math.min(100, w + 0.6)} y="0" width=${Math.max(0, 100 - w - 0.6)} height="4"></rect></svg>`;
}
export const ctTeams = (away, home) => html`<div class="ct-tm">${logo(away, 'xs')}<span>${away.abbr || shortName(away)}</span><span class="ct-sp"></span><span>${home.abbr || shortName(home)}</span>${logo(home, 'xs')}</div>`;
/** ctForm(list): Sofascore's last results as W / L chips (oldest first) */
export const ctForm = (list) => html`<span class="ct-fm">${(list || []).map((f) => html`<span class=${'badge badge--letter ct-wl ' + (f.won ? 'badge--w is-w' : 'badge--l is-l')}>${f.won ? 'W' : 'L'}</span>`)}</span>`;
/** ctLeader(away, label, home): a leader each side, value and name */
export const ctLeader = (a, label, b) => html`<div class="ct-ld"><span class="ct-ldp">${a ? html`<b>${a.valueText}</b><span>${a.player.short || a.player.name}</span>` : '-'}</span>
  <span class="ct-l">${label}</span><span class="ct-ldp ct-ldp--h">${b ? html`<b>${b.valueText}</b><span>${b.player.short || b.player.name}</span>` : '-'}</span></div>`;

/* ---------- Details: scoring plays by quarter ---------- */
/** scoringByQ({groups, open:Set of period numbers, onToggle(period), away, home}) */
export function scoringByQ({ groups, open, onToggle, away, home }) {
  if (!groups || !groups.length) return nothing;
  const c = both(away, home);
  const row = (p) => html`<li class=${'gsq-r gsq-r--' + p.side}>${p.side === 'away'
    ? html`<span class="gsq-c">${p.clockText || ''}</span><span class="gsq-pt tc" style=${sideStyle(c, 'away')}>${p.points}</span><span class="gsq-s">${p.scoreText}</span><span class="gsq-n">${p.name || ''}</span>`
    : html`<span class="gsq-n">${p.name || ''}</span><span class="gsq-s">${p.scoreText}</span><span class="gsq-pt tc" style=${sideStyle(c, 'home')}>${p.points}</span><span class="gsq-c">${p.clockText || ''}</span>`}</li>`;
  return html`<section class="card card--flush gsq" aria-label="Scoring plays">${groups.map((q) => { const on = open.has(q.period); return key(q.period, html`<div class="gsq-g">
    <button type="button" class="gsq-h" aria-expanded=${on ? 'true' : 'false'} @click=${() => onToggle(q.period)}><span>${q.label} ${q.scoreText}</span>${glyph(on ? 'chevronUp' : 'chevronDown', { cls: 'gly gly--s' })}</button>
    ${on ? html`<ol class="gsq-l" aria-label=${q.label + ' scoring plays, newest first'}>${q.plays.map((p) => key(p.id, row(p)))}</ol>` : nothing}</div>`); })}</section>`;
}

export const compareButton = (href) => html`<div class="cmpb"><a class="btn btn--tonal cmpb-a" href=${href}>Compare teams${glyph('chevronRight')}</a></div>`;

/* ---------- Details: Event info and Where to watch ---------- */
const PIN = html`<svg class="gly" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5a7 7 0 0 1 7 7c0 5-7 12-7 12s-7-7-7-12a7 7 0 0 1 7-7Zm0 4.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z"></path></svg>`;
const ARENA = html`<svg class="gly" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9.5 12 5l9 4.5v1.5H3Zm1.5 3h2.5v6H4.5Zm6.25 0h2.5v6h-2.5Zm6.25 0h2.5v6H17ZM3 19.5h18V21H3Z"></path></svg>`;
const BALL = html`<svg class="gly" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19Zm0 1.6a7.9 7.9 0 0 0-2 .26 10 10 0 0 1 2.9 6.9h7a7.9 7.9 0 0 0-7.9-7.16Zm-3.6.88A7.9 7.9 0 0 0 4.1 11.2h7.2a8.4 8.4 0 0 0-2.9-6.22ZM4.1 12.8a7.9 7.9 0 0 0 4.3 6.2 8.4 8.4 0 0 0 2.9-6.2Zm8.8 0a10 10 0 0 1-2.9 6.9 7.9 7.9 0 0 0 9.9-6.9Z"></path></svg>`;
const TV = html`<svg class="gly" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm.6 1.6v9.8h16.8V6.6ZM8 19.5h8V21H8Z"></path></svg>`;
/** eventInfo({info, leagueHref, leagueText, dateText, onCalendar}) */
export function eventInfo({ info, leagueHref, leagueText, dateText, onCalendar = null }) {
  if (!info) return nothing;
  const r = (ic, body, cls = '') => html`<div class=${'evi-r ' + cls}><span class="evi-ic">${ic}</span>${body}</div>`;
  return card({ title: 'Event info', body: html`<div class="evi">
    ${leagueText ? html`<a class="evi-r evi-lk" href=${leagueHref}><span class="evi-ic">${BALL}</span><span class="evi-t">${leagueText}</span>${glyph('chevronRight', { cls: 'gly gly--s evi-ch' })}</a>` : nothing}
    ${dateText ? r(calendarGlyph(), html`<span class="evi-t">${dateText}</span>${onCalendar ? html`<button type="button" class="evi-cal" @click=${onCalendar}>Add to calendar</button>` : nothing}`) : nothing}
    ${info.venueName ? r(ARENA, html`<span class="evi-t">${info.venueName}</span>`) : nothing}
    ${info.cityText ? r(PIN, html`<span class="evi-t">${info.cityText}</span>`) : nothing}
    ${info.attendanceText ? r(html`<span class="evi-dot"></span>`, html`<span class="evi-t evi-q">Attendance ${info.attendanceText}</span>`) : nothing}
    ${info.officialsText ? r(html`<span class="evi-dot"></span>`, html`<span class="evi-t evi-q">Officials: ${info.officialsText}</span>`) : nothing}</div>` });
}
/** watchCard({list}): the broadcasters, one row each */
export function watchCard({ list }) {
  if (!list || !list.length) return nothing;
  return card({ title: 'Where to watch', body: html`<ul class="wtw">${list.map((n) => html`<li class="wtw-r"><span class="evi-ic">${TV}</span><span class="evi-t">${n}</span></li>`)}</ul>` });
}

/* ---------- Box score ---------- */
const STARTER = html`<span class="badge badge--ink bx-st">Starter</span>`;
/** boxScore({teams, away, home, sel, onSide, detailed, onDetailed, legendOpen, onLegend, columns, rowsOf, sort, onSort, focus}) */
export function boxScore(o) {
  const { away, home, sel, columns, detailed } = o;
  const seg = html`<div class="seg seg--fit bx-sw" role="radiogroup" aria-label="Team">
    <button type="button" role="radio" class="seg-i bx-swi" aria-checked=${sel === 'away' ? 'true' : 'false'} aria-label=${away.name} @click=${() => o.onSide('away')}>${logo(away, 's')}<span aria-hidden="true">${away.abbr || away.short}</span></button>
    <button type="button" role="radio" class="seg-i bx-swi bx-swi--both" aria-checked=${sel === 'both' ? 'true' : 'false'} aria-label="Both teams" @click=${() => o.onSide('both')}><span aria-hidden="true">Both</span></button>
    <button type="button" role="radio" class="seg-i bx-swi" aria-checked=${sel === 'home' ? 'true' : 'false'} aria-label=${home.name} @click=${() => o.onSide('home')}>${logo(home, 's')}<span aria-hidden="true">${home.abbr || home.short}</span></button></div>`;
  const cols = detailed ? columns : columns.filter((c) => ['rt', 'pts', 'reb', 'ast'].includes(c.key));
  const head = html`<tr><th scope="col" class="bx-nm"><button type="button" class="bx-lg" aria-expanded=${o.legendOpen ? 'true' : 'false'} @click=${o.onLegend}>Legend <span class="bx-i" aria-hidden="true">i</span></button></th>
    ${cols.map((c) => html`<th scope="col" class=${o.sort === c.key ? 'is-sort' : ''} aria-sort=${o.sort === c.key ? (o.sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}><button type="button" class="bx-so" aria-label=${'Sort by ' + c.long} @click=${() => o.onSort(c.key)}>${c.key === 'rt' ? 'SR' : c.label}</button></th>`)}</tr>`;
  const row = (r) => html`<tr class=${r.focus ? 'is-focus' : ''}><th scope="row" class="bx-nm">${r.player ? html`<button type="button" class="bx-p" @click=${r.onTap}>
      <span class="bx-av">${avatar(r.player, r.team, 'm')}</span>
      <span class="bx-tx"><span class="bx-n">${r.player.short || r.player.name}</span><span class="bx-s">${[r.number, r.position].filter(Boolean).join(' ')}${r.starter ? STARTER : nothing}</span></span></button>` : nothing}</th>
    ${cols.map((c) => html`<td class=${c.key === 'rt' ? 'bx-rt' : ''}>${c.key === 'rt' ? (r.rating ? ratingBadge(r.rating) : html`<span class="badge badge--none rat rat--none">-</span>`) : r.cells[c.key] == null ? '-' : r.cells[c.key]}</td>`)}</tr>`;
  const legend = o.legendOpen ? html`<dl class="bx-leg">${columns.map((c) => html`<div><dt>${c.key === 'rt' ? 'SR' : c.label}</dt><dd>${c.long}</dd></div>`)}</dl>` : nothing;
  return html`<section class="card card--flush bx" aria-label="Box score">${seg}
    <label class="bx-dv"><span>Detailed view</span><input type="checkbox" role="switch" class="bx-tg" .checked=${!!detailed} @change=${(e) => o.onDetailed(e.target.checked)}></label>
    ${legend}
    <div class=${'bx-sc' + (detailed ? ' is-wide' : '')} tabindex="0" role="region" aria-label=${o.caption}><table class="bx-t"><caption class="vh">${o.caption}</caption><thead>${head}</thead>
      <tbody>${o.rows.map((r) => key(r.id, row(r)))}</tbody></table></div>
    <p class="bx-note"><span class="bx-i" aria-hidden="true">i</span>Ratings reflect a player's overall game performance, and are calculated after a minimum of 6 minutes played.</p>
    ${o.source ? html`<p class="wc-foot">${o.source}</p>` : nothing}</section>`;
}
/** injuriesCard({away, home, list:{away, home: [{player, statusText, kind (out | doubt)}]}}) */
export function injuriesCard({ away, home, list }) {
  if (!list || (!list.away.length && !list.home.length)) return nothing;
  const p = (x, t, side) => html`<a class=${'gij gij--' + side} href=${x.player.href} @click=${tapPlayer(x.player, t)}>${side === 'home' ? html`<span class="gij-tx"><span class="gij-n">${x.player.short || x.player.name}</span>${statusBadge(x.statusText, x.kind === 'out', 'gij-s is-' + x.kind)}</span>` : nothing}
    <span class="gij-av">${avatar(x.player, t, 'm')}</span>${side === 'away' ? html`<span class="gij-tx"><span class="gij-n">${x.player.short || x.player.name}</span>${statusBadge(x.statusText, x.kind === 'out', 'gij-s is-' + x.kind)}</span>` : nothing}</a>`;
  return card({ title: 'Injuries and suspensions', body: html`<div class="gij-g"><div class="gij-c">${list.away.map((x) => key(x.player.id, p(x, away, 'away')))}</div><div class="gij-c inj-c--h">${list.home.map((x) => key(x.player.id, p(x, home, 'home')))}</div></div>` });
}

/* ---------- Statistics ---------- */
/** statsPills({tabs, sel, onPick}): ALL Q1 Q2 Q3 Q4 (OT) */
export const statsPills = ({ tabs, sel, onPick }) => html`<div class="pbp-bar sts-bar"><div class="seg pbp-seg" role="radiogroup" aria-label="Period">${tabs.map((t) => html`<button type="button" role="radio" class="seg-i"
  aria-checked=${t.key === sel ? 'true' : 'false'} @click=${() => onPick(t.key)}>${t.label}</button>`)}</div></div>`;
const R = 15.5; const CIRC = 2 * Math.PI * R;
function ringOf(x, c, side) {
  const p = x && x.pct != null ? x.pct : null;
  return html`<span class="rg"><svg class="rg-svg" viewBox="0 0 36 36" aria-hidden="true"><circle class="rg-bg" cx="18" cy="18" r=${R}></circle>
    ${p != null ? svg`<circle class="rg-fg tc" style=${sideStyle(c, side)} cx="18" cy="18" r=${R} stroke-dasharray=${((p / 100) * CIRC).toFixed(2) + ' ' + CIRC.toFixed(2)} transform="rotate(-90 18 18)"></circle>` : nothing}</svg>
    <span class="rg-t">${p != null ? p + '%' : '-'}</span></span>`;
}
/** ringPair(row, away, home): made/attempts outside, the percent in the ring */
export function ringPair(r, away, home) {
  const c = both(away, home);
  return html`<div class="rgp" data-stat=${r.key}><span class="rgp-m">${r.away ? r.away.text : '0/0'}</span>${ringOf(r.away, c, 'away')}<span class="rgp-l">${r.label}</span>${ringOf(r.home, c, 'home')}<span class="rgp-m rgp-m--h">${r.home ? r.home.text : '0/0'}</span></div>`;
}
/** barRows(rows, away, home): Sofascore's comparison bars, the leading side's number on its colour */
export function barRows(rows, away, home) {
  const c = both(away, home);
  return html`<div class="cb">${rows.map((r) => { const s = r.away.value + r.home.value; const wa = s ? (100 * r.away.value) / s : 50;
    return key(r.key, html`<div class="cb-r" data-stat=${r.key}><div class="cb-top"><span class=${'cb-v tc' + (r.better === 'away' ? ' is-best' : '')} style=${sideStyle(c, 'away')}>${r.away.text}</span><span class="cb-l">${r.label}</span><span class=${'cb-v tc' + (r.better === 'home' ? ' is-best' : '')} style=${sideStyle(c, 'home')}>${r.home.text}</span></div>
      <svg class="cb-bar" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true"><rect class="cb-tr" x="0" y="0" width="49" height="6" rx="3"></rect><rect class="cb-tr" x="51" y="0" width="49" height="6" rx="3"></rect>
        <rect class=${'cb-f tc' + (r.better === 'away' ? ' is-best' : '')} style=${sideStyle(c, 'away')} x=${(49 - (49 * wa) / 100).toFixed(2)} y="0" width=${((49 * wa) / 100).toFixed(2)} height="6" rx="3"></rect>
        <rect class=${'cb-f tc' + (r.better === 'home' ? ' is-best' : '')} style=${sideStyle(c, 'home')} x="51" y="0" width=${((49 * (100 - wa)) / 100).toFixed(2)} height="6" rx="3"></rect></svg></div>`); })}</div>`;
}

/* ---------- Games ---------- */
/** gamesSwitch({away, home, sel, onPick}): away logo | H2H | home logo */
export const gamesSwitch = ({ away, home, sel, onPick }) => html`<div class="seg seg--fit bx-sw gm-sw" role="radiogroup" aria-label="Games">
  <button type="button" role="radio" class="seg-i bx-swi" aria-checked=${sel === 'away' ? 'true' : 'false'} aria-label=${away.name + ' games'} @click=${() => onPick('away')}>${logo(away, 's')}<span aria-hidden="true">${away.abbr || away.short}</span></button>
  <button type="button" role="radio" class="seg-i bx-swi bx-swi--both" aria-checked=${sel === 'h2h' ? 'true' : 'false'} @click=${() => onPick('h2h')}>H2H</button>
  <button type="button" role="radio" class="seg-i bx-swi" aria-checked=${sel === 'home' ? 'true' : 'false'} aria-label=${home.name + ' games'} @click=${() => onPick('home')}>${logo(home, 's')}<span aria-hidden="true">${home.abbr || home.short}</span></button></div>`;
/** checkBox(label, on, onChange): a filter that is on or off, drawn as the system pill (pressed = ink fill) */
export const checkBox = (label, on, onChange) => html`<button type="button" class="pill gm-ck" aria-pressed=${on ? 'true' : 'false'} @click=${() => onChange(!on)}>${label}</button>`;
/** streaksCard({title, rows:[{team (or [a, b]), label, text}]}) */
export function streaksCard({ title, groups }) {
  const gs = groups.filter((g) => g.rows.length); if (!gs.length) return nothing;
  return card({ title, body: html`<div class="stk">${gs.map((g) => html`${g.label ? html`<p class="stk-h">${g.label}</p>` : nothing}${g.rows.map((r) => html`<div class="stk-r"><span class="stk-tm">${(Array.isArray(r.team) ? r.team : [r.team]).map((t) => logo(t, 'xs'))}${Array.isArray(r.team) ? nothing : html`<span class="stk-tn">${r.team.short || r.team.name}</span>`}</span><span class="stk-l">${r.label}</span><span class="stk-v">${r.text}</span></div>`)}`)}</div>` });
}
/** h2hRecord({away, home, awayWins, homeWins, label}) */
/* only the side ahead takes the win colour; the side behind is ink2; level, both ink */
const h2rCls = (a, b) => (+a > +b ? 'is-lead' : +a < +b ? 'is-trail' : '');
export const h2hRecord = ({ away, home, awayWins, homeWins, label }) => card({ title: 'Head-to-head', body: html`<p class="h2r-s">${label}</p><div class="h2r">
  <span class="h2r-t">${logo(away, 'list')}<b class=${h2rCls(awayWins, homeWins)}>${awayWins}</b><span>${rowName(away)}</span></span><span class="h2r-t h2r-t--h"><b class=${h2rCls(homeWins, awayWins)}>${homeWins}</b>${logo(home, 'list')}<span>${rowName(home)}</span></span></div>` });

/* ---------- the header's timeouts ---------- */
/** timeoutBars(t): t = {left, total}; small bars, the used ones dim */
export function timeoutBars(t) {
  if (!t) return nothing;
  return html`<span class="to" role="img" aria-label=${t.left + (t.left === 1 ? ' timeout' : ' timeouts') + ' left'}>${Array.from({ length: t.total }, (_, i) => html`<span class=${'to-b' + (i < t.left ? ' is-on' : '')}></span>`)}</span>`;
}
