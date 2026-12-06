// Tables, FotMob's: the standings table (Short, Full, Form; zone bar on the card's left edge; own team highlighted)
// and the stat table (box score, game log) with the name column pinned and the rest scrolling.
import { html, nothing } from '../../core/html.js';
import { logo, teamName } from './util.js';
import { formChips } from './games.js';

const COLS = {
  short: [['w', 'W'], ['l', 'L'], ['pct', 'PCT'], ['gb', 'GB']],
  full: [['w', 'W'], ['l', 'L'], ['pct', 'PCT'], ['gb', 'GB'], ['home', 'HOME'], ['road', 'AWAY'], ['l10', 'L10'], ['diff', 'DIFF']],
};

const cell = (r, k) => ({ w: r.wins, l: r.losses, pct: r.pct && r.pct.text, gb: r.gamesBehind, home: r.home, road: r.road, l10: r.last10,
  diff: r.margin && r.margin.text != null ? r.margin.text : r.margin })[k];

/** Only what is known: a streak of W3 means the last three were wins. Newest last. */
export const formFromStreak = (s) => (s && s.type && s.count ? Array.from({ length: Math.min(5, s.count) }, () => s.type[0].toUpperCase()) : []);

/* a standings model row (app/models/stats.js) carries printed text; an RV row carries raw values. Both draw. */
const MODEL = { w: 'wText', l: 'lText', pct: 'pctText', gb: 'gbText', home: 'homeText', away: 'awayText', road: 'awayText', conference: 'conferenceText',
  last10: 'last10Text', l10: 'last10Text', streak: 'streakText', diff: 'diffText' };
const cellOf = (r, k) => ('wText' in r ? r[MODEL[k]] : cell(r, k));
const formOf = (r) => ('formKnown' in r ? (r.form || []).filter(Boolean).map((f) => f.letter).reverse() : formFromStreak(r.streak));

/** standings({rows, view, highlight, caption, columns}) rows: RV standings rows or the stats model's rows. columns:
    [{key, label}] for the number columns (the model's columns without rank and team); default W L PCT GB (+ splits).
    The team name truncates with an ellipsis before the first number column, at every width. */
export function standings({ rows, view = 'short', highlight = null, caption = 'Standings', teamHref = null, columns = null }) {
  const cols = columns ? columns.filter((c) => c.key !== 'rank' && c.key !== 'team' && c.key !== 'form').map((c) => [c.key, c.label.toUpperCase()]) : COLS[view] || COLS.short;
  const isHi = (r) => (highlight ? r.team && r.team.id === highlight : !!r.followed);
  return html`<div class=${'tbl st st--' + view}><div class="tbl-s" tabindex="0" role="region" aria-label=${caption}><table>
    <caption class="vh">${caption}</caption>
    <thead><tr><th scope="col" class="st-rank">#</th><th scope="col" class="st-team">Team</th>${view === 'form'
      ? html`<th scope="col" class="st-form">Last games</th>`
      : cols.map(([k, l]) => html`<th scope="col" class=${'st-n st-' + k}>${l}</th>`)}</tr></thead>
    <tbody>${rows.map((r) => html`<tr class=${(r.zone && r.zone !== 'out' ? 'z-' + r.zone : '') + (isHi(r) ? ' is-hi' : '') + (r.zoneEnd ? ' is-zend' : '')}>
      <td class="st-rank">${r.rankText || r.position}</td>
      <th scope="row" class="st-team"><a href=${teamHref ? teamHref(r.team) : r.href || null}>${logo(r.team, 'table')}<span class="st-name">${r.team.short || teamName(r.team)}</span></a></th>
      ${view === 'form' ? html`<td class="st-form">${formChips(formOf(r), { label: r.team.short || teamName(r.team) })}</td>`
        : cols.map(([k]) => html`<td class=${'st-n st-' + k}>${cellOf(r, k) == null ? '-' : cellOf(r, k)}</td>`)}
    </tr>`)}</tbody></table></div></div>`;
}

/** legend(items:[{zone, label}]) */
export const legend = (items) => html`<ul class="lgd">${items.map((i) => html`<li><span class=${'lgd-d z-' + i.zone}></span>${i.label}</li>`)}</ul>`;

/** statTable({caption, columns:[{key,label}], sections:[{label, rows:[{name, sub, cells, reason}]}], totals, sort}) */
export function statTable({ caption, columns, sections, totals = null, sort = null }) {
  const head = (label) => html`<tr class="tb-h"><th scope="col" class="tb-name">${label}</th>${columns.map((c) => html`<th scope="col" class=${c.key === sort ? 'is-sort' : ''}>${c.label}</th>`)}</tr>`;
  const row = (r, total = false) => (r.reason
    ? html`<tr class="tb-r is-dnp"><th scope="row" class="tb-name">${r.name}</th><td class="tb-span" colspan=${columns.length}>${r.reason}</td></tr>`
    : html`<tr class=${'tb-r' + (total ? ' is-total' : '')}><th scope="row" class="tb-name">${r.name}${r.sub ? html`<span class="tb-sub">${r.sub}</span>` : nothing}</th>
      ${columns.map((c) => html`<td class=${c.key === sort ? 'is-sort' : ''}>${r.cells[c.key] == null ? '-' : r.cells[c.key]}</td>`)}</tr>`);
  return html`<div class="tbl tb"><div class="tbl-s" tabindex="0" role="region" aria-label=${caption}><table><caption class="vh">${caption}</caption>
    ${sections.map((s) => html`<tbody>${head(s.label)}${s.rows.map((r) => row(r))}</tbody>`)}
    ${totals ? html`<tbody>${row(totals, true)}</tbody>` : nothing}</table></div></div>`;
}
