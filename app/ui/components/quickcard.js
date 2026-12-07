// Player quick card (round 4): a bottom sheet that opens on a tap on a player in a list (box score, game leaders, lineup,
// roster, stats leaders, search results). Three clearly separate blocks under the hero: the raised season box, the About
// facts with divider lines, and the season averages table on its own inset panel; then View profile and Follow.
//
//   openPlayerCard(league, id, seed)   seed (optional, shown until the player loads): {name: 'Deni Avdija' or the kit's
//                                      name object, photo, team (a team model, for the colour and logo), position, number}
//   installPlayerCards()               one listener for the whole app: on the Game, Team, Stats and Search screens a tap
//                                      on a link to a player page opens the card instead of leaving the page. The card's
//                                      own "View profile" goes to the page. A link marked data-direct is left alone.
//                                      Round 11: a link marked data-qc (the injury rows) opens the card on any page.
// Unrivaled players have their own pages and data; they are not carded (their links are #unr/player/...).
import { html, nothing } from '../../core/html.js';
import { load, peek } from '../../core/data.js';
import * as follows from '../../core/follows.js';
import { openSheet } from '../overlay.js';
import { teamStyle, teamColors } from '../../ui/color.js';
import { cutoutOk } from '../../ui/photo.js';
import { player as playerModel, quickCard, quickInjury } from '../../models/player.js';
import { logo } from './util.js';
import { followButton } from './chrome.js';
import { swipeDown } from '../swipedown.js';
import { avatar } from './avatar.js';
import { statusBadge } from './blocks.js';

const CARD_PAGES = ['game', 'team', 'stats', 'search'];
const LEAGUES = ['nba', 'wnba', 'ncaam', 'ncaaw'];
const hide = (e) => { e.currentTarget.hidden = true; const h = e.currentTarget.closest('.qc-hero'); if (h) h.classList.add('is-nocut'); };

/** seedCard(league, id, seed): the card drawn from what the tapped row already shows, until the player loads. */
export function seedCard(league, id, seed) {
  const s = seed || {}; const n = typeof s.name === 'string' ? { full: s.name } : s.name || {};
  const full = n.full || [n.first, n.last].filter(Boolean).join(' ') || null;
  const parts = full ? full.split(' ') : [];
  const first = n.first || (parts.length > 1 ? parts[0] : null), last = n.last || (parts.length > 1 ? parts.slice(1).join(' ') : full);
  return { id: String(id), league, href: `#player/${league}/${id}`, name: full, first, last, team: s.team || null,
    player: { name: { full, first, last, initials: n.initials }, photo: s.photo || null, jersey: s.number ? String(s.number).replace('#', '') : null },
    metaText: [s.position, s.number ? '#' + String(s.number).replace('#', '') : null].filter(Boolean), bodyText: [], injury: quickInjury(s.injury), seasonText: null, stats: [], about: [], table: { columns: [], rows: [] } };
}
const faceOf = (c) => (c.player && c.player.name && typeof c.player.name === 'object' ? c.player
  : { name: { full: c.name, first: c.first, last: c.last, initials: c.player && c.player.initials }, photo: c.player && c.player.photo, jersey: c.player && c.player.number ? c.player.number.replace('#', '') : null });

/* the last name never clips: the size steps down with its longest word, and it may take two lines */
const nameStep = (last) => { const w = Math.max(0, ...String(last || '').split(/[\s-]+/).map((x) => x.length)); return w > 11 ? ' is-xlong' : w > 8 ? ' is-long' : ''; };
/** injuryLine({statusText, severe, line}, cls): round 11, the team Injuries list's badge (Out red with a cross, Day to day
    amber) and the short line beside it. Only for a player on the injury report. Shared with the player page header. */
export const injuryLine = (inj, cls) => html`<p class=${cls}>${statusBadge(inj.statusText, inj.severe, cls + '-b')}${inj.line ? html`<span class=${cls + '-l'}>${inj.line}</span>` : nothing}</p>`;
const skel = (n, cls) => Array.from({ length: n }, () => html`<div class=${cls}><i class="sk-b qc-sk1"></i><i class="sk-b qc-sk2"></i></div>`);

