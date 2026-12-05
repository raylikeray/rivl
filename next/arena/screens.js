/* RIVL Arena screens. Each function asks RV for a view model and assembles AR components. No styles, no data. */
(function () {
'use strict';
var AR = window.AR, esc = AR.esc, q = AR.q, S = AR.screens = {};
var sec = AR.sec, blk = AR.blk, rows = AR.rows;
function cap(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase(); }
function longDate(ymd) { try { return new Date(ymd + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }); } catch (e) { return ymd; } }
function playerHref(p) { return AR.to('player.html', { l: p.league, id: p.id }); }
function teamHref(t) { return AR.to('team.html', { l: t.league, id: t.id }); }
function recent(item) { try { var k = 'arena:recent', a = JSON.parse(localStorage.getItem(k) || '[]').filter(function (x) { return x.href !== item.href; }); a.unshift(item); localStorage.setItem(k, JSON.stringify(a.slice(0, 8))); } catch (e) {} }
function recents() { try { return JSON.parse(localStorage.getItem('arena:recent') || '[]'); } catch (e) { return []; } }
function result(text) { var m = /^([WLT])\s+(.*)$/.exec(text || ''); return m ? '<span class="lr-word' + (m[1] === 'L' ? ' q' : '') + '">' + m[1] + ' ' + esc(m[2]) + '</span>' : '<span class="lr-word">' + esc(text) + '</span>'; }
function injuryRows(list) {
  return list.map(function (i) {
    return AR.row({ href: playerHref(i.player), lead: AR.av(i.player), title: i.player.name.full, sub: [i.detail, i.returnDate && i.returnDate.text ? 'expected back ' + i.returnDate.date : null].filter(Boolean).join(', '), word: cap(i.status).replace(/-/g, ' ') });
  });
}

/* ============================== Today ============================== */
S.today = async function (app) {
  var arg = q.get('state') === 'quiet' ? { fixture: 'quiet' } : {};
  var t = await AR.load(function () { return RV.today(arg); }), st = await RV.stories();
  var all = [].concat.apply([], t.leagues.map(function (l) { return l.games; }));
  var mine = t.myTeams.filter(function (m) { return m.live; })[0], lead = mine && mine.live, title = 'Live now';
  if (!lead) { lead = t.myTeams.filter(function (m) { return m.next && m.next.start.day === 'Today'; }).map(function (m) { return m.next; }).sort(function (a, b) { return String(a.start.iso).localeCompare(String(b.start.iso)); })[0]; title = 'Up next for your teams'; }
  if (!lead) { lead = all.filter(function (g) { return g.status === 'live'; })[0]; title = 'Live now'; }
  if (!lead && all.length) { lead = all[0]; title = lead.status === 'final' ? 'Latest result' : 'Up next'; }

  var h = AR.bigTitle('Today', longDate(t.day.ymd), '<button class="iconbtn" aria-label="Settings and my teams">' + AR.ico('gear') + '</button>');
  h += AR.find({ link: AR.to('search.html', { kb: 1 }) });
  if (lead) h += sec(title, blk(AR.scoreRow(lead, { size: 'plate', ids: 'lead-', board: true }), 'board'));

  if (t.myTeams.length) {
    var list = t.myTeams.slice(0, 4).map(function (m) {
      var tm = m.team, g = m.live || m.next, v = g ? AR.vs(g, tm.id) : null, end = '', sub;
      if (m.live) { var me = v.home ? g.home : g.away; end = AR.live(AR.clock(g)) + AR.n(me.score + '-' + v.opp.score, 'cell'); sub = v.text + (g.tv && g.tv.label ? ', ' + g.tv.label : ''); }
      else if (m.next) { end = AR.n(g.start.timeTbd ? 'TBD' : g.start.time, 'cell') + '<span class="q">' + esc(g.start.day) + '</span>'; sub = v.text + (g.tv && g.tv.label ? ', ' + g.tv.label : '') + (g.neutral ? ', neutral site' : ''); }
      else { sub = 'No game scheduled'; }
      var last = m.last ? '<span class="cut">Last game ' + result(m.last.text) + (m.last.game ? ' ' + esc(AR.vs(m.last.game, tm.id).text) : '') + '</span>' + (m.last.hasHighlights ? AR.watch(AR.to('story.html', { l: tm.league, game: m.last.game.id })) : '') : '';
      return AR.row({ over: true, href: teamHref(tm), tall: true, lead: AR.crest(tm, '40'), title: tm.short, titleNote: [tm.gender, m.record && m.record.text].filter(Boolean).join(', '), sub: sub, below: last, end: end });
    });
    h += sec('My teams', blk(rows(list) + (t.myTeams.length > 4 ? AR.foot('All my teams, ' + t.myTeams.length, AR.to('search.html')) : '')));
  }
  if (st.subjects && st.subjects.length) {
    h += sec('Highlights', blk('<div class="stories">' + st.subjects.map(function (s) { return AR.story(s, AR.to('story.html', { s: s.key })); }).join('') + '</div>'), { note: 'Video' });
  }
  h += sec('Games', '<div class="segrow">' + AR.seg('day', [{ label: 'Yesterday', value: -1 }, { label: 'Today', value: 0 }, { label: 'Tomorrow', value: 1 }], 0) + '<button class="iconbtn" aria-label="Pick a date">' + AR.ico('cal') + '</button></div>') + '<div id="games"></div>';

  if (t.topScorers.length) h += sec('Top scorers', blk(AR.seg('scorers', t.topScorers.map(function (x, i) { return { label: x.label.replace("'s College", ''), value: i }; }), 0) + '<div id="scorers"></div>'), { note: 'Points per game' });
  if (t.topRecruits.length) h += sec('Top recruits', blk(AR.seg('recruits', t.topRecruits.map(function (x, i) { return { label: x.genderLabel + ' ' + x.cls, value: i }; }), 0) + '<div id="recruits"></div>'));
  h += AR.stamp(t) + AR.bar('today');
  app.innerHTML = t.empty && !lead && !t.myTeams.length ? AR.bigTitle('Today', longDate(t.day.ymd)) + AR.find({ link: AR.to('search.html', { kb: 1 }) }) + sec('Games', blk(AR.empty('No games today', 'Follow a team to see its next game here.', AR.btn('Find a team', AR.to('search.html'))))) + AR.stamp(t) + AR.bar('today') : h;

  var open = {}, shown = t;
  function games(m) {
    shown = m;
    var el = document.getElementById('games'); if (!el) return;
    var out = m.leagues.map(function (l) {
      if (!l.games.length) return l.note ? sec(l.label, blk(AR.note(l.note))) : '';
      var c = l.counts, note = c.total + (c.total === 1 ? ' game' : ' games') + (c.live ? ', ' + c.live + ' live' : '');
      /* a college Saturday can hold 150 games: your teams, live games and ranked teams first, then the rest behind one button */
      var list = l.games, rest = [];
      if (list.length > 12 && !open[l.league]) {
        var top = list.filter(function (g) { return g.followed || g.featured || g.status === 'live' || (g.home && g.home.rank) || (g.away && g.away.rank); }).slice(0, 12);
        if (!top.length) top = list.slice(0, 8);
        rest = list.filter(function (g) { return top.indexOf(g) < 0; }); list = top;
      }
      return sec(l.label, blk(rows(list.map(function (g) { return AR.scoreRow(g); })) + (rest.length ? '<button class="foot" data-more="' + l.league + '"><span>All ' + c.total + ' games</span>' + AR.ico('chev', 'ico--s') + '</button>' : '')), { note: note });
    }).join('');
    el.innerHTML = out || sec('No games', blk(AR.empty('No games on this day', AR.fx ? 'The sample data only holds today.' : 'Try another date.')));
  }
  function scorers(i) { var x = t.topScorers[i], el = document.getElementById('scorers'); if (!el || !x) return;
    el.innerHTML = rows(x.rows.map(function (r) { return AR.row({ href: playerHref(r.player), rank: r.rank, lead: AR.av(r.player), title: r.player.name.full, sub: (r.team ? r.team.short + ', ' : '') + r.games + ' games', value: r.text, valueNote: 'PTS' }); })) + AR.foot('All ' + x.label + ' leaders' + (x.seasonFinal ? ', ' + x.season : ''), AR.to('stats.html', { l: x.league })); }
  function recruits(i) { var x = t.topRecruits[i], el = document.getElementById('recruits'); if (!el || !x) return;
    el.innerHTML = rows(x.rows.map(function (r) { return AR.row({ rank: r.rank, lead: AR.av({ photo: r.photo, name: r.name }), title: r.name.full, sub: [r.position, r.height, r.school].filter(Boolean).join(', '), end: '<span class="' + (r.committed ? 'lr-word' : 'q f') + '">' + esc(r.committed && r.committedTo ? r.committedTo.name : 'Uncommitted') + '</span>' }); })) + AR.foot('All ' + x.genderLabel.toLowerCase() + ' recruits, class of ' + x.cls, AR.to('stats.html', { v: 'recruits' })); }
  if (q.get('state') === 'edge' && AR.edgeStates) t = shown = AR.edgeStates(t);
  games(t); scorers(0); recruits(0);
  app.addEventListener('click', function (e) { var b = e.target.closest('[data-more]'); if (b) { open[b.getAttribute('data-more')] = true; games(shown); } });
  AR.on.scorers = function (v) { scorers(+v); }; AR.on.recruits = function (v) { recruits(+v); };
  AR.on.day = async function (v) {
    if (+v === 0) return games(t);
    var d = new Date(t.day.ymd + 'T12:00:00'); d.setDate(d.getDate() + (+v));
    var m = await RV.today({ date: d.toISOString().slice(0, 10) }); open = {}; games(m);
  };
};

/* ============================== Game ============================== */
S.game = async function (app) {
  var FX = { final: '401909952', live: '401910201', pre: '401910203' };
  var l = q.get('l') || 'nba', id = q.get('id') || FX[q.get('state') || 'final'];
  var g = await AR.load(function () { return RV.game(l, id); });
  if (g.empty || !g.header) { app.innerHTML = AR.ph({ title: 'Game' }) + blk(AR.empty('This game is not available', AR.fx ? 'The sample data holds three games: a final, a live game and a pregame.' : 'Check the connection and try again.', AR.btn('Back to Today', AR.to('today.html')))) + AR.bar('today'); return; }
  var hd = g.header, A = hd.away, H = hd.home, live = hd.status === 'live', fin = hd.status === 'final';
  var h = AR.ph({ title: hd.leagueLabel, sub: hd.start.day });
  var ls = g.lineScore, lineT = '';
  if (ls && ls.periods && ls.periods.length && (live || fin)) {
    var cols = ls.periods.map(function (p, i) { return { key: 'p' + i, label: p, unit: 'count' }; }).concat([{ key: 't', label: 'T', unit: 'count' }]);
    var mk = function (t, arr, tot) { var s = { t: tot }; arr.forEach(function (v, i) { s['p' + i] = v; }); return { name: t.abbr || t.short, stats: s, sum: false }; };
    lineT = AR.table(cols, [mk(A, ls.away, ls.awayTotal), mk(H, ls.home, ls.homeTotal)], { first: 'Team', narrow: true, label: 'Line score' });
  }
  h += blk(AR.scoreRow(hd, { size: 'hero', link: false, ids: 'g-', board: true }), 'board');
  if (lineT) h += sec('By quarter', blk(lineT));

  if (g.highlights && g.highlights.length) {
    var secs = g.highlights.reduce(function (a, c) { return a + (c.duration || 0); }, 0);
    h += sec('Highlights', blk(AR.row({ href: AR.to('story.html', { l: l, game: id }), tall: true, lead: '<span class="av">' + AR.ico('play') + '</span>', title: 'Watch the game in ' + g.highlights.length + ' plays', sub: Math.floor(secs / 60) + ' min ' + (secs % 60) + ' sec, in game order', chev: true })));
  }
  var L = g.leaders;
  if (L && (L.home.length || L.away.length)) {
    h += sec(L.basis === 'season' ? 'Season leaders' : 'Leaders', blk(AR.cmpHead(A, H) + rows(L.away.map(function (a, i) { var b = L.home[i] || {}; return AR.cmp(a.label, { text: a.text, name: a.player && a.player.name.short }, { text: b.text, name: b.player && b.player.name.short }, { up: 'both' }); }))));
  }
  if (g.box && g.box.available) {
    h += sec('Box score', blk(AR.seg('box', [{ label: A.short, value: 'away' }, { label: H.short, value: 'home' }], 'away') + '<div id="box"></div>'), { note: 'Swipe for more' });
  } else h += sec('Box score', blk(AR.note('The box score appears at tip-off.')));
  if (g.teamStats && g.teamStats.length) {
    var low = /turnover|foul/i;
    h += sec('Team stats', blk(AR.cmpHead(A, H) + rows(g.teamStats.slice(0, 12).map(function (s) {
      var a = parseFloat(s.away.value), b = parseFloat(s.home.value), up = isNaN(a) || isNaN(b) || a === b ? 'both' : ((a > b) !== low.test(s.label) ? 'a' : 'h');
      return AR.cmp(s.label, { text: s.away.text }, { text: s.home.text }, { up: s.unit === 'made-att' ? 'both' : up }); }))));
  }
  var inj = g.injuries || { home: [], away: [] }, n = inj.home.length + inj.away.length;
  h += sec('Injuries, ' + n, blk(n ? [[A, inj.away], [H, inj.home]].map(function (p) { return '<div class="sub-t">' + AR.crest(p[0]) + esc(p[0].short) + '</div>' + (p[1].length ? rows(injuryRows(p[1])) : AR.note('No injuries reported')); }).join('') : AR.note('No injuries reported')));
  h += AR.stamp(g) + AR.bar('today');
  app.innerHTML = h;

  function box(side) {
    var b = g.box[side], el = document.getElementById('box'); if (!el || !b) return;
    var r = b.players.map(function (p) { return { name: p.player.name.short, sub: (p.starter ? 'Starter, ' : '') + (p.player.position || ''), href: playerHref(p.player), stats: p.stats, wide: p.played ? null : cap(p.reason || 'Did not play') }; });
    r.push({ name: 'Team', stats: b.totals, sum: true });
    el.innerHTML = AR.table(g.box.columns, r, { label: 'Box score' });
  }
  if (g.box && g.box.available) { box('away'); AR.on.box = box; }
  /* live: ask again every 20 seconds; only a digit that changed moves, then that side's colour key flashes */
  if (live) setInterval(async function () {
    var m = await RV.game(l, id); if (!m.header) return;
    [['a', 'away'], ['h', 'home']].forEach(function (p) { var el = document.getElementById('g-' + p[0]), v = String(m.header[p[1]].score);
      if (el && el.textContent !== v) { AR.roll(el, v); var k = el.parentNode.querySelector('.key'); if (k) { k.classList.remove('is-flash'); void k.offsetWidth; k.classList.add('is-flash'); } } });
  }, 20000);
};

/* ============================== Team ============================== */
S.team = async function (app) {
  var l = q.get('l') || 'nba', id = q.get('id') || '13';
  var t = await AR.load(function () { return RV.team(l, id); });
  if (t.empty || !t.header) { app.innerHTML = AR.ph({ title: 'Team' }) + blk(AR.empty('This team is not available', AR.fx ? 'It is not in the sample data.' : 'Check the connection and try again.', AR.btn('Back to Today', AR.to('today.html')))) + AR.bar('today'); return; }
  var tm = t.header.team, f = AR.field(tm);
  recent({ kind: 'team', title: tm.name, sub: tm.leagueLabel, href: 'team.html?l=' + l + '&id=' + id, team: tm });
  var sub = [tm.leagueLabel, t.header.rank ? 'No. ' + t.header.rank : null, t.header.standingText].filter(Boolean).join(', ');
  var h = AR.ph({}) + '<div class="th">' + AR.crest(tm, '48') + '<div class="th-main"><h1 class="th-name">' + esc(tm.name) + '</h1><p class="th-sub">' + esc(sub) + '</p></div>' + AR.follow(tm.followed, tm.name) + '</div>';

  var g = t.live || t.next, body;
  if (g) {
    var v = AR.vs(g, tm.id), opp = (v.opp.rank ? 'No. ' + v.opp.rank + ' ' : '') + v.opp.short, where = [g.tv && g.tv.label, g.venue && g.venue.name, g.neutral ? 'neutral site' : null].filter(Boolean).join(', ');
    if (t.live) { var me = v.home ? g.home : g.away;
      body = '<div class="field-t">' + AR.live('Live, ' + AR.clock(g)) + '</div>' + AR.n(me.score + '-' + v.opp.score, 'plate', { roll: true }) +
        '<p class="field-l1">' + esc(tm.short + ' ' + me.score + ', ' + v.opp.short + ' ' + v.opp.score) + '</p><p class="field-l2 q">' + esc(v.text + (where ? ', ' + where : '')) + '</p>';
    } else {
      body = '<div class="field-t">Next game</div>' + AR.n(g.start.timeTbd ? 'TBD' : g.start.time, 'plate', { roll: true }) +
        '<p class="field-l1">' + esc(g.start.day + ', ' + v.text.replace(v.opp.short, opp)) + '</p>' + (where ? '<p class="field-l2 q">' + esc(where) + '</p>' : '');
    }
    body += '<a class="field-go" href="' + AR.gameHref(g) + '" aria-label="Open game"></a>';
  } else if (t.last) body = '<div class="field-t">Last game</div>' + AR.n(t.last.text.replace(/^[WLT]\s+/, ''), 'plate', { roll: true }) + '<p class="field-l1">' + esc((t.last.won ? 'Won ' : 'Lost ') + (t.last.game ? AR.vs(t.last.game, tm.id).text : '')) + '</p><p class="field-l2 q">No game scheduled</p>';
  else body = '<div class="field-t">Next game</div><p class="field-l1">No game scheduled</p>';
  h += '<div class="field" style="' + f.style + '">' + body + '</div>';

  if (t.live && t.next) h += sec('Next game', blk(AR.scoreRow(t.next, { day: true })));
  if (t.last && t.last.game) h += sec('Last game', blk(AR.scoreRow(t.last.game, { day: true })));
  var r = t.record;
  if (r) h += sec('Record', blk(AR.figs([{ value: r.text, label: 'Overall' }, { value: r.home || '0-0', label: 'Home' }, { value: r.road || '0-0', label: 'Road' }, { value: r.neutral || '0-0', label: 'Neutral' }]) +
    AR.note([r.conference ? 'Conference ' + r.conference : null, r.last10 ? 'Last 10: ' + r.last10 : null, t.header.streakText].filter(Boolean).join('. ') + '.', true)));
  if (t.leaders && t.leaders.length) h += sec('Leaders', blk(rows(t.leaders.map(function (x) { return AR.row({ href: playerHref(x.player), lead: AR.av(x.player), title: x.player.name.full, sub: x.label + ' per game', value: x.text }); }))));
  h += sec('Injuries, ' + t.injuries.length, blk(t.injuries.length ? rows(injuryRows(t.injuries)) : AR.note('No injuries reported')));
  if (t.schedule && t.schedule.length) h += sec('Schedule', blk(rows(t.schedule.map(function (s) { var gm = s.game, o = s.opponent;
    return AR.row({ href: AR.gameHref(gm), lead: AR.crest(o), title: (s.neutral ? 'vs ' : s.isHome ? 'vs ' : 'at ') + o.short, sub: gm.start.day + (s.neutral ? ', neutral site' : ''), end: s.result ? result(s.result.text) : '<span class="lr-word">' + esc(gm.start.timeTbd ? 'TBD' : gm.start.time) + '</span>' + (gm.tv && gm.tv.label ? '<span class="q">' + esc(gm.tv.label) + '</span>' : '') }); }))));
  if (t.roster && t.roster.length) h += sec('Roster', blk(rows(t.roster.map(function (p) {
    return AR.row({ href: playerHref(p.player), lead: AR.av(p.player), title: p.player.name.full, sub: [p.player.position, p.player.jersey ? '#' + p.player.jersey : null, p.height, p.classYear].filter(Boolean).join(', '), value: p.stats && p.stats.pts != null ? RV.fmt.stat(p.stats.pts, 'num') : null, valueNote: p.stats && p.stats.pts != null ? 'PTS' : null, word: p.injury ? cap(p.injury.status).replace(/-/g, ' ') : null }); })) + (t.rosterNote ? AR.note(t.rosterNote) : '')), { note: t.roster.length + ' players' });
  if (t.teamStats && t.teamStats.length) h += sec('Team stats', blk(AR.figs(t.teamStats.map(function (s) { return { value: s.text, label: s.label.replace(' per game', '') }; }))), { note: 'Per game' });
  h += AR.stamp(t) + AR.bar('today');
  app.innerHTML = h;
};

/* ============================== Player ============================== */
S.player = async function (app) {
  var l = q.get('l') || 'nba', id = q.get('id') || '3934672';
  var p = await AR.load(function () { return RV.player(l, id); });
  if (p.empty || !p.header) { app.innerHTML = AR.ph({ title: 'Player' }) + blk(AR.empty('This player is not available', AR.fx ? 'Not in the sample data.' : 'Check the connection and try again.', AR.btn('Back to Today', AR.to('today.html')))) + AR.bar('today'); return; }
  var pl = p.header.player, tm = p.header.team || {}, f = AR.field(tm), nm = pl.name;
  recent({ kind: 'player', title: nm.full, sub: [p.header.positionLabel, tm.short].filter(Boolean).join(', '), href: 'player.html?l=' + l + '&id=' + id, player: { photo: pl.photo, name: nm, jersey: pl.jersey } });
  var by = {}; (p.seasonAverages && p.seasonAverages.stats || []).forEach(function (s) { by[s.key] = s; });
  var jersey = pl.jersey ? '<span class="plate-jersey" aria-hidden="true">' + esc(pl.jersey) + '</span>' : '';
  AR.shotMiss = function (img) { img.parentNode.innerHTML = jersey; };
  var shot = '<div class="plate-shot">' + (pl.photo ? '<img src="' + esc(pl.photo) + '" alt="" onerror="AR.shotMiss(this)">' : jersey) + '</div>';
  var h = AR.ph({ right: AR.follow(pl.followed, nm.full) });
  h += '<div class="field" style="' + f.style + '"><div class="plate-top"><div><h1 class="plate-name">' + esc(nm.first || '') + '<br>' + esc([nm.last, nm.suffix].filter(Boolean).join(' ')) + '</h1>' +
    '<p class="field-l2">' + esc([p.header.positionLabel, pl.jersey ? '#' + pl.jersey : null].filter(Boolean).join(', ')) + '</p><p class="field-l2 q">' + esc(tm.name || '') + '</p></div>' + shot + '</div>' +
    AR.figs(['pts', 'reb', 'ast'].map(function (k) { return { value: by[k] ? by[k].text : '0', label: by[k] ? by[k].long : k }; }), { size: 'plate', roll: true }) + '</div>';
  h += '<p class="note" style="padding-left:var(--s1)">' + esc((p.seasonAverages ? p.seasonAverages.season + ' season, per game' : '') + (by.gp ? ', ' + by.gp.text + ' games' : '')) + '</p>';
  if (p.header.injury) h += sec('Injury', blk(AR.row({ title: cap(p.header.injury.status), sub: [p.header.injury.detail, p.header.injury.returnDate && 'expected back ' + p.header.injury.returnDate.date].filter(Boolean).join(', ') })));

  if (p.lastGames && p.lastGames.length) {
    h += sec('Last ' + p.lastGames.length + ' games', blk(AR.table(p.gameLog.columns, p.lastGames.map(function (g) { return { name: g.when.date + ' ' + (g.isHome ? 'vs ' : 'at ') + (g.opponent.abbr || g.opponent.short), sub: g.result + ' ' + g.score, stats: g.stats }; }), { first: 'Game', label: 'Last games' })), { note: 'Swipe for more' });
  }
  var more = ['min', 'fgPct', 'tpPct', 'ftPct', 'stl', 'blk', 'to', 'gp'].filter(function (k) { return by[k]; });
  if (more.length) h += sec('Season averages', blk(AR.figs(more.map(function (k) { return { value: by[k].text, label: by[k].long || by[k].label }; }), { wrap: true })), { note: p.seasonAverages.season });
  var c = p.career;
  if (c && c.seasons && c.seasons.length) {
    var cr = c.seasons.slice().reverse().map(function (s) { return { name: s.season, sub: s.team ? (s.team.abbr || s.team.short) : null, stats: s.perGame }; });
    if (c.overall && c.overall.perGame) cr.push({ name: 'Career', stats: c.overall.perGame, sum: true });
    h += sec('Career', blk(AR.table(c.perGameColumns, cr, { first: 'Season', label: 'Career, per game' })), { note: 'Per game' });
  }
  if (tm.id) h += sec('Team', blk(AR.row({ href: teamHref(tm), lead: AR.crest(tm, '40'), title: tm.name, sub: tm.leagueLabel, chev: true })));
  if (p.bio && p.bio.length) h += sec('About', blk(rows(p.bio.map(function (b) { return '<div class="lr" style="min-height:48px"><span class="lr-main q s">' + esc(b.label) + '</span><span class="lr-word" style="text-align:right;max-width:66%">' + esc(b.value) + '</span></div>'; }))));
  h += AR.stamp(p) + AR.bar('today');
  app.innerHTML = h;
};

/* ============================== Search ============================== */
/* RV has no search function yet. This screen builds a small index of RV team models (standings rows and the
   followed teams from RV.today) and answers from it. In sample mode one missing team comes from standin-search.js. */
S.search = async function (app) {
  var t = await AR.load(function () { return RV.today({}); });
  var st = await Promise.all(['ncaaw', 'ncaam', 'nba'].map(function (l) { return RV.standings(l); }));
  var idx = {};
  function add(team, o) { if (!team || !team.id) return; var k = team.league + '/' + team.id; idx[k] = Object.assign(idx[k] || { team: team }, o); }
  st.forEach(function (s) { (s.groups || []).forEach(function (g) { g.rows.forEach(function (r) { add(r.team, { record: r.wins + '-' + r.losses, group: g.name }); }); });
    if (s.rankings) s.rankings.rows.forEach(function (r) { add(r.team, { rank: r.rank }); }); });
  t.leagues.forEach(function (l) { l.games.forEach(function (g) { [g.home, g.away].forEach(function (x) { add(x, { record: x.record || undefined, rank: x.rank || undefined, next: g }); }); }); });
  t.myTeams.forEach(function (m) { add(m.team, { record: m.record && m.record.text, next: m.live || m.next, last: m.last }); });
  if (AR.fx && AR.searchStandin) AR.searchStandin.forEach(function (x) { add(x.team, x); });
  Object.keys(idx).forEach(function (k) { if (idx[k].record === undefined) delete idx[k].record; });
  var teams = Object.keys(idx).map(function (k) { return idx[k]; });

  function find(text) {
    var w = text.toLowerCase().trim(); if (!w) return [];
    var hit = teams.filter(function (x) { return (x.team.short + ' ' + x.team.name + ' ' + (x.team.abbr || '')).toLowerCase().indexOf(w) >= 0; });
    var schools = {}; hit.forEach(function (x) { var k = x.team.short; (schools[k] = schools[k] || []).push(x); });
    return Object.keys(schools).map(function (k) { return { name: k, list: schools[k], exact: k.toLowerCase() === w }; }).sort(function (a, b) { return (b.exact - a.exact) || a.name.localeCompare(b.name); });
  }
  function tile(x) {
    var tm = x.team, g = x.next, line = '<span class="q">No game scheduled</span>';
    if (g) { var v = AR.vs(g, tm.id); line = g.status === 'live' ? AR.live(AR.clock(g)) + ' <span class="q">' + esc(v.text) + '</span>' : '<span class="b">' + esc(g.start.day + (g.start.time ? ' ' + g.start.time : '')) + '</span><br><span class="q">' + esc(v.text + (g.tv && g.tv.label ? ', ' + g.tv.label : '')) + '</span>'; }
    return '<a class="tile" href="' + teamHref(tm) + '"><span class="tile-h"><span class="tile-w">' + esc(tm.gender || tm.leagueLabel) + '</span>' + (tm.followed ? AR.ico('check') + '<span class="vh">Following</span>' : '') + '</span>' +
      '<span class="tile-h" style="justify-content:flex-start;gap:var(--s3)">' + AR.crest(tm, '40') + '<span>' + AR.n(x.record || '0-0', 'row') + (x.rank ? '<span class="fig-l">No. ' + x.rank + '</span>' : '<span class="fig-l">Record</span>') + '</span></span><span class="tile-l">' + line + '</span></a>';
  }
  function results(text) {
    var r = find(text);
    if (!r.length) return sec('No match', blk(AR.empty('Nothing found for "' + text + '"', 'Try a team or a school, such as Duke or Lakers.')));
    var one = r[0].exact ? r[0] : r.length === 1 ? r[0] : null;
    if (one) {
      var both = one.list.slice().sort(function (a, b) { return (b.team.followed - a.team.followed) || (a.team.gender === 'Women' ? -1 : 1); });
      if (both.length === 2 && both[0].team.followed === both[1].team.followed) both.sort(function (a) { return a.team.gender === 'Women' ? -1 : 1; });
      return sec(one.name, both.length > 1 ? '<div class="tiles">' + both.map(tile).join('') + '</div>' : '<div class="tiles">' + tile(both[0]) + '</div>', { note: both.length > 1 ? 'Two teams' : null });
    }
    return sec('Which one?', '<div class="tiles">' + r.map(function (s) { var x = s.list[0], tm = x.team, kinds = s.list.map(function (y) { return y.team.gender || y.team.leagueLabel; });
      return '<a class="tile" href="' + (s.list.length > 1 ? AR.to('search.html', { q: s.name, kb: q.get('kb') || '' }) : teamHref(tm)) + '">' + AR.crest(tm, '40') + '<span class="tile-w">' + esc(s.name) + '</span><span class="tile-l q">' + esc(kinds.sort().reverse().join(' and ')) + '</span></a>'; }).join('') + '</div>', { note: r.length + ' matches' });
  }
  function zero() {
    var rc = recents(), h = '';
    if (rc.length) h += sec('Recent', blk(rows(rc.slice(0, 4).map(function (x) { return '<div class="lr"><a class="sr-go" href="' + AR.to(x.href.split('?')[0], Object.fromEntries(new URLSearchParams(x.href.split('?')[1]))) + '" aria-label="' + esc(x.title) + '"></a>' + (x.kind === 'team' ? AR.crest(x.team, '40') : AR.av(x.player)) + '<span class="lr-main"><span class="lr-t cut" style="display:block">' + esc(x.title) + '</span><span class="lr-s cut" style="display:block">' + esc((x.kind === 'team' ? 'Team, ' : 'Player, ') + x.sub) + '</span></span><button class="lr-x" data-forget="' + esc(x.href) + '" aria-label="Remove ' + esc(x.title) + '">' + AR.ico('x', 'ico--s') + '</button></div>'; }))));
    if (t.myTeams.length) h += sec('My teams', blk(rows(t.myTeams.map(function (m) { return AR.row({ href: teamHref(m.team), lead: AR.crest(m.team, '40'), title: m.team.short, sub: [m.team.leagueLabel, m.record && m.record.text].filter(Boolean).join(', '), chev: true }); }))));
    h += sec('Browse', '<div class="tiles">' + [['team', 'Teams', 'stats.html'], ['person', 'Players', 'stats.html'], ['stats', 'Leaders', 'stats.html'], ['cap', 'Recruits', 'stats.html']].map(function (d) { return '<a class="tile door" href="' + AR.to(d[2]) + '">' + AR.ico(d[0]) + esc(d[1]) + '</a>'; }).join('') + '</div>');
    return h;
  }
  var text = q.get('q') || '';
  app.innerHTML = AR.bigTitle('Search') + '<div id="findbox">' + AR.find({ value: text }) + '</div><div id="res" style="margin-top:var(--s5)"></div>' + (q.get('kb') === '1' ? '<div class="kbd">Keyboard area, 300 px (review stand-in)</div>' : AR.bar('search'));
  var res = document.getElementById('res');
  function draw(v) { res.innerHTML = v.trim() ? results(v.trim()) : zero(); }
  draw(text);
  app.addEventListener('input', function (e) { if (e.target.id === 'find') draw(e.target.value); });
  app.addEventListener('click', function (e) {
    var x = e.target.closest('[data-clear]'); if (x) { document.getElementById('find').value = ''; draw(''); x.remove(); return; }
    var f = e.target.closest('[data-forget]'); if (f) { try { localStorage.setItem('arena:recent', JSON.stringify(recents().filter(function (r) { return r.href !== f.getAttribute('data-forget'); }))); } catch (er) {} draw(''); }
  });
};

/* ============================== Unrivaled hub ============================== */
S.unrivaled = async function (app) {
  var pre = q.get('state') === 'pre';
  var u = await AR.load(function () { return RV.unrivaled(AR.fx && !pre ? { fixture: 'inseason' } : {}); });
  if (u.empty) { app.innerHTML = AR.ph({ title: 'Unrivaled' }) + blk(AR.empty('Unrivaled is not available', 'Check the connection and try again.')) + AR.bar('stats'); return; }
  var h = AR.ph({}) + '<div class="th"><div class="th-main"><h1 class="th-name">Unrivaled</h1><p class="th-sub">' + esc((u.season ? u.season + ' season' : 'Season') + (u.inSeason ? '' : ', starts soon')) + ', three on three</p></div></div>';
  var nn = u.hub && u.hub.nextNight;
  if (nn) h += sec('Next night', blk('<div class="sr-top">' + AR.n(nn.day.timeTbd ? 'TBD' : nn.day.time, 'plate', { roll: true }) + '<span class="q" style="text-align:right">' + esc(nn.day.day) + '<br>' + esc([nn.name, nn.arena].filter(Boolean).join(', ')) + '</span></div>', 'board') + '<div style="height:var(--s2)"></div>' + blk(rows(nn.games.map(function (g) { return AR.scoreRow(g, { link: false, meta: false }); }))), { note: nn.games.length + ' games' });
  if (u.hub && u.hub.recent && u.hub.recent.length) h += sec('Latest results', blk(rows(u.hub.recent.map(function (g) { return AR.scoreRow(g, { day: true, link: false, meta: false }); }))));
  if (u.standings && u.standings.length) {
    var cols = [{ key: 'w', label: 'W', unit: 'count' }, { key: 'l', label: 'L', unit: 'count' }, { key: 'gb', label: 'GB', unit: 'count' }, { key: 'pf', label: 'PF', unit: 'num' }, { key: 'pa', label: 'PA', unit: 'num' }, { key: 'strk', label: 'STRK', unit: 'count' }];
    h += sec('Standings', blk(AR.table(cols, u.standings.map(function (r) { return { name: r.position + '  ' + r.team.name, stats: { w: r.wins, l: r.losses, gb: r.gamesBehind == null ? '-' : String(r.gamesBehind), pf: r.pointsFor, pa: r.pointsAgainst, strk: r.streak && r.streak.text ? r.streak.text : r.streak } }; }), { first: 'Club', label: 'Standings' })));
  }
  var L = u.leaders;
  if (L && L.groups && L.groups.length) {
    h += sec('Leaders', blk(AR.seg('ulead', L.groups.map(function (g, i) { return { label: g.label, value: i }; }).slice(0, 4), 0) + '<div id="ulead"></div>'), { note: L.basis || null });
  }
  if (u.clubs && u.clubs.length) h += sec('Clubs', blk(rows(u.clubs.map(function (c) { return AR.row({ lead: AR.crest(c.team, '40'), title: c.team.name, titleNote: c.team.followed ? 'Following' : null, sub: c.players.slice(0, 3).map(function (p) { return p.name.last; }).join(', '), word: c.record && c.record.text ? c.record.text : (typeof c.record === 'string' ? c.record : null) }); }))), { note: u.clubs.length + ' clubs' });
  if (u.note) h += '<p class="note" style="margin-top:var(--s3)">' + esc(u.note) + '</p>';
  h += AR.stamp(u) + AR.bar('stats');
  app.innerHTML = h;
  function lead(i) { var g = L.groups[i], el = document.getElementById('ulead'); if (!el || !g) return;
    el.innerHTML = rows(g.rows.slice(0, 5).map(function (r) { return AR.row({ rank: r.rank, lead: AR.av(r.player), title: r.player.name.full, sub: r.team ? r.team.name : '', value: r.text }); })); }
  if (L && L.groups && L.groups.length) { lead(0); AR.on.ulead = function (v) { lead(+v); }; }
};

/* ============================== Stats: leaders ============================== */
S.stats = async function (app) {
  var l = q.get('l') || 'nba', stat = q.get('stat') || 'pts', leagues = [['nba', 'NBA'], ['wnba', 'WNBA'], ['ncaam', 'Men'], ['ncaaw', 'Women']];
  app.innerHTML = AR.bigTitle('Stats', 'Leaders') + AR.seg('lg', leagues.map(function (x) { return { label: x[1], value: x[0] }; }), l) + '<div id="lead">' + '</div>' + AR.bar('stats');
  async function draw() {
    var m = await AR.load(function () { return RV.leaders(l, { stat: stat, limit: 10 }); }), el = document.getElementById('lead');
    if (m.empty || !m.rows.length) { el.innerHTML = sec('Leaders', blk(AR.empty('No leaders yet', 'They appear once the season has games.'))); return; }
    var top = m.rows[0], f = AR.field(top.team || {}), pick = (m.stats || []).filter(function (s) { return ['pts', 'reb', 'ast', 'stl', 'blk'].indexOf(s.key) >= 0; });
    var h = '<div style="margin-top:var(--s2)">' + AR.seg('stat', pick.map(function (s) { return { label: s.label, value: s.key }; }), m.stat.key) + '</div>';
    h += sec(m.stat.long + (m.stat.unit === 'pct' ? '' : ' per game'), '<div class="field" style="' + f.style + '"><a class="field-go" href="' + playerHref(top.player) + '" aria-label="' + esc(top.player.name.full) + '"></a><div class="field-t">No. 1</div><div class="field-lead"><div>' + AR.n(top.text, 'plate', { roll: true }) + '<p class="field-l1">' + esc(top.player.name.full) + '</p><p class="field-l2 q">' + esc((top.team ? top.team.name + ', ' : '') + top.games + ' games') + '</p></div></div></div>', { note: [m.label, m.season].filter(Boolean).join(', ') });
    h += '<div class="blk" style="margin-top:var(--s2)">' + rows(m.rows.slice(1).map(function (r) { return AR.row({ href: playerHref(r.player), rank: r.rank, lead: AR.av(r.player), title: r.player.name.full, sub: (r.team ? r.team.short + ', ' : '') + r.games + ' games', value: r.text }); })) + '</div>';
    if (m.qualifier && m.qualifier.text) h += '<p class="note">' + esc(m.qualifier.text) + '</p>';
    h += sec('More', blk(rows([AR.row({ href: AR.to('unrivaled.html'), title: 'Unrivaled', sub: 'Three on three, hub', chev: true })]))) + AR.stamp(m);
    el.innerHTML = h;
  }
  AR.on.lg = function (v) { l = v; draw(); }; AR.on.stat = function (v) { stat = v; draw(); };
  await draw();
};

/* ============================== Story viewer ============================== */
S.story = async function (app) {
  var clips = [], who = { name: 'Highlights', sub: '', lead: '' }, gameHref = null, key = q.get('s');
  if (q.get('game')) {
    var r = await AR.load(function () { return RV.gameReel(q.get('l') || 'nba', q.get('game')); });
    clips = r.clips || []; var g = r.game;
    who = { name: g && g.away && g.home ? (g.away.short || 'TBD') + ' at ' + (g.home.short || 'TBD') : 'Game highlights', sub: g && g.start ? [g.statusText, g.start.day].filter(Boolean).join(', ') : '', lead: g ? AR.crest(g.home, '40') : '' };
  } else {
    var st = await AR.load(function () { return RV.stories(); }), s = (st.subjects || []).filter(function (x) { return x.key === key; })[0] || (st.subjects || [])[0];
    if (s) { clips = s.clips; who = { name: s.name, sub: s.newestAt ? s.newestAt.day : '', lead: s.kind === 'player' ? AR.av({ photo: s.image, name: { initials: s.short.charAt(0) } }) : AR.crest(s.team || { logo: s.image, color: s.color, short: s.short }, '40') }; }
  }
  document.body.classList.add('is-viewer');
  if (!clips.length) { app.innerHTML = '<div class="sv"><div class="sv-top"><div class="sv-who"><span class="lr-main"></span><button class="sv-btn" data-back aria-label="Close">' + AR.ico('x') + '</button></div></div><div class="sv-stage"><div class="sv-ph"><p class="sv-cap">No video yet</p><p>Highlights appear here after a game.</p></div></div></div>'; return; }
  var i = Math.max(0, Math.min(clips.length - 1, +(q.get('i') || 0))), paused = q.get('paused') === '1', muted = true, timer = null;
  function draw() {
    var c = clips[i], cap = c.caption && c.caption.text ? c.caption.text : null;
    app.innerHTML = '<div class="sv' + (paused ? ' is-paused' : '') + '">' +
      '<div class="sv-stage"><video playsinline muted preload="metadata" ' + (c.poster ? 'poster="' + esc(c.poster) + '"' : '') + ' src="' + esc(c.mp4 || '') + '"></video></div>' +
      '<div class="sv-tap"><button aria-label="Previous clip" data-step="-1"></button><button aria-label="Next clip" data-step="1"></button></div>' +
      '<div class="sv-top"><div class="sv-prog">' + clips.map(function (x, k) { return '<i class="' + (k < i ? 'is-done' : k === i ? 'is-on' : '') + '"' + (k === i ? ' style="--dur:' + Math.max(4, c.duration || 8) + 's"' : '') + '><b></b></i>'; }).join('') + '</div>' +
      '<div class="sv-who">' + who.lead + '<span class="lr-main"><span class="lr-t cut" style="display:block">' + esc(who.name) + '</span><span class="lr-s q cut" style="display:block">' + esc((i + 1) + ' of ' + clips.length + (who.sub ? ', ' + who.sub : '')) + '</span></span>' +
      '<button class="sv-btn" data-act="pause" aria-label="' + (paused ? 'Play' : 'Pause') + '">' + AR.ico(paused ? 'play' : 'pause') + '</button><button class="sv-btn" data-act="sound" aria-label="' + (muted ? 'Turn sound on' : 'Turn sound off') + '">' + AR.ico(muted ? 'mute' : 'sound') + '</button><button class="sv-btn" data-back aria-label="Close">' + AR.ico('x') + '</button></div></div>' +
      '<div class="sv-bot"><p class="sv-cap">' + esc(c.title || 'Highlight') + (cap ? '<br><span class="q s" style="font-weight:var(--w-r)">' + esc(cap) + '</span>' : '') + '</p>' + (c.gameId ? AR.btn('Open game', AR.to('game.html', { l: c.league, id: c.gameId }), 'btn--wide') : '') + '</div></div>';
    var v = app.querySelector('video'), stage = app.querySelector('.sv-stage');
    v.muted = muted; v.addEventListener('error', function () { stage.innerHTML = '<div class="sv-ph">' + AR.ico('watch') + '<p class="sv-cap">Video plays here</p><p>The clip could not be reached from this network.</p></div>'; });
    if (!paused) { var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); }
    var bar = app.querySelector('.sv-prog .is-on b'); if (bar) bar.addEventListener('animationend', function () { step(1); });
  }
  function step(d) { var n = i + d; if (n < 0) n = 0; if (n >= clips.length) { history.length > 1 && document.referrer ? history.back() : location.href = AR.to('today.html'); return; } i = n; draw(); }
  app.addEventListener('click', function (e) {
    var a = e.target.closest('[data-act],[data-step]'); if (!a) return;
    if (a.hasAttribute('data-step')) return step(+a.getAttribute('data-step'));
    var sv = app.querySelector('.sv'), v = app.querySelector('video');
    if (a.getAttribute('data-act') === 'pause') { paused = !paused; sv.classList.toggle('is-paused', paused); a.innerHTML = AR.ico(paused ? 'play' : 'pause'); a.setAttribute('aria-label', paused ? 'Play' : 'Pause'); if (v) paused ? v.pause() : v.play().catch(function () {}); }
    else { muted = !muted; if (v) v.muted = muted; a.innerHTML = AR.ico(muted ? 'mute' : 'sound'); a.setAttribute('aria-label', muted ? 'Turn sound on' : 'Turn sound off'); }
  });
  /* swipe down closes; the close button does the same */
  var y0 = null; app.addEventListener('touchstart', function (e) { y0 = e.touches[0].clientY; }, { passive: true });
  app.addEventListener('touchend', function (e) { if (y0 != null && e.changedTouches[0].clientY - y0 > 90) { history.length > 1 && document.referrer ? history.back() : location.href = AR.to('today.html'); } y0 = null; }, { passive: true });
  draw();
};
})();

