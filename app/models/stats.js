/* Stats screen model: Leaders, Standings, Recruits (fotmob-brief.md: league pills plus three sections).

   statsPills(selected) -> [{key, label, selected, href}]   All, NBA, WNBA, Men's college, Women's college, Unrivaled

   leadersAll(answers, opts) takes RV.leaders(lk, {stat}) answers for any leagues and stats (pts, reb, ast for the All page),
   plus opts.unrivaled (an RV.unrivaled() answer), and returns the All page's "Top players" cards, one per league in pill order:
     {cards:[{league, label, seasonText, final, href, top (the No. 1 scorer row), boards:[{key, label, unitText, rows:[row] (3)}]}],
      missing}
   row: {rank, rankText, tied, player (photo, initials), team, valueText, unitText, gamesText, href}

   leaderBoard(answer, opts) takes one RV.leaders(lk, {stat, limit}) answer (or RV.unrivaled() for Unrivaled, with opts.stat)
   and returns the full list for one category:
     {league, label, stat:{key, label, long}, tabs:[{key, label, long, selected}] (every category RV offers),
      mode ('perGame' or 'totals'), modes:[{key, label, selected, available}], rows:[row], qualifierText, seasonText,
      seasons:[{key, year, label, selected, available, final, reason}] (the season picker), seasonYear, rookies:{available, on}, missing}
     The mode is the answer's: RV.leaders(lk, {stat, mode: 'totals'}) lists ESPN's own season totals (never an average
     times games); rows then carry perGameText beside the total. modes[].available says which categories have totals
     (the WNBA feed: points only). Percentages and the season counts (double-doubles, triple-doubles) have one list.
     seasons[] is exactly RV's list of seasons the feed answers (newest first, {key, year, label, selected}); pass
     RV.leaders(lk, {stat, season: year}) for a past season.

   standings(answer, opts) takes RV.standings(lk) (or RV.unrivaled() for Unrivaled) and returns FotMob's table:
     {league, label, seasonText ("2026-27 season", or "2026 final standings" between seasons), final, views:[short, full, form], columns:{short, full, form}, groups:[{id, name, followed,
      rows:[row]}], groupList, legend:[{zone, label}], rankings:{polls:[poll], ap, coaches}, missing}
   row: {rank, rankText, team, href, followed, wText, lText, pctText, gbText, homeText, awayText, conferenceText,
         last10Text, streakText, diffText, pfText, paText, group, zone (playoff | play-in | out | null), zoneLabel,
         zoneEnd (a line under this row), clinchText, form:[{letter, won} or null] (5, newest first), formKnown}
     Form needs each team's last five results. The standings feed has the streak and last 10 only, so without
     opts.forms ({teamId: ['W', 'L', ...] newest first}) or opts.teams (RV.team answers) the form is filled from the
     streak as far as it is certain and the rest is null.
   poll: {key ('ap' | 'coaches'), label, weekText, rows:[{rank, rankText, team, href, recordText, trend (up | down | null),
          trendText ("+2"), previousText, pointsText, firstVotesText}]}

   recruits(answer, opts) takes RV.recruits({gender, cls}) and returns:
     {gender, genderLabel, cls, genders:[{key, label, selected}], classes:[{key, label, selected}], rows:[recruit],
      rankBasis, sourceText, updatedText, missing}
   recruit: {id, rank, rankText, tied, name, initials, photo, hasPhoto, position, heightText, weightText, school, hometown,
             club, stars (null unless the source has them), starsText, status ('committed' | 'uncommitted'), statusText,
             commitment: null or {name, logo, href, flip, dayText}, schools:[{name, logo, href}] (top schools), href}

   No betting words, no em dashes, every list sorted here. */
import { memo, teamOf, playerOf, isNum, oneDec, clean, href, heightText, weightText, plural, recordText, dateOnly, basketballDay, LEAGUE_ORDER, LEAGUE_LABEL, leagueRank, leaguePills } from './util.js';

export const statsPills = (selected) => leaguePills(selected, 'stats');

const UNIT = { pts: 'PPG', reb: 'RPG', ast: 'APG', stl: 'SPG', blk: 'BPG', tpm: '3PM', min: 'MPG', fgPct: 'FG%', tpPct: '3P%', ftPct: 'FT%', dd: 'DD', td: 'TD' };
const TOTAL_UNIT = { pts: 'PTS', reb: 'REB', ast: 'AST', stl: 'STL', blk: 'BLK', tpm: '3PM', min: 'MIN' };
const LONG = { pts: 'Points', reb: 'Rebounds', ast: 'Assists' };
const ALL_BOARDS = ['pts', 'reb', 'ast'];
const statKey = (a) => (a && a.stat && a.stat.key) || 'pts';

