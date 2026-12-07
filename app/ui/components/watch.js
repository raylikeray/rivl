// Watch: the full-screen highlight pager (one clip a screen, swipe up and down) and the clip viewer an article opens
// for its highlights (progress bars, tap left and right, swipe down to close). The <video> elements are not
// drawn here: screens/watch.js moves its two players into the empty .wv-slot of the clip on screen.
import { html, nothing, key } from '../../core/html.js';
import { logo } from './util.js';
import { avatar } from './avatar.js';
import { leaguePills } from './chrome.js';

const LINE = {
  close: 'M6 6l12 12M18 6 6 18',
  soundOn: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4ZM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11',
  soundOff: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4ZM16 9.5l5 5M21 9.5l-5 5',
  game: 'M12 3.3a8.7 8.7 0 1 0 0 17.4 8.7 8.7 0 0 0 0-17.4ZM12 3.3v17.4M3.3 12h17.4M5.9 5.9c2.3 1.6 3.5 3.7 3.5 6.1s-1.2 4.5-3.5 6.1M18.1 5.9c-2.3 1.6-3.5 3.7-3.5 6.1s1.2 4.5 3.5 6.1',
  chevron: 'M9 5l7 7-7 7',
};
const FILLED = { play: 'M8 5.5v13a.8.8 0 0 0 1.2.7l10.4-6.5a.8.8 0 0 0 0-1.4L9.2 4.8A.8.8 0 0 0 8 5.5Z' };
/** wglyph(name, cls): the few line icons Watch needs (close, sound, game, chevron) and a solid play mark. */
export const wglyph = (name, cls = 'gly') => (FILLED[name]
  ? html`<svg class=${cls} viewBox="0 0 24 24" aria-hidden="true"><path d=${FILLED[name]}></path></svg>`
  : html`<svg class=${cls + ' gly--line'} viewBox="0 0 24 24" aria-hidden="true"><path d=${LINE[name]}></path></svg>`);

const hide = (e) => { e.currentTarget.hidden = true; };

/** watchSlide(item, {index, active, onTap}): one clip: poster, the player slot, title, team, a link to the game. A wide
    clip (wv--whole) shows whole over .wv-fill, a small canvas screens/watch.js paints with the same clip (blurred and
    darkened in CSS), so no part of the screen is black. */
export function watchSlide(it, { index, active = false, onTap = null }) {
  const team = it.team;
  return html`<article class=${'wv' + (it.upright ? ' wv--up' : ' wv--wide') + (it.fit === 'contain' ? ' wv--talk' : ' wv--cover') + (!it.upright || it.fit === 'contain' ? ' wv--whole' : '') + (active ? ' is-on' : '')} data-i=${index} aria-label=${it.title}>
    <canvas class="wv-fill" width="27" height="48" aria-hidden="true"></canvas>
    ${it.poster ? html`<img class="wv-poster" src=${it.poster} alt="" decoding="async" loading=${index < 2 ? 'eager' : 'lazy'} @error=${hide}>` : nothing}
    <div class="wv-slot"></div>
    <button class="wv-tap" type="button" aria-label="Play or pause" @click=${onTap}></button>
    <span class="wv-paused" aria-hidden="true">${wglyph('play', 'gly wv-pl')}</span>
    <div class="wv-cap">
      ${team ? html`<a class="wv-team" href=${team.href || null}>${logo(team, 'flag', { onTeam: false })}<span>${team.displayName || team.name}</span></a>` : nothing}
      <h2 class="wv-t">${it.title}</h2>
      <span class="wv-meta">${[it.leagueLabel, it.dayText, it.durationText].filter(Boolean).join(' · ')}</span>
      ${it.gameHref ? html`<a class="wv-game" href=${it.gameHref}>${wglyph('game', 'gly gly--s')}<span>Go to game</span>${wglyph('chevron', 'gly gly--s')}</a>` : nothing}
    </div>
  </article>`;
}

/** watchTop({feeds, feed, onFeed, pills, league, onLeague, muted, onMute}): the tabs, pills and sound button over the clips. */
export function watchTop({ feeds, feed, onFeed, pills, league, onLeague, muted, onMute }) {
  return html`<div class="wt">
    <div class="wt-row">
      <div class="wt-tabs" role="tablist" aria-label="Clips">${feeds.map((f) => key(f.key, html`<button type="button" role="tab" class="wt-tab" aria-selected=${f.key === feed ? 'true' : 'false'} @click=${() => onFeed(f.key)}>${f.label}</button>`))}</div>
      <button type="button" class="ib wt-snd" aria-label=${muted ? 'Turn sound on' : 'Turn sound off'} @click=${onMute}>${wglyph(muted ? 'soundOff' : 'soundOn')}</button>
    </div>
    <div class="wt-pills">${leaguePills(pills, league, onLeague)}</div>
  </div>`;
}

/** storyView({circle, index, onClose, ...}): the story viewer frame. Bars are filled by the screen with the Web Animations API. */
export function storyView({ circle, item, index, count, onClose, onPrev, onNext, onDown, onUp }) {
  const face = circle.kind === 'player' ? avatar({ photo: circle.image, name: { full: circle.label } }, null, 's')
    : circle.kind === 'team' ? html`<span class="sv-logo">${logo({ logo: circle.image }, 'list')}</span>`
    : html`<span class="sv-logo sv-lg">${circle.short || circle.label}</span>`;
  return html`<div class="sv">
    <div class="sv-stage">
      ${item.poster ? html`<img class="sv-poster" src=${item.poster} alt="" decoding="async" @error=${hide}>` : nothing}
      <div class=${'sv-slot' + (item.upright ? '' : ' is-wide')}></div>
    </div>
    <div class="sv-bars" aria-hidden="true">${Array.from({ length: count }, (_, i) => html`<i class=${'sv-bar' + (i < index ? ' is-done' : '')}><b class="sv-fill" data-bar=${i}></b></i>`)}</div>
    <div class="sv-hd">
      ${circle.href ? html`<a class="sv-who" href=${circle.href}>${face}<span class="sv-n">${circle.label}</span></a>` : html`<span class="sv-who">${face}<span class="sv-n">${circle.label}</span></span>`}
      <span class="sv-when">${item.dayText || ''}</span>
      <button type="button" class="ib sv-x" aria-label="Close" @click=${onClose}>${wglyph('close')}</button>
    </div>
    <div class="sv-zones" @pointerdown=${onDown} @pointerup=${onUp} @pointercancel=${onUp}>
      <button type="button" class="sv-prev" aria-label="Previous clip" @click=${onPrev}></button>
      <button type="button" class="sv-next" aria-label="Next clip" @click=${onNext}></button>
    </div>
    <div class="sv-cap">
      <h2 class="sv-t">${item.title}</h2>
      ${item.gameHref ? html`<a class="wv-game" href=${item.gameHref}>${wglyph('game', 'gly gly--s')}<span>Go to game</span>${wglyph('chevron', 'gly gly--s')}</a>` : nothing}
    </div>
  </div>`;
}
