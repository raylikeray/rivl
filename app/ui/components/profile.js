// Profile pieces, FotMob's language: league marks, the next-game card, team form, game log table, squad rows,
// injury rows, day headers inside a card, the recruit's commitment card and school logos. Team, player and recruit
// pages are built from these and the rest of the kit.
import { html, nothing } from '../../core/html.js';
import { logo, teamName, rowName, timeParts } from './util.js';
import { avatar } from './avatar.js';
import { glyph } from './glyphs.js';
import { hides, hidden, reveal } from '../../core/spoiler.js';
import { showScore } from './games.js';

// League marks live in games.js (one helper for the whole app).
const hide = (e) => { e.currentTarget.hidden = true; };

export { leagueMark } from './games.js';

/** dayHead(text, kicker): FotMob's date line inside a fixtures card, with the competition label on the right. */
export const dayHead = (text, kicker = null) => html`<div class="dh"><span class="dh-t">${text}</span>${kicker ? html`<span class="dh-k">${kicker}</span>` : nothing}</div>`;

/** nextCard({game, href, kicker}): the Next game card body. Away left, home right, time and day in the middle; live
    shows the score and the red clock. */
export function nextCard({ game: g, href = null }) {
  const live = g.isLive || g.status === 'live';
  const final = g.isFinal || g.status === 'final';
  let mid;
  const hid = (live || final) && hides(g);
  if (hid) {
    mid = html`<span class=${'nc-st' + (live ? ' is-live' : '')}>${live ? 'Live' : 'Final'}</span>${showScore(g.id)}`;
  } else if (live || final) {
    mid = html`<span class="nc-score">${g.away.score} - ${g.home.score}</span><span class=${'nc-st' + (live ? ' is-live' : '')}>${live ? g.clockText || g.statusText || 'Live' : g.statusText}</span>`;
  } else {
    const t = g.start && g.start.time ? timeParts(g.start.time) : null;
    mid = html`<span class="nc-time">${t ? html`${t.digits}<span class="nc-unit">${t.unit}</span>` : 'TBD'}</span><span class="nc-st">${g.dayText || ''}</span>`;
  }
  // a college shows its school's short name (two lines at most) with Men or Women in the grey line, as the score rows do
  const side = (t) => {
    const college = t && !t.tbd && t.gender;
    const sub = [college ? t.gender : null, t && !hid ? t.record : null].filter(Boolean).join(', ');
    return html`<span class="nc-t">${logo(t && !t.tbd ? t : null, 'head')}<span class="nc-n">${!t || t.tbd ? 'To be decided' : college ? t.short || rowName(t) : rowName(t)}</span>${sub ? html`<span class="nc-r">${sub}</span>` : nothing}</span>`;
  };
  const body = html`${side(g.away)}<span class="nc-mid">${mid}</span>${side(g.home)}`;
  return html`${href ? html`<a class="nc" href=${href}>${body}</a>` : html`<div class="nc">${body}</div>`}
    ${g.tvText || g.venueText || g.note ? html`<p class="nc-meta">${[g.note, g.tvText, g.venueText].filter(Boolean).join(', ')}</p>` : nothing}`;
}

/** teamForm(items:[{id, letter, scoreText, opponent, href}]) oldest first: FotMob's team form, score pills over the
    opponents' logos; the newest carries the underline. Hide scores: a hidden game's pill is blank and grey, and one
    "Tap to show score" under the row shows those games. */
export function teamForm(items) {
  const hid = items.filter((f) => hidden(f.id));
  return html`<div class="tf" role="list">${items.map((f, i) => { const h = hid.includes(f);
    return html`<a class="tf-i" role="listitem" href=${f.href || null}
    aria-label=${h ? `Result hidden ${f.opponentText || ''}` : `${f.letter === 'W' ? 'Win' : 'Loss'} ${f.scoreText || ''} ${f.opponentText || ''}`}>
    <span class=${'tf-p ' + (h ? 'fc--hid' : 'fc--' + f.letter) + (i === items.length - 1 ? ' is-last' : '')}>${h ? '' : f.scoreText || f.letter}</span>
    ${logo(f.opponent, 'table')}</a>`; })}</div>
    ${hid.length ? html`<p class="tf-show"><button type="button" class="sc-show" @click=${() => { for (const f of hid) reveal(f.id); }}>Tap to show score</button></p>` : nothing}`;
}

