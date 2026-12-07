/* Team screen model.

   team(answer, opts) takes RV.team(league, id) and returns:

   {
     id, league, href,
     header: {team, name, short, nickname, genderLabel, leagueLabel, logo, logoDark, color, altColor, recordText ("17-5"),
              rank, rankText ("No. 2"), standingText ("3rd in the Western Conference"), streakText ("Won 2 straight"),
              conferenceText, followed},
     record: {text, homeText, roadText, neutralText, conferenceText, last10Text, streakText},
     standing: null or {group, positionText ("3rd"), ofText ("of 15"), gamesBehindText ("0.5 GB"), seedText, zone, clinch, text},
     live, next: null or game row (plus opponentText), last: null or {game row, resultText ("W 117-104"), won, opponentText},
     schedule: [{game row, isHome, opponent, opponentText, resultText, won, monthText}] (by date, oldest first),
     scheduleNextIndex: index of the first game not final (for scrolling to "now"),
     form: [{letter (W|L), won, resultText, opponentText, href}] the last five results, newest first,
     coach: null or {name, initials, photo, country ({name, code, flag}) or null} (round 11, from the roster feed),
     depth: null or [{key ('pg'), label ('PG'), slots: [roster row or null] x5 (Starters, 2nd to 5th)}] (round 11, NBA only),
     roster: [{player, number, position, heightText, weightText, ageText, classText, experienceText, college, hometown, country,
               rookie, injury ({statusText, detail} or null), stats:{gp, pts, reb, ast, min, stl, blk, fgPct, tpPct, ftPct texts},
               ptsValue}] (by jersey number; no number last), rosterNote,
     leaders: [{key, label, player, valueText, unit}] (RV order: PTS REB AST STL BLK 3PM FG%), leadersPartial,
     stats: {perGame:[{key, label, text}], groups:[{key, label, rows:[{key, label, text, rankText, rank, tied}]}],
             ratings: null or {offenseText, defenseText, netText, paceText, basis, ranks: null}, rankBasis, ofText},
     splits: [{key, label, text}], injuries: [{player, statusText, detail, comment, returnText, line ("Back, out until Sat, Dec 12"), ppgText}] (most serious first),
     news, sections, updatedText, empty, error, missing
   } */
import { memo, gameRow, teamOf, playerOf, whenOf, basketballDay, statText, heightText, weightText, positionWord, injuryWord, injurySeverity, injuryLine, untilText, dateOnly, clean, isNum, href, ordinal, statRank, rankText, recordText, oneDec, signed } from './util.js';
import { countryOf } from './country.js';

const jerseyNum = (p) => { const n = p && p.number ? parseInt(p.number.replace('#', ''), 10) : NaN; return isFinite(n) ? n : 1000; };

