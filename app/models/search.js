/* Search screen model. Wraps RV.search(query) (next/search.js) into what the Search tab draws:

   search(answer, opts) ->
     {query, correctedText ("Showing Kiyoko Proctor"), card (the direct answer, or null), groups:[group], alternatives:
      [{label, query}], suggestions:[{label, query}] (when nothing was found), empty, error, errorText, missing}
   card: {kind, title, line, note, sourceText, href, data} (data: RV's answer for that kind, drawn by the kind's own
          component as SEARCH.md lists; the groups below already hold its teams, players, games, injuries and recruits)
   group: {key (teams | players | games | injuries | recruits | leagues), label, items}, in that order, empty groups left out
     teams items: {kind: 'school', school, sides:[side (Men), side (Women)], asked ('Men' | 'Women' | null)} for a school
                  with two programmes (side null when the school has no such team), else {kind: 'team', side}
                  side: {label ('Men' | 'Women' | null), team, recordText, rankText, href, stateText}
     players: {player, team, leagueLabel, lineText ("36.3 PPG"), href}   (a player with no photo: player.photo null, initials)
     games: game rows (util.gameRow), live first, then upcoming, then finals
     injuries: {player, team, statusText, statusKey, detail, returnText, href}
     recruits: {name, photo, rankText, classText, position, school, statusText, href}
     leagues: {key, label, href}

   recentSearches(list) -> {items:[{query, label}], clearable}  from the stored list (old app key hw:v5:xrecent, newest first)
   rememberSearch(list, query) -> the new list to store: trimmed, case-insensitive duplicates removed, newest first, at most 8 */
import { memo, gameRow, teamOf, playerOf, href, clean, recordText, rankText, oneDec, injuryWord, injurySeverity, byStage, basketballDay, LEAGUE_LABEL, leagueRank } from './util.js';

/** a `go` from search.js as an address in the app's grammar (see router.js) */
export function goHref(go) {
  if (!go) return null;
  switch (go.to) {
    case 'team': return href.team(go.league, go.id);
    case 'player': return href.player(go.league, go.id);
    case 'game': return href.game(go.league, go.id);
    case 'recruit': return go.slug ? href.recruit(go.gender, go.cls, go.slug) : null;
    case 'recruits': case 'standings': case 'leaders': return href.stats(go.league || null);
    case 'unrivaled': return go.club ? href.team('unrivaled', go.club) : href.unrivaled();
    case 'scores': return go.league ? '#today/' + go.league : '#today';
    default: return null;
  }
}
const LEAGUE_WORDS = [['nba', /^nba$/], ['wnba', /^wnba$/], ['ncaam', /^(men'?s college|ncaam|men'?s (college )?basketball|college basketball)$/], ['ncaaw', /^(women'?s college|ncaaw|women'?s (college )?basketball|wbb)$/], ['unrivaled', /^unrivaled$/]];

function side(tile) {
  if (!tile || !tile.team) return null;
  const t = teamOf(tile.team);
  const g = tile.live || tile.next; const row = g ? gameRow(g) : null;
  const rec = tile.record ? recordText(tile.record.text || tile.record) : null;
  return { label: t.gender, team: t, recordText: rec, rankText: rankText(tile.rank), emptyText: !rec && !row ? 'No record yet' : null,   // minor 17: never a bare card
    href: goHref(tile.go) || t.href, stateText: row ? (row.isLive ? row.statusText : row.dayText + (row.timeText && row.start && row.start.time ? ', ' + row.timeText : '')) : null };
}
/** a school's two programmes side by side, always Men then Women, so the layout never swaps */
function schoolItem(school, tiles, named) {
  const sides = tiles.map(side).filter(Boolean);
  const college = sides.some((s) => s.label === 'Men' || s.label === 'Women');
  if (!college) return sides.map((s) => ({ kind: 'team', side: s }));
  const men = sides.find((s) => s.label === 'Men') || null, women = sides.find((s) => s.label === 'Women') || null;
  return [{ kind: 'school', school, sides: [men, women], asked: named != null && tiles[named] && tiles[named].team ? tiles[named].team.gender || null : null }];
}
function injuryItem(p) {
  const pl = playerOf(p.player, p.player && p.player.league); const t = teamOf(p.team);
  return { player: pl, team: t, statusText: p.status || injuryWord(p.statusKey), statusKey: p.statusKey || null, severity: p.severity != null ? p.severity : injurySeverity(p.status), detail: clean(p.detail), returnText: clean(p.returnText), href: goHref(p.go) || (pl && pl.href) };
}
function recruitItem(r) {
  if (!r) return null; const nm = r.name && r.name.full ? r.name.full : r.name;
  return { name: nm, photo: r.photo || null, initials: (r.name && r.name.initials) || null, rankText: r.rank ? 'No. ' + r.rank : null, classText: [r.genderLabel, r.cls].filter(Boolean).join(' ') || null,
    position: r.position || null, school: r.school || null, statusText: r.committed && r.committedTo ? 'Committed to ' + r.committedTo.name : r.status || null, href: r.slug && r.gender && r.cls ? href.recruit(r.gender, r.cls, r.slug) : null };
}

