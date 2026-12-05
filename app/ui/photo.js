// RIVL photo placement. A headshot may end only at a real edge: a container edge, a band laid over it, or a circle.
//
// ESPN headshots (headshots/<league>/players/full/<id>.png) are 600 by 436 transparent cut-outs, measured Dec 5 2026
// on Luka Doncic, Dyson Daniels and A'ja Wilson: hair starts 5 to 10 percent below the top, the sides are clear,
// and the only hard cut is the bottom edge, where the shoulders span about 7 to 93 percent of the width.
// So the rule reduces to: the bottom of the picture must sit on (or under) an edge the layout already has,
// and the head must stay inside the box.
//
// photoStyle(kind) returns the custom properties an element needs (only --photo-*), all in percent of its box,
// so the placement scales with the phone's text size and width. components.css reads them on `.photo > img`.

export const ESPN = { aspect: 600 / 436, headTop: 0.05, shoulders: [0.07, 0.93] };

// Box sizes in CSS px, mirrored from tokens.css (the unit test checks they agree).
export const BOX = {
  disc: { w: 1, h: 1 },                                  // any circle: avatars 32 to 80
  tile: { w: 132, h: 176, band: 52 },                    // MLS roster and My players tile, name band laid over
  'tile-sm': { w: 112, h: 148, band: 44 },
  feature: { w: 358, h: 168 },                           // No. 1 leader row
  'stage-b': { w: 390, h: 340, band: 52 },               // Set B player stage: photo stands on the pills band
};

// Placement presets: fractions of the box. h is the picture's height, b its bottom offset (negative sinks it),
// x its horizontal position measured from the anchor side.
const PRESET = {
  disc: { h: 0.99, b: -0.04, anchor: 'center' },
  tile: { h: 0.92, b: 0, anchor: 'center' },
  'tile-sm': { h: 0.92, b: 0, anchor: 'center' },
  feature: { h: 0.90, b: 0, anchor: 'left', x: 0.08 },
  'stage-b': { h: 0.70, b: 0.1529, anchor: 'right', x: -0.15 },
};

// Where the picture lands, in box px, for checking.
export function place(kind, box = BOX[kind]) {
  const p = PRESET[kind];
  if (!p) throw new Error('unknown photo kind ' + kind);
  const h = p.h * box.h;
  const w = h * ESPN.aspect;
  const bottom = box.h - p.b * box.h;                    // y of the picture's bottom edge
  const top = bottom - h;
  let left;
  if (p.anchor === 'center') left = (box.w - w) / 2;
  else if (p.anchor === 'left') left = p.x * box.w;
  else left = box.w - w - p.x * box.w;
  return { kind, box, top, bottom, left, right: left + w, w, h };
}

// Every rule a placement must pass. Returns a list of problems (empty when fine).
export function check(pl) {
  const { box, kind } = pl;
  const out = [];
  const headY = pl.top + ESPN.headTop * pl.h;
  if (headY < 0) out.push(`${kind}: head cut by the top edge (${headY.toFixed(1)})`);
  if (kind === 'disc') {
    if (pl.bottom < box.h) out.push('disc: shoulders end above the circle bottom');
    return out;
  }
  // The bottom cut must sit on the box bottom, or on the top of a band laid over the box.
  const edges = [box.h];
  if (box.band) edges.push(box.h - box.band);
  const onEdge = edges.some((e) => Math.abs(pl.bottom - e) < 0.5) || pl.bottom > box.h;
  if (!onEdge) out.push(`${kind}: bottom cut at ${pl.bottom.toFixed(1)} is not on an edge (${edges.join(', ')})`);
  // A tile hides the shoulders under its band: the band must reach the picture's bottom.
  if ((kind === 'tile' || kind === 'tile-sm') && pl.bottom !== box.h) out.push(`${kind}: picture must run under the band`);
  // The face should be a face, not a thumbnail: at least 30 percent of the box width (feature and stage excepted).
  const face = 0.28 * pl.w;
  if ((kind === 'tile' || kind === 'tile-sm') && face / box.w < 0.3) out.push(`${kind}: face only ${(100 * face / box.w).toFixed(0)}% of the width`);
  return out;
}

const pct = (n) => `${+(n * 100).toFixed(2)}%`;

// Inline custom properties for one picture box. Height and bottom are in percent of the box height; the
// horizontal offset is in percent of the box width.
export function photoStyle(kind) {
  const p = PRESET[kind];
  if (!p) return '';
  let s = `--photo-h:${pct(p.h)};--photo-b:${pct(p.b)};`;
  if (p.anchor === 'center') s += '--photo-x:50%;--photo-shift:-50%;';
  else if (p.anchor === 'left') s += `--photo-x:${pct(p.x)};--photo-shift:0%;`;
  else s += `--photo-x:calc(100% - ${pct(p.x)});--photo-shift:-100%;`;
  return s;
}

// The jersey-number face for a missing photo, or the logo when there is no number.
export function noPhoto(player) {
  const n = player && player.jersey != null ? String(player.jersey).replace(/[^0-9]/g, '') : '';
  return n ? { kind: 'number', text: n } : { kind: 'logo' };
}
