// Round 11, stream F: For you's endless feed (Sofascore's Never Miss, and more). One card per kind; every card is a card
// of the round 10 system (radius 16, padding 16, 16/600 names, 12/600 labels, links in ink with a chevron, no blue, no
// betting). The data comes from models/foryou.js; this file only draws. Pictures load lazily into boxes of fixed size,
// so nothing moves when they arrive.
import { html, key, nothing } from '../../core/html.js';
import { logo, rowName, shortName, icon, darkLogoOf } from './util.js';
import { headGlow, headGlowStyle, teamStyle } from '../../ui/color.js';
import { avatar } from './avatar.js';
import { glyph } from './glyphs.js';
import { statusBadge } from './blocks.js';
import { leagueMark, showScore } from './games.js';
import { ratingBadge, tapPlayer } from './lineup.js';
import { lineIcon } from './following.js';
import { wglyph } from './watch.js';

const hide = (e) => { e.currentTarget.hidden = true; };
const nameText = (p) => (p ? (typeof p.name === 'object' && p.name ? p.name.full : p.name) || p.short || '' : '');
const chev = () => lineIcon('right', 'gly gly--s fd-chev');

/** the card's head: a small icon for the kind of card and its name, and an aside (the league, the day). 'news' is the
    bottom bar's News glyph; the rest are the icon set's (ui/icons.svg). */
const head = (ic, label, aside = null) => html`<div class="fd-h"><span class="fd-k">${ic === 'news' ? glyph('news', { cls: 'gly fd-ic' }) : html`<span class="fd-ic">${icon(ic, { size: 's' })}</span>`}<span>${label}</span></span>${aside ? html`<span class="fd-a">${aside}</span>` : nothing}</div>`;
/** the foot link: ink, 600, a chevron, 44 px */
const foot = (label, href) => html`<a class="fd-more-l" href=${href}><span>${label}</span>${chev()}</a>`;

const score2 = (g) => `${g.away.score} - ${g.home.score}`;
const gameLine = (g) => (g && g.away && g.home ? `${g.away.abbr || shortName(g.away)} ${g.away.score != null ? g.away.score + ' - ' + g.home.score + ' ' : '@ '}${g.home.abbr || shortName(g.home)}` : '');

/* ---------- the follows row ---------- */
/** followsRow({items:[{key, kind ('team' | 'player'), name, team, player, href}], onAdd, onEdit}): the followed teams
    and players in a sideways row (logo or photo, short name), then Add; Edit opens the Edit sheet. */
export function followsRow({ items = [], onAdd, onEdit }) {
  return html`<section class="fd-fol" aria-label="Following">
    <div class="fd-fol-h"><h2 class="fd-fol-t">Following</h2>${items.length ? html`<button type="button" class="fd-fol-e" @click=${onEdit}>Edit</button>` : nothing}</div>
    <div class="fd-fol-s" role="list" aria-label="Followed teams and players">
      ${items.map((it) => key(it.key, html`<a class="fd-ft" role="listitem" href=${it.href || nothing} data-kind=${it.kind} aria-label=${it.name || 'Followed team'}>
        <span class="fd-ft-m">${it.kind === 'player' ? avatar(it.player, it.team, 'l') : logo(it.team, 'head')}</span>
        <span class="fd-ft-n">${it.name}</span></a>`))}
      <span class="fd-ft fd-ft--add" role="listitem"><button type="button" class="fd-ft-b" aria-label="Add teams and players" @click=${onAdd}>
        <span class="fd-ft-m fd-ft-plus" aria-hidden="true">${lineIcon('plus')}</span><span class="fd-ft-n">Add</span></button></span>
    </div></section>`;
}

/* ---------- the team treatment (round 11 F2) ----------
   Recap and stat cards take the system's team treatment, the game header's Option A: the near-black base in both themes
   with a faint glow of one team's colour (the winner's on a recap, the player's team on a stat card) from that team's own
   side, and that team's crest as a large faint mark. Everything else on them is white ink (losers and labels the header's
   second ink). */
const crest = (t) => { const src = t ? darkLogoOf(t) || t.logo : null;
  return src ? html`<span class="fd-wm" aria-hidden="true"><img src=${src} alt="" loading="lazy" decoding="async" @error=${hide}></span>` : nothing; };
const tcClass = (t) => { const g = t ? headGlow(t) : null; return g ? ' tc' + (g.cls.includes('is-bright') ? ' is-bright' : '') : ''; };

