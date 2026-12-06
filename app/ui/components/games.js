// Games: FotMob's league card with match rows, the live mark, form chips and the "Who will win" card.
// Match row, FotMob layout with basketball's order (Ray, Dec 5: no left status column): away name right-aligned, logo,
// the centre column (status above the score, or the tip time), logo, home name. Basketball adds each team's record in quiet grey under its name.
// Rows take RV game rows or the models' game rows (models/util.gameRow): both shapes are read here.
import { html, nothing, key } from '../../core/html.js';
import { gameColors, sideStyle } from '../../ui/color.js';
import { logo, timeParts, teamName, rowName, shortName } from './util.js';
import { glyph } from './glyphs.js';
import { hides, reveal } from '../../core/spoiler.js';
import { scored } from '../../core/scoreflash.js';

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

/* ---------- round 5, stream G: THE compact game row (Sofascore), shared by Games, the team schedule and the player log ----------
   Left column: the status (tip time, FT, the live clock in red with a dot) or a date over it; the two teams stacked with
   small logos (away on top, home under it with "@", none at a neutral site; a college rank as a small number before the
   name); the scores stacked and right-aligned in the same order (winner bold, loser grey); a right edge column (a W or L
   circle for one team's final, Tap to show score when Hide scores holds it, else empty). Styles: ui/schedule.css (.sr). */
const liveDot = (live) => (live ? html`<span class="live-dot" aria-hidden="true"></span>` : nothing);
/** rowWhen(top, bottom, live): the left column; bottom null draws one line. */
export const rowWhen = (top, bottom, live) => (bottom == null
  ? html`<span class="sr-when"><span class=${'sr-s sr-s--one' + (live ? ' is-live' : '')}>${liveDot(live)}${top}</span></span>`
  : html`<span class="sr-when"><span class="sr-d">${top}</span><span class=${'sr-s' + (live ? ' is-live' : '')}>${liveDot(live)}${bottom}</span></span>`);
function rowLabel(v, hid) {
  const [a, h] = v.sides;
  const vs = a.name + (h.at ? ' at ' : ' and ') + h.name;
  if (v.isPre) return vs + ', ' + [v.top, v.bottom].filter(Boolean).join(', ');
  if (hid) return vs + ', ' + (v.isLive ? 'live' : 'final') + ', score hidden';
  const sc = a.score != null && h.score != null ? ', ' + a.score + ' to ' + h.score : '';
  return vs + ', ' + (v.isLive ? 'live, ' + (v.bottom || v.top) : v.isFinal ? 'final' : (v.bottom || v.top)) + sc + (v.result ? ', ' + (v.result === 'W' ? 'won' : 'lost') : '');
}
/** rowView(v): draws a normalised row: {id, href, status, isLive, isFinal, isPre, top, bottom (null: one line),
    sides:[{team, name, rank, rec, at, score, won, lost}] (away, home), result ('W' | 'L' | null), anchor,
    line (optional: the small line over the centre), big (optional: the tip time in the centre before tip)}.
    Round 5 V (Ray: back to our row): the away team at the left (name, then its logo), the centre column (the state small
    on top, the score or the tip time under it), the home team at the right (logo, then name), a record under each name.
    A final of one team's schedule colours the score (W green, L red). Styles: ui/schedule.css (.sr--h). */
