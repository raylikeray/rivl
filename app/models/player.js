/* Player screen model.

   player(answer, opts) takes RV.player(league, id) and returns:

   {
     id, league, href,
     identity: {player, name, first, last, number ("#77"), position ("Guard"), heightText (6'6"), weightText ("230 lb"),
                ageText ("27"), bornText, hometown, school: {label ("College" or "Draft" or "Class"), text}, collegeText,
                draftText, classText, experienceText, countryText, team, teamColor, altColor, leagueLabel, genderLabel,
                photo, hasPhoto, photoGuessed, status, followed, facts:[{key, label, text}] (the facts grid, fixed order)},
     injury: null or {statusText, detail, comment, reportedText, returnText ("out until Sat, Dec 12"), line ("Back, out until Sat, Dec 12"), severity},
     injuries: [same] (the list form; one entry today),
     season: {label ("2026-27"), main:[{key, label, text, rankText}] (PTS REB AST, then FG% 3P% FT%),
              averages:[{key, label, long, text}] (every column, in RV order), ranksLabel},
     rating: null or {overallText, scale, position, summary, traits:[{key, label, percentile, text}]},
     live: null or game row, next: null or {game row, opponentText, dayText, timeText, tvText, text},
     lastGames: [log row] (5, newest first),
     gameLog: {columns:[{key, label}], rows:[{gameId, href, dayText, opponent, opponentText, isHome, resultText, won,
               scoreText, cells:[text]}]} (newest first),
     splits: {columns, rows:[{key, label, gamesText, cells}], byOpponent:[{key, label, team, gamesText, cells}] (most games first)},
     career: {columns, seasons:[{season, team, cells}] (newest first), totals:{columns, seasons:[...]}, overall:{cells, totalsCells}},
     awards: null, recruit: null or {href, name, rankText, cls}, shotChart: {available} (points: playerShots(RV.playerShots(...))), videos:[clip], news:[item],
     sections, updatedText, empty, error, missing
   }

   opts: {now (ms), recruits (rows from RV.recruits() or RV.recruit(), any number of answers) } */
import { memo, gameRow, teamOf, playerOf, whenOf, basketballDay, statText, heightText, weightText, positionWord, injuryWord, injurySeverity, injuryLine, untilText, dateOnly, clean, isNum, href, ordinal, statRank } from './util.js';

const MAIN = ['pts', 'reb', 'ast', 'fgPct', 'tpPct', 'ftPct'];
const FACTS = ['height', 'weight', 'age', 'born', 'birthplace', 'country', 'college', 'draft', 'class', 'experience', 'highSchool', 'shoots', 'debut', 'fullName'];
const FACT_LABEL = { birthplace: 'From', highSchool: 'High school', fullName: 'Full name' };

const slugOf = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function cellsOf(columns, stats) { return (columns || []).map((c) => (stats ? statText(stats[c.key], c.unit) : null)); }
const cols = (c) => (c || []).map((x) => ({ key: x.key, label: x.label, long: x.long, unit: x.unit }));

function logRow(r, lk, columns, ref) {
  const w = whenOf(r.when, ref); const opp = teamOf(r.opponent, lk);
  const res = typeof r.result === 'string' ? r.result : r.result && r.result.won != null ? (r.result.won ? 'W' : 'L') : null;
  return {
    gameId: r.gameId, href: r.gameId && /^\d+$/.test(r.gameId) ? href.game(lk, r.gameId) : null, ymd: w ? w.ymd : null, dayText: w ? w.short : null, day: w ? w.day : null, sortMs: w && w.ms != null ? w.ms : 0,
    opponent: opp, opponentText: opp ? (r.isHome === false ? '@ ' : 'vs ') + (opp.abbr || opp.short) : null, isHome: r.isHome !== false,
    resultText: res && r.score ? res + ' ' + winnerFirst(r.score) : res, won: res === 'W', scoreText: r.score ? winnerFirst(r.score) : null, played: !!(res || logScore(r)), ot: (logScore(r) || {}).ot || null,
    homeScore: isNum(r.homeScore) ? +r.homeScore : null, awayScore: isNum(r.awayScore) ? +r.awayScore : null,
    cells: cellsOf(columns, r.stats), line: lineText(r.stats), stats: r.stats || null, score: r.score || null, seasonType: r.seasonType || null,
  };
}
/* ESPN's log writes most scores winner first ("W 124-114", "L 111-103") but not all ("W 106-113"); RIVL always does */
function winnerFirst(score) { const m = logScore({ score }); return m ? m.hi + '-' + m.lo + (m.ot ? ' ' + m.ot : '') : score; }
/* Round 12: one reader for a log score. ESPN writes "124-114", but an overtime final comes as "151-145 OT" (or "2OT",
   sometimes with a W/L in front), which the old exact match read as no score at all, so the Games log showed TBD.
   Falls back to the log's own homeTeamScore / awayTeamScore. Answers {hi, lo, ot ("OT", "2OT" or null)} or null. */
