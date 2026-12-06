/* News loaders: the ESPN answers the News model (models/news.js) reads, fetched here because RV has no news call.
   Registered with core/data.js as query('newsFeed') and query('newsArticle', league, id).

   newsFeed() -> the input for news(): {feeds:{nba, wnba, ncaam, ncaaw}, teams:[team models for tagged teams],
     playerTeams:{'<league>:<athlete id>': team model} (each tagged athlete's own team, from data/leaders.json),
     follows, injuries (RV.injuries()), recruits:[boys, girls boards], recruitsBefore:[the boards as last seen], fetchedAt}
     Live: ESPN's site API news list per league (`${HW.API(L)}/news?limit=50`, the list the old app filed the wire from).
     The boards as last seen are a small copy kept in localStorage (rivl:news:recruits), replaced once a day, so a new
     commitment or a flip shows on Recruiting the next day too.
   newsArticle(league, id) -> {full: ESPN's content answer ({headlines:[article]}) or null, failed: bool, reason}
     Live: content.core.api.espn.com/v1/sports/news/<id>, one call per story. The browser may refuse it (no CORS header);
     then failed is true and the reader shows the description and a "Read on ESPN" link.
   With fixtures (?fx=1): the six real NBA articles in tests/ui/gsum.json plus the made-up pieces below (marked), one
   made-up full story for the reader, and the boards with their top commitments marked new. */

const LKS = ['nba', 'wnba', 'ncaam', 'ncaaw'];
const SNAP = 'rivl:news:recruits';
const DAY = 864e5;

const RVx = () => window.RV;
const fx = () => !!(RVx() && RVx().isFixtures && RVx().isFixtures());

async function getJson(url, ms = 7000) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const t = ctl ? setTimeout(() => ctl.abort(), ms) : 0;
  try {
    const r = await fetch(url, ctl ? { signal: ctl.signal } : undefined);
    if (!r.ok) return null;
    return await r.json();
  } catch (e) {
    return null;
  } finally { clearTimeout(t); }
}

/* ---------- fixtures (made up, except gsum.json) ---------- */
const PIC = new URL('../../tests/ui/wide.jpg', import.meta.url).href;
const pic = () => [{ type: 'header', url: PIC, width: 1296, height: 729, caption: null }];
const cat = { team: (id, d) => ({ type: 'team', teamId: Number(id), description: d }), athlete: (id, d) => ({ type: 'athlete', athleteId: Number(id), description: d }),
  league: (d) => ({ type: 'league', description: d }), topic: (d) => ({ type: 'topic', description: d }), event: (id) => ({ type: 'event', eventId: Number(id) }) };
