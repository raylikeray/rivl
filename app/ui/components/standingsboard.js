// Standings board, Sofascore's (round 5, stream M): pill row (Conferences / Divisions / League) on a white strip, then
// one white card per group with a bold title, a grey head row, section brackets (a thin green line down the card's left
// edge with a grey label: Playoffs, Play-In) and rows (rank, logo, short name, W-L, PCT, STR). Under each card "Last
// updated" and a collapsible "Rules and legend" card. Used by the game page, the Stats tab and the team page.
import { html, key, nothing } from '../../core/html.js';
import { logo, teamName } from './util.js';
import { glyph } from './glyphs.js';
import { rowTint, tintsApart, tintStyle } from '../../ui/color.js';

/* Round 11, round 12: each zone's head row (label and the column titles) sticks under the page's pinned part while its
   zone scrolls past, and the next zone's head pushes it out (CSS sticky inside its own zone). The entity header (team
   page) writes --eh-pin itself; elsewhere (game page tabs, the Leagues header) this measures where the pinned part ends
   once pinned (each sticky piece's own top plus its height: no wait for it to pin, so nothing jumps when it does) into
   --sb-pin. The Leagues header's sliding part is taken off in CSS (--rv-off, core/reveal.js), in the same frame. */
let pinQ = false;
function pinNow() {
  pinQ = false;
  const sbs = [...document.querySelectorAll('.sb')].filter((e) => e.offsetParent); if (!sbs.length) return;
  const page = sbs[0].closest('[data-child], main > section, main') || document.body; if (page.querySelector('[data-eh]')) return;
  let pin = 0;
  page.querySelectorAll('.gh-tabs, .rh, .mh-top').forEach((e) => { const cs = getComputedStyle(e); if (cs.position !== 'sticky' && cs.position !== 'fixed') return; if (cs.display === 'none' || !e.offsetHeight) return; const h = e.classList.contains('rh') ? Math.max(0, ...[...e.children].map((c) => c.offsetTop + c.offsetHeight)) : e.offsetHeight; pin = Math.max(pin, Math.round((parseFloat(cs.top) || 0) + h)); });   // the Leagues header has no paint of its own: where its last piece ends
  sbs.forEach((sb) => { if (sb.dataset.sbPin !== String(pin)) { sb.dataset.sbPin = String(pin); sb.style.setProperty('--sb-pin', pin + 'px'); } }); // lint-allow style: measured on screen, not a design value
}
const pinSoon = () => { if (pinQ) return; pinQ = true; requestAnimationFrame(pinNow); };
if (typeof window !== 'undefined') { ['scroll', 'resize', 'hashchange'].forEach((t) => window.addEventListener(t, pinSoon, { passive: true, capture: true })); }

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
  const cols = board.columns; if (typeof requestAnimationFrame !== 'undefined') pinSoon();
  const tone = (r) => hi[r.teamId] || (followedHi && r.followed ? 'mine' : null);
  /* round 11: a highlighted team's row takes a soft tint of its own colour; on the game page the two teams each take their
     own, and a pair too close in colour puts the away team on grey */
  const all = group.sections.flatMap((x) => x.rows);
  const homeRow = all.find((r) => hi[r.teamId] === 'home'), awayRow = all.find((r) => hi[r.teamId] === 'away');
  const pair = homeRow || awayRow ? tintsApart(homeRow && homeRow.team, awayRow && awayRow.team) : null;
  const tintOf = (r, t) => (t === 'home' ? pair.home : t === 'away' ? pair.away : rowTint(r.team));
  return html`<section class="sb-card" aria-label=${group.title}>
    <h3 class="sb-t">${group.title}</h3>
    <div class="sb-tbl" role="table" aria-label=${group.title}>
      ${group.sections.map((sec, i) => key(sec.key, html`<div class=${'sb-sec' + (sec.zone ? ' z-' + sec.zone : '')} role="rowgroup">
        ${i === 0 || sec.label ? html`<div class="sb-h" role="row"><span class="sb-h-l" role="columnheader">${sec.label || ''}</span>${cols.map((c) => html`<span class=${'sb-c sb-' + c.key} role="columnheader">${c.label}</span>`)}</div>` : nothing}
        ${sec.rows.map((r) => { const to = teamHref ? teamHref(r) : r.href; const t = tone(r); const nm = (r.team && (r.team.short || teamName(r.team))) || '';
          const tint = t ? tintOf(r, t) : null;
          return key(r.teamId || r.rankText, html`<div class=${'sb-r' + (t ? ' is-' + t + (tint ? ' is-tint' : ' is-grey') : '') + (to ? ' is-link' : '')} style=${tintStyle(tint)} role="row" data-team=${r.teamId} @click=${to ? rowTap(to) : null}>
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
