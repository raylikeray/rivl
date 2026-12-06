/* Local search index (round 5): what the app already holds, matched in memory so results follow the typing within one
   frame; the network answer (RV.search) arrives later and fills in the rest.

   buildIndex({players, teams, pools, followedTeams}) -> [entry]   (followedTeams: a Set of '<league>:<id>')
     players: follows.players() snapshots ({lk, id, name, team, img}); teams: [{team (a team model), followed}];
     pools: RV.leaders answers already in the cache (every qualified player of a league, with team, photo and line)
   entry: {kind ('player' | 'team'), key, league, id, name, tokens, followed, team, photo, sub, valueText, href}

   localSearch(index, text, limit) -> {items:[entry], near:[entry], expanded}
     Order: what the user follows first, then a nickname hit ("steph" is Stephen Curry), then a prefix of the first or
     last name, then a prefix of any other word, then a match inside a word. Every typed word must match.
     near: when nothing matches, names within a small edit distance ("Did you mean").
     expanded: the full name a nickname stands for, to ask the network with (or null).
   compareSplit(text) -> [n, m] or null: how many names stand on each side of "vs" ("Maxey and Embiid vs Brown and Tatum" is [2, 2]). */
import { LEAGUE_LABEL, oneDec } from './util.js';

export const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

/* common nicknames, each the full name it stands for (matched against the index; a name not in the index does nothing) */
export const NICKNAMES = {
  steph: 'stephen curry', bron: 'lebron james', lbj: 'lebron james', king: 'lebron james', kd: 'kevin durant', wemby: 'victor wembanyama', sga: 'shai gilgeous alexander', shai: 'shai gilgeous alexander',
  ant: 'anthony edwards', joker: 'nikola jokic', jokic: 'nikola jokic', luka: 'luka doncic', giannis: 'giannis antetokounmpo', greek: 'giannis antetokounmpo', cp3: 'chris paul', dame: 'damian lillard',
  kat: 'karl anthony towns', pg: 'paul george', ad: 'anthony davis', book: 'devin booker', spida: 'donovan mitchell', ja: 'ja morant', melo: 'lamelo ball', jb: 'jaylen brown', jt: 'jayson tatum',
  dray: 'draymond green', russ: 'russell westbrook', beard: 'james harden', kawhi: 'kawhi leonard', klay: 'klay thompson', embiid: 'joel embiid', jimmy: 'jimmy butler', bam: 'bam adebayo',
  cc: 'caitlin clark', stewie: 'breanna stewart', aja: 'a ja wilson', juju: 'juju watkins', paige: 'paige bueckers', sabrina: 'sabrina ionescu', phee: 'napheesa collier',
};

const player = (p, team, league, followed, line) => {
  const name = typeof p.name === 'string' ? p.name : (p.name && p.name.full) || '';
  return { kind: 'player', key: 'p:' + league + ':' + p.id, league, id: String(p.id), name, n: norm(name), tokens: norm(name).split(' '), followed: !!followed, team: team || null, photo: p.photo || p.img || null,
    sub: [team && (team.displayName || team.name || team), LEAGUE_LABEL[league] || null].filter((x) => typeof x === 'string' && x).join(', '), valueText: line && line.pts != null ? oneDec(line.pts) + ' PPG' : null, line: line || null, href: `#player/${league}/${p.id}` };
};
const teamEntry = (t, followed) => {
  const name = t.displayName || t.name || '';
  const words = norm([name, t.abbr, t.nickname, t.location].filter(Boolean).join(' ')).split(' ');
  return { kind: 'team', key: 't:' + t.league + ':' + t.id, league: t.league, id: String(t.id), name, n: norm(name), tokens: [...new Set(words)], followed: !!followed, team: t, photo: null,
    sub: LEAGUE_LABEL[t.league] || null, valueText: null, href: `#team/${t.league}/${t.id}` };
};

