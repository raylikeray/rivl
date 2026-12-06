// News, FotMob's: Trending title, hero article, list article, the article page (full-bleed photo, headline,
// source line, story, embedded game card and highlight, Categories follow rows, Related news) and the filter sheet.
import { html, nothing } from '../../core/html.js';
import { logo } from './util.js';
import { glyph } from './glyphs.js';
import { followButton } from './chrome.js';
import { matchRow } from './games.js';
import { secTitle } from './blocks.js';

const hide = (e) => { e.currentTarget.hidden = true; };
const img = (src, cls) => (src ? html`<img class=${cls} src=${src} alt="" loading="lazy" decoding="async" @error=${hide}>` : html`<span class=${cls + ' is-none'}></span>`);

/** sourceLine({source, logo, when}): "ESPN - 8 hours ago" with the source's small mark. */
export const sourceLine = ({ source, mark = null, when }) => html`<span class="src">${mark ? html`<img class="src-m" src=${mark} alt="" @error=${hide}>` : nothing}<span>${source}${when ? ' - ' + when : ''}</span></span>`;

/** trending(): the Trending title with its pulse disc. */
export const trending = (text = 'Trending') => secTitle(text, { icon: 'trend' });

/** heroArticle({image, headline, source, mark, when, href}) */
export const heroArticle = (a) => html`<a class="na-hero" href=${a.href || null}>${img(a.image, 'na-img')}
  <span class="na-hl">${a.headline}</span>${sourceLine(a)}</a>`;

/** listArticle({image, headline, source, mark, when, href}): image left, headline right, source line at the bottom. */
export const listArticle = (a) => html`<a class="na-row" href=${a.href || null}>${img(a.image, 'na-thumb')}
  <span class="na-txt"><span class="na-rhl">${a.headline}</span>${sourceLine(a)}</span></a>`;

/** gameEmbed({game, kicker, label, href}): the article's game card ("Today", league label, match row). */
export const gameEmbed = ({ game, day, label, href = null }) => html`<div class="card ge"><div class="ge-h"><span>${day}</span>${label ? html`<span class="ge-k">${label}</span>` : nothing}</div>
  ${matchRow(game, { href })}</div>`;

/** clipEmbed({image, title, duration, href}): a highlight card, title over the picture, duration bottom right. */
export const clipEmbed = ({ image, title, duration = null, href = null }) => html`<a class="ce" href=${href}>${img(image, 'ce-img')}
  <span class="ce-t">${title}</span>${glyph('play', { cls: 'gly ce-play' })}${duration ? html`<span class="ce-d">${duration}</span>` : nothing}</a>`;

/** categoryRow({team, label, following, onToggle}) */
export const categoryRow = ({ team = null, label, following = false, onToggle = null }) => html`<div class="cat">${logo(team, 'row')}<span class="cat-t">${label}</span>
  ${followButton({ following, onToggle, name: label, kind: 'cat' })}</div>`;

/** articlePage({image, headline, source, mark, when, body:[paragraph], game, clip, categories, related}) */
export function articlePage(a) {
  return html`<article class="art">
    <div class="art-top">${img(a.image, 'art-img')}
      <div class="art-nav"><a class="ib" href=${a.back || '#news'} aria-label="Back">${glyph('back')}</a><button class="ib" type="button" aria-label="Share">${glyph('share')}</button></div></div>
    <div class="art-b">
      <h1 class="art-hl">${a.headline}</h1>
      <p class="art-src">${a.mark ? html`<img class="src-ml" src=${a.mark} alt="" @error=${hide}>` : nothing}<span>${a.source}${a.when ? ' - ' + a.when : ''}</span></p>
      ${a.body.slice(0, 1).map((p) => html`<p class="art-p">${p}</p>`)}
      ${a.game ? gameEmbed(a.game) : nothing}
      ${a.clip ? clipEmbed(a.clip) : nothing}
      ${a.body.slice(1).map((p) => html`<p class="art-p">${p}</p>`)}
      ${a.categories && a.categories.length ? html`<h2 class="art-h2">Categories</h2><div class="cats">${a.categories.map(categoryRow)}</div>` : nothing}
      ${a.related && a.related.length ? html`<h2 class="art-h2">Related news</h2><div class="rel">${a.related.map(listArticle)}</div>` : nothing}
    </div></article>`;
}

/** filterSheet({items:[{team, label, on}], onToggle, onDone, note}): FotMob's For you filter. */
export function filterSheet({ items, onToggle = null, onDone = null }) {
  return html`<div class="sheet" role="dialog" aria-label="Filter">
    <span class="sheet-grab" aria-hidden="true"></span>
    <div class="sheet-h"><button type="button" class="sheet-done" @click=${onDone}>Done</button><h2 class="sheet-t">Filter</h2><span></span></div>
    <p class="sheet-note">Filter the news in <b>For you</b>. Sorting follows the order of <a href="#settings/follows">your follows</a>.</p>
    <ul class="sheet-l">${items.map((i, n) => html`<li><button type="button" class="chk" role="checkbox" aria-checked=${i.on ? 'true' : 'false'} @click=${onToggle ? () => onToggle(n) : null}>
      ${i.on ? glyph('check', { cls: 'gly chk-on' }) : html`<span class="chk-off" aria-hidden="true"></span>`}${logo(i.team, 'row')}<span class="chk-t">${i.label}</span></button></li>`)}</ul>
  </div>`;
}
