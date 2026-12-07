// RIVL team colour rule (research2/system.md 3.5). The only source of team colour in the app.
//
// Input: a team model from RV ({color, altColor}, hex or null). Output: custom properties for an inline
// style, both themes at once, so a light and a dark surface can sit on one page:
//   --team-l / --team-d          stage and tile fill
//   --team-ink-l / --team-ink-d  text on that fill (white or black), at least 4.5:1
//   --team-deep-l / -d           a deeper step of the same colour (tile name band, pinned pills band)
//   --team-chart-l / -d          marks on a panel (bars, win chance, winner caret), at least 3:1 on the sheet
// base.css resolves them to --team, --team-ink, --team-deep and --team-chart on any [data-team] element.
//
// Steps, per theme, in OKLab:
//   1. Light identity colours (OKLab L >= 0.75 and black ink >= 7:1) keep the raw colour with black ink.
//   2. Everyone else: clamp L into 0.30..0.60 (light) or 0.36..0.60 (dark), keep hue, shrink chroma only to stay
//      in sRGB, then step L down 0.01 until white ink reaches 4.5:1.
//   3. Chart colour: light theme darkens until 3:1 on the white sheet; dark theme lifts until 3:1 on the dark sheet.
//   4. Two teams in one game closer than 0.10 (OKLab distance, chart colours): the away team takes its adjusted
//      alternate; if that is missing, colourless or still close, the away team's marks go neutral.

// The sheet and ground values mirror tokens.css (the unit test checks they agree); the maths needs numbers.
export const SHEET = { light: '#FFFFFF', dark: '#1A1C20' }; // lint-allow colour
export const GROUND = { light: '#EEF0F4', dark: '#0E0F12' }; // lint-allow colour
const WHITE = '#FFFFFF'; // lint-allow colour
const BLACK = '#000000'; // lint-allow colour
const CLAMP = { light: [0.30, 0.60], dark: [0.36, 0.60] };
export const SIMILAR = 0.10;

// ---- colour maths -----------------------------------------------------------------------------------------

