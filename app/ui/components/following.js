// Following tab and Settings pieces (round 4 mockups, sections 6 and 13): the page title with Edit, section titles
// with a count, the team tile (team colour, watermark logo, game strip), the player card (photo on team colour, ghost
// number), story and injury rows, the Edit sheet, the empty state, and Settings' grouped rows with coloured icons.
import { html, nothing, key } from '../../core/html.js';
import { teamStyle } from '../../ui/color.js';
import { cutoutOk } from '../../ui/photo.js';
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
  up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6', right: 'M9 6l6 6-6 6', x: 'M6 6l12 12M18 6 6 18', plus: 'M12 6v12M6 12h12',
  star: 'M12 3.2l2.7 5.6 6.1.8-4.5 4.3 1.2 6.1L12 17l-5.5 3 1.2-6.1-4.5-4.3 6.1-.8Z',
};
/** lineIcon(name, cls): one of the stroke icons above. */
export const lineIcon = (name, cls = 'gly') => html`<svg class=${cls + ' gly--line'} viewBox="0 0 24 24" aria-hidden="true"><path d=${LINE[name] || ''}></path></svg>`;

const hide = (e) => { e.currentTarget.hidden = true; };

/* ---------- Following ---------- */
/** followingTitle({title, onEdit, editing}): the large title with the Edit pill on its right. */
export const followingTitle = ({ title = 'Following', onEdit = null }) => html`<div class="fw-lt"><h1 class="fw-h1">${title}</h1>
  ${onEdit ? html`<button type="button" class="fw-edit" aria-label="Edit following" @click=${onEdit}>Edit</button>` : nothing}</div>`;

/** followingSection(title, {aside, action}): a section title on the ground; aside is a quiet count ("4 teams"), action
    {label, onClick | href} an accent control ("See all"). */
export function followingSection(title, { aside = null, action = null } = {}) {
  return html`<div class="fw-st"><h2 class="fw-st-t">${title}</h2>${action
    ? (action.href ? html`<a class="fw-st-a" href=${action.href}>${action.label}</a>` : html`<button type="button" class="fw-st-a" @click=${action.onClick}>${action.label}</button>`)
    : aside ? html`<span class="fw-st-n">${aside}</span>` : nothing}</div>`;
}

/** followRail(items, label): the sideways row of tiles or cards. */
export const followRail = (items, label) => html`<div class="fw-rail" role="list" aria-label=${label}>${items.map((i) => html`<div class="fw-rail-i" role="listitem">${i}</div>`)}</div>`;

/** followTeamTile({team, record, live, left, right, href, label, game}): a followed team in its colour: logo chip, name,
    record, and the strip at the foot with its live or next game (LIVE badge, opponent, score or time). right may be a
    control (Hide scores' "Tap to show score"). */
export function followTeamTile({ team, record = null, live = false, left = null, right = null, href = null, label = null, game = null }) {
  const body = html`<span class="fw-tt-wm" aria-hidden="true">${logo(team, 'big', { onTeam: true })}</span>
    <span class="fw-tt-lg">${logo(team, 'list', { onTeam: true })}</span>
    <span class="fw-tt-n">${rowName(team)}</span>
    ${record ? html`<span class="fw-tt-r">${record}</span>` : nothing}
    <span class="fw-tt-g">${live ? html`<span class="fw-live">LIVE</span>` : nothing}${left ? html`<span class="fw-tt-gl">${left}</span>` : nothing}${right ? html`<span class="fw-tt-gr">${right}</span>` : nothing}</span>`;
  return href ? html`<a class="fw-tt tc" style=${teamStyle(team)} href=${href} data-game=${game} aria-label=${label}>${body}</a>`
    : html`<div class="fw-tt tc" style=${teamStyle(team)} aria-label=${label}>${body}</div>`;
}

/** followPlayerCard({player, team, number, sub, line, when, live, href, extra}): a followed player: a large photo on the
    team colour (a clean cut-out stands on the panel's bottom edge; any other picture sits in a circle), the ghost jersey
    number, then name, team and position, and one line (live in red with the dot, else the last game). */