/** ranks that share a printed value share a number ("T-3" is not FotMob; it prints the number and marks the tie) */
function rankRows(rows, textOf) {
  let last = null, lastRank = 0;
  rows.forEach((r, i) => { const t = textOf(r); r.rank = t !== null && t === last ? lastRank : i + 1; lastRank = r.rank; last = t; });
  rows.forEach((r, i) => { r.tied = (i > 0 && rows[i - 1].rank === r.rank) || (i < rows.length - 1 && rows[i + 1].rank === r.rank); r.rankText = String(r.rank); });
  return rows;
}
function leaderRow(r, lk, unitText) {
  const p = playerOf(r.player, lk); const t = teamOf(r.team || (r.player && r.player.club), lk);
  return { rank: r.rank, rankText: String(r.rank), tied: false, player: p, team: t, teamText: t ? t.short || t.name : null, value: r.value, valueText: r.text || oneDec(r.value), unitText, games: isNum(r.games) ? r.games : null, gamesText: isNum(r.games) ? plural(r.games, 'game') : null, rookie: !!r.rookie, href: p ? p.href : null };
}
/** Unrivaled's leader groups (pts, reb, ast) as RV.leaders-like answers */
function unrivaledLeaders(u, stat) {
  if (!u || !u.leaders) return null;
  const g = (u.leaders.groups || []).find((x) => x.key === stat); if (!g) return null;
  return { league: 'unrivaled', label: 'Unrivaled', season: u.leaders.basis || null, seasonFinal: !!(u.leaders.basis && u.preseason), stat: { key: stat, label: UNIT[stat], long: g.label }, stats: (u.leaders.groups || []).map((x) => ({ key: x.key, label: UNIT[x.key] || x.label, long: x.label, unit: 'num' })), rows: g.rows || [], qualifier: null, empty: !(g.rows || []).length, unrivaled: true, preseason: !!u.preseason };
}
function seasonText(a) {
  if (!a || !a.season) return null;
  if (a.unrivaled) return a.preseason ? a.season.replace(/ season$/, '') + ' season (the new season has not started)' : a.season;
  return a.season + (a.seasonFinal ? ' season, final' : ' season');
}

function leadersAllModel(answers, opts) {
  opts = opts || {}; const missing = {};
  const by = {}; [].concat(answers || []).forEach((a) => { if (a && a.league) { by[a.league] = by[a.league] || {}; by[a.league][statKey(a)] = a; } });
  if (opts.unrivaled) ALL_BOARDS.forEach((k) => { const a = unrivaledLeaders(opts.unrivaled, k); if (a) { by.unrivaled = by.unrivaled || {}; by.unrivaled[k] = a; } });
  else missing.unrivaled = 'Pass RV.unrivaled() as opts.unrivaled for the Unrivaled card.';
  const cards = LEAGUE_ORDER.filter((lk) => by[lk]).map((lk) => {
    const set = by[lk]; const pts = set.pts; const any = pts || set.reb || set.ast;
    const boards = ALL_BOARDS.map((k) => {
      const a = set[k]; if (!a) { missing[lk + '.' + k] = `No ${LONG[k].toLowerCase()} list: pass RV.leaders('${lk}', {stat: '${k}'}).`; return null; }
      return { key: k, label: LONG[k], unitText: UNIT[k], href: href.stats(lk), rows: rankRows((a.rows || []).slice().sort((x, y) => x.rank - y.rank).slice(0, 3).map((r) => leaderRow(r, lk, UNIT[k])), (r) => r.valueText) };
    }).filter(Boolean);
    const top = pts && (pts.rows || []).length ? leaderRow(pts.rows.slice().sort((x, y) => x.rank - y.rank)[0], lk, UNIT.pts) : null;
    if (!top) missing[lk + '.top'] = pts ? 'No qualified scorer yet this season.' : `No points list: pass RV.leaders('${lk}', {stat: 'pts'}).`;
    return { league: lk, label: LEAGUE_LABEL[lk], seasonText: seasonText(any), final: !!(any && any.seasonFinal), href: href.stats(lk), top, boards, empty: !top && !boards.some((b) => b.rows.length) };
  });
  return { cards, empty: !cards.some((c) => !c.empty), missing };
}

