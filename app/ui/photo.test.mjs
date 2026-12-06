// Unit tests for photo placement. Run: node --test app/ui/photo.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BOX, place, check, photoStyle, noPhoto, cutoutOk } from './photo.js';

const tokens = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');
const tok = (name) => +tokens.match(new RegExp(`--${name}:\\s*(\\d+)px`))[1];

test('boxes agree with tokens.css', () => {
  assert.equal(BOX.top.w, tok('top-w'));
  assert.equal(BOX.top.h, tok('top-block'));
  assert.equal(BOX['band-b'].h, tok('band-b-h'));
  assert.equal(BOX['band-b'].band, tok('tabs-h'));
});

for (const kind of Object.keys(BOX)) {
  test(`${kind}: picture ends only at a real edge and keeps the head`, () => {
    assert.deepEqual(check(place(kind)), []);
  });
}

test('option B photo stands on the tab row at every phone width', () => {
  for (const w of [360, 390, 430]) assert.deepEqual(check(place('band-b', { ...BOX['band-b'], w })), []);
});

test('a wrong placement is caught', () => {
  const pl = place('top');
  assert.ok(check({ ...pl, bottom: pl.bottom - 20 }).length > 0);
  assert.ok(check({ ...pl, top: -40 }).length > 0);
});

test('style sets only --photo properties', () => {
  for (const kind of Object.keys(BOX)) for (const d of photoStyle(kind).split(';').filter(Boolean)) assert.match(d, /^--photo-/);
});

test('no photo: jersey number, else logo, never initials', () => {
  assert.deepEqual(noPhoto({ jersey: '11' }), { kind: 'number', text: '11' });
  assert.deepEqual(noPhoto({ jersey: null }), { kind: 'logo' });
});

test('cut-outs only for the leagues\' clean renders; college and anything else go in a circle', () => {
  assert.ok(cutoutOk('https://a.espncdn.com/i/headshots/nba/players/full/3945274.png'));
  assert.ok(cutoutOk('https://a.espncdn.com/i/headshots/wnba/players/full/3149391.png'));
  assert.ok(cutoutOk('https://cdn.nba.com/headshots/nba/latest/1040x760/1629029.png'));
  assert.ok(!cutoutOk('https://a.espncdn.com/i/headshots/womens-college-basketball/players/full/5174674.png'));   // Hidalgo's halo
  assert.ok(!cutoutOk('https://a.espncdn.com/i/headshots/mens-college-basketball/players/full/5254338.png'));
  assert.ok(!cutoutOk('https://a.espncdn.com/combiner/i?img=/i/headshots/nba/players/full/1.png&w=96'));          // a resized copy may be flattened
  assert.ok(!cutoutOk(null) && !cutoutOk(''));
});
