// Pieces the Stats, Search and Settings screens add to the kit, in FotMob's language: league marks, the season
// dropdown pill, selection pills, the leader row (a large photo, no badge), the iOS switch, FotMob's More-page card,
// check rows, Men and Women side by side, the direct-answer card and query chips.
import { html, nothing, key } from '../../core/html.js';
import { glyph } from './glyphs.js';
import { avatar } from './avatar.js';
import { logo, darkLogoOf } from './util.js';
import { teamStyle } from '../../ui/color.js';

/* ---------- glyphs these screens need (same 24 grid, solid with knocked-out detail) ---------- */
const MORE = {
  clear: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20ZM8.7 7.3 7.3 8.7 10.6 12l-3.3 3.3 1.4 1.4 3.3-3.3 3.3 3.3 1.4-1.4-3.3-3.3 3.3-3.3-1.4-1.4-3.3 3.3Z',
  theme: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20ZM12 4.6v14.8a7.4 7.4 0 0 0 0-14.8Z',
  star: 'M12 2.6l2.9 6 6.6.8-4.9 4.6 1.3 6.5L12 17.3l-5.9 3.2 1.3-6.5-4.9-4.6 6.6-.8Z',
  eye: 'M12 5c5 0 8.6 4.2 10 7-1.4 2.8-5 7-10 7S3.4 14.8 2 12c1.4-2.8 5-7 10-7ZM12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6ZM12 10.2a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6Z',
  info: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20ZM10.9 10.4v7h2.2v-7ZM12 6.3a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8Z',
  person: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20ZM12 6a3.4 3.4 0 1 0 0 6.8A3.4 3.4 0 0 0 12 6ZM12 14.2c-2.9 0-5.3 1.4-6.2 3.4a7.9 7.9 0 0 0 12.4 0c-.9-2-3.3-3.4-6.2-3.4Z',
  ball: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20ZM11.2 3.7a8.3 8.3 0 0 0-4.6 1.9 9.6 9.6 0 0 1 2.3 5.6h2.3ZM12.8 3.7v7.5h2.3a9.6 9.6 0 0 1 2.3-5.6 8.3 8.3 0 0 0-4.6-1.9ZM18.5 6.8a8 8 0 0 0-1.8 4.4h3.6a8.3 8.3 0 0 0-1.8-4.4ZM5.5 6.8a8.3 8.3 0 0 0-1.8 4.4h3.6a8 8 0 0 0-1.8-4.4ZM3.7 12.8a8.3 8.3 0 0 0 1.8 4.4 8 8 0 0 0 1.8-4.4ZM8.9 12.8a9.6 9.6 0 0 1-2.3 5.6 8.3 8.3 0 0 0 4.6 1.9v-7.5ZM12.8 12.8v7.5a8.3 8.3 0 0 0 4.6-1.9 9.6 9.6 0 0 1-2.3-5.6ZM16.7 12.8a8 8 0 0 0 1.8 4.4 8.3 8.3 0 0 0 1.8-4.4Z',
  minus: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20ZM7 11v2h10v-2Z',
};
/** g(name, cls): one of the glyphs above, or the kit's own. */
export function g(name, cls = 'gly') {
  const d = MORE[name];
  return d ? html`<svg class=${cls} viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d=${d}></path></svg>` : glyph(name, { cls });
}

/* ---------- league marks: the league's own logo, never a team's ---------- */
export { leagueMark } from './games.js';

/* ---------- the dropdown pill (FotMob's season and "Overall" pills) ---------- */
/** menuPill({label, value, options:[{key, label, short}], onPick}): a native picker dressed as FotMob's pill with a chevron;
    the pill shows the option's short name when it has one ("ACC"), the list the full one. */
export function menuPill({ label, value, options, onPick = null }) {
  const cur = options.find((o) => o.key === value) || options[0];
  return html`<label class="mp"><span class="mp-t">${cur ? cur.short || cur.label : ''}</span>${glyph('chevronDown', { cls: 'gly gly--s' })}
    <select class="mp-s" aria-label=${label} .value=${value} @change=${(e) => onPick && onPick(e.target.value)}>${options.map((o) => html`
      <option value=${o.key} ?disabled=${o.disabled}>${o.label}</option>`)}</select></label>`;
}