function leaderBoardModel(answer, opts) {
  opts = opts || {}; const missing = {};
  let a = answer;
  if (a && a.clubs) a = unrivaledLeaders(a, opts.stat || 'pts');
  if (!a || !a.league) return { league: null, empty: true, rows: [], tabs: [], modes: [], seasons: [], error: (answer && answer.error) || null, missing: { all: 'No leaders answer.' } };
  const lk = a.league; const st = a.stat || { key: 'pts' }; const k = st.key;
  /* the mode is the answer's: a totals list is RV.leaders(lk, {stat, mode: 'totals'}), the feed's own season totals */
  const mode = a.mode === 'totals' ? 'totals' : 'perGame';
  if (opts.mode === 'totals' && mode !== 'totals') missing.totals = `This is a per-game list; pass RV.leaders('${lk}', {stat: '${k}', mode: 'totals'}) for season totals.`;
  if (opts.mode === 'perGame' && mode === 'totals') missing.perGame = `This is a totals list; pass RV.leaders('${lk}', {stat: '${k}'}) for per-game figures.`;
  const unitText = mode === 'totals' ? TOTAL_UNIT[k] || st.label : UNIT[k] || st.label;
  const rows = (a.rows || []).slice().sort((x, y) => x.rank - y.rank).map((r) => {
    const row = leaderRow(r, lk, unitText);
    if (mode === 'totals') row.valueText = isNum(r.value) ? r.value.toLocaleString('en-US') : row.valueText;
    row.perGameText = r.perGame ? r.perGame.text : null; row.totalText = r.total && isNum(r.total.value) ? r.total.value.toLocaleString('en-US') : null;
    return row;
  });
  rankRows(rows, (r) => r.valueText);
  const modes = a.unrivaled ? [{ key: 'perGame', label: 'Per game', available: true }, { key: 'totals', label: 'Totals', available: false }]
    : (a.modes && a.modes.length ? a.modes : [{ key: 'perGame', label: 'Per game', available: true }, { key: 'totals', label: 'Totals', available: false }]);
  const totalsMode = modes.find((m) => m.key === 'totals');
  if (a.unrivaled) missing.totals = 'Unrivaled leaders come as per-game figures only.';
  else if (totalsMode && !totalsMode.available) missing.totals = lk === 'wnba' ? 'ESPN\'s WNBA statistics feed carries a season total for points only.' : 'No season total for this category (percentages and counts have one list).';
  if (a.error && a.error.code === 'no-totals') missing.totals = a.error.message;
  /* the season picker: exactly the seasons RV says the feed answers, newest first */
  let seasons;
  if (a.unrivaled) {
    seasons = [{ key: 'current', year: null, label: (a.season || '').replace(/ season$/, '') || null, selected: true, available: true, final: !!a.seasonFinal, reason: null }];
  } else {
    const sel = a.seasonYear || null;
    seasons = (a.seasons || []).map((s) => ({ key: String(s.year), year: s.year, label: s.label, selected: s.year === sel, available: true, final: !s.current || (s.year === sel && !!a.seasonFinal), reason: null }));
    if (!seasons.length) missing.seasons = 'This answer lists no seasons (RV.leaders carries seasons[]).';
  }
  if (!a.rookiesAvailable && !a.unrivaled) missing.rookies = lk === 'nba' ? (a.seasonYear && a.seasons && a.seasons[0] && a.seasonYear !== a.seasons[0].year ? 'Rookie flags exist for this season only.' : 'No rookies flagged in this list.') : 'No rookie flag for the WNBA or college in the source (parity X).';
  return {
    league: lk, label: LEAGUE_LABEL[lk], href: href.stats(lk), stat: { key: k, label: st.label, long: st.long || null },
    tabs: (a.stats || []).map((s) => ({ key: s.key, label: s.label, long: s.long || null, selected: s.key === k })),
    mode, modes: modes.map((m) => ({ key: m.key, label: m.label, selected: m.key === mode, available: !!m.available })),
    totalsBasis: mode === 'totals' ? 'Season totals as ESPN reports them' : null,
    rows, qualifierText: a.qualifier ? a.qualifier.text || null : null, seasonText: seasonText(a), seasons, seasonYear: a.seasonYear || null,
    rookies: { available: !!a.rookiesAvailable, on: !!a.rookies }, updatedText: a.updatedAt ? a.updatedAt.text : null,
    sourceText: a.source && a.source.name ? a.source.name : null,
    empty: !rows.length, error: a.error || null, missing,
  };
}

