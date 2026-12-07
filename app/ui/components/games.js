// Games: the one game row family (gameRow), the league card, league marks and form chips.
// Rows take RV game rows or the models' game rows (models/util.gameRow): both shapes are read here.
import { html, nothing, key } from '../../core/html.js';

import { logo, logoSet, logoSizes, timeParts, teamName, rowName, shortName } from './util.js';
import { glyph } from './glyphs.js';
import { stripMark } from './chrome.js';   // round 11 audit 2 m6: a league logo that fails shows the strip's line mark
import { hides, reveal } from '../../core/spoiler.js';
import { scored } from '../../core/scoreflash.js';

/** showScore(id, {short}): Hide scores' "Tap to show score" control: shows this one game for the session. Inside a link
    it stops the tap there, so the link is not followed. short: "Show" in a table cell (the full words in its label). */
export const showScore = (id, { short = false } = {}) => (id == null ? nothing : html`<button type="button" class=${'sc-show' + (short ? ' sc-show--s' : '')}
  aria-label="Tap to show score" @click=${(e) => { e.preventDefault(); e.stopPropagation(); reveal(id); }}>${short ? 'Show' : 'Tap to show score'}</button>`);

const OFF = { postponed: 'Postponed', cancelled: 'Canceled', suspended: 'Suspended', delayed: 'Delayed' };

/** The live clock in two lines: "Q3" over "4:39"; "Half" over "time". */
export function clockParts(g) {
  const c = g.clock && typeof g.clock === 'object' ? g.clock : null;
  if (c && c.periodLabel) return [c.periodLabel, c.display || ''];
  const t = String(g.clockText || g.statusText || '');
  if (/half/i.test(t)) return ['Half', 'time'];
  const m = /^(\S+)\s+(.+)$/.exec(t);
  return m ? [m[1], m[2]] : [t || 'Live', ''];
}

/** liveClock(g): the live line, "7:14 Q4" (no leading zero on the minutes), "HT" at the half, the period alone when the
    clock is out. */
export function liveClock(g) {
  const [p, c] = clockParts(g);
  if (/half/i.test(p + ' ' + c)) return 'HT';
  if (!c || !/^\d+:\d+/.test(c)) return (p + ' ' + c).trim();
  return c.replace(/^0(\d):/, '$1:') + ' ' + p;
}

const timeOf = (g) => (g.start && !g.start.timeTbd && !g.timeTbd ? timeParts(g.start.time || g.start.timeText) : null);
/** dayLine(text): a date line that fits the 72 px column: the weekday goes when a month and day follow ("Wed, Dec 2"
    is "Dec 2"); "Today", "Tomorrow" and "11/20/26" stay as they are. */
const dayLine = (t) => { const m = /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*\.?,?\s+([A-Z][a-z]{2,8}\.? \d{1,2})$/.exec(String(t || '')); return m ? m[1] : t; };
/** dayOf(game): the short day line for a row that is not on today's list ("Today", "Tomorrow", "Sat, Dec 6"). */
export const dayOf = (g) => (g && (g.dayText || (g.start && (g.start.day || g.start.relative || g.start.short)))) || null;

/* ---------- round 10: ONE game row family (Main.dc.html "One game row family", cohesion.md finding 3) ----------
   Every game in a list is this row: Games, Following, a team's schedule, head to head, Recent games, the player's game
   log, Unrivaled, Search results, the game card in a story, and the next or live game card on team and player pages.
   Left column (72 px): the tip time in grey over the state (the live clock in live red, Final, HT, Postponed; before tip
   a "-"); where the rows span days a date line takes the tip time's place. The two teams stacked, a 20 px logo and the
   name on one line (a college rank small and grey before it, "@ " before the home team unless the site is neutral). The
   scores stacked at the right, tabular: a live score in ink, a final's winner bold and the loser grey. At the far right,
   only in one team's own list, a W or L letter chip (never a coloured score), or a trail such as the player's stat.
   Three sizes: standard, compact (inside other cards) and featured (the next or live game card). When a team scores
   the row takes the live tint and the new score sits in a filled live box for about 1.2 s (core/scoreflash.js).
   Styles: ui/r7.css (.gr). */
