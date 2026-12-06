// News, FotMob's: Trending title, hero article, list article, the article page (full-bleed photo, headline,
// source line, story, embedded game card and highlight, Categories follow rows, Related news) and the filter sheet.
import { html, nothing, key } from '../../core/html.js';
import { logo, logoOnTeam } from './util.js';
import { glyph } from './glyphs.js';
import { followButton } from './chrome.js';
import { matchRow, leagueMark } from './games.js';
import { secTitle } from './blocks.js';
import { avatar } from './avatar.js';
import { teamStyle } from '../../ui/color.js';

const hide = (e) => { e.currentTarget.hidden = true; };
const img = (src, cls) => (src ? html`<img class=${cls} src=${src} alt="" loading="lazy" decoding="async" @error=${hide}>` : html`<span class=${cls + ' is-none'}></span>`);

/** sourceLine({source, logo, when}): "ESPN - 8 hours ago" with the source's small mark. */
export const sourceLine = ({ source, mark = null, when }) => html`<span class="src">${mark ? html`<img class="src-m" src=${mark} alt="" @error=${hide}>` : nothing}<span>${source}${when ? ' - ' + when : ''}</span></span>`;

/** trending(): the Trending title with its pulse disc. */
export const trending = (text = 'Trending') => secTitle(text, { icon: 'trend' });

/** heroArticle({image, headline, source, mark, when, href}) */
export const heroArticle = (a) => html`<a class="na-hero" href=${a.href || null}>${img(a.image, 'na-img')}
  <span class="na-hl">${a.headline}</span>${sourceLine(a)}</a>`;

/** listArticle({image, team, headline, source, mark, when, href}): image left, headline right, source line at the bottom.
    No picture (minor 13): the story's team logo on a soft tint of its colour, as FotMob; with no team either, a text-only
    row (never a grey box). */
const thumb = (a) => (a.image ? img(a.image, 'na-thumb') : a.team && a.team.logo
  ? html`<span class="na-thumb na-tint tc" style=${teamStyle(a.team)} aria-hidden="true">${logo(a.team, 'list')}</span>` : nothing);
export const listArticle = (a) => html`<a class=${'na-row' + (a.image || (a.team && a.team.logo) ? '' : ' is-text')} href=${a.href || null}>${thumb(a)}
  <span class="na-txt"><span class="na-rhl">${a.headline}</span>${sourceLine(a)}</span></a>`;

/** gameEmbed({game, kicker, label, href}): the article's game card ("Today", league label, match row). */
export const gameEmbed = ({ game, day, label, href = null }) => html`<div class="card ge"><div class="ge-h"><span>${day}</span>${label ? html`<span class="ge-k">${label}</span>` : nothing}</div>
  ${matchRow(game, { href })}</div>`;

/** clipEmbed({image, title, duration, href}): a highlight card, title over the picture, duration bottom right. */
export const clipEmbed = ({ image, title, duration = null, href = null, onClick = null }) => {
  const body = html`${img(image, 'ce-img')}<span class="ce-t">${title}</span>${glyph('play', { cls: 'gly ce-play' })}${duration ? html`<span class="ce-d">${duration}</span>` : nothing}`;
  return onClick ? html`<button type="button" class="ce" aria-label=${'Play ' + title} @click=${onClick}>${body}</button>` : html`<a class="ce" href=${href}>${body}</a>`;
};

/** categoryRow({team, label, following, onToggle}) */
export const categoryRow = ({ team = null, player = null, leagueMark = null, label, following = false, onToggle = null, href = null }) => html`<div class="cat">${player ? avatar(player, team, 's') : leagueMark ? html`<span class="logo logo--row">${glyph(leagueMark)}</span>` : logo(team, 'row')}${href ? html`<a class="cat-t" href=${href}>${label}</a>` : html`<span class="cat-t">${label}</span>`}
  ${onToggle ? followButton({ following, onToggle, name: label, kind: 'cat' }) : nothing}</div>`;

/** matchupTop({away, home}): the header of a game story with no photo of its own (round 5, item 4). The two team
    colours meet on a diagonal; each logo stands whole in the middle of its half, sized to stay sharp (ESPN's 500 px art),
    with the team's name under it. Each side: {logo, name, color, altColor}. */
const vsSide = (t, side) => html`<div class=${'art-vs-h art-vs-h--' + side + ' tc'} style=${teamStyle(t)}>
  <span class="art-vs-s">${t.logo ? html`<img class="art-vs-lg" src=${logoOnTeam(t)} alt="" width="112" height="112" decoding="async" @error=${hide}>` : nothing}<span class="art-vs-n">${t.name}</span></span></div>`;
export const matchupTop = (m) => html`<div class="art-img art-vs" role="img" aria-label=${m.away.name + ' and ' + m.home.name}>${vsSide(m.away, 'a')}${vsSide(m.home, 'b')}<span class="art-vs-seam" aria-hidden="true"></span></div>`;

