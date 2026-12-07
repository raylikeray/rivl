/* Season Shotmap (round 5, stream W): Sofascore's shot map, one component for the player page, the game page's Shots tab
   and the compare screen.

   heatCourt(shots, {mode, label}): the sand half court (hoop at the top) with the shots as a smooth heat map: every shot a
     soft spot coloured by how many shots sit near it (yellow, orange, red), blurred together. One circle per shot.
   zoneCourt({lk, shots, league, values, onValues}): the dark blue half court in Sofascore's nine zones, each labelled with
     the player's value there (percent, made/attempts or share of attempts: the three icons at the left, or a tap on the
     court, swap them), filled by how the percent compares with the league's in that zone (brighter blue: better), with
     the legend bar at the right.
   shotmapBody({...}): the Made / Total / Missed pills, the heat court, the zone court, the caption and the green tip.
   Colours: tokens --shm-* and --shz-* (sampled from Ray's Sofascore video, see tokens.css). */
import { html, svg, nothing } from '../../core/html.js';
import { RIM_Y, arcOf, zoneView, heat, valueText } from '../../models/shotmap.js';

let uid = 0;
const MODES = [{ key: 'made', label: 'Made' }, { key: 'total', label: 'Total' }, { key: 'missed', label: 'Missed' }];
export const filterShots = (shots, mode) => (shots || []).filter((p) => (mode === 'made' ? p.made : mode === 'missed' ? !p.made : true));

/* the court's lines in feet from the baseline: the lane, the free throw circle, the restricted arc, the three point line,
   the half court circle, the backboard and the rim */
function lines(lk) {
  const [R, corner] = arcOf(lk); const c = 25 - corner; const bY = RIM_Y + Math.sqrt(R * R - corner * corner);
  return svg`<g class="shm-ln"><rect x="17" y="0" width="16" height="19"></rect><circle cx="25" cy="19" r="6"></circle>
    <path d=${`M${c} 0V${bY}A${R} ${R} 0 0 0 ${50 - c} ${bY}V0`}></path><path d="M21 5.25A4 4 0 0 0 29 5.25"></path>
    <path d="M19 47A6 6 0 0 1 31 47"></path></g>
    <g class="shm-hoop"><line class="shc-board" x1="22" x2="28" y1="4" y2="4"></line><circle class="shc-rim" cx="25" cy=${RIM_Y} r="0.75"></circle></g>`;
}

/** heatCourt(shots, {mode, label, lk}): the heat map court. shots in ESPN's frame ({x, y, made}). */
export function heatCourt(shots, { mode = 'total', label = 'Shots', lk = 'nba' } = {}) {
  const pts = filterShots(shots, mode);
  const id = 'shmb' + (++uid);
  const spots = heat(pts);
  return html`<figure class="shm-c" aria-label=${label + ': ' + pts.length + (pts.length === 1 ? ' shot' : ' shots')}>
    <svg class="shm-svg shc-svg" viewBox="0 0 50 47" role="img" aria-hidden="true">
      <defs><filter id=${id} x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="0.9"></feGaussianBlur></filter>
        <clipPath id=${id + 'c'}><rect x="0" y="0" width="50" height="47"></rect></clipPath></defs>
      <rect class="shm-floor" x="0" y="0" width="50" height="47"></rect>
      <g class="shm-heat" filter=${'url(#' + id + ')'} clip-path=${'url(#' + id + 'c)'}>${spots.map((p) => svg`<circle class=${'shm-h' + p.level} cx=${p.x} cy=${p.Y} r="2.2"></circle>`)}</g>
      ${lines(lk)}<rect class="shm-edge" x="0" y="0" width="50" height="47"></rect>
    </svg></figure>`;
}

/* the nine zones as paths in court feet */
function zonePaths(lk) {
  const [R, corner] = arcOf(lk); const c = 25 - corner;
  const at = (x) => RIM_Y + Math.sqrt(Math.max(0, R * R - (x - 25) * (x - 25)));
  const bY = at(c); const x19 = 25 - Math.sqrt(R * R - (19 - RIM_Y) * (19 - RIM_Y));
  const arc = (x0, x1, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const x = x0 + ((x1 - x0) * i) / n; return 'L' + x.toFixed(2) + ' ' + at(x).toFixed(2); }).join('');
  const t1 = 50 / 3, t2 = 100 / 3;
  const P = {
    cornerL: `M0 0H${c}V${bY}H0Z`,
    baseL: `M${c} 0H${t1}V19H${x19}${arc(x19, c)}Z`,
    paint: `M${t1} 0H${t2}V19H${t1}Z`,
    top: `M${x19} 19${arc(x19, 50 - x19, 24)}Z`,
    wingL: `M0 ${bY}H${c}${arc(c, t1)}V47H0Z`,
    top3: `M${t1} ${at(t1)}${arc(t1, t2)}V47H${t1}Z`,
  };
  const flip = (d) => d.replace(/([MLH])([\d.]+)/g, (s, k, v) => k + (50 - +v).toFixed(2));
  P.cornerR = flip(P.cornerL); P.baseR = flip(P.baseL); P.wingR = flip(P.wingL);
  return P;
}
/* where Sofascore puts each label: [x, y, anchor] in court feet */
const LABEL = { cornerL: [0.8, 5.6, 'start'], baseL: [9.7, 11.6, 'middle'], paint: [25, 11.6, 'middle'], baseR: [40.3, 11.6, 'middle'], cornerR: [49.2, 5.6, 'end'],
  top: [25, 27.2, 'middle'], wingL: [8.3, 42.6, 'middle'], top3: [25, 42.6, 'middle'], wingR: [41.7, 42.6, 'middle'] };