/* ---------- cards ---------- */
function side(t, lose, rec) {
  return html`<span class="fd-rc-t"><span class="fd-rc-lg">${logo(t, 'head')}</span><span class=${'fd-rc-n' + (lose ? ' is-lose' : '')}>${rowName(t)}</span>${rec ? html`<span class="fd-rc-r">${rec}</span>` : nothing}</span>`;
}
const recOf = (c, s) => (c.records ? c.records[s] || null : null);
/** recap(card, {hidden}): a final's score card on its winner's colour; a tap opens the game. The day's lead is the big card
    (logos, the score at 28, Final, the day); the others are compact rows (two lines, as a game row). The records are the
    ones at the time of the game (card.records), or none. hidden: Hide scores is on for it. */
export function recap(c, { hidden = false } = {}) {
  const g = c.game; const big = !!c.lead;
  const win = hidden ? null : g.home.winner ? g.home : g.away.winner ? g.away : null;
  const label = `${rowName(g.away)} ${g.away.score}, ${rowName(g.home)} ${g.home.score}, ${g.statusText}`;
  const aside = html`<span class="fd-lg">${leagueMark(g.league, 'fym')}<span>${g.note || g.leagueLabel || ''}</span></span>`;
  const cls = 'card fd fd-rc fd-tc' + (big ? ' fd--lead' : ' fd--c') + (win && win === g.home ? ' is-home' : '') + tcClass(win);
  const aria = hidden ? `${rowName(g.away)} at ${rowName(g.home)}, ${g.statusText}, score hidden` : label;
  if (!big) {
    const rowOf = (t, s) => html`<span class=${'fd-rr' + (!hidden && t.loser ? ' is-lose' : '')}>${logo(t, 'row')}<span class="fd-rr-n">${rowName(t)}</span>${recOf(c, s) ? html`<span class="fd-rr-r">${recOf(c, s)}</span>` : nothing}
      <span class="fd-rr-s">${hidden ? '' : t.score}</span></span>`;
    return html`<a class=${cls} style=${headGlowStyle(win)} href=${g.href} data-card="recap" data-game=${g.id} aria-label=${aria}>${crest(win)}
      ${head('basketball', 'Game recap', aside)}
      <span class="fd-rr-b" aria-hidden="true"><span class="fd-rr-l">${rowOf(g.away, 'away')}${rowOf(g.home, 'home')}</span>
        <span class="fd-rr-st">${hidden ? showScore(g.id, { short: true }) : g.statusText}${c.dayText ? html`<span>${c.dayText}</span>` : nothing}</span></span>
    </a>`;
  }
  return html`<a class=${cls} style=${headGlowStyle(win)} href=${g.href} data-card="recap" data-game=${g.id} aria-label=${aria}>${crest(win)}
    ${head('basketball', 'Game recap', aside)}
    <span class="fd-rc-b" aria-hidden="true">${side(g.away, g.away.loser && !hidden, recOf(c, 'away'))}
      <span class="fd-rc-m">${hidden ? html`<span class="fd-rc-st">${g.statusText}</span>${showScore(g.id, { short: true })}`
        : html`<span class="fd-rc-s"><span class=${g.away.loser ? 'is-lose' : ''}>${g.away.score}</span><span class="fd-rc-d">-</span><span class=${g.home.loser ? 'is-lose' : ''}>${g.home.score}</span></span>
          <span class="fd-rc-st">${g.statusText}</span>`}
        ${c.dayText ? html`<span class="fd-rc-day">${c.dayText}</span>` : nothing}</span>
      ${side(g.home, g.home.loser && !hidden, recOf(c, 'home'))}</span>
  </a>`;
}

const cell = (label, v) => html`<span class="fd-ln-c" role="listitem"><span class="fd-ln-v">${v}</span><span class="fd-ln-l">${label}</span></span>`;
/** line(card): how he did, on his team's colour: photo, name, the team and the game, the game rating, then MIN PTS REB
    AST; the lead card has big numbers and View all stats under them, a compact row has small numbers and the box link at
    their end. */
