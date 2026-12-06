// Player quick card (round 4): a bottom sheet that opens on a tap on a player in a list (box score, game leaders, lineup,
// roster, stats leaders, search results). Three clearly separate blocks under the hero: the raised season box, the About
// facts with divider lines, and the season averages table on its own inset panel; then View profile and Follow.
//
//   openPlayerCard(league, id, seed)   seed (optional, shown until the player loads): {name: 'Deni Avdija' or the kit's
//                                      name object, photo, team (a team model, for the colour and logo), position, number}
//   installPlayerCards()               one listener for the whole app: on the Game, Team, Stats and Search screens a tap
//                                      on a link to a player page opens the card instead of leaving the page. The card's
//                                      own "View profile" goes to the page. A link marked data-direct is left alone.
// Unrivaled players have their own pages and data; they are not carded (their links are #unr/player/...).
import { html, nothing } from '../../core/html.js';
import { load, peek } from '../../core/data.js';
import * as follows from '../../core/follows.js';
import { openSheet } from '../overlay.js';
import { teamStyle, teamColors } from '../../ui/color.js';
import { cutoutOk } from '../../ui/photo.js';
import { player as playerModel, quickCard } from '../../models/player.js';
import { logo } from './util.js';
import { avatar } from './avatar.js';

const CARD_PAGES = ['game', 'team', 'stats', 'search'];
const LEAGUES = ['nba', 'wnba', 'ncaam', 'ncaaw'];
const hide = (e) => { e.currentTarget.hidden = true; const h = e.currentTarget.closest('.qc-hero'); if (h) h.classList.add('is-nocut'); };

function fromSeed(league, id, seed) {
  const s = seed || {}; const n = typeof s.name === 'string' ? { full: s.name } : s.name || {};
  const full = n.full || [n.first, n.last].filter(Boolean).join(' ') || null;
  const parts = full ? full.split(' ') : [];
  const first = n.first || (parts.length > 1 ? parts[0] : null), last = n.last || (parts.length > 1 ? parts.slice(1).join(' ') : full);
  return { id: String(id), league, href: `#player/${league}/${id}`, name: full, first, last, team: s.team || null,
    player: { name: { full, first, last, initials: n.initials }, photo: s.photo || null, jersey: s.number ? String(s.number).replace('#', '') : null },
    metaText: [s.position, s.number ? '#' + String(s.number).replace('#', '') : null].filter(Boolean), bodyText: [], seasonText: null, stats: [], about: [], table: { columns: [], rows: [] } };
}
const faceOf = (c) => (c.player && c.player.name && typeof c.player.name === 'object' ? c.player
  : { name: { full: c.name, first: c.first, last: c.last, initials: c.player && c.player.initials }, photo: c.player && c.player.photo, jersey: c.player && c.player.number ? c.player.number.replace('#', '') : null });

