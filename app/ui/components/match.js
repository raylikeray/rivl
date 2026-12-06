// Game day blocks, FotMob's language for basketball: the followed team tile (FotMob's Following cards, compact), the
// head to head card (win counts, one bar, the meetings), team stat rows (better value in a team-colour pill), leaders
// (away left, home right), the scoring by period table, match info rows, play rows and injury rows.
// Every block takes the screen models' shapes (app/models).
import { html, nothing, key } from '../../core/html.js';
import { teamStyle, gameColors, sideStyle } from '../../ui/color.js';
import { logo, rowName, logoOnTeam } from './util.js';
import { avatar } from './avatar.js';
import { glyph } from './glyphs.js';
import { hidden } from '../../core/spoiler.js';
import { showScore } from './games.js';

/** teamTile({team, title, line, sub, live, href}): a followed team in team colour (FotMob Following), compact. */
export function teamTile({ team, line = null, sub = null, live = false, href = null, label = null, game = null }) {
  const body = html`<span class="tt-logo">${logo(team, 'list', { onTeam: true })}</span>
    <span class="tt-name">${rowName(team)}</span>
    <span class="tt-foot">${line ? html`<span class=${'tt-line' + (live ? ' is-live' : '')}>${live ? html`<span class="live-dot" aria-hidden="true"></span>` : nothing}${line}</span>` : nothing}
      ${sub ? html`<span class="tt-sub">${sub}</span>` : nothing}</span>`;
  return href ? html`<a class="tt tc" style=${teamStyle(team)} href=${href} data-game=${game} aria-label=${label}>${body}</a>`
    : html`<div class="tt tc" style=${teamStyle(team)} aria-label=${label}>${body}</div>`;
}

/** h2h({away, home, awayWins, homeWins, games, upcoming, series}): FotMob's head to head: each side's wins over the one
    bar, the season series line once, then the meetings: this game first while it is on (live, with its score), the
    earlier ones newest first, and the meetings still to come under their own heading, soonest first. Away left, as
    basketball lists them. games: [{id, href, dayText, away, home, awayScore, homeScore, winner ('away'|'home'|null), tag,
    current, live, statusText, timeText}] */
export function h2h({ away, home, awayWins, homeWins, games = [], upcoming = [], series = null }) {
  const c = gameColors(home, away); const total = awayWins + homeWins;
  const ap = total ? Math.round((awayWins / total) * 100) : 50;
  return html`<section class="card h2" aria-label=${`Head to head: ${away.short} ${awayWins} wins, ${home.short} ${homeWins} wins`}>
    <div class="h2-top">
      <span class="h2-c"><span class="h2-n tc" style=${sideStyle(c, 'away')}>${awayWins}</span><span class="h2-l">${away.short} won</span></span>
      <span class="h2-c"><span class="h2-n h2-n--n">${total}</span><span class="h2-l">Played</span></span>
      <span class="h2-c"><span class="h2-n tc" style=${sideStyle(c, 'home')}>${homeWins}</span><span class="h2-l">${home.short} won</span></span>
    </div>
    <svg class="wc-bar h2-bar" aria-hidden="true" width="100%">
      <rect class="tc" style=${sideStyle(c, 'away')} x="0" y="0" height="100%" width=${ap + '%'} rx="3"></rect>
      <rect class="tc" style=${sideStyle(c, 'home')} x=${ap + '%'} y="0" height="100%" width=${100 - ap + '%'} rx="3"></rect>
    </svg>
    ${games.map((g) => key(g.id, meeting(g)))}
    ${upcoming.length ? html`<h3 class="h2-sub">Still to play</h3>${upcoming.map((g) => key(g.id, meeting(g)))}` : nothing}
    ${series ? html`<p class="h2-series">${series}</p>` : nothing}
  </section>`;
}

/* minor 16: the two teams of a meeting are always the same two, so their short names ("Lakers", "Duke") say it; Men or
   Women would only repeat the page */
const h2Name = (t) => (t && !t.tbd ? t.short || rowName(t) : rowName(t));

function meeting(g) {
  const hid = g.awayScore != null && hidden(g.id);
  const scored = !hid && g.awayScore != null && g.homeScore != null;
  if (hid) g = Object.assign({}, g, { winner: null });
  return html`<a class=${'h2-g' + (g.current ? ' is-cur' : '')} href=${g.href}>
    <span class="h2-d"><span class=${g.live ? 'h2-live' : ''}>${g.live ? html`<span class="live-dot" aria-hidden="true"></span>${g.statusText || 'Live'}` : g.dayText}${g.current ? ', this game' : ''}</span>${g.tag ? html`<span class="h2-tag">${g.tag}</span>` : nothing}</span>
    <span class="h2-row">
      <span class=${'h2-t h2-t--a' + (g.winner === 'home' ? ' is-lost' : '')}>${h2Name(g.away)}</span>${logo(g.away, 'row')}
      <span class=${'h2-s' + (g.live ? ' is-live' : '')}>${scored ? `${g.awayScore} - ${g.homeScore}` : hid ? showScore(g.id, { short: true }) : g.timeText || '-'}</span>
      ${logo(g.home, 'row')}<span class=${'h2-t' + (g.winner === 'away' ? ' is-lost' : '')}>${h2Name(g.home)}</span>
    </span></a>`;
}

/** statRows({rows:[{label, away:{text}, home:{text}, better}], away, home}): FotMob's match stats, the better side in a
    pill of its team colour. */
