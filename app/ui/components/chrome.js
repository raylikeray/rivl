// Chrome: top bars, large page title, tab rows, date row, league pills, segmented control, pills, Follow buttons,
// search field, bottom bar. FotMob's measures (spec.md).
import { html, nothing, key } from '../../core/html.js';
import { glyph, calendarGlyph } from './glyphs.js';
import { installSwipe } from '../../core/swipe.js';
import { fitPillsSoon } from '../fit.js';

installSwipe();   // in-page tab rows swipe left and right (core/swipe.js); a row opts out with swipe: false

/** A bare icon control with a 44 px hit area. icon: a glyph name. */
export function iconButton({ icon: name, label, href = null, onClick = null, day = null }) {
  const g = day != null ? calendarGlyph(day) : glyph(name);
  return href
    ? html`<a class="ib" href=${href} aria-label=${label}>${g}</a>`
    : html`<button class="ib" type="button" aria-label=${label} @click=${onClick}>${g}</button>`;
}

/** navBar({back, title, actions, trailing}): the 44 px row on a band or on white. Title shows when given (collapsed).
    back: an address, or a function (the app's back(), so Back returns through history). */
export function navBar({ back = null, title = null, actions = [], trailing = nothing }) {
  const b = typeof back === 'function'
    ? html`<button type="button" class="ib nav-back back" aria-label="Back" @click=${back}>${glyph('back')}</button>`
    : back ? html`<a class="ib nav-back back" href=${back} aria-label="Back">${glyph('back')}</a>` : html`<span class="nav-sp"></span>`;
  return html`<div class="nav">
    ${b}
    ${title ? html`<span class="nav-title">${title}</span>` : html`<span class="nav-fill"></span>`}
    <span class="nav-act">${actions.map((a) => iconButton(a))}${trailing}</span></div>`;
}

/** dayTabs({items:[{key, label, sub, selected, long}], onPick}): Yesterday, Today, Tomorrow with the date under each, and
    a fourth label for a day picked in the calendar (models/today.js dayTabs). */
export function dayTabs({ items, onPick = null }) {
  return html`<div class="days" role="tablist" aria-label="Day" ?data-pager=${!!onPick}>${items.map((d) => key(d.key, html`
    <button type="button" role="tab" class="day" data-day=${d.key} aria-selected=${d.selected ? 'true' : 'false'} aria-label=${d.label + ', ' + d.long}
      @click=${onPick ? () => onPick(d.key) : null}><span class="day-l">${d.label}</span><span class="day-s">${d.sub}</span></button>`))}</div>`;
}

/** pageHeader({title, actions}): FotMob's large title (News, Stats, Watch, Search). Icons sit in the row above it. */
export function pageHeader({ title, actions = [] }) {
  return html`<header class="ph">
    <div class="ph-top"><span class="nav-act">${actions.map((a) => iconButton(a))}</span></div>
    <h1 class="ph-title">${title}</h1></header>`;
}

/** tabRow(tabs, selected, {onPick, onBand, swipe}): text tabs with a 3 px underline under the selected label. A sideways
    swipe on the page picks the next or previous tab (core/swipe.js) unless swipe is false. */
export function tabRow(tabs, selected, { onPick = null, onBand = false, label = 'Sections', cls = '', swipe = true } = {}) {
  return html`<div class=${'tabs' + (onBand ? ' tabs--band' : '') + (cls ? ' ' + cls : '')} role="tablist" aria-label=${label} ?data-swipe=${swipe && !!onPick}>${tabs.filter((t) => t.available !== false).map((t) => key(t.key, html`
    <button type="button" role="tab" class="tab" aria-selected=${t.key === selected ? 'true' : 'false'}
      @click=${onPick ? () => onPick(t.key) : null}><span class="tab-l">${t.label}</span></button>`))}</div>`;
}

/** leaguePills(pills, selected, onPick): All, NBA, WNBA, NCAAM, NCAAW (labels: models/util.js PILL_LABEL; round 5: no
    Unrivaled pill, Unrivaled sits under WNBA). The one league pill row, on Games, Stats, News and Watch: one readable
    size, and the row scrolls sideways when it runs long (ui/fit.js keeps the selected pill in view). Game counts and
    live dots show only where the pills carry them (Games). */
