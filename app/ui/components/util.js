// Shared pieces for components: icons, logos, team colour hooks, number formats.
import { html, nothing } from '../../core/html.js';
import { teamStyle, teamColors, parseHex, rgbToOklab, oklabToRgb, toHex, contrast, luminance } from '../../ui/color.js';

// Address of the sprite, relative to the page (app/index.html and app/kit.html both live in app/).
export const SPRITE = 'ui/icons.svg';

/** icon('star', {fill, size: 's'|'m'|'l'|'xs', label}) */
export function icon(name, { fill = false, size = 'm', label = null } = {}) {
  const href = `${SPRITE}#ph-${name}${fill ? '-fill' : ''}`;
  const c = `ico${size === 'm' ? '' : ' ico--' + size}`;
  return label
    ? html`<svg class=${c} role="img" aria-label=${label}><use href=${href}></use></svg>`
    : html`<svg class=${c} aria-hidden="true"><use href=${href}></use></svg>`;
}

/** The inline style for a team surface, and its class hook. Use: class="tc ..." style=${teamStyle(team)} */
export const tc = (team) => teamStyle(team);

/** Which logo art suits a team-colour surface: the dark-page art when the ink is white. */
export function logoOnTeam(team) {
  const c = teamColors(team);
  if (c && c.light.inkName === 'black') return team.logo;
  return team.logoDark || team.logo;
}

/* ESPN's dark-page art lives beside the light one (teamlogos/<league>/500/<id>.png and 500-dark/), so a team that came
   with only its light logo (recruit chips) still gets the dark one on a dark page. */
const ESPN_LOGO = /^(https:\/\/a\.espncdn\.com\/i\/teamlogos\/[a-z]+)\/500\/([^/?]+\.png)$/;
export function darkLogoOf(team) {
  if (!team) return null;
  if (team.logoDark) return team.logoDark;
  const m = ESPN_LOGO.exec(team.logo || '');
  return m ? `${m[1]}/500-dark/${m[2]}` : null;
}

/* Minor 8 (Dec 5 audit): some marks stay dark even in their dark-page art (Duke's navy D when no dark art loads,
   Oklahoma State's black letters). Once a logo has loaded, its pixels are read (ESPN's logos are served with
   Access-Control-Allow-Origin: *, checked Dec 5) and art that is mostly near-black is marked data-art="dark"; on a dark
   page that art stands on a light disc. One reading per address, kept for the visit. */
const ART = new Map();
export function artOf(img) {
  try {
    const n = 24, c = document.createElement('canvas'); c.width = n; c.height = n;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, n, n);
    const d = x.getImageData(0, 0, n, n).data; let solid = 0, dark = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) continue;
      solid++;
      const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      if (0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]) < 0.1) dark++;   // under about 2.5:1 on the dark card
    }
    return solid && dark / solid > 0.4 ? 'dark' : 'ok';
  } catch (e) { return 'ok'; }   // a picture that cannot be read keeps its look
}
const CORS = /^https:\/\/a\.espncdn\.com\//;
/* the reading uses its own copy of the picture, asked for with CORS, so the logo on screen loads exactly as before */
function judge(src) {
  if (!ART.has(src)) ART.set(src, new Promise((res) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.decoding = 'async';
    im.onload = () => res(artOf(im)); im.onerror = () => res('ok'); im.src = src; }));
  return ART.get(src);
}
const readArt = (e) => {
  const img = e.currentTarget; const src = img.currentSrc || img.src;
  if (!CORS.test(src)) return;
  judge(src).then((art) => { if ((img.currentSrc || img.src) === src && img.dataset.art !== art) img.dataset.art = art; });
};

/* Round 5 V: a logo on a dark team-colour header (game header, team, player and compare pages) is the team's own
   full-colour art. Only when that art would nearly vanish on the band is ESPN's dark-page (white) art used instead:
   the band's colour is worked out the way game.css paints it (the team colour mixed into --gh-mute in oklab, a light
   identity colour less), the logo's pixels are read, and a pixel counts as lost when it is under 1.3:1 against the band,
   or darker than the band and under 2:1. More than 60% of the solid pixels lost: the white art. */
