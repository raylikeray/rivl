/* Brackets (round 5, stream U): Sofascore's knockout view for the NBA playoffs, the NBA Cup knockout rounds and the
   men's and women's NCAA tournaments. Built only from games the feed has.

   bracketLoader(event) is the data.js loader ('bracket'): it reads ESPN's scoreboards for the event's window through the
   engine (HW.jSoft), groups the games into matchups (a playoff series is one matchup: the games between the same two teams
   in the same round, its wins from ESPN's series block) and returns the raw bracket. When the event's current edition
   has no games yet (the NBA playoffs in December), the latest edition that has games is returned with its own season
   label. With fixtures (?fx=1) the raw bracket is read from tests/ui/bracket-<event>.json (real results, cut to the rounds
   kept). bracket(raw) shapes it for the screen: rounds in order, each matchup's two sides with seed, logo, short name and
   series wins or score, the winner bold, a matchup not played yet "-" or its tip time, and the slots of later rounds that
   are not known yet as "To be decided". projected(board) is "If the playoffs started today" from the NBA's conference
   standings (seeds 1 to 6 and the Play-In 7 to 10, as the feed ranks them). */
import { teamOf, memo, addDays, basketballDay } from './util.js';

export const EVENTS = {
  nba: { league: 'nba', label: 'NBA Playoffs', short: 'Playoffs', kind: 'series', rounds: ['First round', 'Conf semis', 'Conf finals', 'Finals'] },
  nbacup: { league: 'nba', label: 'NBA Cup', short: 'NBA Cup', kind: 'games', rounds: ['Quarterfinals', 'Semifinals', 'Final'] },
  ncaam: { league: 'ncaam', label: "Men's NCAA Tournament", short: 'March Madness', kind: 'games', rounds: ['First round', 'Second round', 'Sweet 16', 'Elite Eight', 'Final Four', 'Final'] },
  ncaaw: { league: 'ncaaw', label: "Women's NCAA Tournament", short: 'March Madness', kind: 'games', rounds: ['First round', 'Second round', 'Sweet 16', 'Elite Eight', 'Final Four', 'Final'] },
};
/** the bracket events a league page offers */
export const eventsOf = (lk) => (lk === 'nba' ? ['nba', 'nbacup'] : lk === 'ncaam' || lk === 'ncaaw' ? [lk] : []);