export function logScore(r) {
  const t = String((r && r.score) || '').trim().replace(/^[WLT]\s+/i, '');
  const m = /^(\d+)\s*-\s*(\d+)(?:\s*\(?\s*(\d*\s*OT)\s*\)?)?$/i.exec(t);
  const ot = (x) => (x ? x.replace(/\s+/g, '').toUpperCase() : null);
  if (m) return { hi: Math.max(+m[1], +m[2]), lo: Math.min(+m[1], +m[2]), ot: ot(m[3]) };
  const h = r && isNum(r.homeScore) ? +r.homeScore : null, a = r && isNum(r.awayScore) ? +r.awayScore : null;
  if (h != null && a != null) { const o = /(\d*\s*OT)\b/i.exec(t); return { hi: Math.max(h, a), lo: Math.min(h, a), ot: o ? ot(o[1]) : null }; }
  return null;
}
/* ESPN's league ranks read "Tied-56th"; past 150 ESPN's own page says "150+" and so does RIVL */
/* News on a player page: stories tagged with this player; none, then stories tagged with the player's team; none, then
   nothing (the section hides) rather than league stories about other people */
export function playerNews(p) {
  const all = (p && p.news) || []; const id = String(p && p.id); const team = p && p.header && p.header.team ? String(p.header.team.id) : null;
  const mine = all.filter((n) => (n.athletes || []).map(String).includes(id));
  if (mine.length) return mine;
  return team ? all.filter((n) => (n.teams || []).map(String).includes(team)) : [];
}
export const rankShort = (text) => statRank(text);   // one helper for every rank (models/util.statRank)

/* ESPN's season line (the overview) can trail the game log by a night: the Dec 5 audit saw 9 games of averages under a
   Last 5 that already held the 10th. When the log has more of this season's games than the line counts, the averages are
   worked out again from the log, so the two always describe the same games. */
const AVG_KEYS = ['pts', 'reb', 'ast', 'stl', 'blk', 'to', 'min', 'pf'];
const SHOT_KEYS = [['fg', 'fgPct'], ['tp', 'tpPct'], ['ft', 'ftPct']];
function fromLog(rows, sa) {
  const gp = sa.stats.find((x) => x.key === 'gp'); const have = gp && isNum(+gp.value) ? +gp.value : null;
  const label = String(sa.season || '');
  const mine = (rows || []).filter((r) => r.stats && !/post|play|pre/i.test(r.seasonType || '') && (!label || !r.seasonType || String(r.seasonType).includes(label)));
  if (have == null || mine.length <= have) return null;
  const n = mine.length; const out = {};
  AVG_KEYS.forEach((k) => { const v = mine.map((r) => +r.stats[k]).filter(isFinite); if (v.length === n) out[k] = Math.round((v.reduce((a, b) => a + b, 0) / n) * 10) / 10; });
  SHOT_KEYS.forEach(([k, pk]) => { let m = 0, a = 0, ok = true; mine.forEach((r) => { const x = /^(\d+)-(\d+)$/.exec(String(r.stats[k] || '')); if (x) { m += +x[1]; a += +x[2]; } else ok = false; });
    if (ok) { out[k] = (Math.round((m / n) * 10) / 10) + '-' + (Math.round((a / n) * 10) / 10); out[pk] = a ? Math.round((m / a) * 1000) / 10 : null; } });
  out.gp = n;
  return out;
}

function lineText(s) { if (!s) return null; const p = [['pts', 'PTS'], ['reb', 'REB'], ['ast', 'AST']].filter(([k]) => s[k] != null).map(([k, l]) => statText(s[k], 'num') + ' ' + l); return p.length ? p.join(', ') : null; }

function findRecruit(name, recruits) {
  if (!recruits) return null;
  const rows = []; const add = (x) => { if (!x) return; if (Array.isArray(x)) x.forEach(add); else if (x.rows) add(x.rows); else if (x.recruit) add(x.recruit); else if (x.name && x.cls) rows.push(x); };
  add(recruits);
  const want = slugOf(name); const nm = (x) => (x.name && typeof x.name === 'object' ? x.name.full : x.name);
  const r = rows.find((x) => slugOf(nm(x)) === want);
  return r ? { href: href.recruit(r.gender || 'boys', r.cls, r.slug), name: nm(r), rankText: r.rank ? 'No. ' + r.rank : null, cls: r.cls || null, label: (r.genderLabel || '') + ' ' + (r.cls || '') } : null;
}

