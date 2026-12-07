// Round 5, stream O: Sofascore's player and team pages. One dark slate header (back left; compare, bell and the follow
// star right; the picture, the name big and one line under it; the tabs on the same paint), a white strip of outlined
// dropdown chips, then white rounded cards on a light grey page. Real data only: every piece takes what the feed has and
// the caller hides a piece the feed lacks.
import { html, svg, nothing, key } from '../../core/html.js';
import { glyph } from './glyphs.js';
import { tabRow } from './chrome.js';
import { logo, bandLogo } from './util.js';
import { headGlow, headGlowStyle } from '../../ui/color.js';
import { openLayer, dragToClose } from '../overlay.js';
import { ratingBand } from '../../models/game.js';
import { hidden, reveal } from '../../core/spoiler.js';

/* the small stroked marks Sofascore uses (info, close, trophy): drawn here, on the 24 grid */
export const mark = (k, cls = 'gly') => {
  const p = { info: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18ZM12 10.5v6M12 7.4v.2', close: 'M6 6l12 12M18 6 6 18', compare: 'M4 5h5v14H4ZM15 5h5v14h-5ZM12 3v18',
    trophy: 'M8 4h8v5a4 4 0 0 1-8 0ZM8 6H5v1a3 3 0 0 0 3 3M16 6h3v1a3 3 0 0 1-3 3M12 13v4M8.5 20h7M10 17h4', court: 'M4 4h16v16H4ZM8.5 4v6.5h7V4M9.5 10.5a2.5 2.5 0 0 0 5 0M6 20a6 6 0 0 1 12 0' }[k];
  return html`<svg class=${cls + ' sm-' + k} viewBox="0 0 24 24" aria-hidden="true"><path d=${p}></path></svg>`;
};

/* the US flag for NBA and WNBA scope lines: stripes and the blue canton, colours from tokens */
const usFlag = () => html`<svg class="sh-flag" viewBox="0 0 19 12" aria-hidden="true"><rect class="fl-w" width="19" height="12"></rect>
  ${[0, 2, 4, 6, 8, 10].map((y) => svg`<rect class="fl-r" y=${y} width="19" height="1"></rect>`)}<rect class="fl-b" width="8" height="6.5"></rect></svg>`;

/** starFollow({on, name, onToggle}): the follow star in the header, filled when followed (44 px to tap) */
export const starFollow = ({ on = false, name = '', onToggle }) => html`<button type="button" class=${'ib sh-star' + (on ? ' is-on' : '')} aria-pressed=${on ? 'true' : 'false'}
  aria-label=${(on ? 'Following ' : 'Follow ') + name} @click=${onToggle}>${glyph('star')}</button>`;

/** sofaHead({back, name, lead, sub, tabs, selected, onPick, following, onFollow, compareHref, kind})
    lead: the picture (player cut-out or initials block, team logo); sub: the line under the name. */
export function sofaHead({ back, name, lead, sub = nothing, tabs = [], selected = null, onPick = null, following = false, onFollow = null, compareHref = null, kind = 'player', noFollow = false, team = null, noBell = true })   /* round 6 AD: no bell until alerts exist (it did nothing) */ {
  const b = typeof back === 'function'
    ? html`<button type="button" class="ib nav-back back" aria-label="Back" @click=${back}>${glyph('back')}</button>`
    : html`<a class="ib nav-back back" href=${back || '#today'} aria-label="Back">${glyph('back')}</a>`;
  const size = name.length > 22 ? ' is-xlong' : name.length > 16 ? ' is-long' : '';
  /* round 5 Y: the team's colours as a soft glow on a deep dark band (Sofascore's team page, richer); slate when the team has none */
  const g = team ? headGlow(team) : null;
  return html`<header class=${'sh sh--' + kind + (g ? ' tc sh--tc' + g.cls : '')} style=${headGlowStyle(team)}>
    <div class="nav sh-nav">${b}<span class="nav-fill"></span><span class="nav-act">
      ${compareHref ? html`<a class="ib" href=${compareHref} aria-label="Compare">${mark('compare')}</a>` : nothing}
      ${noBell ? nothing : html`<button class="ib" type="button" aria-label="Notifications">${glyph('bell')}</button>`}
      ${noFollow ? nothing : starFollow({ on: following, name, onToggle: onFollow })}</span></div>
    <div class="sh-id">${lead}<div class="sh-tx"><h1 class=${'sh-name' + size}>${name}</h1>${sub}</div></div>
    ${tabs.length ? tabRow(tabs, selected, { onPick, onBand: true, cls: 'sh-tabs' }) : nothing}
  </header>`;
}

/** the player's picture on the header (round 5 V, as Sofascore): a 40 px round headshot on a white circle at the left of
    the name; a tap opens the large photo full screen (photoViewer). No photo, or one that fails: initials, no viewer. */