const SIZE = { standard: '', compact: ' gr--s', featured: ' gr--f' };

/** drawRow(v): one row from a normalised view: {id, href, status, live, hid, top, bottom, sides: [{tm, name, rank, at,
    sc, won, lost, hit}] (away, home), result ('W' | 'L' | null), chip (one team's list: keep the chip's column on every
    row so the scores line up), trail, size, anchor, label}. */
function drawRow(v) {
  const hit = v.sides.some((s) => s.hit);
  const team = (s) => html`<span class=${'gr-tm' + (s.lost ? ' is-lost' : '') + (s.won ? ' is-won' : '')}>${logo(s.tm, 'xs')}<span class="gr-n">${s.at ? '@ ' : ''}${s.rank ? html`<span class="gr-rk">${s.rank}</span>` : nothing}${s.name}</span></span>`;
  const score = (s) => html`<span class=${'gr-v' + (s.lost ? ' is-lost' : '') + (s.won ? ' is-won' : '') + (s.hit ? ' is-hit' : '')}>${s.sc}</span>`;
  const started = v.status === 'live' || v.status === 'final';
  const scores = v.hid && started ? html`<span class="gr-scs">${showScore(v.id, { short: true })}</span>`
    : v.sides[0].sc != null && v.sides[1].sc != null ? html`<span class="gr-scs">${score(v.sides[0])}${score(v.sides[1])}</span>` : html`<span class="gr-scs"></span>`;
  const body = html`<span class="gr-when">${v.top ? html`<span class="gr-t">${v.top}</span>` : nothing}${v.bottom ? html`<span class=${'gr-st' + (v.live ? ' is-live' : '')}>${v.live ? html`<span class="live-dot" aria-hidden="true"></span>` : nothing}${v.bottom}</span>` : nothing}</span>
    <span class="gr-ts">${team(v.sides[0])}${team(v.sides[1])}</span>${scores}${v.result || v.chip ? html`<span class=${'gr-wl gr-wl--' + (v.result || 'none')} aria-hidden="true">${v.result || ''}</span>` : nothing}${v.trail ? html`<span class="gr-x">${v.trail}</span>` : nothing}`;
  const cls = 'gr gr--' + v.status + (SIZE[v.size] || '') + (hit ? ' is-scored' : '') + (v.anchor ? ' is-anchor' : '');
  return v.href ? html`<a class=${cls} href=${v.href} data-game=${v.id} ?data-anchor=${!!v.anchor} aria-label=${v.label}>${body}</a>`
    : html`<div class=${cls} role="group" data-game=${v.id} ?data-anchor=${!!v.anchor} aria-label=${v.label}>${body}</div>`;
}

/** gameRow(game, opts): the row from a game (RV's shape or models/util.gameRow's).
    opts: {href (default game.href), date (a date line in place of the tip time, where the rows span days), teamId (one
    team's own list: a W or L chip for that team's final), trail (a template at the far right: the player's stat), size
    ('standard' | 'compact' | 'featured'), anchor (today's place in a list), stream (which data the scores came from, for
    the score flash: 'list' by default)}. */