export function leaguePills(pills, selected, onPick = null) {
  const counted = pills.some((p) => 'gameCount' in p);
  fitPillsSoon();
  return html`<div class="pills pills--lg" role="tablist" aria-label="Leagues">${pills.map((p) => key(p.key, html`
    <button type="button" role="tab" class=${'pill' + (p.dimmed ? ' is-dim' : '')} aria-selected=${p.key === selected ? 'true' : 'false'}
      aria-label=${counted ? `${p.label}, ${p.gameCount ? p.gameCount + (p.gameCount === 1 ? ' game' : ' games') : 'no games'}${p.liveCount ? ', ' + p.liveCount + ' live' : ''}` : nothing}
      @click=${onPick ? () => onPick(p.key) : null}>
      ${p.hasLive ? html`<span class="live-dot" aria-hidden="true"></span>` : nothing}<span>${p.label}</span>${p.gameCount ? html`<span class="lp-n">${p.gameCount}</span>` : nothing}
    </button>`))}</div>`;
}

/** segmented({items:[{key,label}], selected, onPick, menu}): Short / Full / Form, with an optional menu pill beside it. */
export function segmented({ items, selected, onPick = null, menu = null, label = 'View' }) {
  return html`<div class="segrow">
    <div class="seg" role="radiogroup" aria-label=${label}>${items.map((i) => html`<button type="button" role="radio" class="seg-i"
      aria-checked=${i.key === selected ? 'true' : 'false'} @click=${onPick ? () => onPick(i.key) : null}>${i.label}</button>`)}</div>
    ${menu ? html`<button type="button" class="seg-menu" @click=${menu.onClick}>${menu.label}${glyph('chevronDown', { cls: 'gly gly--s' })}</button>` : nothing}
  </div>`;
}

/** hideAll({open, onToggle, note}): FotMob's Show all / Hide all pill under the league cards. */
export function hideAll({ open = true, onToggle = null, note = null }) {
  return html`<div class="hide">
    <button type="button" class="hide-p" aria-expanded=${open ? 'true' : 'false'} @click=${onToggle}>${open ? 'Hide all' : 'Show all'}${glyph(open ? 'chevronUp' : 'chevronDown', { cls: 'gly gly--s' })}</button>
    ${note ? html`<p class="hide-note">${note}</p>` : nothing}</div>`;
}

/** followButton({following, onToggle, name, kind, disabled}): the one Follow control (round 5). Following: filled (the
    accent with white ink; on a team band, the band's ink with the team colour) with a check and "Following". Not
    following: outlined "Follow". kind only sets the size and the surface: 'band' (on a team band), 'list' (a row),
    'cat' (news categories), 'card' (the quick card's full-width button). */
export function followButton({ following = false, onToggle = null, name = '', kind = 'band', disabled = false }) {
  return html`<button class=${'fb fb--' + kind + (following ? ' is-on' : '')} type="button" aria-pressed=${following ? 'true' : 'false'} ?disabled=${disabled}
    aria-label=${(following ? 'Following ' : 'Follow ') + name} @click=${onToggle}>${following ? glyph('check', { cls: 'gly fb-ck' }) : nothing}<span class="fb-t">${following ? 'Following' : 'Follow'}</span></button>`;
}

/* ---------- round 5, stream G: Sofascore's day row on Games ---------- */
/** dayRow({live, prev, day, next, onPick, onCalendar}): the Live button (red outline and a ring when off; filled red when
    on) and one day pill: a left arrow, the day's label (tap: the calendar sheet), a right arrow. The three are the row's
    tabs (data-pager), so a sideways swipe on the list moves one day with the list sliding as a page (core/swipe.js).
    live: {on, count, onToggle}; prev, day, next: {key (ymd), label, long}. */
export function dayRow({ live = null, prev, day, next, onPick, onCalendar }) {
  return html`<div class="dr5">
    ${live ? html`<button type="button" class=${'livep livep--r5' + (live.on ? ' is-on' : '')} aria-pressed=${live.on ? 'true' : 'false'}
      aria-label=${live.on ? `Live games only, on${live.count ? ', ' + live.count + ' live' : ''}` : 'Show live games only'} @click=${live.onToggle}>
      Live${live.on && live.count ? html`<span class="livep-n">${live.count}</span>` : html`<span class="livep-o" aria-hidden="true"></span>`}</button>` : nothing}
    ${live && live.on ? nothing : html`<div class="dsw" role="tablist" aria-label="Day" data-pager>
      <button type="button" role="tab" class="dsw-a" data-key=${prev.key} aria-selected="false" aria-label=${'Previous day, ' + prev.long} @click=${() => onPick(prev.key)}>${glyph('chevronRight', { cls: 'gly dsw-g dsw-g--prev' })}</button>
      <button type="button" role="tab" class="dsw-l" data-key=${day.key} data-day=${day.key} data-roll aria-selected="true" aria-label=${day.long + '. Pick a date'} @click=${onCalendar}><span class="dsw-t" data-date=${day.date || nothing}>${day.label}</span></button>
      <button type="button" role="tab" class="dsw-a" data-key=${next.key} aria-selected="false" aria-label=${'Next day, ' + next.long} @click=${() => onPick(next.key)}>${glyph('chevronRight', { cls: 'gly dsw-g' })}</button>
    </div>`}</div>`;
}