export function rowView(v) {
  const hid = hides(v);
  const showSc = !hid && (v.isLive || v.isFinal);
  const line = v.line !== undefined ? v.line : v.isPre ? (v.bottom != null ? v.top : null) : v.isLive ? (v.bottom || v.top) : [v.top, v.bottom].filter(Boolean).join(' \u00b7 ');
  const big = v.big !== undefined ? v.big : v.isPre ? (v.bottom != null ? v.bottom : v.top) : null;
  /* round 5 X (Ray: the Unrivaled hub's row): one line per side, the name in regular weight (the winner of a final a
     step stronger), a college rank small and grey before it, no record line under it */
  const side = (s, role) => html`<span class=${'sr-t sr-t--' + role + (!hid && s.lost ? ' is-lost' : '') + (!hid && s.won ? ' is-won' : '')}>${role === 'home' ? logo(s.team, 'xs') : nothing}<span class="sr-tx">
      <span class="sr-n">${s.rank ? html`<span class="sr-rank">${s.rank}</span>` : nothing}${s.name}</span></span>${role === 'away' ? logo(s.team, 'xs') : nothing}</span>`;
  const teams = html`<span class="sr-ts">${side(v.sides[0], 'away')}${side(v.sides[1], 'home')}</span>`;
  const [a, h] = v.sides;
  const sv = (s) => html`<span class=${'sr-v' + (s.won ? ' is-win' : '') + (s.lost ? ' is-lost' : '')}>${s.score == null ? '-' : s.score}</span>`;
  const centre = hid ? showScore(v.id, { short: true })
    : showSc ? html`<span class=${'sr-sc' + (v.isLive ? ' is-live' : '') + (v.result ? ' sr-pill--' + v.result : '')}>${sv(a)}<span class="sr-dash" aria-hidden="true">-</span>${sv(h)}</span>`
    : html`<span class="sr-tip">${big || 'TBD'}</span>`;
  const live = v.isLive && !hid;
  const mid = html`<span class="sr-when sr-mid">${line || hid ? html`<span class=${'sr-s' + (live || (hid && v.isLive) ? ' is-live' : '')}>${liveDot(live || (hid && v.isLive))}${hid ? (v.isLive ? 'Live' : 'Final') : line}</span>` : nothing}${centre}</span>`;
  return html`<a class=${'sr sr--c sr--h sr--' + v.status + (v.anchor ? ' is-anchor' : '')} href=${v.href || null} data-game=${v.id} ?data-anchor=${!!v.anchor} aria-label=${rowLabel(v, hid)}>
    ${teams}${mid}</a>`;
}
/** compactRow(game, opts): the shared row from a game row (RV's shape or models/util.gameRow's).
    opts: {href (default game.href), teamId (colours that team's final score W or L), date (a date line over the
    centre), anchor (today's row in a list), gendered (unused by the row: Men and Women never show in it)}. */
export function compactRow(g, opts = {}) {
  if (opts.stack) return stackRow(g, opts);
  const live = g.status === 'live', fin = g.status === 'final', pre = g.status === 'pre';
  const tid = opts.teamId != null ? String(opts.teamId) : null;
  const sides = [g.away, g.home].map((t, i) => {
    const o = i ? g.away : g.home; const tbd = !t || t.tbd;
    const won = !!(fin && t && t.winner), lost = !!(fin && t && !t.winner && o && o.winner);
    return { team: tbd ? null : t, name: tbd ? 'To be decided' : t.gender ? shortName(t) : rowName(t), rank: !tbd && t.rank ? t.rank : null, rec: !tbd && t.record ? t.record : null, at: i === 1 && !g.neutral,
      score: (live || fin) && t && t.score != null ? String(t.score) : null, won, lost, us: !!(tid && t && String(t.id) === tid) };
  });
  const us = sides.findIndex((s) => s.us);
  const ot = fin ? (/(\d*OT)/.exec(g.statusText || '') || [])[1] : null;
  const t = timeOf(g);
  const tip = t ? t.digits + ' ' + t.unit : 'TBD';
  /* round 5 V: the old centre column: "Q4 7:14" or "Half" live, "Final" or "Final/OT", the tip time before tip */
  const clock = clockParts(g).join(' ').trim();
  const status = live ? (/half/i.test(clock) ? 'Half' : clock) : fin ? (ot ? 'Final/' + ot : 'Final') : OFF[g.status] || null;
  const line = live ? status : [opts.date || null, pre ? (OFF[g.status] ? status : null) : status].filter(Boolean).join(' \u00b7 ') || null;
  return rowView({ id: g.id, href: opts.href !== undefined ? opts.href : g.href || null, status: g.status, isLive: live, isFinal: fin, isPre: pre,
    top: opts.date || (pre ? tip : status), bottom: opts.date ? (pre ? tip : status) : null, line, big: OFF[g.status] ? '-' : tip,
    sides, result: fin && us >= 0 ? (sides[us].won ? 'W' : sides[us].lost ? 'L' : null) : null, anchor: !!opts.anchor });
}

/* ---------- round 7 (Ray, Dec 6): Sofascore's stacked game row on Games and Following ----------
   Left column: the tip time in grey over the state (the live clock or HT in red, Final, Postponed); the two teams
   stacked, each a small logo and the name (home with "@ "); the two scores stacked at the right. A live score is in the
   text colour (not the clock's red); a final's loser is grey. When a team scores the row turns red for a few seconds and
   the new score sits in a red box (core/scoreflash.js, styles in ui/r7.css .gr). */
