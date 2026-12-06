/* News tab model (FotMob's News: For you, Latest, Injuries, Recruiting, then each league).

   RV has no league news call (parity L: "League news and the breaking wire are not modelled"), so this model reads the
   ESPN answers the engine already reads, as they come: the site API news list per league (`${HW.API(L)}/news`, the
   same feed js/core.js files the wire from) and, for the reader, the full article (`links.api.self` on each article,
   content.core.api.espn.com/v1/sports/news/<id>, answered as {headlines:[article]}). Pure: same input, same output.

   news(input, opts)
     input: {feeds: {nba, wnba, ncaam, ncaaw: ESPN news list answers ({articles:[...]})}, full: {id: full article answer},
             playerTeams: {'<league>:<athlete id>': RV team} (a tagged player's own team), injuries: RV.injuries() answer, recruits: [RV.recruits() answers], recruitsBefore: [the same, from an earlier
             visit], follows: RV.follows.all(), teams: [RV team objects, for names and logos of tagged teams]}
     opts:  {section ('forYou' | 'latest' | 'injuries' | 'recruiting' | a league key), now (ms)}
   ->
     {sections:[{key, label, selected, count}], pills (All plus leagues),
      forYou:[article] (tagged with a followed team or player; by follow order, then newest),
      latest:[article] (every league, newest first), byLeague:{nba:[article], ...} (newest first),
      wire:[wire] (ESPN's short news posts, newest first),
      injuries:{items:[injuryItem]} (injury news only, see injuryOf, plus injury report changes, newest first),
      recruiting:{changes:[change], articles:[article]},
      article(id) -> the full article model for the reader (story text when the full answer is in input.full),
      missing}
   article: {id, league, leagueLabel, type, typeText, headline, description, image:{url, width, height, alt} or null,
             sourceName ('ESPN'), byline, published (iso), publishedText ("8 hours ago"), dayText, tags:[{kind (team,
             player, league), id, league, label, logo, href, followed}], story:{available, paragraphs:[text] or null,
             apiUrl (fetch this for the full text), webUrl}, premium, game:{id, href} or null, related:[{id, headline,
             publishedText, href}] (3), href ('#news/<league>/<id>'), followRank,
             subject:{player: tag or null, team: tag or null} (who the row is about: subjectOf), injury:{status} or null}
   wire: {id, league, kind (injury | lineup | signing | trade | other), kindText, headline, description, players, teams,
          publishedText, href}
   Dropped on purpose: betting pieces (the feed files them under the "Sports Betting" league), ESPN+ pieces (premium:
   the feed stops at the paywall) and clips without text (type Media). */
import { LEAGUE_ORDER, LEAGUE_LABEL, leaguePills, teamOf, href, plural, clean, BETTING, isNum, dayOf, ymdOf, basketballDay, injuryWord, injurySeverity, playerOf, underPill } from './util.js';

const NEWS_LEAGUES = ['nba', 'wnba', 'ncaam', 'ncaaw'];
const TYPE_TEXT = { Story: 'Story', HeadlineNews: 'News', Recap: 'Recap', Preview: 'Preview', Blog: 'Blog', Media: null };
const isWire = (a) => a && a.type === 'HeadlineNews' && (a.categories || []).some((c) => c.type === 'topic' && /^news\b/i.test(c.description || ''));
const isBetting = (a) => (a.categories || []).some((c) => (c.type === 'league' && /betting/i.test(c.description || '')) || (c.type === 'topic' && /betting|odds/i.test(c.description || ''))) || BETTING.test(a.headline || '');
const readable = (a) => !!(a && a.headline && !a.premium && !/^media$/i.test(a.type || '') && !((a.video || a.videos || []).length && !a.description));

