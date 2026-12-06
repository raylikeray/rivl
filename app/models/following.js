/* Following tab model (round 4). Everything personal in one place, in this order:
   My teams, My players, Coming up, Stories, Injuries, and the Edit list.

   following(input, opts) ->
     {empty, counts: {teams, players},
      teams:   [{key ('nba:13'), kind ('team' | 'club'), team, recordText, state ('live' | 'next' | 'last' | 'idle'),
                 game (row or null: the live or next game), gameId (the game the line is about, for Hide scores),
                 href, lineLeft ("MEM", "Sun vs PHX", "at DET"), lineRight ("68 - 83", "2:30 PM", "W 117-103"), label}]
               in follow order (the order Edit keeps)
      players: [{key, player, team, league, sub ("Trail Blazers, F"), numberText ("8" or null), live, state
                 ('live' | 'last' | 'next' | 'idle'), line ("20 PTS 8 REB 4 AST"), lineWhen ("Thu, Dec 3" or null),
                 gameId, href}]  in follow order
      comingUp: [{key (ymd), label ("Today", "Tue, Dec 8"), games: [row]}]  the next game of each followed team, by date
      stories: [{id, headline, image, team, tagText ("Trail Blazers"), whenText, href}]  stories that tag a followed team
               or player, newest first (models/news.js forYouFeed, its followed part only)
      injuries: [{key, player, team, detail, statusText, severe, returnText ("Back Dec 8" or null), href}] or null when
               the injury report has not loaded; followed teams only
      edit:    {teams: [{key, kind, league, id, name, sub, team, remove}], players: [{key, league, id, name, sub,
               player, remove}]}  what the Edit sheet lists; `remove` is {kind, league, id} for core/follows.js
      missing}
   input: {today: RV.today() (all leagues), follows: RV.follows.all(), news: a models/news.js news() model or null,
           injuries: RV.injuries() or null, clubs: RV.unrivaled().clubs or null}
   opts:  {now (ms, for tests), league ('all' or a pill league: every section holds that league only)}
   Round 5 adds: pills [{key, label}] (All plus each league with a follow, in the Games order; empty when the follows
   sit in one league), league (the pill in force; a league with no follows falls back to 'all'), and on each Coming up
   day: title ("Today · Sun, Dec 6") and leagues [{league, label, games}] in the Games order. Unrivaled clubs and
   players count under WNBA (there is no Unrivaled pill).
   Pure: same input, same output. Hide scores is the screen's business (core/spoiler.js); every line names its game. */
import { basketballDay, gameRow, teamOf, playerOf, recordText, whenOf, dayOf, statText, injuryWord, injurySeverity, clean, href, LEAGUE_LABEL, LEAGUE_ORDER, PILL_LABEL, leagueRank } from './util.js';
import { forYouFeed } from './news.js';

const key = (lk, id) => lk + ':' + id;
/* Unrivaled sits under WNBA: there is no Unrivaled pill */
const bucket = (lk) => (lk === 'unrivaled' ? 'wnba' : lk);
const oppOf = (row, id) => (row.home && String(row.home.id) === String(id) ? row.away : row.home);
const isHome = (row, id) => !!(row.home && String(row.home.id) === String(id));
const side = (row, id) => (isHome(row, id) ? row.home : row.away);
const vs = (home, opp) => (opp ? (home ? 'vs ' : 'at ') + (opp.abbr || opp.short || opp.name) : null);
/* the day a line is about, short: nothing for today, "Sun" inside the coming week, else "Dec 13" */
function dayWord(start, ref) {
  if (!start || !start.ymd) return null;
  if (start.relative === 'Today') return null;
  if (start.relative) return start.relative;
  const days = Math.round((Date.parse(start.ymd + 'T12:00:00Z') - Date.parse(ref + 'T12:00:00Z')) / 864e5);
  return days > 0 && days < 7 ? start.weekday : start.short;
}