export function line(c) {
  const p = c.player; const nm = nameText(p); const big = !!c.lead;
  return html`<article class=${'card fd fd-ln fd-tc' + (big ? ' fd--lead' : ' fd--c') + tcClass(c.team)} style=${headGlowStyle(c.team)} data-card="line">${crest(c.team)}
    ${head('chart-bar', 'Stat line', c.game.leagueLabel || null)}
    <a class="fd-ln-who" href=${p.href || nothing} @click=${tapPlayer(p, c.team)}>
      ${avatar(p, c.team, 'l')}<span class="fd-ln-tx"><span class="fd-ln-n">${nm}</span><span class="fd-ln-s">${[c.team ? shortName(c.team) : null, gameLine(c.game)].filter(Boolean).join(' · ')}</span></span>
      ${c.rating ? html`<span class="fd-ln-r">${ratingBadge(c.rating, true)}</span>` : nothing}</a>
    ${big ? html`<div class="fd-ln-g" role="list" aria-label="Stat line">${cell('MIN', c.min)}${cell('PTS', c.pts)}${cell('REB', c.reb)}${cell('AST', c.ast)}</div>
      ${foot('View all stats', c.href)}`
      : html`<div class="fd-ln-cr"><div class="fd-ln-g" role="list" aria-label="Stat line">${cell('MIN', c.min)}${cell('PTS', c.pts)}${cell('REB', c.reb)}${cell('AST', c.ast)}</div>
        <a class="fd-more-l fd-go" href=${c.href} aria-label="View all stats">${chev()}</a></div>`}
  </article>`;
}

/** milestone(card): a big line (40 points, a triple-double, 20 and 20), on his team's colour */
export function milestone(c) {
  const p = c.player; const nm = nameText(p);
  return html`<article class=${'card fd fd-ms fd-tc' + (c.lead ? ' fd--lead' : ' fd--c') + tcClass(c.team)} style=${headGlowStyle(c.team)} data-card="milestone">${crest(c.team)}
    ${head('trophy', 'Big night', c.game.leagueLabel || null)}
    <a class="fd-ln-who" href=${p.href || nothing} @click=${tapPlayer(p, c.team)}>
      ${avatar(p, c.team, 'l')}<span class="fd-ln-tx"><span class="fd-ms-t">${c.text}</span><span class="fd-ln-n">${nm}</span><span class="fd-ln-s">${c.lineText}</span></span>
      ${c.rating ? html`<span class="fd-ln-r">${ratingBadge(c.rating, true)}</span>` : nothing}</a>
    ${foot(gameLine(c.game), c.game.href + '/box')}
  </article>`;
}

/* the compact court: a slot's place on a half (x across, y from the rim), the bigs by the rim, the guard at the top */
const injOf = (gm, side) => { const m = new Map(); ((gm.injuries && gm.injuries[side]) || []).forEach((r) => { if (r.player && r.player.id) m.set(String(r.player.id), r); }); return m; };
const lastOf = (pl) => String(pl.last || pl.short || pl.name || '').replace(/^\w\. /, '');
function lcNode(p, team, inj) {
  const pl = p.player; const r = inj.get(String(pl.id)); const out = r && (r.severity >= 4 || /^out/i.test(r.statusText || ''));
  const say = [pl.name, p.posTag || pl.position, r ? r.statusText : null].filter(Boolean).join(', ');
  return html`<a class=${'fd-lc-p fd-lc-p--' + (p.spot ? p.spot.slot : 'pg')} href=${pl.href || nothing} aria-label=${say} @click=${tapPlayer(pl, team)}>
    <span class="fd-lc-av">${avatar(pl, team, 's')}${r ? html`<span class=${'fd-lc-x' + (out ? ' is-out' : ' is-dtd')} aria-hidden="true">+</span>` : nothing}</span>
    <span class="fd-lc-n">${lastOf(pl)}</span></a>`;
}
const lcHalf = (S, k, inj) => html`<div class=${'fd-lc-h fd-lc-h--' + k}>
  <svg class="fd-lc-fl" viewBox="0 0 390 170" preserveAspectRatio="none" aria-hidden="true"><rect x="140" y="0" width="110" height="70"></rect><path d="M150 70a45 45 0 0 0 90 0"></path><circle cx="195" cy="18" r="5"></circle><path d="M28 0V50A175 175 0 0 0 362 50V0"></path></svg>
  <span class="fd-lc-tm tc" style=${teamStyle(S.team)}>${logo(S.team, 'xs', { onTeam: true })}<span>${S.team.abbr || shortName(S.team)}</span></span>
  ${S.court.map((p) => key(p.player.id, lcNode(p, S.team, inj)))}</div>`;

