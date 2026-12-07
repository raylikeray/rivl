/* RIVL next: search. RV.search(query) reads what a person types (a name, a nickname, a misspelling or a question) and
   answers it with plain data. Nothing here builds HTML: every answer is a typed model that the screen draws.
   Load after vm.js:   <script src="vm.js"></script> <script src="search.js"></script>

   The logic is the live app's (js/ask.js and js/ask2.js, v516 with its review fixes): the same entity index, gender
   words, school pairing, "Which one?" rule, question shapes and answers, ported here without HTML and built on the RV
   view models, so a search answer carries the same team, player, game row and stat shapes as every other screen.

   RESULT   RV.search(query) ->
     {query, text, gender ("Women", "Men" or null), kind (the answer kind below), answer (the model for that kind, or
      null), corrected (null or {name}: the top match came from a spelling fix), alternatives:[{label, query}] (one tap
      asks again: "Men's instead", other leagues, sort orders), best, pair, whichOne, teams, moreTeams, players (the
      name matches, same shapes as before: draw `teams` under the answer as "Also" and `players` as more matches),
      empty, error, updatedAt}

   Every answer has {kind, title, line, note, source, go}. title is a short heading in words. line is the answer in
   one or two plain sentences (no markup). note is null or what is not available and why, in plain words. source names
   where the numbers come from. go says where a tap on the answer leads (below). Every tappable row also has a `go`.

   GO       {to: 'team', league, id} | {to: 'player', league, id} | {to: 'game', league, id} |
            {to: 'recruit', gender, cls, slug} | {to: 'recruits', gender, cls} | {to: 'standings', league, group} |
            {to: 'leaders', league, stat, rookies} | {to: 'unrivaled', club} | {to: 'scores', date, league} |
            {to: 'search', query}   (ask again with these words)

   ANSWER KINDS (team, player, game row, stat, when are the RV shapes documented in vm.js)
     pair         {school, tiles:[tile, tile], named (0 when a gender word chose one, else null), detail (a `team`
                  answer for the named one, else null)}. tile: {team, record:{text, wins, losses}, rank, state, live,
                  next, last, go}. Order: the named one; else the only followed one; else Women then Men.
     team         {team, tile, record, standing, rank, standingText, streakText, live, next, last,
                  topScorers:[{player, value, text, go}], injuries:[injury player], news:[{headline, when}]}
     whichOne     {options:[unit], more (count not listed), asks (true when each option asks the question again)}
                  unit: {school, college, matched, teams:[tile], go, ask:[{label, query}] (one per team when asks)}
     player       {player, team, league, leagueLabel, season, stats:[stat], gamesPlayed, status:{available,
                  injury}, next (game row), rating, facts:[{key, label, value}], news:[...]}
     players      {rows:[{player, team, league, leagueLabel, line:{gp, pts, reb, ast}, go}]}  (several people share
                  the words, such as "Williams")
     injuries     {scope ('league', 'team', 'mine', 'tonight'), sort, sorts:[{key, label, query, on}],
                  glossary (null or as in `glossary`), reports:[{league, leagueLabel, title, line, counts:{listed,
                  out, questionable, resting}, teams:[{team, game (row, tonight only), players:[injury player]}],
                  players:[injury player] (the same people in one sorted list), log:{since, listings, players,
                  cleared:[{name, what, date}]} or null, note}]}
                  injury player: {player, name, photo, team, status, statusKey (season, out, doubtful,
                  questionable, gameTime, dayToDay, probable, other), severity, resting, detail, comment,
                  returnDate (when), returnText, since (when), pointsPerGame, go}
     injury       {player, team, onReport, injury (injury player or null), next (game row)}
     glossary     {words:[{word, key, meaning}]}
     leaders      {league, leagueLabel, stat (stat def), rookies, season, seasonFinal, qualifier, rows (RV.leaders
                  rows, ten), go}
     nightLeaders {league, leagueLabel, day (when), stat, rows:[{rank, player, team, opponent, value, text,
                  line:{pts, reb, ast}, gameId, go}]}
     standings    {tables:[{league, leagueLabel, gender, group:{id, name, abbr}, rows (RV.standings rows), go}],
                  poll (null or RV.standings rankings) }
     rankings     {league, leagueLabel, gender, poll (RV.standings rankings), go}
     record       {team, position, of, group, row (standings row), rows (the rows around it), rank, go}
     schedule     {team, games:[{game, isHome, opponent, result}], last, go}
     nextGame     {team, game (row, with winChance), isHome, opponent, tv, go}
     score        {team, game (row), isHome, opponent, result:{won, text} or null, totals:null or [{label,
                  us, them}], go}
     channel      {team, game (row), tv:{label, national[], local[]}, go}
     playerGame   {player, team, game (row), played, reason, stats:{pts, reb, ast, stl, blk, to, min, fg, tp, ft,
                  pm, missed}, go}
     slate        {day (when), word ('tonight', 'last night', 'tomorrow' or a date), counts:{total, live, final,
                  upcoming}, mine:[game row], leagues:[{league, label, games:[game row], more}]}
     compare      {what ('players' or 'teams'), basis, sides:[{player or team, league, leagueLabel, go}],
                  rows:[{key, label, values:[{value, text, best}]}], prediction:null or {pcts:[a, b], basis}}
     champion     {league, leagueLabel, trophy, focus:null or {year, champion, runnerUp, result, mvp, site, note},
                  team:null or {name, titles, years, last, finalsLost}, rows:[{year, champion, runnerUp, result,
                  mvp, note}]}
     recruit      {recruit (RV.recruits row), gender, genderLabel, cls, profile (RV.recruit answer when vm.js has
                  it, else null), go}
     recruits     {gender, genderLabel, cls, classes, rows (RV.recruits rows, ten), go}
     unrivaled    {season, preseason, note, nextNights, standings, clubs:[{team, record, rank, go}], club, go}
     career       {player, team, league, stat (stat def), total:{value, text}, perGame:{value, text}, seasons,
                  table:{columns, overall}, go}
     playerStats  {player, team, league, season, highlight (stat key or null), stats:[stat], gamesPlayed, go}
     bio          {player, team, asked (key), value, facts:[{key, label, value}], go}
     roster       {team, count, coach, players:[{player, height, classYear, stats}], go}
     whatIf       {player, team, game (row), withPct, withoutPct, swing, rating, listedOut}
     facts        {subject, topic, sentences:[{text, section}], people:[{name, age, born}], source:{name, title}}
     none         {near:[{label, sub, go}], suggestions:[{label, query}]}
   An answer that cannot be complete says so in `note` and gives the closest true thing; it never invents. */
