// Following tab and Settings pieces. Round 5 (stream H, Sofascore's Favorites): the title, section titles, the follow
// star, the followed grid (tiles and the Add cell), the Popular rows, the Games list by day with its Today pill. The
// story and injury rows are News' For you now (screens/news.js). Settings' grouped rows with coloured icons.
import { html, nothing, key } from '../../core/html.js';
import { teamStyle } from '../../ui/color.js';
import { logo, rowName } from './util.js';
import { avatar } from './avatar.js';
import { glyph } from './glyphs.js';

/* line icons on the 24 grid (the mockup's set), drawn as 1.8 strokes */
const LINE = {
  moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z',
  eyeoff: 'M3 3l18 18M10.6 6.2A9.8 9.8 0 0 1 12 6c5 0 8.5 4 9.5 6-.4.8-1.2 2-2.4 3.1M6.2 7.6C4.3 9 3 10.8 2.5 12c1 2 4.5 6 9.5 6 1.3 0 2.5-.3 3.6-.7M9.9 9.9a3 3 0 0 0 4.2 4.2',
  ball: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 3v18M3 12h18M5.6 5.6c3.1 3.2 3.1 9.6 0 12.8M18.4 5.6c-3.1 3.2-3.1 9.6 0 12.8',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7v5l3.2 2',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 11v6M12 7.5v.01',
  undo: 'M4 9h10a5 5 0 0 1 0 10H8M8 5 4 9l4 4',
  user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4.5 20c1-4 4-6 7.5-6s6.5 2 7.5 6',
  shield: 'M12 3l7.5 3v6c0 4.5-3.2 7.7-7.5 9-4.3-1.3-7.5-4.5-7.5-9V6Z',
  bell: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15ZM10 20.6a2.1 2.1 0 0 0 4 0',
  db: 'M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3ZM5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3',
  video: 'M4 6h11a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1ZM16 10.5l5-3v9l-5-3',
  up: 'M6 15l6-6 6 6', left: 'M15 6l-6 6 6 6', down: 'M6 9l6 6 6-6', right: 'M9 6l6 6-6 6', x: 'M6 6l12 12M18 6 6 18', plus: 'M12 6v12M6 12h12',
  star: 'M12 3.2l2.7 5.6 6.1.8-4.5 4.3 1.2 6.1L12 17l-5.5 3 1.2-6.1-4.5-4.3 6.1-.8Z',
};
/** lineIcon(name, cls): one of the stroke icons above. */
export const lineIcon = (name, cls = 'gly') => html`<svg class=${cls + ' gly--line'} viewBox="0 0 24 24" aria-hidden="true"><path d=${LINE[name] || ''}></path></svg>`;

const hide = (e) => { e.currentTarget.hidden = true; };

/* ---------- Following ---------- */
/** followingTitle({title}): the large title. */
export const followingTitle = ({ title = 'Following' } = {}) => html`<div class="fw-lt"><h1 class="fw-h1">${title}</h1></div>`;

/** followingSection(title, {aside, action}): a section title on the ground; aside is a quiet count, action
    {label, onClick | href} an accent control ("Edit", "Done"). */
export function followingSection(title, { aside = null, action = null } = {}) {
  return html`<div class="fw-st"><h2 class="fw-st-t">${title}</h2>${action
    ? (action.href ? html`<a class="fw-st-a" href=${action.href}>${action.label}</a>` : html`<button type="button" class="fw-st-a" @click=${action.onClick}>${action.label}</button>`)
    : aside ? html`<span class="fw-st-n">${aside}</span>` : nothing}</div>`;
}

/** followStory({headline, image, team, tag, when, href}): a story row: picture left (the team's colour and logo when the
    story has no picture), headline, then "Trail Blazers, 12 minutes ago". */
export function followStory({ headline, image = null, team = null, tag = null, when = null, href = null }) {
  return html`<a class="fw-sto" href=${href}>
    <span class="fw-sto-im tc" style=${teamStyle(team)}>${team && team.logo ? html`<span class="fw-sto-lg">${logo(team, 'head', { onTeam: true })}</span>` : nothing}${image
      ? html`<img src=${image} alt="" loading="lazy" decoding="async" @error=${hide}>` : nothing}</span>
    <span class="fw-sto-tx"><span class="fw-sto-h">${headline}</span><span class="fw-sto-m">${[tag, when].filter(Boolean).join(' · ')}</span></span></a>`;
}

