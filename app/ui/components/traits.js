// Player traits (round 4): the hexagon. One outer edge, one middle ring, six spokes, no dots; the player's shape is a
// solid fill in the team's chart colour with a firmer outline. Six areas with their percentiles around it, green from 80
// and red under 20. A "?" opens the explainer. Geometry is the approved mockup's (a 378 by 300 box, radius 92), in SVG
// attributes; colour comes through CSS.
import { html, svg, nothing } from '../../core/html.js';
import { teamStyle, teamColors } from '../../ui/color.js';

const ORDER = ['scoring', 'shooting', 'playmaking', 'rebounding', 'defense', 'security'];
const W = 378, H = 300, CX = 189, CY = 150, R = 92;
const pt = (i, r) => [CX + r * Math.sin((Math.PI / 3) * i + Math.PI / 6), CY - r * Math.cos((Math.PI / 3) * i + Math.PI / 6)];
const ring = (k) => [0, 1, 2, 3, 4, 5].map((i) => pt(i, R * k).map((v) => v.toFixed(1)).join(',')).join(' ');

/** traitsChart(areas:[{label, percentile}]): six areas, clockwise from the top right. */
export function traitsChart(areas) {
  const shape = areas.map((a, i) => pt(i, (R * Math.max(a.percentile, 8)) / 100).map((v) => v.toFixed(1)).join(',')).join(' ');
  return html`<svg class="trc-svg" viewBox=${`0 0 ${W} ${H}`} role="img" aria-label=${areas.map((a) => `${a.label} ${a.percentile} percent`).join(', ')}>
    <polygon class="trc-edge" points=${ring(1)}></polygon>
    <polygon class="trc-grid" points=${ring(0.5)}></polygon>
    ${[0, 1, 2, 3, 4, 5].map((i) => { const [x, y] = pt(i, R); return svg`<line class="trc-grid" x1=${CX} y1=${CY} x2=${x.toFixed(1)} y2=${y.toFixed(1)}></line>`; })}
    <polygon class="trc-shape" points=${shape}></polygon>
    ${areas.map((a, i) => {
      let [x, y] = pt(i, R + 14); const anchor = i < 3 ? 'start' : 'end';
      if (i === 0 || i === 5) y -= 10;
      if (i === 2 || i === 3) y += 6;
      return svg`<text class="trc-l" x=${x.toFixed(1)} y=${y.toFixed(1)} text-anchor=${anchor}>${a.label}</text>
        <text class=${'trc-p' + (a.tone ? ' is-' + a.tone : '')} x=${x.toFixed(1)} y=${(y + 18).toFixed(1)} text-anchor=${anchor}>${a.percentile}%</text>`;
    })}
  </svg>`;
}

/** traitsCard({traits, team, open, onToggle}): the Profile card. traits: models/player.js traits(). */
export function traitsCard({ traits: t, team = null, open = false, onToggle = null }) {
  if (!t) return nothing;
  const best = t.areas.slice().sort((a, b) => b.percentile - a.percentile)[0];
  return html`<section class=${'card trc tc' + (teamColors(team) ? '' : ' is-noteam')} style=${teamStyle(team)} aria-label=${'Player traits, ' + t.groupText.charAt(0).toLowerCase() + t.groupText.slice(1)}>
    <div class="trc-h"><h2 class="card-t">Player traits</h2>
      <button type="button" class="trc-q" aria-expanded=${open ? 'true' : 'false'} aria-label="How to read player traits" @click=${onToggle}><span aria-hidden="true">?</span></button></div>
    <p class="trc-n">${t.groupText}</p>
    <div class="trc-c">${traitsChart(t.areas)}</div>
    ${open ? html`<div class="trc-tip"><p class="trc-tt">How to read this</p>
      <p>Each number is a percentile. ${best.percentile}% in ${best.label} means better than ${best.percentile} of every 100 ${t.groupWord}. A bigger shape is a better all around player. Ball security is low when a player turns it over a lot.</p>
      <dl class="trc-dl">${ORDER.map((k) => t.areas.find((x) => x.key === k)).filter(Boolean).map((a) => html`<div><dt>${a.label}</dt><dd>${a.statText}</dd></div>`)}</dl>
      <p>${t.count} ${t.groupWord} are compared${t.qualifierText ? ': ' + t.qualifierText.charAt(0).toLowerCase() + t.qualifierText.slice(1) : ''}.</p>
      <p>These are not the RIVL rating's traits (Stats tab). The rating blends more stats and last season, so its numbers can differ.</p></div>` : nothing}
  </section>`;
}
