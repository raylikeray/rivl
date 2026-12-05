/* RIVL next: search. RV.search(query), moved out of vm.js so it can grow on its own. Load after vm.js:
     <script src="vm.js"></script>
     <script src="search.js"></script>
   The answer shape is documented in next/SEARCH.md. */
(function (root) {
'use strict';
const HW = root.HW, RV = root.RV;
if (!HW || !RV || !RV._util) throw new Error('RV.search: load next/vm.js before next/search.js');
const U = RV._util, LEAGUES = HW.LEAGUES, ORDER = HW.ORDER;
const { teamModel, teamByAbbr, hubPlayer, hasTeam, hasPlayer, pickGames, lastBlock, stamp, str, num, finish, fail, fxGet, emptyOf, baseCtx, dataFile, soft, realToday, LEAGUE_LABEL } = U;
U.EMPTY.search = () => ({ query: null, text: null, gender: null, kind: 'none', best: null, pair: null, whichOne: [], teams: [], moreTeams: 0, players: [] });

/* ---------- search ----------
   The rules are the live app's (js/ask.js, v516), ported here because that file builds HTML and needs the app's views.
   Gender words ("women", "wbb", "lady", "men", "mbb", a trailing "w" or "m") are taken out of the words and name the
   programme. A school's two teams are one answer (paired by school). Teams are ranked by how exactly the words name
   them: a pro team by its own nickname or letters, then a whole name ("South Carolina" before South Carolina State),
   then the start of a name, then words inside one. Ties go to a followed team, then a pro team, then the shorter
   name, then the alphabet. When the first is not clearly ahead the person chooses (`whichOne`). */
const SQ = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const S_GWORD = { women: 'w', womens: 'w', woman: 'w', wbb: 'w', lady: 'w', ladies: 'w', girls: 'w', men: 'm', mens: 'm', mbb: 'm' };
const S_TEAMNICK = { mavs: 'mavericks', cavs: 'cavaliers', sixers: '76ers', dubs: 'warriors', wolves: 'timberwolves', blazers: 'trail blazers', okc: 'thunder', nola: 'pelicans', celts: 'celtics' };
const S_MASCOT = { vols: 'volunteers', heels: 'tar heels', horns: 'longhorns', cocks: 'gamecocks', canes: 'hurricanes', dawgs: 'bulldogs', cats: 'wildcats' };
const S_CITY = { la: 'los angeles', ny: 'new york', nyc: 'new york' };
function searchSplit(q) {
  const all = SQ(q).split(' ').filter(Boolean), toks = []; let g = null, softG = null;
  if (all.length < 2) return { toks: all, g: null };
  all.forEach((t, i) => { if (S_GWORD[t]) g = g || S_GWORD[t]; else if (t === 'w' || t === 'm') softG = softG || t; else if (i === all.length - 1 && /^wo(m|me)?$/.test(t)) softG = softG || 'w'; else if (t.length === 1 && !/\d/.test(t)) { /* a stray letter is nothing */ } else toks.push(t); });
  return toks.length ? { toks, g: g || softG } : { toks: all, g: null };
}
function searchIndex(ctx) {
  const ents = [];
  ORDER.forEach(lk => { const li = ctx.idx[lk]; if (!li) return; const pro = !/^ncaa/.test(lk);
    Object.values(li.byId).forEach(t => { if (!t || !t.name) return; const nl = SQ(t.loc), nn = SQ(t.name), ns = SQ(t.short), al = new Set([nn, ns, SQ(t.abbr), nl].filter(Boolean));
      const masc = nl && nn.startsWith(nl + ' ') ? nn.slice(nl.length + 1) : (pro ? ns : '');
      if (masc) { al.add(masc); const bare = masc.replace(/^lady /, ''); al.add(bare); Object.keys(S_MASCOT).forEach(k => { if (S_MASCOT[k] === bare) al.add(k); }); }
      Object.keys(S_TEAMNICK).forEach(k => { if (S_TEAMNICK[k] === ns || S_TEAMNICK[k] === masc) al.add(k); });
      if (pro) Object.keys(S_CITY).forEach(k => { if (nl === S_CITY[k]) al.add(k); if (nl === k) al.add(S_CITY[k]); });
      ents.push({ lk, id: String(t.id), t, pro, al: [...al], city: pro ? (S_CITY[nl] || nl) : '' }); }); });
  /* a school's two teams are paired by the school (the feed gives both the same id), never by the name alone */
  const col = ents.filter(e => !e.pro), same = (a, b, k) => SQ(a.t[k]) && SQ(a.t[k]) === SQ(b.t[k]);
  col.filter(e => e.lk === 'ncaam').forEach(m => { const w = col.find(x => x.lk === 'ncaaw' && !x.twin && x.id === m.id && (same(m, x, 'loc') || same(m, x, 'short') || same(m, x, 'abbr'))) || col.find(x => x.lk === 'ncaaw' && !x.twin && same(m, x, 'loc') && same(m, x, 'abbr')); if (w) { m.twin = w; w.twin = m; } });
  ents.forEach(e => { e.sk = e.twin ? 'c:' + (e.lk === 'ncaam' ? e : e.twin).id : e.lk + ':' + e.id; });
  return { ents, cities: new Set([...Object.keys(S_CITY), ...ents.filter(e => e.city).map(e => e.city)]) };
}
/* 4 a pro team by its own name or letters, 3 a whole name, 2 the start of a name, 1 every word found, 0 no match */
function searchTier(e, word, toks, city) {
  let tier = 0, len = 99; const words = []; e.al.forEach(a => a.split(' ').forEach(x => words.push(x)));
  e.al.forEach(a => { let t = 0; if (a === word) t = e.pro && !city ? 4 : 3; else if (a.startsWith(word + ' ') || (word.length >= 3 && a.startsWith(word))) t = 2; if (t > tier || (t === tier && t && a.split(' ').length < len)) { tier = t; len = a.split(' ').length; } });
  if (!tier && toks.length && toks.every((t, i) => e.al.includes(t) || words.includes(t) || (i === toks.length - 1 && t.length >= 3 && words.some(x => x.startsWith(t))))) { tier = 1; len = Math.min(...e.al.filter(a => toks.some(t => a.split(' ').some(x => x.startsWith(t)))).map(a => a.split(' ').length), 99); }
  return { tier, len };
}
const shapeSearch = function (query, x) {
  const ctx = x.ctx, text = SQ(query), sp = searchSplit(query), word = sp.toks.join(' '), g = sp.g;
  const base = { query: str(String(query == null ? '' : query).trim()), text: str(text), gender: g === 'w' ? 'Women' : g === 'm' ? 'Men' : null, kind: 'none', best: null, pair: null, whichOne: [], teams: [], moreTeams: 0, players: [] };
  if (text.length < 2) return Object.assign(base, { empty: true, error: null, updatedAt: stamp(null, null) });
  const ix = searchIndex(ctx), fol = e => hasTeam(ctx, e.lk, e.id), U = {};
  ix.ents.forEach(e => { if (g && e.pro && e.lk !== (g === 'w' ? 'wnba' : 'nba')) return; const m = searchTier(e, word, sp.toks, ix.cities.has(word)); if (!m.tier) return;
    const u = U[e.sk] = U[e.sk] || { e, tier: 0, len: 99, fol: false, pro: e.pro }; if (m.tier > u.tier || (m.tier === u.tier && m.len < u.len)) { u.tier = m.tier; u.len = m.len; } if (fol(e) || (e.twin && fol(e.twin))) u.fol = true; });
  const us = Object.values(U).sort((a, b) => b.tier - a.tier || (b.fol - a.fol) || (b.pro - a.pro) || (a.pro && b.pro ? (a.e.lk === 'nba' ? 0 : 1) - (b.e.lk === 'nba' ? 0 : 1) : 0) || a.len - b.len || String(a.e.t.loc || a.e.t.name).localeCompare(String(b.e.t.loc || b.e.t.name)));
  const clear = !us.length ? null : us.length < 2 ? 'one' : us[0].tier > us[1].tier ? 'tier' : us[0].fol && !us[1].fol ? 'follow' : null;
  /* which of a school's two teams leads: the one the words name; else the one followed (when only one is); else the
     women, always, so the order never changes from one search to the next */
  const order = e => { if (e.pro || !e.twin) return [e]; const w = e.lk === 'ncaaw' ? e : e.twin, m = w.twin; if (g) return g === 'w' ? [w, m] : [m, w]; return fol(m) && !fol(w) ? [m, w] : [w, m]; };
  const tile = e => ({ team: teamModel(LEAGUES[e.lk], e.t, ctx), record: null, rank: null, state: null, live: null, next: null, last: null });
  const unit = (u, onlyNamed) => { const es = order(u.e), shown = onlyNamed && g ? es.slice(0, 1) : es; return { school: str(u.e.pro ? u.e.t.name : (u.e.t.loc || u.e.t.short || u.e.t.name)), college: !u.e.pro, matched: u.tier >= 3 ? 'exact' : u.tier === 2 ? 'start' : 'words', teams: shown.map(tile), other: onlyNamed && g && es[1] ? tile(es[1]) : null }; };
  const out = Object.assign(base, {});
  if (clear) { out.best = unit(us[0], true); out.pair = out.best.teams.length === 2 ? out.best.teams : null; out.teams = us.slice(1, 9).map(u => unit(u, false)); out.moreTeams = Math.max(0, us.length - 9); out.kind = out.pair ? 'pair' : 'team'; }
  else if (us.length) { out.whichOne = us.slice(0, 8).map(u => unit(u, false)); out.moreTeams = Math.max(0, us.length - 8); out.kind = 'whichOne'; }
  /* players: every word starts a word of the name; a whole name first, then a whole last name, then a followed
     player, then the higher scorer */
  const ptoks = text.split(' ').filter(Boolean), ps = [];
  ORDER.forEach(lk => (((x.hub && x.hub.leagues && x.hub.leagues[lk]) || {}).players || []).forEach(p => { const n = SQ(p.n), ws = n.split(' '); if (!ptoks.every((t, i) => ws.includes(t) || ((i === ptoks.length - 1 || t.length >= 3) && ws.some(w => w.startsWith(t))))) return;
    ps.push({ p, lk, score: n === text ? 3 : ws[ws.length - 1] === text || ws.slice(1).join(' ') === text ? 2 : 1, fol: hasPlayer(ctx, lk, String(p.id)) }); }));
  ps.sort((a, b) => b.score - a.score || (b.fol - a.fol) || ((b.p.s || {}).pts || 0) - ((a.p.s || {}).pts || 0));
  out.players = ps.slice(0, 8).map(h => { const L = LEAGUES[h.lk], s = h.p.s || {}; return { player: hubPlayer(L, h.p, ctx), team: teamByAbbr(L, h.p.team, ctx, h.p.teamName), league: h.lk, leagueLabel: LEAGUE_LABEL[h.lk], matched: h.score === 3 ? 'exact' : h.score === 2 ? 'last' : 'words', line: s.gp ? { gp: num(s.gp), pts: num(s.pts), reb: num(s.reb), ast: num(s.ast) } : null }; });
  if (out.kind === 'none' && out.players.length) out.kind = 'player';
  /* a whole player name beats teams that only share a word with it */
  if (out.players[0] && out.players[0].matched === 'exact' && !(us[0] && us[0].tier >= 3)) out.kind = 'player';
  return Object.assign(out, { empty: out.kind === 'none', error: null, updatedAt: stamp(x.fetchedAt, 'team lists and data/leaders.json') });
};
/* a search tile's record and games, from the standings and the team's own schedule (so a game tomorrow is found) */
function fillTile(t, L, st, sched, board, ctx) {
  const id = t.team.id, r = st && st.byId && st.byId[id]; if (r) t.record = { text: `${r.w}-${r.l}`, wins: r.w, losses: r.l };
  if (!t.record && sched && sched.team && sched.team.recordSummary) t.record = { text: String(sched.team.recordSummary), wins: null, losses: null };
  if (!sched) return t;
  const evs = (sched.events || []).map(e => { try { return HW.parseEvent(e, L); } catch (err) { return null; } }).filter(Boolean).map(g => (board || []).find(b => b.id === g.id) || g);
  const pk = pickGames(evs.map(g => RV._shape.gameRow(L, g, ctx, null))); t.live = pk.live; t.next = pk.next; t.last = pk.last ? lastBlock(pk.last, id) : null; t.state = pk.live ? 'live' : pk.next ? 'upcoming' : 'idle';
  const mine = row => (row ? (row.home.id === id ? row.home : row.away) : null), side = mine(pk.live) || mine(pk.next) || mine(pk.last); if (side && side.rank) t.rank = side.rank;
  return t;
}

/* RV.search(query): teams first (best, or whichOne when the words fit several), then players. The leading school's
   tiles carry its record and its live, next and last game; the other tiles carry the record only. */
async function search(query) {
  await U.ready(); const key = SQ(query);
  if (RV.isFixtures() && root.RVFIX.vm.search && root.RVFIX.vm.search[key]) return fxGet('search', key);
  if (key.length < 2) return finish(Object.assign(emptyOf('search'), { query: str(String(query == null ? '' : query).trim()), text: str(key) }));
  try {
    const [ctx, hub] = await Promise.all([baseCtx(ORDER, { idxMs: 9000 }), dataFile('leaders.json')]);
    const out = shapeSearch(query, { ctx, hub, fetchedAt: Date.now() });
    if (RV.isFixtures() || out.empty) return finish(out);
    const lead = out.best ? out.best.teams.concat(out.best.other ? [out.best.other] : []) : [], rest = [...out.whichOne, ...out.teams].flatMap(u => u.teams);
    const lks = [...new Set([...lead, ...rest].map(t => t.team.league))], st = {}, sc = {}, bd = {};
    await Promise.all([...lks.map(async lk => { st[lk] = await soft(HW.standings(LEAGUES[lk]), 6000); }),
      ...lead.map(async t => { sc[t.team.league + t.team.id] = await soft(HW.jSoft(`${HW.API(LEAGUES[t.team.league])}/teams/${t.team.id}/schedule`, 300000), 7000); }),
      ...[...new Set(lead.map(t => t.team.league))].map(async lk => { bd[lk] = await soft(HW.scoreboard(LEAGUES[lk], realToday()), 6000, []); })]);
    lead.forEach(t => fillTile(t, LEAGUES[t.team.league], st[t.team.league], sc[t.team.league + t.team.id], bd[t.team.league], ctx));
    rest.forEach(t => fillTile(t, LEAGUES[t.team.league], st[t.team.league], null, null, ctx));
    return finish(out);
  } catch (e) { return fail('search', { query: str(query) }, e); }
}

const REQUIRED = RV.required, under = (p, list) => list.map(x => p + '.' + x);
REQUIRED.search = [...U.COMMON_REQUIRED, 'query', 'gender', 'kind!', 'best', 'pair', ...under('pair[]', U.TILE_REQUIRED), 'whichOne!', 'whichOne[].school!', 'whichOne[].teams!', ...under('whichOne[].teams[]', U.TILE_REQUIRED), 'teams!', 'teams[].school!', ...under('teams[].teams[]', U.TILE_REQUIRED), 'moreTeams!', 'players!', 'players[].player.id!', 'players[].player.name.full!', 'players[].player.photo', 'players[].player.photoGuessed!', 'players[].team', 'players[].league!', 'players[].line'];
RV.search = search;
})(typeof window !== 'undefined' ? window : globalThis);