function teamTile(m, ref) {
  const team = teamOf(m.team); if (!team || !team.id) return null;
  const base = { key: key(team.league, team.id), kind: 'team', team, recordText: recordText(m.record), href: team.href };
  const live = m.live ? gameRow(m.live, ref) : null;
  if (live && live.isLive) {
    const me = side(live, team.id), opp = oppOf(live, team.id);
    return Object.assign(base, { state: 'live', game: live, gameId: live.id, href: live.href, lineLeft: opp ? opp.abbr || opp.short : null,
      lineRight: me && opp && me.score != null ? me.score + ' - ' + opp.score : live.statusText, label: `${team.name}, live` });
  }
  const next = m.next ? gameRow(m.next, ref) : null;
  if (next && next.isPre) {
    const opp = oppOf(next, team.id);
    return Object.assign(base, { state: 'next', game: next, gameId: next.id, href: next.href,
      lineLeft: [dayWord(next.start, ref), vs(isHome(next, team.id), opp)].filter(Boolean).join(' '),
      lineRight: next.start && next.start.time ? next.start.time : 'TBD', label: `${team.name}, next game ${next.start ? next.start.text : ''}`.trim() });
  }
  const last = m.last && m.last.game ? m.last : null;
  if (last) {
    const row = gameRow(last.game, ref); const opp = teamOf(last.opponent, team.league) || (row ? oppOf(row, team.id) : null);
    return Object.assign(base, { state: 'last', game: null, gameId: row ? row.id : null, href: row ? row.href : team.href,
      lineLeft: vs(row ? isHome(row, team.id) : false, opp), lineRight: clean(last.text), label: `${team.name}, last game` });
  }
  return Object.assign(base, { state: 'idle', game: null, gameId: null, lineLeft: 'No game scheduled', lineRight: null, label: team.name });
}

function lineOf(l) {
  if (!l) return null;
  const parts = [['pts', 'PTS'], ['reb', 'REB'], ['ast', 'AST']].filter(([k]) => l[k] != null).map(([k, lab]) => statText(l[k], 'num') + ' ' + lab);
  return parts.length ? parts.join(' ') : null;
}
function playerCard(mp, ref) {
  const player = playerOf(mp.player, mp.league); if (!player || !player.id) return null;
  const team = teamOf(mp.team, mp.league);
  const base = { key: key(mp.league, player.id), player, team, league: mp.league, href: player.href,
    sub: [team ? team.short || team.name : null, player.position].filter(Boolean).join(', ') || LEAGUE_LABEL[mp.league] || null,
    numberText: player.number ? player.number.replace('#', '') : null, live: false, lineWhen: null, gameId: null };
  if (mp.state === 'live' && mp.live && mp.live.game) {
    const row = gameRow(mp.live.game, ref);
    return Object.assign(base, { state: 'live', live: true, line: lineOf(mp.live.line) || (row ? row.statusText : 'Live'), gameId: row ? row.id : null, href: row ? row.href : player.href });
  }
  const last = mp.last && (mp.last.text || mp.last.line) ? mp.last : null;
  if (last) {
    const d = last.when ? (last.when.ymd && !last.when.iso ? dayOf(last.when.ymd, ref) : whenOf(last.when, ref)) : null;
    return Object.assign(base, { state: 'last', line: lineOf(last.line) || clean(last.text), lineWhen: d ? d.relative || d.weekday + ', ' + d.short : null,
      gameId: last.gameId || null, href: last.gameId ? href.game(mp.league, last.gameId) : player.href });
  }
  if (mp.next && mp.next.game) {
    const row = gameRow(mp.next.game, ref);
    if (row && row.start) {
      const opp = team ? oppOf(row, team.id) : null;
      return Object.assign(base, { state: 'next', line: [dayWord(row.start, ref), row.start.time, vs(team ? isHome(row, team.id) : false, opp)].filter(Boolean).join(' '), gameId: row.id });
    }
  }
  return Object.assign(base, { state: 'idle', line: 'No games yet' });
}

