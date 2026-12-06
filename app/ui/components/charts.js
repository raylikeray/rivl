// Small charts, labelled directly: last games bars, game flow, shot chart. Geometry is SVG attributes in percent
// or in a viewBox, colour comes from the team's chart colour (color.js) through CSS, so nothing needs a raw style.
import { html, svg, nothing } from '../../core/html.js';
import { teamStyle, gameColors, sideStyle } from '../../ui/color.js';
import { perGame, logo, shortName } from './util.js';

/** lastGames({games:[{value, opp, result}], average, team, label}) */
export function lastGames({ games, average = null, team, label = 'Points' }) {
  const max = Math.max(1, ...games.map((g) => g.value), average || 0) * 1.08;
  const n = games.length;
  const slot = 100 / n;
  const bw = slot * 0.62;
  const y = (v) => 100 - (100 * v) / max;
  const desc = `${label}, last ${n} games: ${games.map((g) => `${g.value} against ${g.opp}`).join(', ')}${average != null ? `. Season average ${perGame(average)}` : ''}`;
  return html`<figure class="lg tc" style=${teamStyle(team)} role="img" aria-label=${desc}>
    <div class="lg-plot">
      <svg class="lg-svg" width="100%" height="100%" aria-hidden="true">
        ${games.map((g, i) => svg`
          <rect class="lg-bar" x=${(i * slot + (slot - bw) / 2).toFixed(2) + '%'} y=${y(g.value).toFixed(2) + '%'} width=${bw.toFixed(2) + '%'}
            height=${(100 - y(g.value)).toFixed(2) + '%'} rx="2"></rect>
          <text class="lg-v" x=${(i * slot + slot / 2).toFixed(2) + '%'} y=${y(g.value).toFixed(2) + '%'} dy="-6" text-anchor="middle">${g.value}</text>`)}
        ${average != null ? svg`<line class="lg-avg" x1="0" x2="100%" y1=${y(average).toFixed(2) + '%'} y2=${y(average).toFixed(2) + '%'}></line>` : nothing}
        <line class="lg-base" x1="0" x2="100%" y1="100%" y2="100%"></line>
      </svg>
    </div>
    <div class="lg-x" aria-hidden="true">${games.map((g) => html`<span><span class="lg-opp">${g.opp}</span><span class=${'lg-res' + (g.result === 'L' ? ' is-l' : '')}>${g.result}</span></span>`)}</div>
    ${average != null ? html`<figcaption class="lg-key"><span class="lg-dash" aria-hidden="true"></span>Season average ${perGame(average)}</figcaption>` : nothing}
  </figure>`;
}

/** gameFlow({flow, away, home}): the margin through game time (the game model's flow), away above the line and home
    below, each in its own team colour, calm hairline period marks. The width is regulation plus any overtime played, so a
    live game fills it as it goes. */