/** articlePage({image, matchup, headline, source, mark, when, body:[paragraph], game, clip, categories, related}) */
export function articlePage(a) {
  return html`<article class="art">
    <div class="art-top">${a.matchup ? matchupTop(a.matchup) : img(a.image, 'art-img')}
      <div class="art-nav">${a.onBack ? html`<button class="ib" type="button" aria-label="Back" @click=${a.onBack}>${glyph('back')}</button>` : html`<a class="ib" href=${a.back || '#news'} aria-label="Back">${glyph('back')}</a>`}<button class="ib" type="button" aria-label="Share" @click=${a.onShare || null}>${glyph('share')}</button></div></div>
    <div class="art-b">
      <h1 class="art-hl">${a.headline}</h1>
      <p class="art-src">${a.mark ? html`<img class="src-ml" src=${a.mark} alt="" @error=${hide}>` : nothing}<span>${a.source}${a.when ? ' - ' + a.when : ''}</span></p>
      ${a.body.slice(0, 1).map((p) => html`<p class="art-p">${p}</p>`)}
      ${a.game ? gameEmbed(a.game) : nothing}
      ${a.clip ? clipEmbed(a.clip) : nothing}
      ${a.body.slice(1).map((p) => html`<p class="art-p">${p}</p>`)}
      ${a.loading ? html`<div class="art-load" role="status" aria-label="Loading the story"><i class="sk-b"></i><i class="sk-b"></i><i class="sk-b sk-w2"></i></div>` : nothing}
      ${a.readMore ? html`<a class="art-more" href=${a.readMore} target="_blank" rel="noopener">Read on ESPN${glyph('chevronRight', { cls: 'gly gly--s' })}</a>` : nothing}
      ${a.categories && a.categories.length ? html`<h2 class="art-h2">Categories</h2><div class="cats">${a.categories.map(categoryRow)}</div>` : nothing}
      ${a.related && a.related.length ? html`<h2 class="art-h2">Related news</h2><div class="rel na-list">${a.related.map(listArticle)}</div>` : nothing}
    </div></article>`;
}

/** filterSheet({items:[{team, label, on}], onToggle, onDone, note}): FotMob's For you filter. */
export function filterSheet({ items, onToggle = null, onDone = null }) {
  return html`<div class="sheet" role="dialog" aria-modal="true" aria-label="Filter">
    <span class="sheet-grab" aria-hidden="true"></span>
    <div class="sheet-h"><button type="button" class="sheet-done" @click=${onDone}>Done</button><h2 class="sheet-t">Filter</h2><span></span></div>
    <p class="sheet-note">Filter the news in <b>For you</b>. Sorting follows the order of <a href="#settings/follows">your follows</a>.</p>
    <ul class="sheet-l">${items.map((i, n) => html`<li><button type="button" class="chk" role="checkbox" aria-checked=${i.on ? 'true' : 'false'} @click=${onToggle ? () => onToggle(n) : null}>
      ${i.on ? glyph('check', { cls: 'gly chk-on' }) : html`<span class="chk-off" aria-hidden="true"></span>`}${i.player ? avatar(i.player, i.team, 's') : logo(i.team, 'row')}<span class="chk-t">${i.label}</span></button></li>`)}</ul>
    ${items.length ? nothing : html`<p class="empty">Follow teams and players to filter For you</p>`}
  </div>`;
}

/** injuryRow({player, team, name, status, severe, note, when, href}): FotMob's compact report row inside a card. */
/* lead: a team ({logo}) or a league ({league}) drawn on a soft disc where a player's photo would be */
const lead = (l) => html`<span class="ir-lg">${l.logo ? logo(l, 'list') : leagueMark(l.league, 'list')}</span>`;
export const injuryRow = (i) => html`<a class="ir" href=${i.href || null}>${i.lead ? lead(i.lead) : avatar(i.player, i.team, 'm')}
  <span class="ir-b"><span class="ir-top"><span class="ir-n">${i.name}</span>${i.when ? html`<span class="ir-w">${i.when}</span>` : nothing}</span>
    <span class="ir-meta">${i.team && (i.player || !i.lead) ? html`${logo(i.team, 'flag')}<span class="ir-tm">${i.team.short || i.team.name || i.team.label}</span>` : nothing}${i.status ? html`<span class=${'ir-st' + (i.severe ? ' is-out' : '')}>${i.status}</span>` : nothing}</span>
    ${i.note ? html`<span class="ir-note">${i.note}</span>` : nothing}</span></a>`;

/** recruitCard({first, last, when, rank, to, flip, photo, href}): FotMob's Top transfers card for a commitment:
    name on two lines, date top right, rank chip, arrow and the school's logo, the recruit's photo bottom right. */
export const recruitCard = (c) => html`<a class="tr" href=${c.href || null} aria-label=${c.first + ' ' + c.last + (c.flip ? ' flips to ' : ' commits to ') + c.school}>
  <span class="tr-top"><span class="tr-n"><span>${c.first}</span><span class="tr-last">${c.last}</span></span>${c.when ? html`<span class="tr-w">${c.when}</span>` : nothing}</span>
  <span class="tr-move"><span class="tr-rank">${[c.rank, c.flip ? 'Flip' : null].filter(Boolean).join(' · ') || c.classText}</span><span class="tr-arrow" aria-hidden="true">${glyph('chevronRight', { cls: 'gly' })}</span>${logo(c.to, 'head')}</span>
  <span class="tr-cap">${c.school}</span>
  ${c.photo ? html`<img class="tr-ph" src=${c.photo} alt="" loading="lazy" decoding="async" @error=${hide}>` : nothing}</a>`;
