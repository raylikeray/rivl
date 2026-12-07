// Round 12, stream R: the coach card (a bottom sheet in the player quick card's style) and the team Roster's Transactions
// view (Sofascore's Arrivals and Departures, frames 113777_*).
//
//   coachRow({league, team, coach, data, onOpen})    the roster's coach card: face (ESPN's coach photo when RV.coach
//                                                     found one for this exact name and team, else initials), name, Coach
//   openCoachCard(league, team, coach)               the sheet: photo, name, team, this season's record, career record,
//                                                     playoffs, seasons with the team, age, birthplace. Only what ESPN has.
//   transactionsView({entry, side, onSide})          Arrivals | Departures, one card of rows: face on the white disc, name,
//                                                     from logo, arrow, to logo, date when known, the move (Signed, Traded..)
import { html, nothing, key } from '../../core/html.js';
import { load, peek } from '../../core/data.js';
import { openSheet } from '../overlay.js';
import { teamStyle, teamColors } from '../../ui/color.js';
import { swipeDown } from '../swipedown.js';
import { avatar } from './avatar.js';
import { logo } from './util.js';
import { glyph } from './glyphs.js';
import { empty, skeleton } from './blocks.js';

const faceOf = (c, photo) => ({ name: { full: c.name, initials: c.initials || null }, photo: photo || null });

/** the coach card on the roster: a button that opens the coach sheet */
export function coachRow({ coach: c, data = null, onOpen, extra = nothing }) {
  if (!c) return nothing;
  const photo = (data && data.photo) || c.photo || null;
  return html`<section class="card rr-coach" aria-label="Coach"><button type="button" class="rr co-row" @click=${onOpen} aria-label=${'Coach ' + c.name + ', open the coach card'}>
    <span class="rr-a">${avatar(faceOf(c, photo), null, 'm', { cover: true })}</span>
    <span class="rr-tx"><span class="rr-n">${c.name}</span><span class="rr-s"><span>Coach</span>${extra}</span></span>
    <span class="co-go" aria-hidden="true">${glyph('chevronRight', { cls: 'gly gly--s' })}</span></button></section>`;
}

const nameParts = (full) => { const w = String(full || '').trim().split(/\s+/); return w.length > 1 ? [w[0], w.slice(1).join(' ')] : [null, full || '']; };

/** seasonText(season, teamRecord) -> this season's record as the card shows it (round 12 audit m2). The coach's record
    and the team header's record come from two ESPN answers fetched at different times, so one can be a game or two
    behind (18-5 against 17-5). When they are that close, the card shows the team record the header shows, so the page
    never says two things; a bigger gap is a real difference (a coach who took over mid season) and keeps the coach's
    own. Pure, for tests. */
export function seasonText(season, teamRecord) {
  if (!season) return null;
  const m = /^(\d+)-(\d+)$/.exec(String(teamRecord || '').trim());
  if (!m || season.label === 'Last season' || season.wins == null || season.losses == null) return season.text;
  const gap = Math.abs(+m[1] - season.wins) + Math.abs(+m[2] - season.losses);
  return gap > 0 && gap <= 2 ? `${+m[1]}-${+m[2]}` : season.text;
}

/** coachCardView({league, team, coach, data, state, onClose, teamRecord}) */
export function coachCardView({ team, coach: c, data: d, state = 'ready', onClose = null, teamRecord = null }) {
  const [first, last] = nameParts((d && d.name) || c.name);
  const photo = (d && d.photo) || c.photo || null;
  const stats = d ? [d.season ? { label: d.season.label === 'Last season' ? 'Last season' : 'This season', text: seasonText(d.season, teamRecord) } : null,
    d.career ? { label: 'Career', text: d.career.text } : null, d.playoffs ? { label: 'Playoffs', text: d.playoffs.text } : null,
    d.yearsWithTeam != null ? { label: 'Seasons here', text: String(d.yearsWithTeam) } : null].filter(Boolean) : [];
  const about = d ? [d.age != null ? { label: 'Age', text: d.age + ' yrs' } : null, d.birthplace ? { label: 'Born in', text: d.birthplace } : null].filter(Boolean) : [];
  const wait = state === 'loading' && !d;
  return html`<div class="qc co" role="dialog" aria-modal="true" aria-label=${(c.name || 'Coach') + ', coach'}>
    <div class=${'qc-hero tc is-nocut' + (teamColors(team) ? '' : ' is-noteam')} style=${teamStyle(team)}>
      <button type="button" class="qc-grab" aria-label="Close" @click=${onClose}><span aria-hidden="true"></span></button>
      <span class="qc-disc" aria-hidden="true">${avatar(faceOf(c, photo), team, 'xl', { ring: true, cover: true })}</span>
      <div class="qc-tx">
        <h2 class="qc-name">${first ? html`<span class="qc-fn">${first}</span>` : nothing}<span class="qc-ln">${last}</span></h2>
        <p class="qc-meta qc-meta--t">${team && team.logo ? html`<span class="qc-chip">${logo(team, 'xs')}</span>` : nothing}<span>${['Head coach', team && (team.short || team.name)].filter(Boolean).join(' · ')}</span></p>
      </div>
    </div>
    ${stats.length ? html`<div class="qc-box"><dl class="qc-qs">${stats.map((s) => html`<div><dd>${s.text}</dd><dt>${s.label}</dt></div>`)}</dl></div>`
      : wait ? html`<div class="qc-box qc-box--sk" role="status" aria-label="Loading"><i class="sk-b qc-sk0"></i></div>`
      : html`<div class="qc-box qc-box--wait"><p class="qc-sl">${state === 'error' ? 'The coach record could not be loaded' : 'No coaching record from ESPN'}</p></div>`}
    ${about.length ? html`<h3 class="qc-h">About</h3><dl class=${'qc-bio' + (about.length === 1 ? ' qc-bio--one' : '')}>${about.map((b) => html`<div><dt>${b.label}</dt><dd>${b.text}</dd></div>`)}</dl>` : nothing}
    <div class="qc-btns"><button type="button" class="qc-btn" @click=${onClose}>Close</button></div>
  </div>`;
}