(function (root) {
'use strict';
const HW = root.HW, RV = root.RV;
if (!HW || !RV || !RV._util || !RV._util.dataFile) throw new Error('RV.search: load next/vm.js before next/search.js');
const U = RV._util, LEAGUES = HW.LEAGUES;
const LKS = HW.ORDER.filter(k => LEAGUES[k] && LEAGUES[k].sport === 'basketball');
const { teamModel, hubPlayer, stamp, str, num, finish, fail, emptyOf, dataFile, soft, LEAGUE_LABEL } = U;
const FX = () => RV.isFixtures();
const LABEL = lk => LEAGUE_LABEL[lk] || (LEAGUES[lk] || {}).label || String(lk).toUpperCase();
U.EMPTY.search = () => ({ query: null, text: null, gender: null, kind: 'none', answer: null, corrected: null, alternatives: [], best: null, pair: null, whichOne: [], teams: [], moreTeams: 0, players: [] });

/* ============================== words ============================== */
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
function lev(a, b) { if (Math.abs(a.length - b.length) > 2) return 9; const d = []; for (let i = 0; i <= a.length; i++) d[i] = [i]; for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; }
const NICK = { sga: 'shai gilgeous alexander', shai: 'shai gilgeous alexander', kd: 'kevin durant', bron: 'lebron james', steph: 'stephen curry', chef: 'stephen curry', wemby: 'victor wembanyama', 'greek freak': 'giannis antetokounmpo',
  joker: 'nikola jokic', ant: 'anthony edwards', 'ant man': 'anthony edwards', ad: 'anthony davis', pg: 'paul george', pg13: 'paul george', dame: 'damian lillard', spida: 'donovan mitchell', cp3: 'chris paul', book: 'devin booker', jjj: 'jaren jackson jr',
  juju: 'juju watkins', cc: 'caitlin clark', aja: 'aja wilson', paige: 'paige bueckers', flagg: 'cooper flagg', jdub: 'jalen williams', 'j dub': 'jalen williams', zion: 'zion williamson', ja: 'ja morant', trae: 'trae young', luka: 'luka doncic', giannis: 'giannis antetokounmpo', lebron: 'lebron james', jokic: 'nikola jokic' };
const MASCOTNICK = { vols: 'volunteers', heels: 'tar heels', horns: 'longhorns', cocks: 'gamecocks', canes: 'hurricanes', dawgs: 'bulldogs', cats: 'wildcats' };
const CITY = { la: 'los angeles', ny: 'new york', nyc: 'new york' };
const ALSO = { usc: ['south carolina'] };
const GWORD = { women: 'w', womens: 'w', woman: 'w', wbb: 'w', lady: 'w', ladies: 'w', girls: 'w', men: 'm', mens: 'm', mbb: 'm' };
const TEAMNICK = { mavs: 'mavericks', cavs: 'cavaliers', sixers: '76ers', dubs: 'warriors', wolves: 'timberwolves', blazers: 'trail blazers', okc: 'thunder', nola: 'pelicans', celts: 'celtics', knicks: 'knicks', heat: 'heat', zags: 'gonzaga', uconn: 'uconn', unc: 'north carolina', uk: 'kentucky', lsu: 'lsu', cal: 'california' };
const STOP = new Set('basketball bball hoops son sons daughter daughters kid kids child children dating girlfriend boyfriend partner family mother father mom dad parents brother sister worth salary contract nickname won win finals championship who vs versus v compare compared against and or with to the a an of is are was were how when where what whos which did does do in on at for from show me my stats stat statistics averages career season this year team teams players player roster many old age tall height weight college school high university go went graduate graduated attend attended drafted draft pick traded trade married wife husband spouse born hometown injury injured hurt status schedule next game games standings standing rank record seed play plays playing tonight today coach coaches coached better best leader leaders rookie rookies channel tv watch going committed commit'.split(' '));
const PERSONAL = /\b(son|sons|daughter|daughters|kid|kids|child|children|wife|husband|married|dating|girlfriend|boyfriend|partner|engaged|fiance|family|mother|father|mom|dad|parents|brother|sister|religion|worth|salary|contract|tattoo)\b/;
const COMMON = new Set(('last night east west north south mean means date return most best top game games score scores shot shots chart missed made make take took many much does what when where state city university who how why injury injured injuries out tonight today yesterday tomorrow season year team teams player players by with without vs and the on in of for report list all order severe sort sorted rank ranked rankings standings standing first second third place seed leaders leader leads lead points rebounds assists steals blocks threes three percent percentage average averages per field goal goals free throw throws minutes turnovers rookie rookies college high school class prospect recruit recruits predict prediction chance odds win forecast if not hurt playing play played plays day days week month back soon soonest newest latest recent longest oldest mild minor least less more than over under between compare versus against home road away record wins losses loss streak next upcoming schedule coach coaches roster draft drafted pick height tall weight age old born from hometown kids wife husband children son daughter salary contract shoes awards mvp nickname key legend glossary define explain tell show give me my mine our your their his her it its this that these those about near far big small long short new good bad better worst great have has had having been being ever never won winner winners title titles championship championships champion champions ring rings finals final beat beats beaten did do done doing time times history banner banners march madness four national tournament league into there they them was were will would could should can channel channels tv watch network station stream streaming broadcast career total totals all time stats statistics numbers going commit committed commitment offers offer poll ap conference conferences division women men womens mens girls boys').split(' '));
function gsplit(q) {
  const all = norm(q).split(' ').filter(Boolean), toks = []; let g = null, soft = null;
  if (all.length < 2) return { toks: all, g, soft };
  all.forEach((t, i) => { if (GWORD[t]) g = g || GWORD[t]; else if (t === 'w' || t === 'm') soft = soft || t; else if (i === all.length - 1 && /^wo(m|me)?$/.test(t)) soft = soft || 'w'; else if (t.length === 1 && !/\d/.test(t)) { /* a stray letter is nothing */ } else toks.push(t); });
  return { toks, g, soft };
}

/* ============================== the index ==============================
   Every team in the four leagues (the team lists), every player in data/leaders.json, every ranked recruit in
   data/recruits.json and the Unrivaled clubs. Built once per half hour (per mode); follows are read fresh each search. */
let IDX = null, IDXK = null, IDXP = null;
/* round 12 Q2: the index is built from whatever parts have arrived (build is pure), so the screen can match names from
   data/leaders.json at the first keystroke while the four team lists are still on their way (lost item 1) */
function build(idxs, hub, rec, unr, polls) {
    const ents = [], byAbbr = {}, idx = {};
    LKS.forEach((lk, i) => { const li = idxs[i] || U.indexFrom({}); idx[lk] = li; const pro = !/^ncaa/.test(lk);
      /* a ranked team the team list does not carry (a short list) is still a team: the poll row is ESPN's own team */
      const byId = Object.assign({}, li.byId); ((polls && polls[lk]) || []).forEach(t => { if (t && t.id && t.name && !byId[t.id]) byId[t.id] = t; });
      Object.values(byId).forEach(t => { if (!t || !t.name) return; byAbbr[lk + ':' + String(t.abbr || '').toUpperCase()] = byAbbr[lk + ':' + String(t.abbr || '').toUpperCase()] || t;
        const al = new Set([norm(t.name), norm(t.short), norm(t.abbr), norm(t.loc), norm((t.loc || '') + ' ' + (t.short || ''))].filter(Boolean));
        Object.entries(TEAMNICK).forEach(([k, v]) => { if (norm(t.short) === v || norm(t.name) === v || norm(t.loc) === v) al.add(k); });
        const nl = norm(t.loc), nn = norm(t.name); const masc = nl && nn.startsWith(nl + ' ') ? nn.slice(nl.length + 1) : '';
        if (masc) { al.add(masc); const bare = masc.replace(/^lady /, ''); if (bare !== masc) al.add(bare); Object.entries(MASCOTNICK).forEach(([k, v]) => { if (bare === v) { al.add(k); if (bare !== masc) al.add('lady ' + k); } }); }
        if (pro) Object.entries(CITY).forEach(([k, v]) => { if (nl === v) al.add(k); if (nl === k) al.add(v); });
        ents.push({ type: 't', lk, id: String(t.id), name: t.name || t.short, t, al: [...al], city: pro ? (CITY[nl] || nl) : '' }); }); });
    /* a school's two teams are paired by the school (the feed gives both the same id), never by the name alone */
    const col = ents.filter(e => e.type === 't' && /^ncaa/.test(e.lk)), same = (a, b, k) => norm(a.t[k]) && norm(a.t[k]) === norm(b.t[k]);
    col.filter(e => e.lk === 'ncaam').forEach(m => { const w = col.find(x => x.lk === 'ncaaw' && !x.twin && x.id === m.id && (same(m, x, 'loc') || same(m, x, 'short') || same(m, x, 'abbr'))) || col.find(x => x.lk === 'ncaaw' && !x.twin && same(m, x, 'loc') && same(m, x, 'abbr')); if (w) { m.twin = w; w.twin = m; } });
    ents.forEach(e => { if (e.type === 't') e.sk = e.twin ? 'c:' + (e.lk === 'ncaam' ? e : e.twin).id : e.lk + ':' + e.id; });
    const cities = new Set([...Object.keys(CITY), ...ents.filter(e => e.city).map(e => e.city)]);
    const tnames = [...new Set(ents.filter(e => e.type === 't').flatMap(e => [norm(e.t.short), norm(e.t.loc), norm(e.t.name)]).filter(Boolean))];
    const nickOf = {}; Object.entries(NICK).forEach(([k, v]) => { (nickOf[v] = nickOf[v] || []).push(k); });
    LKS.forEach(lk => (((hub && hub.leagues && hub.leagues[lk]) || {}).players || []).forEach(p => { if (!p || !p.n) return; const n = norm(p.n);
      ents.push({ type: 'p', lk, id: String(p.id), name: p.n, p, al: [n, ...(nickOf[n] || [])], team: byAbbr[lk + ':' + String(p.team || '').toUpperCase()] || null }); }));
    if (rec) [['boys', 'ncaam'], ['girls', 'ncaaw']].forEach(([g, lk]) => Object.entries(rec[g] || {}).forEach(([cls, list]) => (list || []).forEach(r => { if (!r || !r.n) return;
      ents.push({ type: 'r', lk, id: String(r.slug || r.n), name: r.n, r: Object.assign({}, r, { cls, g }), al: [norm(r.n)] }); })));
    ((unr && unr.clubs) || []).forEach(c => { if (c && c.name) ents.push({ type: 'u', lk: 'unrivaled', id: c.slug || norm(c.name), name: c.name, c, al: [norm(c.name)] }); });
    return { ents, idx, byAbbr, cities, tnames, hub, rec, unr, complete: idxs.every(Boolean) };
}
/* the college polls' teams (raw ESPN rankings rows, shaped like a team list entry); soft: never holds the index up */
async function pollTeams() {
  const out = {};
  await Promise.all(['ncaam', 'ncaaw'].map(async lk => { const v = await soft(RV.standings(lk), 2500); const rows = [].concat(...((v && v.polls && v.polls.length ? v.polls : v && v.rankings ? [v.rankings] : []).map(p => p.rows || [])));
    out[lk] = rows.map(r => r && r.team && r.team.id ? { id: String(r.team.id), abbr: r.team.abbr, name: r.team.name, short: r.team.short, loc: r.team.location || r.team.short, color: r.team.color, alt: r.team.altColor, logo: r.team.logo } : null).filter(Boolean); }));
  return out;
}
async function index() {
  const key = (FX() ? 'fx' : 'live') + ':' + Math.floor(U.nowMs() / (30 * 60000));
  if (IDX && IDXK === key) return IDX; if (IDXP && IDXP.key === key) return IDXP.p;
  const p = (async () => {
    const [idxs, hub, rec, unr, polls] = await Promise.all([Promise.all(LKS.map(lk => soft(U.teamsIndex(LEAGUES[lk]), 9000))), dataFile('leaders.json'), dataFile('recruits.json'), dataFile('unrivaled.json'), pollTeams()]);
    const out = build(idxs, hub, rec, unr, polls);
    if (out.complete) { IDX = out; IDXK = key; } LOCAL.I = out; LOCAL.seq++; LOCAL.fire(); return out;
  })();
  IDXP = { key, p }; try { return await p; } finally { if (IDXP && IDXP.p === p) IDXP = null; }
}
/* the local index for the screen: each part (the player file, each league's team list, the polls) is built in as it lands */
const LOCAL = { I: null, seq: 0, started: false, subs: new Set(), fire() { LOCAL.subs.forEach(f => { try { f(LOCAL.seq); } catch (e) { /* a listener */ } }); } };
function warmLocal() {
  if (LOCAL.started) return; LOCAL.started = true;
  const parts = { idxs: LKS.map(() => null), hub: null, rec: null, unr: null, polls: null };
  const again = () => { if (LOCAL.I && LOCAL.I.complete) return; LOCAL.I = build(parts.idxs, parts.hub, parts.rec, parts.unr, parts.polls); LOCAL.seq++; LOCAL.fire();
    /* a first pass over the index while idle, so the first keystroke does not pay for the cold start */
    const idle = root.requestIdleCallback || (fn => setTimeout(fn, 50)); idle(() => { try { RV.searchLocal.find('ste', 8); RV.searchLocal.find('uconn w', 8); } catch (e) { /* only a warm-up */ } }); };
  dataFile('leaders.json').then(v => { parts.hub = v; again(); }, () => {});
  Promise.all([dataFile('recruits.json'), dataFile('unrivaled.json')]).then(([r, u]) => { parts.rec = r; parts.unr = u; again(); }, () => {});
  LKS.forEach((lk, i) => soft(U.teamsIndex(LEAGUES[lk]), 9000).then(v => { if (v) { parts.idxs[i] = v; again(); } }));
  pollTeams().then(v => { parts.polls = v; again(); }, () => {});
  index().catch(() => null);
}
let FOL = { teams: [], players: [] }, CITIES = new Set(), TNAMES = [];
const followed = e => { if (!e) return false; if (e.type === 't') return FOL.teams.some(t => t.league === e.lk && t.id === e.id); if (e.type === 'p') return FOL.players.some(p => p.league === e.lk && p.id === e.id); return false; };
const isCol = e => !!(e && e.type === 't' && /^ncaa/.test(e.lk));
const gOf = e => (!isCol(e) ? '' : e.lk === 'ncaaw' ? 'Women' : 'Men');
/* which of a school's two teams: the one the words name; else the one followed (when only one is); else the women */
function prog(e, g) {
  if (!isCol(e) || !e.twin) return e; const w = e.lk === 'ncaaw' ? e : e.twin, m = e.twin === w ? e : e.twin;
  if (g) return g === 'w' ? w : m; const fw = followed(w), fm = followed(m); return fm && !fw ? m : w;
}
const pairOrder = (e, g) => { const a = prog(e, g); return e.twin ? [a, a.twin] : [a]; };
/* several teams answer to the same words. Sorted, never picked by feed order: a pro team named by its own nickname or
   letters leads; then followed, pro, the shortest name, the alphabet. clear: may the first answer alone. */
function rankTeams(cands, word, extra) {
  const city = CITIES.has(word), Us = {};
  cands.forEach(e => { const u = Us[e.sk] = Us[e.sk] || { e, tier: 1, fol: false, pro: !isCol(e), len: 99 }; if (followed(e) || (e.twin && followed(e.twin))) u.fol = true; if (u.pro && !city && e.al.includes(word)) u.tier = 2;
    e.al.forEach(a => { if (a === word || a.split(' ').includes(word) || (' ' + a + ' ').includes(' ' + word + ' ')) u.len = Math.min(u.len, a.split(' ').length); }); });
  (extra || []).forEach(e => { if (!Us[e.sk]) Us[e.sk] = { e, tier: 0, fol: followed(e) || !!(e.twin && followed(e.twin)), pro: !isCol(e), len: 99 }; });
  const us = Object.values(Us).sort((a, b) => b.tier - a.tier || (b.fol - a.fol) || (b.pro - a.pro) || (a.pro && b.pro ? (a.e.lk === 'nba' ? 0 : 1) - (b.e.lk === 'nba' ? 0 : 1) : 0) || a.len - b.len || String(a.e.t.loc || a.e.name).localeCompare(String(b.e.t.loc || b.e.name)));
  const clear = us.length < 2 ? 'one' : us[0].tier > us[1].tier ? 'tier' : us[0].fol && !us[1].fol ? 'follow' : '';
  return { e: us[0].e, alts: us.slice(1).map(u => u.e), clear, core: us.filter(u => u.tier > 0).map(u => u.e) };
}
function findAll(ents, q) {
  const all = norm(q).split(' ').filter(Boolean), hits = [], used = {}, skip = {}; let g = null, soft = null;
  const has = e => hits.some(h => h.e === e || (e.sk && h.e.sk === e.sk));
  const vsQ = /\b(vs|versus|v|against|compare|compared|and|or)\b/.test(norm(q));
  const same = n => { if (n.e.type !== 't' || vsQ) return has(n.e); const b = n.core || [n.e];
    for (const h of hits) { if (h.e.type !== 't') continue; const a = h.core || [h.e], both = a.filter(x => b.some(y => y.sk === x.sk)); if (!both.length) continue;
      if (both.length < a.length) { const lead = both[0] === h.e; h.e = both[0]; h.alts = both.slice(1); h.core = both; h.clear = both.length < 2 ? 'one' : lead ? h.clear : ''; }
      h.m = (h.m || 0) + (n.n || 1); return true; }
    return false; };
  const also = w => (ALSO[w] || []).flatMap(n => ents.filter(e => e.type === 't' && norm(e.t.short) === n));
  for (let n = 5; n >= 2; n--) for (let i = 0; i + n <= all.length; i++) { if ([...Array(n).keys()].some(k => used[i + k])) continue; const ws = all.slice(i, i + n), ph = ws.join(' ');
    const cs = ents.filter(e => e.al.includes(ph)); if (!cs.length) continue; const ts = cs.filter(e => e.type === 't');
    const hit = ts.length ? Object.assign(rankTeams(ts, ph), { pos: i, n, score: 4 + n }) : { e: cs[0], pos: i, n, score: 4 + n };
    if (!same(hit)) { hits.push(hit); for (let k = 0; k < n; k++) used[i + k] = 1; ws.forEach(w => { if (GWORD[w]) g = g || GWORD[w]; }); } }
  for (let i = 0; i + 1 < all.length; i++) { if (used[i] || used[i + 1] || all[i] !== 'a' || !/^[mt]$/.test(all[i + 1])) continue; const ph = 'a ' + all[i + 1];
    const ts = ents.filter(e => e.type === 't' && e.al.some(a => (' ' + a + ' ').includes(' ' + ph + ' '))); if (!ts.length) continue;
    const hit = Object.assign(rankTeams(ts, ph), { pos: i, n: 2, score: 6 }); if (!same(hit)) hits.push(hit); used[i] = used[i + 1] = 1; }
  if (all.length > 1) all.forEach((t, i) => { if (used[i]) return; if (GWORD[t]) { g = g || GWORD[t]; skip[i] = 1; } else if (t === 'w' || t === 'm') { soft = soft || t; skip[i] = 1; } else if (i === all.length - 1 && /^wo(m|me)?$/.test(t)) { soft = soft || 'w'; skip[i] = 1; } else if (t.length === 1 && !/\d/.test(t)) skip[i] = 1; });
  const toks = all.filter((t, i) => !skip[i]), alone = toks.length === 1; let lastI = all.length - 1; while (lastI > 0 && skip[lastI]) lastI--;
  all.forEach((tok, i) => {
    if (used[i] || skip[i] || STOP.has(tok) || (!alone && COMMON.has(tok)) || /^\d+$/.test(tok)) return;
    const last = i === lastI; let best = null; const tc = [];
    for (const e of ents) { let sc = 0;
      for (const a of e.al) { if (a === tok) { sc = Math.max(sc, 3); break; }
        for (const w of a.split(' ')) {
          if (w === tok) sc = Math.max(sc, 2.6);
          else if (tok.length >= 2 && w.startsWith(tok) && (last || tok.length >= 4)) sc = Math.max(sc, 2);
          else if (tok.length >= 4 && lev(tok, w) <= (tok.length >= 7 ? 2 : 1)) sc = Math.max(sc, 1.5);
          else if (last && tok.length >= 4 && w.length > tok.length && lev(tok, w.slice(0, tok.length)) <= 1) sc = Math.max(sc, 1.2); } }
      if (sc) { const pri = e.type === 'p' ? (e.lk === 'nba' ? 0.3 : e.lk === 'wnba' ? 0.2 : 0.1) + Math.min(0.2, ((e.p.s || {}).pts || 0) / 150) + (followed(e) ? 0.15 : 0) : e.type === 't' ? (e.lk === 'nba' ? 0.25 : e.lk === 'wnba' ? 0.15 : 0) + (followed(e) || (e.twin && followed(e.twin)) ? 0.05 : 0) : e.type === 'u' ? 0.1 : -0.1;
        if (e.type === 't') tc.push({ e, sc });
        const sc2 = sc + pri; if (!best || sc2 > best.score || (sc2 === best.score && e.type === 't' && best.e.type === 't' && String(e.name) < String(best.e.name))) best = { e, pos: i, n: 1, score: sc2, base: sc }; } }
    if (best && best.e.type === 't' && best.base >= 2.6) { const ex = best.base >= 3 ? also(tok) : []; Object.assign(best, rankTeams(tc.filter(x => x.sc === best.base).map(x => x.e), tok, ex)); }
    if (best && !same(best)) hits.push(best); else if (best && best.base < 2) { const h = hits.find(x => x.e === best.e || (x.e.sk && x.e.sk === best.e.sk)); if (h) h.fixed = true; }
  });
  hits.sort((a, b) => a.pos - b.pos);
  if (toks.length >= 3 && !hits.some(h => h.score >= 2)) hits.length = 0;
  if (toks.length >= 3 && hits.length >= 2) { const strong = hits.filter(h => h.score >= 2); if (strong.length) { for (let i = hits.length - 1; i >= 0; i--) if (hits[i].score < 2) hits.splice(i, 1); } }
  /* two names found only by spelling distance are not a comparison ("gardner webb" is not two players) unless the words ask for one */
  if (!vsQ && toks.length >= 2 && hits.length >= 2) { const strong = hits.filter(h => h.score >= 2); if (strong.length) { for (let i = hits.length - 1; i >= 0; i--) if (hits[i].score < 2) hits.splice(i, 1); } else hits.length = 0; }
  if (!g && soft && hits.some(h => isCol(h.e))) g = soft;   // a lone w or m counts only after a school's name, never because a school is among the also-rans ("lakers w" is not Mercyhurst)
  const out = g === 'w' ? 'nba' : g === 'm' ? 'wnba' : '';
  hits.forEach(h => { if (h.e.type !== 't') return;
    if (out && h.alts) { const us = [h.e, ...h.alts], keep = us.filter(x => x.lk !== out); if (keep.length && keep.length < us.length) { if (keep[0] !== h.e) h.clear = ''; h.e = keep[0]; h.alts = keep.slice(1); if (!h.alts.length) h.clear = 'one'; } }
    h.e = prog(h.e, g); if (h.alts) h.alts = h.alts.map(x => prog(x, g)); });
  const bare = hits.length === 1 && toks.length === (hits[0].n || 1) + (hits[0].m || 0);
  const by = t => hits.filter(h => h.e.type === t).map(h => h.e);
  return { ps: by('p'), ts: by('t'), rs: by('r'), us: by('u'), nq: ' ' + norm(q) + ' ', hits, g: g || null, all, skip, bare, toks };
}
/* the closest names at a wider typo distance, for "nothing found" */
function nearNames(I, q) {
  const toks = norm(q).split(' ').filter(t => t.length >= 4 && !STOP.has(t) && !COMMON.has(t)); const near = [];
  if (toks.length) for (const e of I.ents) { let d = 9; for (const a of e.al) for (const w of a.split(' ')) for (const t of toks) { if (Math.abs(w.length - t.length) <= 3) d = Math.min(d, lev(t, w)); } if (d <= (toks.length >= 3 ? 1 : 2)) near.push({ e, d, pop: (e.p && e.p.s && e.p.s.pts) || 0 }); }
  return near.sort((a, b) => a.d - b.d || b.pop - a.pop).slice(0, 4).map(x => x.e);
}

/* the legacy typing suggestions (js/ask.js suggest, v516): every name the words spell out first, then what the last
   word is starting to spell; points, the NBA and follows break ties. Synchronous, for the keystroke itself. */
function suggest(ents, q, limit, hits) {
  const G = gsplit(q), nq = G.toks.join(' '); if (!nq) return []; const last = nq.split(' ').pop(), out = []; const lastOk = nq.split(' ').length === 1 || !COMMON.has(last);
  const gl = G.g === 'w' ? 'ncaam' : G.g === 'm' ? 'ncaaw' : '';
  for (const e of ents) { if (gl && e.type === 't' && e.lk === gl && e.twin) continue; let sc = 0;
    for (const a of e.al) { if (a.startsWith(nq)) sc = Math.max(sc, 3); if (lastOk) for (const w of a.split(' ')) {
      if (w.startsWith(last)) sc = Math.max(sc, 2); else if (last.length >= 4 && lev(last, w) <= (last.length >= 7 ? 2 : 1)) sc = Math.max(sc, 1); } }
    if (sc < 2 && nq.split(' ').length >= 3) sc = 0;
    if (sc) out.push({ e, sc: sc + (e.type === 'p' ? Math.min(0.4, ((e.p.s || {}).pts || 0) / 80) + (e.lk === 'nba' ? 0.2 : 0) : e.type === 't' ? (e.lk === 'nba' ? 0.3 : 0.1) : 0) + (followed(e) ? 0.8 : 0) }); }
  const named = (hits || findAll(ents, q).hits).map(h => h.e);
  return [...named, ...out.sort((a, b) => b.sc - a.sc).map(x => x.e).filter(e => !named.includes(e))].slice(0, limit || 8);
}
/** RV.searchLocal: names matched in memory while typing (round 12 Q2).
    warm() starts loading the parts; find(text, limit) -> {items:[row], near:[row], corrected, ready} synchronously;
    subscribe(fn) -> unsubscribe (fn runs when a part lands). row: {kind ('player' | 'team' | 'recruit' | 'club'), key,
    league, id, name, followed, team (a team model or null), photo, sub, line:{gp, pts, reb, ast} or null, injury, go,
    twin (the school's other team as a row, college teams only), school}. */
function localRow(e, ctx) {
  const L = LEAGUES[e.lk];
  if (e.type === 'p') { const pl = hubPlayer(L, e.p, ctx); const tm = e.team ? teamModel(L, e.team, ctx) : null; const s = (e.p.s && e.p.s.gp ? e.p.s : null);
    return { kind: 'player', key: 'p:' + e.lk + ':' + e.id, league: e.lk, id: e.id, name: e.name, followed: followed(e), team: tm, photo: pl.photo || null, rookie: !!e.p.rookie, pos: e.p.pos || null,
      sub: [tm ? tm.displayName || tm.name : e.p.teamName, LABEL(e.lk)].filter(Boolean).join(', '), line: s ? { gp: num(s.gp), pts: num(s.pts), reb: num(s.reb), ast: num(s.ast) } : null, go: goPlayer(e.lk, e.id) }; }
  if (e.type === 't') { const tm = teamModel(L, e.t, ctx); const row = { kind: 'team', key: 't:' + e.lk + ':' + e.id, league: e.lk, id: e.id, name: tm.displayName || e.name, followed: followed(e), team: tm, photo: null,
      sub: isCol(e) ? `${gOf(e)}'s college` : LABEL(e.lk), line: null, go: { to: 'team', league: e.lk, id: e.id }, school: isCol(e) ? (e.t.loc || e.t.short || e.name) : null, twin: null };
    if (e.twin) { const t2 = teamModel(LEAGUES[e.twin.lk], e.twin.t, ctx); row.twin = { kind: 'team', key: 't:' + e.twin.lk + ':' + e.twin.id, league: e.twin.lk, id: e.twin.id, name: t2.displayName || e.twin.name, followed: followed(e.twin), team: t2, sub: `${gOf(e.twin)}'s college`, go: { to: 'team', league: e.twin.lk, id: e.twin.id } }; }
    return row; }
  if (e.type === 'r') return { kind: 'recruit', key: 'r:' + e.r.g + ':' + e.id, league: e.lk, id: e.id, name: e.name, followed: false, team: null, photo: e.r.img || null, sub: [e.r.rank ? 'No. ' + e.r.rank : null, 'Class of ' + e.r.cls, e.r.pos, e.r.commitTo ? 'Committed to ' + e.r.commitTo : null].filter(Boolean).join(', '), line: null, go: { to: 'recruit', gender: e.r.g, cls: e.r.cls, slug: e.r.slug || null } };
  return { kind: 'club', key: 'u:' + e.id, league: 'unrivaled', id: e.id, name: e.name, followed: false, team: null, photo: e.c.logo || null, sub: 'Unrivaled', line: null, go: { to: 'unrivaled', club: e.id } };
}
RV.searchLocal = {
  warm: warmLocal,
  ready: () => !!LOCAL.I,
  subscribe: fn => { LOCAL.subs.add(fn); return () => LOCAL.subs.delete(fn); },
  find(text, limit) {
    const I = LOCAL.I; const out = { items: [], near: [], corrected: null, ready: !!I }; if (!I || norm(text).length < 1) return out;
    FOL = U.readFollows(); CITIES = I.cities; TNAMES = I.tnames; const ctx = { follows: FOL, idx: I.idx, clipGames: new Set() };
    const f = findAll(I.ents, text); const list = suggest(I.ents, text, limit || 8, f.hits); const seen = new Set();
    /* a school's two teams are one result: the second is the first's twin */
    list.forEach(e => { const k = e.sk || e.type + e.lk + e.id; if (seen.has(k)) return; seen.add(k); out.items.push(localRow(e, ctx)); });
    const h = f.hits.length === 1 ? f.hits[0] : null;
    if (h && (h.score < 2 || h.fixed) && h.e.type !== 'r') out.corrected = h.e.name;
    const tok = norm(text); if (NICK[tok]) { const full = I.ents.find(e => e.type === 'p' && norm(e.name) === NICK[tok]); if (full) out.corrected = full.name; }
    if (!out.items.length) out.near = nearNames(I, text).map(e => localRow(e, ctx));
    return out;
  }
};

/* ============================== reading the question ============================== */
const leagueIn = nq => /\bwnba\b/.test(nq) ? 'wnba' : /\bnba\b/.test(nq) ? 'nba' : /\b(ncaa ?w|ncaaw|womens college|college women|women s college|wcbb|wbb)\b/.test(nq) ? 'ncaaw' : /\b(ncaa ?m|ncaam|mens college|college men|men s college|mcbb|mbb)\b/.test(nq) ? 'ncaam' : /\b(college|ncaa)\b/.test(nq) ? (/\b(women|womens|girls|ladies)\b/.test(nq) ? 'ncaaw' : /\b(men|mens)\b/.test(nq) ? 'ncaam' : 'college') : null;
const MONTHS = 'january february march april may june july august september october november december'.split(' ');
function whenIn(nq) {
  const t = U.realToday ? today() : today();
  if (/\b(last night|yesterday)\b/.test(nq)) return { ymd: U.addDays(t, -1), word: 'last night' };
  if (/\b(tonight|today|todays|tonights)\b/.test(nq)) return { ymd: t, word: 'tonight' };
  if (/\btomorrow\b/.test(nq)) return { ymd: U.addDays(t, 1), word: 'tomorrow' };
  const m = nq.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+(\d{1,2})\b/);
  if (m) { const mo = MONTHS.findIndex(x => x.startsWith(m[1].slice(0, 3))); const y = +t.slice(0, 4); let d = `${y}-${String(mo + 1).padStart(2, '0')}-${String(+m[2]).padStart(2, '0')}`; if (U.addDays(d, 0) > U.addDays(t, 60)) d = `${y - 1}${d.slice(4)}`; return { ymd: d, word: 'on ' + RV.fmt.whenDay(d).date }; }
  if (/\b(last game|most recent|latest game|previous game)\b/.test(nq)) return { last: true, word: 'in the last game' };
  if (/\b(next game|upcoming)\b/.test(nq)) return { next: true, word: 'in the next game' };
  return null;
}
const today = () => U.realToday();   // fixture answers are moved to the real calendar, so the real day is the one to compare with
const unavailable = what => (FX() ? `${what} is not in the offline sample.` : `${what} did not answer. Try again in a moment.`);
const plural = (n, w, ws) => `${n} ${n === 1 ? w : ws || w + 's'}`;
const one = v => (v == null || isNaN(v) ? null : (Math.round(v * 10) / 10).toFixed(1));
const ord = n => RV.fmt.ordinal(n);
const listWords = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
const goTeam = t => (t && t.id ? { to: 'team', league: t.league, id: t.id } : null);
const goPlayer = (lk, id) => (id != null ? { to: 'player', league: lk, id: String(id) } : null);
const goGame = g => (g && g.id ? { to: 'game', league: g.league, id: g.id } : null);
const goAsk = query => ({ to: 'search', query });
const A = (kind, title, o) => Object.assign({ kind, title: title || null, line: null, note: null, source: null, go: null }, o || {});
const tname = t => (t ? t.displayName || t.name || t.short : null);
const tshort = t => { if (!t) return null; if (!t.gender) return t.short || t.name || t.abbr || null; const n = t.location || t.short || t.abbr || t.name || null; return n ? (/\b(Men|Women)$/.test(n) ? n : `${n} ${t.gender}`) : null; };   // a school in full in a sentence: never "Jax State"
const vsWord = (g, id) => (g.home.id === String(id) ? 'vs' : 'at');
const oppOf = (g, id) => (g.home.id === String(id) ? g.away : g.home);
const usOf = (g, id) => (g.home.id === String(id) ? g.home : g.away);
/* the day word is worked out from the game's own date against today now, never from a relative word kept with an older
   answer, so the line and the card agree ("tonight" never beside "Tue, Dec 8"; r3 item 7) */
const relOf = st => { const t = today(); return !st || !st.ymd ? st && st.relative : st.ymd === t ? 'Today' : st.ymd === U.addDays(t, 1) ? 'Tomorrow' : st.ymd === U.addDays(t, -1) ? 'Yesterday' : null; };
const dayLong = st => (st.weekday && st.date ? `${st.weekday}, ${st.date}` : st.day);
const dayWordOf = st => { const r = relOf(st); return r === 'Today' ? (st.time && /PM$/.test(st.time) && +st.time.split(':')[0] >= 5 && +st.time.split(':')[0] < 12 ? 'tonight' : 'today') : r ? r.toLowerCase() : dayLong(st); };
const whenText = g => (g && g.start ? (g.start.time ? `${dayWordOf(g.start)} at ${g.start.time}` : dayWordOf(g.start)) : 'at a time not set yet');
/* a next game said the natural way: "Next: at Texas, tonight 7:00 PM" (the school's name alone: the line already says Men or Women) */
const schoolOnly = t => (!t ? null : t.gender ? t.location || t.short || t.abbr || t.name || null : t.short || t.name || t.abbr || null);
const nextText = (g, id) => { const o = oppOf(g, id); const w = g.start ? (g.start.time ? `${dayWordOf(g.start)} ${g.start.time}` : dayWordOf(g.start)) : 'time not set yet';
  return `Next: ${vsWord(g, id)} ${schoolOnly(o) || 'TBD'}, ${w}`; };
const LEAGUE_PHRASE = { nba: 'the NBA', wnba: 'the WNBA', ncaam: "men's college basketball", ncaaw: "women's college basketball" };

/* ============================== sources: RV view models first, raw feeds only where none exists ============================== */
/* round 12 Q2 (lost item 2): every feed a search waits on is bounded, and the whole answer has a deadline. Past it, every
   source still out answers null at once, so the answer finishes from the app's own files (the player file, the team
   lists) and says that live details did not load. A search never waits minutes on a slow phone network again. */
const SRC_MS = 6000, DEADLINE_MS = 7000;
function call() {
  const M = new Map(); let late = null; const lateP = new Promise(r => { late = r; });
  const timer = FX() ? 0 : setTimeout(() => { src.late = true; late(null); }, DEADLINE_MS);
  const once = (k, f) => { if (!M.has(k)) M.set(k, Promise.resolve().then(f).catch(() => null)); return src.late ? Promise.resolve(null) : Promise.race([M.get(k), lateP]); };
  const bound = p => (FX() ? p : soft(p, SRC_MS));
  const ok = v => (v && !v.error && !v.empty ? v : null);
  const src = {
    late: false, done() { clearTimeout(timer); },
    team: (lk, id) => once('team' + lk + id, async () => ok(await bound(RV.team(lk, id)))),
    standings: lk => once('st' + lk, async () => ok(await bound(RV.standings(lk)))),
    leaders: (lk, o) => once('ld' + lk + JSON.stringify(o), () => bound(RV.leaders(lk, o))),
    recruits: o => once('rc' + JSON.stringify(o), () => bound(RV.recruits(o))),
    player: (lk, id) => once('pl' + lk + id, async () => ok(await bound(RV.player(lk, id)))),
    game: (lk, id) => once('gm' + lk + id, async () => ok(await bound(RV.game(lk, id)))),
    today: o => once('td' + JSON.stringify(o), async () => { const v = await bound(RV.today(Object.assign({ winChance: true }, o))); return v && !v.error ? v : null; }),
    unrivaled: o => once('un' + JSON.stringify(o), () => bound(RV.unrivaled(o))),
    file: name => once('f' + name, () => dataFile(name)),
    injuries: o => once('iv' + JSON.stringify(o), () => bound(RV.injuries(o))),
    injuriesRaw: lk => once('ij' + lk, () => (FX() || !LEAGUES[lk].hasInjuries ? null : soft(HW.injuries(LEAGUES[lk]), SRC_MS))),
    raw: (url, ttl) => once('u' + url, () => (FX() ? null : soft(HW.jSoft(url, ttl || 600000), SRC_MS))),
    news: lk => once('nw' + lk, () => (FX() ? null : soft(HW.jSoft(`${HW.API(LEAGUES[lk])}/news?limit=50`, 600000), SRC_MS)))
  };
  return src;
}
function rowFor(stv, id) { if (!stv) return null; for (const g of stv.groups || []) { const i = g.rows.findIndex(r => r.team && r.team.id === String(id)); if (i >= 0) return { row: g.rows[i], group: g, i }; } return null; }
/* a team tile: record, rank, live, next and last game, from the team's own view model; the record alone from standings */
async function tile(C, e, full) {
  const L = LEAGUES[e.lk]; const tm = teamModel(L, e.t, C.ctx);
  const t = { team: tm, record: null, rank: null, standingText: null, state: null, live: null, next: null, last: null, go: goTeam(tm) };
  const tv = full ? await C.src.team(e.lk, e.id) : null;
  if (tv) { if (tv.record && tv.record.text) t.record = { text: tv.record.text, wins: tv.record.wins, losses: tv.record.losses }; t.rank = tv.header.rank || null; t.standingText = tv.header.standingText || null; t.live = tv.live; t.next = tv.next; t.last = tv.last; t.state = tv.live ? 'live' : tv.next ? 'upcoming' : 'idle';
    if (!t.rank) { const side = [tv.live, tv.next, tv.last && tv.last.game].filter(Boolean).map(g => usOf(g, e.id))[0]; if (side && side.rank) t.rank = side.rank; } }
  /* round 12 Q2: what the team page did not give comes from the league's own answers already asked for: the record and
     the conference place from the standings, the AP rank from the poll, the game now or next from today's slate */
  const st = !t.record || !t.standingText || (!t.rank && /^ncaa/.test(e.lk)) ? await C.src.standings(e.lk) : null; const r = rowFor(st, e.id);
  if (r && !t.record) t.record = { text: `${r.row.wins}-${r.row.losses}`, wins: r.row.wins, losses: r.row.losses };
  if (r && !t.standingText && r.group && r.group.name) t.standingText = `${ord(r.i + 1)} in the ${r.group.name}`;
  if (full && !tv) { const td = await C.src.today({ league: e.lk }); const gs = []; ((td && td.leagues) || []).forEach(l => (l.games || []).forEach(g => { if (g.home && g.away && (g.home.id === String(e.id) || g.away.id === String(e.id))) gs.push(g); }));
    t.live = gs.find(g => g.status === 'live') || null; t.next = t.live ? null : gs.find(g => g.status === 'pre') || null; const fin = gs.find(g => g.status === 'final'); if (fin) t.last = U.lastBlock(fin, e.id) || { game: fin };
    /* round 12 audit 2 M2: the last and next game from the team's own ESPN schedule when the team page did not answer */
    if (!t.live && (!t.next || !t.last)) {
      const raw = await C.src.raw(`${HW.API(L)}/teams/${e.id}/schedule`, 900000);
      const evs = ((raw && raw.events) || []).map(x => { try { return HW.parseEvent(x, L); } catch (err) { return null; } }).filter(Boolean).sort((a, b) => new Date(a.date) - new Date(b.date));
      const pk = evs.length ? U.pickGames(evs.map(g => RV._shape.gameRow(L, g, C.ctx, null))) : {};
      if (pk.live) { t.live = pk.live; t.next = null; }
      if (!t.live && !t.next && pk.next) t.next = pk.next;
      if (!t.last && pk.last) t.last = U.lastBlock(pk.last, e.id) || { game: pk.last };
    }
    t.state = t.live ? 'live' : t.next ? 'upcoming' : 'idle'; }
  /* the rank: AP first (Ray's pick). ESPN's game rows carry the AP rank of a ranked team (curatedRank), so a game on
     hand gives it on every path (round 12 audit 2 M2); then the AP poll; another poll only when the AP list does not
     reach the team, and then named */
  if (!t.rank) { const side = [t.live, t.next, t.last && t.last.game].filter(Boolean).map(g => usOf(g, e.id)).find(x => x && x.rank); if (side) t.rank = side.rank; }
  if (!t.rank && st) { const polls = st.polls && st.polls.length ? st.polls : st.rankings ? [st.rankings] : []; const ap = polls.find(p => p.key === 'ap') || polls[0];
    const at = p => (p && Array.isArray(p.rows) ? p.rows.find(x => x.team && String(x.team.id) === String(e.id)) : null);
    let pr = at(ap), poll = null; if (!pr) { const o = polls.find(p => p !== ap && at(p)); if (o) { pr = at(o); poll = o.poll || (o.key === 'coaches' ? 'Coaches Poll' : o.key); } }
    if (pr && pr.rank) { t.rank = pr.rank; t.rankPoll = poll; } if (pr && !t.record && pr.record) t.record = { text: String(pr.record), wins: null, losses: null }; }
  return t;
}
async function unitOf(C, e, g, full, f, hit) {
  const es = pairOrder(e, g); const tiles = await Promise.all(es.map(x => tile(C, x, full)));
  const u = { school: e.type === 't' && isCol(e) ? (e.t.loc || e.t.short || e.t.name) : e.t.name, college: isCol(e), matched: null, teams: tiles, go: tiles.length === 1 ? tiles[0].go : goAsk(e.t.loc || e.t.name), ask: null };
  if (f && hit && !f.bare) u.ask = es.map(x => ({ label: isCol(x) && x.twin ? gOf(x) : tname(teamModel(LEAGUES[x.lk], x.t, C.ctx)), query: requery(f, hit, x) }));
  return u;
}
const nameFor = e => norm((e.lk === 'ncaaw' && e.twin ? e.twin : e).t.name);
const gWord = e => (!isCol(e) ? '' : e.lk === 'ncaaw' ? ' women' : ' men');
const requery = (f, hit, e) => f.all.map((t, i) => (i === hit.pos ? nameFor(e) : (i > hit.pos && i < hit.pos + (hit.n || 1)) || f.skip[i] || GWORD[t] ? '' : t)).filter(Boolean).join(' ') + gWord(e);

/* ============================== injuries ============================== */
const GLOSS = [['Out', 'out', 'Will not play. Out for the season means not again this year.'], ['Doubtful', 'doubtful', 'Very unlikely to play.'], ['Questionable', 'questionable', 'A real chance either way, decided near tip-off.'],
  ['Day to day', 'dayToDay', 'A short-term problem. Could be back any game.'], ['Game-time decision', 'gameTime', 'Decided right before the game.'], ['Probable', 'probable', 'Expected to play.'], ['Cleared', 'cleared', 'Off the report and available.']];
const glossary = () => GLOSS.map(([word, key, meaning]) => ({ word, key, meaning }));
const statusKey = s => /season/i.test(s) ? 'season' : /^out$|\bout\b/i.test(s) ? 'out' : /doubt/i.test(s) ? 'doubtful' : /quest/i.test(s) ? 'questionable' : /game.?time/i.test(s) ? 'gameTime' : /day/i.test(s) ? 'dayToDay' : /prob/i.test(s) ? 'probable' : 'other';
const SEV = { season: 5, out: 4, doubtful: 3, questionable: 2, gameTime: 2, dayToDay: 1.5, probable: 1, other: 0 };
const statusWord = s => String(s || '').replace(/\bDay-To-Day\b/i, 'Day to day').replace(/\bGame Time Decision\b/i, 'Game-time decision').replace(/\bOut For Season\b/i, 'Out for the season');
function returnText(st, ymd) {
  if (/season/i.test(st)) return 'Out for the season';
  if (!ymd) return /out/i.test(st) ? 'No return date given' : null;
  const t = today(), d = RV.fmt.whenDay(ymd);
  if (ymd < U.addDays(t, -1)) return `No new date (was ${d.date})`;
  if (ymd > U.addDays(t, 150)) return 'Not before next season';
  return `Out until about ${d.date}`;   // minor 9: never "Back, Back ..." after a body part named Back
}
function injPlayer(L, x, C, ppg, logAll) {
  const a = x.athlete || {}, det = x.details || {}, st = String(x.status || '');
  const base = U.injuryRow(L, x, C.ctx, ppg); const pid = base.player && base.player.id;
  const what = [det.side && !/not specified/i.test(det.side) ? det.side : '', det.type || det.location || det.detail || ''].filter(Boolean).join(' ');
  const resting = /\b(rest|personal|coach|suspen|illness|not injury|conditioning|paternity|bereave)/i.test([what, det.detail, x.shortComment].join(' ')) && !/\b(back|knee|ankle|hamstring|foot|hip|shoulder|wrist|hand|calf|quad|groin|concussion|fracture|surgery)\b/i.test(what);
  const key = statusKey(st), logE = logAll && pid ? Object.keys(logAll).filter(k => k.startsWith(pid + ':')).map(k => logAll[k])[0] : null;
  const ret = det.returnDate ? String(det.returnDate).slice(0, 10) : null;
  const bad = /season|fracture|surgery|torn|tear|acl|achilles|rupture/i.test([what, det.detail, x.shortComment, x.longComment].join(' '));
  return { player: base.player, name: base.player ? base.player.name.full : str(a.displayName), photo: base.player ? base.player.photo : null, team: null, status: str(statusWord(st)), statusKey: key, severity: resting ? 0.2 : SEV[key], resting,
    detail: str(what) || base.detail, comment: str(x.longComment || x.shortComment), returnDate: ret ? RV.fmt.whenDay(ret) : null, returnText: returnText(st, ret), since: RV.fmt.whenDay((logE && logE.first) || (x.date ? String(x.date).slice(0, 10) : null)),
    pointsPerGame: base.pointsPerGame, serious: bad, go: base.player ? goPlayer(L.key, base.player.id) : null };
}
const SORTS = [['most severe', 'Most severe', 'severe'], ['returning soonest', 'Back soonest', 'soonest'], ['newest', 'Newest', 'newest'], ['longest out', 'Longest out', 'longest']];
function sortKey(nq) { return /\b(return|back|returning|soonest|come back)\b/.test(nq) ? 'soonest' : /\b(newest|latest|recent|new|just|this week|happened)\b/.test(nq) ? 'newest' : /\b(longest|oldest|earliest)\b/.test(nq) ? 'longest' : /\b(least|mild|minor)\b/.test(nq) ? 'least' : 'severe'; }
function sortInj(rows, how) {
  const t = today(), y = r => (r.returnDate ? r.returnDate.ymd : '9999'), s = r => (r.since ? r.since.ymd : '');
  if (how === 'soonest') return rows.slice().sort((a, b) => (y(a) < y(b) ? -1 : y(a) > y(b) ? 1 : 0));
  if (how === 'newest') return rows.slice().sort((a, b) => (s(b) < s(a) ? -1 : s(b) > s(a) ? 1 : 0));
  if (how === 'longest') return rows.slice().sort((a, b) => ((s(a) || '9999') < (s(b) || '9999') ? -1 : 1));
  if (how === 'least') return rows.slice().sort((a, b) => a.severity - b.severity);
  const days = r => { if (!r.returnDate) return r.severity >= 4 ? 45 : 3; return Math.max(0, Math.round((Date.parse(r.returnDate.ymd + 'T12:00:00Z') - Date.parse(t + 'T12:00:00Z')) / 864e5)); };
  const score = r => r.severity * 1000 + Math.min(999, days(r) + (r.serious ? 400 : 0));
  return rows.slice().sort((a, b) => score(b) - score(a) || String(a.name).localeCompare(String(b.name)));
}
/* one league's report: RV.injuries when vm.js has it, else ESPN's league report with RIVL's own log folded in */
async function leagueInjuries(C, lk, teamFilter) {
  const L = LEAGUES[lk];
  /* RV.injuries (vm.js): rows[] with player, team, status, detail, comment, longComment, returnDate, firstSeen, date and
     pointsPerGame. Mapped here onto this file's own row (statusKey, severity on this file's scale, resting, returnText). */
  let viaRv = null;
  if (typeof RV.injuries === 'function') { try { const v = await C.src.injuries({ league: lk }); if (v && !v.error && Array.isArray(v.rows)) {
    viaRv = { rows: v.rows.filter(r => !teamFilter || teamFilter(r.team || {})).map(r => { const st = String(r.status || ''), key = statusKey(st), what = String(r.detail || '');
      const resting = /\b(rest|personal|coach|suspen|illness|not injury|conditioning|paternity|bereave)/i.test([what, r.comment].join(' ')) && !/\b(back|knee|ankle|hamstring|foot|hip|shoulder|wrist|hand|calf|quad|groin|concussion|fracture|surgery)\b/i.test(what);
      const ret = r.returnDate ? r.returnDate.ymd : null;
      return { player: r.player, name: r.player ? r.player.name.full : null, photo: r.player ? r.player.photo : null, team: r.team || null, status: str(statusWord(st)), statusKey: key, severity: resting ? 0.2 : SEV[key], resting,
        detail: str(what), comment: str(r.longComment || r.comment), returnDate: r.returnDate || null, returnText: returnText(st, ret), since: r.firstSeen || r.date || null, pointsPerGame: r.pointsPerGame,
        serious: /season|fracture|surgery|torn|tear|acl|achilles|rupture/i.test([what, r.comment, r.longComment].join(' ')), go: r.player ? goPlayer(lk, r.player.id) : null }; }),
      source: 'The league\'s official injury report; dates from RIVL\'s own log' }; } } catch (e) { viaRv = null; /* fall through to the feed */ } }
  const [inj, log, hub] = await Promise.all([viaRv ? null : C.src.injuriesRaw(lk), C.src.file('injuries.json'), C.src.file('leaders.json')]);
  if (!inj && !viaRv) return null;
  const all = (log && log.leagues && log.leagues[lk] && log.leagues[lk].all) || {}, ppg = U.ppgMap(hub, lk), rows = [];
  if (viaRv) rows.push(...viaRv.rows); else Object.entries(inj.byTeam || {}).forEach(([tid, t]) => { const team = teamModel(L, Object.assign({ id: tid }, (C.I.idx[lk] && C.I.idx[lk].byId[tid]) || { name: t.name }), C.ctx);
    if (teamFilter && !teamFilter(team)) return; (t.list || []).forEach(x => { const r = injPlayer(L, x, C, ppg, all); r.team = team; rows.push(r); }); });
  let logOut = null; if (log && log.leagues && log.leagues[lk]) { const es = Object.values(all).filter(e => !teamFilter || teamFilter({ id: String(e.team && e.team.id) }));
    const since = Object.values(all).map(e => (e.log && e.log[0] && e.log[0].d) || e.first || '').filter(Boolean).sort()[0] || null;
    logOut = { since: since ? RV.fmt.whenDay(since) : null, listings: es.length, players: new Set(es.map(e => e.pid)).size, cleared: es.filter(e => e.cleared).sort((a, b) => String(b.cleared).localeCompare(String(a.cleared))).slice(0, 5).map(e => ({ name: str(e.name), what: str(e.what), date: RV.fmt.whenDay(String(e.cleared).slice(0, 10)) })) }; }
  return { rows, log: logOut, source: 'The league\'s official injury report' + (logOut ? '; dates from RIVL\'s own log' : '') };
}
function report(lk, title, rows, how, extra) {
  const sorted = sortInj(rows, how), out = sorted.filter(r => !r.resting && r.severity >= 4).length, q = sorted.filter(r => !r.resting && r.severity > 0 && r.severity < 4).length, rest = sorted.filter(r => r.resting).length;
  const teams = []; sorted.forEach(r => { const k = r.team ? r.team.id : '?'; let t = teams.find(x => (x.team ? x.team.id : '?') === k); if (!t) teams.push(t = { team: r.team, game: null, players: [] }); t.players.push(r); });
  const line = sorted.length ? `${plural(sorted.length, 'player')} listed${out ? `, ${out} out` : ''}${q ? `, ${q} day to day or questionable` : ''}${rest ? `, ${rest} resting or away` : ''}.` : null;
  return Object.assign({ league: lk, leagueLabel: LABEL(lk), title, line, counts: { listed: sorted.length, out, questionable: q, resting: rest }, teams, players: sorted, log: null, note: null }, extra || {});
}
async function injuriesAns(C, f, nq, opts) {
  const o = opts || {}, how = sortKey(nq), team = o.team || null, mine = /\b(my|mine|our)\b/.test(nq) && !team;
  const wantsGloss = /\b(mean|means|meaning|what is|whats|define|explain|glossary|key|legend)\b/.test(nq) || /^ ?(dtd|quest|questionable|doubtful|probable|gtd|day to day) ?$/.test(nq);
  const named = leagueIn(nq), sorts = SORTS.map(([k, label, key]) => ({ key, label, query: `${team ? tname(teamModel(LEAGUES[team.lk], team.t, C.ctx)) + ' ' : mine ? 'my ' : named && named !== 'college' ? LABEL(named) + ' ' : ''}injuries ${k}`, on: key === how }));
  const base = { scope: team ? 'team' : mine ? 'mine' : o.tonight ? 'tonight' : 'league', sort: how, sorts, glossary: wantsGloss ? glossary() : null, reports: [] };
  if (team && isCol(team)) {
    const tm = teamModel(LEAGUES[team.lk], team.t, C.ctx);
    return A('injuries', `${tshort(tm)} injuries`, Object.assign(base, { team: tm, line: `College teams do not publish an injury report, so there is no list for ${tname(tm)}.`, note: 'Only the NBA and WNBA post official injury reports. College injuries show up in team news, which RIVL does not read for this.', go: goTeam(tm) }));
  }
  if (named === 'college' || named === 'ncaam' || named === 'ncaaw') return A('injuries', 'College injuries', Object.assign(base, { line: 'College teams do not publish an injury report.', note: 'Only the NBA and WNBA post official injury reports.' }));
  const lks = team ? [team.lk] : named ? [named] : ['nba', 'wnba'];
  const myIds = new Set(C.ctx.follows.teams.map(t => t.league + ':' + t.id));
  let playing = null;
  if (o.tonight) { const tv = await C.src.today({}); playing = {}; ((tv && tv.leagues) || []).forEach(l => l.games.forEach(g => { if (g.status === 'final') return; [g.home, g.away].forEach(s => { if (s.id) playing[l.league + ':' + s.id] = g; }); })); }
  const filt = lk => team ? (t => String(t.id) === team.id) : mine ? (t => myIds.has(lk + ':' + t.id)) : playing ? (t => !!playing[lk + ':' + t.id]) : null;
  for (const lk of lks) {
    const L = LEAGUES[lk]; const title = team ? `${tshort(teamModel(L, team.t, C.ctx))} injuries` : mine ? `Injuries on your ${LABEL(lk)} teams` : playing ? `${LABEL(lk)}: out or in doubt tonight` : `${LABEL(lk)} injury report`;
    let got = await leagueInjuries(C, lk, filt(lk));
    if (!got && team) { const tv = await C.src.team(team.lk, team.id); if (tv) got = { rows: tv.injuries.map(i => Object.assign({ name: i.player ? i.player.name.full : null, photo: i.player ? i.player.photo : null, team: tv.header.team, statusKey: statusKey(i.status), severity: SEV[statusKey(i.status)], resting: false, returnText: returnText(i.status || '', i.returnDate && i.returnDate.ymd), since: i.date, go: i.player ? goPlayer(lk, i.player.id) : null }, i)), log: null, source: 'The team page' }; }
    if (!got) { base.reports.push(report(lk, title, [], how, { line: unavailable(`The ${LABEL(lk)} injury report`), note: null })); continue; }
    let rows = got.rows; if (playing) rows = rows.filter(r => r.severity >= 2 && !r.resting);
    const rep = report(lk, title, rows, how, { log: got.log });
    if (playing) rep.teams.forEach(t => { t.game = t.team ? playing[lk + ':' + t.team.id] || null : null; });
    if (!rows.length) rep.line = team ? `No ${tshort(teamModel(L, team.t, C.ctx))} players are on the injury report.` : mine ? 'No one on your teams is on the injury report.' : playing ? `No one on a team playing tonight is listed out or in doubt.` : L.offseason ? `The ${LABEL(lk)} season is over, so its report is empty.` : 'The report is empty right now.';
    if (/\b(last (year|season))\b/.test(nq) && got.log) rep.note = `RIVL's own log starts ${got.log.since ? got.log.since.date : 'this season'}, so last season is not in it.`;
    rep.source = got.source; base.reports.push(rep);
  }
  const first = base.reports[0] || {};
  const title = team ? first.title : base.reports.length > 1 ? (playing ? 'Out or in doubt tonight' : 'Injury reports') : first.title;
  const line = base.reports.map(r => (base.reports.length > 1 ? `${r.leagueLabel}: ` : '') + (r.line || '')).join(' ');
  return A('injuries', title, Object.assign(base, { line, source: first.source || 'League injury reports', go: team ? goTeam(teamModel(LEAGUES[team.lk], team.t, C.ctx)) : null }));
}
async function injuryOne(C, e) {
  const L = LEAGUES[e.lk]; const pl = hubPlayer(L, e.p, C.ctx), tm = e.team ? teamModel(L, e.team, C.ctx) : null;
  if (!L.hasInjuries) return A('injury', `${pl.name.full}: status`, { player: pl, team: tm, onReport: false, injury: null, line: `College teams do not publish an injury report, so RIVL cannot say whether ${pl.name.full} is hurt.`, note: 'Only the NBA and WNBA post official injury reports.', go: goPlayer(e.lk, e.id) });
  const got = await leagueInjuries(C, e.lk, null); const x = got ? got.rows.find(r => r.player && r.player.id === e.id) : null;
  if (!got) return A('injury', `${pl.name.full}: status`, { player: pl, team: tm, onReport: false, injury: null, line: unavailable('The injury report'), go: goPlayer(e.lk, e.id) });
  if (!x) return A('injury', `${pl.name.full}: available`, { player: pl, team: tm, onReport: false, injury: null, line: `${pl.name.full} is not on the injury report.`, source: got.source, go: goPlayer(e.lk, e.id) });
  return A('injury', `${pl.name.full}: ${x.status || 'listed'}`, { player: pl, team: tm, onReport: true, injury: x, line: `${pl.name.full} is listed ${String(x.status || 'out').toLowerCase()}${x.detail ? ` with a ${x.detail.toLowerCase()} injury` : ''}. ${x.returnText ? x.returnText + '.' : ''}`.trim(), source: got.source, go: goPlayer(e.lk, e.id) });
}

/* ============================== games ============================== */
async function gameOfTeam(C, e, when) {
  const tv = await C.src.team(e.lk, e.id); if (!tv) return { tv: null, g: null };
  const rows = tv.schedule.map(s => s.game);
  if (!when || when.last) return { tv, g: tv.live || (tv.last && tv.last.game) || null };
  if (when.next) return { tv, g: tv.live || tv.next };
  return { tv, g: rows.find(g => g.start && g.start.ymd === when.ymd) || null };
}
function teamTotals(gv, side) {
  if (!gv || !gv.teamStats || !gv.teamStats.length) return null; const other = side === 'home' ? 'away' : 'home';
  const want = ['fieldGoals', 'fieldGoalPct', 'threePointFieldGoals', 'threePointFieldGoalPct', 'freeThrows', 'rebounds', 'assists', 'turnovers', 'pointsInPaint', 'fastBreakPoints'];
  const rows = want.map(k => gv.teamStats.find(s => s.key === k)).filter(Boolean).map(s => ({ key: s.key, label: s.label, unit: s.unit, us: s[side] ? s[side].text : null, them: s[other] ? s[other].text : null }));
  return rows.length ? rows : null;
}
async function scoreAns(C, e, nq, when) {
  const L = LEAGUES[e.lk]; const { tv, g } = await gameOfTeam(C, e, when); const tm = tv ? tv.header.team : teamModel(L, e.t, C.ctx);
  if (!g) return A('score', `${tshort(tm)}`, { team: tm, game: null, isHome: null, opponent: null, result: null, totals: null, line: !tv ? unavailable('The team page') : when && when.ymd ? `No ${tname(tm)} game ${when.word}.${tv.next ? ` Next: ${vsWord(tv.next, e.id)} ${tshort(oppOf(tv.next, e.id))}, ${whenText(tv.next)}.` : ''}` : `No ${tname(tm)} game yet this season.`, go: goTeam(tm) });
  if (g.status === 'pre' || g.status === 'postponed' || g.status === 'delayed') return nextGameAns(C, e, g, tm);
  const us = usOf(g, e.id), them = oppOf(g, e.id), live = g.status === 'live', won = us.score > them.score, tied = us.score === them.score;
  const verb = live ? (tied ? 'are tied with' : won ? 'lead' : 'trail') : won ? 'beat' : 'lost to';
  const wantsBox = /\b(box|shooting|shot|shots|field goal|fg|threes|3 point|rebounds|assists|turnovers|stats)\b/.test(nq);
  const gv = wantsBox || live ? await C.src.game(g.league, g.id) : null; const side = g.home.id === String(e.id) ? 'home' : 'away';
  const day = g.start ? (g.start.relative === 'Yesterday' ? 'last night' : g.start.relative === 'Today' ? 'tonight' : g.start.day) : '';
  const line = `${tname(tm)} ${verb} ${tname(them)} ${us.score}-${them.score}${live ? `, ${g.clock ? g.clock.text : 'live'}` : day ? ` ${/^(last night|tonight)$/.test(day) ? day : 'on ' + day}` : ''}.`;
  return A('score', live ? `${tshort(tm)}: live` : `${tshort(tm)}: ${won ? 'won' : 'lost'} ${us.score}-${them.score}`, { team: tm, game: gv ? gv.header : g, isHome: side === 'home', opponent: them, result: live ? null : { won, text: `${won ? 'W' : 'L'} ${us.score}-${them.score}` }, totals: teamTotals(gv, side), line, source: 'ESPN', go: goGame(g) });
}
/* A game's win chance in a search answer is exactly the game page's (Ray, Dec 5: Search answers win chance questions;
   rows and cards carry none) */
const pageChance = gv => (gv && gv.winChance && !gv.winChance.final && isFinite(gv.winChance.homePct) ? gv.winChance : null);
async function nextGameAns(C, e, g0, tm0) {
  const L = LEAGUES[e.lk]; let g = g0, tm = tm0;
  if (!g) { const tv = await C.src.team(e.lk, e.id); tm = tv ? tv.header.team : teamModel(L, e.t, C.ctx); g = tv ? tv.live || tv.next : null;
    if (!g) return A('nextGame', `${tshort(tm)}: next game`, { team: tm, game: null, isHome: null, opponent: null, tv: null, line: tv ? `No next game is listed for ${tname(tm)} yet.` : unavailable('The team page'), go: goTeam(tm) }); }
  if (g.status === 'live' || g.status === 'final') return scoreAns(C, e, '', { last: true });
  const gv = await C.src.game(g.league, g.id); const row = gv ? gv.header : g; const opp = oppOf(row, e.id), home = row.home.id === String(e.id);
  /* the game page's own number (RV.game, made by chanceOf from the same summary): no other source, no extra request */
  const wc = pageChance(gv), mine = wc ? (home ? wc.homePct : wc.awayPct) : null; const tvs = row.tv && (row.tv.national.length ? row.tv.national : row.tv.local);
  const line = `${tname(tm)} ${home ? 'host' : 'play at'} ${tname(opp)} ${whenText(row)}${tvs && tvs.length ? ` on ${listWords(tvs)}` : ''}.${mine != null ? ` RIVL gives ${tshort(tm)} a ${mine}% chance to win.` : ''}`;
  return A('nextGame', `${tshort(tm)}: next game`, { team: tm, game: row, isHome: home, opponent: opp, tv: row.tv, line, source: mine != null ? 'RIVL forecast' : 'ESPN schedule', go: goGame(row) });
}
/* a win chance question: the words that ask one (never a betting answer: "odds" is read as "chance") */
const CHANCE = /\b(chance|chances|odds|probability|predict|prediction|predictions|forecast|favou?red|favorite|favourite|who wins|who will win|who s gonna win|who s going to win|will (the )?\S+( \S+)? win|can (the )?\S+( \S+)? win|going to win|gonna win|win tonight|win today)\b/;
/** meetToday(C, a, b) -> a's game with b that is live or on today's date, else null */
async function meetToday(C, a, b) {
  const tv = await C.src.team(a.lk, a.id); const g = tv ? tv.live || tv.next : null;
  if (!g || !g.home || !g.away || String(oppOf(g, a.id).id) !== String(b.id)) return null;
  return g.status === 'live' || (g.start && (g.start.relative === 'Today' || g.start.ymd === today())) ? g : null;
}
async function chanceAns(C, e, f) {
  /* a school with two teams and no gender word: the one playing now or soonest (the followed one on a tie) */
  let pick = e;
  if (isCol(e) && e.twin && !f.g) {
    const both = [e, e.twin]; const tvs = await Promise.all(both.map(x => C.src.team(x.lk, x.id)));
    const when = tv => (!tv ? Infinity : tv.live ? -Infinity : tv.next && tv.next.start && tv.next.start.iso ? Date.parse(tv.next.start.iso) : Infinity);
    const a = when(tvs[0]), b = when(tvs[1]); if (b < a || (b === a && followed(e.twin) && !followed(e))) pick = e.twin;
  }
  const L = LEAGUES[pick.lk]; const tv = await C.src.team(pick.lk, pick.id); const tm = tv ? tv.header.team : teamModel(L, pick.t, C.ctx);
  const g = tv ? tv.live || tv.next : null;
  if (!g || g.status !== 'live') return nextGameAns(C, pick, g, g ? tm : undefined);
  const a = await scoreAns(C, pick, '', { last: true }); const gv = await C.src.game(g.league, g.id); const wc = pageChance(gv);
  if (wc && a && a.game) { const home = String(gv.header.home.id) === String(pick.id); a.line += ` RIVL gives ${tshort(tm)} a ${home ? wc.homePct : wc.awayPct}% chance to win.`; a.source = 'ESPN, RIVL forecast'; a.game = gv.header; }
  return a;
}
async function scheduleAns(C, e) {
  const L = LEAGUES[e.lk]; const tv = await C.src.team(e.lk, e.id); const tm = tv ? tv.header.team : teamModel(L, e.t, C.ctx);
  if (!tv) return A('schedule', `${tshort(tm)}: schedule`, { team: tm, games: [], last: null, line: unavailable('The team page'), go: goTeam(tm) });
  const games = tv.schedule.filter(s => s.game.status !== 'final').slice(0, 5);
  return A('schedule', `${tshort(tm)}: schedule`, { team: tm, games, last: tv.last, line: games.length ? `Next: ${vsWord(games[0].game, e.id)} ${tname(games[0].opponent)}, ${whenText(games[0].game)}.` : 'No more games are scheduled yet.', source: 'ESPN schedule', go: goTeam(tm) });
}
async function channelAns(C, e) {
  const L = LEAGUES[e.lk]; const tv = await C.src.team(e.lk, e.id); const tm = tv ? tv.header.team : teamModel(L, e.t, C.ctx); const g = tv ? tv.live || tv.next : null;
  if (!g) return A('channel', `${tshort(tm)}: where to watch`, { team: tm, game: null, tv: null, line: tv ? `No upcoming ${tname(tm)} game is listed.` : unavailable('The team page'), go: goTeam(tm) });
  const gv = await C.src.game(g.league, g.id); const row = gv ? gv.header : g; const t = row.tv || { label: null, national: [], local: [] }; const names = [...(t.national || []), ...(t.local || [])];
  return A('channel', `${tshort(tm)}: where to watch`, { team: tm, game: row, tv: t, line: names.length ? `${tname(tm)} ${row.status === 'live' ? 'are on' : vsWord(row, e.id) === 'vs' ? 'host' : 'play at'} ${row.status === 'live' ? listWords(names) + ' now' : `${tname(oppOf(row, e.id))} ${whenText(row)} on ${listWords(names)}`}.` : `No channel is listed yet for ${tname(tm)} ${vsWord(row, e.id)} ${tname(oppOf(row, e.id))}, ${whenText(row)}.`, note: names.length ? null : 'ESPN adds the channel closer to the game.', source: 'ESPN schedule', go: goGame(row) });
}
async function playerGameAns(C, e, nq, when) {
  const L = LEAGUES[e.lk]; const pl = hubPlayer(L, e.p, C.ctx); if (!e.team) return null;
  const te = { type: 't', lk: e.lk, id: String(e.team.id), t: e.team };
  const { tv, g } = await gameOfTeam(C, te, when); const tm = tv ? tv.header.team : teamModel(L, e.team, C.ctx);
  if (!g) return A('playerGame', `${pl.name.full}`, { player: pl, team: tm, game: null, played: false, reason: null, stats: null, line: when && when.ymd ? `No ${tname(tm)} game ${when.word}.` : `No ${tname(tm)} game found.`, go: goPlayer(e.lk, e.id) });
  if (g.status === 'pre') return nextGameAns(C, te, g, tm);
  const gv = await C.src.game(g.league, g.id); const box = gv && gv.box; const side = box ? [box.home, box.away].find(s => s.players.some(p => p.player && p.player.id === e.id)) : null; const bp = side ? side.players.find(p => p.player && p.player.id === e.id) : null;
  const day = g.start ? (g.start.relative === 'Yesterday' ? 'last night' : g.start.relative === 'Today' ? 'tonight' : 'on ' + g.start.day) : '';
  if (!bp) return A('playerGame', pl.name.full, { player: pl, team: tm, game: g, played: false, reason: null, stats: null, line: gv ? `${pl.name.full} is not in the box score ${day}.` : unavailable('The box score'), go: goGame(g) });
  if (!bp.played) return A('playerGame', pl.name.full, { player: pl, team: tm, game: gv.header, played: false, reason: bp.reason, stats: null, line: `${pl.name.full} did not play ${day}${bp.reason ? ` (${bp.reason.toLowerCase()})` : ''}.`, go: goGame(g) });
  const s = Object.assign({}, bp.stats), fg = /^(\d+)-(\d+)$/.exec(s.fg || ''), tp = /^(\d+)-(\d+)$/.exec(s.tp || ''), ft = /^(\d+)-(\d+)$/.exec(s.ft || ''); s.missed = fg ? +fg[2] - +fg[1] : null;
  let line = `${pl.name.full} had ${s.pts} points, ${s.reb} rebounds and ${s.ast} assists ${day}${fg ? `, shooting ${fg[1]} of ${fg[2]}` : ''}${tp ? `, ${tp[1]} of ${tp[2]} from three` : ''}${ft ? `, ${ft[1]} of ${ft[2]} at the line` : ''}.`;
  if (/\b(miss|missed|misses)\b/.test(nq) && fg) line = `${pl.name.full} missed ${s.missed} of ${fg[2]} shots ${day}. ` + line;
  else if (/\b(take|took|attempt|attempts|shots)\b/.test(nq) && fg) line = `${pl.name.full} took ${fg[2]} shots ${day} and made ${fg[1]}. ` + line;
  const shots = gv.shots && gv.shots.trusted ? gv.shots.list.filter(x => x.playerId === e.id) : null;
  return A('playerGame', `${pl.name.full}: ${s.pts} points`, { player: pl, team: tm, game: gv.header, played: true, reason: null, stats: s, shots: shots && shots.length ? { hoop: gv.shots.hoop, list: shots, made: shots.filter(x => x.made).length } : null, line, source: 'ESPN box score', go: goGame(g) });
}
/* the day's games in every league, followed teams first; "who won last night", "games tomorrow", "NBA scores" */
async function slateAns(C, nq, when) {
  const ymd = when && when.ymd ? when.ymd : today(), word = when && when.ymd ? when.word : 'tonight';
  let lks = LKS.slice(); const only = (re, keep) => { if (re.test(nq)) { const x = lks.filter(keep); if (x.length) lks = x; } };
  only(/ wnba /, k => k === 'wnba'); only(/ nba /, k => k === 'nba'); only(/ (college|ncaa|ncaam|ncaaw) /, k => /^ncaa/.test(k));
  only(/ (women|womens|wbb|ladies|girls) /, k => k === 'wnba' || k === 'ncaaw'); only(/ (men|mens|mbb) /, k => k === 'nba' || k === 'ncaam');
  const tv = await C.src.today(ymd === today() ? {} : { date: ymd });
  if (!tv) return A('slate', `Games ${word}`, { day: RV.fmt.whenDay(ymd), word, counts: { total: 0, live: 0, final: 0, upcoming: 0 }, mine: [], leagues: [], line: unavailable('The scoreboard'), go: { to: 'scores', date: ymd, league: null } });
  const ls = tv.leagues.filter(l => lks.includes(l.league) || (l.league === 'unrivaled' && lks.includes('wnba') && !/ nba | college /.test(nq)));
  const rank = g => (g.status === 'live' ? 0 : g.status === 'pre' ? 1 : 2), byTime = (a, b) => rank(a) - rank(b) || String(a.start && a.start.iso).localeCompare(String(b.start && b.start.iso));
  const all = ls.flatMap(l => l.games), mine = all.filter(g => g.followed).sort(byTime);
  const leagues = ls.filter(l => l.games.length).map(l => { const rest = l.games.filter(g => !g.followed).sort(byTime); return { league: l.league, label: l.label, games: rest.slice(0, 6), more: Math.max(0, rest.length - 6), total: l.games.length }; });
  const counts = { total: all.length, live: all.filter(g => g.status === 'live').length, final: all.filter(g => g.status === 'final').length, upcoming: all.filter(g => g.status === 'pre').length };
  const per = ls.filter(l => l.games.length).map(l => `${l.games.length} ${l.label}`), past = ymd < today();
  let line = all.length ? (per.length === 1 ? `${per[0]} ${all.length === 1 ? 'game' : 'games'} ${word}.` : `${plural(all.length, 'game')} ${word}: ${listWords(per)}.`) + (mine.length ? ` Your teams ${past ? 'played' : 'play'} in ${mine.length}.` : '') : `No games ${word} in ${listWords(lks.map(LABEL))}.`;
  if (past && all.length) { const fin = all.filter(g => g.status === 'final' && g.home.score != null).slice(0, 3).map(g => { const w = g.home.winner ? g.home : g.away, l = w === g.home ? g.away : g.home; return `${w.short} beat ${l.short} ${w.score}-${l.score}`; }); if (fin.length) line += ` ${fin.join('. ')}.`; }
  return A('slate', past ? `Results ${word}` : `Games ${word}`, { day: RV.fmt.whenDay(ymd), word, counts, mine, leagues, line, source: 'ESPN scoreboard', go: { to: 'scores', date: ymd, league: lks.length === 1 ? lks[0] : null } });
}

/* ============================== leaders, standings, records ============================== */
const CATS = [[/\b(three|3 ?point|3pt|3s|threes|shooter|3 pointers?)\b/, 'tpm', 'Threes made'], [/\b(point|points|scor\w*|ppg)\b/, 'pts', 'Points'], [/\b(rebound\w*|boards?|rpg)\b/, 'reb', 'Rebounds'], [/\b(assist\w*|apg|passer|playmak\w*)\b/, 'ast', 'Assists'], [/\b(steal\w*|spg)\b/, 'stl', 'Steals'], [/\b(block\w*|bpg|rim protect\w*)\b/, 'blk', 'Blocks'], [/\b(field goal|fg|efficien\w*)\b/, 'fgPct', 'Field goal percentage'], [/\b(free throw\w*|ft)\b/, 'ftPct', 'Free throw percentage']];
const catOf = nq => { const c = CATS.find(x => x[0].test(nq)); if (!c) return null; return c[1] === 'tpm' && /\b(percent(age)?|pct)\b/.test(nq) ? 'tpPct' : c[1] === 'fgPct' && /\b(made|makes)\b/.test(nq) ? 'fgPct' : c[1]; };
async function leadersAns(C, nq) {
  let lk = leagueIn(nq) || 'nba'; if (lk === 'college') lk = 'ncaam';
  const stat = catOf(nq) || 'pts', rookies = /\brookie/.test(nq);
  const v = await C.src.leaders(lk, { stat, rookies, limit: 10 }); if (!v || v.empty) return A('leaders', `${LABEL(lk)} leaders`, { league: lk, leagueLabel: LABEL(lk), stat: null, rookies, rows: [], line: unavailable('The leader list'), go: { to: 'leaders', league: lk, stat, rookies } });
  const top = v.rows[0], rk = rookies && !v.rookies;
  const line = `${top.player.name.full} leads ${v.rookies ? LEAGUE_PHRASE[lk] + ' rookies' : LEAGUE_PHRASE[lk]} with ${top.text} ${v.stat.unit === 'pct' ? v.stat.long.toLowerCase() : v.stat.long.toLowerCase() + ' a game'}${v.seasonFinal ? ` (the ${v.season} season, which is over)` : ''}.`;
  return A('leaders', `${LABEL(lk)}${v.rookies ? ' rookie' : ''} leaders: ${v.stat.long}`, { league: lk, leagueLabel: LABEL(lk), stat: v.stat, rookies: v.rookies, season: v.season, seasonFinal: v.seasonFinal, qualifier: v.qualifier, rows: v.rows, line,
    note: rk ? `The ${LABEL(lk)} list does not mark rookies, so this is every player.` : null, source: 'ESPN season stats, kept in RIVL\'s data file', go: { to: 'leaders', league: lk, stat: v.stat.key, rookies: v.rookies } });
}
async function nightLeadersAns(C, nq, when) {
  let lk = leagueIn(nq) || 'nba'; if (lk === 'college') lk = 'ncaam'; const L = LEAGUES[lk];
  const night = await C.src.file('night.json'); const days = (night && night.lg && night.lg[lk] && night.lg[lk].days) || [];
  const want = when && when.ymd ? days.find(d => d.d === when.ymd) : days[0];
  const stat = ['pts', 'reb', 'ast'].includes(catOf(nq)) ? catOf(nq) : 'pts', label = { pts: 'points', reb: 'rebounds', ast: 'assists' }[stat];
  if (!want || !(want.top || []).length) return null;
  const idx = C.I.idx[lk] || { byId: {} }; const tmOf = id => (idx.byId[String(id)] ? teamModel(L, idx.byId[String(id)], C.ctx) : null);
  const rows = want.top.slice().sort((a, b) => (b[stat] || 0) - (a[stat] || 0)).slice(0, 10).map((x, i) => { const tm = tmOf(x.tid), opp = x.op && idx.byAbbr[String(x.op).toUpperCase()] ? teamModel(L, idx.byAbbr[String(x.op).toUpperCase()], C.ctx) : null;
    return { rank: i + 1, player: Object.assign({ id: String(x.id), league: lk, name: RV.fmt.name(x.n) }, U.photoOf(L, x.id, x.hs), { position: str(x.pos), jersey: null, followed: U.hasPlayer(C.ctx, lk, String(x.id)) }), team: tm, opponent: opp, value: x[stat] || 0, text: String(x[stat] || 0), line: { pts: x.pts, reb: x.reb, ast: x.ast }, won: !!x.w, score: str(x.sc), gameId: str(x.e), go: goPlayer(lk, x.id) }; });
  const day = RV.fmt.whenDay(want.d), word = day.relative === 'Yesterday' ? 'last night' : day.relative === 'Today' ? 'tonight' : 'on ' + day.date, top = rows[0];
  return A('nightLeaders', `${LABEL(lk)}: most ${label} ${word}`, { league: lk, leagueLabel: LABEL(lk), day, stat, rows, line: `${top.player.name.full} had the most ${label} ${word}, ${top.value}${top.opponent ? ` against ${top.opponent.short}` : ''}.`, source: 'Box scores, kept in RIVL\'s nightly file', go: { to: 'scores', date: want.d, league: lk } });
}
const CONF = [['sec', 'southeastern'], ['acc', 'atlantic coast'], ['big ten', 'big ten'], ['big 10', 'big ten'], ['b1g', 'big ten'], ['big 12', 'big 12'], ['big twelve', 'big 12'], ['big east', 'big east'], ['pac 12', 'pac 12'], ['mountain west', 'mountain west'], ['wcc', 'west coast'], ['west coast', 'west coast'], ['a 10', 'atlantic 10'], ['atlantic 10', 'atlantic 10'], ['aac', 'american'], ['american athletic', 'american'], ['ivy', 'ivy'], ['missouri valley', 'missouri valley'], ['mvc', 'missouri valley'], ['sun belt', 'sun belt'], ['big sky', 'big sky'], ['conference usa', 'conference usa'], ['cusa', 'conference usa'], ['mac', 'mid american'], ['big west', 'big west'], ['horizon', 'horizon'], ['patriot', 'patriot'], ['southland', 'southland'], ['swac', 'southwestern'], ['meac', 'mid eastern'], ['caa', 'coastal'], ['america east', 'america east'], ['summit', 'summit'], ['southern', 'southern conference'], ['ohio valley', 'ohio valley'], ['wac', 'western athletic'], ['asun', 'asun'], ['big south', 'big south'], ['nec', 'northeast'], ['maac', 'metro atlantic']];
const PROGROUP = [['eastern', 'east'], ['east', 'east'], ['western', 'west'], ['west', 'west']];
function groupWord(nq) { for (const [w, g] of CONF) if (new RegExp(`\\b${w}\\b`).test(nq)) return { word: w, key: g, college: true }; for (const [w, g] of PROGROUP) if (new RegExp(`\\b${w}\\b`).test(nq)) return { word: w, key: g, college: false }; return null; }
const groupHit = (g, gw) => { const n = norm(g.name), a = norm(g.abbr || ''); return n.includes(gw.key) || a === norm(gw.word) || a.replace(/ /g, '') === norm(gw.word).replace(/ /g, '') || (gw.key === 'east' && /^east/.test(n)) || (gw.key === 'west' && /^west/.test(n)); };
async function standingsAns(C, nq, f) {
  const gw = groupWord(nq); let lk = leagueIn(nq);
  let lks = lk && lk !== 'college' ? [lk] : (gw && gw.college) || lk === 'college' ? null : ['nba'];
  if (!lks) { const g = f.g; lks = g === 'w' ? ['ncaaw'] : g === 'm' ? ['ncaam'] : ['ncaaw', 'ncaam']; }
  if (lks.length === 2) { const fw = C.ctx.follows.teams.some(t => t.league === 'ncaaw'), fm = C.ctx.follows.teams.some(t => t.league === 'ncaam'); if (fm && !fw) lks = ['ncaam', 'ncaaw']; }
  const tables = []; let poll = null, note = null;
  for (const k of lks) { const v = await C.src.standings(k); if (!v) continue;
    const gs = gw ? v.groups.filter(g => groupHit(g, gw)) : /^ncaa/.test(k) ? [] : v.groups;
    gs.forEach(g => tables.push({ league: k, leagueLabel: LABEL(k), gender: U.genderOf(k), group: { id: g.id, name: g.name, abbr: g.abbr }, rows: g.rows, go: { to: 'standings', league: k, group: g.id } }));
    if (/^ncaa/.test(k) && !gw) { poll = poll || (v.rankings ? Object.assign({ league: k, leagueLabel: LABEL(k) }, v.rankings) : null); note = 'College standings come one conference at a time. Name one, such as "SEC standings" or "Big Ten women standings". Here is the poll.'; } }
  if (!tables.length && !poll) return A('standings', gw ? `${gw.word.toUpperCase()} standings` : 'Standings', { tables: [], poll: null, line: gw ? `No ${gw.word.toUpperCase()} table was found${lks.length === 1 ? ` in ${LABEL(lks[0])}` : ''}.` : unavailable('The standings'), go: { to: 'standings', league: lks[0], group: null } });
  const t0 = tables[0], lead = t0 && t0.rows[0];
  const line = t0 && lead ? tables.map(t => `${t.rows[0] ? `${tname(t.rows[0].team)} lead${tables.length > 1 ? ` the ${t.group.abbr || t.group.name}${t.gender ? ' ' + t.gender : ''}` : ''} at ${t.rows[0].wins}-${t.rows[0].losses}` : ''}`).filter(Boolean).slice(0, 2).join('. ') + '.' : poll && poll.rows[0] ? `${tname(poll.rows[0].team)} are No. 1 in the ${poll.poll || 'poll'}.` : null;
  const title = t0 ? (gw ? `${t0.group.abbr || t0.group.name} standings${lks.length === 1 && U.genderOf(lks[0]) ? ', ' + U.genderOf(lks[0]) : ''}` : `${t0.leagueLabel} standings`) : `${poll.leagueLabel}: ${poll.poll || 'poll'}`;
  return A('standings', title, { tables, poll, line, note, source: 'ESPN standings', go: t0 ? t0.go : { to: 'standings', league: lks[0], group: null } });
}
async function rankingsAns(C, nq, f) {
  let lk = leagueIn(nq); if (!lk || lk === 'college') lk = f.g === 'm' ? 'ncaam' : f.g === 'w' ? 'ncaaw' : (C.ctx.follows.teams.some(t => t.league === 'ncaam') && !C.ctx.follows.teams.some(t => t.league === 'ncaaw') ? 'ncaam' : 'ncaaw');
  if (!/^ncaa/.test(lk)) return null; const v = await C.src.standings(lk); const poll = v && v.rankings;
  if (!poll) return A('rankings', `${LABEL(lk)} poll`, { league: lk, leagueLabel: LABEL(lk), gender: U.genderOf(lk), poll: null, line: unavailable('The poll'), go: { to: 'standings', league: lk, group: null } });
  const other = lk === 'ncaaw' ? 'ncaam' : 'ncaaw';
  return A('rankings', `${poll.poll || 'AP Top 25'}, ${U.genderOf(lk)}`, { league: lk, leagueLabel: LABEL(lk), gender: U.genderOf(lk), poll, line: poll.rows[0] ? `${tname(poll.rows[0].team)} are No. 1${poll.week ? ` (${poll.week})` : ''}.` : null, source: 'AP poll via ESPN', go: { to: 'standings', league: lk, group: null }, alt: { label: `${U.genderOf(other)}'s poll`, query: `${U.genderOf(other).toLowerCase()} college rankings` } });
}
async function recordAns(C, e) {
  const L = LEAGUES[e.lk]; const tm = teamModel(L, e.t, C.ctx); const st = await C.src.standings(e.lk); const hit = rowFor(st, e.id);
  if (!hit) { const tv = await C.src.team(e.lk, e.id); return A('record', `${tshort(tm)}: record`, { team: tv ? tv.header.team : tm, position: null, of: null, group: null, row: null, rows: [], rank: tv ? tv.header.rank : null, line: tv && tv.record.text ? `${tname(tm)} are ${tv.record.text}.` : `${tname(tm)} are not in the standings yet.`, go: goTeam(tm) }); }
  const { row, group, i } = hit; const rows = group.rows.slice(Math.max(0, i - 2), i + 3); const tv = /^ncaa/.test(e.lk) ? await C.src.team(e.lk, e.id) : null; const rank = tv ? tv.header.rank : null;
  return A('record', `${tshort(row.team)}: ${row.wins}-${row.losses}`, { team: row.team, position: row.position, of: group.rows.length, group: { id: group.id, name: group.name, abbr: group.abbr }, row, rows, rank,
    line: `${rank ? `No. ${rank} ` : ''}${tname(row.team)} are ${row.wins}-${row.losses}, ${ord(row.position)} in the ${group.name}${row.gamesBehind && row.gamesBehind !== '0' ? `, ${row.gamesBehind} games back` : ''}${row.streak ? `. ${row.streak.type === 'W' ? 'Won' : 'Lost'} ${row.streak.count} straight` : ''}.`, source: 'ESPN standings', go: { to: 'standings', league: e.lk, group: group.id } });
}

/* ============================== teams ============================== */
const NEARBY = /(north|northern|south|southern|east|eastern|west|western|central|middle|coastal|upper) $/, AFTER = /^ (state|st|tech|a m|southern|christian)\b/;
function aboutTeam(text, t, college) {
  const T0 = ' ' + norm(text) + ' ';
  return [...new Set([norm(t.short), norm(t.name)].filter(Boolean))].some(k => { const T = college ? T0.split(' ' + k + 's ').join(' ' + k + ' ') : T0; const longer = TNAMES.filter(n => n !== k && (' ' + n + ' ').includes(' ' + k + ' ')).map(n => { const spans = []; let p = T.indexOf(' ' + n + ' '); while (p >= 0) { spans.push([p, p + n.length + 2]); p = T.indexOf(' ' + n + ' ', p + 1); } return spans; }).flat();
    let i = T.indexOf(' ' + k + ' '); while (i >= 0) { const end = i + k.length + 2; if (!longer.some(([a, b]) => a <= i && end <= b) && !NEARBY.test(T.slice(0, i + 1)) && !AFTER.test(T.slice(end - 1))) return true; i = T.indexOf(' ' + k + ' ', i + 1); }
    return false; });
}
const newsOf = (d, test) => ((d && d.articles) || []).filter(a => test((a.headline || '') + ' ' + (a.description || ''))).slice(0, 2).map(a => ({ headline: str(a.headline), when: a.published ? RV.fmt.when(a.published) : null, image: a.images && a.images[0] ? str(a.images[0].url) : null }));
async function teamCard(C, e) {
  const L = LEAGUES[e.lk]; const [tv, hub, nw] = await Promise.all([C.src.team(e.lk, e.id), C.src.file('leaders.json'), C.src.news(e.lk)]); const tm = tv ? tv.header.team : teamModel(L, e.t, C.ctx);
  const t = await tile(C, e, true); const lg = hub && hub.leagues && hub.leagues[e.lk];
  const tops = lg ? (lg.players || []).filter(p => String(p.team || '').toUpperCase() === String(e.t.abbr || '').toUpperCase() && p.s && p.s.pts != null).sort((a, b) => b.s.pts - a.s.pts).slice(0, 3).map(p => ({ player: hubPlayer(L, p, C.ctx), value: p.s.pts, text: one(p.s.pts), unit: 'PPG', go: goPlayer(e.lk, p.id) })) : [];
  const line = tv && tv.record.text ? `${t.rank ? `No. ${t.rank} ` : ''}${tname(tm)} are ${tv.record.text}${tv.header.standingText ? `, ${tv.header.standingText}` : ''}${tv.header.streakText ? `. ${tv.header.streakText}` : ''}.` : tv ? `${tname(tm)} have not played yet this season.` : t.record ? `${tname(tm)} are ${t.record.text}.` : `${tname(tm)}, ${tm.leagueLabel}.`;
  return A('team', tname(tm), { team: tm, tile: t, record: tv ? tv.record : null, standing: tv ? tv.standing : null, rank: t.rank, standingText: tv ? tv.header.standingText : null, streakText: tv ? tv.header.streakText : null, live: tv ? tv.live : null, next: tv ? tv.next : null, last: tv ? tv.last : null,
    topScorers: tops, topScorersSeason: lg ? str(lg.label) : null, injuries: tv ? tv.injuries : [], news: newsOf(nw, x => aboutTeam(x, e.t, isCol(e))), line, note: tv ? null : unavailable('The team page') + ' Games and injuries are missing.', source: 'ESPN', go: goTeam(tm) });
}
async function pairAns(C, e, g) {
  const list = pairOrder(e, g); const tiles = await Promise.all(list.map(x => tile(C, x, true)));
  const detail = g ? await teamCard(C, list[0]) : null; const school = e.t.loc || e.t.short || e.t.name;
  const line = tiles.map(t => `${t.team.gender}: ${t.record ? t.record.text : 'no games yet'}${t.live ? ', playing now' : t.next ? `. ${nextText(t.next, t.team.id)}` : ''}`).join('. ') + '.';
  return A('pair', school, { school, tiles, named: g ? 0 : null, detail, line, source: 'ESPN', go: goAsk(school) });
}
async function rosterAns(C, e, nq) {
  const L = LEAGUES[e.lk]; const tv = await C.src.team(e.lk, e.id); const tm = tv ? tv.header.team : teamModel(L, e.t, C.ctx);
  const raw = await C.src.raw(`${HW.API(L)}/teams/${e.id}/roster`, 900000); const co = raw && raw.coach && raw.coach[0]; const coach = co ? str(`${co.firstName || ''} ${co.lastName || ''}`.trim()) : null;
  const players = tv ? tv.roster.map(r => ({ player: r.player, height: r.height, classYear: r.classYear, stats: r.stats, injury: r.injury, go: r.player ? goPlayer(e.lk, r.player.id) : null })) : [];
  const asksCoach = /\bcoach/.test(nq);
  const line = asksCoach ? (coach ? `${coach} coaches ${tname(tm)}.` : `The team feed does not list ${tname(tm)}'s coach right now.`) : players.length ? `${tname(tm)} have ${players.length} players on the roster${e.lk === 'nba' ? ' (NBA teams carry up to 15, plus 3 two-way players)' : ''}.` : `${tname(tm)}'s roster is not posted yet.`;
  return A('roster', asksCoach ? `${tshort(tm)}: coach` : `${tshort(tm)}: roster`, { team: tm, count: players.length, coach, players, line, note: tv && tv.rosterNote ? tv.rosterNote : null, source: 'ESPN roster', go: goTeam(tm) });
}

/* ============================== players ============================== */
async function playerCard(C, e) {
  const L = LEAGUES[e.lk]; const pv = await C.src.player(e.lk, e.id); const pl = pv ? pv.header.player : hubPlayer(L, e.p, C.ctx); const tm = pv && pv.header.team ? pv.header.team : e.team ? teamModel(L, e.team, C.ctx) : null;
  const [inj, tv, nw] = await Promise.all([L.hasInjuries ? leagueInjuries(C, e.lk, t => tm && t.id === tm.id) : null, tm && tm.id ? C.src.team(e.lk, tm.id) : null, C.src.news(e.lk)]);
  const x = inj ? inj.rows.find(r => r.player && r.player.id === e.id) : null;
  const stats = pv && pv.seasonAverages ? pv.seasonAverages.stats : RV.stats.defs().filter(d => U.lineFromHub(e.p.s) && U.lineFromHub(e.p.s)[d.key] != null && ['gp', 'pts', 'reb', 'ast', 'stl', 'blk', 'fgPct', 'tpPct', 'ftPct', 'min'].includes(d.key)).map(d => Object.assign(d, { value: U.lineFromHub(e.p.s)[d.key], text: RV.fmt.stat(U.lineFromHub(e.p.s)[d.key], d.unit) }));
  const s = e.p.s || {}, last = norm(e.name).split(' ').slice(-1)[0];
  const status = { available: !x, injury: x || (pv && pv.header.injury ? Object.assign({ statusKey: statusKey(pv.header.injury.status || '') }, pv.header.injury) : null), reported: !!(inj || (pv && pv.header.injury)) || !L.hasInjuries };
  if (!x && pv && pv.header.injury) status.available = false;
  const hub = await C.src.file('leaders.json'); const lg = hub && hub.leagues && hub.leagues[e.lk];
  /* the player page's averages when it answered (ESPN's newest), else the nightly file's (minor 13: a game behind) */
  const pa = {}; ((pv && pv.seasonAverages && pv.seasonAverages.stats) || []).forEach(d => { if (d && d.key && isFinite(d.value)) pa[d.key] = +d.value; });
  const sl = pa.gp && pa.pts != null ? pa : s;
  const line = sl.gp ? `${pl.name.full} averages ${one(sl.pts)} points, ${one(sl.reb)} rebounds and ${one(sl.ast)} assists over ${plural(sl.gp, 'game')}${lg && lg.final ? ` in the ${lg.label} season` : ''}.` : `${pl.name.full} has not played this season.`;
  /* the next game from the schedule carries no records: the team's own record goes on its side */
  let next = tv ? tv.live || tv.next : null;
  if (next && tv && tv.record && tv.record.text && tm) { next = JSON.parse(JSON.stringify(next)); ['home', 'away'].forEach(k => { if (next[k] && String(next[k].id) === String(tm.id) && !next[k].record) next[k].record = tv.record.text; }); }
  return A('player', pl.name.full, { player: pl, team: tm, league: e.lk, leagueLabel: LABEL(e.lk), season: pv && pv.seasonAverages ? pv.seasonAverages.season : lg ? str(lg.label) : null, stats, gamesPlayed: sl.gp || null, rookie: !!e.p.rookie, status, next,
    rating: pv ? pv.rating : null, facts: pv ? pv.bio : [], news: newsOf(nw, t => norm(t).includes(last)), line, note: L.hasInjuries ? null : 'College teams do not publish injury reports, so availability is not shown.', source: 'ESPN', go: goPlayer(e.lk, e.id) });
}
async function playerStatsAns(C, e, nq) {
  const L = LEAGUES[e.lk]; const pl = hubPlayer(L, e.p, C.ctx), tm = e.team ? teamModel(L, e.team, C.ctx) : null; const ln = U.lineFromHub(e.p.s) || {}; const key = catOf(nq);
  const keys = ['gp', 'pts', 'reb', 'ast', 'stl', 'blk', 'to', 'min', 'fg', 'fgPct', 'tp', 'tpPct', 'tpm', 'ft', 'ftPct'];
  const stats = keys.filter(k => ln[k] != null).map(k => { const d = RV.stats.defs().find(x => x.key === k) || { key: k, label: k, long: k, unit: 'num' }; return Object.assign({}, d, { value: ln[k], text: RV.fmt.stat(ln[k], d.unit) }); });
  const hub = await C.src.file('leaders.json'); const lg = hub && hub.leagues && hub.leagues[e.lk]; const s = e.p.s || {};
  const h = key ? stats.find(x => x.key === key) : null; const when2 = lg && lg.final ? ` in the ${lg.label} season` : ''; const SHOOT = { fgPct: 'from the field', tpPct: 'from three', ftPct: 'at the line' };
  const line = !s.gp ? `${pl.name.full} has not played this season.` : h ? (SHOOT[h.key] ? `${pl.name.full} shoots ${h.text} ${SHOOT[h.key]} over ${plural(s.gp, 'game')}${when2}.` : `${pl.name.full} averages ${h.text} ${h.long.toLowerCase()} a game over ${plural(s.gp, 'game')}${when2}.`) : `${pl.name.full} averages ${one(s.pts)} points, ${one(s.reb)} rebounds and ${one(s.ast)} assists over ${plural(s.gp, 'game')}${when2}${s.min ? `, in ${one(s.min)} minutes a game` : ''}.`;
  return A('playerStats', `${pl.name.full}: ${lg && lg.label ? lg.label + ' ' : ''}stats`, { player: pl, team: tm, league: e.lk, season: lg ? str(lg.label) : null, seasonFinal: !!(lg && lg.final), highlight: h ? h.key : null, stats, gamesPlayed: s.gp || null, line, source: 'ESPN season stats', go: goPlayer(e.lk, e.id) });
}
const CAREER = [[/\b(point|points|scor\w*)\b/, 'pts'], [/\b(rebound\w*|boards?)\b/, 'reb'], [/\b(assist\w*)\b/, 'ast'], [/\b(steal\w*)\b/, 'stl'], [/\b(block\w*)\b/, 'blk'], [/\b(three|threes|3 pointers?)\b/, 'tp'], [/\b(games?)\b/, 'gp']];
async function careerAns(C, e, nq) {
  const L = LEAGUES[e.lk]; const pv = await C.src.player(e.lk, e.id); const pl = pv ? pv.header.player : hubPlayer(L, e.p, C.ctx); const tm = pv ? pv.header.team : null;
  const k = (CAREER.find(c => c[0].test(nq)) || [null, 'pts'])[1]; const d = RV.stats.defs().find(x => x.key === k) || { key: k, label: k.toUpperCase(), long: k, unit: 'num' };
  const ov = pv && pv.career && pv.career.overall; const tot = ov && ov.totals ? ov.totals[k] : null, per = ov && ov.perGame ? ov.perGame[k] : null; const seasons = pv ? pv.career.seasons.length : 0;
  if (tot == null && per == null) return A('career', `${pl.name.full}: career`, { player: pl, team: tm, league: e.lk, stat: d, total: null, perGame: null, seasons, table: null, line: pv ? `ESPN does not list career totals for ${pl.name.full}.` : unavailable('The player page'), note: /^ncaa/.test(e.lk) ? 'College careers are short and ESPN keeps them by season.' : null, go: goPlayer(e.lk, e.id) });
  const fmtN = v => (typeof v === 'number' ? v.toLocaleString('en-US') : String(v));
  const totText = tot != null ? (d.unit === 'made-att' ? String(tot) : fmtN(tot)) : null;
  const line = `${pl.name.full} has ${totText != null ? `${totText} career ${d.unit === 'made-att' ? 'threes (made-attempted)' : d.long.toLowerCase()}` : 'no career total listed'}${seasons ? ` over ${plural(seasons, 'season')}` : ''}${per != null && d.unit !== 'made-att' && k !== 'gp' ? ` (${RV.fmt.stat(per, d.unit)} a game)` : ''}.`;
  return A('career', `${pl.name.full}: career ${d.long.toLowerCase()}`, { player: pl, team: tm, league: e.lk, stat: d, total: { value: tot, text: totText }, perGame: per != null ? { value: per, text: RV.fmt.stat(per, d.unit) } : null, seasons, table: { columns: pv.career.totalsColumns, overall: ov }, line, note: 'Regular season, from ESPN. Playoffs are not included.', source: 'ESPN career stats', go: goPlayer(e.lk, e.id) });
}
const BIOQ = [['draft', / draft| pick /], ['school', / high school| highschool| hs /], ['college', / college| university| graduat| attend| went to/], ['birthplace', / born in| from | hometown| where .* from/], ['age', / how old| age | birthday| born /], ['height', / how tall| height| tall /], ['weight', / weigh/]];
async function bioAns(C, e, key) {
  const L = LEAGUES[e.lk]; const pv = await C.src.player(e.lk, e.id); const pl = pv ? pv.header.player : hubPlayer(L, e.p, C.ctx); const tm = pv ? pv.header.team : null; const facts = pv ? pv.bio : [];
  const f = k => (facts.find(x => x.key === k) || {}).value || null; const n = pl.name.full; let value = null, line;
  if (!pv) return A('bio', n, { player: pl, team: tm, asked: key, value: null, facts, line: unavailable('The player page'), source: null, go: goPlayer(e.lk, e.id) });
  if (key === 'draft') { value = f('draft'); line = value ? `${n}: ${value}.` : /^ncaa/.test(e.lk) ? `${n} has not been drafted yet.` : `ESPN lists no draft for ${n}, so he or she likely went undrafted.`; if (!value && !/^ncaa/.test(e.lk)) line = `ESPN lists no draft for ${n}.`; }
  else if (key === 'college') { value = /^ncaa/.test(e.lk) ? (tm ? tm.name : null) : f('college'); line = value ? `${n} ${/^ncaa/.test(e.lk) ? 'plays for' : 'played college basketball at'} ${value}.` : `ESPN lists no college for ${n}.`; }
  else if (key === 'birthplace') { value = f('birthplace'); line = value ? `${n} is from ${value}.` : `ESPN does not list where ${n} is from.`; }
  else if (key === 'age') { value = f('age') || f('born'); line = f('age') ? `${n} is ${f('age')}${f('born') ? `, born ${f('born')}` : ''}.` : f('born') ? `${n} was born ${f('born')}.` : `ESPN does not list ${n}'s birth date, so RIVL will not guess.`; }
  else if (key === 'height' || key === 'weight') { value = f(key); line = value ? `${n} is ${f('height') || '?'}${f('weight') ? `, ${f('weight')}` : ''}.` : `ESPN does not list ${n}'s ${key}.`; }
  else { value = null; line = `ESPN's player feed does not include high schools, so RIVL cannot answer that for ${n}.`; }
  return A('bio', n, { player: pl, team: tm, asked: key, value, facts, line, note: pv ? null : unavailable('The player page'), source: 'ESPN player bio', go: goPlayer(e.lk, e.id) });
}
async function whatIfAns(C, e, nq) {
  const L = LEAGUES[e.lk]; if (!e.team) return null; const pl = hubPlayer(L, e.p, C.ctx);
  const tv = await C.src.team(e.lk, e.team.id); if (tv && tv.live) return scoreAns(C, { type: 't', lk: e.lk, id: String(e.team.id), t: e.team }, nq, null); const g = tv && tv.next; if (!g) return null;
  const gv = await C.src.game(g.league, g.id); const row = gv ? gv.header : g; const wc = pageChance(gv); if (!wc) return null;
  const home = row.home.id === String(e.team.id), base = (home ? wc.homePct : wc.awayPct) / 100;
  const inj = await leagueInjuries(C, e.lk, t => t.id === String(e.team.id)); const listedOut = !!(inj && inj.rows.some(r => r.player && r.player.id === e.id && r.severity >= 3));
  let R = null; try { R = HW.rating && HW.rating.cached ? HW.rating.cached(L, e.id) : null; } catch (er) { R = null; }
  const ovr = R && R.ovr ? R.ovr : 74, mins = (e.p.s && e.p.s.min) || 30;
  const swing = Math.max(0.5, Math.min(9, (ovr - 70) * 0.3)) * Math.min(1, mins / 34), k = /^ncaa/.test(e.lk) ? 0.11 : 0.13, lg = p => Math.log(p / (1 - p)), sig = x => 1 / (1 + Math.exp(-x));
  const withP = listedOut ? sig(lg(base) + swing * k) : base, without = listedOut ? base : sig(lg(base) - swing * k);
  const tm = tv.header.team, opp = oppOf(row, e.team.id);
  return A('whatIf', `${tshort(tm)} with and without ${pl.name.last}`, { player: pl, team: tm, game: row, withPct: Math.round(withP * 100), withoutPct: Math.round(without * 100), swing: Math.round(swing * 10) / 10, rating: R && R.ovr ? R.ovr : null, listedOut,
    line: `${tshort(tm)} ${vsWord(row, e.team.id)} ${tshort(opp)} ${whenText(row)}: ${Math.round(withP * 100)}% with ${pl.name.last}, ${Math.round(without * 100)}% without${listedOut ? ` (listed out, so the game forecast is the one without)` : ''}.`,
    note: 'An estimate. The game forecast is team based; the swing comes from the player\'s rating and minutes.', source: 'RIVL forecast and rating', go: goGame(row) });
}

/* ============================== compare ============================== */
function comparePlayers(C, es) {
  const cross = es.some(e => e.lk !== es[0].lk); const sOf = e => e.p.s || {};
  const v = (e, k) => { const s = sOf(e); let x = s[k]; if (x == null) return null; if (cross && ['pts', 'reb', 'ast', 'stl', 'blk', 'tpm'].includes(k) && s.min > 0) x = x * 40 / s.min; return x; };
  const ts = e => { const s = sOf(e); const a = (s.fga || 0) + 0.44 * (s.fta || 0); return a > 0 ? 100 * s.pts / (2 * a) : null; };
  const rows = [['pts', 'Points'], ['reb', 'Rebounds'], ['ast', 'Assists'], ['stl', 'Steals'], ['blk', 'Blocks'], ['tpm', 'Threes made'], ['fg', 'Field goal %', 1], ['tp', '3-point %', 1], ['ft', 'Free throw %', 1], ['ts', 'True shooting %', 1], ['min', 'Minutes'], ['gp', 'Games']].map(([k, label, pct]) => {
    const vals = es.map(e => (k === 'ts' ? ts(e) : v(e, k))); const nums = vals.filter(x => x != null); const best = k === 'min' || k === 'gp' || nums.length < 2 ? null : Math.max(...nums);
    return { key: k, label, values: vals.map(x => ({ value: x == null ? null : Math.round(x * 10) / 10, text: x == null ? null : k === 'gp' ? String(Math.round(x)) : pct ? one(x) + '%' : one(x), best: best != null && x != null && Math.abs(x - best) < 1e-9 })) }; });
  const sides = es.map(e => { const L = LEAGUES[e.lk]; return { player: hubPlayer(L, e.p, C.ctx), team: e.team ? teamModel(L, e.team, C.ctx) : null, league: e.lk, leagueLabel: LABEL(e.lk), go: goPlayer(e.lk, e.id) }; });
  const basis = cross ? 'per40' : 'perGame';
  const lead = rows[0].values.findIndex(x => x.best);
  return A('compare', es.map(e => e.name.split(' ').slice(-1)[0]).join(' vs '), { what: 'players', basis, basisText: cross ? 'Different leagues, so counting stats are per 40 minutes' : 'This season, per game', sides, rows, prediction: null,
    line: lead >= 0 ? `${sides[lead].player.name.full} scores more${cross ? ' per 40 minutes' : ''}: ${rows[0].values[lead].text} to ${rows[0].values.filter((x, i) => i !== lead).map(x => x.text || '-').join(' and ')}.` : null, source: 'ESPN season stats' });
}
async function compareTeams(C, a, b, f) {
  const sa = await C.src.standings(a.lk), sb = a.lk === b.lk ? sa : await C.src.standings(b.lk); const ra = rowFor(sa, a.id), rb = rowFor(sb, b.id);
  const ta = teamModel(LEAGUES[a.lk], a.t, C.ctx), tb = teamModel(LEAGUES[b.lk], b.t, C.ctx);
  const R = [ra && ra.row, rb && rb.row]; const val = (r, k) => (r && r[k] != null ? (typeof r[k] === 'object' ? r[k].value : r[k]) : null);
  const mk = (key, label, dir, fmt) => { const vs = R.map(r => val(r, key)); const best = dir && vs.every(x => x != null) && vs[0] !== vs[1] ? (dir > 0 ? Math.max(...vs) : Math.min(...vs)) : null; return { key, label, values: vs.map(x => ({ value: x, text: x == null ? null : fmt(x), best: best != null && x === best })) }; };
  const rows = [{ key: 'record', label: 'Record', values: R.map(r => ({ value: null, text: r ? `${r.wins}-${r.losses}` : null, best: false })) }, mk('pct', 'Win %', 1, x => x.toFixed(3).replace(/^0/, '')), mk('pointsFor', 'Points per game', 1, x => one(x)), mk('pointsAgainst', 'Allowed per game', -1, x => one(x)), mk('margin', 'Margin per game', 1, x => RV.fmt.stat(x, 'plusminus'))];
  let prediction = null; const ma = val(R[0], 'margin'), mb = val(R[1], 'margin');
  if (a.lk === b.lk && ma != null && mb != null) { const pa = Math.min(97, Math.max(3, Math.round(100 / (1 + Math.exp(-(ma - mb) / 8))))); prediction = { pcts: [pa, 100 - pa], basis: 'Neutral floor, from each team\'s margin per game' }; }
  const sides = [ta, tb].map(t => ({ team: t, league: t.league, leagueLabel: LABEL(t.league), go: goTeam(t) }));
  const out = A('compare', `${tshort(ta)} vs ${tshort(tb)}`, { what: 'teams', basis: 'season', basisText: 'This season', sides, rows, prediction,
    line: prediction ? `On a neutral floor RIVL gives ${tname(prediction.pcts[0] >= 50 ? ta : tb)} a ${Math.max(...prediction.pcts)}% chance.` : a.lk !== b.lk ? `${tname(ta)} and ${tname(tb)} play at different levels and never meet, so there is no prediction.` : `RIVL has no scoring margin for ${!R[0] ? tname(ta) : tname(tb)} yet, so there is no prediction.`, note: a.lk === b.lk ? null : 'Teams at different levels never play each other.', source: 'ESPN standings, RIVL forecast' });
  if (isCol(a) && isCol(b) && a.lk === b.lk && a.twin && b.twin) out.alt = { label: `${gOf(a.twin)}'s instead`, query: `${nameFor(a)} vs ${nameFor(b)}${gWord(a.twin)}` };
  return out;
}

/* ============================== champions ============================== */
const HIST = { supersonics: 'thunder', sonics: 'thunder', royals: 'kings', nationals: '76ers', sixers: '76ers', bullets: 'wizards', 'oklahoma a m': 'oklahoma state', 'texas western': 'utep', 'memphis state': 'memphis', connecticut: 'uconn', 'nc state': 'north carolina state', unc: 'north carolina', 'la salle': 'lasalle' };
const cnorm = s => { let n = String(s || '').toLowerCase().replace(/&/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(); Object.entries(HIST).forEach(([k, v]) => { if (n === k || n.endsWith(' ' + k) || n.split(' ').includes(k)) n += ' ' + v; }); return n; };
const ABBR = { lsu: 'lsu', usc: 'usc', ucla: 'ucla', unlv: 'unlv', uconn: 'uconn', okc: 'thunder', nyk: 'knicks', gsw: 'warriors', lal: 'lakers', bos: 'celtics', sas: 'spurs', okla: 'oklahoma', bama: 'alabama', cuse: 'syracuse', nova: 'villanova', zags: 'gonzaga' };
const teamWords = nq => nq.split(' ').map(w => ABBR[w] || w).filter(w => w.length >= 4 || /^(lsu|usc|unc|nyu)$/.test(w));
const entryMatches = (e, words) => { const c = cnorm(e.champ).split(' '), r = cnorm(e.runnerUp).split(' '); return { won: words.some(w => c.includes(w)), lost: words.some(w => r.includes(w)) }; };
async function championsAns(C, nq, f) {
  const Cf = await C.src.file('champions.json'); if (!Cf || !Cf.leagues) return A('champion', 'Champions', { league: null, leagueLabel: null, trophy: null, focus: null, team: null, rows: [], line: unavailable('The champions list'), note: null });
  const women = /\b(women|womens|wnba|ladies|girls)\b/.test(nq), college = /\b(college|ncaa|march madness|final four|national (championship|title|champion)|tournament)\b/.test(nq);
  const yr = (nq.match(/\b(19[3-9]\d|20[0-3]\d)\b/) || [])[1], year = yr ? +yr : null;
  const words = teamWords(nq).filter(w => !/^(nba|wnba|ncaa|finals|final|title|titles|championship|championships|champion|champions|ring|rings|won|win|wins|winner|last|time|many|most|beat|year|season|mvp|college|national|basketball|league|history|list|all|ever|first|team|teams|women|womens|mens|have|does|did|they|when|what|which|were|that|this|from)$/.test(w));
  const want = f.ts[0] ? [...teamWords(norm(f.ts[0].t.name)), ...words] : words;
  let lk = leagueIn(nq); if (lk === 'college') lk = null; lk = lk || (women && !college ? 'wnba' : women && college ? 'ncaaw' : college ? 'ncaam' : null);
  if (!lk) { lk = 'nba'; for (const k of ['nba', 'wnba', 'ncaam', 'ncaaw']) if (Cf.leagues[k].list.some(e => entryMatches(e, want).won || entryMatches(e, want).lost)) { lk = k; break; } }
  const Lg = Cf.leagues[lk], list = Lg.list, latest = list.filter(e => e.champ).slice(-1)[0], pro = lk === 'nba' || lk === 'wnba';
  const rowOf = e => ({ year: e.y, champion: str(e.champ), runnerUp: str(e.runnerUp), result: str(e.result), mvp: str(e.mvp), site: str(e.site), note: str(e.note) });
  const lineOf = e => `${e.champ} won the ${e.y} ${Lg.title}, beating ${e.runnerUp} ${e.result}${pro && e.mvp ? `. Finals MVP: ${e.mvp}` : e.site ? ` in ${e.site.split(',')[0]}` : ''}.`;
  const base = { league: lk, leagueLabel: Lg.label, trophy: Lg.title, focus: null, team: null, rows: [], source: Cf.source, alts: ['nba', 'wnba', 'ncaam', 'ncaaw'].filter(x => x !== lk).map(x => ({ label: LABEL(x), query: `${LABEL(x)} champions` })) };
  const teamHits = want.length ? list.filter(e => e.champ && entryMatches(e, want).won) : [];
  if (teamHits.length) {
    const lostHits = list.filter(e => entryMatches(e, want).lost), last = teamHits[teamHits.length - 1];
    const yrs = teamHits.map(e => e.y), runs = []; yrs.forEach(y => { const r = runs[runs.length - 1]; if (r && r[1] === y - 1) r[1] = y; else runs.push([y, y]); });
    const pick = year ? teamHits.find(e => e.y === year) : null, lostY = year && !pick ? lostHits.find(e => e.y === year) : null;
    const team = { name: last.champ, titles: teamHits.length, years: runs.map(([a, b]) => (a === b ? String(a) : `${a}-${String(b).slice(2)}`)).join(', '), last: last.y, finalsLost: lostHits.length };
    const head = pick ? lineOf(pick) : lostY ? `${lostY.runnerUp} lost the ${year} ${pro ? 'Finals' : 'final'} to ${lostY.champ} ${lostY.result}.` : `${year ? `${last.champ} did not reach the ${year} ${pro ? 'Finals' : 'final'}. ` : ''}${last.champ} have won ${plural(teamHits.length, Lg.label + ' title')}, most recently in ${last.y}${pro && last.mvp ? `, when ${last.mvp} was Finals MVP` : ''}.${lostHits.length ? ` They lost the final ${plural(lostHits.length, 'time')}, last in ${lostHits[lostHits.length - 1].y}.` : ''}`;
    return A('champion', `${Lg.label} champions: ${last.champ}`, Object.assign(base, { focus: pick ? rowOf(pick) : lostY ? rowOf(lostY) : null, team, rows: teamHits.slice().reverse().slice(0, 12).map(rowOf), line: head }));
  }
  if (want.length && list.some(e => entryMatches(e, want).lost)) { const l = list.filter(e => entryMatches(e, want).lost), lastL = l[l.length - 1];
    return A('champion', `${Lg.label} champions`, Object.assign(base, { team: { name: lastL.runnerUp, titles: 0, years: null, last: null, finalsLost: l.length }, rows: l.slice().reverse().map(rowOf), line: `${lastL.runnerUp} have never won the ${Lg.title}. They reached the final ${plural(l.length, 'time')}, last in ${lastL.y}, losing to ${lastL.champ} ${lastL.result}.` })); }
  if (year) { const e = list.find(x => x.y === year);
    if (!e) return A('champion', `${Lg.label} champions`, Object.assign(base, { line: `RIVL's list of ${Lg.label} champions runs from ${list[0].y} to ${latest.y}; ${year} is outside it.` }));
    if (!e.champ) return A('champion', `${year} ${Lg.title}`, Object.assign(base, { focus: rowOf(e), line: `There was no ${year} ${Lg.title}: ${e.note || 'it was canceled'}.` }));
    return A('champion', `${year} ${Lg.title}`, Object.assign(base, { focus: rowOf(e), rows: list.filter(x => Math.abs(x.y - year) <= 3 && x.y !== year).slice().reverse().map(rowOf), line: lineOf(e) })); }
  const asksMvp = /\bmvp\b/.test(nq);
  return A('champion', `${Lg.label} champions`, Object.assign(base, { focus: rowOf(latest), rows: list.filter(e => e.champ).slice(-8).reverse().map(rowOf), line: asksMvp && pro && latest.mvp ? `${latest.mvp} was the ${latest.y} Finals MVP, when ${latest.champ} beat ${latest.runnerUp} ${latest.result}.` : lineOf(latest), note: asksMvp && !/final/.test(nq) ? 'RIVL keeps Finals MVPs. Season MVP awards are not in its data.' : null }));
}

/* ============================== recruits and Unrivaled ============================== */
async function recruitAns(C, e) {
  const g = e.r.g, v = await C.src.recruits({ gender: g, cls: e.r.cls }); const row = v && !v.empty ? v.rows.find(r => r.slug && String(e.r.slug || '').toLowerCase().endsWith(r.slug)) || v.rows.find(r => norm(r.name.full) === norm(e.r.n)) : null;
  let profile = null; if (typeof RV.recruit === 'function') { try { const p = await (FX() ? RV.recruit(row ? row.slug : e.id) : soft(RV.recruit(row ? row.slug : e.id), SRC_MS)); profile = p && !p.error && !p.empty ? p : null; } catch (er) { profile = null; } }
  const r = row || { rank: e.r.rank || null, name: RV.fmt.name(e.r.n), slug: null, position: str(e.r.pos), height: str(e.r.ht), hometown: str(e.r.home), school: str(e.r.hs), status: str(e.r.status), committed: !!e.r.commitTo, committedTo: e.r.commitTo ? { name: e.r.commitTo, team: null } : null, committedOn: null, topSchools: e.r.top || [], services: [], photo: null };
  const n = r.name.full, glabel = g === 'girls' ? 'Girls' : 'Boys';
  const line = r.committed ? `${n} is committed to ${r.committedTo.name}${r.committedOn ? ` (since ${r.committedOn.date})` : ''}.` : `${n} is ${r.status ? r.status.toLowerCase() : 'uncommitted'}.${r.topSchools && r.topSchools.length ? ` Schools in the running: ${listWords(r.topSchools)}.` : ' No schools are listed as finalists yet.'}`;
  return A('recruit', n, { recruit: r, gender: g, genderLabel: glabel, cls: e.r.cls, profile, line, note: profile ? null : 'Offers, high school stats and highlight videos are not in RIVL\'s recruit data yet; the ranking, size, school and commitment are.', source: 'PrepRanks', go: { to: 'recruit', gender: g, cls: e.r.cls, slug: r.slug } });
}
async function recruitsAns(C, nq) {
  const girls = /\b(girl|girls|women|womens|woman|wbb|female)\b/.test(nq), g = girls ? 'girls' : 'boys', cm = nq.match(/\b20(\d\d)\b/);
  const v0 = await C.src.recruits({ gender: g }); const cls = cm && v0 && v0.classes && v0.classes.includes('20' + cm[1]) ? '20' + cm[1] : v0 ? v0.cls : null;
  const v = cls && v0 && cls !== v0.cls ? await C.src.recruits({ gender: g, cls }) : v0;
  if (!v || v.empty) return A('recruits', `Top ${g} recruits`, { gender: g, genderLabel: girls ? 'Girls' : 'Boys', cls, classes: [], rows: [], line: unavailable('The recruit list'), go: { to: 'recruits', gender: g, cls } });
  const asked = cm ? '20' + cm[1] : null; const top = v.rows[0];
  return A('recruits', `Top ${g} recruits, class of ${v.cls}`, { gender: g, genderLabel: v.genderLabel, cls: v.cls, classes: v.classes, rows: v.rows.slice(0, 10), line: top ? `${top.name.full} is No. 1 in the ${v.genderLabel.toLowerCase()} class of ${v.cls}${top.committed ? `, committed to ${top.committedTo.name}` : ', uncommitted'}.` : null,
    note: asked && asked !== v.cls ? `RIVL has the ${listWords(v.classes)} classes; ${asked} is not ranked yet.` : null, source: 'PrepRanks', go: { to: 'recruits', gender: g, cls: v.cls }, alts: [{ label: girls ? 'Boys' : 'Girls', query: `top ${girls ? 'boys' : 'girls'} recruits ${v.cls}` }].concat(v.classes.filter(c => c !== v.cls).map(c => ({ label: `Class of ${c}`, query: `top ${g} recruits ${c}` }))) });
}
async function unrivaledAns(C, f) {
  const club = f.us[0] || null; const v = await C.src.unrivaled(club ? { club: club.id } : {});
  if (!v || v.empty) return A('unrivaled', 'Unrivaled', { season: null, preseason: null, note: unavailable('Unrivaled'), nextNights: [], standings: null, clubs: [], club: null, line: null, go: { to: 'unrivaled', club: null } });
  const nn = v.hub && v.hub.nextNights || [], first = nn[0];
  const clubs = v.clubs.map(c => ({ team: c.team, record: c.record, rank: c.rank || null, players: c.players.length, go: { to: 'unrivaled', club: c.team.id } }));
  const line = club && v.club ? `${v.club.team.name}: ${v.club.players.length} players${v.club.record ? `, ${v.club.record.text || v.club.record}` : ''}.${first ? ` The season ${v.preseason ? 'starts' : 'continues'} ${first.day.day}${first.city ? ` in ${first.city}` : ''}.` : ''}` : `Unrivaled is the 3-on-3 women's league${v.season ? `, ${v.season} season` : ''}. ${v.preseason ? `It starts ${first ? first.day.day + (first.city ? ' in ' + first.city : '') : 'soon'}.` : first ? `Next: ${first.day.day}${first.city ? ' in ' + first.city : ''}.` : ''}`.trim();
  return A('unrivaled', club && v.club ? v.club.team.name : 'Unrivaled', { season: v.season, preseason: v.preseason, nextNights: nn, standings: v.standings, clubs, club: v.club, line, note: v.note || null, source: 'Unrivaled', go: { to: 'unrivaled', club: club ? club.id : null } });
}

/* ============================== past the app's own data: Wikipedia and Wikidata (players only, never recruits) ============================== */
const WAPI = 'https://en.wikipedia.org/w/api.php?format=json&origin=*&', WD = 'https://www.wikidata.org/w/api.php?format=json&origin=*&';
const TOPICS = [
  { k: 'children', t: 'Children', re: /\b(kids?|children|child|sons?|daughters?|baby|babies)\b/, need: /\b(sons?|daughters?|children|child|kids?|baby|babies)\b/i, sec: /personal life|family/i, ps: ['P40', 'P1971'] },
  { k: 'spouse', t: 'Marriage', re: /\b(wife|husband|married|spouse|marry|wedding)\b/, need: /\b(married|marry|marriage|wife|husband|spouse|wed|wedding)\b/i, sec: /personal life/i, ps: ['P26'] },
  { k: 'partner', t: 'Relationship', re: /\b(dating|girlfriend|boyfriend|partner|engaged|fiance|fiancee|relationship)\b/, need: /\b(dating|dated|girlfriend|boyfriend|partner|engaged|engagement|fianc[eé]e?|relationship|married)\b/i, sec: /personal life/i, ps: ['P451', 'P26'] },
  { k: 'parents', t: 'Parents', re: /\b(parents?|father|dad|mother|mom)\b/, need: /\b(father|mother|parents?|dad|mom)\b/i, sec: /early life|personal life|family|background/i, ps: ['P22', 'P25'] },
  { k: 'siblings', t: 'Siblings', re: /\b(brothers?|sisters?|siblings?)\b/, need: /\b(brothers?|sisters?|siblings?)\b/i, sec: /early life|personal life|family/i, ps: ['P3373'] },
  { k: 'money', t: 'Contract', re: /\b(salary|contract|worth|paid|earn|earns|earnings|money|extension|max deal)\b/, need: /\b(contract|salary|extension|million|billion|net worth|signed|max)\b/i, sec: /contract|free agency|career|personal|business/i, ps: [] },
  { k: 'shoes', t: 'Shoes and sponsors', re: /\b(shoe|shoes|sneaker|sneakers|nike|adidas|puma|under armour|jordan brand|endorse\w*|sponsor\w*|brand)\b/, need: /\b(shoes?|sneakers?|nike|adidas|puma|under armour|jordan brand|endorse\w*|sponsor\w*|signature)\b/i, sec: /endorse|business|sponsor|represent|shoe/i, ps: [] },
  { k: 'awards', t: 'Awards', re: /\b(awards?|honou?rs|accolades|all ?star|trophies)\b/, need: /\b(mvp|most valuable|all-stars?|all-nba|champion\w*|awards?|titles?|finals|rookie of the year)\b/i, sec: /awards|honou?rs|accomplishments|achievements|career/i, ps: ['P166'] },
  { k: 'nickname', t: 'Nickname', re: /\b(nickname|nicknamed|called|known as)\b/, need: /\b(nicknamed?|known as|dubbed)\b/i, sec: /.*/, ps: ['P1449'] },
  { k: 'charity', t: 'Charity', re: /\b(charity|foundation|donat\w*|philanthrop\w*|gives back)\b/, need: /\b(charit\w*|foundation|donat\w*|philanthrop\w*)\b/i, sec: /philanthrop|personal|off the court|activism/i, ps: [] },
  { k: 'school', t: 'School', re: /\b(degree|graduated?|major|studied)\b/, need: /\b(degree|graduat\w*|major\w*|studied|university|college)\b/i, sec: /early life|college|personal/i, ps: [] }];
const topicOf = nq => TOPICS.find(t => t.re.test(nq)) || null;
const splitWiki = text => { const out = []; let sec = ''; String(text).split('\n').forEach(l => { const m = l.match(/^=+\s*(.+?)\s*=+$/); if (m) { sec = m[1]; return; } if (l.trim().length > 40) out.push({ sec, p: l.trim() }); }); return out; };
async function articleOf(C, name, lk) {
  const sport = lk === 'wnba' || lk === 'ncaaw' ? "women's basketball" : 'basketball';
  const d = await C.src.raw(WAPI + 'action=query&list=search&srlimit=6&srprop=snippet&srsearch=' + encodeURIComponent(`${name} ${sport}`), 864e5); const hits = (d && d.query && d.query.search) || [];
  const nn = norm(name); const pick = hits.find(h => norm(h.title) === nn) || hits.find(h => norm(h.title).startsWith(nn)) || hits.find(h => /basketball/i.test(h.snippet) && norm(h.title).includes(nn.split(' ').slice(-1)[0])) || null;
  if (!pick) return null;
  const x = await C.src.raw(WAPI + 'action=query&prop=extracts|pageprops&ppprop=wikibase_item&explaintext=1&exsectionformat=wiki&redirects=1&titles=' + encodeURIComponent(pick.title), 864e5);
  const pg = x && x.query && x.query.pages && x.query.pages[Object.keys(x.query.pages)[0]]; if (!pg || !pg.extract) return null;
  return { title: pg.title, text: pg.extract, qid: pg.pageprops && pg.pageprops.wikibase_item };
}
function topicSentences(text, T, name) {
  const last = norm(name).split(' ').slice(-1)[0]; const out = [];
  splitWiki(text).forEach((x, pi) => { if (/^(see also|references|external links|notes|further reading|statistics)$/i.test(x.sec)) return;
    const prot = x.p.replace(/\b(Jr|Sr|St|Dr|Mr|Mrs|Ms|No|Jan|Feb|Aug|Sept|Oct|Nov|Dec)\./g, '$1\u2024');   /* "LeBron Jr." does not end a sentence */
    const sents = (prot.match(/[^.!?]+(?:[.!?]+["\u201d)]?)(?:\s|$)/g) || [prot]).map(z => z.replace(/\u2024/g, '.'));
    sents.forEach((s0, si) => { let s = s0.trim(); if (s.length < 25 || !T.need.test(s)) return; const inSec = T.sec.test(x.sec); let sc = 4; if (inSec) sc += 5; if (new RegExp('\\b(' + last + '|he|she|his|her)\\b', 'i').test(s)) sc += 1; if (/\b(19|20)\d\d\b/.test(s)) sc += 1;
      if (/^(they|these|this|it|the couple)\b/i.test(s) && si > 0) s = sents[si - 1].trim() + ' ' + s;
      out.push({ sc, pi, si, sec: x.sec, s, inSec }); }); });
  const pool = out.some(x => x.inSec) ? out.filter(x => x.inSec) : out;
  return pool.sort((a, b) => b.sc - a.sc).slice(0, 4).sort((a, b) => a.pi - b.pi || a.si - b.si);
}
async function wdPeople(C, qid, props) {
  if (!qid || !props.length) return [];
  const d = await C.src.raw(WD + 'action=wbgetentities&props=claims&ids=' + qid, 7 * 864e5); const cl = (d && d.entities && d.entities[qid] && d.entities[qid].claims) || {}; const rows = [], ids = [];
  props.forEach(P => (cl[P] || []).forEach(c => { const dv = c.mainsnak && c.mainsnak.datavalue; if (!dv) return; if (dv.type === 'wikibase-entityid') { rows.push({ p: P, id: dv.value.id }); ids.push(dv.value.id); } else if (dv.type === 'quantity') rows.push({ p: P, text: String(+dv.value.amount) }); }));
  if (ids.length) { const e = await C.src.raw(WD + 'action=wbgetentities&props=labels|claims&languages=en&ids=' + [...new Set(ids)].slice(0, 30).join('|'), 7 * 864e5);
    rows.forEach(r => { if (!r.id) return; const en = e && e.entities && e.entities[r.id]; r.text = en && en.labels && en.labels.en ? en.labels.en.value : '';
      const b = en && en.claims && en.claims.P569 && en.claims.P569[0].mainsnak.datavalue; if (b) { const t = b.value.time; const y = +t.slice(1, 5), m = +t.slice(6, 8) || 1, dd = +t.slice(9, 11) || 1; const now = new Date(U.nowMs()); let age = now.getFullYear() - y; if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < dd)) age--; r.born = y; r.age = age; } }); }
  return rows.filter(r => r.text);
}
async function factsAns(C, e, T) {
  const L = LEAGUES[e.lk]; const pl = hubPlayer(L, e.p, C.ctx); const art = FX() ? null : await articleOf(C, e.name, e.lk);
  if (!art) return A('facts', `${T.t}: ${pl.name.full}`, { subject: pl, topic: T.k, sentences: [], people: [], source: null, line: `No public article about ${pl.name.full} was found, so RIVL cannot answer that one.`, go: goPlayer(e.lk, e.id) });
  const sents = topicSentences(art.text, T, e.name), ppl = await wdPeople(C, art.qid, T.ps).catch(() => []);
  const people = ppl.filter(r => r.id && r.p !== 'P1971').map(r => ({ name: r.text, age: r.age == null ? null : r.age, born: r.born || null }));
  return A('facts', `${T.t}: ${pl.name.full}`, { subject: pl, topic: T.k, sentences: sents.map(x => ({ text: x.s, section: str(x.sec) })), people, source: { name: 'Wikipedia and Wikidata', title: art.title },
    line: sents.length ? sents[0].s : people.length ? `${people.map(x => x.name).join(', ')}.` : `${art.title}'s Wikipedia article does not cover ${T.t.toLowerCase()}. RIVL will not guess.`, go: goPlayer(e.lk, e.id) });
}
async function webAns(C, q) {
  if (FX()) return null; const d = await C.src.raw(WAPI + 'action=query&list=search&srlimit=5&srprop=snippet&srsearch=' + encodeURIComponent(q + ' basketball'), 864e5); const hits = (d && d.query && d.query.search) || []; if (!hits.length) return null;
  const pick = hits[0]; const x = await C.src.raw(WAPI + 'action=query&prop=extracts&exintro=1&explaintext=1&redirects=1&titles=' + encodeURIComponent(pick.title), 864e5);
  const pg = x && x.query && x.query.pages && x.query.pages[Object.keys(x.query.pages)[0]]; const text = pg && pg.extract ? pg.extract.split('\n').find(p => p.trim().length > 40) : null; if (!text) return null;
  const sents = (text.match(/[^.!?]+[.!?]+(\s|$)/g) || [text]).slice(0, 3).join(' ').trim();
  return A('facts', pick.title, { subject: null, topic: 'web', sentences: [{ text: sents, section: null }], people: [], source: { name: 'Wikipedia', title: pick.title }, line: null, note: 'From Wikipedia, not from RIVL\'s own data.' });
}

/* ============================== the dispatcher ============================== */
const TRY = [['Injuries', 'injuries'], ['Who is out tonight', 'who is out tonight'], ['Who plays tonight', 'who plays tonight'], ['Who won last night', 'who won last night'], ['NBA standings', 'nba standings'], ['Top scorer women\'s college', 'top scorer womens college'], ['Top recruits', 'top recruits 2027'], ['Unrivaled', 'unrivaled']];
const TRY_W = [["Women's games tonight", 'womens games tonight'], ["Women's college poll", 'womens college rankings'], ["Top scorer women's college", 'top scorer womens college'], ['WNBA standings', 'wnba standings'], ['WNBA champions', 'wnba champions'], ['Top girls recruits', 'top girls recruits'], ['Unrivaled', 'unrivaled']];
const TRY_M = [["Men's games tonight", 'mens games tonight'], ["Men's college poll", 'mens college rankings'], ["Top scorer men's college", 'top scorer mens college'], ['NBA standings', 'nba standings'], ['NBA champions', 'nba champions'], ['Top boys recruits', 'top boys recruits']];
async function route(C, q) {
  const I = C.I, f = findAll(I.ents, q), nq = f.nq, has = re => re.test(nq), when = whenIn(nq);
  const P = f.ps, T = f.ts, R = f.rs, one1 = P.length === 1 && !T.length, team1 = T.length === 1 && !P.length && !R.length;
  const injQ = /\b(injur\w*|hurt|dtd|day to day|questionable|doubtful|probable|gtd|game time decision|sidelined|health|returning|back soonest|comes? back|coming back|out tonight|whos out|who is out|is out|out for)\b/.test(nq);
  const champQ = /\b(champion|champions|championship|championships|title|titles|ring|rings|finals|march madness|final four|banner|banners)\b/.test(nq) || (T.length && /\b(beat|beaten|lose to|lost to)\b/.test(nq) && /\b(19|20)\d\d\b/.test(nq));
  const out = { f, answer: null, alternatives: [] };
  /* one team asked for, and more than one team answers to those words: choose, or answer and list the rest */
  const T1 = T.length === 1 && !P.length && !R.length ? f.hits.find(h => h.e === T[0]) : null;
  if (T1 && T1.alts && T1.alts.length && injQ) { const us = [T1.e, ...T1.alts], pros = us.filter(x => !isCol(x));
    if (pros.length && pros.length < us.length) { const old = T1.e; if (pros[0] !== old) T1.clear = ''; T1.e = pros[0]; T1.alts = pros.slice(1); if (!T1.alts.length) T1.clear = 'one'; f.ts = f.ts.map(x => (x === old ? T1.e : x)); } }
  const alts = T1 && T1.alts && T1.alts.length ? T1.alts : null;
  if (alts && !champQ && (!T1.clear || (T1.clear === 'follow' && f.bare && !T1.e.twin))) {
    const opts = await Promise.all([T1.e, ...alts].slice(0, 6).map(x => unitOf(C, x, f.g, false, f, T1)));
    out.answer = A('whichOne', 'Which one?', { options: opts, more: Math.max(0, alts.length + 1 - 6), asks: !f.bare, line: `${plural(alts.length + 1, 'team')} answer to those words. Pick one.`, note: alts.length + 1 > 6 ? `${alts.length + 1 - 6} more ${alts.length + 1 - 6 === 1 ? 'team matches' : 'teams match'}. Add the school or city to narrow it.` : null });
    return out;
  }
  out.answer = await route0(C, q, f, nq, has, when, injQ, champQ);
  if (T1 && out.answer && !champQ) {
    const a = out.answer; const shown = a.team || (a.tile && a.tile.team);
    if (T1.e.twin && a.kind !== 'pair' && shown && shown.league === T1.e.lk && shown.id === T1.e.id) out.alternatives.push({ label: `${gOf(T1.e.twin)}'s instead`, query: requery(f, T1, T1.e.twin) });
    /* a question about one team's game lists no other teams that share a word of the name (the Lakers, not Mercyhurst) */
    if (alts && !(CHANCE.test(nq) && ['score', 'nextGame'].includes(a.kind))) out.also = await Promise.all(alts.slice(0, 6).map(x => unitOf(C, x, f.g, false, f.bare ? null : f, T1)));
  }
  return out;
}
async function route0(C, q, f, nq, has, when, injQ, champQ) {
  const P = f.ps, T = f.ts, R = f.rs, one1 = P.length === 1 && !T.length, team1 = T.length === 1 && !P.length;
  const wantsGloss = /\b(mean|means|meaning|define|explain|glossary|legend)\b/.test(nq) && /\b(injur\w*|dtd|day to day|questionable|doubtful|probable|gtd|out|game time)\b/.test(nq);
  if (wantsGloss && !P.length && !T.length) return A('glossary', 'What the injury words mean', { words: glossary(), line: 'Statuses come from each league\'s official injury report.', source: 'League injury reports' });
  if ((has(/\bunrivaled\b/) || (f.us.length && f.bare)) && !P.length && !T.length) return unrivaledAns(C, f);
  const whatIf = (/\bwhat if\b/.test(nq) || /\bif\b.*\b(hurt|injured|out|healthy|plays?|played|playing|wasn t|weren t|isn t|was|were|without|sits|misses)\b/.test(nq) || /\bwithout\b/.test(nq)) && P.length === 1 && /\b(predict|prediction|chance|chances|odds|win|forecast|tonight|game|line|spread)\b/.test(nq);
  if (whatIf) { const r = await whatIfAns(C, P[0], nq); if (r) return r; }
  /* "Lakers chances tonight", "who wins the Duke game", "will UConn win": the team's game now or next, with the game
     page's own win chance (M7, Dec 5 audit: the words found Mercyhurst and no chance) */
  if (CHANCE.test(nq) && T.length === 1 && !P.length && !champQ && !injQ) return chanceAns(C, T[0], f);
  /* round 12 audit 2 m4: "who will win lakers hawks" when the two meet now or today: that game's own chance (the live
     forecast), not the neutral-floor season estimate */
  if (CHANCE.test(nq) && T.length === 2 && !P.length && !champQ && !injQ && T[0].lk === T[1].lk) {
    const g = await meetToday(C, T[0], T[1]); if (g) return chanceAns(C, T[0], f);
  }
  if (champQ && !P.length && !injQ) return championsAns(C, nq, f);
  if (injQ && !(one1 && !/\b(team|teams|report|list|all|most|every)\b/.test(nq))) {
    if (one1) return injuryOne(C, P[0]);
    const tonight = /\b(tonight|today)\b/.test(nq) && !T.length; return injuriesAns(C, f, nq, { team: T[0] || null, tonight });
  }
  if (injQ && one1) return injuryOne(C, P[0]);
  const chanQ = /\b(channel|channels|tv|televised|broadcast|network|station|stream|streaming|what s it on|watch)\b/.test(nq);
  if (chanQ && (team1 || one1)) return channelAns(C, team1 ? T[0] : { type: 't', lk: P[0].lk, id: String(P[0].team.id), t: P[0].team });
  const gameQ = when || (/\b(score|scores|box score|box|shot chart|shots|missed|misses|made|field goals|fg|shooting|result|final score)\b/.test(nq) && /\b(game|last|tonight|today|yesterday|vs|against|at|score|result)\b/.test(nq)) || (team1 && /\b(score|result|did .* win|win|won|lose|lost)\b/.test(nq));
  if (gameQ && one1 && P[0].team && !/\b(career|average|averages|averaging|season)\b/.test(nq)) { const r = await playerGameAns(C, P[0], nq, when); if (r) return r; }
  if (team1 && /\b(next|upcoming|when (do|does|is|are)|play next|playing next|next game)\b/.test(nq) && !/\bschedule\b/.test(nq)) return nextGameAns(C, T[0]);
  if (gameQ && team1) return scoreAns(C, T[0], nq, when);
  if (one1 && /\b(career|all time|all-time|lifetime|total|totals)\b/.test(nq)) return careerAns(C, P[0], nq);
  if (one1 && !when && (/\b(average|averages|averaging|per game|ppg|rpg|apg|how many|percent(age)?|pct|shooting|stats|stat line|numbers)\b/.test(nq) || (catOf(nq) && /\b(his|her|their)\b/.test(nq)))) return playerStatsAns(C, P[0], nq);
  const leadQ = /\b(lead|leader|leaders|leads|led|top|best|most|highest|who has the most|who scores|scored the most|top scorer|leading scorer)\b/.test(nq);
  if (!P.length && !T.length && /\b(most points in a game|single game|in a game|career high|record for)\b/.test(nq)) { const r = await nightLeadersAns(C, nq, null); const base = r || await leadersAns(C, nq); base.note = 'All-time and single-game records are not in RIVL\'s free sources. ' + (r ? 'Here are the biggest lines of the latest night.' : 'Here are this season\'s leaders.'); return base; }
  if (!P.length && !T.length && when && when.ymd && leadQ) { const r = await nightLeadersAns(C, nq, when); if (r) return r; }
  if (!P.length && !T.length && !R.length && leadQ && (catOf(nq) || /\b(leader|leaders|top scorer|leading scorer|rookie)\b/.test(nq)) && !/\b(recruit|recruits|high school|prospect|class of)\b/.test(nq)) return leadersAns(C, nq);
  if (!P.length && !T.length && /\b(rookie|rookies)\b/.test(nq)) return leadersAns(C, nq);
  if (!T.length && /\b(ap poll|poll|top 25|rankings|ranking|ranked teams)\b/.test(nq)) { const r = await rankingsAns(C, nq, f); if (r) return r; }
  if (/\b(standing|standings|first place|last place|seed|rank|ranked|ranking|record|where (are|is)|playoff picture|table|conference)\b/.test(nq) && !P.length && !R.length && !/\b(recruit|high school|prospect)\b/.test(nq)) {
    if (team1) return recordAns(C, T[0]); if (!T.length) return standingsAns(C, nq, f); }
  if (!R.length && !P.length && !T.length && has(/high ?school|\bhs\b|recruit|prospect|class of 20\d\d|prep /)) return recruitsAns(C, nq);
  if (!P.length && !T.length && !R.length) {
    if (has(/ standing| table/)) return standingsAns(C, nq, f);
    if (has(/ score| scores| games? | tonight| today| tomorrow| yesterday| last night| live| who won| who plays| who is playing| who s playing|whos playing| on tv | slate| results?/) && !has(/ who plays (point|center|guard|forward)|best plays|plays of/)) {
      const otherDay = has(/ (mon|tues|wednes|thurs|fri|satur|sun)day | this week| next week| weekend /) && !(when && when.ymd);
      if (!otherDay) return slateAns(C, nq, when);
      return A('slate', 'Scores', { day: null, word: null, counts: null, mine: [], leagues: [], line: 'Pick the day on the Scores screen.', go: { to: 'scores', date: null, league: null } });
    }
    return null;
  }
  if (P.length >= 2) return comparePlayers(C, P.slice(0, 4));
  if (T.length >= 2 && !P.length) { let [a, b] = T; const hOf = x => f.hits.find(h => h.e === x), lvl = (x, o) => { const h = hOf(x); return (h && h.alts && h.alts.find(y => isCol(y) === isCol(o))) || x; };
    if (isCol(a) !== isCol(b)) { if (isCol(a)) b = lvl(b, a); else a = lvl(a, b); }
    if (isCol(a) && isCol(b) && !f.g) { const lk = followed(a) ? a.lk : followed(b) ? b.lk : 'ncaam'; a = a.lk === lk ? a : a.twin || a; b = b.lk === lk ? b : b.twin || b; }
    return compareTeams(C, a, b, f); }
  if (R.length && !P.length && !T.length) return recruitAns(C, R[0]);
  if (one1) {
    const e = P[0];
    if (has(/ injur| hurt| status| health| out /)) return injuryOne(C, e);
    if (has(/ tonight| today| playing| next game| when .* play/)) { if (e.team) return nextGameAns(C, { type: 't', lk: e.lk, id: String(e.team.id), t: e.team }); }
    const bi = BIOQ.find(([, re]) => re.test(nq)); if (bi) return bioAns(C, e, bi[0]);
    const T0 = PERSONAL.test(nq) || /\b(nickname|awards?|charity|foundation|shoes?|sneakers?|degree|graduated)\b/.test(nq) ? topicOf(nq) : null; if (T0) return factsAns(C, e, T0);
    return playerCard(C, e);
  }
  if (T.length === 1) {
    const e = T[0];
    if (has(/ schedule| upcoming| games left/)) return scheduleAns(C, e);
    if (has(/ roster| how many players| players| coach| coaches| who coaches/)) return rosterAns(C, e, nq);
    if (e.twin) return pairAns(C, e, f.g);
    return teamCard(C, e);
  }
  return null;
}
/* the name matches for the old fields (best, pair, whichOne, teams, players), shaped exactly as before */
async function entityLists(C, f, ansKind) {
  const out = { best: null, pair: null, whichOne: [], teams: [], moreTeams: 0, players: [] };
  const ps = f.ps.slice(); const L = lk => LEAGUES[lk];
  const plRow = e => ({ player: hubPlayer(L(e.lk), e.p, C.ctx), team: e.team ? teamModel(L(e.lk), e.team, C.ctx) : null, league: e.lk, leagueLabel: LABEL(e.lk), matched: null, line: e.p.s && e.p.s.gp ? { gp: num(e.p.s.gp), pts: num(e.p.s.pts), reb: num(e.p.s.reb), ast: num(e.p.s.ast) } : null, go: goPlayer(e.lk, e.id) });
  out.players = ps.map(plRow);
  return out;
}
async function search(query) {
  await U.ready(); const text = norm(query); const qstr = str(String(query == null ? '' : query).trim());
  if (RV.isFixtures() && root.RVFIX && root.RVFIX.vm && root.RVFIX.vm.search && root.RVFIX.vm.search[text]) return U.fxGet('search', text);
  if (text.length < 2) return finish(Object.assign(emptyOf('search'), { query: qstr, text: str(text) }));
  try {
    const I = await index(); const fol = U.readFollows(); FOL = fol; CITIES = I.cities; TNAMES = I.tnames;
    const C = { I, ctx: { follows: fol, idx: I.idx, clipGames: new Set() }, src: call() };
    const r = await route(C, query); C.src.done(); const f = r.f; let a = r.answer;
    const base = { query: qstr, text: str(text), gender: f.g === 'w' ? 'Women' : f.g === 'm' ? 'Men' : null, kind: 'none', answer: null, corrected: null, alternatives: r.alternatives || [], best: null, pair: null, whichOne: [], teams: [], moreTeams: 0, players: [] };
    /* the name matches: other players that fit the words, other teams ("Also") */
    const T1h = f.hits.length === 1 ? f.hits[0] : null;
    if (T1h && (T1h.score < 2 || T1h.fixed) && T1h.e.type !== 'r') base.corrected = { name: T1h.e.name };
    if (a && a.kind === 'whichOne') { base.whichOne = a.options; base.moreTeams = a.more; }
    if (a && a.kind === 'pair') { base.best = { school: a.school, college: true, matched: 'exact', teams: a.tiles, other: null }; base.pair = a.tiles; }
    if (a && a.kind === 'team') base.best = { school: a.team.name, college: !!a.team.gender, matched: 'exact', teams: [a.tile], other: null };
    if (r.also) base.teams = r.also;
    if (a && a.kind === 'player') { const shown = a.player.id, rows = (await entityLists(C, f)).players; base.players = [...rows.filter(p => p.player.id === shown).slice(0, 1), ...rows.filter(p => p.player.id !== shown)]; }   /* the answered player first, as the old shape had it */
    /* a lone name shared by several players ("Williams", "Jalen"): a list to choose from, not one guess */
    if (a && a.kind === 'player' && f.bare && f.toks.length === 1) { const tok = f.toks[0]; const same = I.ents.filter(e => e.type === 'p' && e.al.some(x => x.split(' ').includes(tok)));
      const pts = e => (e.p.s || {}).pts || 0, srt = same.slice().sort((x, y) => (followed(y) - followed(x)) || pts(y) - pts(x));
      if (same.length > 1 && !NICK[tok] && (same.length > 3 || pts(srt[1]) >= 0.6 * pts(srt[0]))) {
        const rows = same.sort((x, y) => (followed(y) - followed(x)) || (((y.p.s || {}).pts || 0) - ((x.p.s || {}).pts || 0))).slice(0, 10).map(e => ({ player: hubPlayer(LEAGUES[e.lk], e.p, C.ctx), team: e.team ? teamModel(LEAGUES[e.lk], e.team, C.ctx) : null, league: e.lk, leagueLabel: LABEL(e.lk), line: e.p.s && e.p.s.gp ? { gp: num(e.p.s.gp), pts: num(e.p.s.pts), reb: num(e.p.s.reb), ast: num(e.p.s.ast) } : null, go: goPlayer(e.lk, e.id) }));
        a = A('players', `Players named ${query.trim()}`, { rows, line: `${plural(same.length, 'player')} match. Pick one.`, note: same.length > 10 ? `${same.length - 10} more. Add a first name to narrow it.` : null }); base.players = rows.map(r => Object.assign({ matched: 'words' }, r)); } }
    if (!a) {
      const web = f.toks.length >= 3 && !f.hits.length ? await webAns(C, query).catch(() => null) : null;
      if (web) a = web;
      else { const near = nearNames(I, query); a = A('none', `Nothing found for "${qstr}"`, { near: near.map(e => ({ label: e.name, sub: e.type === 'p' ? `${e.team ? e.team.short || e.team.name : ''}${e.team ? ', ' : ''}${LABEL(e.lk)}` : e.type === 't' ? (isCol(e) ? `${gOf(e)}, ${LABEL(e.lk)}` : LABEL(e.lk)) : e.type === 'r' ? `Recruit, class of ${e.r.cls}` : 'Unrivaled', go: e.type === 'p' ? goPlayer(e.lk, e.id) : e.type === 't' ? { to: 'team', league: e.lk, id: e.id } : e.type === 'r' ? { to: 'recruit', gender: e.r.g, cls: e.r.cls, slug: null } : { to: 'unrivaled', club: e.id } })), suggestions: ((f.g || GWORD[text]) === 'w' ? TRY_W : (f.g || GWORD[text]) === 'm' ? TRY_M : TRY).map(([label, query2]) => ({ label, query: query2 })), line: near.length ? 'Did you mean one of these?' : 'Try a player, a team, a school, or a question.' }); }
    }
    if (a.alt) { base.alternatives.push(a.alt); delete a.alt; }
    if (a.alts) { base.alternatives.push(...a.alts); delete a.alts; }
    if (a.kind === 'injuries' && a.sorts && a.reports.some(rp => rp.counts.listed > 2)) base.alternatives.push(...a.sorts.filter(s => !s.on).map(s => ({ label: s.label, query: s.query })));
    if (C.src.late && a.kind !== 'none') { a.note = [a.note, 'Some live details did not load in time.'].filter(Boolean).join(' '); base.partial = true; }
    base.kind = a.kind; base.answer = a;
    return finish(Object.assign(base, { empty: a.kind === 'none', error: null, updatedAt: stamp(U.nowMs(), a.source && typeof a.source === 'string' ? a.source : 'RIVL search') }));
  } catch (e) { return fail('search', { query: qstr, text: str(text) }, e); }
}

/* required fields, for the check page and the tests */
const REQUIRED = RV.required, under = (p, list) => list.map(x => p + '.' + x);
REQUIRED.search = [...U.COMMON_REQUIRED, 'query', 'gender', 'kind!', 'answer', 'answer.kind', 'answer.title', 'answer.line', 'alternatives!', 'alternatives[].label!', 'alternatives[].query!', 'best', 'pair', ...under('pair[]', U.TILE_REQUIRED), 'whichOne!', 'whichOne[].school!', 'whichOne[].teams!', ...under('whichOne[].teams[]', U.TILE_REQUIRED), 'teams!', 'teams[].school!', ...under('teams[].teams[]', U.TILE_REQUIRED), 'moreTeams!', 'players!', 'players[].player.id!', 'players[].player.name.full!', 'players[].player.photo', 'players[].player.photoGuessed!', 'players[].team', 'players[].league!', 'players[].line'];
RV.search = search;
RV._search = { norm, findAll, index, gsplit, kinds: ['pair', 'team', 'whichOne', 'player', 'players', 'injuries', 'injury', 'glossary', 'leaders', 'nightLeaders', 'standings', 'rankings', 'record', 'schedule', 'nextGame', 'score', 'channel', 'playerGame', 'slate', 'compare', 'champion', 'recruit', 'recruits', 'unrivaled', 'career', 'playerStats', 'bio', 'roster', 'whatIf', 'facts', 'none'] };
})(typeof window !== 'undefined' ? window : globalThis);