/** followInjury({player, team, detail, status, severe, ret, href}): photo, name over the injury, the status (red when
    out) over the return date, and the team's logo at the end. */
export function followInjury({ player, team = null, detail = null, status = null, severe = false, ret = null, href = null }) {
  const face = { photo: player.photo, name: { full: player.name, initials: player.initials }, jersey: player.number };
  return html`<a class="fw-inj" href=${href}>${avatar(face, team, 'm')}
    <span class="fw-inj-tx"><span class="fw-inj-n">${player.name}</span>${detail ? html`<span class="fw-inj-d">${detail}</span>` : nothing}</span>
    <span class="fw-inj-rt">${status ? html`<span class=${'fw-inj-s' + (severe ? ' is-out' : '')}>${status}</span>` : nothing}${ret ? html`<span class="fw-inj-r">${ret}</span>` : nothing}</span>
    ${team ? logo(team, 'row') : nothing}</a>`;
}

/* ---------- Settings: grouped rows with coloured icons ---------- */
/** setGroup(title, rows, id): a caps label on the ground, then one card of rows. */
export const setGroup = (title, rows, id = null) => html`<section class="sg2" aria-label=${title}><h2 class="sg2-h">${title}</h2><div class="card set sg2-c" id=${id}>${rows}</div></section>`;

/** setRow({icon, tone, title, sub, value, chevron, onClick, href, id}): icon in a coloured square, title (grey line
    under it), and at the end a value and a chevron when the row opens something. tone: one of the --set-* colours
    (indigo, grey, orange, green, blue, red, yellow, pink, accent, purple, teal). */
export function setRow({ icon, tone = 'grey', title, sub = null, value = null, chevron = true, onClick = null, href = null, id = null }) {
  const body = html`<span class=${'sr2-ic sr2-ic--' + tone} aria-hidden="true">${lineIcon(icon)}</span>
    <span class="sr2-tx"><span class="sr2-t">${title}</span>${sub ? html`<span class="sr2-s">${sub}</span>` : nothing}</span>
    ${value != null || (chevron && (onClick || href)) ? html`<span class="sr2-v">${value != null ? html`<span>${value}</span>` : nothing}${chevron && (onClick || href) ? lineIcon('right', 'gly gly--s') : nothing}</span>` : nothing}`;
  if (href) return html`<a class="sr2" id=${id} href=${href}>${body}</a>`;
  if (onClick) return html`<button type="button" class="sr2" id=${id} @click=${onClick}>${body}</button>`;
  return html`<div class="sr2" id=${id}>${body}</div>`;
}

/** setToggle({icon, tone, title, sub, on, onToggle, id}): the same row ending in the switch. */
export function setToggle({ icon, tone = 'grey', title, sub = null, on = false, onToggle = null, id = null }) {
  return html`<div class="sr2-w" id=${id}><label class="sr2 tg">
    <span class=${'sr2-ic sr2-ic--' + tone} aria-hidden="true">${lineIcon(icon)}</span>
    <span class="sr2-tx"><span class="sr2-t">${title}</span>${sub ? html`<span class="sr2-s">${sub}</span>` : nothing}</span>
    <input class="tg-in" type="checkbox" role="switch" .checked=${on} @change=${onToggle}><span class="tg-s" aria-hidden="true"></span></label></div>`;
}

/** setSegment({items, selected, onPick, label}): the full-width choice under a row (System, Light, Dark). */
export const setSegment = ({ items, selected, onPick = null, label = 'Choice' }) => html`<div class="sr2-seg"><div class="seg" role="radiogroup" aria-label=${label}>${items.map((i) => html`
  <button type="button" role="radio" class="seg-i" aria-checked=${i.key === selected ? 'true' : 'false'} @click=${onPick ? () => onPick(i.key) : null}>${i.label}</button>`)}</div></div>`;