function playerModel(p, opts) {
  opts = opts || {};
  const ref = basketballDay(opts.now);
  const missing = {
    awards: 'Awards are answered only by Search (Wikidata); RV.player carries none (parity S).',
    contract: 'Not shown in the current app (parity n/a).',
  };
  if (!p || !p.header || !p.header.player) return { id: p ? p.id : null, league: p ? p.league : null, identity: null, empty: true, error: (p && p.error) || null, missing: Object.assign(missing, { all: 'No player answer.' }) };
  const lk = p.league; const H = p.header;
  const who = playerOf(H.player, lk); const team = teamOf(H.team, lk);
  const bio = {}; (p.bio || []).forEach((b) => { bio[b.key] = b.value; });

  const facts = FACTS.filter((k) => bio[k] != null).map((k) => {
    const b = (p.bio || []).find((x) => x.key === k);
    const text = k === 'height' ? heightText(bio[k]) : k === 'weight' ? weightText(bio[k]) : String(bio[k]);
    return { key: k, label: FACT_LABEL[k] || b.label, text };
  });
  const school = bio.college ? { label: 'College', text: bio.college } : bio.draft ? { label: 'Draft', text: bio.draft } : bio.class ? { label: 'Class', text: bio.class } : null;

  const inj = H.injury ? {
    statusText: injuryWord(H.injury.status), detail: clean(H.injury.detail), comment: clean(H.injury.comment),
    reportedText: H.injury.date ? dateOnly(H.injury.date, ref) : null, returnText: untilText(H.injury.returnDate, ref), line: injuryLine({ detail: clean(H.injury.detail), status: H.injury.status, returnDate: H.injury.returnDate, ref }), severity: injurySeverity(H.injury.status),
  } : null;

  const sa0 = p.seasonAverages || { stats: [] };
  const redo = sa0.stats && sa0.stats.length ? fromLog(p.gameLog && p.gameLog.rows, sa0) : null;
  const sa = redo ? { season: sa0.season, stats: sa0.stats.map((x) => (x.key in redo && redo[x.key] != null ? Object.assign({}, x, { value: redo[x.key], text: statText(redo[x.key], x.unit) }) : x)) } : sa0;
  const byKey = {}; (sa.stats || []).forEach((s) => { byKey[s.key] = s; });
  const rankBy = {}; (p.seasonRanks || []).forEach((s) => { rankBy[s.key] = rankShort(s.rankText); });
  const rankNum = {}; Object.keys(rankBy).forEach((k) => { const d = /(\d+)(\+?)/.exec(String(rankBy[k] || '').replace(/,/g, '')); if (d) rankNum[k] = '#' + d[1] + d[2]; });   // r5 O: Sofascore's "#96"
  const season = {
    label: sa.season || null, ranks: rankNum, ranksLabel: p.seasonRanksLabel || null, fromLog: !!redo,
    gamesText: byKey.gp && isNum(byKey.gp.value) ? byKey.gp.value + ' games' : null,
    main: MAIN.filter((k) => byKey[k] && byKey[k].value != null).map((k) => ({ key: k, label: byKey[k].label, long: byKey[k].long, text: byKey[k].text || statText(byKey[k].value, byKey[k].unit), rankText: rankBy[k] || null })),
    averages: (sa.stats || []).map((s) => ({ key: s.key, label: s.label, long: s.long, text: s.text || statText(s.value, s.unit) })),
  };
  /* minor 20: ranks all or none within a group (PTS REB AST; FG% 3P% FT%), so 3P% never stands alone without one */
  [['pts', 'reb', 'ast'], ['fgPct', 'tpPct', 'ftPct']].forEach((grp) => { const g = season.main.filter((x) => grp.includes(x.key)); if (g.some((x) => !x.rankText)) g.forEach((x) => { x.rankText = null; }); });

  const glCols = cols(p.gameLog && p.gameLog.columns);
  const gameLog = { columns: glCols, rows: ((p.gameLog && p.gameLog.rows) || []).map((r) => logRow(r, lk, glCols, ref)).sort((a, b) => b.sortMs - a.sortMs) };
  const lastGames = (p.lastGames || []).map((r) => logRow(r, lk, glCols, ref)).sort((a, b) => b.sortMs - a.sortMs);

  const spCols = cols(p.splits && p.splits.columns);
  const splits = {
    columns: spCols,
    rows: ((p.splits && p.splits.rows) || []).map((r) => ({ key: r.key, label: r.label, gamesText: isNum(r.games) ? String(r.games) : null, cells: cellsOf(spCols, r.stats) })),
    byOpponent: ((p.splits && p.splits.byOpponent) || []).map((r) => ({ key: r.key, label: r.team ? teamOf(r.team, lk).name : r.label, team: teamOf(r.team, lk), games: r.games || 0, gamesText: isNum(r.games) ? String(r.games) : null, cells: cellsOf(spCols, r.stats) }))
      .sort((a, b) => b.games - a.games || String(a.label).localeCompare(String(b.label))),
  };

  const C = p.career || {}; const pc = cols(C.perGameColumns), tc = cols(C.totalsColumns);
  const seasons = (C.seasons || []).slice().sort((a, b) => (b.year || 0) - (a.year || 0) || String(b.season).localeCompare(String(a.season)));
  const career = {
    columns: pc, totalsColumns: tc,
    seasons: seasons.map((s) => ({ season: s.season, team: teamOf(s.team, lk), teamText: s.team ? s.team.abbr || s.team.short : null, cells: cellsOf(pc, s.perGame), totalsCells: cellsOf(tc, s.totals) })),
    overall: C.overall ? { label: 'Career', cells: cellsOf(pc, C.overall.perGame), totalsCells: cellsOf(tc, C.overall.totals) } : null,
  };

  const live = p.live ? gameRow(p.live, ref) : null;
  let next = null;
  if (p.next && p.next.game) {
    const row = gameRow(p.next.game, ref);
    const isHome = p.next.isHome != null ? p.next.isHome : row.home && team && row.home.id === team.id;
    const opp = isHome ? row.away : row.home;
    next = Object.assign(row, { opponentText: opp ? (isHome ? 'vs ' : '@ ') + opp.name : null, tvText: row.tvText || p.next.channel || null, text: [row.start ? row.start.text : null, opp ? (isHome ? 'vs ' : '@ ') + opp.short : null].filter(Boolean).join(' ') });
  } else missing.next = live ? 'Playing now (see live).' : 'No upcoming game on the schedule.';

  const recruit = findRecruit(who.name, opts.recruits);
  if (!recruit) missing.recruit = opts.recruits ? 'No recruit board entry with this name.' : 'Recruit boards hold the 2027 and 2028 classes only; pass RV.recruits() answers as opts.recruits to match.';
  if (!p.rating) missing.rating = 'No RIVL rating for this player (college and WNBA players outside data/leaders.json).';
  if (!who.photo) missing.photo = 'ESPN has no picture of this player; draw initials.';

  const R = p.rating;
  return {
    id: p.id, league: lk, href: href.player(lk, p.id),
    identity: {
      player: who, name: who.name, first: who.first, last: who.last, initials: who.initials, number: who.number,
      position: positionWord(H.player && H.player.position, H.positionLabel || bio.position), heightText: heightText(bio.height), weightText: weightText(bio.weight),
      ageText: bio.age != null ? String(bio.age) : null, bornText: bio.born || null, hometown: bio.birthplace || null, countryText: bio.country || null,
      school, collegeText: bio.college || null, draftText: bio.draft || null, classText: bio.class || null, experienceText: bio.experience ? String(bio.experience).replace(/\bSeasons?\b/g, (w) => w.toLowerCase()) : null,   // ESPN sends "9th Season"
      team, teamColor: team ? team.color : null, altColor: team ? team.altColor : null, leagueLabel: team ? team.leagueLabel : null, genderLabel: team ? team.genderLabel : null,
      photo: who.photo, hasPhoto: who.hasPhoto, photoGuessed: who.photoGuessed, status: H.status || null, followed: who.followed, facts,
    },
    injury: inj, injuries: inj ? [inj] : [],
    season,
    rating: R ? { overall: R.overall, overallText: isNum(R.overall) ? String(R.overall) : null, scale: R.scale || null, position: R.position || null, summary: clean(R.summary), early: !!R.early, traits: (R.traits || []).map((t) => ({ key: t.key, label: t.label, percentile: t.percentile, text: isNum(t.percentile) ? ordinal(t.percentile) + ' percentile' : null })) } : null,
    live, next, lastGames, gameLog, splits, career,
    awards: null, recruit,
    shotChart: { available: !!(p.shotChart && p.shotChart.available), gamesText: p.shotChart && p.shotChart.games ? p.shotChart.games.length + ' games' : null },
    videos: (p.videos || []).map((c) => ({ id: c.id, title: clean(c.title), poster: c.poster || null, dayText: c.at ? dateOnly(c.at, ref) : null, clip: c })).filter((v) => v.title),
    news: playerNews(p).map((n) => ({ id: n.id, headline: clean(n.headline), description: clean(n.description), image: n.image || null, dayText: n.published ? dateOnly(n.published, ref) : null })).filter((n) => n.headline),
    sections: (p.sections || []).map((s) => ({ key: s.key, label: s.label, available: !!s.available })),
    updatedText: p.updatedAt ? p.updatedAt.text : null, empty: !!p.empty, error: p.error || null, missing,
  };
}