/* ---------------------------------------------------------------- standings */
const ZONE_LABEL = { playoff: 'Playoffs', 'play-in': 'Play-in', out: null };
const COLUMNS = {
  short: [['rank', '#'], ['team', 'Team'], ['w', 'W'], ['l', 'L'], ['pct', 'PCT'], ['gb', 'GB']],
  /* college: ranked by conference record (ESPN's order), the overall record beside it */
  collegeShort: [['rank', '#'], ['team', 'Team'], ['conference', 'Conf'], ['overall', 'Overall'], ['streak', 'Strk']],
  collegeFull: [['rank', '#'], ['team', 'Team'], ['conference', 'Conf'], ['overall', 'Overall'], ['pct', 'PCT'], ['home', 'Home'], ['away', 'Away'], ['last10', 'L10'], ['streak', 'Strk'], ['diff', 'Diff']],
  full: [['rank', '#'], ['team', 'Team'], ['w', 'W'], ['l', 'L'], ['pct', 'PCT'], ['gb', 'GB'], ['home', 'Home'], ['away', 'Away'], ['conference', 'Conf'], ['last10', 'L10'], ['streak', 'Strk'], ['diff', 'Diff']],
  form: [['rank', '#'], ['team', 'Team'], ['form', 'Form']],
};
const cols = (list) => list.map(([key, label]) => ({ key, label }));
/* Form: each team's last five real results, newest last (FotMob's order: the newest chip at the right, underlined).
   opts.forms is {teamId: RV.teamForm answer, or ['W', 'L', ...] oldest first}; opts.teams (RV.team answers) also works.
   Exactly five chips for a team that has played five or more, fewer only when fewer were played (the standings row's
   wins plus losses). formState: 'ready' (chips, or none because no game was played), 'loading' while asked, 'none' when
   the schedule did not answer or answered with fewer finished games than the team has played (a schedule cut short is
   not shown as a short form). Nothing is ever worked out from the streak. */