export function buildIndex({ players = [], teams = [], pools = [], followedTeams = null } = {}) {
  const fav = (t, lk) => !!(followedTeams && followedTeams.has((t.league || lk) + ':' + t.id));
  const by = new Map();
  const put = (e) => { const old = by.get(e.key); if (!old) by.set(e.key, e); else { if (e.followed) old.followed = true; if (!old.team && e.team) { old.team = e.team; old.sub = e.sub; } if (!old.valueText) { old.valueText = e.valueText; old.line = e.line; } if (!old.photo) old.photo = e.photo; } };
  const mine = new Set(players.map((p) => p.lk + ':' + p.id));
  pools.forEach((L) => { if (!L || !Array.isArray(L.rows)) return; L.rows.forEach((r) => { if (!r || !r.player) return; put(player(r.player, r.team, L.league, mine.has(L.league + ':' + r.player.id), r.line)); if (r.team && r.team.id) put(teamEntry(Object.assign({ league: L.league }, r.team), fav(r.team, L.league))); }); });
  players.forEach((p) => put(player({ id: p.id, name: p.name, photo: p.img }, p.team ? { name: p.team, displayName: p.team } : null, p.lk, true, null)));
  teams.forEach((x) => { if (x && x.team && x.team.id) put(teamEntry(x.team, x.followed || fav(x.team))); });
  return [...by.values()];
}

/* 0 nickname, 1 first or last name starts with it, 2 another word starts with it, 3 inside a word; -1 no match */
function grade(e, words) {
  let worst = 0;
  for (const w of words) {
    let g = -1;
    e.tokens.forEach((t, i) => { let x = -1; if (t.startsWith(w)) x = i === 0 || i === e.tokens.length - 1 ? 1 : 2; else if (w.length >= 3 && t.includes(w)) x = 3; if (x >= 0 && (g < 0 || x < g)) g = x; });
    if (g < 0) return -1;
    worst = Math.max(worst, g);
  }
  return worst;
}
function distance(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const cur = [i]; for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
  return prev[b.length];
}

export function localSearch(index, text, limit = 6) {
  const q = norm(text); const out = { items: [], near: [], expanded: null };
  if (!q || !Array.isArray(index) || !index.length) return out;
  const words = q.split(' ');
  const nick = NICKNAMES[q] || null;
  const scored = [];
  for (const e of index) {
    let g = grade(e, words);
    if (nick && e.n === nick) g = 0;
    if (g < 0) continue;
    scored.push([e, g]);
  }
  if (nick && scored.some(([e]) => e.n === nick)) out.expanded = scored.find(([e]) => e.n === nick)[0].name;
  const pts = (e) => (e.line && e.line.pts != null ? e.line.pts : -1);
  scored.sort((a, b) => (b[0].followed - a[0].followed) || (a[1] - b[1]) || (a[0].kind === b[0].kind ? pts(b[0]) - pts(a[0]) : a[0].kind === 'team' ? -1 : 1) || a[0].name.localeCompare(b[0].name));
  out.items = scored.slice(0, limit).map(([e]) => e);
  if (!out.items.length && q.length >= 4 && words.length <= 2) {
    const near = [];
    for (const e of index) { const d = Math.min(distance(q, e.n), ...e.tokens.filter((t) => t.length >= 4).map((t) => distance(q, t))); if (d <= 2) near.push([e, d]); }
    near.sort((a, b) => (a[1] - b[1]) || (b[0].followed - a[0].followed) || a[0].name.localeCompare(b[0].name));
    out.near = near.slice(0, 3).map(([e]) => e);
  }
  return out;
}

const VS = /\s+(?:vs\.?|versus|v\.?|or|against)\s+/i;
export function compareSplit(text) {
  const parts = String(text || '').trim().split(VS);
  if (parts.length < 2) return null;
  const count = (s) => s.split(/\s*,\s*|\s+and\s+|\s*&\s*/i).filter((x) => x.trim()).length;
  return parts.map(count);
}