export function bandOf(team) {
  const cs = getComputedStyle(document.documentElement);
  const mute = cs.getPropertyValue('--gh-mute').trim();
  if (!parseHex(mute)) return null;
  const c = team ? teamColors(team) : null;
  if (!c) return toHex(parseHex(mute));
  const pct = parseFloat(cs.getPropertyValue(c.light.inkName === 'black' ? '--gh-band-bright' : '--gh-band')) / 100;
  if (!(pct >= 0)) return toHex(parseHex(mute));
  const a = rgbToOklab(parseHex(c.light.fill)), b = rgbToOklab(parseHex(mute));
  return toHex(oklabToRgb(a.map((v, i) => v * pct + b[i] * (1 - pct))));
}
export function lostOnBand(img, band) {
  try {
    const n = 32, cv = document.createElement('canvas'); cv.width = n; cv.height = n;
    const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, n, n);
    const d = x.getImageData(0, 0, n, n).data; const lb = luminance(band); let solid = 0, lost = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) continue;
      solid++;
      const px = [d[i] / 255, d[i + 1] / 255, d[i + 2] / 255]; const k = contrast(px, band);
      if (k < 1.3 || (luminance(px) < lb && k < 2)) lost++;
    }
    return solid > 0 && lost / solid > 0.6;
  } catch (e) { return false; }
}
const BAND = new Map();
function judgeBand(src, band) {
  const k = src + '|' + band;
  if (!BAND.has(k)) BAND.set(k, new Promise((res) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.decoding = 'async';
    im.onload = () => res(lostOnBand(im, band)); im.onerror = () => res(false); im.src = src; }));
  return BAND.get(k);
}
/** bandLogo(team, size, {bandTeam}): the logo on a dark team-colour header. bandTeam: whose colour the band is
    (default the team itself; null for the neutral slate). */
export function bandLogo(team, size = 'head', { bandTeam } = {}) {
  if (!team || !team.logo) return logo(team, size);
  const alt = darkLogoOf(team);
  const bt = bandTeam === undefined ? team : bandTeam;
  const check = (e) => {
    const img = e.currentTarget; const src = img.getAttribute('src');
    if (src !== team.logo || !alt || !CORS.test(src)) return;
    const band = bandOf(bt); if (!band) return;
    judgeBand(src, band).then((lost) => { if (lost && img.getAttribute('src') === team.logo) { img.dataset.art = 'band-alt'; img.src = alt; } });
  };
  const fail = (e) => { const img = e.currentTarget; if (img.getAttribute('src') !== team.logo) img.src = team.logo; else img.hidden = true; };
  return html`<span class=${'logo logo--' + size + ' logo--onband'} aria-hidden="true"><img class="logo-l" src=${team.logo} alt="" decoding="async" @load=${check} @error=${fail}></span>`;
}

/** A logo straight on the surface: no box, no ring. Equal slot sizes; the art is contained. darkBand: the logo sits on
    a band that turns neutral in dark mode (team and player headers), so the dark-page art is used there. */
/* Round 12 (Ray: logos looked scratchy, Golden State most): a 500 px logo scaled by the browser to a 20 to 40 px slot
   loses its fine lines. ESPN's own resizer (the combiner, the address its feeds use for logos, transparent kept) serves
   the art at the size the slot needs, so every ESPN logo gets a srcset of resized copies plus the 500 px original, and
   the browser picks by the slot's real width and the screen's pixel ratio (sizes=auto; a lazy image is measured before
   it loads). Anything else keeps its one address. A resized copy that fails falls back to the original once. */