function formOf(teamId, row, opts) {
  let list = null; let state = 'none';
  const f = opts.forms ? opts.forms[teamId] : undefined;
  if (Array.isArray(f)) { list = f.map((l) => ({ letter: l, won: l === 'W' })); }
  else if (f && f.loading) state = 'loading';
  else if (f && Array.isArray(f.results) && f.available !== false) list = f.results.map((r) => ({ letter: r.letter, won: !!r.won, scoreText: r.score || null, gameId: r.gameId || null, opponent: r.opponent || null }));
  else if (opts.teams) {
    const t = [].concat(opts.teams).find((x) => x && String(x.id) === String(teamId));
    if (t && t.schedule) list = t.schedule.filter((s) => s.result && s.game && s.game.status === 'final').sort((x, y) => Date.parse((x.game.start || {}).iso || 0) - Date.parse((y.game.start || {}).iso || 0)).map((s) => ({ letter: s.result.won ? 'W' : 'L', won: !!s.result.won }));
  }
  const played = row && isNum(row.wins) && isNum(row.losses) ? row.wins + row.losses : null;
  if (list && played != null && list.length < Math.min(5, played)) return { form: [], known: 0, source: null, state: 'none', played };
  if (list) { const form = list.slice(-5); return { form, known: form.length, source: 'results', state: 'ready', played }; }
  return { form: [], known: 0, source: null, state, played };
}
const gbText = (v) => (v == null ? null : v === '0' || v === 0 || v === '-' ? '-' : String(v));
function standingRowModel(r, lk, opts, group) {
  const team = teamOf(r.team, lk); const f = formOf(team && team.id, r, opts);
  const rec = (v) => { const t = recordText(v); return t || null; };
  return {
    rank: r.position, rankText: isNum(r.position) ? String(r.position) : null, team, href: team ? team.href : null, followed: !!(team && team.followed),
    w: r.wins, l: r.losses, wText: isNum(r.wins) ? String(r.wins) : null, lText: isNum(r.losses) ? String(r.losses) : null,
    pctText: r.pct ? r.pct.text || null : null, gbText: gbText(r.gamesBehind),
    homeText: rec(r.home), awayText: rec(r.road), conferenceText: rec(r.conference), last10Text: rec(r.last10), streakText: r.streak ? r.streak.text || null : null,
    diffText: isNum(r.margin) ? (r.margin > 0 ? '+' : r.margin < 0 ? '-' : '') + Math.abs(r.margin).toFixed(1) : null,
    pfText: oneDec(r.pointsFor), paText: oneDec(r.pointsAgainst), group: group || null,
    seedText: isNum(r.seed) ? String(r.seed) : null, zone: r.zone || null, zoneLabel: r.zone ? ZONE_LABEL[r.zone] || null : null, zoneEnd: false,
    clinchText: r.clinch ? r.clinch.label || null : null, form: f.form, formKnown: f.known, formSource: f.source, formState: f.state, played: f.played,
    overallText: isNum(r.wins) && isNum(r.losses) ? r.wins + '-' + r.losses : null,
  };
}
function pollOf(rk, lk, key) {
  if (!rk || !(rk.rows || []).length) return null;
  return {
    key, label: key === 'ap' ? 'AP Top 25' : 'Coaches Poll', weekText: rk.week || null,
    rows: rk.rows.slice().sort((a, b) => a.rank - b.rank).map((r) => {
      const team = teamOf(r.team, lk); const moved = isNum(r.previous) && r.previous > 0 ? r.previous - r.rank : null;
      const pollRec = r.pollRecord !== undefined ? recordText(r.pollRecord) : null;
      return { rank: r.rank, rankText: String(r.rank), team, href: team ? team.href : null, recordText: recordText(r.record),
        pollRecordText: pollRec && pollRec !== recordText(r.record) ? pollRec + ' at poll time' : null,
        trend: moved > 0 ? 'up' : moved < 0 ? 'down' : null, trendText: moved ? (moved > 0 ? '+' : '-') + Math.abs(moved) : null,
        previousText: isNum(r.previous) && r.previous > 0 ? 'Last week ' + r.previous : r.previous === 0 || r.previous == null ? null : null,
        pointsText: isNum(r.points) ? r.points.toLocaleString('en-US') + ' pts' : null, firstVotesText: isNum(r.firstPlaceVotes) && r.firstPlaceVotes ? '(' + r.firstPlaceVotes + ')' : null };
    }),
  };
}
/** Unrivaled's last five results per club, from its own finished games (oldest first) */
function unrivaledForms(u) {
  const out = {};
  (u.games || []).filter((g) => g.status === 'final' && g.home && g.away && isNum(g.home.score) && isNum(g.away.score)).forEach((g) => {
    [['home', 'away'], ['away', 'home']].forEach(([a, b]) => { const id = g[a].id; if (!id) return; (out[id] = out[id] || []).push(g[a].score > g[b].score ? 'W' : 'L'); });
  });
  return out;
}
/* the months each league plays (regular season and playoffs, in the basketball day's month): outside them an empty table
   is the off season; inside them it is a feed that failed or a season not started (r3 item 1) */
