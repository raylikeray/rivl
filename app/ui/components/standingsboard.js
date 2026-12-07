// Standings board, Sofascore's (round 5, stream M): pill row (Conferences / Divisions / League) on a white strip, then
// one white card per group with a bold title, a grey head row, section brackets (a thin green line down the card's left
// edge with a grey label: Playoffs, Play-In) and rows (rank, logo, short name, W-L, PCT, STR). Under each card "Last
// updated" and a collapsible "Rules and legend" card. Used by the game page, the Stats tab and the team page.
import { html, key, nothing } from '../../core/html.js';
import { logo, teamName } from './util.js';
import { glyph } from './glyphs.js';

const rowTap = (to) => (e) => { if (e.defaultPrevented || e.target.closest('a')) return; location.hash = to.replace(/^#/, ''); };
const cellOf = (r, k) => ({ wl: r.wlText, pct: r.pctText, str: r.strText, conf: r.confText })[k];

/** sbPills({board, onMode}) the mode pills on their white strip; nothing when the league has one grouping only and
    showSingle is off */
export function sbPills({ board, onMode, extra = null }) {
  if (!board.modes.length) return nothing;
  return html`<div class="sb-strip" role="group" aria-label="Standings grouping">${board.modes.map((m) => html`<button type="button" class=${'pill sb-pill' + (m.selected ? ' is-on' : '')}
    aria-pressed=${m.selected ? 'true' : 'false'} @click=${() => { if (!m.selected && onMode) onMode(m.key); }}>${m.label}</button>`)}${extra || nothing}</div>`;
}

/** sbRules({board}) the collapsible Rules and legend card */
export function sbRules({ board }) {
  return html`<details class="sb-rules"><summary class="sb-rules-s"><span>Rules and legend</span>${glyph('chevronDown', { cls: 'gly sb-chev' })}</summary>
    <div class="sb-rules-b">
      ${board.legend.length ? html`<ul class="sb-lg">${board.legend.map((l) => html`<li><span class=${'sb-dot z-' + l.zone} aria-hidden="true"></span>${l.label}</li>`)}</ul>` : nothing}
      <p class="sb-rules-p">${board.sortText}</p>
      <dl class="sb-defs">${board.defs.map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>
    </div></details>`;
}

/** sbCard({board, group, hi, followedHi, teamHref}) one group's card. hi: {teamId: 'away'|'home'|'mine'} */
export function sbCard({ board, group, hi = {}, followedHi = false, teamHref = null }) {
  const cols = board.columns;
  const tone = (r) => hi[r.teamId] || (followedHi && r.followed ? 'mine' : null);
  return html`<section class="sb-card" aria-label=${group.title}>
    <h3 class="sb-t">${group.title}</h3>
    <div class="sb-tbl" role="table" aria-label=${group.title}>
      ${group.sections.map((sec, i) => key(sec.key, html`<div class=${'sb-sec' + (sec.zone ? ' z-' + sec.zone : '')} role="rowgroup">
        ${i === 0 || sec.label ? html`<div class="sb-h" role="row"><span class="sb-h-l" role="columnheader">${sec.label || ''}</span>${i === 0
          ? cols.map((c) => html`<span class=${'sb-c sb-' + c.key} role="columnheader">${c.label}</span>`) : nothing}</div>` : nothing}
        ${sec.rows.map((r) => { const to = teamHref ? teamHref(r) : r.href; const t = tone(r); const nm = (r.team && (r.team.short || teamName(r.team))) || '';
          return key(r.teamId || r.rankText, html`<div class=${'sb-r' + (t ? ' is-' + t : '') + (to ? ' is-link' : '')} role="row" data-team=${r.teamId} @click=${to ? rowTap(to) : null}>
            <span class="sb-rk" role="cell">${r.rankText}</span>
            <span class="sb-tm" role="cell"><a href=${to}>${logo(r.team, 'table')}<span class="sb-nm">${nm}</span></a></span>
            ${cols.map((c) => html`<span class=${'sb-c sb-' + c.key} role="cell">${cellOf(r, c.key) || '-'}</span>`)}
          </div>`); })}
      </div>`))}
    </div>
  </section>`;
}

/** standingsBoard({board, onMode, hi, followedHi, teamHref, groups, pills}) the whole board: pills, then each card with
    Last updated and Rules and legend under it, as Sofascore repeats them */
export function standingsBoard({ board, onMode = null, hi = {}, followedHi = false, teamHref = null, groups = null, pills = true, pillExtra = null }) {
  const shown = groups || board.groups;
  return html`<div class="sb">${pills ? sbPills({ board, onMode, extra: pillExtra }) : nothing}
    ${shown.map((g) => key(board.mode + ':' + g.id, html`<div class="sb-grp">${sbCard({ board, group: g, hi, followedHi, teamHref })}
      ${board.updatedText ? html`<p class="sb-upd">Last updated: ${board.updatedText}</p>` : nothing}
      ${sbRules({ board })}</div>`))}</div>`;
}
