// Tables, FotMob's: the standings table (Short, Full, Form; zone bar on the card's left edge; own team highlighted)
// and the stat table (box score, game log) with the name column pinned and the rest scrolling.
import { html, nothing } from '../../core/html.js';
import { logo, teamName } from './util.js';
import { formChips } from './games.js';

const COLS = {
  short: [['w', 'W'], ['l', 'L'], ['pct', 'PCT'], ['gb', 'GB']],
  full: [['w', 'W'], ['l', 'L'], ['pct', 'PCT'], ['gb', 'GB'], ['home', 'Home'], ['road', 'Away'], ['l10', 'L10'], ['diff', 'Diff']],
};

/* games behind: the leader (and anyone level with it) reads "-", as ESPN and FotMob print it */
export const gbText = (v) => (v == null || v === '' ? null : v === '-' || +v === 0 ? '-' : String(v));
const cell = (r, k) => ({ w: r.wins, l: r.losses, pct: r.pct && r.pct.text, gb: gbText(r.gamesBehind), home: r.home, road: r.road, l10: r.last10,
  conference: r.conference, overall: r.wins != null && r.losses != null ? `${r.wins}-${r.losses}` : null, streak: r.streak && r.streak.text,
  diff: r.margin && r.margin.text != null ? r.margin.text : r.margin })[k];

/** Kept for old callers; form is never worked out from a streak any more (B5): always empty. */
export const formFromStreak = () => [];

/* a standings model row (app/models/stats.js) carries printed text; an RV row carries raw values. Both draw. */
const MODEL = { w: 'wText', l: 'lText', pct: 'pctText', gb: 'gbText', home: 'homeText', away: 'awayText', road: 'awayText', conference: 'conferenceText',
  last10: 'last10Text', l10: 'last10Text', streak: 'streakText', diff: 'diffText', overall: 'overallText', pf: 'pfText', pa: 'paText' };
const cellOf = (r, k) => ('wText' in r ? (k === 'gb' ? gbText(r.gbText) : r[MODEL[k]]) : cell(r, k));
/* the model's form is newest last already; an RV row has no results, so no chips */
const formOf = (r) => ('formKnown' in r ? (r.form || []).filter(Boolean).map((f) => f.letter) : []);
/* loading: five grey chips; results: the chips; no game played yet, or the schedule did not answer: says so */
const formCell = (r, label) => (r.formState === 'loading'
  ? html`<span class="form is-wait" role="img" aria-label=${label + ': loading results'}>${[0, 1, 2, 3, 4].map(() => html`<span class="fc fc--wait" aria-hidden="true"></span>`)}</span>`
  : formOf(r).length ? formChips(formOf(r), { label })
    : 'formKnown' in r ? html`<span class="fc-none">${r.formState === 'ready' ? 'No games yet' : 'Not available'}</span>` : nothing);

/* the whole row opens the team (FotMob): a tap anywhere but the name's own link follows it; the link stays for keyboards */
const rowTap = (to) => (e) => { if (e.defaultPrevented || e.target.closest('a')) return; location.hash = to.replace(/^#/, ''); };

/** standings({rows, view, highlight, caption, columns}) rows: RV standings rows or the stats model's rows. columns:
    [{key, label}] for the number columns (the model's columns without rank and team); default W L PCT GB (+ splits).
    The team name truncates with an ellipsis before the first number column, at every width. */
export function standings({ rows, view = 'short', highlight = null, caption = 'Standings', teamHref = null, columns = null }) {
  const cols = columns ? columns.filter((c) => c.key !== 'rank' && c.key !== 'team' && c.key !== 'form').map((c) => [c.key, c.label]) : COLS[view] || COLS.short;
  const isHi = (r) => (highlight ? r.team && r.team.id === highlight : !!r.followed);
  return html`<div class=${'tbl st st--' + view}><div class="tbl-s" tabindex="0" role="region" aria-label=${caption}><table>
    <caption class="vh">${caption}</caption>
    <thead><tr><th scope="col" class="st-rank">#</th><th scope="col" class="st-team">Team</th>${view === 'form'
      ? html`<th scope="col" class="st-form">Last 5</th>`
      : cols.map(([k, l]) => html`<th scope="col" class=${'st-c st-' + k}>${l}</th>`)}</tr></thead>
    <tbody>${rows.map((r) => { const to = teamHref ? teamHref(r.team) : r.href || null; return html`<tr class=${(r.zone && r.zone !== 'out' ? 'z-' + r.zone : '') + (isHi(r) ? ' is-hi' : '') + (r.zoneEnd ? ' is-zend' : '') + (to ? ' is-link' : '')} @click=${to ? rowTap(to) : null}>
      <td class="st-rank">${r.rankText || r.position}</td>
      <th scope="row" class="st-team"><a href=${to}>${logo(r.team, 'table')}<span class="st-name">${r.team.short || teamName(r.team)}</span></a></th>
      ${view === 'form' ? html`<td class="st-form">${formCell(r, r.team.short || teamName(r.team))}</td>`
        : cols.map(([k]) => html`<td class=${'st-c st-' + k}>${cellOf(r, k) == null ? '-' : cellOf(r, k)}</td>`)}
    </tr>`; })}</tbody></table></div></div>`;
}

/** legend(items:[{zone, label}]) */
export const legend = (items) => html`<ul class="lgd">${items.map((i) => html`<li><span class=${'lgd-d z-' + i.zone}></span>${i.label}</li>`)}</ul>`;

/** statTable({caption, columns:[{key,label}], sections:[{label, rows:[{name, sub, cells, reason, onTap}]}], totals, sort}) */
export function statTable({ caption, columns, sections, totals = null, sort = null, onSort = null, sortDir = 'desc' }) {
  /* round 5, stream T: onSort makes each column head a button (Sofascore's sortable box score: the picked column again
     flips the order); a cell may be a template (the rating box) */
  const headCell = (c) => (onSort
    ? html`<th scope="col" class=${c.key === sort ? 'is-sort' : ''} aria-sort=${c.key === sort ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}><button type="button" class="tb-sort" @click=${() => onSort(c.key)} aria-label=${'Sort by ' + (c.long || c.label)}>${c.label}</button></th>`
    : html`<th scope="col" class=${c.key === sort ? 'is-sort' : ''}>${c.label}</th>`);
  const head = (label) => html`<tr class="tb-h"><th scope="col" class="tb-name">${label}</th>${columns.map(headCell)}</tr>`;
  const row = (r, total = false) => (r.reason
    ? html`<tr class="tb-r is-dnp"><th scope="row" class="tb-name">${r.name}</th><td class="tb-span" colspan=${columns.length}>${r.reason}</td></tr>`
    : html`<tr class=${'tb-r' + (total ? ' is-total' : '')}><th scope="row" class="tb-name">${r.onTap ? html`<button type="button" class="tb-pl" @click=${r.onTap}>${r.name}</button>` : r.name}${r.sub ? html`<span class="tb-sub">${r.sub}</span>` : nothing}</th>
      ${columns.map((c) => html`<td class=${c.key === sort ? 'is-sort' : ''}>${r.cells[c.key] == null ? '-' : r.cells[c.key]}</td>`)}</tr>`);
  return html`<div class="tbl tb"><div class="tbl-s" tabindex="0" role="region" aria-label=${caption}><table><caption class="vh">${caption}</caption>
    ${sections.map((s) => html`<tbody>${head(s.label)}${s.rows.map((r) => row(r))}</tbody>`)}
    ${totals ? html`<tbody>${row(totals, true)}</tbody>` : nothing}</table></div></div>`;
}