export function headPhoto(player) {
  const n = player.name || {};
  const full = n.full || (typeof player.name === 'string' ? player.name : '');
  const ini = n.initials || String(full).split(/\s+/).map((w) => w[0]).join('').slice(0, 2);
  const miss = (e) => { const img = e.currentTarget; img.hidden = true; const b = img.closest('.sh-ph'); b.classList.add('is-ini'); b.disabled = true; };
  if (!player.photo) return html`<span class="sh-ph sh-ph--c is-ini" aria-hidden="true"><span class="sh-ini">${ini}</span></span>`;
  return html`<button type="button" class="sh-ph sh-ph--c" aria-label=${'Show photo of ' + full} @click=${(e) => { if (!e.currentTarget.classList.contains('is-ini')) photoViewer(player.photo, full); }}>
    <img src=${player.photo} alt="" width="40" height="40" decoding="async" @error=${miss}><span class="sh-ini" aria-hidden="true">${ini}</span></button>`;
}

/** photoViewer(src, name): the large photo full screen on a dimmed backdrop; the X, a tap, a swipe down, Escape or Back
    closes it (ui/overlay.js openLayer owns the history entry). */
export function photoViewer(src, name = '') {
  let ly = null;
  const onKey = (e) => { if (e.key === 'Escape' && ly) ly.close(); };
  const close = () => { if (ly) ly.close(); };
  ly = openLayer(() => html`<div class="pv"><div class="pv-dim" @click=${close}></div>
    <figure class="pv-f" @click=${close}><img class="pv-img" src=${src} alt=${name} decoding="async"></figure>
    <button type="button" class="ib pv-x" aria-label="Close photo" @click=${close}>${mark('close')}</button></div>`,
  { label: name ? 'Photo of ' + name : 'Photo', onClose: () => document.removeEventListener('keydown', onKey) });
  ly.host.classList.add('ly--pv');
  document.addEventListener('keydown', onKey);
  dragToClose(ly.host, { sheet: '.pv-f', dim: '.pv-dim', close });
  requestAnimationFrame(() => { const x = ly.host.querySelector('.pv-x'); if (x) x.focus({ preventScroll: true }); });
  return ly;
}
export const teamLine = (team) => (team ? html`<a class="sh-sub" href=${team.href || null}>${bandLogo(team, 'xs')}<span>${team.name}</span></a>` : nothing);
/* round 6 AD: with href (a team's league), the line is a link to the league page */
export const scopeLine = (text, flag, href = null, label = null) => (!text ? nothing : href
  ? html`<p class="sh-sub"><a class="sh-sub-a" href=${href} aria-label=${label || text}>${flag ? usFlag() : nothing}<span>${text}</span></a></p>`
  : html`<p class="sh-sub">${flag ? usFlag() : nothing}<span>${text}</span></p>`);

/** chips([{label, lead, value, options:[{key,label}], onPick}]): the outlined dropdown chips under the tabs. A native
    select sits over each chip, so it opens the phone's own picker and is reachable by keyboard and screen readers. */
export function chips(list) {
  return html`<div class="fch-row">${list.map((c) => html`<label class="fch">${c.lead || nothing}<span class="fch-t">${(c.options.find((o) => o.key === c.value) || c.options[0] || {}).label}</span>
    <span class="fch-c">${glyph('chevronDown', { cls: 'gly gly--s' })}</span>
    <select class="fch-sel" aria-label=${c.label} @change=${(e) => c.onPick && c.onPick(e.currentTarget.value)}>${c.options.map((o) => html`<option value=${o.key} ?selected=${o.key === c.value}>${o.label}</option>`)}</select></label>`)}</div>`;
}

/** pills([{key,label}], selected, onPick, label): Sofascore's dark-when-selected secondary pills */
export const pills = (items, selected, onPick, label = 'View') => html`<div class="spl" role="tablist" aria-label=${label}>${items.map((i) => key(i.key, html`<button type="button" role="tab" class="pill spl-i"
  aria-selected=${i.key === selected ? 'true' : 'false'} @click=${() => onPick(i.key)}>${i.label}</button>`))}</div>`;

export const ratingBox = (v, big = false) => (v == null ? nothing : html`<span class=${'badge badge--rt-' + ratingBand(v) + ' rbx rbx--' + ratingBand(v) + (big ? ' rbx--l' : '')}>${big ? (Math.round(v * 100) / 100).toFixed(2) : v.toFixed(1)}</span>`);

/** ratingCard({avg, games:[{gameId, dayText, opponent, rating}] oldest first (five at most), older, newer, note, onNote,
    onInfo}): Average RIVL Rating with the last games drawn as a line of coloured boxes and the colour legend */
