// Blocks: card with its title row, section title on the ground, list rows (plain and with Follow), facts grid,
// stat card, top players card, story circle, sideways strip, empty state, skeleton. FotMob's measures.
import { html, nothing } from '../../core/html.js';
import { teamStyle } from '../../ui/color.js';
import { photoStyle, cutoutOk } from '../../ui/photo.js';
import { logo, teamName } from './util.js';
import { avatar } from './avatar.js';
import { followButton } from './chrome.js';
import { glyph } from './glyphs.js';

/** card({title, mark, href, aside, body, flush}): white card, radius 10; title row 48 with a chevron when it links. */
export function card({ title = null, mark = null, href = null, aside = null, body, flush = false, id = null }) {
  const head = title ? html`<div class="card-h">${mark ? html`<span class="card-mark">${mark}</span>` : nothing}<h2 class="card-t">${title}</h2>
    ${aside ? html`<span class="card-aside">${aside}</span>` : nothing}${href ? glyph('chevronRight', { cls: 'gly gly--s card-chev' }) : nothing}</div>` : nothing;
  return html`<section class=${'card' + (flush ? ' card--flush' : '')} id=${id} aria-label=${title}>${href ? html`<a class="card-ha" href=${href}>${head}</a>` : head}${body}</section>`;
}

/** secTitle(text, {action, icon}): a title on the ground (Suggested, Trending, Related news). */
export const secTitle = (text, { action = null, icon = null } = {}) => html`<div class="st-h">${icon ? glyph(icon, { cls: 'gly st-ico' }) : nothing}<h2 class="st-t">${text}</h2>${action
  ? html`<a class="st-a" href=${action.href}>${action.label}</a>` : nothing}</div>`;

/** strip(items): a sideways row. */
export const strip = (items, label = null) => html`<div class="strip" role="list" aria-label=${label}>${items.map((i) => html`<div class="strip-i" role="listitem">${i}</div>`)}</div>`;

function lead(l) {
  if (!l) return nothing;
  if (l.player) return avatar(l.player, l.team, 's');
  if (l.team) return logo(l.team, 'list');
  return nothing;
}

/** listRow({lead, title, sub, trail, href}): a row inside a card (roster, leaders, injuries). 52, 60 with a line. */
export function listRow({ lead: l = null, title, sub = null, trail = null, href = null, rank = null }) {
  const body = html`${rank != null ? html`<span class="lr-rank">${rank}</span>` : nothing}${lead(l)}
    <span class="lr-text"><span class="lr-title">${title}</span>${sub ? html`<span class="lr-sub">${sub}</span>` : nothing}</span>
    ${trail != null ? html`<span class="lr-trail">${trail}</span>` : nothing}`;
  return href ? html`<a class="lr" href=${href}>${body}</a>` : html`<div class="lr">${body}</div>`;
}

/** followRow({lead, title, following, onToggle}): FotMob's Suggested row, its own card, Follow pill right. */
export const followRow = ({ lead: l, title, following = false, onToggle = null, href = null }) => html`<div class="fr">
  ${href ? html`<a class="fr-a" href=${href}>${lead(l)}<span class="fr-t">${title}</span></a>` : html`<span class="fr-a">${lead(l)}<span class="fr-t">${title}</span></span>`}
  ${followButton({ following, onToggle, name: title, kind: 'list' })}</div>`;

/** factsGrid(items:[{label, value, sub}]): three columns, value over label, centred (FotMob player profile).
    With sub (a birth date under an age), the sub takes the label's place and the label is kept for screen readers. */
export const factsGrid = (items) => html`<dl class="facts">${items.filter((i) => i.value != null).map((i) => html`
  <div class="fact"><dd class="fact-v">${i.value}</dd><dt class=${i.sub ? 'vh' : 'fact-l'}>${i.label}</dt>${i.sub ? html`<dd class="fact-l">${i.sub}</dd>` : nothing}</div>`)}</dl>`;

/** statCard({title, mark, items:[{label, value, pill}]}): the league season card, three numbers, one in a pill. */
export const statCard = ({ title, mark = null, items, href = null, aside = null }) => card({ title, mark, href, aside, body: html`<dl class="sc">${items.map((i) => html`
  <div class="sc-i"><dd class=${'sc-v' + (i.pill ? ' sc-pill' : '')}>${i.value == null ? '-' : i.value}</dd><dt class="sc-l">${i.label}</dt>${i.sub ? html`<dd class="sc-s">${i.sub}</dd>` : nothing}</div>`)}</dl>` });