/** "Just now", "5 minutes ago", "8 hours ago", "Yesterday", "3 days ago", else the date */
export function ago(iso, nowMs) {
  const ms = Date.parse(iso || ''); if (!isFinite(ms)) return null;
  const now = nowMs == null ? Date.now() : nowMs; const m = Math.floor((now - ms) / 60000);
  if (m < 1) return 'Just now'; if (m < 60) return plural(m, 'minute') + ' ago';
  const h = Math.floor(m / 60); if (h < 24) return plural(h, 'hour') + ' ago';
  const ref = basketballDay(now); const d = dayOf(ymdOf(ms), ref);
  if (d.relative === 'Yesterday') return 'Yesterday';
  const days = Math.round((Date.parse(ref + 'T12:00:00Z') - Date.parse(d.ymd + 'T12:00:00Z')) / 864e5);
  return days > 0 && days < 7 ? plural(days, 'day') + ' ago' : d.day;
}
/** the largest picture the article carries, with words for it: the feed's alt, else its caption, else the headline */
function bestImage(a) {
  const im = (a.images || []).filter((i) => i && i.url && !/^media$/i.test(i.type || '')).sort((x, y) => (y.width || 0) - (x.width || 0))[0]
    || (a.images || []).filter((i) => i && i.url).sort((x, y) => (y.width || 0) - (x.width || 0))[0];
  if (!im) return null;
  return { url: im.url, width: isNum(im.width) ? im.width : null, height: isNum(im.height) ? im.height : null, alt: clean(im.alt) || clean(im.caption) || clean(a.headline), altFromFeed: !!im.alt };
}
/** the story's HTML as plain paragraphs (the reader lays them out; no markup from the feed reaches the page) */
function paragraphs(html) {
  if (!html) return null;
  const txt = String(html).replace(/<\s*(br|\/p|\/h\d|\/li)\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&rsquo;/g, "'").replace(/&ldquo;|&rdquo;/g, '"').replace(/&mdash;|\u2014/g, ', ').replace(/&ndash;|\u2013/g, '-');
  const out = txt.split(/\n+/).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
  return out.length ? out : null;
}
const HEAD = { nba: 'nba', wnba: 'wnba', ncaam: 'mens-college-basketball', ncaaw: 'womens-college-basketball' };
/** ESPN's headshot address for a player id (the address the engine uses); a missing picture falls back in the face */
const headshot = (lk, id) => (HEAD[lk] && /^\d+$/.test(String(id)) ? 'https://a.espncdn.com/i/headshots/' + HEAD[lk] + '/players/full/' + id + '.png' : null);
function teamIndex(teams) {
  const by = {}; (teams || []).forEach((t) => { if (t && t.id && t.league) by[t.league + ':' + t.id] = t; }); return by;
}
function followIndex(f) {
  const order = {}; let i = 0;
  ((f && f.teams) || []).forEach((t) => { order['team:' + t.league + ':' + t.id] = i++; });
  ((f && f.players) || []).forEach((p) => { order['player:' + (p.league || p.lk) + ':' + p.id] = i++; });
  return order;
}
/* ESPN's logo address for a team id, the engine's rule (college by id; a pro team is always in the team index) */
const teamLogo = (lk, id) => (/^ncaa/.test(lk) && /^\d+$/.test(String(id)) ? 'https://a.espncdn.com/i/teamlogos/ncaa/500/' + id + '.png' : null);
/* ---------- who a story row is about (round 5, item 1)
   ESPN's categories list every athlete and every team the story touches, in no useful order: a Celtics win over the
   Pistons came tagged [Pistons, Payton Pritchard, ...], and the row took the first athlete and the first team, so it read
   "Payton Pritchard, Detroit Pistons" on a Jayson Tatum story. The rule now:
     player: the tagged athlete the headline names (else the description), earliest mention first; none named, no player.
     team:   that player's own team: the roster data (input.playerTeams, from data/leaders.json), else a tagged team the
             text puts right before the name ("Pistons' Cade Cunningham", "Boston Celtics forward Jayson Tatum"), else the
             one tagged team the text names when it is not named as the opponent; never just another team from the game.
             With no named player: the tagged team the headline names (else the description), else none (the league). */
