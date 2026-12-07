// FotMob-style glyphs on a 24 grid: solid shapes with knocked-out detail (even-odd fill, so no mask and no second
// colour). Bottom bar icons are always filled, grey when off and ink when on, as FotMob's are. Nav icons (bell, share,
// sliders, gear, history) are drawn as 1.8 strokes, as FotMob's top bar draws them.
import { html } from '../../core/html.js';

const FILL = {
  // A court seen from above: rounded board, half-court line, centre circle and both keys cut out.
  games: 'M4 4.5h16a2.5 2.5 0 0 1 2.5 2.5v10a2.5 2.5 0 0 1-2.5 2.5H4A2.5 2.5 0 0 1 1.5 17V7A2.5 2.5 0 0 1 4 4.5Z'
    + 'M11.2 6.3H4a.7.7 0 0 0-.7.7v2.6h3.2a.8.8 0 0 1 .8.8v3.8a.8.8 0 0 1-.8.8H3.3V17c0 .4.3.7.7.7h7.2v-2.6a3.1 3.1 0 0 1 0-6.2Z'
    + 'M12.8 6.3v2.6a3.1 3.1 0 0 1 0 6.2v2.6H20a.7.7 0 0 0 .7-.7v-2.6h-3.2a.8.8 0 0 1-.8-.8v-3.8a.8.8 0 0 1 .8-.8h3.2V7a.7.7 0 0 0-.7-.7Z'
    + 'M11.2 10.5a1.5 1.5 0 0 0 0 3ZM12.8 10.5v3a1.5 1.5 0 0 0 0-3Z',
  // Folded newspaper: page with a photo block and text lines knocked out.
  news: 'M5 3h12.5A1.5 1.5 0 0 1 19 4.5V19a2 2 0 0 0 2-2V8h1.5v9a3.5 3.5 0 0 1-3.5 3.5H5A1.5 1.5 0 0 1 3.5 19V4.5A1.5 1.5 0 0 1 5 3Z'
    + 'M6.5 6.2h4.6v4.6H6.5ZM12.8 6.4h3.4v1.5h-3.4ZM12.8 9.2h3.4v1.5h-3.4ZM6.5 12.6h9.7v1.5H6.5ZM6.5 15.6h9.7v1.5H6.5Z',
  // Three bars on a base.
  stats: 'M3.5 21h17v-1.6h-17ZM4.5 11.8a1.3 1.3 0 0 1 1.3-1.3h1.9A1.3 1.3 0 0 1 9 11.8v6.4H4.5ZM9.75 5.3A1.3 1.3 0 0 1 11.05 4h1.9a1.3 1.3 0 0 1 1.3 1.3v12.9h-4.5ZM15 8.8a1.3 1.3 0 0 1 1.3-1.3h1.9a1.3 1.3 0 0 1 1.3 1.3v9.4H15Z',
  // Screen with the play triangle knocked out.
  watch: 'M5 4h14a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3ZM10 8.6v6.8a.6.6 0 0 0 .9.5l5.4-3.4a.6.6 0 0 0 0-1l-5.4-3.4a.6.6 0 0 0-.9.5Z',
  // Heavy magnifier.
  search: 'M10.5 2.5a8 8 0 0 1 6.4 12.8l4.6 4.6a1.3 1.3 0 0 1-1.8 1.8l-4.6-4.6A8 8 0 1 1 10.5 2.5ZM10.5 5.2a5.3 5.3 0 1 0 0 10.6 5.3 5.3 0 0 0 0-10.6Z',
  // Trending: a pulse line knocked out of a disc.
  trend: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20ZM4.8 12.9h3.6l1.6-3.6 3 6.7 2.2-4.3h4v-1.6h-5l-1.2 2.4-3-6.7-2.6 5.5H4.8Z',
  check: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20ZM16.6 8.3l-6 6.1-3.1-3.1-1.2 1.2 4.3 4.3 7.2-7.3Z',
  chevronDown: 'M5.6 8.6 12 15l6.4-6.4-1.2-1.2L12 12.6 6.8 7.4Z',
  chevronUp: 'M5.6 15.4 12 9l6.4 6.4-1.2 1.2L12 11.4l-5.2 5.2Z',
  chevronRight: 'M8.6 5.6 15 12l-6.4 6.4-1.2-1.2 5.2-5.2-5.2-5.2Z',
  // round 12 Q2: Sofascore's back, a straight arrow with a heavy 2.4 stroke (was a thin chevron), on every page
  back: 'M20.5 10.8H8.9l5.3-5.3-1.7-1.7L4.3 12l8.2 8.2 1.7-1.7-5.3-5.3h11.6Z',
  chevronLeft: 'M15.4 5.6 9 12l6.4 6.4 1.2-1.2L11.4 12l5.2-5.2Z',
  play: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20ZM10 7.8v8.4l6.6-4.2Z',
  // FotMob's Following star.
  star: 'M12 2.6l2.9 6 6.6.8-4.9 4.6 1.3 6.5L12 17.3l-5.9 3.2 1.3-6.5L2.5 9.4l6.6-.8Z',
  // round 10: the medical cross on the injury Out badge
  cross: 'M9.8 3h4.4v6.8H21v4.4h-6.8V21H9.8v-6.8H3V9.8h6.8Z',
  // round 12: a plain shield, the place of a team the feed does not name (a free agent signing, a waived player)
  shield: 'M12 2.5 20 5.4v6.1c0 4.9-3.3 8.8-8 10-4.7-1.2-8-5.1-8-10V5.4Z',
  // round 12 (B): a pinned league on Games, the pin filled (its outline drawn as 'pin' below)
  pinOn: 'M8.4 2.1h7.2l-1.1 6.5 3.9 3.9v3.4h-4.6v6h-1.6v-6H6.6v-3.4l3.9-3.9Z',
  // round 12 (B): the bottom bar's filled icons (B.dc.html): Leagues a trophy, For you two sparkles; Games is the filled
  // ball (chrome.js ballMark), Watch the screen above
  trophy: 'M7 3h10v2h3.5v2.5a4.5 4.5 0 0 1-4 4.5 5 5 0 0 1-3.5 3V17h3v2.5H8V17h3v-2a5 5 0 0 1-3.5-3 4.5 4.5 0 0 1-4-4.5V5H7Zm-1.5 4v.5a2.5 2.5 0 0 0 1.6 2.3A6 6 0 0 1 7 8.5V7Zm13 0H17v1.5a6 6 0 0 1-.1 1.3 2.5 2.5 0 0 0 1.6-2.3ZM6.5 20h11v2h-11Z',
  // round 12 (B): the band's Settings gear, filled as Sofascore's
  gearFill: 'M10.3 3.85h3.4l.5 2.6c.6.2 1.2.5 1.7.9l2.5-.9 1.7 2.9-2 1.7a7 7 0 0 1 0 1.9l2 1.7-1.7 2.9-2.5-.9c-.5.4-1.1.7-1.7.9l-.5 2.6h-3.4l-.5-2.6c-.6-.2-1.2-.5-1.7-.9l-2.5.9-1.7-2.9 2-1.7a7 7 0 0 1 0-1.9l-2-1.7 1.7-2.9 2.5.9c.5-.4 1.1-.7 1.7-.9ZM12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8Z',
  sparkle: 'M10.5 2.5c.7 4.6 2.8 6.8 7.6 7.7-4.8.9-6.9 3.1-7.6 7.7-.7-4.6-2.8-6.8-7.6-7.7 4.8-.9 6.9-3.1 7.6-7.7ZM18.5 14.5c.3 2 1.2 3 3.2 3.3-2 .4-2.9 1.3-3.2 3.4-.3-2.1-1.2-3-3.2-3.4 2-.3 2.9-1.3 3.2-3.3Z',
};