function stackRow(g, opts) {
  const live = g.status === 'live', fin = g.status === 'final', pre = g.status === 'pre';
  const hid = hides(g);
  const t = timeOf(g);
  const tip = t ? t.digits + ' ' + t.unit : 'TBD';
  const ot = fin ? (/(\d*OT)/.exec(g.statusText || '') || [])[1] : null;
  const state = live ? (hid ? 'Live' : liveClock(g)) : fin ? (ot ? 'Final/' + ot : 'Final') : OFF[g.status] || null;
  const top = opts.date || tip, bottom = opts.date ? (pre ? tip : state) : state;
  const sides = [['away', g.away], ['home', g.home]].map(([role, tm]) => {
    const o = role === 'away' ? g.home : g.away; const tbd = !tm || tm.tbd;
    const lost = !hid && fin && tm && !tm.winner && o && o.winner;
    const sc = (live || fin) && !hid && tm && tm.score != null ? String(tm.score) : null;
    const hit = live && sc != null && scored(g.id, role, sc);
    return { role, tm: tbd ? null : tm, lost, sc, hit, name: tbd ? 'To be decided' : tm.gender ? shortName(tm) : rowName(tm), rank: !tbd && tm.rank ? tm.rank : null,
      at: role === 'home' && !g.neutral && !tbd };
  });
  const anyHit = sides.some((s) => s.hit);
  const team = (s) => html`<span class=${'gr-tm' + (s.lost ? ' is-lost' : '')}>${logo(s.tm, 'xs')}<span class="gr-n">${s.at ? '@ ' : ''}${s.rank ? html`<span class="gr-rk">${s.rank}</span>` : nothing}${s.name}</span></span>`;
  const score = (s) => html`<span class=${'gr-v' + (s.lost ? ' is-lost' : '') + (s.hit ? ' is-hit' : '')}>${s.sc}</span>`;
  const scores = hid && (live || fin) ? html`<span class="gr-scs">${showScore(g.id, { short: true })}</span>`
    : sides[0].sc != null ? html`<span class="gr-scs">${score(sides[0])}${score(sides[1])}</span>` : html`<span class="gr-scs"></span>`;
  const href = opts.href !== undefined ? opts.href : g.href || null;
  return html`<a class=${'gr gr--' + g.status + (anyHit ? ' is-scored' : '')} href=${href} data-game=${g.id} aria-label=${describe(g)}>
    <span class="gr-when"><span class="gr-t">${top}</span>${bottom ? html`<span class=${'gr-st' + (live ? ' is-live' : '')}>${bottom}</span>` : nothing}</span>
    <span class="gr-ts">${team(sides[0])}${team(sides[1])}</span>${scores}</a>`;
}

/** liveClock(g): Sofascore's live line, "07:14 Q4", "HT" at the half, the period alone when the clock is out. */
export function liveClock(g) {
  const [p, c] = clockParts(g);
  if (/half/i.test(p + ' ' + c)) return 'HT';
  if (!c || !/^\d+:\d+/.test(c)) return (p + ' ' + c).trim();
  return c.replace(/^(\d):/, '0$1:') + ' ' + p;
}

/** leagueHead({mark, title, scope, star}): Sofascore's league card header: the league logo in the row's time column,
    the name bold with the scope line under it ("USA", "NCAA Men"), the star in a light ring at the right. */