/* A row that leads somewhere is tappable across the whole row (audit r2 M9); a tap on the link itself is left to it. */
const rowTap = (href) => (href ? (e) => { if (!e.target.closest('a')) location.hash = href.replace(/^#/, ''); } : null);
const rowCls = (href) => 'tb-r' + (href ? ' is-link' : '');

/** logTable({caption, columns:[{key,label}], rows:[{href, dayText, opponent, opponentText, resultText, won, cells}], keys})
    A game log: date and opponent pinned on the left, the result pill, then the numbers. keys picks columns. */
export function logTable({ caption, columns, rows, keys = null }) {
  const idx = (keys ? keys.map((k) => columns.findIndex((c) => c.key === k)) : columns.map((c, i) => i)).filter((i) => i >= 0);
  const res = rows.some((r) => r.resultText);
  const hid = (r) => r.resultText && hidden(r.gameId);
  /* a few columns (Last 5: MIN, PTS, REB, AST) fit the card at 360 with the last column's padding inside it, no sideways scroll */
  return html`<div class=${'tbl tb gl' + (keys ? ' gl--fit' : '')}><div class="tbl-s" tabindex="0" role="region" aria-label=${caption}><table><caption class="vh">${caption}</caption>
    <thead><tr class="tb-h"><th scope="col" class="tb-name">Game</th>${res ? html`<th scope="col" class="gl-res">Result</th>` : nothing}${idx.map((i) => html`<th scope="col">${columns[i].label}</th>`)}</tr></thead>
    <tbody>${rows.map((r) => html`<tr class=${rowCls(r.href)} @click=${rowTap(r.href)}>
      <th scope="row" class="tb-name"><a class="gl-g" href=${r.href || null}>${logo(r.opponent, 'table')}<span class="gl-t"><span class="gl-o">${r.opponentText || ''}</span><span class="gl-d">${r.dayText || ''}</span></span></a></th>
      ${res ? html`<td class="gl-res">${hid(r) ? showScore(r.gameId, { short: true }) : r.resultText ? html`<span class=${'gl-p ' + (r.won ? 'fc--W' : 'fc--L')}>${r.resultText}</span>` : '-'}</td>` : nothing}
      ${idx.map((i) => html`<td>${r.cells[i] == null ? '-' : r.cells[i]}</td>`)}</tr>`)}</tbody></table></div></div>`;
}

/** seasonTable({caption, columns, rows:[{season, team, teamText, cells}], total}): a career table, team logo by season. */
export function seasonTable({ caption, columns, rows, total = null }) {
  return html`<div class="tbl tb gl"><div class="tbl-s" tabindex="0" role="region" aria-label=${caption}><table><caption class="vh">${caption}</caption>
    <thead><tr class="tb-h"><th scope="col" class="tb-name">Season</th>${columns.map((c) => html`<th scope="col">${c.label}</th>`)}</tr></thead>
    <tbody>${rows.map((r) => html`<tr class=${rowCls(r.team && r.team.href)} @click=${rowTap(r.team && r.team.href)}><th scope="row" class="tb-name"><a class="gl-g" href=${r.team && r.team.href ? r.team.href : null}>${logo(r.team, 'table')}<span class="gl-t"><span class="gl-o">${r.season}</span><span class="gl-d">${r.teamText || ''}</span></span></a></th>
      ${r.cells.map((c) => html`<td>${c == null ? '-' : c}</td>`)}</tr>`)}</tbody>
    ${total ? html`<tbody><tr class="tb-r is-total"><th scope="row" class="tb-name">${total.label}</th>${total.cells.map((c) => html`<td>${c == null ? '-' : c}</td>`)}</tr></tbody>` : nothing}</table></div></div>`;
}

/** squadRow({player, team, title, sub, number, badge, href}): FotMob's squad row: photo, name and a quiet line, the
    number on the right. badge: an injury word in red. */
export const squadRow = ({ player, team, title, sub = null, number = null, badge = null, href = null }) => {
  const body = html`${avatar(player, team, 'm')}<span class="sq-t"><span class="sq-n">${title}</span>${sub || badge ? html`<span class="sq-s">${badge ? html`<span class="sq-b">${badge}</span>` : nothing}${sub}</span>` : nothing}</span>
    ${number ? html`<span class="sq-no">${number}</span>` : nothing}`;
  return href ? html`<a class="sq" href=${href} .rvSeed=${team ? { team, number } : null}>${body}</a>` : html`<div class="sq">${body}</div>`;
};

/** injuryRow({player, team, status, severity, detail, note, href}): status word coloured by how serious it is. */
export const injuryRow = ({ player = null, team = null, name = null, status, severity = 0, detail = null, note = null, href = null, trail = null }) => {
  const st = html`<span class=${'ij-s' + (severity >= 3 ? ' is-out' : '')}>${status}</span>${detail ? html`<span class="ij-d">${detail}</span>` : nothing}`;
  const body = html`${player ? avatar(player, team, 'm') : nothing}<span class="ij-t">${name ? html`<span class="ij-nm">${name}</span><span class="ij-h ij-h--s">${st}</span>` : html`<span class="ij-h">${st}</span>`}
    ${note ? html`<span class="ij-n">${note}</span>` : nothing}</span>${trail ? html`<span class="ij-tr">${trail}</span>` : nothing}`;
  return href ? html`<a class="ij" href=${href}>${body}</a>` : html`<div class="ij">${body}</div>`;
};

/** schoolRow({team, name, line, href}): a school with its logo (commitment, offers). */
export const schoolRow = ({ team = null, logoSrc = null, name, line = null, href = null }) => {
  const mark = team ? logo(team, 'list') : html`<span class="logo logo--list">${logoSrc ? html`<img src=${logoSrc} alt="" loading="lazy" @error=${hide}>` : nothing}</span>`;
  const body = html`${mark}<span class="lr-text"><span class="lr-title">${name}</span>${line ? html`<span class="lr-sub">${line}</span>` : nothing}</span>`;
  return href ? html`<a class="lr" href=${href}>${body}</a>` : html`<div class="lr">${body}</div>`;
};

/** commitCard({name, team, logoSrc, line, flip, href}): the recruit's school, logo large and centred. */
export function commitCard({ name, team = null, logoSrc = null, line = null, flip = false, href = null }) {
  const mark = team ? logo(team, 'head') : html`<span class="logo logo--head">${logoSrc ? html`<img src=${logoSrc} alt="" loading="lazy" @error=${hide}>` : nothing}</span>`;
  const body = html`${mark}<span class="cm-n">${name}</span>${line ? html`<span class="cm-l">${line}</span>` : nothing}${flip ? html`<span class="cm-f">Flipped</span>` : nothing}`;
  return href ? html`<a class="cm" href=${href}>${body}</a>` : html`<div class="cm">${body}</div>`;
}

/** clipTile({poster, title, dayText, href}): a highlight in a FotMob video card, play mark over the poster. */
export const clipTile = ({ poster, title, dayText = null, href = null }) => html`<a class="ct" href=${href}>
  <span class="ct-img">${poster ? html`<img src=${poster} alt="" loading="lazy" decoding="async" @error=${hide}>` : nothing}${glyph('play', { cls: 'gly ct-play' })}</span>
  <span class="ct-t">${title}</span>${dayText ? html`<span class="ct-d">${dayText}</span>` : nothing}</a>`;

export { teamName };
