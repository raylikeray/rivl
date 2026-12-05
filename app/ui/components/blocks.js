// Blocks: section (panel with its title), strip, list row, facts grid, figures, empty state, skeleton.
import { html, nothing } from '../../core/html.js';
import { icon, logo, ordinal } from './util.js';
import { avatar } from './avatar.js';

/** section({id, title, action:{label, href}, body, flush, open}).
    Set A: one panel, title inside (FotMob). Set B: title on the ground in Section size, panel under it (MLS).
    open: the body is a strip and carries no panel. */
export function section({ id = null, title, action = null, body, flush = false, open = false }) {
  return html`<section class=${'sec' + (open ? ' sec--open' : '') + (flush ? ' sec--flush' : '')} id=${id} aria-label=${title}>
    <div class="sec-h"><h2 class="sec-t">${title}</h2>${action ? html`<a class="sec-a" href=${action.href}>${action.label}${icon('caret-right', { size: 's' })}</a>` : nothing}</div>
    <div class="sec-b">${body}</div>
  </section>`;
}

/** strip(items): a sideways row with no container; every item keeps its own edge. */
export const strip = (items, label = null) => html`<div class="strip" role="list" aria-label=${label}>${items.map((i) => html`<div class="strip-i" role="listitem">${i}</div>`)}</div>`;

/** listRow({lead, title, sub, trail, href, chevron}): 56 px, 64 with a second line. lead: {player, team} | {team} | {icon}. */
export function listRow({ lead = null, title, sub = null, trail = null, trailSub = null, href = null, chevron = !!href }) {
  const l = !lead ? nothing
    : lead.player ? avatar(lead.player, lead.team, 'm')
    : lead.team ? logo(lead.team, 's')
    : lead.icon ? html`<span class="lr-ico">${icon(lead.icon)}</span>` : nothing;
  const body = html`${l}<span class="lr-text"><span class="lr-title">${title}</span>${sub ? html`<span class="lr-sub">${sub}</span>` : nothing}</span>
    ${trail != null ? html`<span class="lr-trail"><span class="lr-val">${trail}</span>${trailSub ? html`<span class="lr-sub">${trailSub}</span>` : nothing}</span>` : nothing}
    ${chevron ? html`<span class="lr-chev">${icon('caret-right', { size: 's' })}</span>` : nothing}`;
  const c = 'lr' + (sub ? ' lr--2' : '');
  return href ? html`<a class=${c} href=${href}>${body}</a>` : html`<div class=${c}>${body}</div>`;
}

/** factsGrid(items:[{label, value}]): three columns, value over label, no dividers (FotMob). */
export const factsGrid = (items) => html`<dl class="facts">${items.filter((i) => i.value != null).map((i) => html`
  <div class="fact"><dt class="fact-l">${i.label}</dt><dd class="fact-v">${i.value}</dd></div>`)}</dl>`;

/** figures(items:[{label, value, rank}]): the main averages in the numeral face, each with its league rank
    (a number, or RV's own rank text such as "Tied-10th"). */
const DIGITS = /^[0-9.:%+\-/ ]+$/;
export const figures = (items) => html`<dl class="figs">${items.map((i) => html`
  <div class="fig"><dt class="fig-l">${i.label}</dt>${i.value == null || i.value === ''
    ? html`<dd class="fig-v num n-fig" aria-label="Not available">-</dd>`
    : DIGITS.test(String(i.value)) ? html`<dd class="fig-v num n-fig">${i.value}</dd>` : html`<dd class="fig-v fig-v--word">${i.value}</dd>`}${
    i.rank ? html`<dd class="fig-r">${typeof i.rank === 'string' ? i.rank : ordinal(i.rank)}</dd>` : nothing}</div>`)}</dl>`;

/** empty(text): the section still shows; one plain sentence. */
export const empty = (text) => html`<p class="empty">${text}</p>`;

/** skeleton(kind, n): placeholders with the final geometry, so nothing jumps. kind: score | list | tile */
export function skeleton(kind = 'score', n = 3) {
  const one = kind === 'score'
    ? html`<div class="sk sk--score" aria-hidden="true"><span class="sk-t"><span class="sk-l"><i class="sk-c"></i><i class="sk-b sk-w2"></i></span><span class="sk-l"><i class="sk-c"></i><i class="sk-b sk-w1"></i></span></span><span class="sk-s"><i class="sk-b sk-w3"></i></span></div>`
    : kind === 'tile' ? html`<div class="sk sk--tile" aria-hidden="true"></div>`
    : html`<div class="sk sk--list" aria-hidden="true"><i class="sk-c sk-c--m"></i><span class="sk-t"><i class="sk-b sk-w2"></i><i class="sk-b sk-w1"></i></span></div>`;
  return html`<div class=${'sks sks--' + kind} role="status" aria-label="Loading">${Array.from({ length: n }, () => one)}</div>`;
}
