// Player traits (round 5): FotMob's chart, copied. The hexagon stands on a point and is split into six sectors, one per
// area. Each sector is its own filled shape that reaches from the centre as far as its percentile (98% fills the slice
// to the outer edge, 10% is a sliver at the centre). The fill is the team's chart colour: solid for strong areas, a
// pale tint of the same colour for weak ones. Thin seams in the card's colour part the sectors; a light grey grid (the
// outer edge and two rings at one and two thirds, with the six spokes) sits behind. No dots. Each label stands outside
// its sector with the percentile in grey under it. Title, then "Stats compared to other guards" with a small "?"
// (opens the explainer), then a hairline. Geometry in SVG attributes (a 378 by 280 box, radius 92, measured from the
// FotMob frames); colour comes through CSS.
import { html, svg, nothing } from '../../core/html.js';
import { teamStyle, teamColors } from '../../ui/color.js';

const ORDER = ['scoring', 'shooting', 'playmaking', 'rebounding', 'defense', 'security'];
const W = 378, H = 280, CX = 189, CY = 140, R = 92;
const f = (v) => v.toFixed(1);
/* corner i of the hexagon, clockwise from the top; sector i lies between corners i and i + 1 */
const pt = (i, r) => [CX + r * Math.sin((Math.PI / 3) * i), CY - r * Math.cos((Math.PI / 3) * i)];
const ring = (k) => [0, 1, 2, 3, 4, 5].map((i) => pt(i, R * k).map(f).join(',')).join(' ');
/* where each label stands (x from the centre, y of the label's baseline from the centre, anchor), clockwise from the top right */
const SPOT = [[58, -115, 'start'], [99, -14, 'start'], [58, 104, 'start'], [-58, 104, 'end'], [-99, -14, 'end'], [-58, -115, 'end']];
/* solid from 85, else a tint that follows the percentile, never fainter than a fifth */
const tint = (p) => (p >= 85 ? 1 : Math.max(0.2, p / 100));

/** traitsChart(areas:[{label, percentile}]): six sectors, clockwise from the top right. */
export function traitsChart(areas) {
  return html`<svg class="trc-svg" viewBox=${`0 0 ${W} ${H}`} role="img" aria-label=${areas.map((a) => `${a.label} ${a.percentile} percent`).join(', ')}>
    <polygon class="trc-grid" points=${ring(1)}></polygon>
    <polygon class="trc-grid" points=${ring(2 / 3)}></polygon>
    <polygon class="trc-grid" points=${ring(1 / 3)}></polygon>
    ${[0, 1, 2, 3, 4, 5].map((i) => { const [x, y] = pt(i, R); return svg`<line class="trc-grid" x1=${CX} y1=${CY} x2=${f(x)} y2=${f(y)}></line>`; })}
    ${areas.map((a, i) => { const r = (R * Math.max(4, Math.min(100, a.percentile))) / 100; const p1 = pt(i, r), p2 = pt(i + 1, r);
      return svg`<polygon class="trc-sec" fill-opacity=${tint(a.percentile).toFixed(2)} points=${`${CX},${CY} ${f(p1[0])},${f(p1[1])} ${f(p2[0])},${f(p2[1])}`}></polygon>`; })}
    ${areas.map((a, i) => { const r = (R * Math.max(4, Math.min(100, Math.max(a.percentile, areas[(i + 5) % 6].percentile)))) / 100; const [x, y] = pt(i, r);
      return svg`<line class="trc-seam" x1=${CX} y1=${CY} x2=${f(x)} y2=${f(y)}></line>`; })}
    ${areas.map((a, i) => { const [dx, dy, anchor] = SPOT[i]; const x = CX + dx, y = CY + dy;
      return svg`<text class="trc-l" x=${x} y=${y} text-anchor=${anchor}>${a.label}</text>
        <text class="trc-p" x=${x} y=${y + 19} text-anchor=${anchor}>${a.percentile}%</text>`; })}
  </svg>`;
}

/** traitsCard({traits, team, open, onToggle}): the Profile card. traits: models/player.js traits(). */
export function traitsCard({ traits: t, team = null, open = false, onToggle = null, rating = null }) {
  /* round 7 (Ray, Dec 6: a rating and traits side by side confused): one card. The RIVL rating heads it, the traits
     chart under it shows what the rating is made of in this season's numbers; with no chart (college) the rating stands alone */
  const r = rating && rating.overallText ? rating : null;
  const rateHead = r ? html`<div class="trc-h trc-h--r"><h2 class="card-t">RIVL rating</h2><span class="badge badge--player trc-rt" aria-label=${'RIVL rating ' + r.overallText + (r.scale ? ', scale ' + r.scale : '')}>${r.overallText}</span></div>` : nothing;
  if (!t) {
    if (!r) return nothing;
    return html`<section class="card trc trc--r" aria-label="RIVL rating">${rateHead}
      ${r.summary ? html`<p class="trc-n"><span>${r.summary}</span></p>` : nothing}
      <p class="trc-n"><span>One number${r.scale ? ' from ' + r.scale : ''}, built from the box score. It blends this season with last season.</span></p></section>`;
  }
  const best = t.areas.slice().sort((a, b) => b.percentile - a.percentile)[0];
  return html`<section class=${'card trc tc' + (teamColors(team) ? '' : ' is-noteam')} style=${teamStyle(team)} aria-label=${(r ? 'RIVL rating and player traits, ' : 'Player traits, ') + t.groupText.charAt(0).toLowerCase() + t.groupText.slice(1)}>
    ${r ? rateHead : html`<div class="trc-h"><h2 class="card-t">Player traits</h2></div>`}
    <p class="trc-n"><span>${r ? 'What it is made of: stats compared to other ' : 'Stats compared to other '}${t.groupWord}</span>
      <button type="button" class="trc-q" aria-expanded=${open ? 'true' : 'false'} aria-label="How to read player traits" @click=${onToggle}><span aria-hidden="true">?</span></button></p>
    <div class="trc-c">${traitsChart(t.areas)}</div>
    ${open ? html`<div class="trc-tip"><p class="trc-tt">How to read this</p>
      <p>Each number is a percentile. ${best.percentile}% in ${best.label} means better than ${best.percentile} of every 100 ${t.groupWord}. A sector that reaches the outer edge is among the best; a small pale one is a weak area. Ball security is low when a player turns it over a lot.</p>
      <dl class="trc-dl">${ORDER.map((k) => t.areas.find((x) => x.key === k)).filter(Boolean).map((a) => html`<div><dt>${a.label}</dt><dd>${a.statText}</dd></div>`)}</dl>
      <p>${t.groupText}. ${t.count} ${t.groupWord} are compared${t.qualifierText ? ': ' + t.qualifierText.charAt(0).toLowerCase() + t.qualifierText.slice(1) : ''}.</p>
      ${r ? html`<p>The RIVL rating is one number${r.scale ? ' from ' + r.scale : ''} built from the box score; it also counts last season, so a strong chart and a lower rating can go together early in a season.</p>` : nothing}</div>` : nothing}
  </section>`;
}