let open = null;
/** openCoachCard(league, team, coach, teamRecord) -> the sheet (teamRecord: the header's record, "17-5") */
export function openCoachCard(league, team, c, teamRecord = null) {
  if (!c) return null;
  if (open && !open.closed) open.close();
  const args = ['coach', league, team && team.id, c.id, c.name];
  const hit = c.id ? peek(...args) : null;
  const st = { data: hit && hit.data && !hit.data.empty ? hit.data : null, state: c.id ? 'loading' : 'ready' };
  if (st.data) st.state = 'ready';
  const sheet = openSheet(() => coachCardView({ team, coach: c, data: st.data, state: st.state, onClose: () => sheet.close(), teamRecord }), { label: 'Coach card', onClose: () => { if (open === sheet) open = null; } });
  sheet.host.classList.add('ov--qc');
  swipeDown(sheet.host, () => sheet.close());
  open = sheet;
  if (c.id) load(...args).then((d) => { if (sheet.closed) return; if (d && !d.empty) { st.data = d; st.state = 'ready'; } else st.state = d && d.error ? 'error' : 'ready'; sheet.update(); },
    () => { if (sheet.closed) return; st.state = 'error'; sheet.update(); });
  return sheet;
}

/* ---------- Transactions ---------- */
/* round 12 audit m9: a side with no team reads as words, not a grey shield: "FA" where the move is a signing, waiver,
   release or claim (the player comes from or goes to free agency), else "Unknown" */
const FA_TYPES = /sign|waive|release|claim|free agen/i;
export const sideWord = (type) => (FA_TYPES.test(type || '') ? 'FA' : 'Unknown');
const teamMark = (t, text, type) => (t ? html`<span class="tx-t" title=${t.name || t.short || ''}>${logo(t, 'xs')}</span>`
  : html`<span class="tx-tt">${text || sideWord(type)}</span>`);
const word = (t, text, type) => (t ? t.short || t.name : text || (sideWord(type) === 'FA' ? 'free agency' : 'unknown'));

function txRow(r) {
  const face = { name: { full: r.player.name }, photo: r.player.photo };
  const said = `${r.player.name}, ${r.type}, from ${word(r.from, r.fromText, r.type)} to ${word(r.to, r.toText, r.type)}${r.dateText ? ', ' + r.dateText : ''}`;
  const body = html`<span class="rr-a">${avatar(face, null, 'm')}</span>
    <span class="rr-tx"><span class="rr-n">${r.player.name}</span>
      <span class="tx-m" aria-hidden="true">${teamMark(r.from, r.fromText, r.type)}<span class="tx-ar">${glyph('chevronRight', { cls: 'gly' })}</span>${teamMark(r.to, r.toText, r.type)}${r.dateText ? html`<span class="tx-d">${r.dateText}</span>` : nothing}</span></span>
    <span class="tx-ty">${r.type}</span>`;
  return key(r.key, r.player.href ? html`<a class="rr tx-r" href=${r.player.href} aria-label=${said} .rvSeed=${{ name: r.player.name, photo: r.player.photo || null, team: r.to && r.to.id ? r.to : null }}>${body}</a>`
    : html`<div class="rr tx-r" role="group" aria-label=${said}>${body}</div>`);
}

/** transactionsView({entry, side ('in' | 'out'), onSide}) */
export function transactionsView({ entry, side = 'in', onSide }) {
  const d = entry && entry.data;
  const seg = html`<div class="tx-sw"><div class="seg" role="radiogroup" aria-label="Transactions">${[['in', 'Arrivals'], ['out', 'Departures']].map(([k, l]) => html`
    <button type="button" role="radio" class="seg-i" aria-checked=${side === k ? 'true' : 'false'} @click=${() => onSide(k)}>${l}${d && !d.empty ? html` <span class="tx-n">${(k === 'in' ? d.arrivals : d.departures).length}</span>` : nothing}</button>`)}</div></div>`;
  if (!d || (entry.status === 'loading' && !d)) return html`<div class="stack">${seg}<section class="card" aria-label="Transactions">${skeleton('list', 5)}</section></div>`;
  if (d.error && d.empty) return html`<div class="stack">${seg}<section class="card" aria-label="Transactions">${empty(d.error.code === 'feed' ? 'Transactions did not load' : 'No transactions for this team')}</section></div>`;
  const rows = side === 'in' ? d.arrivals : d.departures;
  return html`<div class="stack">${seg}
    <section class="card tx" aria-label=${side === 'in' ? 'Arrivals' : 'Departures'}>${rows.length ? rows.map(txRow) : empty(side === 'in' ? 'No arrivals' : 'No departures')}</section>
    ${d.note ? html`<p class="pf-note">${d.note}</p>` : d.source === 'feed' ? html`<p class="pf-note">From ESPN's transactions list. Re-signings and extensions are not moves and are left out.</p>` : nothing}</div>`;
}