const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[‘’]/g, "'").toLowerCase();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function teamNames(t, desc, shortName) {
  const out = new Set(); const add = (x) => { const v = fold(x).trim(); if (v.length > 2) out.add(v); };
  [t && t.displayName, t && t.name, t && t.short, t && t.location, t && t.nickname, desc, shortName].forEach(add);
  const d = fold(desc).trim().split(' '); if (d.length > 1) { add(d.slice(0, -1).join(' ')); add(d[d.length - 1]); }
  return [...out].sort((a, b) => b.length - a.length);
}
/* where in text a word or name stands (whole words only), else -1 */
const at = (text, name) => { const m = new RegExp('(^|[^a-z0-9])' + esc(name) + "(?![a-z0-9])").exec(text); return m ? m.index + m[1].length : -1; };
const playerNames = (label) => { const f = fold(label).replace(/\s+(jr\.?|sr\.?|ii|iii|iv)$/, '').trim(); const parts = f.split(' '); return parts.length > 1 && parts[parts.length - 1].length > 3 ? [f, parts[parts.length - 1]] : [f]; };
const OPPONENT = /(vs\.?|versus|against|over|beat|beats|past|tops?|defeats?|edges?|routs?|faces?|visits?|hosts?|at|to) $/;
export function subjectOf(tags, headline, description, playerTeams, lk) {
  const texts = [fold(headline), fold(description)];
  const teams = tags.filter((t) => t.kind === 'team');
  let player = null; let where = null;
  for (const text of texts) {
    let best = null;
    tags.filter((t) => t.kind === 'player').forEach((p) => {
      const names = playerNames(p.label); const i = names.map((n) => at(text, n)).find((x) => x >= 0);
      if (i != null && i >= 0 && (!best || i < best.i)) best = { p, i, names };
    });
    if (best) { player = best.p; where = { text, ...best }; break; }
  }
  const tagOf = (t) => ({ kind: 'team', id: String(t.id), league: lk, label: t.label || t.displayName || t.name, short: t.short || null, logo: t.logo || null, color: t.color || null, altColor: t.altColor || null, href: t.href || href.team(lk, t.id), followed: !!t.followed });
  if (player) {
    const own = playerTeams && playerTeams[lk + ':' + player.id];
    if (own) return { player, team: tagOf(own) };
    /* a team put right before the name: "Pistons' Cade Cunningham", "Boston Celtics forward Jayson Tatum" */
    const near = teams.find((t) => (t.names || []).some((n) => where.names.some((pn) => new RegExp('(^|[^a-z0-9])' + esc(n) + "(?:'s|')?(?:\\s+[a-z-]+){0,2}\\s+" + esc(pn) + '(?![a-z0-9])').test(where.text))));
    if (near) return { player, team: near };
    const named = teams.filter((t) => texts.some((tx) => (t.names || []).some((n) => at(tx, n) >= 0)));
    if (named.length === 1) {
      const t = named[0]; const tx = texts.find((x) => (t.names || []).some((n) => at(x, n) >= 0));
      const i = Math.min(...(t.names || []).map((n) => at(tx, n)).filter((x) => x >= 0));
      if (!OPPONENT.test(tx.slice(Math.max(0, i - 12), i))) return { player, team: t };
    }
    return { player, team: null };
  }
  for (const text of texts) {
    const hit = teams.map((t) => ({ t, i: Math.min(...(t.names || []).map((n) => at(text, n)).filter((x) => x >= 0).concat(Infinity)) })).filter((r) => isFinite(r.i)).sort((a, b) => a.i - b.i)[0];
    if (hit) return { player: null, team: hit.t };
  }
  return { player: null, team: null };
}
/* The feed tags a college team twice (the team, "UConn Huskies", and the school, "University of Connecticut", same
   teamId): one tag per team and per player, the team's own name first (M6: Categories listed UConn Women twice). */
function tagsOf(a, lk, tIdx, fIdx) {
  const tags = []; const seen = new Set();
  const cats = (a.categories || []).slice().sort((p, q) => (p.type === 'team' && q.type === 'team' ? (p.sportId ? 1 : 0) - (q.sportId ? 1 : 0) : 0));
  cats.forEach((c) => {
    if (c.type === 'team') {
      const id = String(c.teamId || (c.team && c.team.id) || ''); if (!id || seen.has('t' + id)) return; seen.add('t' + id); const t = tIdx[lk + ':' + id]; const tm = t ? teamOf(t, lk) : null;
      tags.push({ kind: 'team', id, league: lk, label: tm ? tm.name : clean(c.description), short: (tm && tm.short) || (c.team && c.team.shortDisplayName) || null, logo: (tm && tm.logo) || teamLogo(lk, id), color: (tm && tm.color) || null, altColor: (tm && tm.altColor) || null, href: href.team(lk, id), followed: ('team:' + lk + ':' + id) in fIdx,
        names: teamNames(t, c.description, c.team && c.team.shortDisplayName) });
    } else if (c.type === 'athlete') {
      const id = String(c.athleteId || (c.athlete && c.athlete.id) || ''); if (!id || seen.has('p' + id)) return; seen.add('p' + id);
      tags.push({ kind: 'player', id, league: lk, label: clean(c.description), logo: null, photo: headshot(lk, id), href: href.player(lk, id), followed: ('player:' + lk + ':' + id) in fIdx });
    }
  });
  tags.push({ kind: 'league', id: lk, league: lk, label: LEAGUE_LABEL[lk], logo: null, href: href.stats(lk), followed: false });
  return tags;
}
function gameOf(a, lk) {
  const c = (a.categories || []).find((x) => x.type === 'event' || x.type === 'game');
  let id = c ? String(c.eventId || (c.event && c.event.id) || '') : '';
  /* a recap's own address names its game (".../recap?gameId=401921848", ".../recap/_/gameId/401921848") */
  if (!id) { const m = /gameId[=/](\d{6,})/.exec((a.links && a.links.web && a.links.web.href) || ''); if (m) id = m[1]; }
  return id ? { id, href: href.game(lk, id) } : null;
}
/** gameForArticle(article, games): the game a story is about when the feed tags none (an ESPN story, "Sarah Strong
    delivers as UConn fends off Maryland's late rally", carries the UConn tag only). games: game rows (RV shape) from
    RV.today for the day the story came out and the day before. The game: one of the story's teams played in it, it had
    started before the story came out, and the story names the other team (any of its names) or is a recap.
    -> {id, href, league, opponent (RV team)} or null. */