/* ---------------------------------------------------------------- reading the feed */
const ROUND_RE = {
  nba: [[/nba finals/i, 3], [/(conf(erence)?|east|west)\w*\s+finals/i, 2], [/semifinal|2nd round|second round/i, 1], [/1st round|first round/i, 0]],
  nbacup: [[/championship|final$/i, 2], [/semifinal/i, 1], [/quarterfinal/i, 0]],
  ncaa: [[/national championship|championship$/i, 5], [/final four|national semifinal/i, 4], [/elite (8|eight)|regional final/i, 3], [/sweet (16|sixteen)|regional semifinal/i, 2], [/2nd round|second round/i, 1], [/1st round|first round/i, 0]],
};
function roundOf(ev, note) {
  const list = ROUND_RE[ev === 'ncaam' || ev === 'ncaaw' ? 'ncaa' : ev] || [];
  const hit = list.find(([re]) => re.test(note));
  return hit ? hit[1] : -1;
}
function sideOf(x) {
  const t = x.team || {};
  const tbd = !t.id || +t.id < 0 || /^tbd$/i.test(t.abbreviation || '');
  const score = x.score && typeof x.score === 'object' ? x.score.displayValue : x.score;
  return { team: tbd ? null : { id: String(t.id), abbr: t.abbreviation || null, short: t.shortDisplayName || t.name || null, name: t.displayName || null, logo: t.logo || (t.logos && t.logos[0] && t.logos[0].href) || null },
    seed: x.seed != null && +x.seed > 0 ? +x.seed : null, score: score != null && score !== '' ? +score : null, winner: !!x.winner };
}
/** matchupsOf(event, events): ESPN scoreboard events -> raw matchups for one event (exported for tests) */
export function matchupsOf(ev, events) {
  const games = [];
  (events || []).forEach((e) => {
    const c = e && e.competitions && e.competitions[0]; if (!c) return;
    const note = (c.notes && c.notes[0] && c.notes[0].headline) || '';
    if (ev === 'nbacup' && !/nba cup|in-season/i.test(note)) return;
    if ((ev === 'ncaam' || ev === 'ncaaw') && (!/championship/i.test(note) || /first four|\bnit\b|wbit|crown|conference/i.test(note))) return;
    if (/play-?in/i.test(note)) return;
    const r = roundOf(ev, note); if (r < 0) return;
    const comp = c.competitors || [];
    const home = sideOf(comp.find((x) => x.homeAway === 'home') || comp[0] || {});
    const away = sideOf(comp.find((x) => x.homeAway === 'away') || comp[1] || {});
    const st = (c.status || e.status || {}).type || {};
    const s = c.series;
    const wins = (side) => { const x = s && (s.competitors || []).find((k) => side.team && String(k.id) === side.team.id); return x && x.wins != null ? +x.wins : null; };
    games.push({ id: String(e.id), date: e.date, round: r, conf: /\beast/i.test(note) ? 'East' : /\bwest/i.test(note) ? 'West' : null, home, away, state: st.state || 'pre', detail: st.shortDetail || null,
      series: s ? { done: !!s.completed, total: +s.totalCompetitions || 7, hw: wins(home), aw: wins(away) } : null });
  });
  games.sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  if (EVENTS[ev].kind !== 'series') {
    return games.map((g) => ({ id: g.id, round: g.round, conf: g.conf, a: g.away, b: g.home, state: g.state, date: g.date, gameId: g.id }));
  }
  const by = new Map();
  games.forEach((g) => {
    if (!g.home.team || !g.away.team) return;
    const k = g.round + '|' + [g.home.team.id, g.away.team.id].sort().join('|');
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(g);
  });
  return [...by.values()].map((list) => {
    const g0 = list[0], gl = list[list.length - 1];
    const a = g0.home, b = g0.away;   // the higher seed hosts game 1
    const counted = (side) => list.filter((g) => g.state === 'post' && ((g.home.team.id === side.team.id && g.home.winner) || (g.away.team.id === side.team.id && g.away.winner))).length;
    const fromFeed = (side) => (gl.series ? (gl.home.team.id === side.team.id ? gl.series.hw : gl.series.aw) : null);
    const wa = fromFeed(a) != null ? fromFeed(a) : counted(a), wb = fromFeed(b) != null ? fromFeed(b) : counted(b);
    const need = Math.ceil(((gl.series && gl.series.total) || 7) / 2);
    const next = list.find((g) => g.state !== 'post');
    return { id: g0.id, round: g0.round, conf: g0.conf, a: Object.assign({}, a, { score: wa }), b: Object.assign({}, b, { score: wb }),
      state: wa >= need || wb >= need ? 'post' : list.some((g) => g.state === 'in') ? 'in' : 'pre', date: next ? next.date : gl.date, gameId: (next || gl).id, series: true };
  });
}

/* ---------------------------------------------------------------- loading */
const ymdC = (ymd) => ymd.replace(/-/g, '');
const monthsOf = (a, b) => { const out = []; let y = +a.slice(0, 4), m = +a.slice(5, 7); const ye = +b.slice(0, 4), me = +b.slice(5, 7);
  while (y < ye || (y === ye && m <= me)) { out.push(`${y}${String(m).padStart(2, '0')}`); m += 1; if (m > 12) { m = 1; y += 1; } } return out; };
/* the edition a date falls in, and its window: the playoffs April 10 to June 25, the Cup knockout December 1 to 20,
   the NCAA tournaments March 15 to April 10 */