function made(id, type, headline, description, minsAgo, cats, opts = {}) {
  const now = Date.now();
  return { id, type, headline, description, published: new Date(now - minsAgo * 60000).toISOString(), byline: opts.byline || null, premium: false,
    images: opts.noPic ? [] : pic(), categories: cats,
    links: { web: { href: 'https://www.espn.com/nba/story/_/id/' + id }, api: { self: { href: 'https://content.core.api.espn.com/v1/sports/news/' + id } } } };
}
function fixtureFeeds(gsum) {
  const real = ((gsum && gsum.news && gsum.news.articles) || []).map((a, i) => Object.assign({}, a, { published: new Date(Date.now() - (190 + i * 140) * 60000).toISOString() }));
  return {
    nba: { articles: [
      made(990101, 'Recap', 'Doncic scores 41 as the Lakers hold off the Hawks in Atlanta', 'Luka Doncic hit three late threes and the Lakers closed on a 12-4 run to win their fourth road game in a row.', 38,
        [cat.league('NBA'), cat.team(13, 'Los Angeles Lakers'), cat.team(1, 'Atlanta Hawks'), cat.athlete(3945274, 'Luka Doncic'), cat.event(401909952)], { byline: 'RIVL fixture' }),
      made(990102, 'HeadlineNews', 'Thunder guard Gilgeous-Alexander probable Saturday with wrist soreness', 'The reigning scoring leader was limited at practice but is expected to play against the Suns.', 65,
        [cat.topic('news'), cat.league('NBA'), cat.team(25, 'Oklahoma City Thunder'), cat.athlete(4278073, 'Shai Gilgeous-Alexander')], { noPic: true }),
      made(990103, 'HeadlineNews', 'Lakers will start Jarred Vanderbilt in place of injured forward', 'The change is for one game while the starting forward rests a sore ankle.', 120,
        [cat.topic('news'), cat.league('NBA'), cat.team(13, 'Los Angeles Lakers')], { noPic: true }),
      made(990104, 'Story', 'How Oklahoma City built the league\'s best defense again', 'Length, switching and a bench that never drops off: a look at the numbers behind the Thunder start.', 300,
        [cat.league('NBA'), cat.team(25, 'Oklahoma City Thunder')]),
      /* round 5 (made up, shaped on Ray's Dec 6 screenshots): a game story ESPN tags with the other team and a player it
         never names (the row must say Tatum, Celtics), an injury post that names its team before the player, and a
         lineup post that is not injury news */
      made(990105, 'HeadlineNews', "Jayson Tatum takes 'big step' with efficient night in Celtics' NBA Cup win", 'Boston Celtics forward Jayson Tatum is still working his way back in his return from Achilles surgery.', 140,
        [cat.topic('news'), cat.league('NBA'), cat.team(8, 'Detroit Pistons'), cat.athlete(4066354, 'Payton Pritchard'), cat.athlete(4065648, 'Jayson Tatum')], { noPic: true }),
      made(990106, 'HeadlineNews', "Pistons' Cade Cunningham ruled out for NBA Cup game vs. Celtics", 'The guard has a sore left hip and will sit out the quarterfinal in Detroit.', 160,
        [cat.topic('news'), cat.league('NBA'), cat.team(2, 'Boston Celtics'), cat.team(8, 'Detroit Pistons'), cat.athlete(4432166, 'Cade Cunningham')], { noPic: true }),
      made(990107, 'HeadlineNews', "Victor Wembanyama calls Spurs' starting five NBA's best after scoring 40 in win", 'The center said the group has not lost with all five on the floor.', 180,
        [cat.topic('news'), cat.league('NBA'), cat.team(24, 'San Antonio Spurs'), cat.athlete(5104157, 'Victor Wembanyama')], { noPic: true }),
      ...real,
    ] },
    wnba: { articles: [
      made(990201, 'Story', 'Aces bring back their core for another title run', 'Las Vegas kept its starting five together after a busy week of off season moves.', 240,
        [cat.league('WNBA'), cat.team(17, 'Las Vegas Aces')]),
      made(990202, 'HeadlineNews', 'Sources: 2027 WNBA season expected to start May 7, end no later than Oct. 24', 'The league and the players union are close on the calendar for next season.', 200,
        [cat.topic('news'), cat.league('WNBA')], { noPic: true }),
      made(990203, 'HeadlineNews', 'Veteran guard will miss two weeks with a sprained ankle', 'The guard was hurt in a pickup game and is day-to-day after that.', 210,
        [cat.topic('news'), cat.league('WNBA')], { noPic: true }),
    ] },
    ncaam: { articles: [
      made(990301, 'Recap', 'Duke pulls away late to stay unbeaten', 'The Blue Devils outscored their visitors by 14 in the final eight minutes behind a career night from their freshman wing.', 150,
        [cat.league("NCAA Men's Basketball"), cat.team(150, 'Duke Blue Devils')]),
      made(990302, 'Story', 'Five-star center from the class of 2027 commits to Kentucky', 'The 6-foot-11 prospect picked the Wildcats over Baylor after an official visit last month.', 420,
        [cat.league("NCAA Men's Basketball"), cat.team(96, 'Kentucky Wildcats')]),
      /* ESPN's automatic preview: no byline, "Team (record) at Team (record)", the two-logo graphic as its picture */
      made(990303, 'Preview', "Duke visits No. 9 Kentucky following Foster's 22-point game", 'Duke Blue Devils (8-0) at Kentucky Wildcats (6-2)', 170,
        [cat.league("NCAA Men's Basketball"), cat.team(150, 'Duke Blue Devils'), cat.team(96, 'Kentucky Wildcats')]),
    ] },
    ncaaw: { articles: [
      made(990401, 'Story', 'Hidalgo sets a Notre Dame record with 11 steals', 'The junior guard also scored 28 points as the Irish ran away in the second half.', 95,
        [cat.league("NCAA Women's Basketball"), cat.team(87, 'Notre Dame Fighting Irish'), cat.athlete(5174674, 'Hannah Hidalgo')]),
      made(990402, 'Story', 'South Carolina lands the top guard in the class of 2027', 'Dawn Staley adds another five-star prospect to a class already ranked first in the country.', 520,
        [cat.league("NCAA Women's Basketball"), cat.team(2579, 'South Carolina Gamecocks')]),
      made(990403, 'Recap', 'USC holds off UCLA in the first meeting of the season', 'The Trojans shot 52 percent and survived a fourth quarter push from the Bruins.', 700,
        [cat.league("NCAA Women's Basketball"), cat.team(30, 'USC Trojans')]),
    ] },
  };
}
/* Made up for the reader: the story text of the fixture recap (990101). Nothing here is a real report. */
const FIXTURE_STORY = [
  'ATLANTA -- Luka Doncic scored 41 points, 17 of them in the fourth quarter, and the Los Angeles Lakers held off the Atlanta Hawks on Tuesday night.',
  'Atlanta led by six with seven minutes to play before Doncic hit three threes in a span of four possessions. Austin Reaves added 22 points and eight assists.',
  'Los Angeles outscored Atlanta 31-20 in the final quarter and held the Hawks without a field goal for the last three minutes.',
  'The Hawks were led by Trae Young with 29 points and 11 assists. Atlanta shot 9 of 30 from three and lost for the third time in four games.',
  'The Lakers return home to face Oklahoma City on Thursday. The Hawks visit Orlando on Wednesday.',
].map((p) => '<p>' + p + '</p>').join('');