function searchModel(res, opts) {
  opts = opts || {}; const ref = basketballDay(opts.now); const missing = {};
  const out = { query: null, correctedText: null, card: null, groups: [], alternatives: [], suggestions: [], empty: true, error: null, errorText: null, missing };
  if (!res) return out;
  out.query = res.query || null;
  if (res.error && res.error.code === 'error') { out.error = res.error; out.errorText = 'Search did not load'; return out; }
  const A = res.answer; const kind = res.kind || (A && A.kind) || 'none';
  out.correctedText = res.corrected && res.corrected.name ? 'Showing ' + res.corrected.name : null;
  out.alternatives = (res.alternatives || []).map((a) => ({ label: a.label, query: a.query }));

  const teams = [], players = [], games = new Map(), injuries = [], recruits = [], leagues = [];
  const addGame = (g) => { if (g && g.id && !games.has(g.league + g.id)) { const r = gameRow(g, ref); if (r) games.set(g.league + g.id, r); } };
  const teamKeys = new Set(); const addTeams = (items) => items.forEach((it) => { const k = it.kind === 'school' ? 's:' + it.school : 't:' + it.side.team.league + it.side.team.id; if (!teamKeys.has(k)) { teamKeys.add(k); teams.push(it); } });
  const playerKeys = new Set(); const addPlayer = (p, t, lk, line) => { if (!p || playerKeys.has(lk + p.id)) return; playerKeys.add(lk + p.id); const pl = playerOf(p, lk); const tm = teamOf(t, lk); players.push({ player: pl, team: tm, leagueLabel: LEAGUE_LABEL[lk] || null, lineText: line && line.pts != null ? oneDec(line.pts) + ' PPG' : null, href: pl.href }); };
  const tileGames = (tile) => { if (!tile) return; addGame(tile.live); addGame(tile.next); if (tile.last) addGame(tile.last.game); };

  if (A) {
    out.card = kind === 'none' ? null : { kind, title: clean(A.title), line: clean(A.line), note: clean(A.note), sourceText: A.source ? 'From ' + A.source : null, href: goHref(A.go), data: A };
    switch (kind) {
      case 'pair': addTeams(schoolItem(A.school, A.tiles || [], A.named)); (A.tiles || []).forEach(tileGames); break;
      case 'whichOne': (A.options || []).forEach((o) => { addTeams(schoolItem(o.school, o.teams || [], null)); }); break;
      case 'team': addTeams(schoolItem(A.team && A.team.short, [A.tile || { team: A.team, record: A.record, rank: A.rank, go: A.go }], null)); addGame(A.live); addGame(A.next); if (A.last) addGame(A.last.game);
        (A.topScorers || []).forEach((s) => addPlayer(s.player, A.team, A.team.league, { pts: s.value })); (A.injuries || []).forEach((p) => injuries.push(injuryItem(p))); break;
      case 'player': addPlayer(A.player, A.team, A.league, (A.stats || []).reduce((o, s) => Object.assign(o, { [s.key]: s.value }), {})); addGame(A.next); break;
      case 'players': (A.rows || []).forEach((r) => addPlayer(r.player, r.team, r.league, r.line)); break;
      case 'injuries': (A.reports || []).forEach((rep) => (rep.players || []).forEach((p) => injuries.push(injuryItem(p)))); break;
      case 'injury': addPlayer(A.player, A.team, A.player && A.player.league, null); if (A.injury) injuries.push(injuryItem(A.injury)); addGame(A.next); break;
      case 'schedule': (A.games || []).forEach((g) => addGame(g.game)); if (A.last) addGame(A.last.game || A.last); break;
      case 'nextGame': case 'score': case 'channel': case 'playerGame': case 'whatIf': addGame(A.game); break;
      case 'slate': (A.mine || []).forEach(addGame); (A.leagues || []).forEach((l) => (l.games || []).forEach(addGame)); break;
      case 'recruit': recruits.push(recruitItem(A.recruit)); break;
      case 'recruits': (A.rows || []).forEach((r) => recruits.push(recruitItem(r))); break;
      case 'leaders': case 'standings': case 'rankings': if (A.league) leagues.push(A.league); break;
      case 'unrivaled': leagues.push('unrivaled'); break;
      case 'none': out.suggestions = (A.suggestions || []).map((s) => ({ label: s.label, query: s.query }));
        out.near = (A.near || []).map((n) => ({ label: n.label, sub: n.sub || null, href: goHref(n.go) })); break;
      default: break;
    }
  }
  /* the name matches RV lists beside the answer */
  if (res.pair && res.best && !teams.some((t) => t.kind === 'school')) addTeams(schoolItem(res.best.school, res.pair, null));
  (res.whichOne || []).forEach((o) => addTeams(schoolItem(o.school, o.teams || [], null)));
  (res.teams || []).forEach((o) => { if (o && o.teams) addTeams(schoolItem(o.school, o.teams, null)); else if (o && o.team) addTeams(schoolItem(o.team.short, [o], null)); });
  if (kind === 'player' || kind === 'players' || kind === 'none') (res.players || []).forEach((p) => addPlayer(p.player, p.team, p.league, p.line));
  const q = String(res.text || res.query || '').trim().toLowerCase();
  LEAGUE_WORDS.forEach(([lk, re]) => { if (re.test(q) && !leagues.includes(lk)) leagues.push(lk); });

  const gameList = [...games.values()].sort(byStage);
  const G = [
    ['teams', 'Teams', teams], ['players', 'Players', players], ['games', 'Games', gameList],
    ['injuries', 'Injuries', injuries.sort((a, b) => b.severity - a.severity)], ['recruits', 'Recruits', recruits.filter(Boolean)],
    ['leagues', 'Leagues', leagues.sort((a, b) => leagueRank(a) - leagueRank(b)).map((lk) => ({ key: lk, label: LEAGUE_LABEL[lk], href: lk === 'unrivaled' ? href.unrivaled() : '#league/' + lk }))],
  ];
  out.groups = G.filter(([, , items]) => items.length).map(([key, label, items]) => ({ key, label, items }));
  if (players.some((p) => !p.player.photo)) missing.photos = 'Some players have no ESPN picture (college and WNBA newcomers); draw initials.';
  if (teams.some((t) => t.kind === 'school' && t.sides.some((s) => !s))) missing.oneProgramme = 'This school has only one programme in the team lists; the other side is empty.';
  out.empty = !out.card && !out.groups.length;
  return out;
}

