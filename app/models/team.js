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
     roster: [{player, number, position, heightText, weightText, ageText, classText, experienceText, college, hometown,
               rookie, injury ({statusText, detail} or null), stats:{gp, pts, reb, ast, min, stl, blk, fgPct, tpPct, ftPct texts},
               ptsValue}] (by jersey number; no number last), rosterNote,
     leaders: [{key, label, player, valueText, unit}] (RV order: PTS REB AST STL BLK 3PM FG%), leadersPartial,
     stats: {perGame:[{key, label, text}], groups:[{key, label, rows:[{key, label, text, rankText, rank, tied}]}],
             ratings: null or {offenseText, defenseText, netText, paceText, basis, ranks: null}, rankBasis, ofText},
     splits: [{key, label, text}], injuries: [{player, statusText, detail, comment, returnText, ppgText}] (most serious first),
     news, sections, updatedText, empty, error, missing
   } */
import { memo, gameRow, teamOf, playerOf, whenOf, basketballDay, statText, heightText, weightText, positionWord, injuryWord, injurySeverity, dateOnly, clean, isNum, href, ordinal, rankText, recordText, oneDec, signed } from './util.js';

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
      ptsValue: isNum(s.pts) ? s.pts : null,
    };
  }).sort((a, b) => jerseyNum(a) - jerseyNum(b) || String(a.player.last).localeCompare(String(b.player.last)));
  if (roster.some((r) => !r.player.photo)) missing.rosterPhotos = 'Some players have no ESPN picture (college and WNBA newcomers); draw initials.';

  const leaders = (t.leaders || []).map((l) => ({ key: l.key, label: l.label, player: playerOf(l.player, lk), valueText: l.text || statText(l.value, l.unit), unit: l.unit || 'num' }));

  const st = t.stats;
  const stats = {
    perGame: (t.teamStats || []).map((s) => ({ key: s.key, label: s.label, text: s.text || statText(s.value, s.unit) })),
    groups: st ? (st.groups || []).map((g) => ({ key: g.key, label: g.label, rows: (g.rows || []).map((r) => ({ key: r.key, label: r.label, text: r.text || statText(r.value, r.unit), rank: r.rank, rankText: r.rankText ? (r.tied ? 'Tied ' + r.rankText : r.rankText) : null, tied: !!r.tied })) })) : [],
    ratings: st && st.ratings ? { offenseText: oneDec(st.ratings.offense), defenseText: oneDec(st.ratings.defense), netText: signed(st.ratings.net), paceText: oneDec(st.ratings.pace), basis: st.ratings.basis || null, ranks: null } : null,
    rankBasis: st ? st.rankBasis || null : null, ofText: st && isNum(st.of) ? 'of ' + st.of : null,
  };
  missing.ratingRanks = 'League ranks for offensive and defensive rating: ESPN sends none and the old ratings file is not published (parity X).';
  if (!st) missing.stats = 'ESPN team statistics with league ranks were not available for this team.';

  const injuries = (t.injuries || []).map((r) => ({
    player: playerOf(r.player, lk), statusText: injuryWord(r.status), severity: injurySeverity(r.status), detail: clean(r.detail), comment: clean(r.comment),
    reportedText: r.date ? dateOnly(r.date, ref) : null, returnText: r.returnDate ? 'Back ' + dateOnly(r.returnDate, ref) : null,
    ppg: isNum(r.pointsPerGame) ? r.pointsPerGame : null, ppgText: isNum(r.pointsPerGame) ? oneDec(r.pointsPerGame) + ' PPG' : null,
  })).sort((a, b) => b.severity - a.severity || (b.ppg || 0) - (a.ppg || 0));
  if (lk === 'ncaam' || lk === 'ncaaw') missing.injuries = 'ESPN has no college injury report (parity X).';

  return {
    id: t.id, league: lk, href: href.team(lk, t.id),
    header, record, standing, live, next, last, schedule, scheduleNextIndex: nextIdx, form,
    roster, rosterNote: clean(t.rosterNote), leaders, leadersPartial: !!t.leadersPartial, stats,
    splits: (t.splits || []).map((s) => ({ key: s.key, label: s.label, text: s.text || recordText(s) })),
    injuries,
    news: (t.news || []).map((n) => ({ id: n.id, headline: clean(n.headline), description: clean(n.description), image: n.image || null, dayText: n.published ? dateOnly(n.published, ref) : null })).filter((n) => n.headline),
    sections: (t.sections || []).map((s) => ({ key: s.key, label: s.label, available: !!s.available })),
    updatedText: t.updatedAt ? t.updatedAt.text : null, empty: !!t.empty, error: t.error || null, missing,
  };
}

export const team = memo(teamModel);
export { whenOf };