export function parseHex(hex) {
  if (typeof hex !== 'string') return null;
  let h = hex.trim().replace(/^#/, '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
}

export function toHex(rgb) {
  return '#' + rgb.map((c) => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
}

const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGam = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

export function rgbToOklab([r, g, b]) {
  const R = toLin(r), G = toLin(g), B = toLin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  ];
}

// Linear-light result, unclamped, so the caller can test the gamut.
function oklabToLinear([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
  ];
}

const inGamut = (lin) => lin.every((c) => c >= -1e-4 && c <= 1 + 1e-4);

// L, a, b to sRGB, shrinking chroma (never hue) until the colour fits.
export function oklabToRgb([L, a, b]) {
  let k = 1;
  let lin = oklabToLinear([L, a, b]);
  for (let i = 0; i < 40 && !inGamut(lin); i++) {
    k *= 0.95;
    lin = oklabToLinear([L, a * k, b * k]);
  }
  return lin.map((c) => toGam(Math.min(1, Math.max(0, c))));
}

export function luminance(hex) {
  const rgb = Array.isArray(hex) ? hex : parseHex(hex);
  const [r, g, b] = rgb.map(toLin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export function distance(hexA, hexB) {
  const p = rgbToOklab(parseHex(hexA)), q = rgbToOklab(parseHex(hexB));
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

const chroma = (hex) => { const [, a, b] = rgbToOklab(parseHex(hex)); return Math.hypot(a, b); };
const withL = (lab, L) => toHex(oklabToRgb([L, lab[1], lab[2]]));

// ---- the rule ---------------------------------------------------------------------------------------------

// One theme's colours for one raw hex. Returns null when the hex is missing or unreadable.
export function adjust(hex, theme = 'light') {
  const rgb = parseHex(hex);
  if (!rgb) return null;
  const raw = toHex(rgb);
  const lab = rgbToOklab(rgb);
  const sheet = SHEET[theme];

  // 1. Light identity colours keep their colour and take black ink.
  if (lab[0] >= 0.75 && contrast(raw, BLACK) >= 7) {
    let deepL = lab[0] - 0.06;
    let deep = withL(lab, deepL);
    while (contrast(deep, BLACK) < 4.5 && deepL < 1) { deepL += 0.01; deep = withL(lab, deepL); }
    let chart = raw;
    if (theme === 'light') {
      let L = lab[0];
      while (contrast(chart, sheet) < 3 && L > 0) { L -= 0.01; chart = withL(lab, L); }
    }
    return { fill: raw, ink: BLACK, deep, chart, inkName: 'black', raw };
  }

  // 2. White ink: clamp, then step down until white reaches 4.5:1.
  const [lo, hi] = CLAMP[theme];
  let L = Math.min(hi, Math.max(lo, lab[0]));
  let fill = withL(lab, L);
  while (contrast(fill, WHITE) < 4.5 && L > 0) { L -= 0.01; fill = withL(lab, L); }
  const deep = withL(lab, Math.max(0.12, L - 0.07));

  // 3. Chart colour on the sheet.
  let chart = fill;
  if (theme === 'dark') {
    let cL = L;
    while (contrast(chart, sheet) < 3 && cL < 1) { cL += 0.01; chart = withL(lab, cL); }
  }
  return { fill, ink: WHITE, deep, chart, inkName: 'white', raw };
}

// Both themes for one team. `side` lets the pair rule swap in the alternate.
export function teamColors(team, { useAlt = false } = {}) {
  const hex = team && (useAlt ? team.altColor : team.color);
  const light = adjust(hex, 'light');
  const dark = adjust(hex, 'dark');
  if (!light || !dark) return null;
  return { light, dark };
}

const NONE = {
  fill: 'var(--team-none)', ink: 'var(--team-none-ink)', deep: 'var(--team-none-deep)', chart: 'var(--mark-neutral)',
};

function vars(c, suffix) {
  const v = c || NONE;
  return `--team-${suffix}:${v.fill};--team-ink-${suffix}:${v.ink};--team-deep-${suffix}:${v.deep};--team-chart-${suffix}:${v.chart};`;
}

// The inline style for one team surface: put it on an element with the data-team attribute.
export function teamStyle(team) {
  const c = teamColors(team);
  return vars(c && c.light, 'l') + vars(c && c.dark, 'd');
}

// Two teams in one game. Returns {home, away} styles plus what happened, per theme, for tests and the kit.
export function gameColors(home, away) {
  const h = teamColors(home);
  const a = teamColors(away);
  const alt = teamColors(away, { useAlt: true });
  const out = { home: '', away: '', note: {} };
  const pick = {};
  for (const theme of ['light', 'dark']) {
    const hc = h && h[theme];
    let ac = a && a[theme];
    let how = 'own';
    if (hc && ac && distance(hc.chart, ac.chart) < SIMILAR) {
      const alc = alt && alt[theme];
      const usable = alc && chroma(alc.chart) >= 0.03 && distance(hc.chart, alc.chart) >= SIMILAR;
      if (usable) { ac = { ...ac, chart: alc.chart }; how = 'alternate'; }
      else { ac = { ...ac, chart: 'var(--mark-neutral)' }; how = 'neutral'; }
    }
    pick[theme] = { home: hc, away: ac };
    out.note[theme] = how;
  }
  out.home = vars(pick.light.home, 'l') + vars(pick.dark.home, 'd');
  out.away = vars(pick.light.away, 'l') + vars(pick.dark.away, 'd');
  out.colors = pick;
  return out;
}

/** One side of a gameColors() pair as an inline style: style=${sideStyle(pair, 'home')}. */
export const sideStyle = (pair, side) => (pair && pair[side]) || '';

/* Round 5, stream Y: the team and player page header glow (profile.css .sh--tc). The team colour glows from the upper
   left; a second glow on the far side takes the team's alternate when it is a real colour (chroma 0.04 or more) and far
   enough from the first (SIMILAR); a white, black, grey or near-twin alternate falls back to the team colour itself.
   Returns the inline style (teamStyle plus --team-2nd-l / -d) and the classes: is-bright for a light identity colour,
   is-2nd-bright for a light second colour (both are mixed in less), is-mono when the second glow is the team colour. */
export function headGlow(team) {
  const c = teamColors(team);
  if (!c) return null;
  const a = teamColors(team, { useAlt: true });
  const own = !(a && chroma(a.light.raw) >= 0.04 && distance(a.light.raw, c.light.raw) >= SIMILAR);
  const s = own ? c : a;
  return {
    style: teamStyle(team) + `--team-2nd-l:${s.light.fill};--team-2nd-d:${s.dark.fill};`,
    cls: (c.light.inkName === 'black' ? ' is-bright' : '') + (s.light.inkName === 'black' ? ' is-2nd-bright' : '') + (own ? ' is-mono' : ''),
  };
}

/** The header's inline style: style=${headGlowStyle(team)} (the no-colour vars when the team has none). */
export const headGlowStyle = (team) => { const g = team ? headGlow(team) : null; return g ? g.style : teamStyle(null); };

/* Round 11 (Ray): a standings row highlight in the team's own colour, as a soft tint of the card. The team colour is mixed
   into the card (oklab) and stepped back until the row's ink keeps 4.5:1. Returns the inline style
   (--team-tint-l / --team-tint-d) or null for a team with no colour. */
const ROW = { light: { card: '#FFFFFF', ink: '#1B1C20', mix: 0.16 }, dark: { card: '#1A1C20', ink: '#FFFFFF', mix: 0.34 } }; // lint-allow colour
/* m4: a tint closer than this to the card (OKLab) is not visible (white, yellows, very light colours); the row then takes
   the team's second colour, else the neutral grey highlight (--sb-hi-home), so the highlighted row always shows */
export const TINT_MIN = 0.05;
function tintOne(hex, R) {
  const rgb = parseHex(hex); if (!rgb) return null;
  const t = rgbToOklab(rgb); const c = rgbToOklab(parseHex(R.card));
  let m = R.mix, out = null;
  for (; m > 0; m -= 0.02) { out = toHex(oklabToRgb(c.map((v, i) => v + (t[i] - v) * m))); if (contrast(out, R.ink) >= 4.5) break; }
  return m > 0 && distance(out, R.card) >= TINT_MIN ? out : null;
}
export function rowTint(team) {
  if (!team || !parseHex(team.color)) return null;
  const out = {};
  for (const theme of ['light', 'dark']) {
    const R = ROW[theme];
    out[theme] = tintOne(team.color, R) || tintOne(team.altColor, R) || 'var(--sb-hi-home)';
  }
  return { light: out.light, dark: out.dark, style: `--team-tint-l:${out.light};--team-tint-d:${out.dark};` };
}
/** Two teams' tints on one board (the game page): too close a pair (similar hue and lightness) puts the away team on grey. */
export const TINT_NEAR = 0.12;
export function tintsApart(home, away) {
  const h = rowTint(home), a = rowTint(away);
  /* m4: the tints actually drawn (after the second-colour fallback) must differ too */
  const near = (x, y) => (x[0] === '#' && y[0] === '#' ? distance(x, y) < TINT_MIN : x === y);
  if (h && a && (distance(home.color, away.color) < TINT_NEAR || near(h.light, a.light) || near(h.dark, a.dark))) return { home: h, away: null };
  return { home: h, away: a };
}
/** The row's inline style for a tint from rowTint or tintsApart (empty for none): style=${tintStyle(t)} */
export const tintStyle = (t) => (t ? t.style : '');

/* Round 12 (Ray picked B): a live game on Games sits on the game header's near-black with each team's colour glowing from
   its own side (away left, home right). Each glow is the team's dark-theme colour mixed into the near-black (at most 42
   percent, the mockup's strength) and stepped back until the row's grey (#A3A7AE) and the live clock's red (#FF5A4D)
   keep 4.5:1 at the glow's brightest point, so a gold or a silver team never washes out the clock. The values mirror
   tokens.css (--glow-base, --glow-ink2, --live-on-dark). The row's inline style: style=${glowRowStyle(away, home)}
   (ui/green.css .gr--glow). */
const GLOW = { base: '#0D0E11', grey: '#A3A7AE', live: '#FF5A4D', max: 0.42, step: 0.02 }; // lint-allow colour
function glowOf(tm) {
  const c = tm && !tm.tbd ? teamColors(tm) : null;
  if (!c) return 'transparent';
  const f = parseHex(c.dark.fill), b = parseHex(GLOW.base);
  for (let t = GLOW.max; t > 0; t -= GLOW.step) {
    const hex = toHex(f.map((x, i) => x * t + b[i] * (1 - t)));
    if (contrast(GLOW.grey, hex) >= 4.5 && contrast(GLOW.live, hex) >= 4.5) return hex;
  }
  return 'transparent';
}
export const glowRowStyle = (away, home) => (!away && !home ? '' : `--team-glow-a:${glowOf(away)};--team-glow-h:${glowOf(home)};`);