/** choicePills([{key, label}], selected, onPick, label): FotMob's selection pills (Home / Tournament). */
export function choicePills(items, selected, onPick = null, label = 'Show') {
  return html`<div class="pills" role="tablist" aria-label=${label}>${items.map((p) => key(p.key, html`
    <button type="button" role="tab" class="pill" aria-selected=${p.key === selected ? 'true' : 'false'} @click=${onPick ? () => onPick(p.key) : null}>${p.label}</button>`))}</div>`;
}

/** toolRow(left, right): the row of controls above a card (segmented beside a dropdown pill). */
export const toolRow = (...parts) => html`<div class="tools">${parts.filter(Boolean)}</div>`;

/* ---------- a school: its logo, or its first letter in a disc of the same size when no logo is known ---------- */
/* a logo that fails leaves the letter disc showing */
const noLogo = (e) => { const img = e.currentTarget; img.hidden = true; img.parentElement.classList.add('is-none'); };
/** schoolMark({team, logo, name}, size): the school's logo straight on the surface (its dark-page art on a dark page);
    with no logo, or one that fails, the school's first letter in a disc of the same size. */
export function schoolMark({ team = null, logo: src = null, name = '' }, size = 'xs') {
  const url = (team && team.logo) || src; const dark = team ? darkLogoOf(team) : null;
  return html`<span class=${'scm scm--' + size + (url ? '' : ' is-none')} aria-hidden="true"><span class="scm-i">${String(name || '?').trim().charAt(0).toUpperCase()}</span>${url
    ? html`<img class=${'scm-l' + (dark && dark !== url ? ' logo-l' : '')} src=${url} alt="" loading="lazy" decoding="async" @error=${noLogo}>${dark && dark !== url
      ? html`<img class="scm-l logo-d" src=${dark} alt="" loading="lazy" decoding="async" @error=${(e) => { e.currentTarget.hidden = true; }}>` : nothing}` : nothing}</span>`;
}
/** commitLine({commitment} | {statusText}): a recruit's commitment, one style everywhere: school mark and school name
    (no nickname), wrapping to two lines rather than cut; "Uncommitted" in the same size on the same line. */
export function commitLine(r) {
  const c = r.commitment;
  return c ? html`<span class="rc-c">${schoolMark({ team: c.team, logo: c.logo, name: c.name })}<span class="rc-n">${c.name}</span></span>`
    : html`<span class="rc-c rc-c--o"><span class="rc-n">${r.statusText}</span></span>`;
}

/* ---------- the leader row: FotMob's player stats list ---------- */
/** face(player, team): the round photo, large enough to know the face (round 5: no team crest on its corner, it covered
    faces; the team is in the line under the name). No photo: a clean initials disc of the same size. */
export function face(player, team, size = 'm') {
  return html`<span class=${'fbg fbg--' + size}>${avatar(player, team, 'm')}</span>`;
}
/** statRow({rank, player, team, title, sub, value, top, href, lined}): rank, face, name (team under), value; the No. 1
    value sits in a pill in its team's colour (accent when the colour is unknown), as FotMob's top stats. */
export function statRow({ rank = null, player, team, title, sub = null, value, top = false, href = null, extra = null, lined = false, compact = false }) {
  const body = html`${rank != null ? html`<span class="sr-rank">${rank}</span>` : nothing}${face(player, team)}
    <span class="sr-text"><span class="sr-name">${title}</span>${sub ? html`<span class="sr-sub">${sub}</span>` : nothing}</span>
    ${extra ? html`<span class="sr-extra">${extra}</span>` : nothing}
    ${top && team && team.color ? html`<span class="sr-v is-top tc" style=${teamStyle(team)}>${value}</span>` : html`<span class=${'sr-v' + (top ? ' is-top' : '')}>${value}</span>`}`;
  const c = 'sr' + (lined ? ' sr--list' : '') + (compact ? ' sr--top' : '');
  return href ? html`<a class=${c} href=${href} .rvSeed=${team ? { team } : null}>${body}</a>` : html`<div class=${c}>${body}</div>`;
}

