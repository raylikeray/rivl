/* Standings board, Sofascore's (round 5, stream M): one model for the game page's Standings tab, the Stats tab and the
   team page. standingsBoard(answer, {mode, now}) takes RV.standings(lk) and returns
     {league, modes:[{key, label, selected}], mode, college, columns:[{key, label}], groups:[{id, title, sections:[{key,
      label, zone, rows}]}], legend:[{zone, label}], sortText, updatedText, empty}
   Modes are the league's real groupings: NBA Conferences / Divisions / League, WNBA Conferences / League, college
   Conferences only. Rows: {teamId, team, href, rankText, wlText, confText, pctText, strText, followed}.
   Sections only where a real cutoff exists: NBA conferences 1-6 Playoffs and 7-10 Play-In (the feed's own zones),
   WNBA league table top 8 Playoffs. Divisions come from the NBA's fixed division membership; a division and the league
   table are ranked by win percentage, ties keep the conference order. */
import { teamOf } from './util.js';

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

/* the NBA's six divisions, by ESPN abbreviation (with the other spellings feeds use) */
const NBA_DIVISIONS = [
  ['atlantic', 'Atlantic Division', 'Eastern Conference', ['BOS', 'BKN', 'NY', 'NYK', 'PHI', 'TOR']],
  ['central', 'Central Division', 'Eastern Conference', ['CHI', 'CLE', 'DET', 'IND', 'MIL']],
  ['southeast', 'Southeast Division', 'Eastern Conference', ['ATL', 'CHA', 'MIA', 'ORL', 'WSH', 'WAS']],
  ['northwest', 'Northwest Division', 'Western Conference', ['DEN', 'MIN', 'OKC', 'POR', 'UTAH', 'UTA']],
  ['pacific', 'Pacific Division', 'Western Conference', ['GS', 'GSW', 'LAC', 'LAL', 'PHX', 'PHO', 'SAC']],
  ['southwest', 'Southwest Division', 'Western Conference', ['DAL', 'HOU', 'MEM', 'NO', 'NOP', 'SA', 'SAS']],
];
const MODES = { nba: ['conferences', 'divisions', 'league'], wnba: ['conferences', 'league'], ncaam: ['conferences'], ncaaw: ['conferences'] };
const MODE_LABEL = { conferences: 'Conferences', divisions: 'Divisions', league: 'League' };
const ZONE_LABEL = { playoff: 'Playoffs', 'play-in': 'Play-In' };
const WNBA_PLAYOFF = 8;

const pctOf = (r) => (r.pct && isNum(r.pct.value) ? r.pct.value : isNum(r.wins) && isNum(r.losses) && r.wins + r.losses ? r.wins / (r.wins + r.losses) : 0);
const pctText = (r) => (r.pct && r.pct.text ? r.pct.text : isNum(r.wins) && isNum(r.losses) && r.wins + r.losses ? (r.wins / (r.wins + r.losses)).toFixed(3).replace(/^0/, '') : null);
const recText = (v) => (v == null ? null : typeof v === 'string' ? v : isNum(v.wins) && isNum(v.losses) ? v.wins + '-' + v.losses : v.text || null);

function rowOf(r, lk, rank) {
  const team = teamOf(r.team, lk);
  return {
    teamId: team ? String(team.id) : null, team, href: team ? team.href : null, rankText: String(rank),
    wlText: isNum(r.wins) && isNum(r.losses) ? r.wins + '-' + r.losses : null, confText: recText(r.conference),
    pctText: pctText(r), strText: r.streak && r.streak.text && r.streak.text !== '-' ? r.streak.text : null,
    followed: !!(team && team.followed), zone: r.zone || null,
  };
}
/* split a ranked list into sections at the real cutoffs: rows with no zone form one unlabelled section */
function sectionsOf(rows, zoneOf) {
  const out = [];
  rows.forEach((r) => {
    const z = zoneOf(r); const last = out[out.length - 1];
    if (last && last.zone === z) last.rows.push(r);
    else out.push({ key: z || 'rest-' + out.length, zone: z, label: z ? ZONE_LABEL[z] : null, rows: [r] });
  });
  return out;
}
const byPct = (a, b) => pctOf(b) - pctOf(a) || (a.position || 99) - (b.position || 99);