/** choiceSheet({title, items:[{key, label, sub, on}], onPick, onDone, note}): a bottom sheet with one choice checked. */
export function choiceSheet({ title, items = [], onPick = null, onDone = null, note = null }) {
  return html`<div class="sheet fw-cs" role="dialog" aria-modal="true" aria-label=${title}>
    <span class="sheet-grab" aria-hidden="true"></span>
    <div class="sheet-h"><button type="button" class="sheet-done" @click=${onDone}>Done</button><h2 class="sheet-t">${title}</h2><span></span></div>
    ${note ? html`<p class="fw-cs-note">${note}</p>` : nothing}
    ${items.length ? html`<div role="radiogroup" aria-label=${title}>${items.map((c) => key(c.key, html`<button type="button" class="fw-cs-r" role="radio" aria-checked=${c.on ? 'true' : 'false'} @click=${() => onPick(c.key)}>
      <span class="fw-er-tx"><span class="fw-er-n">${c.label}</span>${c.sub ? html`<span class="fw-er-s">${c.sub}</span>` : nothing}</span>
      ${c.on ? glyph('check', { cls: 'gly chk-on' }) : html`<span class="chk-off" aria-hidden="true"></span>`}</button>`))}</div>` : nothing}
  </div>`;
}

/* ---------- round 5, stream H: Sofascore's Favorites ---------- */
import { leagueMark, showScore } from './games.js';
import { hidden } from '../../core/spoiler.js';

/** starButton({on, label, onToggle}): the follow star, filled (accent) when followed, outlined when not; 44 px to tap. */
export const starButton = ({ on = false, label, onToggle }) => html`<button type="button" class=${'fw-star' + (on ? ' is-on' : '')} aria-pressed=${on ? 'true' : 'false'}
  aria-label=${(on ? 'Unfollow ' : 'Follow ') + label} @click=${(e) => { e.preventDefault(); e.stopPropagation(); onToggle(); }}>${on ? glyph('star', { cls: 'gly fw-star-g' }) : lineIcon('star', 'gly fw-star-g')}</button>`;

/* the picture a tile or a row shows: a team logo, a player photo (no team badge over the face), a league mark */
function markOf(kind, it, size) {
  if (kind === 'player') return avatar({ photo: it.player.photo, name: { full: it.player.name, initials: it.player.initials } }, null, size === 'big' ? 'l' : 'm');
  if (kind === 'league') return leagueMark(it.key, size === 'big' ? 'head' : 'list');
  return logo(it.team, size === 'big' ? 'head' : 'list');
}
const nameOf = (kind, it) => (kind === 'player' ? it.player.name : kind === 'league' ? it.name : rowName(it.team));

/** favTile({kind ('team' | 'player' | 'league'), item, onStar, edit: {onMove(by), canMove(by)} | null}): one cell of
    the followed grid: picture, name, a quiet line, and the filled star at the top right (unfollows at once). In Edit
    the foot holds move earlier and move later. */
export function favTile({ kind, item, onStar, edit = null }) {
  const name = nameOf(kind, item);
  return html`<div class="fw-tile" role="listitem">
    <a class="fw-tile-a" href=${item.href || nothing} aria-label=${[name, item.sub].filter(Boolean).join(', ')}>
      <span class="fw-tile-m">${markOf(kind, item, 'big')}</span>
      <span class="fw-tile-n">${name}</span>${item.sub ? html`<span class="fw-tile-s">${item.sub}</span>` : nothing}</a>
    ${starButton({ on: true, label: name, onToggle: onStar })}
    ${edit ? html`<span class="fw-tile-e">
      <button type="button" class="ib fw-er-b" aria-label=${'Move ' + name + ' earlier'} ?disabled=${!edit.canMove(-1)} @click=${() => edit.onMove(-1)}>${lineIcon('left')}</button>
      <button type="button" class="ib fw-er-b" aria-label=${'Move ' + name + ' later'} ?disabled=${!edit.canMove(1)} @click=${() => edit.onMove(1)}>${lineIcon('right')}</button></span>` : nothing}
  </div>`;
}

