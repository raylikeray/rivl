// Games: FotMob's league card with match rows, the live mark, form chips and the "Who will win" card.
// Match row, FotMob layout with basketball's order (Ray, Dec 5: no left status column): away name right-aligned, logo,
// the centre column (status above the score, or the tip time), logo, home name. Basketball adds each team's record in quiet grey under its name.
// Rows take RV game rows or the models' game rows (models/util.gameRow): both shapes are read here.
import { html, nothing, key } from '../../core/html.js';
import { gameColors, sideStyle } from '../../ui/color.js';
import { logo, timeParts, teamName, rowName, shortName } from './util.js';
import { glyph } from './glyphs.js';
import { hides, reveal } from '../../core/spoiler.js';

/** showScore(id, {short}): Hide scores' "Tap to show score" control: shows this one game for the session. Inside a link
    it stops the tap there, so the link is not followed. short: "Show" in a table cell (the full words in its label). */
export const showScore = (id, { short = false } = {}) => (id == null ? nothing : html`<button type="button" class=${'sc-show' + (short ? ' sc-show--s' : '')}
  aria-label="Tap to show score" @click=${(e) => { e.preventDefault(); e.stopPropagation(); reveal(id); }}>${short ? 'Show' : 'Tap to show score'}</button>`);

const OFF = { postponed: 'Postponed', cancelled: 'Canceled', suspended: 'Suspended', delayed: 'Delayed' };

/** liveMark(text): the red live mark (dot and clock). */
export const liveMark = (text) => html`<span class="live" data-live><span class="live-dot" aria-hidden="true"></span>${text}</span>`;

/* One line per name, never wrapping: a pro team's nickname, a college's short name (ESPN's shortDisplayName, "FGCU",
   "Texas A&M-CC"); Men or Women goes in the grey line under it with the record, so the two teams of a school can never be
   mistaken and the row keeps its height. */
function team(t, role, g, gender = true, hid = false) {
  const tbd = !t || t.tbd;
  const lost = !hid && g.status === 'final' && t && (t.loser || (t.winner === false && (g.home && g.home.winner || g.away && g.away.winner)));
  const college = t && !tbd && t.gender;
  const name = tbd ? 'To be decided' : college ? shortName(t) : rowName(t);
  const sub = [college && gender ? t.gender : null, t && !hid ? t.record : null].filter(Boolean).join(', ');
  return html`<span class=${'mr-t mr-t--' + role + (lost ? ' is-lost' : '')}>
    <span class=${'mr-n' + (/^\S{6,}$/.test(name) ? ' is-word' : '')}>${t && t.rank ? html`<span class="mr-rank">${t.rank}</span>` : nothing}${name}</span>
    ${sub ? html`<span class="mr-rec">${sub}</span>` : nothing}</span>`;
}

/** The live clock in two lines: "Q3" over "4:39"; "Half" over "time". */
export function clockParts(g) {
  const c = g.clock && typeof g.clock === 'object' ? g.clock : null;
  if (c && c.periodLabel) return [c.periodLabel, c.display || ''];
  const t = String(g.clockText || g.statusText || '');
  if (/half/i.test(t)) return ['Half', 'time'];
  const m = /^(\S+)\s+(.+)$/.exec(t);
  return m ? [m[1], m[2]] : [t || 'Live', ''];
}

const timeOf = (g) => (g.start && !g.start.timeTbd && !g.timeTbd ? timeParts(g.start.time || g.start.timeText) : null);

/** The centre column, one spot in every state: the status small on top (live clock in red with the live mark, "Half",
    "Final", "Final/OT", "Postponed"), the score under it; before tip the tip time takes the score's place. */
