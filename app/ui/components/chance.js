// Win chance: one bar split in the two team colours, both percentages labelled. No gauge. The 2 px gap is each
// segment's 1 px stroke in the surface colour (components.css), so no length needs an inline style.
import { html } from '../../core/html.js';
import { gameColors, sideStyle } from '../../ui/color.js';
import { pct } from './util.js';

/** winChance({home, away, chance:{homePct, awayPct, live}, colors}) */
export function winChance({ home, away, chance, colors = null }) {
  const c = colors || gameColors(home, away);
  const a = Math.round(chance.awayPct), h = Math.round(chance.homePct);
  const label = `Win chance${chance.live ? ', live' : ''}: ${away.short} ${a} percent, ${home.short} ${h} percent`;
  return html`<figure class="wc" role="img" aria-label=${label}>
    <figcaption class="wc-row">
      <span class=${'wc-side' + (a >= h ? ' is-fav' : '')}><span class="wc-team">${away.abbr || away.short}</span> <span class="wc-pct">${pct(a)}</span></span>
      <span class="wc-title">Win chance</span>
      <span class=${'wc-side wc-side--h' + (h > a ? ' is-fav' : '')}><span class="wc-pct">${pct(h)}</span> <span class="wc-team">${home.abbr || home.short}</span></span>
    </figcaption>
    <svg class="wc-bar" aria-hidden="true" width="100%">
      <rect class="wc-a tc" style=${sideStyle(c, 'away')} x="0" y="0" height="100%" width=${a + '%'} rx="4"></rect>
      <rect class="wc-h tc" style=${sideStyle(c, 'home')} x=${a + '%'} y="0" height="100%" width=${h + '%'} rx="4"></rect>
    </svg>
  </figure>`;
}