function boardModel(answer, opts) {
  opts = opts || {}; const s = answer;
  if (!s || !s.league || !(s.groups || []).length) return { league: s && s.league || null, modes: [], mode: null, columns: [], groups: [], legend: [], empty: true, error: (s && s.error) || null };
  const lk = s.league; const college = lk === 'ncaam' || lk === 'ncaaw';
  const keys = MODES[lk] || ['conferences'];
  const mode = keys.includes(opts.mode) ? opts.mode : keys[0];
  const all = s.groups.flatMap((g) => (g.rows || []).map((r) => Object.assign({ groupName: g.name }, r)));
  let groups;
  if (mode === 'divisions') {
    const abbr = (r) => String((r.team && r.team.abbr) || '').toUpperCase();
    groups = NBA_DIVISIONS.map(([id, title, , list]) => {
      const rows = all.filter((r) => list.includes(abbr(r))).sort(byPct).map((r, i) => rowOf(r, lk, i + 1));
      return { id, title, sections: rows.length ? [{ key: 'all', zone: null, label: null, rows }] : [] };
    }).filter((g) => g.sections.length);
  } else if (mode === 'league') {
    const rows = all.slice().sort(byPct).map((r, i) => Object.assign(rowOf(r, lk, i + 1), { zone: lk === 'wnba' && i < WNBA_PLAYOFF ? 'playoff' : null }));
    groups = [{ id: 'league', title: lk === 'wnba' ? 'WNBA' : lk === 'nba' ? 'NBA' : s.label || 'League', sections: sectionsOf(rows, (r) => r.zone) }];
  } else {
    groups = s.groups.map((g) => {
      const rows = (g.rows || []).slice().sort((a, b) => (a.position || 99) - (b.position || 99)).map((r, i) => rowOf(r, lk, isNum(r.position) ? r.position : i + 1));
      /* NBA: the feed's playoff and play-in zones; the WNBA seeds its playoffs league wide, so a conference has none */
      return { id: g.id, title: g.name, sections: sectionsOf(rows, (r) => (lk === 'nba' && ZONE_LABEL[r.zone] ? r.zone : null)) };
    }).filter((g) => g.sections.length);
  }
  const zones = [...new Set(groups.flatMap((g) => g.sections.map((x) => x.zone)).filter(Boolean))];
  const columns = college ? [{ key: 'conf', label: 'CONF' }, { key: 'wl', label: 'W-L' }, { key: 'str', label: 'STR' }] : [{ key: 'wl', label: 'W-L' }, { key: 'pct', label: 'PCT' }, { key: 'str', label: 'STR' }];
  const upd = s.updatedAt && s.updatedAt.iso ? new Date(s.updatedAt.iso) : null;
  const updatedText = upd && isFinite(upd.getTime()) ? upd.toLocaleString('en-US', { month: 'short', day: '2-digit' }) + ', ' + upd.toLocaleString('en-US', { hour: 'numeric', minute: '2-digit' }) : null;
  return {
    league: lk, college, mode, modes: keys.map((k) => ({ key: k, label: MODE_LABEL[k], selected: k === mode })),
    columns, groups, legend: zones.map((z) => ({ zone: z, label: ZONE_LABEL[z] })),
    sortText: college ? 'Each conference table is sorted by conference record, as ESPN ranks it.' : mode === 'conferences' ? 'Each conference table is sorted by playoff seed, then win percentage.' : 'The table is sorted by win percentage. Teams level on win percentage keep their conference order.',
    defs: college ? [['CONF', 'Conference wins, losses'], ['W-L', 'Wins, losses'], ['STR', 'Current streak']] : [['W-L', 'Wins, losses'], ['PCT', 'Win percentage'], ['STR', 'Current streak']],
    updatedText, empty: !groups.length, error: s.error || null,
  };
}

const cache = new WeakMap();
/** standingsBoard(answer, {mode}): memoised per answer and mode */
export function standingsBoard(answer, opts) {
  if (!answer || typeof answer !== 'object') return boardModel(answer, opts);
  const k = (opts && opts.mode) || ''; let m = cache.get(answer); if (!m) cache.set(answer, (m = {}));
  return m[k] || (m[k] = boardModel(answer, opts));
}
/** the groups that hold any of these team ids (college game pages show only the teams' own conferences) */
export const groupsWith = (board, ids) => board.groups.filter((g) => g.sections.some((x) => x.rows.some((r) => ids.includes(r.teamId))));