function middle(g, result, hid = false) {
  if (hid) {
    const live = g.status === 'live';
    return html`<span class=${'mr-st' + (live ? ' is-live' : '')} ?data-live=${live}>${live ? html`<span class="live-dot" aria-hidden="true"></span>` : nothing}${live ? 'Live' : 'Final'}</span>
      ${showScore(g.id)}`;
  }
  if (g.status === 'live' || g.status === 'final') {
    const live = g.status === 'live';
    const st = live ? clockParts(g).join(' ').trim() : /OT/.test(g.statusText || '') ? 'Final/' + ((/(\d*OT)/.exec(g.statusText) || [])[1] || 'OT') : 'Final';
    const half = live && /half/i.test(st);
    return html`<span class=${'mr-st' + (live ? ' is-live' : '')} ?data-live=${live}>${live ? html`<span class="live-dot" aria-hidden="true"></span>` : nothing}${half ? 'Half' : st}</span>
      ${result ? html`<span class=${'mr-pill mr-pill--' + result}>${g.away.score} - ${g.home.score}</span>` : html`<span class="mr-score">${g.away.score} - ${g.home.score}</span>`}`;
  }
  if (OFF[g.status]) return html`<span class="mr-st">${OFF[g.status]}</span><span class="mr-score mr-score--off">-</span>`;
  /* round 4: no TV network line in a game row */
  const t = timeOf(g);
  return t ? html`<span class="mr-time">${t.digits} ${t.unit}</span>` : html`<span class="mr-time">TBD</span>`;
}

/** matchRow(game, {href, result, gender}) result: 'W' | 'L' colours the score pill from one team's side (team schedule).
    gender false leaves Men or Women out of the grey line (inside a men's or women's league card, where it says nothing). */
export function matchRow(g, { href = null, result = null, note = true, gender = true } = {}) {
  const hid = hides(g);
  const mid = middle(g, result && g.status === 'final' ? result : null, hid);
  const body = html`${team(g.away, 'away', g, gender, hid)}${logo(g.away && !g.away.tbd ? g.away : null, 'row')}
    <span class="mr-mid">${mid}</span>
    ${logo(g.home && !g.home.tbd ? g.home : null, 'row')}${team(g.home, 'home', g, gender, hid)}
    ${note && g.note ? html`<span class="mr-note">${g.note}</span>` : nothing}`;
  const label = describe(g);
  return href ? html`<a class=${'mr mr--' + g.status} href=${href} data-game=${g.id} aria-label=${label}>${body}</a>`
    : html`<div class=${'mr mr--' + g.status} role="group" aria-label=${label}>${body}</div>`;
}

/** The sentence a screen reader hears for one row. Away first, as basketball says it. */
export function describe(g) {
  const a = teamName(g.away), h = teamName(g.home);
  if (hides(g)) return `${a} at ${h}, ${g.status === 'live' ? 'live' : 'final'}, score hidden`;
  if (g.status === 'final') return `${a} ${g.away.score}, ${h} ${g.home.score}, ${(g.statusText || 'final').toLowerCase()}`;
  if (g.status === 'live') return `${a} ${g.away.score}, ${h} ${g.home.score}, ${(g.clock && g.clock.text) || g.clockText || g.statusText || 'live'}`;
  if (OFF[g.status]) return `${a} at ${h}, ${OFF[g.status].toLowerCase()}`;
  return `${a} at ${h}, ${g.start && g.start.text ? g.start.text : g.statusText || 'time to be decided'}`;
}

/** leagueCard({title, mark, games, open, onToggle, rowHref, gendered, sections, isOpen, onSection}): FotMob's league card.
    gendered: the card is one gender's (Men's or Women's college), so its rows leave Men or Women out.
    sections: [{key, label, countText, liveCount, games}] FotMob's competitions inside the card (Top 25, then
    conferences), each a header with its count that opens and closes (isOpen(key), onSection(key)). */
