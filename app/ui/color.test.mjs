// Unit tests for the team colour rule. Run: node --test app/ui/color.test.mjs
// Uses every team with a colour in the RV fixtures (60 real ESPN team colours) and every game in today's slate.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { adjust, contrast, distance, gameColors, teamStyle, SHEET, GROUND, SIMILAR } from './color.js';

const root = fileURLToPath(new URL('../../next/fixtures/', import.meta.url));
const ctx = { window: {} };
ctx.window.window = ctx.window;
vm.createContext(ctx.window);
for (const f of ['index', 'data', 'today', 'game', 'team', 'player', 'standings']) {
  vm.runInContext(readFileSync(root + f + '.js', 'utf8'), ctx.window);
}
const FIX = ctx.window.RVFIX;

const teams = new Map();
const games = [];
(function walk(o) {
  if (!o || typeof o !== 'object') return;
  if (Array.isArray(o)) { o.forEach(walk); return; }
  if (o.home && o.away && o.status && o.home.id) games.push(o);
  if (o.displayName && o.league && 'color' in o && o.color) teams.set(o.league + '/' + o.id, o);
  for (const v of Object.values(o)) walk(v);
})(FIX.vm);
const list = [...teams.values()];

const report = [];

test('fixtures give at least 40 real team colours', () => {
  assert.ok(list.length >= 40, `only ${list.length}`);
});

for (const theme of ['light', 'dark']) {
  test(`${theme}: ink on every stage reaches 4.5:1`, () => {
    for (const t of list) {
      const c = adjust(t.color, theme);
      const r = contrast(c.fill, c.ink);
      report.push([theme, t.displayName, t.color, c.fill, c.inkName, r.toFixed(2)]);
      assert.ok(r >= 4.5, `${t.displayName} ${t.color} -> ${c.fill} ${r.toFixed(2)}`);
    }
  });
  test(`${theme}: ink on the deep band reaches 4.5:1`, () => {
    for (const t of list) {
      const c = adjust(t.color, theme);
      assert.ok(contrast(c.deep, c.ink) >= 4.5, `${t.displayName} deep ${c.deep}`);
    }
  });
  test(`${theme}: chart colour reaches 3:1 on the sheet`, () => {
    for (const t of list) {
      const c = adjust(t.color, theme);
      const r = contrast(c.chart, SHEET[theme]);
      assert.ok(r >= 3, `${t.displayName} chart ${c.chart} ${r.toFixed(2)}`);
    }
  });
  test(`${theme}: alternates obey the same rules`, () => {
    for (const t of list) {
      const c = adjust(t.altColor, theme);
      if (!c) continue;
      assert.ok(contrast(c.fill, c.ink) >= 4.5, `${t.displayName} alt ${t.altColor}`);
      assert.ok(contrast(c.chart, SHEET[theme]) >= 3, `${t.displayName} alt chart`);
    }
  });
}

test('dark: every stage separates from the black ground', () => {
  for (const t of list) {
    const c = adjust(t.color, 'dark');
    const r = contrast(c.fill, GROUND.dark);
    assert.ok(r >= 1.5, `${t.displayName} ${c.fill} on black ${r.toFixed(2)}`);
  }
});

test('hue is kept: adjusted colour stays near the raw hue', () => {
  for (const t of list) {
    const c = adjust(t.color, 'light');
    if (c.inkName === 'black') { assert.equal(c.fill, c.raw); continue; }
    // A darkened or lightened colour moves along L; the a/b direction must not swing more than 12 degrees.
    const raw = t.color, out = c.fill;
    const ang = (h) => { const p = labOf(h); return Math.atan2(p[2], p[1]); };
    const chromaRaw = Math.hypot(...labOf(raw).slice(1));
    if (chromaRaw < 0.03) continue;
    let d = Math.abs(ang(raw) - ang(out)) * 180 / Math.PI;
    if (d > 180) d = 360 - d;
    assert.ok(d <= 12, `${t.displayName} hue moved ${d.toFixed(1)} deg`);
  }
});

test('light identity teams keep their colour with black ink', () => {
  const gold = adjust('FDB927', 'light');
  assert.equal(gold.fill, '#' + 'FDB927');
  assert.equal(gold.inkName, 'black');
  assert.ok(contrast(gold.chart, SHEET.light) >= 3);
  const liberty = adjust('86CEBC', 'light');
  assert.equal(liberty.inkName, 'black');
});