/* ============================== Hub (review only) ============================== */
(function () {
'use strict';
var AR = window.AR, S = AR.screens;
S.hub = async function (app) {
  var data = AR.q.get('fx') === '0' ? 'live' : 'fx', theme = AR.q.get('theme') || 'phone';
  var groups = [
    ['Today', [['Today, a game night with a live game', 'today.html', {}], ['Today, nothing followed and no games', 'today.html', { state: 'quiet' }]]],
    ['Game', [['Final', 'game.html', { state: 'final' }], ['Live', 'game.html', { state: 'live' }], ['Before the game', 'game.html', { state: 'pre' }]]],
    ['Team', [['Lakers, live tonight', 'team.html', { l: 'nba', id: '13' }], ['Duke men, plays tonight', 'team.html', { l: 'ncaam', id: '150' }], ['Mercyhurst, no logo, colour or photos', 'team.html', { l: 'ncaam', id: '2385' }]]],
    ['Player', [['Jalen Brunson, with a photo', 'player.html', { l: 'nba', id: '3934672' }], ['Kiyoko Proctor, no photo', 'player.html', { l: 'ncaaw', id: '5315599' }], ['Shai Gilgeous-Alexander, a long name', 'player.html', { l: 'nba', id: '4278073' }], ['Michael Porter Jr., injured', 'player.html', { l: 'nba', id: '4278104' }]]],
    ['Search', [['Before typing', 'search.html', {}], ['"South Carolina", keyboard up', 'search.html', { q: 'South Carolina', kb: 1 }], ['"Carolina", which one?', 'search.html', { q: 'Carolina', kb: 1 }]]],
    ['More', [['Unrivaled hub, in season', 'unrivaled.html', {}], ['Unrivaled hub, before the season', 'unrivaled.html', { state: 'pre' }], ['Stats, leaders', 'stats.html', {}], ['Story viewer', 'story.html', { s: 'nba:t13' }], ['Game reel in the viewer', 'story.html', { l: 'nba', game: '401909952' }], ['Kit: every token and component', 'kit.html', {}]]]
  ];
  function href(page, p) { var u = new URLSearchParams(p); if (data === 'fx') u.set('fx', '1'); if (theme !== 'phone') u.set('theme', theme); var s = u.toString(); return page + (s ? '?' + s : ''); }
  function draw() {
    app.innerHTML = AR.bigTitle('RIVL Arena', 'The number is the hero') +
      AR.sec('Review switches', AR.seg('data', [{ label: 'Sample data', value: 'fx' }, { label: 'Live data', value: 'live' }], data) + '<div style="height:var(--s2)"></div>' + AR.seg('theme', [{ label: 'Follow phone', value: 'phone' }, { label: 'Light', value: 'light' }, { label: 'Dark', value: 'dark' }], theme)) +
      groups.map(function (g) { return AR.sec(g[0], AR.blk(AR.rows(g[1].map(function (x) { return AR.row({ href: href(x[1], x[2]), title: x[0], chev: true }); })))); }).join('') +
      '<p class="stamp">Theme switch is for review only. The app follows the phone.</p>';
  }
  AR.on.data = function (v) { data = v; draw(); };
  AR.on.theme = function (v) { theme = v; if (v === 'phone') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', v); draw(); };
  draw();
};
})();

/* ============================== Kit: every token and component, light and dark ============================== */
(function () {
'use strict';
var AR = window.AR, S = AR.screens, esc = AR.esc, sec = AR.sec, blk = AR.blk, rows = AR.rows;
S.kit = async function (app) {
  var t = await AR.load(function () { return RV.today({}); }), g = await RV.game('nba', '401909952'), st = await RV.stories(), tm = await RV.team('ncaam', '150'), ld = await RV.leaders('nba', { limit: 3 });
  var all = [].concat.apply([], t.leagues.map(function (l) { return l.games; }));
  var edge = AR.edgeStates ? AR.edgeStates(t, true) : [];
  var live = all.filter(function (x) { return x.status === 'live'; })[0], pre = all.filter(function (x) { return x.status === 'pre' && x.note; })[0], fin = all.filter(function (x) { return x.status === 'final'; })[0];
  var sample = [t.myTeams[0].team, t.myTeams[3].team, t.myTeams[1].team, t.leagues[0].games[3].home, t.leagues[2].games[0].away];
  app.className = ''; app.style.padding = '0';
  app.innerHTML = '<div class="kit-2"><section data-theme="light" id="k-light"></section><section data-theme="dark" id="k-dark"></section></div>';
  ['light', 'dark'].forEach(function (th) {
    var el = document.getElementById('k-' + th); AR.scope = el;
    var tk = function (n) { return AR.tok(n, el); }, C = AR.color.contrast;
    var h = AR.bigTitle('Arena kit', th === 'light' ? 'Light' : 'Dark', th === 'light' ? '<button class="iconbtn" data-theme-toggle aria-label="Switch theme">' + AR.ico('gear') + '</button>' : '');
    h += sec('Neutral palette', blk('<div class="pad">' + ['ground', 'block', 'inset', 'ink', 'ink2', 'line', 'edge', 'live', 'board'].map(function (n) { return '<div class="sw"><i style="background:var(--' + n + ')"></i><span class="b">' + n + '</span><span class="q">' + tk('--' + n) + '</span></div>'; }).join('') + '</div>' +
      AR.note('Block on ground ' + C(tk('--block'), tk('--ground')).toFixed(2) + ' to 1. Block edge on ground ' + C(tk('--edge'), tk('--ground')).toFixed(2) + ', on block ' + C(tk('--edge'), tk('--block')).toFixed(2) + '. Board on ground ' + C(tk('--board'), tk('--ground')).toFixed(2) + '. Text ' + C(tk('--ink'), tk('--block')).toFixed(1) + ', quiet text ' + C(tk('--ink2'), tk('--block')).toFixed(1) + ' on block and ' + C(tk('--ink2'), tk('--ground')).toFixed(1) + ' on ground. Live ' + C(tk('--live'), tk('--block')).toFixed(1) + '.', true)));
    h += sec('Text, 7 sizes and 3 weights', blk('<div class="pad" style="display:grid;gap:var(--s2)">' + [['xl', 34, 'Large title', 'x'], ['l', 28, 'Team name', 'x'], ['h', 22, 'Section title', 'x'], ['b', 17, 'Row text, semibold', 's'], ['b', 17, 'Row text, regular', 'r'], ['s', 15, 'Secondary', 'r'], ['f', 13, 'Footnote', 'r'], ['c', 12, 'PTS REB AST, column labels only', 's']].map(function (x) { return '<div style="font-size:var(--t-' + x[0] + ');font-weight:var(--w-' + x[3] + ');line-height:1.2">' + x[2] + ' <span class="q f" style="font-weight:var(--w-r)">' + x[1] + '</span></div>'; }).join('') + '</div>'));
    h += sec('Numerals, 4 sizes', blk('<div class="pad" style="display:grid;gap:var(--s3)">' + [['hero', 72, '124'], ['plate', 44, '25.3'], ['row', 28, '83'], ['cell', 20, '36.3']].map(function (x) { return '<div style="display:flex;align-items:baseline;gap:var(--s3)">' + AR.n(x[2], x[0], { roll: x[0] === 'hero', id: x[0] === 'hero' ? 'kroll-' + th : null }) + '<span class="q f">' + x[0] + ', ' + x[1] + '</span></div>'; }).join('') + '<button class="btn btn--quiet" data-kroll="' + th + '">Score a basket (number roll)</button></div>'));
    h += sec('Spacing, radius, motion', blk('<div class="pad" style="display:grid;gap:var(--s3)"><div style="display:flex;align-items:flex-end;gap:var(--s2)">' + [4, 8, 12, 16, 24, 32, 48].map(function (v, i) { return '<div style="text-align:center" class="f q"><div style="width:' + v + 'px;height:' + v + 'px;background:var(--ink)"></div>' + v + '</div>'; }).join('') + '</div><div style="display:flex;gap:var(--s3)">' + [4, 8, 12].map(function (v, i) { return '<div class="f q" style="width:64px;height:48px;border:2px solid var(--ink);border-radius:var(--r' + (i + 1) + ');display:grid;place-items:center">' + v + '</div>'; }).join('') + '</div><p class="s q">Two easings: out (.16, 1, .3, 1) and in (.7, 0, .84, 0). Three durations: 90, 180 and 300 ms. Press scales to 0.96. All motion stops under Reduce Motion.</p></div>'));
    h += sec('Search field', AR.find({ link: '#' }));
    h += sec('The board, score row at plate size', blk(AR.scoreRow(live, { size: 'plate', board: true, link: false }), 'board'), { note: 'One per screen' });
    h += sec('Score row', blk(rows([live, pre, fin].filter(Boolean).map(function (x) { return AR.scoreRow(x, { link: false }); }))), { note: 'Live, before, final' });
    if (edge.length) h += sec('Score row, other states', blk(rows(edge.map(function (x) { return AR.scoreRow(x, { link: false }); }))), { note: 'Halftime, postponed, team to be decided, long names' });
    h += sec('Score row at hero size', blk(AR.scoreRow(g.header, { size: 'hero', board: true, link: false }), 'board'));
    h += sec('Team colour field', sample.map(function (team) { var f = AR.field(team); return '<div class="field" style="' + f.style + ';margin-bottom:var(--s2)"><div class="field-t">' + esc(team.name) + '</div>' + AR.n('8:00 PM', 'plate') + '<p class="field-l2 q">Raw ' + esc(team.color || 'none') + ', ' + f.how + '. Ink ' + f.ratio.toFixed(1) + ' to 1, quiet ' + AR.color.contrast(f.quiet, f.bg).toFixed(1) + ', field on ground ' + f.edge.toFixed(2) + '.</p></div>'; }).join(''), { note: 'One per screen, single team only' });
    h += sec('Figures', blk(AR.figs([{ value: '8-1', label: 'Overall' }, { value: '5-0', label: 'Home' }, { value: '1-1', label: 'Road' }, { value: '2-0', label: 'Neutral' }])));
    h += sec('Segmented control', AR.seg('k' + th, [{ label: 'Yesterday' }, { label: 'Today' }, { label: 'Tomorrow' }], 'Today') + '<div style="height:var(--s2)"></div>' + blk(AR.seg('k2' + th, [{ label: 'NBA' }, { label: 'WNBA' }, { label: 'Men' }, { label: 'Women' }], 'NBA')));
    h += sec('Buttons and follow mark', blk('<div class="pad" style="display:flex;flex-wrap:wrap;gap:var(--s3);align-items:center">' + AR.btn('Open game', '#') + AR.btn('Try again', '#', 'btn--quiet') + AR.follow(false, '') + AR.follow(true, '') + AR.watch('#', 'Watch') + '<button class="iconbtn" aria-label="Back">' + AR.ico('back') + '</button></div>'));
    h += sec('Crest, avatar, colour key', blk('<div class="pad" style="display:flex;flex-wrap:wrap;gap:var(--s3);align-items:center">' + sample.map(function (x) { return AR.crest(x, '40'); }).join('') + sample.slice(0, 3).map(function (x) { return AR.crest(x); }).join('') + AR.av({ name: { initials: 'KP' }, jersey: '12' }) + AR.av({ name: { initials: 'JB' } }) + AR.av({ name: { initials: 'JB' } }, '64') + '</div>' + AR.note('With no logo the crest is a solid chip in the team colour. With no photo the avatar shows the jersey number, then initials. Initials never sit behind a face.', true)));
    h += sec('List rows', blk(rows(ld.rows.map(function (r) { return AR.row({ rank: r.rank, lead: AR.av(r.player), title: r.player.name.full, sub: (r.team ? r.team.short + ', ' : '') + r.games + ' games', value: r.text, valueNote: 'PTS' }); })) + AR.foot('All NBA leaders', '#')));
    h += sec('Story circles', blk('<div class="stories">' + st.subjects.slice(0, 4).map(function (s, i) { var c = Object.assign({}, s, { unseen: i < 2 }); return AR.story(c, '#'); }).join('') + '</div>'), { note: 'New, then watched' });
    h += sec('Stat table', blk(AR.table(g.box.columns, g.box.away.players.slice(0, 3).map(function (p) { return { name: p.player.name.short, sub: p.player.position, stats: p.stats }; }).concat([{ name: 'Team', stats: g.box.away.totals, sum: true }]))), { note: 'Name and PTS stay put' });
    h += sec('Two sides, one stat', blk(AR.cmpHead(g.header.away, g.header.home) + rows(g.teamStats.slice(1, 4).map(function (s) { return AR.cmp(s.label, { text: s.away.text }, { text: s.home.text }, { up: s.away.value > s.home.value ? 'a' : 'h' }); }))));
    h += sec('Tiles', '<div class="tiles"><a class="tile door" href="#">' + AR.ico('team') + 'Teams</a><a class="tile door" href="#">' + AR.ico('person') + 'Players</a></div>');
    h += sec('Loading', '<div class="blk rows">' + AR.sk('list').split('<div class="blk rows">')[1].split('</section>')[0]);
    h += sec('Empty state', blk(AR.empty('No games today', 'Follow a team to see its next game here.', AR.btn('Find a team', '#'))));
    h += sec('Bottom bar', '<div class="blk">' + AR.bar('today') + '</div>');
    el.innerHTML = h;
  });
  AR.scope = null;
  var sc = { light: 124, dark: 124 };
  app.addEventListener('click', function (e) { var b = e.target.closest('[data-kroll]'); if (!b) return; var th = b.getAttribute('data-kroll'); sc[th] += 2 + (Math.random() > .6 ? 1 : 0); AR.roll(document.getElementById('kroll-' + th), sc[th]); });
};
})();