export function gameRow(g, opts = {}) {
  const live = g.status === 'live', fin = g.status === 'final', pre = g.status === 'pre';
  const hid = (live || fin) && hides(g);
  const t = timeOf(g);
  const tip = t ? t.digits + ' ' + t.unit : 'TBD';
  const ot = fin ? (/(\d*OT)/.exec(g.statusText || '') || [])[1] : null;
  const state = live ? (hid ? 'Live' : liveClock(g)) : fin ? (ot ? 'Final/' + ot : 'Final') : OFF[g.status] || '-';
  const tid = opts.teamId != null ? String(opts.teamId) : null;
  const sides = [['away', g.away, g.home], ['home', g.home, g.away]].map(([role, tm, o]) => {
    const tbd = !tm || tm.tbd;
    const won = !hid && fin && !!(tm && tm.winner);
    const lost = !hid && fin && !!(tm && !tm.winner && o && o.winner);
    const sc = (live || fin) && !hid && tm && tm.score != null && tm.score !== '' ? String(tm.score) : null;
    return { tm: tbd ? null : tm, won, lost, sc, hit: live && sc != null && scored(g.id, role, sc, opts.stream || 'list'),
      name: tbd ? 'To be decided' : tm.gender ? shortName(tm) : rowName(tm), rank: !tbd && tm.rank ? tm.rank : null,
      at: role === 'home' && !g.neutral && !tbd, us: !!(tid && tm && String(tm.id) === tid) };
  });
  const us = sides.find((s) => s.us);
  return drawRow({ id: g.id, href: opts.href !== undefined ? opts.href : g.href || null, status: OFF[g.status] ? 'off' : g.status, live: live && !hid, hid,
    top: opts.date ? dayLine(opts.date) : tip, bottom: opts.date ? (pre ? tip : state) : state, sides,
    result: !hid && us ? (us.won ? 'W' : us.lost ? 'L' : null) : null, chip: !!us && !opts.trail && opts.size !== 'featured', trail: opts.trail || null, size: opts.size, anchor: !!opts.anchor,
    label: describe(g) + (!hid && us && (us.won || us.lost) ? (us.won ? ', won' : ', lost') : '') });
}

/** rowLabel(v, hid): the sentence a screen reader hears for a schedule row (models/team.js schedRow). */
function rowLabel(v, hid) {
  const [a, h] = v.sides;
  const vs = a.name + (h.at ? ' at ' : ' and ') + h.name;
  if (v.isPre) return vs + ', ' + [v.top, v.bottom].filter(Boolean).join(', ');
  if (hid) return vs + ', ' + (v.isLive ? 'live' : 'final') + ', score hidden';
  const sc = a.score != null && h.score != null ? ', ' + a.score + ' to ' + h.score : '';
  return vs + ', ' + (v.isLive ? 'live, ' + (v.bottom || v.top) : v.isFinal ? 'final' : (v.bottom || v.top)) + sc + (v.result ? ', ' + (v.result === 'W' ? 'won' : 'lost') : '');
}

/** schedRowView(r, {anchor, stream}): the row from a team schedule row (models/team.js schedRow: the date over FT, the
    tip time or the live clock; sides; the W or L of the team's final). */