test('every game in the fixtures renders two separable colours or a neutral away', () => {
  let swapped = 0, neutral = 0;
  for (const g of games) {
    const out = gameColors(g.home, g.away);
    for (const theme of ['light', 'dark']) {
      const p = out.colors[theme];
      if (!p.home || !p.away) continue;
      if (out.note[theme] === 'neutral') { neutral++; continue; }
      if (out.note[theme] === 'alternate') swapped++;
      const d = distance(p.home.chart, p.away.chart);
      assert.ok(d >= SIMILAR, `${g.away.displayName} at ${g.home.displayName} ${theme} ${d.toFixed(3)}`);
    }
  }
  report.push(['games', games.length, 'alternate', swapped, 'neutral', neutral]);
});

test('similar pairs from the spec are separated', () => {
  const uconn = { color: '0C2340', altColor: 'FFFFFF' };
  const notreDame = { color: '0C2340', altColor: 'C99700' };
  // UConn has a white alternate: no usable colour, so UConn's marks go neutral when it is the away team.
  assert.equal(gameColors(notreDame, uconn).note.light, 'neutral');
  // Notre Dame away has a gold alternate, so it switches.
  assert.equal(gameColors(uconn, notreDame).note.light, 'alternate');
  const usc = { color: '9E2237', altColor: 'FFCC00' };
  const heat = { color: '98002E', altColor: '000000' };
  const o2 = gameColors(heat, usc);
  assert.equal(o2.note.light, 'alternate');
  assert.ok(distance(o2.colors.light.home.chart, o2.colors.light.away.chart) >= SIMILAR);
});

test('sheet and ground constants match tokens.css', () => {
  const tok = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');
  const light = tok.slice(tok.indexOf(':root, [data-theme="light"]'), tok.indexOf('[data-theme="dark"] {'));
  const dark = tok.slice(tok.indexOf('[data-theme="dark"] {'));
  const get = (block, name) => block.match(new RegExp(`--${name}:\\s*(#[0-9A-Fa-f]{6})`))[1].toUpperCase();
  assert.equal(get(light, 'card'), SHEET.light); assert.equal(get(dark, 'card'), SHEET.dark);
  assert.equal(get(light, 'page'), GROUND.light); assert.equal(get(dark, 'page'), GROUND.dark);
});

test('missing colour gives the neutral tokens, never a raw guess', () => {
  const s = teamStyle({ color: null });
  assert.match(s, /--team-l:var\(--team-none\)/);
  assert.match(s, /--team-chart-d:var\(--mark-neutral\)/);
});

test('style string only sets --team custom properties', () => {
  for (const t of list) {
    for (const decl of teamStyle(t).split(';').filter(Boolean)) assert.match(decl, /^--team[a-z-]*:/);
  }
});

test('report', () => {
  const rows = report.filter((r) => r[0] === 'light' || r[0] === 'dark');
  const min = (th) => Math.min(...rows.filter((r) => r[0] === th).map((r) => +r[5]));
  console.log(`teams ${list.length}, min ink contrast light ${min('light')}, dark ${min('dark')}`);
  for (const r of report.filter((x) => x[0] === 'games')) console.log(r.join(' '));
});

import { rgbToOklab, parseHex } from './color.js';
function labOf(hex) { return rgbToOklab(parseHex(hex)); }

import { rowTint, tintsApart } from './color.js';
test('round 11: a standings row tint keeps the row ink at 4.5:1 in both themes, and two near colours put the away team on grey', () => {
  for (const c of ['#c8102e', '#5c2f83', '#000000', '#ffffff', '#fdb927', '#007ac1', '#ce1141', '#86cebc']) { // lint-allow colour
    const t = rowTint({ color: c });
    assert.ok(contrast(t.light, '#1B1C20') >= 4.5, c + ' light ' + t.light); // lint-allow colour
    assert.ok(contrast(t.dark, '#FFFFFF') >= 4.5, c + ' dark ' + t.dark); // lint-allow colour
  }
  assert.equal(rowTint({ color: null }), null);
  const near = tintsApart({ color: '#ce1141' }, { color: '#c8102e' }); // lint-allow colour
  assert.ok(near.home && near.away === null, 'Rockets and Hawks reds: the away team falls back to grey');
  const apart = tintsApart({ color: '#5c2f83' }, { color: '#c8102e' }); // lint-allow colour
  assert.ok(apart.home && apart.away && apart.home.light !== apart.away.light, 'two different colours each keep their own tint');
});