const ESPN_ART = /^https:\/\/a\.espncdn\.com(\/i\/(?:teamlogos|espn\/misc_logos)\/[^?#]+\.png)$/;
const STEPS = [48, 96, 144, 240];
export function logoSet(url) {
  const m = ESPN_ART.exec(url || '');
  if (!m) return null;
  return STEPS.map((w) => `https://a.espncdn.com/combiner/i?img=${m[1]}&w=${w}&h=${w}&transparent=true ${w}w`).concat(url + ' 500w').join(', ');
}
/* the slot's width for the browser's pick, by the logo's size name, generous so the copy is never too small (the
   slots differ by screen; sizes=auto is not used: Chrome then sizes the image as a 300 x 150 box until it loads) */
const SLOT = { head: '4rem', league: '2.5rem', band: '8rem', big: '8rem' };
export const logoSizes = (size) => SLOT[size] || '2.5rem';
/* a resized copy that failed: the original once (the same src, so its own failure is read from decode(), which an
   unchanged src does not report as a second error) */
const unset = (img, orig) => {
  if (!img.hasAttribute('srcset')) return false;
  img.removeAttribute('srcset'); img.removeAttribute('sizes'); if (orig && img.getAttribute('src') !== orig) img.src = orig;
  img.decode().catch(() => { img.hidden = true; });
  return true;
};

export function logo(team, size = 's', { onTeam = false, dim = false, darkBand = false } = {}) {
  if (!team) return html`<span class=${'logo logo--' + size} aria-hidden="true"></span>`;
  const src = onTeam ? logoOnTeam(team) : team.logo;
  /* Round 12 (Ray): on a dark page ESPN's dark-page art (its 500-dark cut, made for dark backgrounds) replaces the old
     light disc behind dark marks; no circle behind any logo. A team with no dark cut keeps its own art (the dark one
     fails and hides). Both carry a soft shadow that lifts a dark mark off a dark card (components.css). A logo on its
     own team colour (onTeam) still picks its art by the ink of that colour. */
  const dark = onTeam ? null : darkLogoOf(team);
  // A failed resized copy falls back to its original; a failed dark-page or on-colour logo to the light art once, then hides.
  const fallback = (e) => {
    const img = e.currentTarget; if (unset(img, img.dataset.orig)) return;
    if (!img.dataset.fb && team.logo && img.getAttribute('src') !== team.logo) { img.dataset.fb = '1'; img.src = team.logo; }
    else img.hidden = true;
  };
  const hide = (e) => { const img = e.currentTarget; if (unset(img, img.dataset.orig)) return; img.hidden = true; };
  const one = (cls, url, onErr) => html`<img class=${cls} src=${url} srcset=${logoSet(url) || nothing} sizes=${logoSet(url) ? logoSizes(size) : nothing} data-orig=${url}
    alt="" loading="lazy" decoding="async" @load=${readArt} @error=${onErr}>`;
  return html`<span class=${'logo logo--' + size + (dim ? ' is-dim' : '')} aria-hidden="true">${src
    ? html`${one('logo-l', src, onTeam ? fallback : hide)}${dark && dark !== src ? one('logo-d', dark, hide) : nothing}`
    : nothing}</span>`;
}

/** Split "7:30 PM" into digits and unit (FotMob stacks them in two lines). */
export function timeParts(text) {
  const m = /^(\d{1,2}:\d{2})\s*(AM|PM)$/i.exec(text || '');
  return m ? { digits: m[1], unit: m[2].toUpperCase() } : null;
}

/** Per-game figures always carry one decimal. */
export const perGame = (v) => (v == null || Number.isNaN(+v) ? '-' : (+v).toFixed(1));

/** A whole-number win chance. */
export const pct = (v) => (v == null ? '-' : `${Math.round(v)}%`);

/** 1st, 2nd, 3rd ... */
export function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** A team's printed name: displayName, which carries Men or Women for a college. */
export const teamName = (t) => (t ? t.displayName || t.name || t.short : 'To be decided');

/** The label for a team inside a game: the nickname for a pro team ("Lakers"), the school with Men or Women for a
    college ("USC Women"), so a men's and a women's team can never be mistaken. */
export const rowName = (t) => (!t ? 'To be decided' : t.gender ? t.displayName || t.name : t.short || t.displayName || t.name);

/** shortName(t): one name for a team everywhere in and around a game (rows, the game header, Game flow, win chance):
    a pro team's nickname ("Lakers"), a college's school ("UConn", "Maryland"), never its mascot ("Huskies"). Men or Women
    goes on the small line under it, not in the name. The game summary feed sends the mascot as the short name, so a
    short name that is the nickname (or the end of the full name after the school) gives way to the school. */
export const shortName = (t) => {
  if (!t || t.tbd) return 'To be decided';
  if (!t.gender) return t.short || t.displayName || t.name || t.abbr || 'To be decided';
  const mascot = t.short && ((t.nickname && t.short === t.nickname) || (t.location && t.name && t.name === t.location + ' ' + t.short));
  return (!mascot && t.short) || t.location || t.short || t.abbr || t.name || 'To be decided';
};
