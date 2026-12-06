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
  disc: { w: 1, h: 1 },                                  // any circle: avatars 22 to 84
  top: { w: 268, h: 129 },                               // top players card block: photo stands on its bottom edge, right
  'band-b': { w: 390, h: 211, band: 44 },                // header option B: photo stands on the tab row's top edge
};

// Placement presets: fractions of the box. h is the picture's height, b its bottom offset (negative sinks it),
// x its horizontal position measured from the anchor side.
const PRESET = {
  disc: { h: 0.99, b: -0.04, anchor: 'center' },
  top: { h: 0.72, b: 0, anchor: 'right', x: -0.02 },
  'band-b': { h: 0.66, b: 0.2085, anchor: 'right', x: -0.06 },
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
  const j = player ? (player.jersey != null ? player.jersey : player.number) : null;   // RV players carry jersey, model players number
  const n = j != null ? String(j).replace(/[^0-9]/g, '') : '';
  return n ? { kind: 'number', text: n } : { kind: 'logo' };
}

// Cut-outs, circles otherwise. A picture may stand free on a band or block (option B's header, Top players) only when it
// is one of the leagues' own clean transparent renders: ESPN's NBA and WNBA headshots and the leagues' HD copies.
// ESPN's college headshots are cut from school photos and vary: some keep a light fringe of the old background round the
// hair (Hannah Hidalgo's orange halo, Dec 5 audit), some are square photos never cut at all. On a light neutral disc the
// fringe disappears and a square photo is cropped cleanly, so every other picture goes in a circle. Measured Dec 5 on six
// cached headshots: no pixel rule told the fringe from studio rim light, so the rule is the source, which is exact.
const CLEAN = [/\/i\/headshots\/(nba|wnba)\/players\/full\/\d+\.png(\?|$)/, /^https:\/\/cdn\.(nba|wnba)\.com\/headshots\//];
export function cutoutOk(src) { return typeof src === 'string' && CLEAN.some((r) => r.test(src)); }