/* ---------- round 5, stream K: Sofascore's frame ---------- */
/** topBand({title}): the solid band at the top of every tab root (Games, Stats, Following, Watch): a rounded search
    field reading "Search RIVL" (a link to #search, which the app opens as the search sheet) and Settings to its right.
    The page title is for screen readers only. A tab row on the band follows it in the page (bandTabs). */
export function topBand({ title, strip = nothing }) {
  return html`<header class=${'topb' + (strip !== nothing ? ' topb--strip' : '')}><h1 class="vh">${title}</h1><div class="topb-row">
    <a class="topb-sf" href="#search" aria-label="Search RIVL">${glyph('search', { cls: 'gly topb-mag' })}<span class="topb-ph" aria-hidden="true">Search RIVL</span></a>
    ${iconButton({ icon: 'gearFill', label: 'Settings', href: '#settings' })}</div>${strip}</header>`;
}

/* ---------- round 5, stream X: Sofascore's sport strip, for leagues ---------- */
/* Round 12 (Ray picked B, Deep green): the strip shows the REAL league logos again (NBA and WNBA from ESPN's 500 px
   files; NCAA men's and women's are the two NCAA basketball marks Ray chose from the mockup, a men's and a women's player
   on the navy shield, kept in app/img) on a soft shadow, and All is a filled basketball pictogram (a white ball with its
   seams cut in the colour behind it). The selected league sits on a darker rounded-top block of the band's green with
   the neon bar along its bottom edge (ui/green.css). A logo that cannot load leaves its first letter on a faint square (the name is under it). */
export const LEAGUE_ART = { nba: 'https://a.espncdn.com/i/teamlogos/leagues/500/nba.png', wnba: 'https://a.espncdn.com/i/teamlogos/leagues/500/wnba.png',
  ncaam: 'img/ncaam.png', ncaaw: 'img/ncaaw.png' };
const STRIP = [['all', 'All'], ['nba', 'NBA'], ['wnba', 'WNBA'], ['ncaam', 'NCAAM'], ['ncaaw', 'NCAAW']];
/** ballMark(cls): the filled basketball (All in the strip, Games in the bottom bar): a full disc in the current colour
    with its seams cut out in --ball-seam (the colour behind it). */
export const ballMark = (cls = 'ls-ball') => html`<svg class=${'gly ' + cls} viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="currentColor"></circle><path class="ball-seam" d="M12 1.5v21M1.5 12h21M4.6 4.6c3.3 3.6 3.3 11.2 0 14.8M19.4 4.6c-3.3 3.6-3.3 11.2 0 14.8"></path></svg>`;
/** stripLogo(lk, label): the league's own logo for the strip; its letters on a faint square if it cannot load */
const stripLogo = (lk, label) => html`<span class="ls-lg"><img src=${LEAGUE_ART[lk]} alt="" decoding="async" @error=${(e) => { e.currentTarget.hidden = true; }}><span class="ls-tx">${label.slice(0, 1)}</span></span>`;
/** leagueStrip({selected, live, onPick}): All, NBA, WNBA, NCAAM, NCAAW inside the top band (Unrivaled sits under WNBA),
    each with its logo (All: the ball) and short name, no counts. live: the keys with a live game (a small dot). */
export function leagueStrip({ selected = 'all', live = [], onPick = null }) {
  return html`<div class="ls" role="tablist" aria-label="Leagues">${STRIP.map(([k, label]) => key(k, html`
    <button type="button" role="tab" class="ls-i" data-lk=${k} aria-selected=${k === selected ? 'true' : 'false'}
      aria-label=${(label === 'All' ? 'All leagues' : label) + (live.includes(k) ? ', live games' : '')} @click=${onPick ? () => onPick(k) : null}>
      <span class="ls-m">${k === 'all' ? ballMark() : stripLogo(k, label)}${live.includes(k) ? html`<span class="ls-live" aria-hidden="true"></span>` : nothing}</span>
      <span class="ls-l">${label}</span></button>`))}</div>`;
}

/** bandTabs(tabs, selected, opts): a tab row on the band colour, white text and a white underline (Sofascore's
    Events / Teams row). It sticks under the top of the screen while the page scrolls. */
export function bandTabs(tabs, selected, opts = {}) {
  return html`<div class="topb-tabs">${tabRow(tabs, selected, Object.assign({}, opts, { onBand: true }))}</div>`;
}