export function leagueCard({ title, mark = null, games, open = true, onToggle = null, rowHref = null, kicker = null, live = false, body = null, gendered = false, sections = null, isOpen = null, onSection = null, more = null, one = false, tone = null }) {
  const row = (g) => key(g.league + ':' + g.id, matchRow(g, { href: rowHref ? rowHref(g) : g.href || null, gender: !gendered }));
  const secHead = (x, on) => html`<button type="button" class="lc-sh" aria-expanded=${on ? 'true' : 'false'} @click=${onSection ? () => onSection(x.key) : null}>
      <span class="lc-st">${x.label}</span>${x.liveCount ? html`<span class="lc-sl"><span class="live-dot" aria-hidden="true"></span>${x.liveCount} live</span>` : nothing}<span class="lc-sn">${x.countText}</span>
      ${glyph(on ? 'chevronUp' : 'chevronDown', { cls: 'gly gly--s lc-chev' })}</button>`;
  const sec = (x) => { const on = isOpen ? isOpen(x.key) : true;
    return html`<div class="lc-sec">${secHead(x, on)}${on ? x.games.map(row) : nothing}</div>`; };
  const head = html`<button type="button" class="lc-h" aria-expanded=${open ? 'true' : 'false'} @click=${onToggle}>
      <span class="lc-mark">${mark}</span><span class="lc-t">${title}</span>${live ? html`<span class="live-dot" aria-hidden="true"></span>` : nothing}${kicker ? html`<span class="lc-k">${kicker}</span>` : nothing}
      ${glyph(open ? 'chevronUp' : 'chevronDown', { cls: 'gly gly--s lc-chev' })}</button>`;
  /* round 4 (Games): one card per league. Its open sections (My teams, Top 25, the big conferences), then ONE "More
     games (N)" row that opens the rest in place. more: {label, open, sections, onToggle}. tone: the league key, for the
     colour on the card's left edge. */
  if (one) {
    return html`<section class=${'card lc lc--one' + (tone ? ' lc--' + tone : '')} aria-label=${title}>
      ${head}
      ${open ? html`<div class="lc-b">${sections && sections.length ? sections.map((x) => key(x.key, sec(x))) : games.map(row)}
        ${more && more.open ? more.sections.map((x) => key(x.key, sec(x))) : nothing}
        ${more ? html`<button type="button" class="lc-more" aria-expanded=${more.open ? 'true' : 'false'} @click=${more.onToggle}>${more.open ? 'Fewer games' : more.label}${glyph(more.open ? 'chevronUp' : 'chevronDown', { cls: 'gly gly--s' })}</button>` : nothing}
        ${body || nothing}</div>` : nothing}
    </section>`;
  }
  /* M7 (busy nights): a card with competitions inside (Top 25, then conferences) is split into one card per
     competition, as FotMob does, so no single surface runs thousands of pixels; the league row heads the first */
  if (open && sections && sections.length > 1) {
    const [first, ...rest] = sections;
    return html`<section class="lc lc--split" aria-label=${title}>
      <div class="card lc-c">${head}<div class="lc-b">${sec(first)}</div></div>
      ${rest.map((x) => key(x.key, html`<div class="card lc-c lc-b">${sec(x)}</div>`))}${body ? html`<div class="card lc-c">${body}</div>` : nothing}
    </section>`;
  }
  return html`<section class=${'card lc' + (games.length > 24 ? ' is-long' : '')} aria-label=${title}>
    ${head}
    ${open ? html`<div class="lc-b">${sections && sections.length ? sections.map((x) => key(x.key, sec(x))) : games.map(row)}${body || nothing}</div>` : nothing}
  </section>`;
}

/** leagueMark(league, size): the league's own logo (NBA, WNBA, NCAA, Unrivaled), never a team's. size 'league' is the
    Games card header's (28 px). Round 5: the NCAA mark stands on a white disc with room around it in both themes (it
    was a 16 px smudge straight on the card); if the picture does not load, the league's letters take its place. */
const LEAGUE_ART = { nba: 'https://a.espncdn.com/i/teamlogos/leagues/500/nba.png', wnba: 'https://a.espncdn.com/i/teamlogos/leagues/500/wnba.png',
  ncaam: 'https://a.espncdn.com/i/espn/misc_logos/500/ncaa.png', ncaaw: 'https://a.espncdn.com/i/espn/misc_logos/500/ncaa.png' };