/** addTile({label, onClick}): the Add cell (plus in a ring) that opens Search on the right chip. */
export const addTile = ({ label = 'Add', aria, onClick }) => html`<div class="fw-tile fw-tile--add" role="listitem"><button type="button" class="fw-add" aria-label=${aria || label} @click=${onClick}>
  <span class="fw-add-i" aria-hidden="true">${lineIcon('plus')}</span><span class="fw-add-t">${label}</span></button></div>`;

/** favGrid(cells, label): the two-column grid. */
export const favGrid = (cells, label) => html`<div class="fw-grid" role="list" aria-label=${label}>${cells}</div>`;

/** favRow({kind, item, on, onStar}): a row of a Popular list: picture, name, quiet line, outlined star (filled once followed). */
export function favRow({ kind, item, on = false, onStar }) {
  const name = nameOf(kind, item);
  return html`<div class="fw-row">
    <a class="fw-row-a" href=${item.href || nothing}><span class="fw-row-m">${markOf(kind, item, 'row')}</span>
      <span class="fw-row-tx"><span class="fw-row-n">${name}</span>${item.sub ? html`<span class="fw-row-s">${item.sub}</span>` : nothing}</span></a>
    ${starButton({ on, label: name, onToggle: onStar })}</div>`;
}

/* ---------- Games: one list by day (Sofascore's Events) ---------- */
/* LOCAL ROW: replace with compactRow at merge (stream r5-g builds compactRow(game, opts) in ui/components/games.js).
   Sofascore's row: the time, FT or the live clock on the left; the two teams stacked with small logos, away first, home
   with "@"; the scores on the right, the winner bold. */
function fwRow(g) {
  const hid = (g.isLive || g.isFinal) && hidden(g.id);
  const left = g.isLive ? (g.halftime ? 'Half' : g.clockText || g.statusText || 'Live') : g.isFinal ? (/OT/.test(g.statusText || '') ? g.statusText.replace('Final/', 'FT/') : 'FT') : g.isOff ? (g.isPostponed ? 'PPD' : 'Off') : g.start && g.start.time ? g.start.time : 'TBD';
  const side = (t, home) => html`<span class=${'fwr-t' + (g.winner && t && !t.winner ? ' is-l' : '') + (t && t.winner ? ' is-w' : '')}>${logo(t, 'table')}<span class="fwr-n">${home ? (g.joiner || '@') + ' ' : ''}${t ? t.short || t.name : 'TBD'}</span></span>`;
  const sc = (t) => html`<span class=${'fwr-s' + (t && t.winner ? ' is-w' : g.winner ? ' is-l' : '')}>${t && t.score != null ? t.score : ''}</span>`;
  const label = [g.away && g.away.name, 'at', g.home && g.home.name, left].filter(Boolean).join(' ');
  return html`<a class=${'fwr' + (g.isLive ? ' is-live' : '')} href=${g.href} data-game=${g.id} aria-label=${label}>
    <span class="fwr-st">${left}</span>
    <span class="fwr-ts">${side(g.away, false)}${side(g.home, true)}</span>
    ${hid ? html`<span class="fwr-sc">${showScore(g.id, { short: true })}</span>` : html`<span class="fwr-sc">${sc(g.away)}${sc(g.home)}</span>`}</a>`;
}

/** fwDays({days}): the day headers ("Today · Sun, Dec 6"), and under each a card per league (logo and name over its rows). */
export function fwDays({ days = [] }) {
  return html`<div class="fw-days" aria-label="Games of my teams">${days.map((d) => key(d.key, html`<section class=${'fw-day' + (d.today ? ' is-today' : '')} data-day=${d.key} aria-label=${d.title}>
    <h3 class="fw-day-h">${d.title}</h3>
    ${d.leagues.map((L) => key(L.league, html`<div class="card fw-lg"><div class="fw-lg-h">${leagueMark(L.league, 'table')}<span>${L.label}</span></div>
      ${L.games.map((g) => key(g.id, fwRow(g)))}</div>`))}</section>`))}</div>`;
}

/** todayPill({up, onClick}): the floating "Today" pill, with the arrow toward today. */
export const todayPill = ({ up = true, onClick }) => html`<button type="button" class="fw-today" @click=${onClick}><span>Today</span>${lineIcon(up ? 'up' : 'down', 'gly gly--s')}</button>`;