export function gameForArticle(a, games) {
  if (!a || !Array.isArray(games)) return null;
  const ids = new Set(a.tags.filter((t) => t.kind === 'team').map((t) => String(t.id))); if (!ids.size) return null;
  const words = ' ' + [a.headline, a.description].filter(Boolean).join(' ').toLowerCase() + ' ';
  const pub = Date.parse(a.published || '') || Infinity;
  const names = (t) => [t.name, t.short, t.location, t.nickname, t.abbr, t.displayName && t.displayName.replace(/ (Men|Women)$/, '')].filter((x) => x && x.length > 2).map((x) => x.toLowerCase());
  const hits = games.filter((g) => g && g.home && g.away && (g.status === 'final' || g.status === 'live') && (ids.has(String(g.home.id)) || ids.has(String(g.away.id))))
    .filter((g) => { const st = Date.parse((g.start && g.start.iso) || ''); return !isFinite(st) || st <= pub; })
    .filter((g) => { const opp = ids.has(String(g.home.id)) ? g.away : g.home; return a.type === 'Recap' || names(opp).some((n) => new RegExp('[^a-z0-9]' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[^a-z0-9]').test(words)); })
    .sort((p, q) => Date.parse((q.start && q.start.iso) || 0) - Date.parse((p.start && p.start.iso) || 0));
  const g = hits[0]; if (!g) return null; const opp = ids.has(String(g.home.id)) ? g.away : g.home;
  return { id: String(g.id), href: href.game(g.league || a.league, g.id), league: g.league || a.league, opponent: opp };
}
const H12 = 12 * 3600e3;
/* a tag's words to look for in a story: "Maryland Terrapins" -> ["maryland terrapins", "maryland"] */
const nameWords = (l) => { const t = String(l || '').toLowerCase().trim(); if (!t) return []; const p = t.split(' '); return p.length > 1 ? [t, p.slice(0, -1).join(' ')] : [t]; };
/** forYouFeed(model, {off, now, league}): For you (M4). Stories about followed teams and players first, newest first,
    each once (one story per game: a recap gives way to a story on the same team from the same day); then, as the
    fallback, the leagues' own stories (no recaps of games without a followed team, no short wire posts) from the
    leagues the person follows, newest first; with no follows, every league's. trending is the first story when it is
    no older than 12 hours, else null (then there is no Trending title).
    off: the follow keys switched off in the filter sheet ('team:nba:13'). -> {trending, items:[article] (trending first)} */
export function forYouFeed(m, { off = [], now = null, league = 'all' } = {}) {
  const t0 = now == null ? Date.now() : now; const offs = new Set(off);
  const inLeague = (a) => league === 'all' || a.league === league;
  const teamsOf = (a) => a.tags.filter((t) => t.kind === 'team').map((t) => t.league + ':' + t.id);
  const mine = m.latest.filter((a) => inLeague(a) && a.tags.some((t) => t.followed && !offs.has(t.kind + ':' + t.league + ':' + t.id)));
  const follows = m.follows || null;
  const lks = new Set(); if (follows) { (follows.teams || []).forEach((t) => lks.add(t.league)); (follows.players || []).forEach((p) => lks.add(p.league || p.lk)); }
  const rest = m.latest.filter((a) => inLeague(a) && !a.wire && a.type !== 'Recap' && (!lks.size || lks.has(a.league)));
  const out = []; const ids = new Set(); const games = new Set(); const dayTeam = new Map();
  const dayOfMs = (ms) => new Date(ms - 6 * 3600e3).toISOString().slice(0, 10);
  const take = (a, recapCheck) => {
    if (ids.has(a.id) || (a.game && games.has(a.game.id))) return;
    if (recapCheck) {
      const k = teamsOf(a).map((x) => x + '@' + dayOfMs(a.sortMs));
      /* a recap gives way to a story from the same day on the same game: the story tags or names the recap's other team */
      if (a.type === 'Recap') {
        const others = a.tags.filter((t) => t.kind === 'team');
        const covered = k.some((x) => (dayTeam.get(x) || []).some((b) => { const words = ((b.headline || '') + ' ' + (b.description || '')).toLowerCase();
          return others.some((t) => !b.tags.some((u) => u.kind === 'team' && u.id === t.id) && nameWords(t.label).some((w) => words.includes(w))); }));
        if (covered) return;
      }
      k.forEach((x) => { if (!dayTeam.has(x)) dayTeam.set(x, []); dayTeam.get(x).push(a); });
    }
    ids.add(a.id); if (a.game) games.add(a.game.id); out.push(a);
  };
  /* stories before recaps, so a recap of a game a story already covers is the one left out */
  mine.slice().sort((p, q) => (p.type === 'Recap') - (q.type === 'Recap') || q.sortMs - p.sortMs).forEach((a) => take(a, true));
  out.sort((p, q) => q.sortMs - p.sortMs);
  const n = out.length; rest.forEach((a) => take(a, false));
  const tail = out.splice(n).sort((p, q) => q.sortMs - p.sortMs); out.push(...tail);
  const trending = out[0] && t0 - out[0].sortMs <= H12 ? out[0] : null;
  return { trending, items: out, mineCount: n };
}
function articleOf(a, lk, x) {
  const id = String(a.id || a.dataSourceIdentifier);
  const full = x.full && x.full[id]; const fa = full && ((full.headlines && full.headlines[0]) || full.article || full);
  const story = paragraphs(fa && fa.story);
  const tags = tagsOf(a, lk, x.tIdx, x.fIdx);
  const subject = subjectOf(tags, clean(a.headline), clean(a.description), x.playerTeams, lk);
  const ranks = tags.map((t) => x.fIdx[t.kind + ':' + lk + ':' + t.id]).filter((n) => n != null);
  return {
    id, league: lk, leagueLabel: LEAGUE_LABEL[lk], type: a.type || null, typeText: TYPE_TEXT[a.type] || null,
    headline: clean(a.headline), description: clean(a.description), image: bestImage(a), sourceName: 'ESPN', byline: clean(a.byline),
    published: a.published || a.lastModified || null, publishedText: ago(a.published || a.lastModified, x.now), dayText: a.published ? dayOf(ymdOf(Date.parse(a.published)), basketballDay(x.now)).day : null,
    sortMs: Date.parse(a.published || a.lastModified || '') || 0, tags,
    story: { available: !!story, paragraphs: story, apiUrl: (a.links && a.links.api && ((a.links.api.self && a.links.api.self.href) || (a.links.api.news && a.links.api.news.href))) || null, webUrl: (a.links && a.links.web && a.links.web.href) || null },
    premium: !!a.premium, wire: isWire(a), game: gameOf(a, lk), related: [], href: '#article/' + lk + '/' + id,
    followRank: ranks.length ? Math.min(...ranks) : null, subject, injury: injuryOf(a),
  };
}
const WIRE_KIND = [['injury', /injur|surgery|mri|sprain|strain|fracture|torn|tear|concussion|out (for|indefinitely)|ruled out|sidelined|return(s|ing)? (to|from)|day-to-day|questionable|illness|soreness/i, 'Injury'],
  ['lineup', /start(s|ing)? (lineup|in place)|lineup|bench(ed)?|rest(ing)?|minutes restriction|will start|to start/i, 'Lineup'],
  ['trade', /trade[ds]?\b|deal (sends|with)|acquire[sd]?/i, 'Trade'],
  ['signing', /sign(s|ed|ing)?\b|contract|extension|waive[sd]?|release[sd]?|two-way|re-sign/i, 'Signing']];
/* ---------- Injuries is injury news only (round 5, item 2)
   A story goes in Injuries only when it is about an injury or a player's availability:
     - ESPN files it as one (an "injuries" topic or type in its categories), or
     - its headline says so: injury words (injury, injured, surgery, sprain, strain, fracture, torn, concussion, MRI,
       soreness, illness) or a status (out, ruled out, will miss, sidelined, questionable, doubtful, probable,
       day-to-day, return from injury, nears return, back at practice, cleared, activated), or
     - its description gives a current status (ruled out, out for, will miss, sidelined, questionable, doubtful,
       day-to-day, will undergo or underwent a procedure, MRI). A description that only mentions an old injury in passing
       ("since rupturing his Achilles", "in his return from surgery") does not count: a big night or a podcast is not
       injury news.
   Lineup posts ("will start Vanderbilt in place of injured forward") stay out unless the headline gives a status, and so
   do signing and season-schedule posts (they are all in Latest). The chip says the status where the words give
   one: Out, Doubtful, Questionable, Day-to-day, Probable, Returning; else Injury. */
const INJ_WORDS = /\binjur(y|ies|ed)\b|\bsurger(y|ies)\b|\bsprain(s|ed)?\b|\bstrain(s|ed)?\b|\bfractur(e|es|ed)\b|\btorn\b|\bconcussion\b|\bmri\b|\bsoreness\b|\billness\b/i;
const INJ_STATUS = /\bruled out\b|\bout (for|indefinitely|with|at least|\d+|until|again|vs|against|tonight|(mon|tues|wednes|thurs|fri|satur|sun)day)\b|\bwill miss\b|\bto miss\b|\bmiss(es)? (at least|\d|the rest|time|game)|\bsidelined\b|\bquestionable\b|\bdoubtful\b|\bprobable\b|\bday-to-day\b|\breturn(s|ing)? (from|after) (injury|surgery)|\bnears? return\b|\bback at practice\b|\bcleared (to|for)\b|\bactivated\b/i;
const INJ_DESC = /\bruled out\b|\bout (for|indefinitely|with|at least|\d+)\b|\bwill miss\b|\bsidelined\b|\bquestionable\b|\bdoubtful\b|\bday-to-day\b|\b(will|to) undergo\b|\bunderwent\b|\bmri\b/i;
const STATUS_OF = [['Questionable', /\bquestionable\b/i], ['Doubtful', /\bdoubtful\b/i], ['Day-to-day', /\bday-to-day\b/i], ['Probable', /\bprobable\b/i],
  ['Out', /\bruled out\b|\bout (for|indefinitely|with|at least|\d+|until|again|vs|against|tonight|(mon|tues|wednes|thurs|fri|satur|sun)day)\b|\bwill miss\b|\bto miss\b|\bmiss(es)? (at least|\d|the rest|time|game)|\bsidelined\b|season-ending/i],
  ['Returning', /\breturn(s|ing)?\b|\bback at practice\b|\bcleared (to|for)\b|\bactivated\b/i]];
const LINEUP = /\bstart(s|ing)? (lineup|in place|five)\b|\blineup\b|\bwill start\b|\bto start\b|\bstarting five\b|\bbench(ed)?\b/i;
/** injuryOf(feed article) -> {status ('Out' ... or 'Injury')} when the story is injury news, else null */
export function injuryOf(a) {
  const espn = (a.categories || []).some((c) => /injur/i.test((c.type === 'topic' && c.description) || '')) || /injur/i.test(a.type || '');
  const h = String(a.headline || ''); const d = String(a.description || '');
  if (!(espn || INJ_WORDS.test(h) || INJ_STATUS.test(h) || INJ_DESC.test(d))) return null;
  /* a lineup post ("will start X in place of injured forward") is lineup news unless it gives someone's status */
  if (!espn && LINEUP.test(h) && !INJ_STATUS.test(h)) return null;
  const s = STATUS_OF.find(([, re]) => re.test(h)) || STATUS_OF.slice(0, 5).find(([, re]) => re.test(d));
  return { status: s ? s[0] : 'Injury' };
}
function wireOf(art) {
  const words = (art.headline || '') + ' ' + (art.description || '');
  const k = WIRE_KIND.find(([, re]) => re.test(words));
  /* the one player and the one team the post is about (subjectOf), never every tag */
  const sub = art.subject || { player: null, team: null };
  return { id: art.id, league: art.league, kind: k ? k[0] : 'other', kindText: k ? k[2] : 'News', headline: art.headline, description: art.description,
    players: sub.player ? [sub.player] : [], teams: sub.team ? [sub.team] : [], injury: art.injury, publishedText: art.publishedText, sortMs: art.sortMs, href: art.href };
}

function newsModel(input, opts) {
  input = input || {}; opts = opts || {}; const now = opts.now;
  const missing = {
    unrivaled: 'Unrivaled has no ESPN news feed; data/unrivaled.json carries no articles.',
    storyInList: 'The league news lists carry headline, description, pictures, tags and links but not the story text. The full text comes from each article\'s links.api.self (content.core.api.espn.com/v1/sports/news/<id>), one call per story, passed as input.full.',
    sourceName: 'The feed names the writer (byline) but not a publisher; every article is ESPN\'s, so sourceName is "ESPN".',
  };
  const x = { now, full: input.full || {}, tIdx: teamIndex(input.teams), fIdx: followIndex(input.follows), playerTeams: input.playerTeams || null };
  const seen = new Set(); const all = []; const byLeague = {};
  let dropped = { betting: 0, premium: 0, media: 0 };
  NEWS_LEAGUES.forEach((lk) => {
    const feed = input.feeds && input.feeds[lk];
    if (!feed) { missing['feed.' + lk] = 'No ' + LEAGUE_LABEL[lk] + ' news answer was passed (input.feeds.' + lk + ').'; byLeague[lk] = []; return; }
    byLeague[lk] = [];
    (feed.articles || []).forEach((a) => {
      if (!a || !a.headline) return;
      if (isBetting(a)) { dropped.betting++; return; } if (a.premium) { dropped.premium++; return; } if (!readable(a)) { dropped.media++; return; }
      const art = articleOf(a, lk, x); if (!art.headline) return;
      byLeague[lk].push(art); if (!seen.has(art.id)) { seen.add(art.id); all.push(art); }
    });
    byLeague[lk].sort((p, q) => q.sortMs - p.sortMs);
  });
  /* related: other stories sharing a team or player tag, most shared tags first, then newest; topped up to four with the
     newest stories from the same league */
  const relOf = (b) => ({ id: b.id, headline: b.headline, publishedText: b.publishedText, href: b.href, image: b.image ? b.image.url : null });
  all.forEach((a) => {
    const keys = new Set(a.tags.filter((t) => t.kind !== 'league').map((t) => t.kind + t.id));
    const shared = all.filter((b) => b !== a).map((b) => ({ b, n: b.tags.filter((t) => keys.has(t.kind + t.id)).length })).filter((r) => r.n)
      .sort((p, q) => q.n - p.n || q.b.sortMs - p.b.sortMs).slice(0, 3).map(({ b }) => b);
    const fill = (byLeague[a.league] || []).filter((b) => b !== a && !b.wire && !shared.includes(b)).slice(0, Math.max(0, 4 - shared.length));
    a.related = shared.concat(fill).map(relOf);
  });
  if (all.every((a) => !a.game)) missing.game = 'None of these articles is tagged with a game (the feed tags games on recaps only, as an "event" category).';
  if (all.some((a) => a.image && !a.image.altFromFeed)) missing.imageAlt = 'Most pictures carry no alt text in the feed; the caption, else the headline, stands in.';
  if (all.some((a) => !a.byline)) missing.byline = 'Some short news posts carry no byline.';
  if (dropped.betting) missing.betting = plural(dropped.betting, 'betting article') + ' left out (RIVL shows no betting).';
  if (dropped.premium) missing.premium = plural(dropped.premium, 'ESPN+ article') + ' left out: the feed stops at the paywall.';

  const latest = all.slice().sort((p, q) => q.sortMs - p.sortMs);
  const forYou = all.filter((a) => a.followRank != null).sort((p, q) => p.followRank - q.followRank || q.sortMs - p.sortMs);
  if (!input.follows) missing.forYou = 'Pass RV.follows.all() as input.follows for For you.';
  const wire = latest.filter((a) => a.wire).map(wireOf);

  /* injuries: injury news only (injuryOf above), plus report entries first seen or changed in the last three days */
  const items = latest.filter((a) => a.injury).map((a) => Object.assign({ source: 'wire' }, wireOf(a), { kind: 'injury', kindText: 'Injury', status: a.injury.status }));
  const I = input.injuries;
  if (I && Array.isArray(I.rows)) {
    const cut = (now == null ? Date.now() : now) - 3 * 864e5;
    I.rows.forEach((r) => {
      const seenMs = Date.parse((r.firstSeen && (r.firstSeen.iso || r.firstSeen.ymd)) || (r.date && (r.date.iso || r.date.ymd)) || '');
      if (!isFinite(seenMs) || seenMs < cut) return;
      const p = playerOf(r.player, r.league); const t = teamOf(r.team, r.league);
      items.push({ source: 'report', id: 'inj-' + r.league + '-' + (p && p.id), league: r.league, kind: 'injury', kindText: 'Injury report', headline: [p && p.name, injuryWord(r.statusWord || r.status)].filter(Boolean).join(': '),
        description: clean(r.detail) || clean(r.comment), players: p ? [{ kind: 'player', id: p.id, league: r.league, label: p.name, photo: p.photo || null, href: p.href }] : [], teams: t ? [{ kind: 'team', id: t.id, league: r.league, label: t.name, logo: t.logo, href: t.href }] : [],
        status: injuryWord(r.statusWord || r.status), severity: injurySeverity(r.status), returnText: r.returnDate && r.returnDate.text ? r.returnDate.text : null, publishedText: ago(new Date(seenMs).toISOString(), now), sortMs: seenMs, href: p ? p.href : null });
    });
  } else missing.injuryReport = 'Pass RV.injuries() as input.injuries to add report changes to Injuries.';
  items.sort((p, q) => q.sortMs - p.sortMs);

  /* recruiting: new commitments and flips (against an earlier copy of the boards), plus recruiting stories from the college feeds */
  const changes = []; const before = {};
  [].concat(input.recruitsBefore || []).forEach((b) => (b && b.rows || []).forEach((r) => { before[r.id] = r; }));
  const haveBefore = Object.keys(before).length > 0;
  [].concat(input.recruits || []).forEach((b) => (b && b.rows || []).forEach((r) => {
    const was = before[r.id]; const nm = r.name && r.name.full ? r.name.full : r.name;
    const to = r.committedTo; const tm = to && to.team ? teamOf(to.team) : null;
    const isNew = haveBefore ? (r.committed && (!was || !was.committed || (was.committedTo && to && was.committedTo.name !== to.name))) : false;
    const dated = r.committedOn && (r.committedOn.iso || r.committedOn.ymd);
    const recent = dated && Date.parse(dated) >= (now == null ? Date.now() : now) - 30 * 864e5;
    if (!isNew && !(r.committed && recent)) return;
    const flip = !!(r.flip || (was && was.committed && was.committedTo && to && was.committedTo.name !== to.name));
    changes.push({ kind: flip ? 'flip' : 'commit', id: r.id, name: nm, photo: r.photo || null, rankText: isNum(r.rank) ? 'No. ' + r.rank : null, classText: (r.genderLabel || '') + ' ' + (r.cls || ''),
      school: tm ? tm.short || tm.name : to && to.name, logo: (to && to.logo) || (tm && tm.logo) || null,
      text: nm + (flip ? ' flips to ' : ' commits to ') + (tm ? tm.short || tm.name : to && to.name), href: r.slug ? href.recruit(r.gender, r.cls, r.slug) : null, sortRank: r.rank || 999 });
  }));
  changes.sort((p, q) => p.sortRank - q.sortRank);
  if (!haveBefore) missing.recruitChanges = 'New commitments are found by comparing the boards with an earlier copy (input.recruitsBefore). Without one, only commitments with a date in the last 30 days show, and the source leaves most commitment dates empty.';
  const recArticles = latest.filter((a) => (a.league === 'ncaam' || a.league === 'ncaaw') && /recruit|commit(s|ted|ment)?\b|class of 20\d\d|prospect|signing day/i.test(a.headline + ' ' + (a.description || '')));

  const sel = opts.section || 'forYou';
  const counts = { forYou: forYou.length, latest: latest.length, injuries: items.length, recruiting: changes.length + recArticles.length };
  return {
    sections: [['forYou', 'For you'], ['latest', 'Latest'], ['injuries', 'Injuries'], ['recruiting', 'Recruiting']].map(([key, label]) => ({ key, label, selected: key === sel, count: counts[key] })),
    pills: leaguePills(LEAGUE_ORDER.includes(sel) ? sel : 'all', 'news').map((p) => Object.assign(p, { href: null, count: p.key === 'all' ? latest.length : (byLeague[p.key] || []).length })),
    forYou, latest, byLeague, wire, injuries: { items }, recruiting: { changes, articles: recArticles }, follows: input.follows || null,
    article: (id) => all.find((a) => a.id === String(id)) || null,
    empty: !all.length && !items.length && !changes.length, missing,
  };
}
export const news = newsModel;
export { isWire, paragraphs };

/* ---------- Round 5, stream H: For you, the first section of News when the person follows anything ----------
   forYou(model, injuries, {follows, league, now}) -> null (nothing followed) or
     {stories: [{id, league, headline, image, team, tagText ("Trail Blazers"), whenText, href}]  stories about followed
               teams and players (forYouFeed's followed part), newest first; the team shown is the story's own
               (subjectOf), never the first team ESPN tags
      injuries: [{key, player, team, detail, statusText, severe, returnText ("Back Dec 8" or null), href}] on followed
               teams (RV.injuries rows whose team is followed), worst first; null while the report has not loaded}
   league: a pill key ('all', 'nba', ...; Unrivaled sits under WNBA). Moved here from the Following tab. */
export function forYou(m, injuries, { follows = null, league = 'all', now = null } = {}) {
  const f = follows || {};
  if (!((f.teams || []).length || (f.players || []).length || (f.clubs || []).length)) return null;
  const ref = basketballDay(now);
  const fy = m && m.latest ? forYouFeed(m, { now }) : { items: [], mineCount: 0 };
  const stories = fy.items.slice(0, fy.mineCount).map((a) => {
    const tag = a.tags.find((x) => x.followed && x.kind === 'team') || a.tags.find((x) => x.followed) || null;
    const tm = a.subject && a.subject.team && a.subject.team.logo ? a.subject.team : null;
    return { id: a.id, league: a.league || (tag && tag.league) || null, headline: a.headline, image: a.image ? a.image.url : null, team: tm, tagText: tag ? tag.label : a.leagueLabel || null, whenText: a.publishedText, href: a.href };
  }).filter((s) => league === 'all' || (s.league && underPill(s.league, league)));
  let inj = null;
  if (injuries && Array.isArray(injuries.rows)) {
    inj = injuries.rows.filter((r) => r.team && r.team.followed && r.player && underPill(r.league, league)).map((r) => {
      const player = playerOf(r.player, r.league); const team = teamOf(r.team, r.league); const sev = injurySeverity(r.status);
      const ret = r.returnDate && r.returnDate.ymd && r.returnDate.ymd >= ref ? dayOf(r.returnDate.ymd, ref) : null;
      return { key: r.league + ':' + player.id, player, team, detail: clean(r.detail), statusText: injuryWord(r.statusWord || r.status), severity: sev, severe: sev >= 4 || /^out/i.test(r.status || ''),
        returnText: ret ? 'Back ' + (ret.relative ? ret.relative.toLowerCase() : ret.short) : null, href: player.href };
    }).sort((a, b) => b.severity - a.severity || String(a.player.name).localeCompare(String(b.player.name)));
  }
  return { stories, injuries: inj };
}