/** seeAll(href|onClick): FotMob's centred accent "See all" line at a card's foot. */
export const seeAll = ({ href = null, onClick = null, label = 'See all' }) => (href
  ? html`<a class="sa" href=${href}>${label}</a>` : html`<button type="button" class="sa" @click=${onClick}>${label}</button>`);

/** note(text): a quiet line at a card's foot (a qualifier, a source). */
export const footNote = (text) => (text ? html`<p class="fnote">${text}</p>` : nothing);

/* ---------- Settings: FotMob's More page ---------- */
/** setCard({icon, title, sub, body, id, href}): icon left, title 17, subtitle 15 grey; body rows under it. */
export function setCard({ icon, title, sub = null, body = nothing, id = null, href = null, trail = nothing }) {
  const head = html`<span class="set-ico">${g(icon)}</span><span class="set-tx"><span class="set-t">${title}</span>${sub ? html`<span class="set-s">${sub}</span>` : nothing}</span>${trail}`;
  return html`<section class="card set" id=${id} aria-label=${title}>${href ? html`<a class="set-h" href=${href}>${head}</a>` : html`<div class="set-h">${head}</div>`}${body}</section>`;
}
/** checkRow({label, sub, on, onPick}): a choice in a card; the chosen one has the accent check circle. */
export function checkRow({ label, sub = null, on = false, onPick = null, lead = nothing, name = 'choice' }) {
  return html`<button type="button" class="ck" role="radio" aria-checked=${on ? 'true' : 'false'} data-group=${name} @click=${onPick}>
    ${lead}<span class="ck-tx"><span class="ck-t">${label}</span>${sub ? html`<span class="ck-s">${sub}</span>` : nothing}</span>
    <span class=${'ck-c' + (on ? ' is-on' : '')} aria-hidden="true">${on ? glyph('check', { cls: 'gly' }) : nothing}</span></button>`;
}
/** linkRow({label, sub, onClick}): a row in a card that leaves the card (a caret at the end), such as the design switch. */
export function linkRow({ label, sub = null, onClick = null }) {
  return html`<button type="button" class="ck lk" @click=${onClick}><span class="ck-tx"><span class="ck-t">${label}</span>${sub ? html`<span class="ck-s">${sub}</span>` : nothing}</span>
    <span class="lk-c" aria-hidden="true">${glyph('chevronRight', { cls: 'gly' })}</span></button>`;
}
/** toggle({label, sub, on, onToggle}): a row with the iOS switch (accent when on). */
export function toggle({ label, sub = null, on = false, onToggle = null }) {
  return html`<label class="tg"><span class="ck-tx"><span class="ck-t">${label}</span>${sub ? html`<span class="ck-s">${sub}</span>` : nothing}</span>
    <input class="tg-in" type="checkbox" role="switch" .checked=${on} @change=${onToggle}><span class="tg-s" aria-hidden="true"></span></label>`;
}

/* ---------- Search ---------- */
/** chips([{label, query}], onPick): query chips (alternatives, suggestions, recent). */
export const chips = (items, onPick, label = 'Try') => html`<div class="pills chips" role="list" aria-label=${label}>${items.map((c) => html`
  <button type="button" class="pill" role="listitem" @click=${() => onPick(c)}>${c.label}</button>`)}</div>`;

/** schoolPair(item): a school's Men and Women programmes side by side, always Men left, each labelled. */
export function schoolPair({ school, sides, asked = null }) {
  const cell = (s, label) => (s
    ? html`<a class=${'sp-c' + (asked === label ? ' is-asked' : '')} href=${s.href}>
        <span class="sp-l">${label}</span>${logo(s.team, 'list')}
        <span class="sp-rec">${[s.rankText, s.recordText].filter(Boolean).join(', ') || ' '}</span>
        ${s.stateText || s.emptyText ? html`<span class="sp-st">${s.stateText || s.emptyText}</span>` : nothing}</a>`
    : html`<span class="sp-c is-none"><span class="sp-l">${label}</span><span class="sp-st">No team</span></span>`);
  return html`<div class="sp"><p class="sp-h">${school}</p><div class="sp-row">${cell(sides[0], 'Men')}${cell(sides[1], 'Women')}</div></div>`;
}