function teamModel(t, opts) {
  opts = opts || {};
  const ref = basketballDay(opts.now);
  const missing = {
    outlook: 'Season outlook (playoff chances, projected record) runs in HW.sim on the phone; not modelled (parity L).',
  };
  if (!t || !t.header || !t.header.team) return { id: t ? t.id : null, league: t ? t.league : null, header: null, empty: true, error: (t && t.error) || null, missing: Object.assign(missing, { all: 'No team answer.' }) };
  const lk = t.league; const H = t.header; const team = teamOf(H.team, lk);
  const rec = t.record || {};

  const header = {
    team, name: team.name, short: team.short, nickname: H.team.nickname || null, genderLabel: team.genderLabel, leagueLabel: team.leagueLabel,
    logo: team.logo, logoDark: team.logoDark, logoGuessed: team.logoGuessed, color: team.color, altColor: team.altColor, followed: team.followed,
    recordText: recordText(rec) || rec.text || null, rank: isNum(H.rank) ? H.rank : null, rankText: rankText(H.rank),
    standingText: H.standingText || (t.standing && t.standing.text) || null, streakText: H.streakText || null, conferenceText: H.conference || null,
  };
  const record = {
    text: header.recordText, homeText: recordText(rec.home), roadText: recordText(rec.road), neutralText: rec.neutral && rec.neutral !== '0-0' ? recordText(rec.neutral) : null,
    conferenceText: recordText(rec.conference), last10Text: recordText(rec.last10), streakText: rec.streak ? rec.streak.text || null : null,
  };
  const S = t.standing;
  const standing = S ? {
    group: S.group || null, position: S.position, positionText: ordinal(S.position), ofText: isNum(S.of) ? 'of ' + S.of : null,
    gamesBehindText: S.gamesBehind == null ? null : S.gamesBehind === '0' || S.gamesBehind === 0 || S.gamesBehind === '-' ? 'Leads' : S.gamesBehind + ' GB',
    seedText: isNum(S.seed) ? 'Seed ' + S.seed : null, zone: S.zone || null, clinch: S.clinch || null, text: S.text || null,
  } : null;
  if (!standing) missing.standing = 'This team has no standings row (not in a conference table ESPN sends).';
  if (!header.rankText) missing.rank = lk === 'ncaam' || lk === 'ncaaw' ? 'Not ranked in the AP Top 25.' : 'Pro leagues have no poll rank; use the standing.';

  const oppText = (row) => { if (!row) return null; const isHome = row.home && row.home.id === team.id; const o = isHome ? row.away : row.home; return o ? (isHome || row.neutral ? 'vs ' : '@ ') + o.name : null; };
  const live = t.live ? gameRow(t.live, ref) : null;
  const next = t.next ? gameRow(t.next, ref) : null; if (next) next.opponentText = oppText(next);
  let last = null;
  if (t.last && t.last.game) { const row = gameRow(t.last.game, ref); last = Object.assign(row, { resultText: t.last.text || null, won: t.last.won === true, opponentText: oppText(row), hasHighlights: !!t.last.hasHighlights }); }
  if (!next) missing.next = 'No game left on the schedule ESPN sends.';

  const schedule = (t.schedule || []).map((s) => {
    const row = gameRow(s.game, ref); if (!row) return null;
    const opp = teamOf(s.opponent, lk);
    const st = row.start;
    return Object.assign(row, { isHome: !!s.isHome, opponent: opp, opponentText: opp ? (s.neutral ? 'vs ' : s.isHome ? 'vs ' : '@ ') + opp.name : null, resultText: s.result ? s.result.text || null : null, won: s.result ? s.result.won === true : null, monthText: st && st.ymd ? new Date(st.ymd + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' }) : null });
  }).filter(Boolean).sort((a, b) => a.sortMs - b.sortMs);
  const nextIdx = schedule.findIndex((g) => !g.isFinal);
  const form = schedule.filter((g) => g.isFinal && g.won != null).slice(-5).reverse().map((g) => ({ id: g.id, href: g.href, letter: g.won ? 'W' : 'L', won: g.won, resultText: g.resultText, opponentText: g.opponentText }));

  const roster = (t.roster || []).map((r) => {
    const p = playerOf(r.player, lk); const s = r.stats || {};
    const tx = (k, u) => statText(s[k], u || 'num');
    return {
      player: p, number: p.number, position: positionWord(r.player && r.player.position, r.positionLabel), heightText: heightText(r.height), weightText: weightText(r.weight),
      ageText: r.age != null ? String(r.age) : null, classText: r.classYear || null, experienceText: r.experience || null, college: r.college || null, hometown: r.birthplace || null, rookie: !!r.rookie,
      injury: r.injury ? { statusText: injuryWord(r.injury.status || r.injury), detail: clean(r.injury.detail) } : null,
      stats: { gp: tx('gp', 'count'), pts: tx('pts'), reb: tx('reb'), ast: tx('ast'), min: tx('min'), stl: tx('stl'), blk: tx('blk'), fgPct: tx('fgPct', 'pct'), tpPct: tx('tpPct', 'pct'), ftPct: tx('ftPct', 'pct') },
      ptsValue: isNum(s.pts) ? s.pts : null, country: countryOf(r.country),
    };
  }).sort((a, b) => jerseyNum(a) - jerseyNum(b) || String(a.player.last).localeCompare(String(b.player.last)));
  /* round 11: the depth chart (NBA): five slots per position by ESPN's rank; a player not on the roster leaves his slot empty */
  const byId = new Map(roster.map((r) => [String(r.player.id), r]));
  const depth = Array.isArray(t.depth) && t.depth.length ? t.depth.map((p) => ({ key: p.key, label: p.label || String(p.key).toUpperCase(), name: p.name || null,
    slots: [0, 1, 2, 3, 4].map((i) => byId.get(String((p.ids || [])[i])) || null) })).filter((p) => p.slots.some(Boolean)) : null;
  const coach = t.coach && t.coach.name ? { id: t.coach.id ? String(t.coach.id) : null, name: clean(t.coach.name), initials: [t.coach.first, t.coach.last].filter(Boolean).map((x) => x[0]).join('').toUpperCase() || null, photo: t.coach.photo || null, country: countryOf(t.coach.country) } : null;
  if (roster.some((r) => !r.player.photo)) missing.rosterPhotos = 'Some players have no ESPN picture (college and WNBA newcomers); draw initials.';

  const leaders = (t.leaders || []).map((l) => ({ key: l.key, label: l.label, player: playerOf(l.player, lk), valueText: l.text || statText(l.value, l.unit), unit: l.unit || 'num' }));

  const st = t.stats;
  const stats = {
    perGame: (t.teamStats || []).map((s) => ({ key: s.key, label: s.label, text: s.text || statText(s.value, s.unit) })),
    groups: st ? (st.groups || []).map((g) => ({ key: g.key, label: g.label, rows: (g.rows || []).map((r) => ({ key: r.key, label: r.label, text: r.text || statText(r.value, r.unit), rank: r.rank, rankText: statRank(isNum(r.rank) ? r.rank : r.rankText, !!r.tied), tied: !!r.tied })) })) : [],
    ratings: st && st.ratings ? { offenseText: oneDec(st.ratings.offense), defenseText: oneDec(st.ratings.defense), netText: signed(st.ratings.net), paceText: oneDec(st.ratings.pace), basis: st.ratings.basis || null, ranks: null } : null,
    rankBasis: st ? st.rankBasis || null : null, ofText: st && isNum(st.of) ? 'of ' + st.of : null,
  };
  missing.ratingRanks = 'League ranks for offensive and defensive rating: ESPN sends none and the old ratings file is not published (parity X).';
  if (!st) missing.stats = 'ESPN team statistics with league ranks were not available for this team.';

  const injuries = (t.injuries || []).map((r) => ({
    player: playerOf(r.player, lk), statusText: injuryWord(r.status), severity: injurySeverity(r.status), detail: clean(r.detail), comment: clean(r.comment),
    reportedText: r.date ? dateOnly(r.date, ref) : null, returnText: untilText(r.returnDate, ref), line: injuryLine({ detail: clean(r.detail), status: r.status, returnDate: r.returnDate, ref }),
    ppg: isNum(r.pointsPerGame) ? r.pointsPerGame : null, ppgText: isNum(r.pointsPerGame) ? oneDec(r.pointsPerGame) + ' PPG' : null,
  })).sort((a, b) => b.severity - a.severity || (b.ppg || 0) - (a.ppg || 0));
  if (lk === 'ncaam' || lk === 'ncaaw') missing.injuries = 'ESPN has no college injury report (parity X).';
  /* round 11: the roster feed often leaves out injuries the injury report has (Powell, Out, Dec 7): fill each roster row
     (and so the depth chart and its card) from the report by player id */
  const injById = new Map(injuries.map((x) => [String(x.player.id), x]));
  roster.forEach((r) => { const x = injById.get(String(r.player.id)); if (x && !r.injury) r.injury = { statusText: x.statusText, detail: x.detail }; });

  return {
    id: t.id, league: lk, href: href.team(lk, t.id),
    header, record, standing, live, next, last, schedule, scheduleNextIndex: nextIdx, form,
    roster, depth: depth && depth.length ? depth : null, coach, rosterNote: clean(t.rosterNote), leaders, leadersPartial: !!t.leadersPartial, stats,
    splits: (t.splits || []).map((s) => ({ key: s.key, label: s.label, text: s.text || recordText(s) })),
    injuries,
    news: (t.news || []).map((n) => ({ id: n.id, headline: clean(n.headline), description: clean(n.description), image: n.image || null, dayText: n.published ? dateOnly(n.published, ref) : null })).filter((n) => n.headline),
    sections: (t.sections || []).map((s) => ({ key: s.key, label: s.label, available: !!s.available })),
    updatedText: t.updatedAt ? t.updatedAt.text : null, empty: !!t.empty, error: t.error || null, missing,
  };
}

export const team = memo(teamModel);
export { whenOf };

/** unrivaledTeam(answer, opts) takes RV.unrivaled({club}) and returns the team model's shape for an Unrivaled club, so the
    team page draws a club like any team. Unrivaled has no conferences, polls, injuries, news or team statistics in its data;
    `missing` says so. The roster's numbers are last season's Unrivaled averages (lastSeason). */
export const unrivaledTeam = memo(function unrivaledTeamModel(u, opts) {
  opts = opts || {}; const ref = basketballDay(opts.now);
  const c = u && u.club;
  const missing = { injuries: 'Unrivaled publishes no injury report.', news: 'No Unrivaled news feed.', stats: 'No team statistics in data/unrivaled.json.', boxScores: 'Unrivaled box scores: not in the source (parity X).' };
  if (!c || !c.team) return { id: null, league: 'unrivaled', header: null, empty: true, error: (u && u.error) || null, missing: Object.assign(missing, { all: 'No club in this answer: ask RV.unrivaled({club}).' }) };
  const team = teamOf(c.team, 'unrivaled');
  const mine = (u.games || []).filter((g) => (g.home && g.home.id === team.id) || (g.away && g.away.id === team.id));
  const oppText = (row) => { const isHome = row.home && row.home.id === team.id; const o = isHome ? row.away : row.home; return o ? 'vs ' + o.name : null; };
  const schedule = mine.map((g) => { const row = gameRow(g, ref); const isHome = row.home && row.home.id === team.id; const us = isHome ? row.home : row.away, them = isHome ? row.away : row.home;
    const won = row.isFinal ? !!us.winner : null; return Object.assign(row, { isHome, opponent: them, opponentText: oppText(row), resultText: row.isFinal && us.score != null ? (won ? 'W ' : 'L ') + us.score + '-' + them.score : null, won, monthText: row.start && row.start.ymd ? new Date(row.start.ymd + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' }) : null }); })
    .sort((a, b) => a.sortMs - b.sortMs);
  const live = schedule.find((g) => g.isLive) || null; const next = schedule.find((g) => g.isPre) || null; const lastG = schedule.filter((g) => g.isFinal).slice(-1)[0] || null;
  const form = schedule.filter((g) => g.isFinal).slice(-5).reverse().map((g) => ({ id: g.id, href: g.href, letter: g.won ? 'W' : 'L', won: g.won, resultText: g.resultText, opponentText: g.opponentText }));
  const st = (u.standings || []).find((r) => r.team && r.team.id === team.id) || null;
  const stat = (p, k) => { const s = ((p.lastSeason && p.lastSeason.stats) || []).find((x) => x.key === k); return s || null; };
  const roster = (c.players || []).map((p) => { const pl = playerOf(p, 'unrivaled'); const tx = (k) => { const s = stat(p, k); return s ? s.text || statText(s.value, s.unit) : null; };
    return { player: pl, number: null, position: p.positionLabel || positionWord(p.position), heightText: heightText(p.height), weightText: null, ageText: null, classText: null, experienceText: null, college: null, hometown: null, rookie: false, injury: null,
      rating: isNum(p.rating) ? p.rating : null, ratingText: isNum(p.rating) ? String(p.rating) : null, seasonLabel: p.lastSeason ? p.lastSeason.label : null,
      stats: { gp: tx('gp'), pts: tx('pts'), reb: tx('reb'), ast: tx('ast'), min: tx('min'), stl: tx('stl'), blk: tx('blk'), fgPct: tx('fgPct'), tpPct: tx('tpPct'), ftPct: tx('ftPct') }, ptsValue: stat(p, 'pts') ? stat(p, 'pts').value : null }; })
    .sort((a, b) => (b.rating || 0) - (a.rating || 0) || String(a.player.last).localeCompare(String(b.player.last)));
  const leaders = ['pts', 'reb', 'ast'].map((k) => { const top = (c.players || []).filter((p) => stat(p, k) && isNum(stat(p, k).value)).sort((a, b) => stat(b, k).value - stat(a, k).value)[0];
    return top ? { key: k, label: stat(top, k).label, player: playerOf(top, 'unrivaled'), valueText: stat(top, k).text, unit: 'num', basis: top.lastSeason ? top.lastSeason.label : null } : null; }).filter(Boolean);
  if (!st) missing.standing = u.preseason ? 'The season has not started; no table yet.' : 'This club has no table row.';
  return {
    id: team.id, league: 'unrivaled', href: team.href,
    header: { team, name: team.name, short: team.short, nickname: null, genderLabel: null, leagueLabel: 'Unrivaled', logo: team.logo, logoDark: team.logoDark, logoGuessed: false, color: team.color, altColor: team.altColor, followed: team.followed,
      recordText: recordText(c.record), rank: c.rank || null, rankText: c.rank ? 'No. ' + c.rank + ' in RIVL power' : null, standingText: st ? ordinal(st.position) + ' in Unrivaled' : null, streakText: st && st.streak ? st.streak.text : null, conferenceText: null },
    record: { text: recordText(c.record), homeText: null, roadText: null, neutralText: null, conferenceText: null, last10Text: null, streakText: st && st.streak ? st.streak.text : null },
    standing: st ? { group: 'Unrivaled', position: st.position, positionText: ordinal(st.position), ofText: 'of ' + (u.standings || []).length, gamesBehindText: st.gamesBehind === '0' ? 'Leads' : st.gamesBehind ? st.gamesBehind + ' GB' : null, seedText: null, zone: null, clinch: null, text: ordinal(st.position) + ' in Unrivaled' } : null,
    live, next: next ? Object.assign(next, { opponentText: oppText(next) }) : null, last: lastG, schedule, scheduleNextIndex: schedule.findIndex((g) => !g.isFinal), form,
    roster, rosterNote: roster.length && roster[0].seasonLabel ? 'Numbers are from the ' + roster[0].seasonLabel + ' season.' : null, leaders, leadersPartial: false,
    stats: { perGame: [], groups: [], ratings: null, rankBasis: null, ofText: null }, splits: [], injuries: [], news: [],
    sections: [{ key: 'overview', label: 'Overview', available: true }, { key: 'schedule', label: 'Schedule', available: schedule.length > 0 }, { key: 'roster', label: 'Roster', available: roster.length > 0 }],
    note: clean(u.note), updatedText: u.updatedAt ? u.updatedAt.text : null, empty: false, error: u.error || null, missing,
  };
});

/* ---------- round 5, stream G: the season schedule, as Sofascore draws it ----------
   One list of the whole season the schedule feed sends (past above, upcoming below), opened at today; and a month
   calendar of the same games. Pure: the screen passes the clock (opts.now) and the filter. */

/** competitionOf(game row, league) -> {key, label}: Regular season, NBA Cup, a conference tournament or the postseason,
    read from the game's own note (ESPN's notes headline, or "Postseason" for a postseason game) and its playoff series. */
export function competitionOf(g, lk) {
  const note = String((g && g.note) || '');
  const head = note.split(/\s+-\s+/)[0].trim();
  const college = lk === 'ncaam' || lk === 'ncaaw';
  if (/nba cup|in-season tournament/i.test(note)) return { key: 'cup', label: 'NBA Cup' };
  if (/commissioner'?s cup/i.test(note)) return { key: 'cup', label: "Commissioner's Cup" };
  const month = g && g.start && g.start.ymd ? +g.start.ymd.slice(5, 7) : 0;
  const ncaa = /ncaa|men's basketball championship|women's basketball championship|final four|first four|\bnit\b|national invitation|\bcbi\b|crown|elite eight|sweet 16/i;
  if (college && ncaa.test(note)) return { key: 'post', label: /\bnit\b|national invitation/i.test(note) ? 'NIT' : /ncaa|championship|final four|first four|elite|sweet/i.test(note) ? 'NCAA Tournament' : head || 'Postseason' };
  if (college && /tournament/i.test(note) && (month === 2 || month === 3)) return { key: 'conf', label: head || 'Conference tournament' };
  if (/play-?in/i.test(note)) return { key: 'post', label: 'Play-In' };
  if ((g && g.seriesText) || /^postseason$/i.test(note) || (!college && /playoff|finals|first round|semifinal|conference final/i.test(note))) return { key: 'post', label: college ? 'Postseason' : 'Playoffs' };
  return { key: 'regular', label: 'Regular season' };
}

/** shortDate("2026-11-20") -> "11/20/26" */
export const shortDate = (ymd) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || '')); return m ? +m[2] + '/' + +m[3] + '/' + m[1].slice(2) : null; };

const OFF_WORD = { postponed: 'Postponed', cancelled: 'Canceled', suspended: 'Suspended', delayed: 'Delayed' };

/** schedRow(game row, {teamId, today (ymd), lk, single}): the compact row. sides: away on top, home under it with "@" (none at a
    neutral site); in a final the losing side is greyed and the winner's score bold; result W or L for teamId's side. */
export function schedRow(g, opts) {
  opts = opts || {};
  const tid = opts.teamId != null ? String(opts.teamId) : null;
  const started = g.isLive || g.isFinal;
  const ymd = g.start ? g.start.ymd : null;
  const today = !!ymd && ymd === opts.today;
  const sides = [g.away, g.home].map((t, i) => {
    const other = i ? g.away : g.home;
    const won = !!(g.isFinal && t && t.winner);
    const lost = !!(g.isFinal && t && !t.winner && other && other.winner);
    return { team: t && !t.tbd ? t : null, name: !t || t.tbd ? 'To be decided' : t.short || t.name, at: i === 1 && !g.neutral, score: started && t && t.score != null ? String(t.score) : null, won, lost, us: !!(tid && t && String(t.id) === tid) };
  });
  const usI = sides.findIndex((s) => s.us);
  const result = g.isFinal && usI >= 0 ? (sides[usI].won ? 'W' : sides[usI].lost ? 'L' : null) : null;
  const ot = g.isFinal ? (/(\d*OT)/.exec(g.statusText || '') || [])[1] || null : null;
  const time = g.timeTbd || !g.timeText ? 'TBD' : g.timeText;
  let top = g.isPre && today ? 'Today' : shortDate(ymd) || 'TBD';
  let bottom = g.isFinal ? (ot || 'FT') : g.isLive ? (g.halftime ? 'Half' : g.clockText || 'Live') : OFF_WORD[g.status] || (g.isPre ? time : '');
  /* one line only (a day's list: the day is said above it): the tip time, FT, or the live clock */
  if (opts.single) { top = bottom; bottom = null; }
  const isHome = usI === 1;
  const us = usI >= 0 ? sides[usI] : null; const them = usI >= 0 ? sides[1 - usI] : null;
  return {
    id: g.id, href: g.href, league: g.league || opts.lk || null, status: g.status, isLive: g.isLive, isFinal: g.isFinal, isPre: g.isPre, ymd, today,
    top, bottom, sides, result, isHome, opponent: them ? them.team : null,
    scoreText: result && us.score != null && them.score != null ? us.score + '-' + them.score : null,
    timeText: g.isPre ? time : null, competition: competitionOf(g, g.league || opts.lk),
  };
}

/** anchorOf(rows): where "today" is in a season list: the live game, else the next game not final, else the last game. */
export function anchorOf(rows) {
  const live = rows.findIndex((r) => r.isLive); if (live >= 0) return live;
  const next = rows.findIndex((r) => !r.isFinal); return next >= 0 ? next : rows.length - 1;
}

/** seasonList(team model, {now, filter}) -> {rows (oldest first, each with head: the competition label when it changes),
    anchor (index of today's place), competitions [{key, label, count}] (only those present), filter (the one in force)} */
export function seasonList(m, opts) {
  opts = opts || {};
  const today = basketballDay(opts.now); const tid = m && m.header ? m.header.team.id : null;
  const all = ((m && m.schedule) || []).map((g) => schedRow(g, { teamId: tid, today, lk: m.league }));
  const comps = [];
  all.forEach((r) => { const k = r.competition.key + ':' + r.competition.label; const c = comps.find((x) => x.key === k); if (c) c.count++; else comps.push({ key: k, label: r.competition.label, count: 1 }); });
  const filter = opts.filter && comps.some((c) => c.key === opts.filter) ? opts.filter : 'all';
  const rows = all.filter((r) => filter === 'all' || r.competition.key + ':' + r.competition.label === filter);
  let last = null;
  rows.forEach((r) => { const k = r.competition.key + ':' + r.competition.label; r.head = k !== last ? r.competition.label : null; last = k; });
  return { rows, anchor: rows.length ? anchorOf(rows) : -1, competitions: comps, filter, today };
}

const MONTH = (ym) => new Date(ym + '-01T12:00:00Z').toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const addMonth = (ym, n) => { const d = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1)); return d.toISOString().slice(0, 7); };

/** seasonCalendar(team model, {now}) -> {months [{key "2026-12", label "December 2026", weeks [[cell x7]]}], current (key
    of the month to open: today's when the season covers it, else the month of today's place in the list), today}.
    cell: {ymd, day, inMonth, today, game: schedRow or null}. Weeks run Sunday to Saturday. */
export function seasonCalendar(m, opts) {
  opts = opts || {};
  const list = seasonList(m, { now: opts.now });
  const rows = list.rows.filter((r) => r.ymd);
  if (!rows.length) return { months: [], current: null, today: list.today };
  const byDay = new Map(); rows.forEach((r) => { if (!byDay.has(r.ymd)) byDay.set(r.ymd, r); });
  const first = rows[0].ymd.slice(0, 7), lastM = rows[rows.length - 1].ymd.slice(0, 7);
  const months = [];
  for (let ym = first; ym <= lastM; ym = addMonth(ym, 1)) {
    const y = +ym.slice(0, 4), mo = +ym.slice(5, 7) - 1;
    const lead = new Date(Date.UTC(y, mo, 1)).getUTCDay(); const days = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
    const cells = [];
    for (let i = 0; i < lead; i++) cells.push({ ymd: null, day: null, inMonth: false, today: false, game: null });
    for (let d = 1; d <= days; d++) { const ymd = ym + '-' + String(d).padStart(2, '0'); cells.push({ ymd, day: d, inMonth: true, today: ymd === list.today, game: byDay.get(ymd) || null }); }
    while (cells.length % 7) cells.push({ ymd: null, day: null, inMonth: false, today: false, game: null });
    const weeks = []; for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
    months.push({ key: ym, label: MONTH(ym), weeks, games: rows.filter((r) => r.ymd.slice(0, 7) === ym).length });
  }
  const tm = list.today.slice(0, 7);
  const anchorRow = list.rows[list.anchor];
  const current = months.some((x) => x.key === tm) ? tm : anchorRow && anchorRow.ymd ? anchorRow.ymd.slice(0, 7) : months[0].key;
  return { months, current, today: list.today };
}