const STROKE = {
  bell: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.8h-15ZM10 20.5a2 2 0 0 0 4 0',
  share: 'M12 3v12M8 6.5 12 3l4 3.5M8.5 10H6.5v10.5h11V10h-2',
  sliders: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  history: 'M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v3.2h3.2M12 8v4.3l2.8 1.7',
  find: 'M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13ZM15.2 15.2 20 20',
  /* round 12 (B): a league that can be pinned on Games */
  pin: 'M9 3h6l-1 6 4 4v2H6v-2l4-4ZM12 15v6',
  /* round 4 (shell): the back arrow and X of the search sheet, the month arrows, the clock of the empty Live state, and
     the gear redrawn: eight even teeth around a clean ring, computed, not traced */
  arrowBack: 'M20 12H5M11 6l-6 6 6 6',
  close: 'M6 6l12 12M18 6 6 18',
  mic: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3ZM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21',   // round 12 Q2: voice search
  left: 'M15 6l-6 6 6 6',
  right: 'M9 6l6 6-6 6',
  clock: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18ZM12 7v5l3.2 2',
  cog: 'M10.13 2.79h3.74l.83 2.64.03.02 2.46-1.28 2.64 2.64-1.28 2.46.02.03 2.64.83v3.74l-2.64.83-.02.03 1.28 2.46-2.64 2.64-2.46-1.28-.03.02-.83 2.64h-3.74l-.83-2.64-.03-.02-2.46 1.28-2.64-2.64 1.28-2.46-.02-.03-2.64-.83v-3.74l2.64-.83.02-.03-1.28-2.46 2.64-2.64 2.46 1.28.03-.02ZM12 8.9a3.1 3.1 0 1 0 0 6.2 3.1 3.1 0 0 0 0-6.2Z',
};
STROKE.gear = STROKE.cog;   // one settings gear everywhere: 'gear' draws the round 4 cog (Games bar, Following header)

/** glyph(name, {label, cls}) */
export function glyph(name, { label = null, cls = 'gly' } = {}) {
  const d = FILL[name];
  const s = STROKE[name];
  const a = label ? { role: 'img', label } : { role: null, label: null };
  return d
    ? html`<svg class=${cls} viewBox="0 0 24 24" role=${a.role} aria-label=${a.label} aria-hidden=${label ? null : 'true'}><path fill-rule="evenodd" d=${d}></path></svg>`
    : html`<svg class=${cls + ' gly--line'} viewBox="0 0 24 24" role=${a.role} aria-label=${a.label} aria-hidden=${label ? null : 'true'}><path d=${s}></path></svg>`;
}

/** The calendar with today's day number in it, as FotMob's top bar draws it. */
/* minor 18: the day number drew at 8.5 px inside a 24 px icon, too small to read; the icon is a plain calendar (FotMob's)
   and the selected day is in the day row under it. day is kept in the signature for callers. */
export function calendarGlyph(day) {
  return html`<svg class="gly gly--line" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h12a2.5 2.5 0 0 1 2.5 2.5V18a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 18V7.5A2.5 2.5 0 0 1 6 5ZM3.5 10h17M8 3.5v3M16 3.5v3"></path></svg>`;
}
