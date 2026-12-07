// Round 11, stream F: For you's endless feed (Sofascore's Never Miss, and more). One card per kind; every card is a card
// of the round 10 system (radius 16, padding 16, 16/600 names, 12/600 labels, links in ink with a chevron, no blue, no
// betting). The data comes from models/foryou.js; this file only draws. Pictures load lazily into boxes of fixed size,
// so nothing moves when they arrive.
import { html, key, nothing } from '../../core/html.js';
import { logo, rowName, shortName } from './util.js';
import { avatar } from './avatar.js';
import { glyph } from './glyphs.js';
import { statusBadge } from './blocks.js';
import { leagueMark, showScore } from './games.js';
import { court, ratingBadge, tapPlayer } from './lineup.js';
import { lineIcon } from './following.js';
import { wglyph } from './watch.js';

const hide = (e) => { e.currentTarget.hidden = true; };
const nameText = (p) => (p ? (typeof p.name === 'object' && p.name ? p.name.full : p.name) || p.short || '' : '');
const chev = () => lineIcon('right', 'gly gly--s fd-chev');

/** the card's head: what kind of card it is, and an aside (the league, the day) */
const head = (label, aside = null) => html`<div class="fd-h"><span class="fd-k">${label}</span>${aside ? html`<span class="fd-a">${aside}</span>` : nothing}</div>`;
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

/* ---------- cards ---------- */
function side(t, lose) {
  return html`<span class="fd-rc-t"><span class="fd-rc-lg">${logo(t, 'head')}</span><span class=${'fd-rc-n' + (lose ? ' is-lose' : '')}>${rowName(t)}</span>${t.record ? html`<span class="fd-rc-r">${t.record}</span>` : nothing}</span>`;
}
/** recap(card, {hidden}): the big final score card; a tap opens the game. hidden: Hide scores is on for it. */
export function recap(c, { hidden = false } = {}) {
  const g = c.game;
  const label = `${rowName(g.away)} ${g.away.score}, ${rowName(g.home)} ${g.home.score}, ${g.statusText}`;
  return html`<a class="card fd fd-rc" href=${g.href} data-card="recap" data-game=${g.id} aria-label=${hidden ? `${rowName(g.away)} at ${rowName(g.home)}, ${g.statusText}, score hidden` : label}>
    ${head('Game recap', html`<span class="fd-lg">${leagueMark(g.league, 'fym')}<span>${g.note || g.leagueLabel || ''}</span></span>`)}
    <span class="fd-rc-b" aria-hidden="true">${side(g.away, g.away.loser && !hidden)}
      <span class="fd-rc-m">${hidden ? html`<span class="fd-rc-st">${g.statusText}</span>${showScore(g.id, { short: true })}`
        : html`<span class="fd-rc-s"><span class=${g.away.loser ? 'is-lose' : ''}>${g.away.score}</span><span class="fd-rc-d">-</span><span class=${g.home.loser ? 'is-lose' : ''}>${g.home.score}</span></span>
          <span class="fd-rc-st">${g.statusText}</span>`}
        ${c.dayText ? html`<span class="fd-rc-day">${c.dayText}</span>` : nothing}</span>
      ${side(g.home, g.home.loser && !hidden)}</span>
  </a>`;
}

const cell = (label, v) => html`<span class="fd-ln-c"><span class="fd-ln-v">${v}</span><span class="fd-ln-l">${label}</span></span>`;
/** line(card): how he did: photo, name, the team and the game, MIN PTS REB AST, the game rating; View all stats opens the box. */
export function line(c) {
  const p = c.player; const nm = nameText(p);
  return html`<article class="card fd fd-ln" data-card="line">
    ${head('Stat line', c.game.leagueLabel || null)}
    <a class="fd-ln-who" href=${p.href || nothing} @click=${tapPlayer(p, c.team)}>
      ${avatar(p, c.team, 'l')}<span class="fd-ln-tx"><span class="fd-ln-n">${nm}</span><span class="fd-ln-s">${[c.team ? shortName(c.team) : null, gameLine(c.game)].filter(Boolean).join(' · ')}</span></span>
      ${c.rating ? html`<span class="fd-ln-r">${ratingBadge(c.rating, true)}</span>` : nothing}</a>
    <div class="fd-ln-g" role="list" aria-label="Stat line">${cell('MIN', c.min)}${cell('PTS', c.pts)}${cell('REB', c.reb)}${cell('AST', c.ast)}</div>
    ${foot('View all stats', c.href)}
  </article>`;
}

/** milestone(card): a big line (40 points, a triple-double, 20 and 20) */
export function milestone(c) {
  const p = c.player; const nm = nameText(p);
  return html`<article class="card fd fd-ms" data-card="milestone">
    ${head('Big night', c.game.leagueLabel || null)}
    <a class="fd-ln-who" href=${p.href || nothing} @click=${tapPlayer(p, c.team)}>
      ${avatar(p, c.team, 'l')}<span class="fd-ln-tx"><span class="fd-ms-t">${c.text}</span><span class="fd-ln-n">${nm}</span><span class="fd-ln-s">${c.lineText}</span></span>
      ${c.rating ? html`<span class="fd-ln-r">${ratingBadge(c.rating, true)}</span>` : nothing}</a>
    ${foot(gameLine(c.game), c.game.href + '/box')}
  </article>`;
}