export const player = memo(playerModel);

/** playerShots(answer) takes RV.playerShots(league, id) (the lazy call for the player's shot chart) and returns
    null or {court:{width, depth, hoop}, points:[{x, y, made, three, gameId, distanceText, resultText}], madeText ("8-15"),
    pctText, games:[{gameId, dayText, opponentText, text}] (newest first), zones:[{zone, label, text, pctText}]} */
export const playerShots = memo(function playerShotsModel(s, opts) {
  if (!s || !Array.isArray(s.list) || !s.list.length) return null;
  const ref = basketballDay(opts && opts.now);
  const made = s.list.filter((x) => x.made).length;
  return {
    trusted: s.trusted !== false, court: { width: 50, depth: 47, hoop: s.hoop || { x: 25, y: 5.25 } },
    points: s.list.map((x) => ({ x: x.x, y: x.y, made: !!x.made, three: !!x.three, gameId: x.gameId || null, distanceText: isNum(x.distance) ? Math.round(x.distance) + ' ft' : null, resultText: x.made ? 'Made' : 'Missed' })),
    madeText: made + '-' + s.list.length, pctText: s.list.length ? (Math.round((made / s.list.length) * 1000) / 10).toFixed(1) + '%' : null,
    games: (s.games || []).map((g) => { const w = whenOf(g.when, ref); const opp = teamOf(g.opponent, s.league); const n = (g.shots || []).length || (isNum(g.shots) ? g.shots : 0); return { gameId: g.gameId, dayText: w ? w.short : null, sortMs: w && w.ms != null ? w.ms : 0, opponentText: opp ? (g.isHome === false ? '@ ' : 'vs ') + (opp.abbr || opp.short) : null, text: n ? n + ' shots' : null }; }).sort((a, b) => b.sortMs - a.sortMs),
    zones: (s.zones || []).map((z) => ({ zone: z.zone, label: z.label, text: z.made + '-' + z.attempts, pctText: isNum(z.pct) ? z.pct.toFixed(1) + '%' : null })),
  };
});