export function ratingCard({ avg, games, onOlder = null, onNewer = null, note = true, onClose = null, onInfo = null }) {
  const W = 300, H = 120, n = games.length, col = W / 5, x0 = (W - col * n) / 2 + col / 2;
  const y = (v) => 100 - ((Math.max(3, Math.min(10, v)) - 3) / 7) * 80;
  const pts = games.map((g, i) => [x0 + i * col, y(g.rating)]);
  return html`<section class="card rtc" id="pf-avg" aria-label="Average RIVL Rating">
    <div class="rtc-h"><h2 class="rtc-t">Average RIVL Rating</h2><button type="button" class="ib rtc-i" aria-label="About the average rating" @click=${onInfo}>${mark('info')}</button>
      <span class="rtc-v">${ratingBox(avg, true)}</span></div>
    <div class="rtc-p">
      <div class="rtc-row"><button type="button" class="ib rtc-a" aria-label="Older games" ?disabled=${!onOlder} @click=${onOlder}>${glyph('back')}</button>
        <div class="rtc-g">${games.map((g) => html`<a class="rtc-c" href=${g.href || null} aria-label=${[g.dayText, g.opponentText, 'rating ' + g.rating.toFixed(1)].filter(Boolean).join(', ')}>
          <span class="rtc-d">${g.dayText}</span>${logo(g.opponent, 'table')}</a>`)}</div>
        <button type="button" class="ib rtc-a rtc-a--n" aria-label="Newer games" ?disabled=${!onNewer} @click=${onNewer}>${glyph('chevronRight')}</button></div>
      <div class="rtc-ch"><span></span><svg class="rtc-svg" viewBox=${'0 0 ' + W + ' ' + H} aria-hidden="true">
        ${n > 1 ? svg`<polyline class=${'rtc-ln rtc-ln--' + ratingBand(avg)} points=${pts.map((p) => p.join(',')).join(' ')}></polyline>` : nothing}
        ${games.map((g, i) => svg`<g class=${'rtc-b rbx--' + ratingBand(g.rating)}><rect x=${pts[i][0] - 19} y=${pts[i][1] - 14} width="38" height="28"></rect>
          <text x=${pts[i][0]} y=${pts[i][1] + 5.5}>${g.rating.toFixed(1)}</text></g>`)}</svg>
        <span class="rtc-lw"><span class="rtc-leg" aria-hidden="true"><i class="rbx--top"></i><i class="rbx--great"></i><i class="rbx--good"></i><i class="rbx--fair"></i><i class="rbx--mid"></i><i class="rbx--low"></i></span></span></div>
    </div>
    ${note ? html`<p class="rtc-n">${mark('info')}<span>Average rating during selected competition. Each game is rated from its box score (6.0 is an average game).</span>
      <button type="button" class="ib rtc-x" aria-label="Close note" @click=${onClose}>${mark('close')}</button></p>` : nothing}
  </section>`;
}

/** statBoxes([{label, value, rank}]): POINTS REBOUNDS ASSISTS STEALS, each value in a grey box with the league rank */
export const statBoxes = (items) => html`<section class="card sbx" aria-label="Season averages"><dl class="sbx-g">${items.map((i) => html`<div class="sbx-i"><dt>${i.label}</dt>
  <dd><b>${i.value}</b>${i.rank ? html`<span>${i.rank}</span>` : nothing}</dd></div>`)}</dl></section>`;

/** rows card: Sofascore's plain "label ... value" groups ("Games: Total played 23") */
export const rowsCard = (title, rows, opts = {}) => (rows.length ? html`<section class="card rwc" aria-label=${title} id=${opts.id || null}><h2 class="rwc-t">${title}</h2>
  <dl>${rows.map((r) => html`<div class="rwc-r"><dt>${r.label}</dt><dd>${r.badge ? r.badge : nothing}${r.value}</dd></div>`)}</dl></section>` : nothing);

/** collapse({title, icon, open, onToggle, body}): the Season Shotmap style card */
export const collapse = ({ title, icon = nothing, open = false, onToggle, body }) => html`<section class=${'card clp' + (open ? ' is-open' : '')} aria-label=${title}>
  <button type="button" class="clp-h" aria-expanded=${open ? 'true' : 'false'} @click=${onToggle}>${icon}<span class="clp-t">${title}</span>${glyph(open ? 'chevronUp' : 'chevronDown', { cls: 'gly clp-c' })}</button>
  ${open ? html`<div class="clp-b">${body}</div>` : nothing}</section>`;

