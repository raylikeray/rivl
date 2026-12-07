// Profile pieces, FotMob's language: league marks, the next-game card, team form, game log table, squad rows,
// injury rows, day headers inside a card, the recruit's commitment card and school logos. Team, player and recruit
// pages are built from these and the rest of the kit.
import { html, nothing } from '../../core/html.js';
import { logo, teamName } from './util.js';
import { avatar } from './avatar.js';
import { glyph } from './glyphs.js';
import { hides, hidden, reveal } from '../../core/spoiler.js';
import { gameRow, dayOf, showScore } from './games.js';
import { statusBadge } from './blocks.js';

// League marks live in games.js (one helper for the whole app).
const hide = (e) => { e.currentTarget.hidden = true; };

export { leagueMark } from './games.js';

/** nextCard({game, href}): the player's Next game or Live now card body: the featured size of the one game row (round
    10, games.js gameRow), the day over the tip time or the live clock, then the note, TV and arena in one grey line. */
export function nextCard({ game: g, href = null }) {
  return html`${gameRow(g, { href, size: 'featured', date: dayOf(g), stream: 'player' })}
    ${g.tvText || g.venueText || g.note ? html`<p class="gr-meta">${[g.note, g.tvText, g.venueText].filter(Boolean).join(', ')}</p>` : nothing}`;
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

/** seasonTable({caption, columns, rows:[{season, team, teamText, cells}], total}): a career table, team logo by season. */
export function seasonTable({ caption, columns, rows, total = null }) {
  return html`<div class="tbl tb gl"><div class="tbl-s" tabindex="0" role="region" aria-label=${caption}><table><caption class="vh">${caption}</caption>
    <thead><tr class="tb-h"><th scope="col" class="tb-name">Season</th>${columns.map((c) => html`<th scope="col">${c.label}</th>`)}</tr></thead>
    <tbody>${rows.map((r) => html`<tr class=${rowCls(r.team && r.team.href)} @click=${rowTap(r.team && r.team.href)}><th scope="row" class="tb-name"><a class="gl-g" href=${r.team && r.team.href ? r.team.href : null}>${logo(r.team, 'table')}<span class="gl-t"><span class="gl-o">${r.season}</span><span class="gl-d">${r.teamText || ''}</span></span></a></th>
      ${r.cells.map((c) => html`<td>${c == null ? '-' : c}</td>`)}</tr>`)}</tbody>
    ${total ? html`<tbody><tr class="tb-r is-total"><th scope="row" class="tb-name">${total.label}</th>${total.cells.map((c) => html`<td>${c == null ? '-' : c}</td>`)}</tr></tbody>` : nothing}</table></div></div>`;
}

/** injuryRow({player, team, status, severity, detail, note, href}): status word coloured by how serious it is. */
export const injuryRow = ({ player = null, team = null, name = null, status, severity = 0, detail = null, note = null, href = null, trail = null }) => {
  const st = html`${statusBadge(status, severity >= 3, 'ij-s' + (severity >= 3 ? ' is-out' : ''))}${detail ? html`<span class="ij-d">${detail}</span>` : nothing}`;
  const body = html`${player ? avatar(player, team, 'm') : nothing}<span class="ij-t">${name ? html`<span class="ij-nm">${name}</span><span class="ij-h ij-h--s">${st}</span>` : html`<span class="ij-h">${st}</span>`}
    ${note ? html`<span class="ij-n">${note}</span>` : nothing}</span>${trail ? html`<span class="ij-tr">${trail}</span>` : nothing}`;
  /* round 11: a tap opens the player quick card wherever the list shows (data-qc), in the team's colour */
  return href ? html`<a class="ij" href=${href} data-qc .rvSeed=${{ team, injury: status ? { statusText: status, severity, line: detail } : null }}>${body}</a>` : html`<div class="ij">${body}</div>`;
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

/** lastGameCard({game, line}): round 11, the player's last game in full: the day, opponent and result in the head (the
    head opens the game), PTS REB AST and the fourth number (STL, or BLK when larger) in four boxes, then the shooting,
    minutes and a double-double or triple-double note in one grey line. game: a game log row (models/player.js). */
export function lastGameCard({ game: g }) {
  const st = g && g.stats; if (!st || st.pts == null) return nothing;
  const four = (st.blk || 0) > (st.stl || 0) ? ['blk', 'BLK'] : ['stl', 'STL'];
  const boxes = [['pts', 'PTS'], ['reb', 'REB'], ['ast', 'AST'], four].filter(([k]) => st[k] != null);
  const tens = ['pts', 'reb', 'ast', 'stl', 'blk'].filter((k) => (st[k] || 0) >= 10).length;
  const more = [st.fg ? st.fg + ' FG' : null, st.tp ? st.tp + ' 3PT' : null, st.ft ? st.ft + ' FT' : null, st.min != null ? st.min + ' MIN' : null,
    tens >= 3 ? 'triple-double' : tens === 2 ? 'double-double' : null].filter(Boolean).join(' · ');
  const res = g.won == null ? null : g.won ? 'W' : 'L';
  return html`<section class="card lgc" aria-label="Last game"><a class="lgc-h" href=${g.href || null}><h2 class="card-t">Last game</h2>
    <span class="lgc-r">${[g.dayText, g.opponentText].filter(Boolean).join(' ')}${res ? html` · <b class=${'lgc-wl ' + (g.won ? 'is-w' : 'is-l')}>${res}</b> ${g.scoreText || ''}` : nothing}</span>${glyph('chevronRight', { cls: 'gly gly--s card-chev' })}</a>
    <dl class="lgc-g">${boxes.map(([k, l]) => html`<div class="lgc-b"><dt>${l}</dt><dd>${st[k]}</dd></div>`)}</dl>
    ${more ? html`<p class="lgc-m">${more}</p>` : nothing}</section>`;
}

/** shootingCard({rows:[{label, pct (number), pctText, madeText}]}): round 11, field goals, 3 pointers and free throws as
    bars of their percentage, made-attempted per game beside it */
export function shootingCard({ rows }) {
  const list = (rows || []).filter((r) => r && r.pct != null);
  if (!list.length) return nothing;
  return html`<section class="card shc" aria-label="Shooting"><h2 class="card-t">Shooting</h2>${list.map((r) => html`<div class="shc-r">
    <div class="shc-t"><span>${r.label}</span><span><b>${r.pctText}</b>${r.madeText ? html` <span class="shc-m">${r.madeText}</span>` : nothing}</span></div>
    <svg class="shc-b" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true"><rect class="shc-bg" x="0" y="0" width="100" height="6" rx="3"></rect><rect class="shc-f" x="0" y="0" width=${Math.max(0, Math.min(100, r.pct)).toFixed(1)} height="6" rx="3"></rect></svg></div>`)}</section>`;
}