/* the zone court's viewBox is in CSS pixels at its full width (252 = 50 feet), so its labels take the type tokens */
const K = 5.04;
const VALUES = [{ key: 'pct', label: 'Field goal percent' }, { key: 'made', label: 'Made and attempts' }, { key: 'freq', label: 'Share of shots' }];
const ICON = { pct: 'M7 17 17 7M8 7.5a1.5 1.5 0 1 0 0 .01M16 16.5a1.5 1.5 0 1 0 0 .01', made: 'M6 6.5h5M8.5 4v5M7 18 17 6M13 16.5h5',
  freq: 'M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16ZM12 4v16M4 12h16M6.5 6.5c2.5 2 2.5 9 0 11M17.5 6.5c-2.5 2-2.5 9 0 11' };

/** zoneCourt({lk, shots, league, values, onValues, label}) */
export function zoneCourt({ lk = 'nba', shots, league = null, values = 'pct', onValues = null, label = 'Shooting by zone' }) {
  const zs = zoneView(lk, shots, league);
  const P = zonePaths(lk);
  const next = () => { if (onValues) onValues(VALUES[(VALUES.findIndex((v) => v.key === values) + 1) % VALUES.length].key); };
  const desc = label + ': ' + zs.map((z) => z.name + ' ' + valueText(z, values)).join(', ');
  return html`<div class="shz" data-values=${values}>
    <div class="shz-ic" role="radiogroup" aria-label="Zone values">${VALUES.map((v) => html`<button type="button" role="radio" class="shz-b" aria-label=${v.label}
      aria-checked=${v.key === values ? 'true' : 'false'} @click=${() => onValues && onValues(v.key)}><svg class="shz-g" viewBox="0 0 24 24" aria-hidden="true"><path d=${ICON[v.key]}></path></svg></button>`)}</div>
    <button type="button" class="shz-court" aria-label=${desc + '. Tap to swap values'} @click=${next}>
      <svg class="shz-svg" viewBox=${'0 0 ' + 50 * K + ' ' + 47 * K} aria-hidden="true">
        <g transform=${'scale(' + K + ')'}>${zs.map((z) => svg`<path class=${'shz-z shz-' + z.step} data-zone=${z.zone} d=${P[z.zone]}></path>`)}
        <g class="shz-ln"><circle cx="25" cy="19" r="6"></circle><line x1="22" x2="28" y1="4" y2="4"></line><circle cx="25" cy=${RIM_Y} r="0.75"></circle></g></g>
        ${zs.map((z) => { const [x, y, a] = LABEL[z.zone]; return svg`<text class="shz-t" x=${x * K} y=${y * K} text-anchor=${a} dominant-baseline="middle">${valueText(z, values)}</text>`; })}
      </svg></button>
    <div class="shz-key" role="img" aria-label="Brighter blue: better than the league average"><span class="shz-k shz-6"></span><span class="shz-k shz-5"></span><span class="shz-k shz-4"></span><span class="shz-k shz-3"></span><span class="shz-k shz-2"></span><span class="shz-k shz-1"></span></div>
  </div>`;
}

/** shotmapBody({lk, shots, mode, onMode, values, onValues, league, label, note, foot, pills}): the whole Shotmap card body.
    note: a quiet line under the zone court ("From 18 games"); foot: anything the caller adds under the heat court. */
export function shotmapBody({ lk = 'nba', shots, mode = 'total', onMode, values = 'pct', onValues, league = null, label = 'Shots', note = null, foot = nothing, pills = nothing }) {
  const neutral = !league || !league.enough;
  return html`<div class="shm shc">
    ${pills}
    <div class="shm-modes spl" role="tablist" aria-label="Shots shown">${MODES.map((i) => html`<button type="button" role="tab" class="pill spl-i" aria-selected=${i.key === mode ? 'true' : 'false'} @click=${() => onMode && onMode(i.key)}>${i.label}</button>`)}</div>
    <div class="shm-one">${heatCourt(shots, { mode, label, lk })}</div>
    ${foot}
    <div class="shm-div"></div>
    ${zoneCourt({ lk, shots, league, values, onValues, label })}
    <p class="shm-cap">The colors represent the players shooting average compared to the league average by each area.</p>
    ${neutral ? html`<p class="shm-note" data-neutral>Not enough games loaded for league averages yet${league ? ' (' + league.shots + ' shots from ' + league.games + (league.games === 1 ? ' game' : ' games') + ')' : ''}, so the zones are not shaded.</p>` : nothing}
    <p class="shm-tip">Tap image or icons to swap values</p>
    ${note ? html`<p class="shm-note" data-from>${note}</p>` : nothing}
  </div>`;
}