/** bigGame({game, teamId, head, href}): the team's last, live or next game; the loser's score grey; no odds */
export function bigGame({ game: g, teamId, head, href }) {
  const fin = g.status === 'final' || g.isFinal, live = g.status === 'live' || g.isLive;
  const side = (t, home) => html`<span class="bg-t">${logo(t, 'head')}<span class="bg-n">${home ? '@ ' : ''}${t ? t.short || t.name : ''}</span></span>`;
  const sc = (t, o) => html`<span class=${fin && t && o && +t.score < +o.score ? 'is-lost' : ''}>${t.score}</span>`;
  const mid = fin || live ? html`<span class="bg-s">${sc(g.away, g.home)} - ${sc(g.home, g.away)}</span>${live ? html`<span class="bg-st is-live">${g.clockText || g.statusText || 'Live'}</span>` : nothing}`
    : html`<span class="bg-s bg-s--t">${(g.start && g.start.time) || ''}</span><span class="bg-st">${(g.start && (g.start.day || g.start.relative)) || g.dayText || ''}</span>`;
  return html`<section class="card bg" aria-label=${head.text}><a class="bg-h" href=${href}>${head.mark}<span>${head.text}</span>${glyph('chevronRight', { cls: 'gly gly--s bg-chev' })}</a>
    <a class="bg-row" href=${href} data-team=${teamId}>${side(g.away, false)}<span class="bg-m">${mid}</span>${side(g.home, true)}</a></section>`;
}

/** recentForm(items): five results, each a W or L badge (win green, loss grey) over the score and the opponent's logo;
    a grey dot under the latest. Round 10: the letter carries the result, never the colour alone. With Hide scores on
    (core/spoiler.js) a hidden game shows a blank grey chip and no score, and one "Tap to show score" shows them. */
export function recentForm(items) {
  const hid = items.filter((f) => hidden(f.id));
  const one = (f, i) => {
    const h = hidden(f.id);
    const label = h ? `Result hidden ${f.opponentText || ''}` : `${f.letter === 'W' ? 'Win' : 'Loss'} ${f.scoreText || ''} ${f.opponentText || ''}`;
    const chip = h ? html`<span class="badge badge--none badge--letter rf-c rf-c--hid">-</span>`
      : html`<span class=${'badge badge--letter rf-c rf-c--' + f.letter + (f.letter === 'W' ? ' badge--w' : ' badge--l')}>${f.letter}</span>${f.scoreText ? html`<span class="rf-s">${f.scoreText}</span>` : nothing}`;
    return html`<a class="rf-i" href=${f.href || null} aria-label=${label}>${chip}${logo(f.opponent, 'head')}${i === items.length - 1 ? html`<span class="rf-dot"></span>` : nothing}</a>`;
  };
  return html`<section class="card rf" aria-label="Recent form"><h2 class="rf-t">Recent form</h2>
  <div class="rf-g">${items.map(one)}</div>
  ${hid.length ? html`<p class="tf-show"><button type="button" class="sc-show" @click=${() => { for (const f of hid) reveal(f.id); }}>Tap to show score</button></p>` : nothing}</section>`;
}

/** explore({text, href, clips:[{poster, title}], more}): the "Explore videos..." card with a strip of real clips */
export const explore = ({ text, href, clips, more = 0 }) => html`<section class="card ex" aria-label="Videos"><a class="ex-h" href=${href}><span>${text}</span>${glyph('chevronRight', { cls: 'gly ex-c' })}</a>
  <div class="ex-g">${clips.map((c) => html`<a class="ex-v" href=${c.href || href} aria-label=${c.title}>${c.poster ? html`<img src=${c.poster} alt="" loading="lazy" decoding="async">` : nothing}${glyph('play', { cls: 'gly ex-p' })}</a>`)}
  ${more > 0 ? html`<a class="ex-more" href=${href} aria-label=${more + ' more videos'}>+${more}</a>` : nothing}</div></section>`;

/** mediaCard({poster, title, sub, href}): a full width clip with the title over it */
export const mediaCard = (c) => html`<a class="mdc" href=${c.href || '#watch'} aria-label=${c.title}>${c.poster ? html`<img src=${c.poster} alt="" loading="lazy" decoding="async">` : nothing}
  ${glyph('play', { cls: 'gly mdc-p' })}<span class="mdc-tx"><b>${c.title}</b>${c.sub ? html`<span>${c.sub}</span>` : nothing}</span></a>`;
export const newsCard = (n) => html`<a class="nwc card" href=${n.href}>${n.image ? html`<img src=${n.image} alt="" loading="lazy" decoding="async">` : nothing}
  <span class="nwc-tx"><b>${n.headline}</b>${n.description ? html`<span class="nwc-d">${n.description}</span>` : nothing}<span class="nwc-s">${['ESPN', n.dayText].filter(Boolean).join(', ')}</span></span></a>`;

/** rankBadge(rank, of): the round league rank badge in the Statistics tab: green in the top third, orange the middle, red */
export const rankBadge = (rank, of = 30) => (rank == null ? nothing : html`<span class=${'badge rkb rkb--' + (rank <= of / 3 ? 'top' : rank <= (2 * of) / 3 ? 'mid' : 'low')}>${rank}</span>`);