/** quickCardView({card, state, following, onFollow, onClose}): the sheet's body. state: 'loading' | 'ready' | 'error'.
    Round 5: a clean team-colour panel (no wedge, ring or faded logo), the team's logo crisp beside the meta line, the
    name stepped down to fit, a shaped skeleton while the player loads, About as an even grid, the shared Follow button. */
export function quickCardView({ card: c, state = 'ready', following = false, onFollow = null, onClose = null, onRetry = null }) {
  const face = faceOf(c); const cut = cutoutOk(face.photo);
  const dot = (a) => a.join(' · ');
  const wait = state === 'loading' && !c.stats.length;
  return html`<div class="qc" role="dialog" aria-modal="true" aria-label=${c.name || 'Player'}>
    <div class=${'qc-hero tc' + (cut ? '' : ' is-nocut') + (teamColors(c.team) ? '' : ' is-noteam')} style=${teamStyle(c.team)}>
      <button type="button" class="qc-grab" aria-label="Close" @click=${onClose}><span aria-hidden="true"></span></button>
      ${cut ? html`<span class="qc-cut" aria-hidden="true"><img src=${face.photo} alt="" width="600" height="436" decoding="async" @error=${hide}></span>` : nothing}
      <span class="qc-disc" aria-hidden="true">${avatar(face, c.team, 'xl', { ring: true })}</span>
      <div class="qc-tx">
        <h2 class=${'qc-name' + nameStep(c.last || c.name)}>${c.first ? html`<span class="qc-fn">${c.first}</span>` : nothing}<span class="qc-ln">${c.last || c.name || ''}</span></h2>
        ${c.metaText.length || c.team ? html`<p class="qc-meta qc-meta--t">${c.team && c.team.logo ? html`<span class="qc-chip">${logo(c.team, 'xs')}</span>` : nothing}<span>${dot(c.metaText)}</span></p>` : nothing}
        ${c.injury ? injuryLine(c.injury, 'qc-inj') : nothing}
        ${c.bodyText.length ? html`<p class="qc-meta">${dot(c.bodyText)}</p>` : nothing}
      </div>
    </div>
    ${c.stats.length ? html`<div class="qc-box">${c.seasonText ? html`<p class="qc-sl">${c.seasonText}</p>` : nothing}
      <dl class="qc-qs">${c.stats.map((s) => html`<div><dd>${s.text}</dd><dt>${s.label}</dt></div>`)}</dl></div>`
      : wait ? html`<div class="qc-box qc-box--sk" role="status" aria-label="Loading"><i class="sk-b qc-sk0"></i><div class="qc-qs">${skel(4, 'qc-skc')}</div></div>
        <div class="qc-bio qc-bio--sk" aria-hidden="true">${skel(4, 'qc-skb')}</div>`
      : state === 'error' ? html`<div class="qc-box qc-box--wait" role="alert"><p class="qc-sl">This player could not be loaded</p>${onRetry ? html`<button type="button" class="qc-retry" @click=${onRetry}>Try again</button>` : nothing}</div>`
      : html`<div class="qc-box qc-box--wait"><p class="qc-sl">No games yet this season</p></div>`}
    ${c.about.length ? html`<h3 class="qc-h">About</h3><dl class=${'qc-bio' + (c.about.length === 1 ? ' qc-bio--one' : '')}>${c.about.map((b) => html`<div><dt>${b.label}</dt><dd>${b.text}</dd></div>`)}</dl>` : nothing}
    ${c.table.rows.length ? html`<h3 class="qc-h">Season averages</h3>
      <div class="qc-avg"><table><caption class="vh">Season averages</caption>
        <thead><tr><th scope="col">Season</th>${c.table.columns.map((l) => html`<th scope="col">${l}</th>`)}</tr></thead>
        <tbody>${c.table.rows.map((r) => html`<tr class=${r.current ? 'is-cur' : ''}><th scope="row">${r.season}</th>${r.cells.map((v) => html`<td>${v == null ? '-' : v}</td>`)}</tr>`)}</tbody></table></div>` : nothing}
    <div class="qc-btns"><a class="qc-btn" href=${c.href} data-direct>View profile</a>
      ${followButton({ following, onToggle: onFollow, name: c.name || '', kind: 'card', disabled: !onFollow })}</div>
  </div>`;
}