export const search = memo(searchModel);

export function recentSearches(list) {
  const items = (Array.isArray(list) ? list : []).map((q) => String(q || '').trim()).filter((q) => q.length >= 2).slice(0, 8).map((q) => ({ query: q, label: q }));
  return { items, clearable: items.length > 0 };
}
export function rememberSearch(list, query) {
  const q = String(query || '').trim(); const cur = Array.isArray(list) ? list : [];
  if (q.length < 2) return cur.slice(0, 8);
  return [q, ...cur.filter((x) => String(x).toLowerCase() !== q.toLowerCase())].slice(0, 8);
}

/** suggestions(follows, teams): what the empty Search offers to ask (minor 11): the first followed teams' games and win
    chance by name, then the night's questions. follows: RV.follows.all(); teams: {'<league>:<id>': team} for names. */
const ASK = [['Who plays tonight', 'who plays tonight'], ['Who won last night', 'who won last night'], ['Injuries', 'injuries'], ['NBA standings', 'nba standings'],
  ["Women's college poll", 'womens college rankings'], ["Men's college poll", 'mens college rankings'], ['Top recruits', 'top recruits 2027'], ['Unrivaled', 'unrivaled']];
export function suggestions(follows, teams) {
  const out = [];
  ((follows && follows.teams) || []).slice(0, 2).forEach((f) => { const t = teams && teams[f.league + ':' + f.id]; const n = t && (t.displayName || t.short || t.name); if (n) out.push({ label: n + ' chances tonight', query: n + ' chances tonight' }); });
  return out.concat(ASK.map(([label, query]) => ({ label, query })));
}

/** The chips over Search (round 4): All, Teams, Players, Games, Leagues. */
export const CHIPS = [{ key: 'all', label: 'All' }, { key: 'teams', label: 'Teams' }, { key: 'players', label: 'Players' }, { key: 'games', label: 'Games' }, { key: 'leagues', label: 'Leagues' }];
/** filterGroups(groups, chip) -> {groups, label}: every group under All (injuries and recruits too), else the one group
    the chip names. label: the chip's word, for "No players for ...". */
export function filterGroups(groups, chip) {
  const c = CHIPS.find((x) => x.key === chip) || CHIPS[0];
  const list = Array.isArray(groups) ? groups : [];
  return { groups: c.key === 'all' ? list : list.filter((g) => g.key === c.key), label: c.label };
}