function windowOf(ev, year) {
  if (ev === 'nba') return { year, from: `${year}-04-10`, to: `${year}-06-25`, months: true, extra: '&seasontype=3' };
  if (ev === 'nbacup') return { year, from: `${year}-12-01`, to: `${year}-12-20`, months: false, extra: '' };
  return { year, from: `${year}-03-15`, to: `${year}-04-10`, months: true, extra: '&seasontype=3' };
}
function currentYear(ev, today) {
  const y = +today.slice(0, 4), md = today.slice(5);
  if (ev === 'nba') return md >= '04-10' ? y : y - 1;
  if (ev === 'nbacup') return md >= '12-01' ? y : y - 1;
  return md >= '03-15' ? y : y - 1;
}
async function readWindow(ev, w) {
  const HW = window.HW; const E = EVENTS[ev]; const L = HW.LEAGUES[E.league]; const today = basketballDay();
  const base = String(L.sbParams || '').replace(/&limit=\d+/, '').replace(/&groups=50\b/, '&groups=100');
  const urls = [];
  if (w.months) monthsOf(w.from, w.to).forEach((ym) => urls.push(`${HW.API(L)}/scoreboard?dates=${ym}${base}${w.extra}&limit=400`));
  else { let d = w.from; while (d <= w.to && d <= addDays(today, 1)) { urls.push(`${HW.API(L)}/scoreboard?dates=${ymdC(d)}${L.sbParams}`); d = addDays(d, 1); } }
  const old = w.to < addDays(today, -2);
  const got = await Promise.all(urls.map((u) => HW.jSoft(u, old ? 12 * 3600000 : 300000)));
  const seen = new Set(); const events = [];
  got.forEach((d) => ((d && d.events) || []).forEach((e) => { if (e && !seen.has(e.id)) { seen.add(e.id); events.push(e); } }));
  return matchupsOf(ev, events);
}
async function fixtureOf(ev) {
  try { const r = await fetch(new URL(`../../tests/ui/bracket-${ev}.json`, import.meta.url).href); return r.ok ? await r.json() : null; } catch (e) { return null; }
}
/** the 'bracket' loader: (event, season?) -> raw {event, season, label, matchups, current, fixture} */
export async function bracketLoader(ev, season) {
  if (!EVENTS[ev]) return { event: ev, matchups: [], empty: true };
  const RV = window.RV;
  if (RV && RV.isFixtures && RV.isFixtures()) {
    const fx = await fixtureOf(ev);
    return fx ? Object.assign({ event: ev, current: false, fixture: true }, fx) : { event: ev, season: null, matchups: [], empty: true };
  }
  const now = currentYear(ev, basketballDay());
  const years = season ? [+season] : [now, now - 1];
  for (const y of years) {
    const list = await readWindow(ev, windowOf(ev, y));
    if (list.length) return { event: ev, season: y, current: y === now, matchups: list };
  }
  return { event: ev, season: years[years.length - 1], current: false, matchups: [], empty: true };
}

/* ---------------------------------------------------------------- shaping */
const sideIds = (m) => [m.a && m.a.team && m.a.team.id, m.b && m.b.team && m.b.team.id].filter(Boolean);
const winnerId = (m) => {
  if (m.state !== 'post' || !m.a || !m.b || m.a.score == null || m.b.score == null) return null;
  return m.a.score > m.b.score ? m.a.team && m.a.team.id : m.b.score > m.a.score ? m.b.team && m.b.team.id : null;
};
/* the tree order: a round's matchups sit in the order of the next round's slots they feed, so lines join pairs; a
   matchup whose next game is not known yet keeps its place after them */
function orderRounds(rounds) {
  for (let r = rounds.length - 2; r >= 0; r -= 1) {
    const next = rounds[r + 1]; const cur = rounds[r]; const used = new Set(); const out = [];
    next.forEach((n) => sideIds(n).forEach((id) => { const f = cur.find((m) => !used.has(m) && sideIds(m).includes(id)); if (f) { used.add(f); out.push(f); } }));
    cur.forEach((m) => { if (!used.has(m)) out.push(m); });
    rounds[r] = out;
  }
  return rounds;
}
function tipText(iso) {
  const d = new Date(iso); if (!isFinite(d.getTime())) return '-';
  const ymd = d.toLocaleDateString('en-CA'); const today = basketballDay();
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s?([AP])M/, (m, x) => ' ' + x + 'M');
  if (ymd === today) return time;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