let open = null;
/** openPlayerCard(league, id, seed) -> {close} (or null when the league has no player pages here). */
export function openPlayerCard(league, id, seed = null) {
  if (!LEAGUES.includes(league) || id == null) { if (league && id != null) location.hash = `#player/${league}/${id}`; return null; }
  if (open && !open.closed) open.close();
  id = String(id);
  const st = { raw: null, state: 'loading' };
  const cached = peek('player', league, id);
  if (cached && cached.data && cached.data.header && cached.data.header.player) { st.raw = cached.data; st.state = 'ready'; }
  const cardOf = () => { const m = st.raw ? playerModel(st.raw) : null; const c = m && quickCard(m); const s = seedCard(league, id, seed);
    /* the injury the tapped report row showed stays when the player feed has none (round 11) */
    return c ? (c.injury || !s.injury ? c : { ...c, injury: s.injury }) : s; };
  const follow = () => { if (!st.raw) return; follows.togglePlayer(follows.snapshot(league, st.raw.header.player, st.raw.header.team)); sheet.update(); };
  /* View profile is a plain link: the router closes the sheet and gives the page the sheet's history entry, so one Back
     returns to the list and the tab in use stays lit (core/router.js navigate) */
  const sheet = openSheet(() => quickCardView({ card: cardOf(), state: st.state, following: follows.hasPlayer(league, id), onFollow: st.raw ? follow : null,
    onClose: () => sheet.close(), onRetry: st.state === 'error' ? fetchIt : null }), { label: 'Player card', onClose: () => { if (open === sheet) open = null; } });
  sheet.host.classList.add('ov--qc');
  swipeDown(sheet.host, () => sheet.close());
  open = sheet;
  /* m2: a failed load keeps the name the row passed and offers Try again (never a blank card) */
  function fetchIt() {
    if (!st.raw) { st.state = 'loading'; if (sheet && !sheet.closed) sheet.update(); }
    load('player', league, id).then((d) => { if (sheet.closed) return; if (d && d.header && d.header.player) { st.raw = d; st.state = 'ready'; } else if (!st.raw) st.state = 'error'; sheet.update(); },
      () => { if (sheet.closed) return; if (!st.raw) st.state = 'error'; sheet.update(); });
  }
  fetchIt();
  return sheet;
}

/* what the tapped link already shows: the picture and the name */
function seedOf(a) {
  const img = a.querySelector('img.shot'); const name = a.querySelector('.sr-name, .lr-title, .sq-n, .tp-row-n, .ldr-n, .ij-nm, .lz-nm, .ir-n, .fw-inj-n, .rr-n, .dc-n');
  const label = name ? name.textContent.trim() : null;
  const more = a.rvSeed || {};   // rows that know the team (and roster rows the name and photo) hand it over (.rvSeed on the link)
  return { name: more.name || label || null, photo: more.photo || (img ? img.getAttribute('src') : null), team: more.team || null, position: more.position || null, number: more.number || null, injury: more.injury || null };
}

let installed = false;
export function installPlayerCards(root = document) {
  if (installed) return;
  installed = true;
  root.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target && e.target.closest ? e.target.closest('a[href^="#player/"]') : null;
    if (!a || a.hasAttribute('data-direct') || a.closest('.qc')) return;
    if (!a.hasAttribute('data-qc') && !CARD_PAGES.includes(document.documentElement.dataset.page)) return;
    const m = /^#player\/([a-z]+)\/([^/?#]+)$/.exec(a.getAttribute('href'));
    if (!m || !LEAGUES.includes(m[1])) return;
    e.preventDefault(); e.stopPropagation();
    openPlayerCard(m[1], m[2], seedOf(a));
  }, true);
}