export function gameFlow({ flow, away, home }) {
  if (!flow || !flow.available) return nothing;
  const W = 1000, H = 100, pts = flow.points;
  const top = Math.max(5, ...pts.map((p) => Math.abs(p.margin)));
  const y = (lead) => H / 2 - (H / 2) * (lead / top);           // lead: away minus home
  const area = (sign) => {
    /* straight segments between scores, clipped at the line: calm, not a staircase */
    let d = `M0 ${H / 2}`;
    pts.forEach((p) => { const lead = -p.margin; const v = y(sign > 0 ? Math.max(0, lead) : Math.min(0, lead)); d += `L${(p.x * W).toFixed(1)} ${v.toFixed(1)}`; });
    const last = (pts[pts.length - 1].x * W).toFixed(1);
    return d + `L${last} ${H / 2}Z`;
  };
  const c = gameColors(home, away);
  const label = `Game flow. ${shortName(away)} ${flow.maxLeadText.away ? flow.maxLeadText.away.toLowerCase() : 'never led'}, ${shortName(home)} ${flow.maxLeadText.home ? flow.maxLeadText.home.toLowerCase() : 'never led'}. ${flow.leadChangesText}, ${flow.tiesText}.`;
  return html`<figure class="gf" role="img" aria-label=${label}>
    <div class="gf-side">${logo(away, 'xs')}<span>${shortName(away)}</span><span class="gf-lead">Largest lead <b>${flow.maxLead.away || 0}</b></span></div>
    <div class="gf-plot"><svg class="gf-svg" viewBox=${`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
      ${flow.periodMarks.map((m) => svg`<line class="gf-q" x1=${m.x * W} x2=${m.x * W} y1="0" y2=${H}></line>`)}
      <path class="gf-a tc" style=${sideStyle(c, 'away')} d=${area(1)}></path>
      <path class="gf-h tc" style=${sideStyle(c, 'home')} d=${area(-1)}></path>
      <line class="gf-base" x1="0" x2=${W} y1=${H / 2} y2=${H / 2}></line>
    </svg></div>
    <svg class="gf-x" width="100%" aria-hidden="true">${flow.periodMarks.filter((m) => m.label).map((m) => svg`<text class="gf-xl" x=${(m.x * 100).toFixed(1) + '%'} y="10" text-anchor="middle">${m.label}</text>`)}</svg>
    <div class="gf-side">${logo(home, 'xs')}<span>${shortName(home)}</span><span class="gf-lead">Largest lead <b>${flow.maxLead.home || 0}</b></span></div>
    <figcaption class="gf-foot"><span>${flow.leadChangesText}</span><span>${flow.tiesText}</span></figcaption>
  </figure>`;
}

/** shotChart({shots, team, label, made, attempts, unplaced}): a half court in feet (50 wide, 47 deep, the rim 5.25 from the
    baseline), drawn with its hoop and backboard. Shots come in ESPN's frame (feet across, x 25 at the rim; feet out from
    the rim, y 0 at the rim) and are moved onto the court here. Makes are dots in the team's colour, misses hollow grey
    rings: FotMob's calm shot map. made and attempts: the box score's field goals (the key shows those, so it agrees with
    the box); unplaced: shots the play log never placed, one quiet footnote under the chart when more than zero. */
const RIM_Y = 5.25;
export function shotChart({ shots, team, label = 'Shot chart', made = null, attempts = null, unplaced = 0 }) {
  const m = made != null ? made : shots.filter((s) => s.made).length;
  const a = attempts != null ? attempts : shots.length;
  const desc = `${label}: ${m} of ${a} made`;
  const r = 0.62;
  const yy = (v) => Math.max(-0.5, Math.min(46.5, v + RIM_Y));
  return html`<figure class="shc tc" style=${teamStyle(team)} role="img" aria-label=${desc}>
    <svg class="shc-svg" viewBox="0 -1 50 48" aria-hidden="true">
      <g class="shc-court">
        <rect x="0" y="0" width="50" height="47"></rect>
        <rect x="17" y="0" width="16" height="19"></rect>
        <path d="M19 19A6 6 0 0 0 31 19"></path>
        <path d="M3 0V14.19A23.75 23.75 0 0 0 47 14.19V0"></path>
        <path d="M21 5.25A4 4 0 0 0 29 5.25"></path>
        <path d="M19 47A6 6 0 0 1 31 47"></path>
      </g>
      <g class="shc-hoop"><line class="shc-board" x1="22" x2="28" y1="4" y2="4"></line><circle class="shc-rim" cx="25" cy=${RIM_Y} r="0.75"></circle></g>
      ${shots.filter((s) => !s.made).map((s) => svg`<circle class="shc-miss" cx=${s.x} cy=${yy(s.y)} r=${r}></circle>`)}
      ${shots.filter((s) => s.made).map((s) => svg`<circle class="shc-make" cx=${s.x} cy=${yy(s.y)} r=${r}></circle>`)}
    </svg>
    <figcaption class="shc-key"><span><span class="shc-k shc-k--make" aria-hidden="true"></span>Made <span class="w-semi">${m}</span></span>
      <span><span class="shc-k shc-k--miss" aria-hidden="true"></span>Missed <span class="w-semi">${a - m}</span></span>
</figcaption>
    ${unplaced > 0 ? html`<p class="shc-fn">${unplaced === 1 ? '1 shot had no court location' : unplaced + ' shots had no court location'}</p>` : nothing}
  </figure>`;
}