const LEAGUE_LETTERS = { nba: 'NBA', wnba: 'WNBA', ncaam: 'NCAA', ncaaw: 'NCAA' };
export function leagueMark(lk, size = 'flag') {
  if (lk === 'following') return html`<span class=${'logo logo--' + size + ' lm lm--star'} aria-hidden="true">${glyph('star', { cls: 'gly lm-g' })}</span>`;
  const src = LEAGUE_ART[lk];
  if (src) return html`<span class=${'logo logo--' + size + ' lm lm--' + (/^ncaa/.test(lk) ? 'ncaa' : lk)} aria-hidden="true"><img src=${src} alt="" decoding="async" @error=${(e) => { e.currentTarget.hidden = true; }}><span class="lm-tx">${LEAGUE_LETTERS[lk]}</span></span>`;
  return html`<span class=${'logo lm lm--u logo--' + size} aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 3h16v10.5c0 4.4-3.6 7.6-8 8.5-4.4-.9-8-4.1-8-8.5Z"></path>
    <path class="lm-u" d="M8.2 7h2.2v6.2a1.6 1.6 0 0 0 3.2 0V7h2.2v6.2a3.8 3.8 0 0 1-7.6 0Z"></path></svg></span>`;
}

/** formChips(results:['W','L',...], {latest}) newest last; the newest gets FotMob's underline. */
export function formChips(results, { label = 'Recent results' } = {}) {
  return html`<span class="form" role="img" aria-label=${label + ': ' + results.map((r) => (r === 'W' ? 'win' : r === 'L' ? 'loss' : 'draw')).join(', ')}>${results.map((r, i) => html`
    <span class=${'fc fc--' + r + (i === results.length - 1 ? ' is-last' : '')} aria-hidden="true">${r}</span>`)}</span>`;
}

/** whoWillWin({home, away, chance:{homePct, awayPct, live}, basis, title, reasons:[{text, team, against}], foot}): FotMob's
    "Who will win" card, two teams (away left, home right), one bar in the two teams' colours, then the reasons in plain
    words, each led by the team it favours, so one that cuts against the favourite says so. Never a line. */
export function whoWillWin({ home, away, chance, basis = null, title = 'Who will win?', reasons = [], foot = null }) {
  const c = gameColors(home, away);
  const h = Math.round(chance.homePct), a = Math.round(chance.awayPct);
  const label = `${title} ${shortName(away)} ${a} percent, ${shortName(home)} ${h} percent${chance.live ? ', live' : ''}`;
  return html`<section class="card wc" aria-label=${label}>
    <div class="card-h"><h2 class="card-t">${title}</h2>${basis ? html`<span class="card-aside">${basis}</span>` : nothing}</div>
    <div class="wc-row">
      <span class=${'wc-side' + (a > h ? ' is-fav' : '')}>${logo(away, 'table')}<span class="wc-pct">${a}%</span></span>
      <span class=${'wc-side wc-side--h' + (h > a ? ' is-fav' : '')}><span class="wc-pct">${h}%</span>${logo(home, 'table')}</span>
    </div>
    <svg class="wc-bar" aria-hidden="true" width="100%">
      <rect class="wc-a tc" style=${sideStyle(c, 'away')} x="0" y="0" height="100%" width=${a + '%'} rx="3"></rect>
      <rect class="wc-h tc" style=${sideStyle(c, 'home')} x=${a + '%'} y="0" height="100%" width=${h + '%'} rx="3"></rect>
    </svg>
    ${reasons.length ? html`<ul class="wc-why">${reasons.map((r) => html`<li class=${'wc-r' + (r.against ? ' is-against' : '')}>${r.team ? logo(r.team, 'xs') : html`<span class="logo logo--xs"></span>`}<span>${r.team ? html`<span class="wc-rt">${shortName(r.team)}:</span> ` : nothing}${r.text}</span></li>`)}</ul>` : nothing}
    ${foot ? html`<p class="wc-foot">${foot}</p>` : nothing}
  </section>`;
}