/** unrivaledPlayer(answer, opts) takes RV.unrivaled({player}) and returns the player model's shape for an Unrivaled
    player. Unrivaled's data has last season's averages, a game log and a RIVL rating; no bio beyond height and position,
    no injuries, no news. `wnbaHref` opens the same player's WNBA page (the source links her ESPN id). */
const ULOG = [['min', 'MIN', 'num'], ['pts', 'PTS', 'num'], ['reb', 'REB', 'num'], ['ast', 'AST', 'num'], ['fg', 'FG', 'made-att'], ['tp', '3PT', 'made-att']];
export const unrivaledPlayer = memo(function unrivaledPlayerModel(u, opts) {
  const p = u && u.player;
  const missing = { bio: 'Unrivaled lists height and position only (no age, college or hometown).', injuries: 'Unrivaled publishes no injury report.', news: 'No Unrivaled news feed.', career: 'One Unrivaled season in the data.', boxScores: 'Unrivaled box scores: not in the source (parity X); the log comes from the season file.' };
  if (!p) return { id: null, league: 'unrivaled', identity: null, empty: true, error: (u && u.error) || null, missing: Object.assign(missing, { all: 'No player in this answer: ask RV.unrivaled({player}).' }) };
  const who = playerOf(p, 'unrivaled'); const team = teamOf(p.club, 'unrivaled');
  const stats = (p.lastSeason && p.lastSeason.stats) || [];
  const byKey = {}; stats.forEach((s) => { byKey[s.key] = s; });
  const columns = ULOG.map(([key, label, unit]) => ({ key, label, unit }));
  const rows = (p.log || []).map((r) => { const isHome = r.home && team && r.home.id === team.id; const opp = teamOf(isHome ? r.away : r.home, 'unrivaled');
    return { gameId: null, href: null, dayText: r.dateText || null, opponent: opp, opponentText: opp ? (isHome ? 'vs ' : '@ ') + opp.name : null, isHome, resultText: null, won: null, scoreText: null, cells: columns.map((c) => statText(r.stats && r.stats[c.key], c.unit)), line: [['pts', 'PTS'], ['reb', 'REB'], ['ast', 'AST']].filter(([k]) => r.stats && r.stats[k] != null).map(([k, l]) => statText(r.stats[k], 'num') + ' ' + l).join(', ') || null }; });
  missing.results = 'The Unrivaled game log has the date, both clubs and her numbers, not the score or a game id.';
  const facts = [['height', 'Height', heightText(p.height)], ['position', 'Position', p.positionLabel || positionWord(p.position)]].filter(([, , v]) => v).map(([key, label, text]) => ({ key, label, text }));
  return {
    id: p.id, league: 'unrivaled', href: who.href, wnbaHref: p.espnId ? href.player('wnba', p.espnId) : null,
    identity: { player: who, name: who.name, first: who.first, last: who.last, initials: who.initials, number: null, position: p.positionLabel || positionWord(p.position), heightText: heightText(p.height), weightText: null, ageText: null, bornText: null, hometown: null, countryText: null,
      school: null, collegeText: null, draftText: null, classText: null, experienceText: null, team, teamColor: team ? team.color : null, altColor: null, leagueLabel: 'Unrivaled', genderLabel: null,
      photo: who.photo, hasPhoto: who.hasPhoto, photoGuessed: false, status: null, followed: who.followed || !!(team && team.followed), facts },
    injury: null, injuries: [],
    season: { label: p.lastSeason ? p.lastSeason.label : null, ranksLabel: null, gamesText: byKey.gp && isNum(byKey.gp.value) ? byKey.gp.value + ' games' : null,
      main: MAIN.filter((k) => byKey[k] && byKey[k].value != null).map((k) => ({ key: k, label: byKey[k].label, long: byKey[k].long, text: byKey[k].text || statText(byKey[k].value, byKey[k].unit), rankText: null })),
      averages: stats.map((s) => ({ key: s.key, label: s.label, long: s.long, text: s.text || statText(s.value, s.unit) })) },
    rating: isNum(p.rating) ? { overall: p.rating, overallText: String(p.rating), scale: '40 to 99', position: null, summary: clean(u.note), early: false, traits: [] } : null,
    live: null, next: null, lastGames: rows.slice(0, 5), gameLog: { columns, rows }, splits: { columns: [], rows: [], byOpponent: [] }, career: { columns: [], totalsColumns: [], seasons: [], overall: null },
    awards: null, recruit: null, shotChart: { available: false, gamesText: null }, videos: [], news: [],
    sections: [{ key: 'overview', label: 'Overview', available: true }, { key: 'gameLog', label: 'Game log', available: rows.length > 0 }],
    updatedText: u.updatedAt ? u.updatedAt.text : null, empty: false, error: u.error || null, missing,
  };
});

