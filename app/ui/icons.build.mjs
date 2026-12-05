// Builds app/ui/icons.svg: one sprite, Phosphor-like, on a 24 grid.
// Regular: 1.5 stroke, round caps and joins, no fill. Fill: solid shapes; inner details that must read as gaps are
// drawn in var(--ico-knock), which defaults to the sheet colour (base.css) and is set by any surface that holds a
// filled icon on another colour. No masks, so the sprite also works when referenced from another file.
// Run: node app/ui/icons.build.mjs
import { writeFileSync } from 'node:fs';

const S = (d, w = 1.5) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const F = (d) => `<path d="${d}" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>`;
const K = (d, w = 1.5) => `<path d="${d}" fill="none" style="stroke:var(--ico-knock)" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const C = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="currentColor" stroke-width="1.5"/>`;
const CF = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="currentColor"/>`;
const circ = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const r2 = (n) => +n.toFixed(2);

function starPath(cx = 12, cy = 12.9, R = 9.6, k = 0.49) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? R * k : R;
    pts.push(`${r2(cx + r * Math.cos(a))} ${r2(cy + r * Math.sin(a))}`);
  }
  return 'M' + pts.join('L') + 'Z';
}

// arc helper for the sound waves: centre, radius, from and to angle in degrees
function arc(cx, cy, r, a0, a1) {
  const p = (a) => [r2(cx + r * Math.cos((a * Math.PI) / 180)), r2(cy + r * Math.sin((a * Math.PI) / 180))];
  const [x0, y0] = p(a0), [x1, y1] = p(a1);
  return `M${x0} ${y0}A${r} ${r} 0 0 1 ${x1} ${y1}`;
}

const seams = 'M12 3V21M3 12H21M5.64 5.64Q11.1 12 5.64 18.36M18.36 5.64Q12.9 12 18.36 18.36';
const speakerBody = 'M7.5 15.75H3.75A.75 .75 0 0 1 3 15V9A.75 .75 0 0 1 3.75 8.25H7.5L13.5 3.75V20.25Z';
const waves = arc(13.5, 12, 3.75, -48, 48) + arc(13.5, 12, 7.5, -48, 48);
const cupBody = 'M5.25 4.5H18.75V10.5A6.75 6.75 0 0 1 5.25 10.5Z';
const handles = 'M5.25 6.75H3.75A1.5 1.5 0 0 0 2.25 8.25V9A3 3 0 0 0 5.25 12h.3M18.75 6.75H20.25A1.5 1.5 0 0 1 21.75 8.25V9A3 3 0 0 1 18.75 12h-.3M12 17.25V20.25M8.25 20.25H15.75';
const roof = 'M1.5 9L12 4.5L22.5 9L12 13.5Z';
const capBody = 'M6 11.6V16.5C6 17.6 8.7 19.5 12 19.5S18 17.6 18 16.5V11.6';
const pin = 'M12 21.75S19.5 15.75 19.5 9.75A7.5 7.5 0 0 0 4.5 9.75C4.5 15.75 12 21.75 12 21.75Z';
const cross = 'M9 3.75H15V9H20.25V15H15V20.25H9V15H3.75V9H9Z';
const clockArc = 'M6.17 17.83A8.25 8.25 0 1 0 6.17 6.17L3.75 8.59';

const icons = {
  'magnifying-glass': [C(10.5, 10.5, 6.75) + S('M15.27 15.27L21 21'), CF(10.5, 10.5, 7.5) + S('M15.27 15.27L21 21', 2)],
  basketball: [C(12, 12, 9) + S(seams), CF(12, 12, 9.75) + K(seams)],
  'calendar-blank': [S('M4.5 4.5H19.5A.75 .75 0 0 1 20.25 5.25V19.5A.75 .75 0 0 1 19.5 20.25H4.5A.75 .75 0 0 1 3.75 19.5V5.25A.75 .75 0 0 1 4.5 4.5ZM16.5 2.25V6M7.5 2.25V6M3.75 9H20.25'),
    F('M4.5 4.5H19.5A.75 .75 0 0 1 20.25 5.25V19.5A.75 .75 0 0 1 19.5 20.25H4.5A.75 .75 0 0 1 3.75 19.5V5.25A.75 .75 0 0 1 4.5 4.5Z') + S('M16.5 2.25V6M7.5 2.25V6') + K('M3.75 9H20.25')],
  'chart-bar': [S('M3 20.25H21M4.5 20.25V13.5H9.5V20.25M9.5 20.25V8.25H14.5V20.25M14.5 20.25V3.75H19.5V20.25'),
    S('M3 20.25H21') + F('M4.5 20.25V13.5H9.5V20.25ZM9.5 20.25V8.25H14.5V20.25ZM14.5 20.25V3.75H19.5V20.25Z') + K('M9.5 19.5V13.5M14.5 19.5V8.25', 1)],
  'play-circle': [C(12, 12, 9) + S('M15.75 12L10.5 8.25V15.75Z'), CF(12, 12, 9.75) + `<path d="M15.75 12L10.5 8.25V15.75Z" style="fill:var(--ico-knock);stroke:var(--ico-knock)" stroke-width="1.5" stroke-linejoin="round"/>`],
  'caret-left': [S('M15 19.5L7.5 12L15 4.5'), F('M15 19.5L7.5 12L15 4.5Z')],
  'caret-right': [S('M9 4.5L16.5 12L9 19.5'), F('M9 4.5L16.5 12L9 19.5Z')],
  'caret-down': [S('M19.5 9L12 16.5L4.5 9'), F('M19.5 9L12 16.5L4.5 9Z')],
  'caret-up': [S('M4.5 15L12 7.5L19.5 15'), F('M4.5 15L12 7.5L19.5 15Z')],
  star: [S(starPath()), F(starPath())],
  x: [S('M18.75 5.25L5.25 18.75M18.75 18.75L5.25 5.25'), S('M18.75 5.25L5.25 18.75M18.75 18.75L5.25 5.25', 2.25)],
  plus: [S('M3.75 12H20.25M12 3.75V20.25'), S('M3.75 12H20.25M12 3.75V20.25', 2.25)],
  check: [S('M3.75 12.75L9 18L20.25 6.75'), S('M3.75 12.75L9 18L20.25 6.75', 2.25)],
  'speaker-high': [S(speakerBody + 'M7.5 8.25V15.75') + S(waves), F(speakerBody) + S(waves)],
  'speaker-x': [S(speakerBody + 'M7.5 8.25V15.75') + S('M16.5 9.75L21 14.25M21 9.75L16.5 14.25'), F(speakerBody) + S('M16.5 9.75L21 14.25M21 9.75L16.5 14.25')],
  play: [S('M7.5 4.5V19.5L19.5 12Z'), F('M7.5 4.5V19.5L19.5 12Z')],
  pause: [S('M6 3.75H9A.75 .75 0 0 1 9.75 4.5V19.5A.75 .75 0 0 1 9 20.25H6A.75 .75 0 0 1 5.25 19.5V4.5A.75 .75 0 0 1 6 3.75ZM15 3.75H18A.75 .75 0 0 1 18.75 4.5V19.5A.75 .75 0 0 1 18 20.25H15A.75 .75 0 0 1 14.25 19.5V4.5A.75 .75 0 0 1 15 3.75Z'),
    F('M6 3.75H9A.75 .75 0 0 1 9.75 4.5V19.5A.75 .75 0 0 1 9 20.25H6A.75 .75 0 0 1 5.25 19.5V4.5A.75 .75 0 0 1 6 3.75ZM15 3.75H18A.75 .75 0 0 1 18.75 4.5V19.5A.75 .75 0 0 1 18 20.25H15A.75 .75 0 0 1 14.25 19.5V4.5A.75 .75 0 0 1 15 3.75Z')],
  'first-aid': [S(cross), F(cross)],
  'graduation-cap': [S(roof) + S(capBody) + S('M22.5 9V15'), F(roof) + F(capBody + 'L12 14.4Z') + S('M22.5 9V15') + K('M6 11.4L12 14.1L18 11.4', 1)],
  trophy: [S(cupBody) + S(handles), F(cupBody) + S(handles)],
  'television-simple': [S('M3.75 6.75H20.25A1.5 1.5 0 0 1 21.75 8.25V18.75A1.5 1.5 0 0 1 20.25 20.25H3.75A1.5 1.5 0 0 1 2.25 18.75V8.25A1.5 1.5 0 0 1 3.75 6.75ZM7.5 2.25L12 6.75L16.5 2.25'),
    F('M3.75 6.75H20.25A1.5 1.5 0 0 1 21.75 8.25V18.75A1.5 1.5 0 0 1 20.25 20.25H3.75A1.5 1.5 0 0 1 2.25 18.75V8.25A1.5 1.5 0 0 1 3.75 6.75Z') + S('M7.5 2.25L12 6.75L16.5 2.25')],
  'map-pin': [S(pin) + C(12, 9.75, 3), F(pin) + `<circle cx="12" cy="9.75" r="3" style="fill:var(--ico-knock)"/>`],
  'arrows-down-up': [S('M10.5 15.75L7.5 18.75L4.5 15.75M7.5 5.25V18.75M13.5 8.25L16.5 5.25L19.5 8.25M16.5 18.75V5.25'),
    S('M10.5 15.75L7.5 18.75L4.5 15.75M7.5 5.25V18.75M13.5 8.25L16.5 5.25L19.5 8.25M16.5 18.75V5.25', 2.25)],
  'clock-counter-clockwise': [S('M12 7.5V12L15.75 14.25') + S(clockArc + 'M3.75 4.5V8.59H7.84'),
    `<path d="${circ(12, 12, 8.25)}" fill="currentColor"/>` + S(clockArc + 'M3.75 4.5V8.59H7.84') + K('M12 7.5V12L15.75 14.25')],
  'x-circle': [C(12, 12, 9) + S('M15 9L9 15M15 15L9 9'), CF(12, 12, 9.75) + K('M15 9L9 15M15 15L9 9')],
  user: [C(12, 9, 5.25) + S('M3 20.25C4.82 17.1 8.12 15 12 15S19.18 17.1 21 20.25'),
    CF(12, 9, 6) + F('M3 20.25C4.82 17.1 8.12 15 12 15S19.18 17.1 21 20.25Z')],
  'funnel-simple': [S('M3.75 7.5H20.25M6.75 12H17.25M9.75 16.5H14.25'), S('M3.75 7.5H20.25M6.75 12H17.25M9.75 16.5H14.25', 2.25)],
};

let out = `<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" aria-hidden="true">\n<!-- RIVL icons: ${Object.keys(icons).length} glyphs, regular (#ph-name) and fill (#ph-name-fill). Generated by icons.build.mjs. -->\n`;
for (const [name, [reg, fill]] of Object.entries(icons)) {
  out += `<symbol id="ph-${name}" viewBox="0 0 24 24">${reg}</symbol>\n`;
  out += `<symbol id="ph-${name}-fill" viewBox="0 0 24 24">${fill}</symbol>\n`;
}
out += '</svg>\n';
writeFileSync(new URL('./icons.svg', import.meta.url), out);
console.log(Object.keys(icons).length, 'icons,', out.length, 'bytes');