export function followPlayerCard({ player, team = null, number = null, sub = null, line = null, when = null, live = false, href = null, extra = null, game = null }) {
  const name = typeof player.name === 'string' ? player.name : player.name.full;
  const face = { photo: player.photo, name: typeof player.name === 'string' ? { full: player.name, initials: player.initials } : player.name, jersey: number };
  const body = html`<span class="fw-pp-pic tc" style=${teamStyle(team)}>
      ${number ? html`<span class="fw-pp-no" aria-hidden="true">${number}</span>` : nothing}
      ${player.photo && cutoutOk(player.photo)
        ? html`<img class="fw-pp-cut" src=${player.photo} alt="" width="600" height="436" loading="lazy" decoding="async" @error=${hide}>`
        : html`<span class="fw-pp-disc">${avatar(face, team, 'xl', { ring: true })}</span>`}
    </span>
    <span class="fw-pp-b"><span class="fw-pp-n">${name}</span>${sub ? html`<span class="fw-pp-s">${sub}</span>` : nothing}
      ${line ? html`<span class=${'fw-pp-l' + (live ? ' is-live' : '')}>${live ? html`<span class="live-dot" aria-hidden="true"></span>` : nothing}<span>${line}</span></span>` : nothing}
      ${when ? html`<span class="fw-pp-w">${when}</span>` : nothing}${extra || nothing}</span>`;
  const label = [name, sub, live ? 'live' : null, line, when].filter(Boolean).join(', ');
  return href ? html`<a class="fw-pp" href=${href} data-game=${game} aria-label=${label}>${body}</a>` : html`<div class="fw-pp" aria-label=${label}>${body}</div>`;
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

/** followEmpty({onFind}): nothing followed yet: what the tab is for and the two ways to add. */
export function followEmpty({ teamsHref = '#search', playersHref = '#search' } = {}) {
  return html`<section class="card fw-none" aria-label="Nothing followed yet">
    <span class="fw-none-i" aria-hidden="true">${lineIcon('star')}</span>
    <h2 class="fw-none-t">Follow your teams and players</h2>
    <p class="fw-none-p">Their games, stories and injuries show up here. Search for a team or a player, open the page and tap Follow.</p>
    <div class="fw-none-b"><a class="fw-btn" href=${teamsHref}>Find teams</a><a class="fw-btn fw-btn--q" href=${playersHref}>Find players</a></div>
  </section>`;
}

/** editSheet({teams, players, onMove, onRemove, onDone, canMove}): the Edit sheet. Each row: logo or photo, name, up and
    down (the order My teams and My players use), and remove. teams and players: [{key, name, sub, team | player}]. */
export function editSheet({ teams = [], players = [], onMove = null, onRemove = null, onDone = null, canMove = () => true, addHref = '#search' }) {
  const row = (r, kind) => key(r.key, html`<li class="fw-er">
    ${kind === 'player' ? avatar({ photo: r.player && r.player.photo, name: { full: r.name, initials: r.player && r.player.initials } }, null, 'm') : html`<span class="fw-er-lg">${logo(r.team, 'list')}</span>`}
    <span class="fw-er-tx"><span class="fw-er-n">${r.name}</span>${r.sub ? html`<span class="fw-er-s">${r.sub}</span>` : nothing}</span>
    <button type="button" class="ib fw-er-b" aria-label=${'Move ' + r.name + ' up'} ?disabled=${!canMove(r, kind, -1)} @click=${() => onMove(r, kind, -1)}>${lineIcon('up')}</button>
    <button type="button" class="ib fw-er-b" aria-label=${'Move ' + r.name + ' down'} ?disabled=${!canMove(r, kind, 1)} @click=${() => onMove(r, kind, 1)}>${lineIcon('down')}</button>
    <button type="button" class="ib fw-er-b fw-er-x" aria-label=${'Stop following ' + r.name} @click=${() => onRemove(r, kind)}>${lineIcon('x')}</button></li>`);
  return html`<div class="sheet fw-es" role="dialog" aria-modal="true" aria-label="Edit following">
    <span class="sheet-grab" aria-hidden="true"></span>
    <div class="sheet-h"><button type="button" class="sheet-done" @click=${onDone}>Done</button><h2 class="sheet-t">Edit following</h2><span></span></div>
    <div class="fw-es-l">
      ${teams.length ? html`<h3 class="fw-es-h">My teams</h3><ul>${teams.map((r) => row(r, 'team'))}</ul>` : nothing}
      ${players.length ? html`<h3 class="fw-es-h">My players</h3><ul>${players.map((r) => row(r, 'player'))}</ul>` : nothing}
      ${teams.length || players.length ? nothing : html`<p class="empty">Nothing followed yet</p>`}
      <a class="fw-es-add" href=${addHref}>${lineIcon('plus', 'gly gly--s')}<span>Add teams and players</span></a>
    </div>
  </div>`;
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

/* ---------- round 5, stream D: Coming up (kept apart from the tiles above) ---------- */
import { matchRow, leagueMark } from './games.js';

/** comingUp({days:[{key, title, leagues:[{league, label, games}]}]}): each day is its own card under a strong day band
    ("Today · Sun, Dec 6"); inside a day the games sit under a small league row (logo and name), in the Games order. */
export function comingUp({ days = [] }) {
  return html`<section class="fw-cu" aria-label="Coming up">${days.map((d) => key(d.key, html`<div class="card fw-cu-day">
    <h3 class="fw-cu-h">${d.title}</h3>
    ${d.leagues.map((L) => key(L.league, html`<div class="fw-cu-l">${leagueMark(L.league, 'table')}<span>${L.label}</span></div>
      ${L.games.map((g) => key(g.id, matchRow(g, { href: g.href })))}`))}</div>`))}</section>`;
}