/* ---------- Player traits (round 4, stream C) ----------

   traits(leadersAnswer, {league, id}) -> null or
     {position ('G'), groupWord ('guards'), groupText ('Compared with NBA guards, 2026-27 season'), count (players in the group),
      qualifierText, areas:[{key, label, percentile (1 to 99), tone ('good' | 'low' | null), valueText, statText}]} in the
      chart's order (clockwise from the top right: Shooting, Playmaking, Ball security, Defense, Rebounding, Scoring).

   leadersAnswer is RV.leaders(league, {stat: 'min', limit: large}): every qualified player in the league (RIVL's own
   qualifier: half of the most games played and 12 minutes a game), each row with the player's position and season line.
   The comparison group is the qualified players at the same position (guards, forwards or centers) in the same league
   and season. The player must be in that group; a player short of the qualifier gets no card.

   The stat behind each area, all from the season line (per game numbers, so rates are per 36 minutes):
     Scoring        points per 36 minutes
     Shooting       true shooting percentage: points / (2 x (field goal attempts + 0.44 x free throw attempts))
     Playmaking     assists per 36 minutes
     Rebounding     rebounds per 36 minutes
     Defense        steals plus blocks per 36 minutes (the only defense a box score counts)
     Ball security  turnovers per 100 plays used (shots, free throw trips, assists and turnovers); fewer is better, so
                    the percentile is the share of the group that turns it over MORE often
   A percentile is the share of the other players in the group this player beats, ties counted as half, 1 to 99.

   Leagues: NBA and WNBA only. data/leaders.json holds every NBA and WNBA player; for college it holds only ESPN's
   statistical leaders (about 990 players from some 220 of 360 teams), which is not the league, and Unrivaled has no
   position pool. Those leagues get no card. */