const SEASON_MONTHS = { nba: [10, 11, 12, 1, 2, 3, 4, 5, 6], wnba: [5, 6, 7, 8, 9, 10], ncaam: [11, 12, 1, 2, 3, 4], ncaaw: [11, 12, 1, 2, 3, 4], unrivaled: [1, 2, 3] };
export function inSeason(lk, now) {
  const months = SEASON_MONTHS[lk]; if (!months) return true;
  const d = new Date(now == null ? Date.now() : now); return months.includes(d.getUTCMonth() + 1);
}
function standingsModel(answer, opts) {
  opts = opts || {}; const missing = {};
  const views = (v) => ['short', 'full', 'form'].map((k) => ({ key: k, label: k[0].toUpperCase() + k.slice(1), selected: k === (v || 'short') }));
  /* Unrivaled: one table from RV.unrivaled() */
  if (answer && answer.clubs) {
    const u = answer; const base = { league: 'unrivaled', label: 'Unrivaled', href: href.stats('unrivaled'), seasonText: u.season ? u.season + ' season' : null, views: views(opts.view), columns: { short: cols(COLUMNS.short), full: cols(COLUMNS.short.concat([['pf', 'PF'], ['pa', 'PA'], ['diff', 'Diff'], ['streak', 'Strk']])), form: cols(COLUMNS.form) }, legend: [], rankings: { polls: [], ap: null, coaches: null } };
    if (!u.standings) {
      missing.table = u.preseason ? 'The Unrivaled season has not started, so there is no table yet; the clubs are listed in RIVL power order.' : 'No Unrivaled table in the data.';
      const clubs = (u.clubs || []).slice().sort((a, b) => (a.rank || 99) - (b.rank || 99)).map((c) => ({ rank: c.rank, rankText: isNum(c.rank) ? String(c.rank) : null, team: teamOf(c.team, 'unrivaled'), href: href.team('unrivaled', c.team.id), recordText: recordText(c.record), followed: !!c.team.followed }));
      return Object.assign(base, { groups: [], clubs, groupList: [], empty: !clubs.length, error: u.error || null, missing });
    }
    const uForms = Object.assign(unrivaledForms(u), opts.forms || {});
    const rows = u.standings.map((r) => { const gp = (r.wins || 0) + (r.losses || 0); return standingRowModel(Object.assign({}, r, { margin: isNum(r.pointsFor) && isNum(r.pointsAgainst) && gp ? Math.round((r.pointsFor - r.pointsAgainst) / gp * 10) / 10 : null }), 'unrivaled', Object.assign({}, opts, { forms: uForms }), 'Unrivaled'); })
      .sort((a, b) => a.rank - b.rank);
    rows.forEach((r) => { const raw = u.standings.find((x) => x.team && r.team && x.team.id === r.team.id) || {}; const gp = (raw.wins || 0) + (raw.losses || 0);
      r.pfText = gp && isNum(raw.pointsFor) ? oneDec(raw.pointsFor / gp) : null; r.paText = gp && isNum(raw.pointsAgainst) ? oneDec(raw.pointsAgainst / gp) : null; });
    missing.splits = 'Unrivaled plays at one arena per night; the data has no home, away, conference or last 10 records.';
    return Object.assign(base, { groups: [{ id: 'unrivaled', name: 'Unrivaled', followed: rows.some((r) => r.followed), rows }], clubs: [], groupList: [], empty: !rows.length, error: u.error || null, missing });
  }
  const s = answer;
  if (!s || !s.league) return { league: null, groups: [], groupList: [], views: views(opts.view), legend: [], rankings: { polls: [], ap: null, coaches: null }, empty: true, error: (s && s.error) || null, feedError: true, offSeason: false, emptyText: 'Standings did not load', missing: { all: 'No standings answer.' } };
  const lk = s.league; const college = lk === 'ncaam' || lk === 'ncaaw';
  const groups = (s.groups || []).map((g) => {
    const rows = (g.rows || []).map((r) => standingRowModel(r, lk, opts, g.name)).sort((a, b) => (a.rank || 99) - (b.rank || 99));
    rows.forEach((r, i) => { const n = rows[i + 1]; r.zoneEnd = !!(n && r.zone && n.zone !== r.zone); });
    return { id: g.id, name: g.name, abbr: g.abbr || null, followed: rows.some((r) => r.followed), rows };
  });
  /* followed conferences first for college (FotMob opens on your team's group); pro leagues keep the feed's order */
  if (college) groups.sort((a, b) => (b.followed - a.followed) || String(a.name).localeCompare(String(b.name)));
  const legend = (s.playoffLines || []).length ? [{ zone: 'playoff', label: 'Playoffs' }].concat(s.playoffLines[1] ? [{ zone: 'play-in', label: 'Play-in' }] : []) : [];
  if (groups.some((g) => g.rows.some((r) => r.formSource !== 'results'))) missing.form = 'The last five results come from RV.teamForm (opts.forms); a team without them shows no chips.';
  if (college && groups.some((g) => g.rows.every((r) => r.conferenceText === '0-0'))) missing.conferencePlay = 'Conference play has not started for some conferences (every conference record is 0-0).';
  /* every poll RV carries (s.polls): the AP Top 25 and the Coaches Poll for college */
  const polls = (s.polls && s.polls.length ? s.polls : s.rankings ? [s.rankings] : []);
  const byKey = (key) => polls.find((p) => (p.key || (/\bAP\b/i.test(p.poll || '') ? 'ap' : /coach/i.test(p.poll || '') ? 'coaches' : null)) === key) || null;
  const ap = college ? pollOf(byKey('ap'), lk, 'ap') : null; const coaches = college ? pollOf(byKey('coaches'), lk, 'coaches') : null;
  if (college && !coaches) missing.coaches = 'No Coaches Poll in this answer (preseason, or the rankings feed did not answer).';
  if (college && !ap) missing.ap = 'No AP poll in this answer (preseason or the rankings feed did not answer).';
  if (!college) missing.rankings = 'Pro leagues have no poll.';
  return {
    league: lk, label: LEAGUE_LABEL[lk], href: href.stats(lk), views: views(opts.view),
    /* between seasons RV answers with the last completed season's final table: say so ("2026 final standings") */
    final: !!s.seasonFinal, seasonText: s.seasonFinal && s.finalYear ? s.finalYear + ' final standings' : s.season ? s.season + ' season' : null,
    columns: { short: cols(college ? COLUMNS.collegeShort : COLUMNS.short), full: cols(college ? COLUMNS.collegeFull : COLUMNS.full), form: cols(COLUMNS.form) },
    rankedBy: college ? 'conference' : 'overall',
    groups, groupList: (s.groupList || []).map((g) => ({ id: g.id, name: g.name, followed: !!g.followed, selected: g.id === s.selectedGroup })),
    legend, rankings: { polls: [ap, coaches].filter(Boolean), ap, coaches }, clubs: [],
    updatedText: s.updatedAt ? s.updatedAt.text : null, empty: !groups.length, error: s.error || null, missing,
    /* an empty table says why: a feed that did not answer ("Standings did not load", with Try again), the off season (only
       when the league is really out of season: never the NBA in December), or a season with no table yet */
    feedError: !groups.length && !!s.error, offSeason: !groups.length && !s.error && !inSeason(lk, opts.now),
    emptyText: groups.length ? null : s.error ? 'Standings did not load' : !inSeason(lk, opts.now) ? 'No standings in the off season' : 'No standings yet',
  };
}

