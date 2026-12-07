// Round 10: the one header family (audit r9 cohesion finding 2). Three kinds only:
//   rootHead    the green band of a tab root (Games, Leagues, Following, For you): the search field and Settings pinned, the
//               pieces under it that slide away with the finger (core/reveal.js), and the row that stays.
//   entityHead  a game's, team's, player's, league's, bracket's or recruit's page: one near-black header with the team's
//               colour as a faint glow from the top corners, the same Back and star places, the same tab row (48, 16/600,
//               3 px underline). On scroll it pins as one compact bar (Back, the name, the star) with the tab row under
//               it (core/entityhead.js). The game page draws its own (matchhead.js) on the same rules.
//   plainHead   Settings and Search: one quiet bar with Back on the left and a left-aligned 20/700 title.
import { html, nothing, key } from '../../core/html.js';
import { headGlow, headGlowStyle } from '../../ui/color.js';
import { tabRow, topBand } from './chrome.js';
import { glyph } from './glyphs.js';
import { installEntityHead } from '../../core/entityhead.js';
import { installReveal } from '../../core/reveal.js';

installEntityHead();
installReveal();

/** rootHead({title, slide, keep, cls}): the tab root's header. slide: [{cls, body}] pieces that slide away on a scroll
    down (Games' league strip and GAMES / LEAGUES); keep: the row that stays under the search row (the Live pill and the
    day, a tab row), or nothing. */
export function rootHead({ title, slide = [], keep = nothing, pin = nothing, cls = '' }) {
  return html`<div class=${'rh' + (cls ? ' ' + cls : '')} data-reveal>
    <div class="rv-pin">${topBand({ title })}${pin}</div>
    <div class="rv-move">${slide.map((s) => html`<div class=${'rh-slide ' + (s.cls || '')} data-slide>${s.body}</div>`)}${keep}</div></div>`;
}

/** backButton(back): an address, or a function (the app's back(), so Back returns through history) */
export const backButton = (back) => (typeof back === 'function'
  ? html`<button type="button" class="ib nav-back back" aria-label="Back" @click=${back}>${glyph('back')}</button>`
  : html`<a class="ib nav-back back" href=${back || '#today'} aria-label="Back">${glyph('back')}</a>`);

/** starFollow({on, name, onToggle}): the Follow star (44 px to tap); the accent (soft green on the near-black header) when on */
export const starFollow = ({ on = false, name = '', onToggle }) => html`<button type="button" class=${'ib sh-star' + (on ? ' is-on' : '')} aria-pressed=${on ? 'true' : 'false'}
  aria-label=${(on ? 'Following ' : 'Follow ') + name} @click=${onToggle}>${glyph('star')}</button>`;

/** headStrip(cells): the 4-cell season strip under the name ({value, label}); a cell with no value is left out */
export function headStrip(cells) {
  const c = (cells || []).filter((x) => x && x.value != null && x.value !== '');
  if (!c.length) return nothing;
  return html`<dl class="eh-strip" data-n=${c.length}>${c.map((x) => key(x.label, html`<div class="eh-cell"><dt class="eh-k">${x.label}</dt><dd class="eh-v">${x.value}</dd></div>`))}</dl>`;
}

/** entityHead({kind, team, back, name, lead, mini, badge, sub, strip, tabs, selected, onPick, actions, star, label})
    kind: player | team | league | bracket | recruit | compare. team: the glow's colours (none: the neutral near-black).
    lead: the picture left of the name; mini: the small picture in the pinned bar (a logo; none for a player);
    badge: beside the name (the RIVL rating); sub: the lines under the name; strip: headStrip cells; actions: icon
    buttons right of Back's row before the star; star: {on, onToggle} or null. */
export function entityHead({ kind = 'player', team = null, back, name = '', lead = nothing, mini = nothing, badge = nothing, sub = nothing, strip = null, tabs = [], selected = null, onPick = null,
  actions = nothing, star = null, tabsLabel = 'Sections' }) {
  const g = team ? headGlow(team) : null;
  const size = name.length > 26 ? ' is-xlong' : name.length > 20 ? ' is-long' : '';
  const live = tabs.filter((t) => t.available !== false);
  return html`<header class=${'sh eh sh--' + kind + (g ? ' tc sh--tc' + g.cls : ' sh--plain') + (live.length ? '' : ' eh--notabs')} style=${headGlowStyle(team)} data-eh>
    <div class="nav sh-nav eh-bar">${backButton(back)}
      <span class="eh-mini" aria-hidden="true">${mini}<span class="eh-mini-n">${name}</span></span>
      <span class="nav-act">${actions}${star ? starFollow({ on: star.on, name, onToggle: star.onToggle }) : nothing}</span></div>
    <div class="sh-id">${lead}<div class="sh-tx"><div class="eh-nl"><h1 class=${'sh-name' + size}>${name}</h1>${badge}</div>${sub}</div></div>
    ${strip ? headStrip(strip) : nothing}
    ${live.length ? tabRow(live, selected, { onPick, onBand: true, cls: 'sh-tabs', label: tabsLabel }) : html`<span class="eh-end" aria-hidden="true"></span>`}
  </header>`;
}

/** subLine(text): one line under the name (14/400, white at 85 percent; dim: 65 percent) */
export const subLine = (text, dim = false) => (text ? html`<p class=${'sh-sub eh-l' + (dim ? ' is-dim' : '')}>${text}</p>` : nothing);

/** bandShell: the older band (bracket, recruit) now draws the entity header. ident and small are ignored: name, sub, lead. */
export function bandShell({ team = null, title, lead = nothing, mini = nothing, sub = nothing, tabs = [], selected = null, onPick = null, following = false, onFollow = null, back, noFollow = false, kind = 'bracket' }) {
  return entityHead({ kind, team, back, name: title, lead, mini, sub, tabs, selected, onPick, star: noFollow ? null : { on: following, onToggle: onFollow } });
}

/** plainHead({title, back, trailing}): Settings and Search. */
export function plainHead({ title, back, trailing = nothing, cls = '' }) {
  return html`<header class=${'plh' + (cls ? ' ' + cls : '')}>${backButton(back)}<h1 class="plh-t">${title}</h1>${trailing}</header>`;
}