export const TRAIT_LEAGUES = ['nba', 'wnba'];
const TRAIT_MIN_GROUP = 20;
const GROUP_WORD = { G: 'guards', F: 'forwards', C: 'centers' };
const TRAIT_ORDER = [['shooting', 'Shooting'], ['playmaking', 'Playmaking'], ['security', 'Ball security'], ['defense', 'Defense'], ['rebounding', 'Rebounding'], ['scoring', 'Scoring']];
const TRAIT_STAT = {
  scoring: 'Points per 36 minutes', shooting: 'True shooting, which counts threes and free throws', playmaking: 'Assists per 36 minutes',
  rebounding: 'Rebounds per 36 minutes', defense: 'Steals and blocks per 36 minutes', security: 'Turnovers per 100 plays, fewer is better',
};
/** 'PG' and 'SG' are guards, 'SF' and 'PF' forwards, 'C' a center; 'G-F' takes its first letter. */
export const traitGroup = (pos) => { const p = String(pos || '').toUpperCase(); if (!p) return null; if (p === 'C') return 'C'; const m = /[GFC]/.exec(p.length === 2 && p[1] !== '-' ? p[1] : p); return m ? m[0] : null; };
const attempts = (s) => { const m = /^([\d.]+)-([\d.]+)$/.exec(String(s == null ? '' : s)); return m ? +m[2] : null; };

/** The six raw values from one season line ({min, pts, reb, ast, stl, blk, to, fg: 'm-a', ft: 'm-a'}), or null when the
    line cannot give all six. */
export function traitValues(line) {
  if (!line) return null;
  const n = (k) => (isNum(line[k]) ? +line[k] : null);
  const min = n('min'), pts = n('pts'), reb = n('reb'), ast = n('ast'), stl = n('stl'), blk = n('blk'), to = n('to'), fga = attempts(line.fg), fta = attempts(line.ft);
  if ([min, pts, reb, ast, stl, blk, to, fga, fta].some((v) => v == null) || min <= 0) return null;
  const shots = fga + 0.44 * fta, plays = shots + ast + to;
  if (shots <= 0 || plays <= 0) return null;
  const per36 = (v) => (v / min) * 36;
  return { scoring: per36(pts), shooting: (100 * pts) / (2 * shots), playmaking: per36(ast), rebounding: per36(reb), defense: per36(stl + blk), security: (100 * to) / plays };
}

const pctIn = (v, others, lowerIsBetter) => {
  if (!others.length) return null;
  let beat = 0; others.forEach((o) => { if (o === v) beat += 0.5; else if (lowerIsBetter ? o > v : o < v) beat += 1; });
  return Math.max(1, Math.min(99, Math.round((100 * beat) / others.length)));
};

export const traits = memo(function traitsModel(L, opts) {
  const league = opts && opts.league, id = opts && opts.id;
  if (!TRAIT_LEAGUES.includes(league) || !L || !Array.isArray(L.rows) || L.league !== league) return null;
  const rows = L.rows.map((r) => ({ id: String(r.player && r.player.id), group: traitGroup(r.player && r.player.position), v: traitValues(r.line) })).filter((r) => r.group && r.v);
  const me = rows.find((r) => r.id === String(id));
  if (!me) return null;
  const others = rows.filter((r) => r.group === me.group && r.id !== me.id);
  if (others.length + 1 < TRAIT_MIN_GROUP) return null;
  const one = (x) => (Math.round(x * 10) / 10).toFixed(1);
  const areas = TRAIT_ORDER.map(([key, label]) => {
    const p = pctIn(me.v[key], others.map((o) => o.v[key]), key === 'security');
    return { key, label, percentile: p, tone: p >= 80 ? 'good' : p < 20 ? 'low' : null, valueText: one(me.v[key]) + (key === 'shooting' ? '%' : ''), statText: TRAIT_STAT[key] };
  });
  const word = GROUP_WORD[me.group];
  return { position: me.group, groupWord: word, count: others.length + 1, season: L.season || null,
    groupText: 'Compared with ' + (L.label || league.toUpperCase()) + ' ' + word + (L.season ? ', ' + L.season + ' season' : ' this season'),
    qualifierText: L.qualifier && L.qualifier.text ? L.qualifier.text : null, areas };
});

/* ---------- Player quick card (round 4, stream C) ----------

   quickCard(model) takes the player model (player() above) and returns what the bottom sheet shows:
     {id, league, href, name, first, last, player (the model's player, for the photo), team, metaText ('F, #8, POR' parts),
      bodyText ('6\'8", 228 lb, 25 yrs' parts), seasonText ('2026-27 season'), stats:[{key, label, text}] (PTS REB AST FG%),
      about:[{label, text}] (an even grid: four, else two, from College or Country, Birthplace, Draft, Experience,
      Born, Height and weight; college: Class, Hometown, High school, Conference first; only what the feed has), table:{columns:[label], rows:[{season, current, cells:[text]}]} (up to 5 seasons,
      newest first: GP MIN PTS REB AST), injury (round 11: null, or {statusText, severe (Out), line: 'Right Hand, until Sun, Dec 13'}
      when the player is on the injury report)}
   Nothing is filled in: a fact or a number the feed lacks is left out. */