export function schedRowView(r, { anchor = false, stream = 'team' } = {}) {
  const hid = (r.isLive || r.isFinal) && hides(r);
  const fin = r.isFinal;
  const low = r.bottom == null ? r.top : r.bottom;
  const state = fin ? (/OT/.test(low || '') ? 'Final/' + low : 'Final') : r.isLive ? (hid ? 'Live' : liveClock({ clockText: low })) : low;
  const sides = r.sides.map((s, i) => {
    const sc = (r.isLive || fin) && !hid && s.score != null ? String(s.score) : null;
    return { tm: s.team, name: s.name, rank: s.rank || null, at: s.at, sc, won: !hid && s.won, lost: !hid && s.lost,
      hit: r.isLive && sc != null && scored(r.id, i ? 'home' : 'away', sc, stream) };
  });
  return drawRow({ id: r.id, href: r.href || null, status: r.isLive ? 'live' : fin ? 'final' : r.isPre ? 'pre' : 'off', live: r.isLive && !hid, hid,
    top: r.bottom == null ? null : dayLine(r.top), bottom: state, sides, result: hid ? null : r.result, chip: true, size: 'standard', anchor,
    label: rowLabel(r, hid) });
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

/** leagueCard({title, mark, games, open, onToggle, rowHref, sections, isOpen, onSection, stream}): a league card of game rows.
    sections: [{key, label, countText, liveCount, games}] FotMob's competitions inside the card (Top 25, then
    conferences), each a header with its count that opens and closes (isOpen(key), onSection(key)). */
export function leagueCard({ title, mark = null, games, open = true, onToggle = null, rowHref = null, kicker = null, live = false, body = null, sections = null, isOpen = null, onSection = null, more = null, one = false, tone = null, scope = null, star = null, sofa = false, href = null, band = false, stream = 'list' }) {
  /* round 5 X (Ray): band draws the Unrivaled hub's card head on Games: a light grey band with the league logo, the name in
     bold, the scope in grey at the right (USA, NCAA Men) and a chevron that closes the card; sections stay plain labels */
  if (band) { kicker = kicker || scope; scope = null; }
  /* scope is the line under the title ("USA", "NCAA"); star {on, onToggle} is the follow-the-league button at the right
     of the header */
  /* round 10: every card draws the one game row (gameRow); stream names the data its scores came from (score flash) */
  const row = (g) => key(g.league + ':' + g.id, gameRow(g, { href: rowHref ? rowHref(g) : g.href || null, stream }));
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
    was a 16 px smudge straight on the card); if the picture does not load, the strip's line mark for the league takes its
    place on the disc (round 11 audit 2 m6: the letters were 7 to 9 px and NCAA was cut to NCA). */
const LEAGUE_ART = { nba: 'https://a.espncdn.com/i/teamlogos/leagues/500/nba.png', wnba: 'https://a.espncdn.com/i/teamlogos/leagues/500/wnba.png',
  ncaam: 'https://a.espncdn.com/i/espn/misc_logos/500/ncaa.png', ncaaw: 'https://a.espncdn.com/i/espn/misc_logos/500/ncaa.png' };
const LEAGUE_DARK = { nba: 'https://a.espncdn.com/i/teamlogos/leagues/500-dark/nba.png', wnba: 'https://a.espncdn.com/i/teamlogos/leagues/500-dark/wnba.png' };
export function leagueMark(lk, size = 'flag') {
  if (lk === 'following') return html`<span class=${'logo logo--' + size + ' lm lm--star'} aria-hidden="true">${glyph('star', { cls: 'gly lm-g' })}</span>`;
  const src = LEAGUE_ART[lk];
  /* round 12: resized copies by the slot (logoSet), ESPN's dark-page cut on dark where it has one, no disc */
  const dk = LEAGUE_DARK[lk]; const off = (e) => { const im = e.currentTarget; if (im.hasAttribute('srcset')) { im.removeAttribute('srcset'); im.removeAttribute('sizes'); im.decode().catch(() => { im.hidden = true; }); } else im.hidden = true; };
  const one = (cls, u) => html`<img class=${cls} src=${u} srcset=${logoSet(u) || nothing} sizes=${logoSet(u) ? logoSizes(size) : nothing} data-orig=${u} alt="" loading="eager" decoding="async" @error=${off}>`;
  if (src) return html`<span class=${'logo logo--' + size + ' lm lm--' + (/^ncaa/.test(lk) ? 'ncaa' : lk)} aria-hidden="true">${one('logo-l', src)}${dk ? one('logo-d', dk) : nothing}<span class="lm-tx">${stripMark(lk)}</span></span>`;
  return html`<span class=${'logo lm lm--u logo--' + size} aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 3h16v10.5c0 4.4-3.6 7.6-8 8.5-4.4-.9-8-4.1-8-8.5Z"></path>
    <path class="lm-u" d="M8.2 7h2.2v6.2a1.6 1.6 0 0 0 3.2 0V7h2.2v6.2a3.8 3.8 0 0 1-7.6 0Z"></path></svg></span>`;
}

/** formChips(results:['W','L',...], {latest}) newest last; the newest gets FotMob's underline. */
export function formChips(results, { label = 'Recent results' } = {}) {
  return html`<span class="form" role="img" aria-label=${label + ': ' + results.map((r) => (r === 'W' ? 'win' : r === 'L' ? 'loss' : 'draw')).join(', ')}>${results.map((r, i) => html`
    <span class=${'fc fc--' + r + (i === results.length - 1 ? ' is-last' : '')} aria-hidden="true">${r}</span>`)}</span>`;
}