/** topPlayers({title, href, cards:[{label, first:{player, team, value}, rest:[{player, team, value, href}], href, photo}]})
    FotMob's Top players: cards scroll sideways, each a team-colour block with the No. 1 photo standing on its edge. */
export function topPlayers({ title = 'Top players', href = null, cards, mark = null, aside = null }) {
  return card({ title, href, mark, aside, flush: true, body: html`<div class="tp-s">${cards.map((c) => topCard(c))}</div>` });
}

/* photo: 'cutout' stands a clean transparent headshot (ESPN's NBA and WNBA pictures) on the block's bottom edge;
   'circle' crops it into a disc for sources whose cut-outs leave a fringe on a team colour (college, Unrivaled). */
function topCard({ label, first, rest = [], href = null, photo = 'cutout' }) {
  const p = first.player, n = p.name;
  return html`<div class="tp">
    <a class="tp-b tc" style=${teamStyle(first.team)} href=${first.href || null}>
      <span class="tp-l">${label}</span>
      <span class="tp-first">${n.first}</span><span class="tp-last">${[n.last, n.suffix].filter(Boolean).join(' ')}</span>
      <span class="tp-v">${first.value}</span>
      ${p.photo && (photo === 'circle' || !cutoutOk(p.photo)) ? html`<span class="tp-disc" aria-hidden="true">${avatar(p, first.team, 'xl', { ring: true })}</span>`
        : p.photo ? html`<span class="tp-photo photo" aria-hidden="true"><img class="shot" src=${p.photo} alt="" width="600" height="436" decoding="async" style=${photoStyle('top')}
        @error=${(e) => { e.currentTarget.hidden = true; }}></span>` : nothing}
    </a>
    ${rest.map((r) => html`<a class="tp-row" href=${r.href || null}>${avatar(r.player, r.team, 'xs')}<span class="tp-row-n">${r.player.name.full}</span><span class="tp-row-v">${r.value}</span></a>`)}
    ${href ? html`<a class="tp-all" href=${href}>See all</a>` : nothing}
  </div>`;
}

/** storyCircle({name, player, team, unseen, href}): video only; accent ring when unwatched, hairline when watched. */
export function storyCircle({ name, player = null, team, unseen = true, href = null, mark = null, onOpen = null }) {
  const inner = player ? avatar(player, team, 'xl') : html`<span class="sty-logo">${mark || logo(team, 'band')}</span>`;
  const body = html`<span class=${'sty-ring' + (unseen ? ' is-new' : '')}>${inner}</span><span class="sty-name">${name}</span>`;
  const label = name + (unseen ? ', new video' : ', video');
  if (onOpen) return html`<button type="button" class="sty" aria-label=${label} @click=${onOpen}>${body}</button>`;
  return href ? html`<a class="sty" href=${href} aria-label=${label}>${body}</a>` : html`<div class="sty">${body}</div>`;
}

/** empty(text): FotMob's quiet card text. */
export const empty = (text) => html`<p class="empty">${text}</p>`;

/** failNote({text, onRetry, busy}): a feed that did not answer (M3): the quiet line and a Try again button, never "no games". */
export const failNote = ({ text, onRetry = null, busy = false }) => html`<div class="fail" role="status"><p class="fail-t">${text}</p>
  ${onRetry ? html`<button type="button" class="fail-b" ?disabled=${busy} @click=${onRetry}>${busy ? 'Loading' : 'Try again'}</button>` : nothing}</div>`;

/** skeleton(kind, n): grey bars with the final geometry. kind: match | list | card */
export function skeleton(kind = 'match', n = 3) {
  const one = kind === 'match'
    ? html`<div class="sk sk--match" aria-hidden="true"><i class="sk-b sk-w1 sk-r"></i><i class="sk-c"></i><i class="sk-b sk-w3"></i><i class="sk-c"></i><i class="sk-b sk-w1"></i></div>`
    : html`<div class="sk sk--list" aria-hidden="true"><i class="sk-c"></i><i class="sk-b sk-w2"></i><i class="sk-b sk-w3 sk-end"></i></div>`;
  return html`<div class=${'sks sks--' + kind} role="status" aria-label="Loading">${Array.from({ length: n }, () => one)}</div>`;
}

export { teamName };