const QC_STATS = ['pts', 'reb', 'ast', 'fgPct'];
const QC_COLS = [['gp', 'GP'], ['min', 'MIN'], ['pts', 'PTS'], ['reb', 'REB'], ['ast', 'AST']];
const QC_LABEL = { pts: 'PTS', reb: 'REB', ast: 'AST', fgPct: 'FG%' };
export const quickCard = memo(function quickCardModel(m) {
  if (!m || !m.identity) return null;
  const id = m.identity; const college = /^ncaa/.test(m.league || '');
  const fact = (k) => { const f = (id.facts || []).find((x) => x.key === k); return f ? f.text : null; };
  const pos = id.player && id.player.position && id.player.position.length <= 3 ? id.player.position : id.position;
  const teamShort = id.team ? (college ? id.team.short || id.team.name : id.team.abbr || id.team.short) : null;
  /* About: an even grid, four facts when the feed has four (round 5). In order of use; what the hero already says
     (height, weight, age) comes last, only to fill the grid. Three facts show as two, never a lone third cell. */
  const hw = [id.heightText, id.weightText].filter(Boolean).join(', ') || null;
  const draft = id.draftText ? String(id.draftText).replace(/\s*\([A-Z]+\)$/, '').replace(/\bPk\b/, 'Pick') : null;
  const all = (college
    ? [['Class', id.classText], ['Hometown', id.hometown], ['High school', fact('highSchool')], ['Conference', fact('conference')], ['Born', id.bornText], ['Height, weight', hw]]
    : [[id.collegeText ? 'College' : 'Country', id.collegeText || id.countryText], ['Birthplace', id.hometown], ['Draft', draft], ['Experience', id.experienceText], ['Born', id.bornText],
      [id.collegeText ? 'Country' : null, id.collegeText ? id.countryText : null], ['Height, weight', hw]])
    .filter((x) => x[0] && x[1]).map(([label, text]) => ({ label, text }));
  const about = all.slice(0, all.length >= 4 ? 4 : all.length >= 2 ? 2 : all.length);
  const by = {}; m.season.averages.forEach((a) => { by[a.key] = a.text; });
  const cols = m.career.columns.map((c) => c.key);
  const rows = m.career.seasons.map((s) => ({ season: s.season, teamText: s.teamText, cells: QC_COLS.map(([k]) => { const i = cols.indexOf(k); return i < 0 ? null : s.cells[i]; }) }));
  /* the career feed lists finished seasons; the season being played comes from the season line, on top */
  if (m.season.label && by.gp != null && !rows.some((r) => r.season === m.season.label)) rows.unshift({ season: m.season.label, teamText: teamShort, cells: QC_COLS.map(([k]) => (by[k] == null ? null : by[k])) });
  const seen = {}; rows.forEach((r) => { seen[r.season] = (seen[r.season] || 0) + 1; });
  const top = rows.slice(0, 5).map((r, i) => ({ season: seen[r.season] > 1 && r.teamText ? r.season + ' ' + r.teamText : r.season, current: i === 0 && r.season === m.season.label, cells: r.cells }));
  return {
    id: m.id, league: m.league, href: m.href, name: id.name, first: id.first, last: id.last, player: id.player, team: id.team,
    metaText: [pos, id.number, teamShort].filter(Boolean), bodyText: [[id.heightText, id.weightText].filter(Boolean).join(', '), college ? id.classText : id.ageText ? id.ageText + ' yrs' : null].filter(Boolean),
    seasonText: m.season.label ? m.season.label + ' season' : null,
    stats: QC_STATS.map((k) => { const x = m.season.main.find((s) => s.key === k); return x ? { key: k, label: QC_LABEL[k], text: String(x.text).replace(/%$/, '') } : null; }).filter(Boolean),
    about, table: { columns: QC_COLS.map((c) => c[1]), rows: top }, injury: quickInjury(m.injury),
  };
});
/* the badge already says Out or Day to day, so the line drops the word: "Right Hand, until Sun, Dec 13" */
export const quickInjury = (inj) => (inj && inj.statusText ? { statusText: inj.statusText, severe: inj.severity >= 3,
  line: inj.line ? inj.line.replace(/\bout until\b/i, (w) => (w[0] === 'O' ? 'Until' : 'until')) : null } : null);