/* ---------------------------------------------------------------- recruits */
/* one way to name a school everywhere on Recruits: ESPN's location ("UConn", "Michigan State", "Ohio State"); a school ESPN
   does not list keeps the source's name without its nickname when the nickname is known */
/* college nicknames, for a school the team list did not match (the list did not load, or the source spells the school its
   own way): "Indiana Hoosiers" prints "Indiana", as a matched school would */
const MASCOTS = ['Crimson Tide', 'Red Raiders', 'Blue Devils', 'Tar Heels', 'Fighting Irish', 'Golden Eagles', 'Golden Gophers', 'Nittany Lions', 'Sun Devils', 'Yellow Jackets',
  'Demon Deacons', 'Horned Frogs', 'Fighting Illini', 'Scarlet Knights', 'Mountaineers', 'Boilermakers', 'Cornhuskers', 'Razorbacks', 'Commodores', 'Seminoles', 'Wolverines', 'Buckeyes',
  'Hoosiers', 'Spartans', 'Wildcats', 'Bulldogs', 'Tigers', 'Bears', 'Huskies', 'Bluejays', 'Gators', 'Cougars', 'Rebels', 'Orange', 'Hawkeyes', 'Cyclones', 'Sooners', 'Gamecocks', 'Cardinal',
  'Longhorns', 'Bruins', 'Hokies', 'Jayhawks', 'Cardinals', 'Volunteers', 'Terrapins', 'Hurricanes', 'Ducks', 'Trojans', 'Utes', 'Cavaliers', 'Badgers', 'Shockers', 'Mustangs', 'Billikens',
  'Friars', 'Panthers', 'Aggies', 'Gaels', 'Cowboys', 'Owls', 'Rams', 'Flyers', 'Musketeers', 'Bonnies', 'Colonials', 'Patriots', 'Red Storm', 'Hilltoppers', 'Lions', 'Eagles', 'Knights', 'Beavers', 'Buffaloes'];
