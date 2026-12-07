// Lineup tab (round 4, approved mockup 8): one full court, the away five on the top half and the home five on the bottom
// half, each placed by position, with fouls and the top performer's star. Round 5: during a live game the court holds the
// five on the floor now ("On the court"), a player who just came in shows "In 7:32" and one who just went out "Out 7:32" on
// the Bench list; before tip, after the final, or when the feed cannot tell who is on the floor, the starters; a team bar with the team rating on each end; then Bench, Out and the Key. Everything comes from the
// game model's `lineup` (app/models/game.js, where the rating is described). A tap on a player opens the player quick
// card (quickcard.js, openPlayerCard(league, id, seed)); if that file is not there the link leads to the profile.
import { html, key, nothing } from '../../core/html.js';
import { gameColors, teamColors, teamStyle, sideStyle } from '../../ui/color.js';
import { logo, teamName, shortName } from './util.js';
import { avatar } from './avatar.js';
import { card, empty } from './blocks.js';

let cardMod = null;
/** Open the quick card for a player; the plain link is the fallback (missing file, or a tap with a modifier key). */
export function tapPlayer(player, team) {
  return (e) => {
    if (!player || !player.id || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    const go = () => { if (player.href) location.hash = player.href; };
    cardMod = cardMod || import('./quickcard.js').catch(() => null);
    cardMod.then((m) => { if (m && typeof m.openPlayerCard === 'function') m.openPlayerCard(player.league, player.id, Object.assign({}, player, { team })); else go(); }).catch(go);
  };
}

/** ratingBadge({text, band}, big): the game rating on its colour (top, good, mid, low). */
export const ratingBadge = (r, big = false) => (r ? html`<span class=${'badge badge--rt-' + r.band + ' rat rat--' + r.band + (big ? ' rat--l' : '')}>${r.text}</span>` : nothing);

const STAR = html`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.9 6 6.5.9-4.7 4.6 1.1 6.5L12 17.5l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9z"></path></svg>`;
const starMark = () => html`<span class="mk mk--star">${STAR}</span>`;
const foulMark = (n, warn) => html`<span class=${'mk mk--pf' + (warn ? ' is-warn' : '')}>${warn ? '! ' : ''}${n}</span>`;

function say(p) {
  return [p.player.name, p.posTag || p.player.position, p.rating ? 'rating ' + p.rating.text : null, p.stats ? p.stats.map((x) => x.text + ' ' + x.label).join(', ') : null, p.fouls ? p.fouls + (p.fouls === 1 ? ' foul' : ' fouls') : null,
    p.inText ? p.inText.replace(/^In( |$)/, (m, sp) => (sp ? 'came in at ' : 'came in')) : null, p.outText ? p.outText.replace(/^Out( |$)/, (m, sp) => (sp ? 'went out at ' : 'went out')) : null,
    p.star ? 'top performer' : null].filter(Boolean).join(', ');
}

/* Under the photo: the position tag and the last name, then points, rebounds, assists. Round 5, stream T: the game
   rating box back on the photo's upper right (Sofascore's lineup), in the six rating colours. */
function node(p, team) {
  const pl = p.player; const last = String(pl.last || pl.short || pl.name || '');
  return html`<a class=${'pn pn--' + p.spot.slot} href=${pl.href} aria-label=${say(p)} @click=${tapPlayer(pl, team)}>
    <span class="pn-ph">${avatar(pl, team, 'l')}${p.rating ? ratingBadge(p.rating) : nothing}${p.fouls > 0 ? foulMark(p.fouls, p.foulWarn) : nothing}${p.inText ? html`<span class="mk mk--in">${p.inText}</span>` : nothing}${p.star
      ? starMark() : nothing}</span>
    <span class=${'pn-nm' + (last.length > 13 ? ' is-xlong' : last.length > 9 ? ' is-long' : '')}>${p.posTag ? html`<small class="pn-pos">${p.posTag}</small>` : nothing}<span class="pn-ln">${last}</span></span>
    ${p.stats ? html`<span class="pn-st" aria-hidden="true">${p.stats.map((x) => html`<span class="pn-sv"><b>${x.text}</b><small>${x.label}</small></span>`)}</span>` : nothing}</a>`;
}

/* one half court in feet-like units (390 by 340): lane, free throw circle, rim, three-point arc, half of the centre circle */
const half = () => html`<svg class="crt-fl" viewBox="0 0 390 340" preserveAspectRatio="none" aria-hidden="true">
  <rect class="crt-lane" x="132.5" y="0" width="125" height="134"></rect><path d="M148 134a47 47 0 0 0 94 0"></path><path class="crt-dash" d="M148 134a47 47 0 0 1 94 0"></path>
  <path class="crt-board" d="M171.5 28h47"></path><circle cx="195" cy="37" r="6.5"></circle><path d="M164 30a31 31 0 0 0 62 0"></path>
  <path d="M23 0V105A185 185 0 0 0 367 105V0"></path><path class="crt-mid" d="M0 340H390"></path><path class="crt-jump" d="M161 340a34 34 0 0 1 68 0z"></path></svg>`;

const isBright = (t) => { const c = teamColors(t); return !!(c && c.light.inkName === 'black'); };

function teamBar(S, where) {
  return html`<div class=${'ltb tc ltb--' + where + (isBright(S.team) ? ' is-bright' : '')} style=${teamStyle(S.team)}>${logo(S.team, 's', { onTeam: true, darkBand: true })}
    <span class="ltb-n">${teamName(S.team)}</span><span class="ltb-s">${S.courtLabel}</span></div>`;
}

/** court({lineup}): the full court with both fives (on the floor now when live and known, else the starters). Keyed by
 *  player id so a live refresh that swaps one player redraws only that node. */
export function court({ lineup: L }) {
  const c = gameColors(L.home.team, L.away.team);
  const side = (S, k) => html`<div class=${'crt-half tc crt-half--' + k + (isBright(S.team) ? ' is-bright' : '')} style=${sideStyle(c, k)}>${half()}${S.court.map((p) => key(p.player.id, node(p, S.team)))}</div>`;
  return html`<section class="lu" aria-label=${L.courtLabel}><p class="lu-how">${L.howText}</p>${teamBar(L.away, 'top')}<div class="crt">${side(L.away, 'away')}${side(L.home, 'home')}</div>${teamBar(L.home, 'bot')}</section>`;
}

const teamHead = (t, aside = null) => html`<div class="lu-th">${logo(t, 'xs')}<span>${shortName(t)}</span>${aside ? html`<span class="lu-th-a">${aside}</span>` : nothing}</div>`;

function benchRow(p, team) {
  const pl = p.player;
  return html`<a class="bn" href=${pl.href} aria-label=${say(p)} @click=${tapPlayer(pl, team)}>
    <span class="bn-av">${avatar(pl, team, 'm')}${p.star ? starMark() : nothing}</span>
    <span class="bn-tx"><span class="bn-n">${pl.name}${p.outText ? html` <span class="mk mk--out">${p.outText}</span>` : nothing}</span><span class="bn-l"><span class="bn-ls">${p.line}</span>${p.foulNote ? html` <span class="bn-ls">· <span class=${'bn-pf' + (p.foulWarn ? ' is-warn' : '')}>${p.foulNote}</span></span>` : nothing}</span></span>${p.rating ? html`<span class="bn-r">${ratingBadge(p.rating)}</span>` : nothing}</a>`;
}

/** bench({lineup}): one player per line, full name, "24 MIN · 4 PTS · 3 REB · 1 AST", the game rating box at the right (round 5 T). */
export function bench({ lineup: L }) {
  if (!L.away.bench.length && !L.home.bench.length) return nothing;
  const part = (S) => (S.bench.length ? html`${teamHead(S.team)}${S.bench.map((p) => key(p.player.id, benchRow(p, S.team)))}` : nothing);
  return card({ title: 'Bench', flush: true, body: html`${part(L.away)}${part(L.home)}` });
}

function outRow(o, team) {
  const pl = o.player;
  return html`<a class="ot" href=${pl.href} @click=${tapPlayer(pl, team)}><span class="ot-av">${avatar(pl, team, 'm')}<span class="ot-x" aria-hidden="true">+</span></span>
    <span class="ot-tx"><span class="ot-n">${pl.name}</span><span class="ot-l">${o.reason}</span>${o.returnText ? html`<span class="ot-l">${o.returnText}</span>` : nothing}</span></a>`;
}

/** outList({lineup}): who is out, each team in its own column, with the reason and the expected return. */
export function outList({ lineup: L }) {
  if (!L.away.out.length && !L.home.out.length) return nothing;
  const col = (S) => html`<div class="ot-col">${teamHead(S.team)}${S.out.length ? S.out.map((o) => key(o.player.id, outRow(o, S.team))) : html`<p class="ot-none">No one listed</p>`}</div>`;
  return card({ title: 'Out', aside: 'Reason · expected back', flush: true, body: html`<div class="ot-grid">${col(L.away)}${col(L.home)}</div>` });
}

/** lineupKey({lineup}): what the marks mean; only the marks this game shows. */
export function lineupKey({ lineup: L }) {
  const k = L.key; const n = L.foulWarnAt;
  const item = (mark, text) => html`<div class="lk-i">${mark}<span>${text}</span></div>`;
  return html`<div class="lk" aria-label="Key">
    ${k.fouls ? item(foulMark(2, false), 'Fouls') : nothing}${k.fouls || k.warn ? item(foulMark(n, true), n + ' or more fouls') : nothing}
    ${k.subIn ? item(html`<span class="mk mk--in">In</span>`, 'Came in, last minute') : nothing}${k.subOut ? item(html`<span class="mk mk--out">Out</span>`, 'Went out, last minute') : nothing}
    ${k.star ? item(starMark(), 'Top performer') : nothing}${k.out ? item(html`<span class="ot-x" aria-hidden="true">+</span>`, 'Injured') : nothing}
  </div>`;
}

/** lineupTab({lineup}): the whole tab. Before tip with no announced fives: a short note and the Out list. */
export function lineupTab({ lineup: L }) {
  return html`${L.hasCourt ? court({ lineup: L }) : card({ body: empty(L.emptyText || 'Lineups appear at tip') })}
    ${bench({ lineup: L })}${outList({ lineup: L })}${L.key.fouls || L.key.warn || L.key.subIn || L.key.subOut || L.key.star || L.key.out ? lineupKey({ lineup: L }) : nothing}`;
}