function matchupView(m, lk, kind) {
  const w = winnerId(m);
  const side = (s) => {
    const team = s && s.team ? teamOf(Object.assign({ league: lk }, s.team), lk) : null;
    const played = m.state === 'post' || m.state === 'in' || (kind === 'series' && s && s.score > 0);
    return { team, name: team ? team.short || team.abbr : 'To be decided', seedText: s && s.seed ? String(s.seed) : null,
      scoreText: team && played && s.score != null ? String(s.score) : null, won: !!(team && w && team.id === w), lost: !!(team && w && team.id !== w) };
  };
  const live = m.state === 'in';
  const status = m.placeholder ? null : m.state === 'post' ? null : live ? 'Live' : m.date && kind !== 'series' ? tipText(m.date) : '-';
  return { id: m.id || null, placeholder: !!m.placeholder, live, done: m.state === 'post', a: side(m.a), b: side(m.b), statusText: status,
    href: m.gameId && !m.placeholder ? `#game/${lk}/${m.gameId}` : null };
}
function bracketModel(raw) {
  const ev = raw && raw.event; const E = EVENTS[ev];
  if (!E) return { empty: true, rounds: [] };
  const lk = E.league;
  const list = (raw.matchups || []).filter((m) => m && m.round >= 0);
  if (!list.length) return { event: ev, league: lk, title: E.label, seasonText: null, rounds: [], empty: true, current: !!raw.current };
  const first = Math.min(...list.map((m) => m.round));
  const last = E.rounds.length - 1;
  let rounds = [];
  for (let r = first; r <= last; r += 1) rounds.push(list.filter((m) => m.round === r));
  if (!raw.ordered) rounds = orderRounds(rounds);
  /* the slots of rounds not drawn yet: each round has half the matchups of the one before */
  const size0 = Math.max(rounds[0].length, 2 ** (last - first));
  rounds = rounds.map((ms, i) => { const want = Math.max(1, Math.round(size0 / 2 ** i)); const out = ms.slice(0, want);
    while (out.length < want) out.push({ placeholder: true, state: 'pre', a: null, b: null }); return out; });
  const seasonText = raw.season ? (ev === 'nba' || ev === 'nbacup' || ev === 'ncaam' || ev === 'ncaaw' ? String(raw.season) : null) : null;
  return {
    event: ev, league: lk, title: E.label, short: E.short, seasonText, current: !!raw.current, fixture: !!raw.fixture, kind: E.kind,
    heading: [seasonText, E.label].filter(Boolean).join(' '),
    rounds: rounds.map((ms, i) => ({ key: 'r' + (first + i), label: E.rounds[first + i], matchups: ms.map((m) => matchupView(m, lk, E.kind)) })),
    champion: (() => { const f = rounds[rounds.length - 1][0]; const w = f && winnerId(f); const s = w && [f.a, f.b].find((x) => x && x.team && x.team.id === w); return s ? teamOf(Object.assign({ league: lk }, s.team), lk) : null; })(),
    empty: false,
  };
}
export const bracket = memo(bracketModel);

/** projected(board): "If the playoffs started today", from the NBA's conference board (models/standings.js). Real seeds
    only: the rows as the feed ranks them. -> {groups:[{title, first:[matchup], playIn:[matchup]}], empty} */
export function projected(board) {
  if (!board || board.empty || board.league !== 'nba' || board.mode !== 'conferences') return { groups: [], empty: true };
  const groups = board.groups.map((g) => {
    const rows = g.sections.flatMap((s) => s.rows);
    const seed = (n) => rows[n - 1] || null;
    if (rows.length < 10) return null;
    const side = (r, n, note) => ({ team: r ? r.team : null, name: r ? (r.team && (r.team.short || r.team.abbr)) : note, seedText: String(n), scoreText: null, won: false, lost: false, note: r ? null : note });
    const mu = (a, na, b, nb, noteB) => ({ id: g.id + na + nb, placeholder: false, a: side(a, na), b: side(b, nb, noteB), statusText: null, upcoming: true, href: null });   // not played yet: no status line (never a lone dash)
    return {
      title: g.title, id: g.id,
      first: [mu(seed(1), 1, null, 8, 'Play-In winner'), mu(seed(4), 4, seed(5), 5), mu(seed(3), 3, seed(6), 6), mu(seed(2), 2, null, 7, 'Play-In winner')],
      playIn: [mu(seed(7), 7, seed(8), 8), mu(seed(9), 9, seed(10), 10)],
    };
  }).filter(Boolean);
  return { groups, empty: !groups.length, updatedText: board.updatedText || null };
}
