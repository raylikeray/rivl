// Stat table: Name and PTS pinned, the other columns scroll behind a fade, a More button when they overflow.
// Sections (Starters, Bench) repeat the column heads; Totals sits on the raised fill; DNP spans the stat columns.
import { html, nothing } from '../../core/html.js';
import { icon } from './util.js';

const sentence = (t) => (t && t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t);
const end = (button = false) => html`<td class="tbl-end" aria-hidden=${button ? null : 'true'}>${button
  ? html`<button class="tbl-more ib" type="button" aria-label="More columns" @click=${more}>${icon('caret-right')}</button>` : nothing}</td>`;

const more = (e) => {
  const wrap = e.currentTarget.closest('.tbl').querySelector('.tbl-s');
  wrap.scrollBy({ left: wrap.clientWidth * 0.6, behavior: 'smooth' });
};
const onScroll = (e) => {
  const s = e.currentTarget;
  s.parentElement.toggleAttribute('data-end', s.scrollLeft + s.clientWidth >= s.scrollWidth - 2);
};

function head(columns, label, sort, first) {
  return html`<tr class="tbl-h">
    <th scope="col" class="tbl-name">${label}</th>
    ${columns.map((c, i) => html`<th scope="col" class=${(i === 0 ? 'tbl-pin ' : '') + (c.key === sort ? 'is-sort' : '')} title=${c.long || null}
      aria-sort=${c.key === sort ? 'descending' : null}>${c.label}${c.key === sort ? icon('arrows-down-up', { size: 's' }) : nothing}</th>`)}
    ${end(first)}
  </tr>`;
}

function row(r, columns) {
  if (r.reason) {
    return html`<tr class="tbl-r is-dnp"><th scope="row" class="tbl-name">${r.name}</th>
      <td class="tbl-pin">-</td><td class="tbl-span" colspan=${columns.length - 1}>${sentence(r.reason)}</td>${end()}</tr>`;
  }
  return html`<tr class=${'tbl-r' + (r.total ? ' is-total' : '')}>
    <th scope="row" class="tbl-name">${r.name}${r.sub ? html`<span class="tbl-sub">${r.sub}</span>` : nothing}</th>
    ${columns.map((c, i) => html`<td class=${i === 0 ? 'tbl-pin' : ''}>${r.cells[c.key] == null ? '-' : r.cells[c.key]}</td>`)}
    ${end()}
  </tr>`;
}

/** statTable({caption, columns:[{key,label,long}], sections:[{label, rows:[{name, sub, cells:{key:text}, reason}]}],
    totals:{name, cells}, sort}). The first column after the name is pinned (PTS, by the shared column order). */
export function statTable({ caption, columns, sections, totals = null, sort = null }) {
  return html`<div class="tbl">
    <div class="tbl-s" tabindex="0" role="region" aria-label=${caption} @scroll=${onScroll}>
      <table>
        <caption class="vh">${caption}</caption>
        ${sections.map((s, i) => html`<tbody>${head(columns, s.label, sort, i === 0)}${s.rows.map((r) => row(r, columns))}</tbody>`)}
        ${totals ? html`<tbody>${row({ ...totals, total: true }, columns)}</tbody>` : nothing}
      </table>
    </div>
  </div>`;
}