const MASCOT_END = new RegExp(' (' + MASCOTS.map((m) => m.replace(/ /g, ' ')).join('|') + ')$');
function schoolText(team, fallback) {
  if (team && team.location) return team.location;
  if (team && team.name && team.nickname && team.name.endsWith(' ' + team.nickname)) return team.name.slice(0, -team.nickname.length - 1);
  const n = (team && (team.short || team.name)) || fallback || null;
  return n ? n.replace(/ University$/, '').replace(MASCOT_END, '') || n : null;
}
const svcName = { 247: '247Sports', ON3: 'On3', ESPN: 'ESPN', RIVALS: 'Rivals' };
function recruitModelRow(r, ref) {
  const name = r.name && typeof r.name === 'object' ? r.name.full : r.name;
  const c = r.committedTo; const ct = c && c.team ? teamOf(c.team) : null;
  return {
    id: r.id || null, rank: r.rank, rankText: isNum(r.rank) ? String(r.rank) : null, tied: !!r.tied,
    sourceRankText: r.tied && isNum(r.sourceRank) ? 'Tied at No. ' + r.sourceRank + ' on PrepRanks' : null,
    name, initials: (r.name && r.name.initials) || null, photo: r.photo || null, hasPhoto: !!r.photo,
    position: r.position || null, positionRankText: isNum(r.positionRank) && r.position ? 'No. ' + r.positionRank + ' ' + r.position : null,
    heightText: heightText(r.height), weightText: weightText(r.weight), school: r.school || null, hometown: r.hometown || null, club: r.club || null,
    stars: isNum(r.stars) && r.stars > 0 ? r.stars : null, starsText: isNum(r.stars) && r.stars > 0 ? plural(r.stars, 'star') : null,
    status: r.committed ? 'committed' : 'uncommitted', statusText: r.committed ? 'Committed' : 'Uncommitted',
    classText: r.cls ? 'Class of ' + r.cls : null, consensusRankText: isNum(r.consensusRank) ? 'No. ' + r.consensusRank : null,
    services: (r.services || []).filter((x) => isNum(x.rank) || isNum(x.rating)).map((x) => ({ name: svcName[String(x.name).toUpperCase()] || x.name,
      rankText: isNum(x.rank) ? 'No. ' + x.rank : null, ratingText: isNum(x.rating) ? String(x.rating) : null })),
    commitment: c ? { name: schoolText(c.team, c.name), fullName: c.name, logo: c.logo || (ct && ct.logo) || null, team: ct, href: ct ? ct.href : null, flip: !!r.flip, dayText: r.committedOn ? dateOnly(r.committedOn, ref) : null } : null,
    schools: r.committed ? [] : (r.offers || []).map((o) => { const t = o.team ? teamOf(o.team) : null; return { name: schoolText(o.team, o.name), logo: t ? t.logo : null, href: t ? t.href : null }; }),
    schoolsKind: r.committed ? null : r.offersKind === 'top schools' ? 'Top schools' : r.offersKind || null,
    href: r.slug && r.gender && r.cls ? href.recruit(r.gender, r.cls, r.slug) : null,
  };
}
function recruitsModel(answer, opts) {
  opts = opts || {}; const ref = basketballDay(opts.now);
  const a = answer || {}; const g = a.gender || 'boys';
  const missing = {
    stars: 'Stars are not collected yet (PrepRanks shows them; the recruit job must read them), so no row shows stars.',
    offers: 'Full offer lists are on no free, permissioned source; rows show the committed school or the top schools.',
    hsStats: 'High school stats: no free, permissioned source (parity X).',
    videos: 'Highlight videos without ads: no permissioned source (parity X).',
  };
  const rows = (a.rows || []).map((r) => recruitModelRow(r, ref)).sort((x, y) => (x.rank || 999) - (y.rank || 999));
  if (rows.some((r) => !r.hasPhoto)) missing.photos = 'Some recruits have no picture in the source; draw initials.';
  if (rows.some((r) => r.commitment && !r.commitment.logo)) missing.commitLogos = 'Some committed schools did not match a team in the college list, so they have no logo.';
  if (a.sourceRanks && (a.sourceRanks.missing || []).length) missing.sourceGaps = 'PrepRanks numbers ' + a.sourceRanks.missing.join(', ') + ' are not in the file (players whose profile did not load); the board is numbered without gaps.';
  return {
    gender: g, genderLabel: a.genderLabel || (g === 'girls' ? 'Girls' : 'Boys'), cls: a.cls || null,
    genders: [['boys', 'Boys'], ['girls', 'Girls']].map(([key, label]) => ({ key, label, selected: key === g })),
    classes: (a.classes || []).slice().sort().map((c) => ({ key: c, label: 'Class of ' + c, selected: c === a.cls })),
    rows, rankBasis: clean(a.rankBasis), sourceText: a.source && a.source.name ? 'Rankings from ' + a.source.name : null,
    updatedText: a.updatedAt ? a.updatedAt.text : null, empty: !rows.length, error: a.error || null, missing,
  };
}

export const leadersAll = function (answers, opts) { return leadersAllModel(answers, opts); };
export const leaderBoard = memo(leaderBoardModel);
export const standings = memo(standingsModel);
export const recruits = memo(recruitsModel);
export { LEAGUE_ORDER, leagueRank };