/* ---------- recruits snapshot ---------- */
function snapRead() { try { return JSON.parse(localStorage.getItem(SNAP) || 'null'); } catch (e) { return null; } }
function snapOf(boards) {
  const rows = {};
  boards.forEach((b) => ((b && b.rows) || []).forEach((r) => { rows[r.id] = { c: !!r.committed, to: r.committedTo ? r.committedTo.name : null }; }));
  return { at: Date.now(), rows };
}
function beforeFrom(snap) {
  if (!snap || !snap.rows) return [];
  return [{ rows: Object.keys(snap.rows).map((id) => ({ id, committed: snap.rows[id].c, committedTo: snap.rows[id].to ? { name: snap.rows[id].to } : null })) }];
}

/* ---------- loaders ---------- */
export async function newsFeed() {
  const RV = RVx(); const HW = window.HW; const U = RV._util;
  const isFx = fx();
  let feeds;
  if (isFx) {
    const gsum = await getJson(new URL('../../tests/ui/gsum.json', import.meta.url).href);
    feeds = fixtureFeeds(gsum);
  } else {
    feeds = {};
    const got = await Promise.all(LKS.map((lk) => (HW.jSoft ? HW.jSoft(`${HW.API(HW.LEAGUES[lk])}/news?limit=50`, 300000) : getJson(`${HW.API(HW.LEAGUES[lk])}/news?limit=50`))));
    LKS.forEach((lk, i) => { if (got[i]) feeds[lk] = got[i]; });
  }
  const [injuries, boys, girls, ctx] = await Promise.all([
    RV.injuries({}).catch(() => null), RV.recruits({}).catch(() => null), RV.recruits({ gender: 'girls' }).catch(() => null),
    U.baseCtx(LKS).catch(() => null),
  ]);
  /* team models for the tagged teams (names and logos on the Categories rows and filter sheet) */
  const teams = []; const seen = new Set();
  LKS.forEach((lk) => ((feeds[lk] && feeds[lk].articles) || []).forEach((a) => (a.categories || []).forEach((c) => {
    const id = c.type === 'team' ? String(c.teamId || (c.team && c.team.id) || '') : '';
    if (!id || seen.has(lk + ':' + id) || !ctx || !HW.LEAGUES[lk]) return; seen.add(lk + ':' + id);
    try { const t = U.teamModel(HW.LEAGUES[lk], { id }, ctx); if (t && t.name) teams.push(t); } catch (e) { /* unknown team: the tag keeps the feed's words */ }
  })));
  /* and the followed teams (the For you filter names them) */
  ((RV.follows.all() || {}).teams || []).forEach((f) => {
    const lk = f.league; const id = String(f.id);
    if (seen.has(lk + ':' + id) || !ctx || !HW.LEAGUES[lk]) return; seen.add(lk + ':' + id);
    try { const t = U.teamModel(HW.LEAGUES[lk], { id }, ctx); if (t && t.name) teams.push(t); } catch (e) { /* unknown team */ }
  });
  /* each tagged athlete's own team, from the season file every player page reads (data/leaders.json: id, team abbr):
     the story row names the player's team, never another team the story tags (models/news.js subjectOf) */
  const playerTeams = {};
  const hub = HW.hub && HW.hub.leaders ? await Promise.resolve(HW.hub.leaders()).catch(() => null) : null;
  LKS.forEach((lk) => {
    const L = HW.LEAGUES[lk]; const ps = (hub && hub.leagues && hub.leagues[lk] && hub.leagues[lk].players) || []; if (!L || !ps.length || !ctx || !U.teamByAbbr) return;
    const want = new Set(); ((feeds[lk] && feeds[lk].articles) || []).forEach((a) => (a.categories || []).forEach((c) => { if (c.type === 'athlete') want.add(String(c.athleteId || (c.athlete && c.athlete.id) || '')); }));
    ps.forEach((p) => {
      if (!want.has(String(p.id)) || !p.team) return;
      try { const t = U.teamByAbbr(L, p.team, ctx, p.teamName); if (t && t.id) playerTeams[lk + ':' + p.id] = t; } catch (e) { /* unknown team: no team on the row */ }
    });
  });
  const boards = [boys, girls].filter((b) => b && Array.isArray(b.rows));
  let recruitsBefore;
  if (isFx) {
    /* fixtures: the first four committed players on each board count as new since the last visit */
    recruitsBefore = boards.map((b) => { let n = 0; return { rows: b.rows.map((r) => (r.committed && n++ < 4 ? { id: r.id, committed: false, committedTo: null } : { id: r.id, committed: r.committed, committedTo: r.committedTo })) }; });
  } else {
    const snap = snapRead();
    recruitsBefore = beforeFrom(snap);
    if (boards.length && (!snap || Date.now() - snap.at > DAY)) { try { localStorage.setItem(SNAP, JSON.stringify(snapOf(boards))); } catch (e) { /* storage full: no day-over-day changes */ } }
  }
  return { feeds, teams, playerTeams, follows: RV.follows.all(), injuries, recruits: boards, recruitsBefore, fetchedAt: Date.now(), empty: false };
}

export async function newsArticle(league, id) {
  if (fx()) {
    if (String(id) === '990101') return { full: { headlines: [Object.assign(fixtureFeeds(null).nba.articles[0], { story: FIXTURE_STORY })] }, failed: false, empty: false };
    return { full: null, failed: true, reason: 'fixture', empty: false };
  }
  const full = await getJson('https://content.core.api.espn.com/v1/sports/news/' + encodeURIComponent(id));
  const a = full && full.headlines && full.headlines[0];
  return a ? { full, failed: false, empty: false } : { full: null, failed: true, reason: 'fetch', empty: false };
}

export { fixtureFeeds };