function followingModel(input, opts) {
  input = input || {}; opts = opts || {};
  const ref = basketballDay(opts.now); const t = input.today || null; const f = input.follows || { teams: [], players: [], clubs: [] };
  const missing = {
    standing: 'A team tile shows the record only: the conference place ("4th West") is not in RV.today(); it is on the team page.',
    jersey: 'RV.today() sends no jersey number for followed players, so the ghost number shows only when a number is known.',
    nextGames: 'Coming up lists the next game of each followed team (RV.today().myTeams[].next); later games are on the team page.',
  };
  const order = {}; (f.teams || []).forEach((x, i) => { order[key(x.league, x.id)] = i; });
  const porder = {}; (f.players || []).forEach((p, i) => { porder[key(p.league || p.lk, p.id)] = i; });
  const rank = (o, k) => (k in o ? o[k] : 1e6);

  const teams = ((t && t.myTeams) || []).map((m) => teamTile(m, ref)).filter(Boolean).sort((a, b) => rank(order, a.key) - rank(order, b.key));
  const clubIdx = {}; (input.clubs || []).forEach((c) => { if (c && c.team) clubIdx[c.team.name] = c; });
  (f.clubs || []).forEach((name) => {
    const c = clubIdx[name]; const team = c ? teamOf(c.team, 'unrivaled') : { id: null, league: 'unrivaled', name, short: name, abbr: null, logo: null, color: null, href: href.unrivaled() };
    teams.push({ key: 'club:' + name, kind: 'club', team, recordText: c ? recordText(c.record) : null, state: 'idle', game: null, gameId: null, href: team.href || href.unrivaled(), lineLeft: 'Unrivaled', lineRight: null, label: name });
  });
  const players = ((t && t.myPlayers) || []).map((mp) => playerCard(mp, ref)).filter(Boolean).sort((a, b) => rank(porder, a.key) - rank(porder, b.key));

  /* coming up: each followed team's next game, once, soonest first, under its day */
  const seen = new Set(); const rows = [];
  teams.forEach((x) => { if (x.state === 'next' && x.game && !seen.has(x.game.id)) { seen.add(x.game.id); rows.push(x.game); } });
  ((t && t.myTeams) || []).forEach((m) => { if (m.live && m.next) { const r = gameRow(m.next, ref); if (r && r.isPre && !seen.has(r.id)) { seen.add(r.id); rows.push(r); } } });
  rows.sort((a, b) => a.sortMs - b.sortMs || leagueRank(a.league) - leagueRank(b.league));
  let comingUp = [];
  const groupDays = (list) => { const out = []; list.forEach((r) => {
    const ymd = r.start ? r.start.ymd : 'tbd'; let g = out.find((x) => x.key === ymd);
    if (!g) {
      const st = r.start; const full = st && st.weekday && st.short ? st.weekday + ', ' + st.short : null;
      g = { key: ymd, label: st ? st.day : 'Date to be set', title: st ? (st.relative && full ? st.relative + ' \u00b7 ' + full : full || st.day) : 'Date to be set', games: [], leagues: [] };
      out.push(g);
    }
    g.games.push(r);
    let L = g.leagues.find((x) => x.league === r.league);
    if (!L) { L = { league: r.league, label: LEAGUE_LABEL[r.league] || r.league, games: [] }; g.leagues.push(L); g.leagues.sort((a, b) => leagueRank(a.league) - leagueRank(b.league)); }
    L.games.push(r);
  }); return out; };

  /* stories that tag a followed team or player */
  let stories = [];
  if (input.news && input.news.latest) {
    const fy = forYouFeed(input.news, { now: opts.now });
    stories = fy.items.slice(0, fy.mineCount).map((a) => {
      const tag = a.tags.find((x) => x.followed && x.kind === 'team') || a.tags.find((x) => x.followed) || null;
      /* the story's own team (models/news.js subjectOf), never the first team ESPN tags */
      const tm = a.subject ? (a.subject.team && a.subject.team.logo ? a.subject.team : null) : ((a.teams || []).find((x) => x.logo) || a.tags.find((x) => x.kind === 'team' && x.logo) || null);
      return { id: a.id, league: a.league || (tag && tag.league) || null, headline: a.headline, image: a.image ? a.image.url : null, team: tm, tagText: tag ? tag.label : a.leagueLabel || null, whenText: a.publishedText, href: a.href };
    });
  } else missing.stories = 'Stories need the news model (models/news.js) as input.news.';

  /* who is out on followed teams */
  let injuries = null;
  if (input.injuries && Array.isArray(input.injuries.rows)) {
    injuries = input.injuries.rows.filter((r) => r.team && r.team.followed && r.player).map((r) => {
      const player = playerOf(r.player, r.league); const team = teamOf(r.team, r.league); const sev = injurySeverity(r.status);
      const ret = r.returnDate && r.returnDate.ymd && r.returnDate.ymd >= ref ? dayOf(r.returnDate.ymd, ref) : null;
      return { key: key(r.league, player.id), player, team, detail: clean(r.detail), statusText: injuryWord(r.statusWord || r.status), severity: sev, severe: sev >= 4 || /^out/i.test(r.status || ''),
        returnText: ret ? 'Back ' + (ret.relative ? ret.relative.toLowerCase() : ret.short) : null, href: player.href };
    }).sort((a, b) => rank(order, key(a.team.league, a.team.id)) - rank(order, key(b.team.league, b.team.id)) || b.severity - a.severity || String(a.player.name).localeCompare(String(b.player.name)));
  } else missing.injuries = 'Injuries need RV.injuries() as input.injuries (college teams file no report).';

  /* the Edit list: every follow, named from the answers at hand, else from what the follow stored */
  const tIdx = {}; teams.forEach((x) => { tIdx[x.key] = x; });
  const pIdx = {}; players.forEach((x) => { pIdx[x.key] = x; });
  const edit = {
    teams: [
      ...(f.teams || []).map((x) => { const k = key(x.league, x.id); const tile = tIdx[k];
        return { key: k, kind: 'team', league: x.league, id: String(x.id), name: tile ? tile.team.name : (LEAGUE_LABEL[x.league] || 'Team') + ' team', sub: LEAGUE_LABEL[x.league] || null, team: tile ? tile.team : null, remove: { kind: 'team', league: x.league, id: String(x.id) } }; }),
      ...(f.clubs || []).map((name) => ({ key: 'club:' + name, kind: 'club', league: 'unrivaled', id: name, name, sub: 'Unrivaled', team: tIdx['club:' + name] ? tIdx['club:' + name].team : null, remove: { kind: 'club', league: 'unrivaled', id: name } })),
    ],
    players: (f.players || []).map((p) => { const lk = p.league || p.lk; const k = key(lk, p.id); const card = pIdx[k];
      return { key: k, league: lk, id: String(p.id), name: card ? card.player.name : p.name || 'Player', sub: card ? card.sub : LEAGUE_LABEL[lk] || null,
        player: card ? card.player : { name: p.name || '', photo: p.photo || p.img || null }, remove: { kind: 'player', league: lk, id: String(p.id) } }; }),
  };
  const nTeams = edit.teams.length, nPlayers = edit.players.length;
  /* the league pills: All plus each league with a follow; Unrivaled counts under WNBA. One league only: no row. */
  const has = new Set([...edit.teams, ...edit.players].map((x) => bucket(x.league)));
  const leagues = LEAGUE_ORDER.filter((lk) => lk !== 'unrivaled' && has.has(lk));
  const pills = leagues.length > 1 ? ['all', ...leagues].map((k) => ({ key: k, label: PILL_LABEL[k] })) : [];
  const league = opts.league && opts.league !== 'all' && pills.some((x) => x.key === opts.league) ? opts.league : 'all';
  const inL = (lk) => league === 'all' || bucket(lk) === league;
  const fTeams = teams.filter((x) => inL(x.team.league)), fPlayers = players.filter((x) => inL(x.league));
  comingUp = groupDays(rows.filter((r) => inL(r.league)));
  return { empty: !nTeams && !nPlayers, league, pills, counts: { teams: league === 'all' ? nTeams : edit.teams.filter((x) => inL(x.league)).length, players: league === 'all' ? nPlayers : edit.players.filter((x) => inL(x.league)).length },
    teams: fTeams, players: fPlayers, comingUp, stories: stories.filter((x) => league === 'all' || (x.league && inL(x.league))),
    injuries: injuries ? injuries.filter((x) => inL(x.team.league)) : injuries, edit, missing };
}

export const following = followingModel;

/** moved(keys, key, by): the list with one key moved up (by -1) or down (by +1); the same list when it cannot move. */
export function moved(keys, k, by) {
  const i = keys.indexOf(k); const j = i + by;
  if (i < 0 || j < 0 || j >= keys.length) return keys.slice();
  const out = keys.slice(); out.splice(i, 1); out.splice(j, 0, k); return out;
}
