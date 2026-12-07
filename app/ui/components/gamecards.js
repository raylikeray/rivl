/* Game page, Sofascore's Details cards (round 5, stream T). Every string comes from the game model (app/models/game.js):
     formCard     Team form: each team's last five results, the opponent's logo over a green (win) or red (loss) score chip
     h2hCard      Head to head: this season's other meetings, wins each side, the shared compact game rows
     missingCard  Missing players: Out (red cross) and Day-to-day or Questionable (orange cross), with the reason
     potgCard     Player of the game (a final): the top game rating with the headshot, the rating box and the stat line
     download     Add to calendar: an .ics file built here for a game still to come (gamepage.js eventInfo draws the button)
   Each returns nothing when the model has nothing for it. Styles: ui/game.css (round 5, stream T block). */
import { html, key, nothing } from '../../core/html.js';
import { logo, shortName } from './util.js';
import { avatar } from './avatar.js';
import { card } from './blocks.js';
import { gameRow } from './games.js';
import { ratingBadge, tapPlayer } from './lineup.js';

/** formCard({away, home, form:{away, home}}): rows with no results are left out; nothing when neither has any. */
export function formCard({ away, home, form, pending, keep }) {
  /* round 12: the card keeps one height from its first paint. While the team answers load it is drawn at its final size
     with skeleton chips (pending); once here both rows always show, a side with no finals yet saying so in a row of the
     same height, so nothing below it moves when the data lands. */
  const has = (k) => !!(form && form[k] && form[k].length);
  if (!pending && !keep && !has('away') && !has('home')) return nothing;   // keep: shown already and in view, so it stays (saying so)
  const cell = (f) => html`<a class="gxf-c" href=${f.href} aria-label=${(f.won ? 'Won ' : 'Lost ') + (f.scoreText || '') + (f.home ? ' against ' : ' at ') + (f.opponent ? f.opponent.name : '')}>
    ${logo(f.opponent, 's')}<span class=${'gxf-s ' + (f.won ? 'is-w' : 'is-l')}>${f.scoreText || (f.won ? 'W' : 'L')}</span></a>`;
  const skel = html`${[0, 1, 2, 3, 4].map(() => html`<span class="gxf-c gxf-c--sk" aria-hidden="true"><i class="sk-c gxf-sk-l"></i><i class="sk-b gxf-sk-s"></i></span>`)}`;
  const row = (k, t) => html`<div class="gxf-r">
    <span class="gxf-t">${logo(t, 's')}<span class="vh">${t.name}${has(k) ? `, last ${form[k].length} games, oldest first` : ''}</span></span>
    <span class="gxf-g">${pending ? skel : has(k) ? form[k].map((f) => key(f.id, cell(f))) : html`<span class="gxf-none">No finals yet</span>`}</span></div>`;
  return card({ title: 'Team form', body: html`<div class="gxf" aria-busy=${pending ? 'true' : 'false'}>${row('away', away)}${row('home', home)}</div>` });
}

/** h2hCard({h2h, away, home}): Sofascore's compact Head to head card. */
export function h2hCard({ h2h, away, home }) {
  if (!h2h || !h2h.games.length) return nothing;
  const top = h2h.played ? html`<div class="gxh-top" aria-label=${`${away.short} ${h2h.awayWins} wins, ${home.short} ${h2h.homeWins} wins`}>
    <span class="gxh-s">${logo(away, 's')}<b>${h2h.awayWins}</b></span><span class="gxh-m">Wins</span><span class="gxh-s hh-s--h"><b>${h2h.homeWins}</b>${logo(home, 's')}</span></div>` : nothing;
  return card({ title: 'Head to head', aside: 'This season', flush: true, body: html`${top}<div class="gxh-l">${h2h.games.map((g) => key(g.id, gameRow(g, { href: g.href, date: g.dayText })))}</div>` });
}

const CROSS = html`<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 1.5h3v3h3v3h-3v3h-3v-3h-3v-3h3z"></path></svg>`;
function missRow(p, team) {
  const pl = p.player;
  return html`<a class="gxm" href=${pl.href} @click=${tapPlayer(pl, team)} aria-label=${[pl.name, p.statusText, p.reason].filter(Boolean).join(', ')}>
    <span class="gxm-av">${avatar(pl, team, 'm')}<span class=${'gxm-x gxm-x--' + p.kind}>${CROSS}</span></span>
    <span class="gxm-tx"><span class="gxm-n">${pl.short || pl.name}</span><span class="gxm-l">${[p.statusText, p.reason].filter(Boolean).join(' \u00b7 ')}</span></span></a>`;
}
/** missingCard({missing, away, home}): two columns, away then home. */
export function missingCard({ missing, away, home }) {
  if (!missing) return nothing;
  const col = (list, t) => html`<div class="gxm-col"><div class="gxm-h">${logo(t, 'xs')}<span>${shortName(t)}</span></div>
    ${list.length ? list.map((p) => key(p.player.id, missRow(p, t))) : html`<p class="gxm-none">No one listed</p>`}</div>`;
  return card({ title: 'Missing players', flush: true, body: html`<div class="gxm-grid">${col(missing.away, away)}${col(missing.home, home)}</div>` });
}

/** potgCard({potg}): the player with the top game rating. */
export function potgCard({ potg }) {
  if (!potg) return nothing;
  const pl = potg.player;
  return card({ title: 'Player of the game', body: html`<a class="gxp" href=${pl.href} @click=${tapPlayer(pl, potg.team)} aria-label=${`Player of the game: ${pl.name}, rating ${potg.rating.text}, ${potg.line || ''}`}>
    <span class="gxp-av">${avatar(pl, potg.team, 'l')}<span class="gxp-b">${logo(potg.team, 'xs')}</span></span>
    <span class="gxp-tx"><span class="gxp-n">${pl.name}</span><span class="gxp-s">${[shortName(potg.team), potg.posTag].filter(Boolean).join(' \u00b7 ')}</span>${potg.line ? html`<span class="gxp-l">${potg.line}</span>` : nothing}</span>
    ${ratingBadge(potg.rating, true)}</a>` });
}

/* ---------- Add to calendar: an .ics file (RFC 5545), built and downloaded here ---------- */
const icsTime = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const icsText = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
/** icsOf(ics): the file's text */
export function icsOf(ics) {
  const start = Date.parse(ics.startIso);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//RIVL//Game//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT', 'UID:' + ics.uid, 'DTSTAMP:' + icsTime(Date.now()),
    'DTSTART:' + icsTime(start), 'DTEND:' + icsTime(start + ics.minutes * 60000), 'SUMMARY:' + icsText(ics.title),
    ics.location ? 'LOCATION:' + icsText(ics.location) : null, ics.description ? 'DESCRIPTION:' + icsText(ics.description) : null, 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n') + '\r\n';
}
export function download(ics) {
  const url = URL.createObjectURL(new Blob([icsOf(ics)], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = ics.title.replace(/[^\w ]+/g, '').replace(/\s+/g, '-') + '.ics';
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