export function statRows({ rows, away, home }) {
  const c = gameColors(home, away);
  const val = (r, side) => html`<span class=${'srow-v tc srow-v--' + side + (r.better === side ? ' is-best' : '')} style=${sideStyle(c, side)}>${r[side].text == null ? '-' : r[side].text}</span>`;
  return html`<div class="srows">${rows.map((r) => key(r.key, html`<div class="srow">${val(r, 'away')}<span class="srow-l">${r.label}</span>${val(r, 'home')}</div>`))}</div>`;
}

/** leaderRows({rows:[{key, label, away:{player, valueText}, home:{...}}], away, home}): game or season leaders. */
export function leaderRows({ rows, away, home }) {
  const side = (x, t, s) => (x ? html`<a class=${'ldr-p ldr-p--' + s} href=${x.player.href}>${avatar(x.player, t, 'm')}
      <span class="ldr-t"><span class="ldr-v">${x.valueText}</span><span class="ldr-n">${x.player.short || x.player.name}</span></span></a>`
    : html`<span class=${'ldr-p ldr-p--' + s}></span>`);
  return html`<div class="ldr">${rows.map((r) => key(r.key, html`<div class="ldr-r">${side(r.away, away, 'a')}<span class="ldr-l">${r.label}</span>${side(r.home, home, 'h')}</div>`))}</div>`;
}

/** lineScore({periods:{labels, away:{team, cells, total}, home:{...}}}): scoring by period, total in bold. */
export function lineScore(p) {
  const row = (s) => html`<tr><th scope="row" class="ls-t">${logo(s.team, 'xs')}<span>${s.team.abbr || s.team.short}</span></th>${s.cells.map((v) => html`<td>${v == null ? '-' : v}</td>`)}<td class="ls-tot">${s.total == null ? '-' : s.total}</td></tr>`;
  return html`<div class="tbl ls"><div class="tbl-s" tabindex="0" role="region" aria-label="Scoring by period"><table>
    <thead><tr><th scope="col" class="ls-t"><span class="vh">Team</span></th>${p.labels.map((l) => html`<th scope="col">${l}</th>`)}</tr></thead>
    <tbody>${row(p.away)}${row(p.home)}</tbody></table></div></div>`;
}

/** infoRows(items:[{label, value}]): match info, label over value. */
export const infoRows = (items) => html`<dl class="info">${items.filter((i) => i.value).map((i) => html`<div class="info-r"><dt>${i.label}</dt><dd>${i.value}</dd></div>`)}</dl>`;

/** playRow(play): Sofascore's play-by-play row. The game clock sits outside the card on the left (a scoring play puts its
    points in bold above it; a period end shows a small clock); the card holds the play in one line of regular text, or for
    a scoring play a bold title, the text and the running score in grey; the player's face at the right with his team's
    logo as a badge at its lower left (a team play whose text does not name the team shows the team's mark alone). */
export function playRow(p, { fresh = false } = {}) {
  const face = p.player ? html`<span class="pl-f">${avatar(p.player, p.playerTeam, 'm')}${p.playerTeam ? html`<span class="pl-b">${logo(p.playerTeam, 'xs')}</span>` : nothing}</span>`
    : p.teamMark ? html`<span class="pl-f pl-f--team">${logo(p.teamMark, 's')}</span>` : nothing;
  const left = p.isEnd ? html`<span class="pl-c pl-c--end">${glyph('clock', { cls: 'gly pl-ico', label: 'Period end' })}</span>`
    : html`${p.scoring && p.points ? html`<b class="pl-p">${p.points}</b>` : nothing}<span class="pl-c">${p.clockText || p.clock || ''}</span>`;
  return html`<li class=${'pl' + (p.title ? ' is-score' : '') + (p.isEnd ? ' is-end' : '') + (fresh ? ' is-new' : '')} data-id=${p.id} data-side=${p.side || null}>
    <span class="pl-l">${left}</span>
    <div class="pl-k"><div class="pl-tx">${p.title ? html`<p class="pl-t">${p.title}</p>` : nothing}<p class="pl-x">${p.text}</p>${p.title && p.scoreLine ? html`<p class="pl-s">${p.scoreLine}</p>` : nothing}</div>${face}</div></li>`;
}

/** injuryRow(i, team): photo, name, what and when back, status at right. */
export function injuryRow(i, team) {
  return html`<a class="lr inj" href=${i.player.href}>${avatar(i.player, team, 'm')}
    <span class="lr-text"><span class="lr-title">${i.player.name}</span><span class="lr-sub">${[i.detail, i.returnText, i.ppgText].filter(Boolean).join(', ')}</span></span>
    <span class=${'inj-s inj-s--' + (i.severity >= 3 ? 'out' : 'dtd')}>${i.statusText}</span></a>`;
}

/** sideToggle({away, home, selected, onPick}): FotMob's selection pills with each team's logo. */
export function sideToggle({ away, home, selected, onPick }) {
  return html`<div class="pills pills--card" role="tablist" aria-label="Team">${[['away', away], ['home', home]].map(([k, t]) => html`
    <button type="button" role="tab" class="pill" aria-selected=${selected === k ? 'true' : 'false'} @click=${() => onPick(k)}>${logo(t, 'xs')}<span>${rowName(t)}</span></button>`)}</div>`;
}

export { glyph, logoOnTeam };