/** answerCard({title, line, note, sourceText, href}): the direct answer, first under the field. */
export function answerCard({ title, line = null, note = null, sourceText = null, href = null }) {
  const head = html`<div class="card-h"><h2 class="card-t">${title}</h2>${href ? glyph('chevronRight', { cls: 'gly gly--s card-chev' }) : nothing}</div>`;
  return html`<section class="card ans" aria-label=${title}>${href ? html`<a class="card-ha" href=${href}>${head}</a>` : head}
    ${line ? html`<p class="ans-l">${line}</p>` : nothing}${note ? html`<p class="ans-n">${note}</p>` : nothing}
    ${sourceText ? html`<p class="fnote">${sourceText}</p>` : nothing}</section>`;
}

/* ---------- Search: the comparison card (round 5) ---------- */
/** compareCard({what ('players' | 'teams'), sides:[{player | team, team, href}], rows:[{label, values:[{text, best}]}],
    split ([n, m] names on each side of "vs", or null), basisText, line, note, sourceText, extra})
    Two sides: photos (or logos) face each other, each stat on one line with its label in the middle and the better
    value marked. More than two: a table, one column per player, the sides parted by a line. */
export function compareCard({ what = 'players', sides = [], rows = [], split = null, basisText = null, line = null, note = null, sourceText = null, extra = null, title = 'Comparison' }) {
  const isTeam = what === 'teams';
  const nameOf = (s) => (isTeam ? s.team.short || s.team.name : (s.player.name.last || s.player.name.full));
  const fullOf = (s) => (isTeam ? s.team.displayName || s.team.name : s.player.name.full);
  const head = (s, big) => html`<a class="cmp-s" href=${s.href || null} aria-label=${fullOf(s)}>
    ${isTeam ? html`<span class="cmp-lg">${logo(s.team, big ? 'head' : 'list')}</span>` : avatar(s.player, s.team, big ? 'xl' : 'm')}
    <span class="cmp-n">${big && !isTeam && s.player.name.first ? html`<span class="cmp-fn">${s.player.name.first}</span>` : nothing}<span class="cmp-ln">${nameOf(s)}</span></span>
    ${!isTeam && s.team ? html`<span class="cmp-t">${big ? logo(s.team, 'xs') : nothing}<span>${s.team.abbr || s.team.short || s.team.name}</span></span>` : nothing}
    ${isTeam && s.sub ? html`<span class="cmp-t"><span>${s.sub}</span></span>` : nothing}</a>`;
  const val = (v) => html`<span class=${'cmp-v' + (v && v.best ? ' is-best' : '')}>${v && v.text != null ? v.text : '-'}</span>`;
  const two = sides.length === 2;
  const cut = split && split.length === 2 && split[0] + split[1] === sides.length ? split[0] : 0;
  const body = two
    ? html`<div class="cmp-top">${head(sides[0], true)}<span class="cmp-vs" aria-hidden="true">vs</span>${head(sides[1], true)}</div>
      <dl class="cmp-rows">${rows.map((r) => html`<div class="cmp-r"><dd>${val(r.values[0])}</dd><dt>${r.label}</dt><dd>${val(r.values[1])}</dd></div>`)}</dl>`
    : html`<div class="cmp-x" tabindex="0" role="region" aria-label=${title}><table class=${'cmp-tb cmp-tb--' + sides.length}><caption class="vh">${title}</caption>
      <thead><tr><th scope="col"><span class="vh">Stat</span></th>${sides.map((s, i) => html`<th scope="col" class=${cut && i === cut ? 'is-cut' : ''}>${head(s, false)}</th>`)}</tr></thead>
      <tbody>${rows.map((r) => html`<tr><th scope="row">${r.short || r.label}</th>${r.values.map((v, i) => html`<td class=${cut && i === cut ? 'is-cut' : ''}>${val(v)}</td>`)}</tr>`)}</tbody></table></div>`;
  return html`<section class=${'card cmp' + (two ? ' cmp--two' : '')} aria-label=${title}>
    ${basisText ? html`<p class="cmp-b">${basisText}</p>` : nothing}
    ${body}
    ${extra || nothing}
    ${line ? html`<p class="cmp-l">${line}</p>` : nothing}${note ? html`<p class="ans-n">${note}</p>` : nothing}
    ${sourceText ? html`<p class="fnote">${sourceText}</p>` : nothing}</section>`;
}
