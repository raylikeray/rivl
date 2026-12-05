// Chrome: page header, top bar, bottom bar, follow button, search field, day switch, pills.
import { html, nothing, key } from '../../core/html.js';
import { icon } from './util.js';

/** pageHeader({title, actions:[{icon, label, href, onClick}]}): the root tabs' header. Title left, bare icons right. */
export function pageHeader({ title, actions = [] }) {
  return html`<header class="ph"><h1 class="ph-title t-title">${title}</h1>
    <div class="ph-act">${actions.map((a) => iconButton(a))}</div></header>`;
}

/** A bare icon control with a 44 px hit area. */
export function iconButton({ icon: name, label, href = null, onClick = null, fill = false }) {
  return href
    ? html`<a class="ib" href=${href} aria-label=${label}>${icon(name, { fill, size: 'l' })}</a>`
    : html`<button class="ib" type="button" aria-label=${label} @click=${onClick}>${icon(name, { fill, size: 'l' })}</button>`;
}

/** topBar({back, title, trailing}): a child screen's bar. Title shows when the stage has scrolled away. */
export function topBar({ back = '#today', title = '', trailing = nothing, condensed = false }) {
  return html`<div class=${'tb' + (condensed ? ' is-condensed' : '')}>
    ${iconButton({ icon: 'caret-left', label: 'Back', href: back })}
    <span class="tb-title">${title}</span>
    <span class="tb-end">${trailing}</span></div>`;
}

/** followButton({following, onToggle, label}): filled when you can follow, quiet once you do. */
export function followButton({ following = false, onToggle = null, name = '' }) {
  return html`<button class=${'fb' + (following ? ' is-on' : '')} type="button" aria-pressed=${following ? 'true' : 'false'}
    aria-label=${(following ? 'Following ' : 'Follow ') + name} @click=${onToggle}>
    ${icon(following ? 'star' : 'plus', { fill: following, size: 's' })}<span>${following ? 'Following' : 'Follow'}</span></button>`;
}

/** bottomBar(active): Today, Stats, Watch, Search. Matches the shell's markup (.tabbar a[data-tab]). */
const TABS = [['today', 'Today', 'basketball'], ['stats', 'Stats', 'chart-bar'], ['watch', 'Watch', 'play-circle'], ['search', 'Search', 'magnifying-glass']];
export function bottomBar(active = 'today') {
  return html`<nav class="tabbar" aria-label="Sections">${TABS.map(([t, label, ico]) => html`
    <a href=${'#' + t} data-tab=${t} aria-current=${t === active ? 'page' : null}>
      <span class="tab-icon">${icon(ico, { size: 'l' })}${icon(ico, { fill: true, size: 'l' })}</span>
      <span class="tab-label">${label}</span></a>`)}</nav>`;
}

/** searchField({value, onInput, onClear, placeholder}) */
export function searchField({ value = '', onInput = null, onClear = null, placeholder = 'Teams, players, scores, injuries' }) {
  return html`<label class="sf">${icon('magnifying-glass')}
    <input class="sf-in" type="search" enterkeyhint="search" autocomplete="off" spellcheck="false"
      aria-label="Search" placeholder=${placeholder} .value=${value} @input=${onInput}>
    ${value ? html`<button class="sf-x ib" type="button" aria-label="Clear search" @click=${onClear}>${icon('x-circle', { fill: true })}</button>` : nothing}
  </label>`;
}

/** daySwitch({days:[{key,label}], selected, onPick, onCalendar}): no sliding box, the chosen day just fills. */
export function daySwitch({ days, selected, onPick = null, onCalendar = null, date = null }) {
  return html`<div class="ds" role="group" aria-label="Day">
    <div class="ds-days">${days.map((d) => html`<button type="button" class="ds-d" aria-pressed=${d.key === selected ? 'true' : 'false'}
      @click=${onPick ? () => onPick(d.key) : null}>${d.label}</button>`)}</div>
    <button type="button" class="ib ds-cal" aria-label=${date ? 'Pick a date, now ' + date : 'Pick a date'} @click=${onCalendar}>${icon('calendar-blank')}</button>
  </div>`;
}

/** leaguePills(pills, selected, onPick): All, NBA, WNBA, Men's, Women's with the day's count and a live mark. */
export function leaguePills(pills, selected, onPick = null) {
  return html`<div class="strip lp" role="tablist" aria-label="Leagues">${pills.map((p) => key(p.key, html`
    <button type="button" role="tab" class=${'lp-p' + (p.dimmed ? ' is-dim' : '')} aria-selected=${p.key === selected ? 'true' : 'false'}
      aria-label=${`${p.label}, ${p.gameCount ? p.gameCount + (p.gameCount === 1 ? ' game' : ' games') : 'no games'}${p.liveCount ? ', ' + p.liveCount + ' live' : ''}`}
      @click=${onPick ? () => onPick(p.key) : null}>
      <span>${p.label}</span>${p.gameCount ? html`<span class="lp-n">${p.gameCount}</span>` : nothing}${
        p.hasLive ? html`<span class="dot" data-live aria-hidden="true"></span>` : nothing}
    </button>`))}</div>`;
}

/** profilePills(sections, selected, onPick): the pinned jump row on a stage. Unavailable sections are left out. */
export function profilePills(sections, selected, onPick = null) {
  return html`<div class="pp" role="tablist" aria-label="Sections">${sections.filter((s) => s.available !== false).map((s) => key(s.key, html`
    <button type="button" role="tab" class="pp-p" aria-selected=${s.key === selected ? 'true' : 'false'}
      @click=${onPick ? () => onPick(s.key) : null}>${s.label}</button>`))}</div>`;
}