/** lineup(card): an upcoming game's starters on a compact half court each (a neutral court, the team colour only on the
    name chips), short names, an injury mark on a starter the report lists (Out red, Day to day amber), who is out, and
    See full lineups. About 400 px. */
export function lineup(c) {
  const gm = c.gm; const L = gm.lineup; const h = gm.header || {};
  const ia = injOf(gm, 'away'), ih = injOf(gm, 'home');
  const out = [].concat(L.away.out.map((o) => [o, L.away.team]), L.home.out.map((o) => [o, L.home.team]));
  const marked = [...L.away.court.filter((p) => ia.has(String(p.player.id))), ...L.home.court.filter((p) => ih.has(String(p.player.id)))].length;
  const when = [h.dayText, h.timeText].filter(Boolean).join(', ');
  return html`<article class="card fd fd-lu" data-card="lineup">
    ${head('user', L.howText && /announced|confirmed/i.test(L.howText) ? 'Lineups announced' : 'Starting lineups', when || null)}
    <div class="fd-lc" role="group" aria-label=${L.courtLabel || 'Starters'}>${lcHalf(L.away, 'away', ia)}${lcHalf(L.home, 'home', ih)}</div>
    ${out.length ? html`<div class="fd-lu-out" role="list" aria-label="Out">${out.slice(0, 2).map(([o, t]) => key(o.player.id, html`<a class="fd-lu-o" role="listitem" href=${o.player.href || nothing} @click=${tapPlayer(o.player, t)}>
      <span class="fd-lu-x" aria-hidden="true">+</span><span class="fd-lu-on">${o.player.short || o.player.name}</span>${logo(t, 'xs')}<span class="fd-lu-or">${o.reason || ''}</span></a>`))}</div>` : nothing}
    ${marked ? html`<p class="fd-key"><span class="fd-lu-x" aria-hidden="true">+</span><span>Out</span><span class="fd-lu-x is-dtd" aria-hidden="true">+</span><span>Day to day</span></p>` : nothing}
    ${foot('See full lineups', gm.href + '/lineup')}
  </article>`;
}

/** story(card): a news card. The day's lead: the picture on top in a fixed 16:9 box; the others: a compact row, the
    headline beside a small picture of fixed size (Sofascore's one big story, then small rows). */
export function story(c) {
  const s = c.story; const img = s.image ? (typeof s.image === 'string' ? s.image : s.image.url) : null;
  const label = s.recap ? 'Recap' : c.mine ? 'For your teams' : 'Top news';
  const meta = html`<span class="fd-st-m">${[s.sourceName, s.publishedText].filter(Boolean).join(' · ')}</span>`;
  if (!c.lead) return html`<a class="card fd fd-st fd--c" href=${s.href} data-card="story" data-story=${s.id}>
    ${head('news', label, s.leagueLabel || null)}
    <span class="fd-st-r"><span class="fd-st-tx"><span class="fd-st-h">${s.headline}</span>${meta}</span>
      <span class="fd-st-th">${img ? html`<img src=${img} alt="" loading="lazy" decoding="async" @error=${hide}>` : nothing}</span></span>
  </a>`;
  return html`<a class="card fd fd-st fd--lead" href=${s.href} data-card="story" data-story=${s.id}>
    ${head('news', label, s.leagueLabel || null)}
    ${img ? html`<span class="fd-st-im"><img src=${img} alt="" loading="lazy" decoding="async" @error=${hide}></span>` : nothing}
    <span class="fd-st-h">${s.headline}</span>
    ${meta}
  </a>`;
}

/** clips(card, clipHref): a sideways row of Watch clips; a tap opens that clip in Watch. The title sits in its own box
    and is clamped to whole lines (M3: no part of a line shows). */
export function clips(c, clipHref) {
  return html`<section class="card fd fd-cl" data-card="clips" aria-label="Clips">
    ${head('play-circle', c.mine ? 'Clips of your teams' : 'Clips you might like')}
    <div class="fd-cl-s" role="list">${c.clips.map((it) => key(it.id, html`<a class="fd-cl-i" role="listitem" href=${clipHref(it)} data-clip=${it.id} aria-label=${'Play clip: ' + it.title}>
      ${it.poster ? html`<img class="fd-cl-im" src=${it.poster} alt="" loading="lazy" decoding="async" @error=${hide}>` : nothing}
      <span class="fd-cl-pl" aria-hidden="true">${wglyph('play', 'gly fd-cl-g')}</span>
      <span class="fd-cl-tx" aria-hidden="true"><span class="fd-cl-t">${it.title}</span></span></a>`))}</div>
  </section>`;
}