/** quickCardView({card, state, following, onFollow, onClose}): the sheet's body. state: 'loading' | 'ready' | 'error'. */
export function quickCardView({ card: c, state = 'ready', following = false, onFollow = null, onClose = null, onProfile = null }) {
  const face = faceOf(c); const cut = cutoutOk(face.photo);
  const dot = (a) => a.join(' · ');
  return html`<div class="qc" role="dialog" aria-modal="true" aria-label=${c.name || 'Player'}>
    <div class=${'qc-hero tc' + (cut ? '' : ' is-nocut') + (teamColors(c.team) ? '' : ' is-noteam')} style=${teamStyle(c.team)}>
      <button type="button" class="qc-grab" aria-label="Close" @click=${onClose}><span aria-hidden="true"></span></button>
      <span class="qc-wedge" aria-hidden="true"><span class="qc-ring"></span>${c.team ? html`<span class="qc-wmk">${logo(c.team, 'big')}</span>` : nothing}</span>
      ${cut ? html`<span class="qc-cut" aria-hidden="true"><img src=${face.photo} alt="" width="600" height="436" decoding="async" @error=${hide}></span>` : nothing}
      <span class="qc-disc" aria-hidden="true">${avatar(face, c.team, 'xl', { ring: true })}</span>
      <div class="qc-tx">
        <h2 class=${'qc-name' + ((c.last || '').length > 11 ? ' is-long' : '')}>${c.first ? html`<span class="qc-fn">${c.first}</span>` : nothing}<span class="qc-ln">${c.last || c.name || ''}</span></h2>
        ${c.metaText.length ? html`<p class="qc-meta">${dot(c.metaText)}</p>` : nothing}
        ${c.bodyText.length ? html`<p class="qc-meta">${dot(c.bodyText)}</p>` : nothing}
      </div>
    </div>
    ${c.stats.length ? html`<div class="qc-box">${c.seasonText ? html`<p class="qc-sl">${c.seasonText}</p>` : nothing}
      <dl class="qc-qs">${c.stats.map((s) => html`<div><dd>${s.text}</dd><dt>${s.label}</dt></div>`)}</dl></div>`
      : state === 'loading' ? html`<div class="qc-box qc-box--wait" aria-busy="true"><p class="qc-sl">Loading</p></div>`
      : html`<div class="qc-box qc-box--wait"><p class="qc-sl">${state === 'error' ? 'This player could not be loaded' : 'No games yet this season'}</p></div>`}
    ${c.about.length ? html`<h3 class="qc-h">About</h3><dl class="qc-bio">${c.about.map((b) => html`<div><dt>${b.label}</dt><dd>${b.text}</dd></div>`)}</dl>` : nothing}
    ${c.table.rows.length ? html`<h3 class="qc-h">Season averages</h3>
      <div class="qc-avg"><table><caption class="vh">Season averages</caption>
        <thead><tr><th scope="col">Season</th>${c.table.columns.map((l) => html`<th scope="col">${l}</th>`)}</tr></thead>
        <tbody>${c.table.rows.map((r) => html`<tr class=${r.current ? 'is-cur' : ''}><th scope="row">${r.season}</th>${r.cells.map((v) => html`<td>${v == null ? '-' : v}</td>`)}</tr>`)}</tbody></table></div>` : nothing}
    <div class="qc-btns"><a class="qc-btn" href=${c.href} data-direct @click=${onProfile}>View profile</a>
      <button type="button" class=${'qc-btn qc-btn--p' + (following ? ' is-on' : '')} aria-pressed=${following ? 'true' : 'false'} ?disabled=${!onFollow} @click=${onFollow}>${following ? 'Following' : 'Follow'}</button></div>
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
  const cardOf = () => { const m = st.raw ? playerModel(st.raw) : null; return (m && quickCard(m)) || fromSeed(league, id, seed); };
  const follow = () => { if (!st.raw) return; follows.togglePlayer(follows.snapshot(league, st.raw.header.player, st.raw.header.team)); sheet.update(); };
  /* View profile: close the sheet first (that pops its history entry), then go, so one Back returns to this list */
  const toProfile = (e) => {
    if (e) e.preventDefault();
    let went = false; const go = () => { if (went) return; went = true; removeEventListener('popstate', go); location.hash = `#player/${league}/${id}`; };
    addEventListener('popstate', go); setTimeout(go, 350);
    sheet.close();
  };
  const sheet = openSheet(() => quickCardView({ card: cardOf(), state: st.state, following: follows.hasPlayer(league, id), onFollow: st.raw ? follow : null,
    onClose: () => sheet.close(), onProfile: toProfile }), { label: 'Player card', onClose: () => { if (open === sheet) open = null; } });
  sheet.host.classList.add('ov--qc');
  open = sheet;
  load('player', league, id).then((d) => { if (sheet.closed) return; if (d && d.header && d.header.player) { st.raw = d; st.state = 'ready'; } else if (!st.raw) st.state = 'error'; sheet.update(); },
    () => { if (sheet.closed) return; if (!st.raw) st.state = 'error'; sheet.update(); });
  return sheet;
}

/* what the tapped link already shows: the picture and the name */
function seedOf(a) {
  const img = a.querySelector('img.shot'); const name = a.querySelector('.sr-name, .lr-title, .sq-n, .tp-row-n, .ldr-n');
  const label = name ? name.textContent.trim() : null;
  return { name: label || null, photo: img ? img.getAttribute('src') : null };
}

let installed = false;
export function installPlayerCards(root = document) {
  if (installed) return;
  installed = true;
  root.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target && e.target.closest ? e.target.closest('a[href^="#player/"]') : null;
    if (!a || a.hasAttribute('data-direct') || a.closest('.qc')) return;
    if (!CARD_PAGES.includes(document.documentElement.dataset.page)) return;
    const m = /^#player\/([a-z]+)\/([^/?#]+)$/.exec(a.getAttribute('href'));
    if (!m || !LEAGUES.includes(m[1])) return;
    e.preventDefault(); e.stopPropagation();
    openPlayerCard(m[1], m[2], seedOf(a));
  }, true);
}