/** lineup(card): an upcoming game's starters on the court, who is out with the injury mark, and the key */
export function lineup(c) {
  const gm = c.gm; const L = gm.lineup; const h = gm.header || {};
  const out = [].concat(L.away.out.map((o) => [o, L.away.team]), L.home.out.map((o) => [o, L.home.team]));
  const when = [h.dayText, h.timeText].filter(Boolean).join(', ');
  return html`<article class="card fd fd-lu" data-card="lineup">
    ${head(L.howText && /announced|confirmed/i.test(L.howText) ? 'Lineups announced' : 'Starting lineups', when || null)}
    <div class="fd-lu-c">${court({ lineup: L })}</div>
    ${out.length ? html`<div class="fd-lu-out" role="list" aria-label="Out">${out.slice(0, 6).map(([o, t]) => key(o.player.id, html`<a class="fd-lu-o" role="listitem" href=${o.player.href || nothing} @click=${tapPlayer(o.player, t)}>
      <span class="fd-lu-x" aria-hidden="true">+</span><span class="fd-lu-on">${o.player.short || o.player.name}</span>${logo(t, 'xs')}<span class="fd-lu-or">${o.reason || ''}</span></a>`))}</div>
      <p class="fd-key"><span class="fd-lu-x" aria-hidden="true">+</span><span>Injured</span></p>` : nothing}
    ${foot('See full lineups', gm.href + '/lineup')}
  </article>`;
}

/** story(card): a top news card, the picture on top in a fixed 16:9 box */
export function story(c) {
  const s = c.story; const img = s.image ? (typeof s.image === 'string' ? s.image : s.image.url) : null;
  return html`<a class="card fd fd-st" href=${s.href} data-card="story" data-story=${s.id}>
    ${head(c.mine ? 'For your teams' : 'Top news', s.leagueLabel || null)}
    ${img ? html`<span class="fd-st-im"><img src=${img} alt="" loading="lazy" decoding="async" @error=${hide}></span>` : nothing}
    <span class="fd-st-h">${s.headline}</span>
    <span class="fd-st-m">${[s.sourceName, s.publishedText].filter(Boolean).join(' · ')}</span>
  </a>`;
}

/** clips(card, clipHref): a sideways row of Watch clips; a tap opens that clip in Watch */
export function clips(c, clipHref) {
  return html`<section class="card fd fd-cl" data-card="clips" aria-label="Clips">
    ${head(c.mine ? 'Clips of your teams' : 'Clips you might like')}
    <div class="fd-cl-s" role="list">${c.clips.map((it) => key(it.id, html`<a class="fd-cl-i" role="listitem" href=${clipHref(it)} data-clip=${it.id} aria-label=${'Play clip: ' + it.title}>
      ${it.poster ? html`<img class="fd-cl-im" src=${it.poster} alt="" loading="lazy" decoding="async" @error=${hide}>` : nothing}
      <span class="fd-cl-pl" aria-hidden="true">${wglyph('play', 'gly fd-cl-g')}</span>
      <span class="fd-cl-t" aria-hidden="true">${it.title}</span></a>`))}</div>
  </section>`;
}

/** injury(card): the day's injury updates: photo, name, what, the status badge (Out red with a cross, Day to day amber;
    Cleared in plain ink), the expected return, the team logo. A tap opens the quick card. */
export function injury(c) {
  return html`<section class="card fd fd-in" data-card="injury" aria-label="Injury updates">
    ${head(c.mine ? 'Injury updates, your teams' : 'Injury updates')}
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
    ${head('Standings', m.group || null)}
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
    ${head('Recruiting', r.rankText)}
    <span class="fd-mv-b">${avatar({ photo: r.photo, name: { full: r.name, initials: r.initials } }, null, 'l')}
      <span class="fd-mv-tx"><span class="fd-mv-n">${r.name}</span><span class="fd-mv-t">${r.flip ? 'Flips to ' : 'Commits to '}${r.school}</span></span>
      ${r.logo ? html`<span class="logo logo--head"><img class="logo-l" src=${r.logo} alt="" loading="lazy" decoding="async" @error=${hide}></span>` : nothing}</span>
  </a>`;
}

/** dayHead(text): the quiet label over an earlier day */
export const dayHead = (text) => html`<h2 class="fd-day">${text}</h2>`;
/** skeletons while a day loads (fixed heights, so nothing jumps) */
export const skeletons = (n = 2) => html`<div class="fd-sk-w" aria-busy="true" aria-label="Loading">${Array.from({ length: n }, (_, i) => html`<span class=${'card fd-sk fd-sk--' + (i % 2 ? 'b' : 'a')}></span>`)}</div>`;
/** endNote(text): the quiet line at the season's first day */
export const endNote = (text) => html`<p class="fd-end" role="note">${glyph('check', { cls: 'gly fd-end-g' })}<span>${text}</span></p>`;
