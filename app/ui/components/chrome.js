// Chrome: top bars, large page title, tab rows, date row, league pills, segmented control, pills, Follow buttons,
// search field, bottom bar. FotMob's measures (spec.md).
import { html, svg, nothing, key } from '../../core/html.js';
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

/** gamesBar({title, live, onCalendar, settingsHref, searchHref}): the Games top bar (round 4). The RIVL wordmark left (the
    screen's h1 says the title to screen readers); then the Live pill, calendar, search and settings.
    live: {on, count, onToggle} or null. Off it is grey and says Live; on it is green and carries the live count. */
const WORDMARK = 'M0 0H88.8A11.2 11.2 0 0 1 100 11.2V50.5A11.2 11.2 0 0 1 88.8 61.7H62.3L0 25.61ZM0 47.02L100 104.96V123.41H0ZM108 0H132V123.41H108ZM140 0H164.5L168.0 96L171.5 0H196L192 123.41H144ZM204 0H228V99.41H250V123.41H204Z';
export function gamesBar({ title = null, live = null, onCalendar = null, settingsHref = '#settings', searchHref = '#search' } = {}) {
  return html`<header class="gb">
    <svg class="gb-wm" viewBox="0 0 250 123.41" role="img" aria-label="RIVL"><path d=${WORDMARK}></path></svg>${title ? html`<h1 class="vh">${title}</h1>` : nothing}
    <span class="nav-act">
      ${live ? html`<button type="button" class=${'livep' + (live.on ? ' is-on' : '')} aria-pressed=${live.on ? 'true' : 'false'}
        aria-label=${live.on ? `Live games only, on${live.count ? ', ' + live.count + ' live' : ''}` : 'Show live games only'} @click=${live.onToggle}>
        <span class="livep-d" aria-hidden="true"></span>Live${live.on && live.count ? html`<span class="livep-n">${live.count}</span>` : nothing}</button>` : nothing}
      <button class="ib gb-cal" type="button" aria-label="Pick a date" @click=${onCalendar}>${calendarGlyph()}</button>
      ${iconButton({ icon: 'find', label: 'Search', href: searchHref })}
      ${iconButton({ icon: 'cog', label: 'Settings', href: settingsHref })}
    </span></header>`;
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

/** dateRow({days:[{key,label,href}], selected, onPick}): Yesterday / Today / Tomorrow with dates either side. Days with an
    href are links (so each day has an address); the selected day scrolls into the middle. */
export function dateRow({ days, selected, onPick = null }) {
  if (!days.some((d) => d.href)) return tabRow(days, selected, { onPick, label: 'Day', cls: 'dr', swipe: false });
  return html`<div class="tabs dr" role="tablist" aria-label="Day">${days.map((d) => key(d.key, html`
    <a role="tab" class="tab" href=${d.href} aria-selected=${d.key === selected ? 'true' : 'false'} aria-label=${d.long || d.label}
      @click=${onPick ? (e) => { e.preventDefault(); onPick(d.key); } : null}><span class="tab-l">${d.label}</span></a>`))}</div>`;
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

/** bottomBar(active): Games, Following, For you, Watch (round 6 AA). Line icons; the selected one in the accent.
    Matches the shell's markup (app/index.html). */
const BAR_ICON = {
  today: svg`<circle cx="12" cy="12" r="9"></circle><path d="M12 3v18M3 12h18M5.6 5.6c3.1 3.2 3.1 9.6 0 12.8M18.4 5.6c-3.1 3.2-3.1 9.6 0 12.8"></path>`,
  foryou: svg`<path d="M11 3.5c.7 4.2 2.8 6.3 7 7-4.2.7-6.3 2.8-7 7-.7-4.2-2.8-6.3-7-7 4.2-.7 6.3-2.8 7-7z"></path><path d="M18.5 15.5c.3 1.3.9 1.9 2.2 2.2-1.3.3-1.9.9-2.2 2.2-.3-1.3-.9-1.9-2.2-2.2 1.3-.3 1.9-.9 2.2-2.2z"></path>`,   // round 6 AA: For you (a spark)
  following: svg`<path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"></path>`,
  watch: svg`<rect x="3" y="5" width="18" height="14" rx="3.5"></rect><path class="gly-solid" d="M10 9.2v5.6l4.8-2.8z"></path>`,
};
const TABS = [['today', 'Games'], ['following', 'Following'], ['foryou', 'For you'], ['watch', 'Watch']];   // round 6 AA (Ray): no Leagues tab
export function bottomBar(active = 'today') {
  return html`<nav class="tabbar" aria-label="Sections">${TABS.map(([t, label]) => html`
    <a href=${'#' + t} data-tab=${t} aria-current=${t === active ? 'page' : null}><svg class="gly gly--line" viewBox="0 0 24 24" aria-hidden="true">${BAR_ICON[t]}</svg><span class="tab-label">${label}</span></a>`)}</nav>`;
}

/** searchField({value, onInput, onClear, placeholder, onCancel}) */
export function searchField({ value = '', onInput = null, onClear = null, onCancel = null, placeholder = 'Search' }) {
  return html`<div class="sf"><label class="sf-box">${glyph('search', { cls: 'gly gly--s' })}
    <input class="sf-in" type="search" enterkeyhint="search" autocomplete="off" spellcheck="false"
      aria-label="Search" placeholder=${placeholder} .value=${value} @input=${onInput}>
    ${value ? html`<button class="sf-x" type="button" aria-label="Clear search" @click=${onClear}><svg class="gly" viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20ZM8.7 7.3 7.3 8.7 10.6 12l-3.3 3.3 1.4 1.4 3.3-3.3 3.3 3.3 1.4-1.4-3.3-3.3 3.3-3.3-1.4-1.4-3.3 3.3Z"></path></svg></button>` : nothing}
  </label>${onCancel ? html`<button class="sf-cancel" type="button" @click=${onCancel}>Cancel</button>` : nothing}</div>`;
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
      <button type="button" role="tab" class="dsw-l" data-key=${day.key} data-day=${day.key} aria-selected="true" aria-label=${day.long + '. Pick a date'} @click=${onCalendar}><span class="dsw-t">${day.label}</span></button>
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
    ${iconButton({ icon: 'gear', label: 'Settings', href: '#settings' })}</div>${strip}</header>`;
}

/* ---------- round 5, stream X: Sofascore's sport strip, for leagues ---------- */
const BALL = svg`<circle cx="12" cy="12" r="9"></circle><path d="M12 3v18M3 12h18M5.6 5.6c3.1 3.2 3.1 9.6 0 12.8M18.4 5.6c-3.1 3.2-3.1 9.6 0 12.8"></path>`;
const STRIP = [['all', 'All'], ['nba', 'NBA'], ['wnba', 'WNBA'], ['ncaam', 'NCAAM'], ['ncaaw', 'NCAAW']];
/** leagueStrip({selected, live, onPick, mark}): All, NBA, WNBA, NCAAM, NCAAW inside the top band (Unrivaled sits under
    WNBA), each with its logo (All: a ball) and short name, no counts. The selected one sits on a darker tab with rounded
    top corners, flush with the band's bottom. live: the keys with a live game (a small dot, no number).
    mark(lk): the league logo (ui/components/games.js leagueMark, passed in to keep chrome free of games). */
export function leagueStrip({ selected = 'all', live = [], onPick = null, mark = null }) {
  return html`<div class="ls" role="tablist" aria-label="Leagues">${STRIP.map(([k, label]) => key(k, html`
    <button type="button" role="tab" class="ls-i" data-lk=${k} aria-selected=${k === selected ? 'true' : 'false'}
      aria-label=${(label === 'All' ? 'All leagues' : label) + (live.includes(k) ? ', live games' : '')} @click=${onPick ? () => onPick(k) : null}>
      <span class="ls-m">${k === 'all' ? html`<svg class="gly gly--line ls-ball" viewBox="0 0 24 24" aria-hidden="true">${BALL}</svg>` : mark ? mark(k) : nothing}${live.includes(k) ? html`<span class="ls-live" aria-hidden="true"></span>` : nothing}</span>
      <span class="ls-l">${label}</span></button>`))}</div>`;
}

/** bandTabs(tabs, selected, opts): a tab row on the band colour, white text and a white underline (Sofascore's
    Events / Teams row). It sticks under the top of the screen while the page scrolls. */
export function bandTabs(tabs, selected, opts = {}) {
  return html`<div class="topb-tabs">${tabRow(tabs, selected, Object.assign({}, opts, { onBand: true }))}</div>`;
}