export function leagueHead({ mark, title, scope = null, star = null, href = null }) {
  /* round 5 U: href makes the logo and name one link to the league page */
  const id = html`<span class="lc-mark">${mark}</span>
    <span class="lc-tt"><span class="lc-t">${title}</span>${scope ? html`<span class="lc-sc">${scope}</span>` : nothing}</span>`;
  return html`<div class="lc-h lc-h--s">${href ? html`<a class="lc-hl" href=${href}>${id}</a>` : id}
    ${star ? html`<button type="button" class=${'lc-star' + (star.on ? ' is-on' : '')} aria-pressed=${star.on ? 'true' : 'false'}
      aria-label=${(star.on ? 'Following ' : 'Follow ') + title} @click=${star.onToggle}>${glyph('star', { cls: 'gly' })}</button>` : nothing}</div>`;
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
export function leagueCard({ title, mark = null, games, open = true, onToggle = null, rowHref = null, kicker = null, live = false, body = null, gendered = false, sections = null, isOpen = null, onSection = null, more = null, one = false, tone = null, compact = false, scope = null, star = null, sofa = false, href = null, band = false, stack = false }) {
  /* round 5 X (Ray): band draws the Unrivaled hub's card head on Games: a light grey band with the league logo, the name in
     bold, the scope in grey at the right (USA, NCAA Men) and a chevron that closes the card; sections stay plain labels */
  if (band) { kicker = kicker || scope; scope = null; }
  /* round 5, stream G: compact (Games) draws the shared compact row; scope is the line under the title ("USA", "NCAA");
     star {on, onToggle} is the follow-the-league button at the right of the header */
  const row = (g) => key(g.league + ':' + g.id, compact ? compactRow(g, { href: rowHref ? rowHref(g) : g.href || null, stack }) : matchRow(g, { href: rowHref ? rowHref(g) : g.href || null, gender: !gendered }));
  const secHead = (x, on) => html`<button type="button" class="lc-sh" aria-expanded=${on ? 'true' : 'false'} @click=${onSection ? () => onSection(x.key) : null}>
      <span class="lc-st">${x.label}</span>${x.liveCount ? html`<span class="lc-sl"><span class="live-dot" aria-hidden="true"></span>${x.liveCount} live</span>` : nothing}<span class="lc-sn">${x.countText}</span>
      ${glyph(on ? 'chevronUp' : 'chevronDown', { cls: 'gly gly--s lc-chev' })}</button>`;
  /* round 5 J (Sofascore): a plain grey label over a section's rows, no band, no count, always open */
  const sec = sofa || band ? (x) => html`<div class="lc-sec"><h3 class="lc-sh lc-sh--s"><span class="lc-st">${x.label}</span>${x.liveCount ? html`<span class="lc-sl"><span class="live-dot" aria-hidden="true"></span>${x.liveCount} live</span>` : nothing}</h3>${x.games.map(row)}</div>`
    : (x) => { const on = isOpen ? isOpen(x.key) : true;
    return html`<div class="lc-sec">${secHead(x, on)}${on ? x.games.map(row) : nothing}</div>`; };
  const titleEl = scope ? html`<span class="lc-tt"><span class="lc-t">${title}</span><span class="lc-sc">${scope}</span></span>` : html`<span class="lc-t">${title}</span>`;
  const head0 = html`<button type="button" class=${'lc-h' + (band ? ' lc-h--band' : '')} aria-expanded=${open ? 'true' : 'false'} @click=${onToggle}>
      <span class="lc-mark">${mark}</span>${titleEl}${live ? html`<span class="live-dot" aria-hidden="true"></span>` : nothing}${kicker ? html`<span class="lc-k">${kicker}</span>` : nothing}
      ${glyph(open ? 'chevronUp' : 'chevronDown', { cls: 'gly gly--s lc-chev' })}</button>`;
  /* round 6 AA (Ray): on Games the league's logo and name (with a small ">") open its LEAGUES side; the chevron alone
     closes and opens the card */
  const headLink = band && href ? html`<div class="lc-h lc-h--band lc-h--link" data-open=${open ? '1' : '0'}>
      <a class="lc-hl" href=${href} aria-label=${title + ' standings, leaders and news'}><span class="lc-mark">${mark}</span><span class="lc-t">${title}</span>${glyph('chevronRight', { cls: 'gly gly--s lc-go' })}</a>
      ${live ? html`<span class="live-dot" aria-hidden="true"></span>` : nothing}${kicker ? html`<span class="lc-k">${kicker}</span>` : nothing}
      ${onToggle ? html`<button type="button" class="lc-tog" aria-expanded=${open ? 'true' : 'false'} aria-label=${(open ? 'Hide ' : 'Show ') + title + ' games'} @click=${onToggle}>${glyph(open ? 'chevronUp' : 'chevronDown', { cls: 'gly gly--s lc-chev' })}</button>` : nothing}</div>` : null;
  const head = headLink || (band ? head0 : sofa ? leagueHead({ mark, title, scope, star, href }) : star ? html`<div class="lc-hw">${head0}<button type="button" class=${'lc-star' + (star.on ? ' is-on' : '')} aria-pressed=${star.on ? 'true' : 'false'}
      aria-label=${(star.on ? 'Following ' : 'Follow ') + title} @click=${star.onToggle}>${glyph('star', { cls: 'gly' })}</button></div>` : head0);
  /* round 4 (Games): one card per league. Its open sections (My teams, Top 25, the big conferences), then ONE "More
     games (N)" row that opens the rest in place. more: {label, open, sections, onToggle}. tone: the league key, for the
     colour on the card's left edge. */
  if (one) {
    return html`<section class=${'card lc lc--one' + (tone ? ' lc--' + tone : '')} aria-label=${title}>
      ${head}
      ${open ? html`<div class="lc-b">${sections && sections.length ? sections.map((x) => key(x.key, sec(x))) : games.map(row)}
        ${more && more.open ? more.sections.map((x) => key(x.key, sec(x))) : nothing}
        ${more ? html`<button type="button" class="lc-more" aria-expanded=${more.open ? 'true' : 'false'} @click=${more.onToggle}>${more.open ? 'Fewer games' : more.label}${sofa || band ? nothing : glyph(more.open ? 'chevronUp' : 'chevronDown', { cls: 'gly gly--s' })}</button>` : nothing}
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