/** injury(card): the day's injury updates: photo, name, what, the status badge (Out red with a cross, Day to day amber;
    Cleared in plain ink), the expected return, the team logo. A tap opens the quick card. */
export function injury(c) {
  return html`<section class="card fd fd-in" data-card="injury" aria-label="Injury updates">
    ${head('first-aid', c.mine ? 'Injury updates, your teams' : 'Injury updates')}
    ${c.items.map((i) => key(i.key, html`<a class="fd-in-r" href=${i.player.href || ('#player/' + i.league + '/' + i.player.id)} data-qc .rvSeed=${i.team ? { team: i.team } : null}>
      ${avatar(i.player, i.team, 'm')}
      <span class="fd-in-tx"><span class="fd-in-n">${nameText(i.player)}</span><span class="fd-in-d">${[i.detail, i.fromText ? 'was ' + i.fromText : null].filter(Boolean).join(' · ')}</span></span>
      <span class="fd-in-st">${i.cleared ? html`<span class="fd-in-ok">Cleared</span>` : statusBadge(i.statusText, i.severe)}${i.returnText ? html`<span class="fd-in-rt">${i.returnText}</span>` : nothing}</span>
      ${logo(i.team, 'row')}</a>`))}
  </section>`;
}

/** move(card): a team moved into or out of the playoff or play-in places */
export function move(c) {
  const m = c.move;
  return html`<a class="card fd fd-mv" href=${'#league/' + m.league + '/standings'} data-card="move">
    ${head('arrows-down-up', 'Standings', m.group || null)}
    <span class="fd-mv-b">${logo(m.team, 'head')}<span class="fd-mv-tx"><span class="fd-mv-n">${rowName(m.team)}</span><span class="fd-mv-t">${m.text}</span>
      <span class="fd-mv-s">${[m.seed ? 'Now ' + ord(m.seed) : null, m.recordText].filter(Boolean).join(' · ')}</span></span>
      <span class=${'fd-mv-ar' + (m.up ? ' is-up' : '')} aria-hidden="true">${lineIcon(m.up ? 'up' : 'down')}</span></span>
  </a>`;
}
const ord = (v) => { const s = ['th', 'st', 'nd', 'rd'], x = v % 100; return v + (s[(x - 20) % 10] || s[x] || s[0]); };

/** recruit(card): a recruit's commitment */
export function recruit(c) {
  const r = c.commit;
  return html`<a class="card fd fd-rq" href=${r.href || nothing} data-card="recruit">
    ${head('graduation-cap', 'Recruiting', r.rankText)}
    <span class="fd-mv-b">${avatar({ photo: r.photo, name: { full: r.name, initials: r.initials } }, null, 'l')}
      <span class="fd-mv-tx"><span class="fd-mv-n">${r.name}</span><span class="fd-mv-t">${r.flip ? 'Flips to ' : 'Commits to '}${r.school}</span></span>
      ${r.logo ? html`<span class="logo logo--head"><img class="logo-l" src=${r.logo} alt="" loading="lazy" decoding="async" @error=${hide}></span>` : nothing}</span>
  </a>`;
}

/** dayHead(text): the quiet label over an earlier day */
export const dayHead = (text) => html`<h2 class="fd-day">${text}</h2>`;
/** skeletons while a day loads (fixed heights, so nothing jumps) */
export const skeletons = (n = 2) => html`<div class="fd-sk-w" aria-busy="true" aria-label="Loading">${Array.from({ length: n }, (_, i) => html`<span class=${'card fd-sk fd-sk--' + (i % 2 ? 'b' : 'a')}></span>`)}</div>`;
/** earlier(onTap): m8, after a run of empty days the feed stops asking by itself; this asks for more */
export const earlier = (onTap) => html`<div class="fd-earlier"><button type="button" class="fd-more-l fd-earlier-b" @click=${onTap}><span>Show earlier days</span>${chev()}</button></div>`;
/** endNote(text): the quiet line at the season's first day */
export const endNote = (text) => html`<p class="fd-end" role="note">${glyph('check', { cls: 'gly fd-end-g' })}<span>${text}</span></p>`;
