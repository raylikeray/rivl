/* RIVL Arena screens. Each function asks RV for a view model and assembles AR components. No styles, no data. */
(function () {
'use strict';
var AR = window.AR, esc = AR.esc, q = AR.q, S = AR.screens = {};
var sec = AR.sec, blk = AR.blk, rows = AR.rows;
function cap(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase(); }
function longDate(ymd) { try { return new Date(ymd + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }); } catch (e) { return ymd; } }
function hasId(x) { return !!x && x.id != null && x.id !== '' && String(x.id) !== 'null' && String(x.id) !== 'undefined'; }
function playerHref(p) { return hasId(p) ? AR.to('player.html', { l: p.league, id: p.id }) : null; }
function teamHref(t) { return hasId(t) ? AR.to('team.html', { l: t.league, id: t.id }) : null; }
function recent(item) { try { var k = 'arena-next:recent', a = JSON.parse(sessionStorage.getItem(k) || '[]').filter(function (x) { return x.href !== item.href; }); a.unshift(item); sessionStorage.setItem(k, JSON.stringify(a.slice(0, 8))); } catch (e) {} }
function recents() { try { return JSON.parse(sessionStorage.getItem('arena-next:recent') || '[]'); } catch (e) { return []; } }
function result(text) { var m = /^([WLT])\s+(.*)$/.exec(text || ''); return m ? '<span class="lr-word' + (m[1] === 'L' ? ' q' : '') + '">' + m[1] + ' ' + esc(m[2]) + '</span>' : '<span class="lr-word">' + esc(text) + '</span>'; }
function injuryRows(list, team) {
  return list.map(function (i) {
    return AR.row({ href: playerHref(i.player), lead: AR.av(i.player, null, team), title: i.player.name.full, sub: [i.returnDate && i.returnDate.date ? 'Back ' + i.returnDate.date : null, i.detail].filter(Boolean).join(', '), subFit: [i.returnDate && i.returnDate.date ? 'Back ' + i.returnDate.date : i.detail], word: cap(i.status).replace(/-/g, ' ') });
  });
}
function leaderRow(r, o) { o = o || {}; return AR.row({ href: playerHref(r.player), rank: r.rank, lead: AR.av(r.player, null, r.team), title: r.player.name.full, sub: [(r.team ? r.team.short || r.team.name : null), r.games ? r.games + ' games' : null].filter(Boolean).join(', '), value: r.unit === 'pct' ? AR.num(r.value, 'pct') : r.value != null ? AR.num(r.value, 'avg') : r.text, valueNote: o.unit || null }); }
function secLink(title, body, label, href) { return sec(title, body).replace('</h2>', '</h2><a class="sec-a" href="' + href + '">' + esc(label) + AR.ico('chev', 'ico--s') + '</a>'); }
function goBack() { if (history.length > 1 && document.referrer) history.back(); else location.href = AR.to('today.html'); }

/* Followed teams: RV's list, minus any unfollowed this session, plus any followed this session.
   Order: live, playing today, upcoming, then teams with no game (off-season) last. */
function myTeams(t) {
  var all = [].concat.apply([], t.leagues.map(function (l) { return l.games; }));
  var out = t.myTeams.filter(function (m) { return AR.followed(AR.fkey('team', m.team.league, m.team.id), true); });
  AR.sessionTeams().forEach(function (tm) {
    if (out.some(function (m) { return m.team.league === tm.league && String(m.team.id) === String(tm.id); })) return;
    var g = all.filter(function (x) { return (x.home && String(x.home.id) === String(tm.id) && x.league === tm.league) || (x.away && String(x.away.id) === String(tm.id) && x.league === tm.league); })[0];
    var side = g ? (String(g.home.id) === String(tm.id) ? g.home : g.away) : null;
    out.push({ team: Object.assign({}, tm, { followed: true }), record: side && side.record ? { text: side.record } : null, live: g && g.status === 'live' ? g : null, next: g && g.status === 'pre' ? g : null, last: g && g.status === 'final' ? { game: g, text: (side.winner ? 'W ' : 'L ') + side.score + '-' + (side === g.home ? g.away : g.home).score, hasHighlights: g.hasHighlights } : null });
  });
  var rank = function (m) { return m.live ? 0 : m.next && m.next.start && m.next.start.day === 'Today' ? 1 : m.next ? 2 : 3; };
  return out.map(function (m, i) { return [m, i]; }).sort(function (a, b) { return (rank(a[0]) - rank(b[0])) || String(a[0].next && a[0].next.start && a[0].next.start.iso || '').localeCompare(String(b[0].next && b[0].next.start && b[0].next.start.iso || '')) || (a[1] - b[1]); }).map(function (x) { return x[0]; });
}
/* name fit rule: "USC Women" for a college team, the short name for a pro team; if that and the record do not fit
   the row, the school's abbreviation with the gender ("SC Women"). Never cut below the abbreviation. */
function fitName(tm, rec) {
  var full = tm.gender ? (tm.displayName || [tm.short, tm.gender].join(' ')) : (tm.short || tm.displayName || tm.name || ''), room = Math.floor((Math.min(430, window.innerWidth || 390) - 196) / 8.4);
  return (full + ' ' + (rec || '')).length > room && tm.abbr ? [tm.abbr, tm.gender].filter(Boolean).join(' ') : full;
}
/* one followed team in 64 px: name and record, the time, then one line with the next game and the last result */
function teamRow(m) {
  var tm = m.team, g = m.live || m.next, v = g ? AR.vs(g, tm.id) : null, end = '', line, fits = [];
  if (m.live) { var me = v.home ? g.home : g.away; end = AR.live(AR.clock(g)) + AR.n(me.score + '-' + v.opp.score, 'cell'); line = v.text + (g.tv && g.tv.label ? ', ' + (g.tv.national && g.tv.national[0] || g.tv.label) : ''); }
  else if (m.next) { end = AR.n(g.start.timeTbd || !g.start.time ? 'TBD' : g.start.time, 'cell');
    var tvl = g.tv && g.tv.label ? ', ' + (g.tv.national && g.tv.national[0] || g.tv.label) : '', day = g.start.day || '', oppS = v.short;
    line = [day, v.text].filter(Boolean).join(' ') + tvl;
    /* shorter versions, in order: no channel, then the opponent's abbreviation (still with Men or Women), then no weekday. Dates and times are never cut. */
    fits = [[day, v.text].filter(Boolean).join(' '), [day, oppS].filter(Boolean).join(' '), [day.replace(/^\w{3}, /, ''), oppS].filter(Boolean).join(' ')].concat(day === 'Today' || day === 'Tomorrow' ? [oppS] : []); }
  else line = 'No game scheduled';
  var last = m.last ? (m.last.hasHighlights && m.last.game ? '<a class="watch" href="' + AR.to('story.html', { l: tm.league, game: m.last.game.id }) + '" aria-label="Watch highlights, last game ' + esc(m.last.text) + '">' + result(m.last.text) + AR.ico('play') + '</a>' : '<span>Last ' + result(m.last.text) + '</span>') : '';
  return AR.row({ over: true, href: teamHref(tm), cls: 'lr--team', lead: AR.crest(tm, '40'), title: AR.tname(tm), titleHtml: AR.tnameHtml(tm, Math.floor((Math.min(430, window.innerWidth || 390) - 196) / 8.4) - String(m.record && m.record.text || '').length - 1), titleNote: m.record && m.record.text || '', below: '<span class="cut"' + AR.fitAttr([line].concat(fits)) + '>' + esc(line) + '</span>' + last, end: end });
}

/* ============================== Today ============================== */
S.today = async function (app) {
  var arg = q.get('state') === 'quiet' ? { fixture: 'quiet' } : {};
  var t = await AR.load(function () { return RV.today(arg); }), st = await RV.stories();
  if (q.get('state') === 'edge' && AR.edgeStates) t = AR.edgeStates(t);
  /* review state: a brand new user who follows nothing, on a normal game night */
  if (q.get('state') === 'new') { t = JSON.parse(JSON.stringify(t)); t.myTeams = []; t.leagues.forEach(function (l) { l.games.forEach(function (g) { g.followed = false; if (g.home) g.home.followed = false; if (g.away) g.away.followed = false; }); }); st = { subjects: [] }; }
  var all = [].concat.apply([], t.leagues.map(function (l) { return l.games; }));
  var mine = myTeams(t).filter(function (m) { return m.live; })[0], lead = mine && mine.live;
  if (!lead) lead = myTeams(t).filter(function (m) { return m.next && m.next.start && m.next.start.day === 'Today'; }).map(function (m) { return m.next; }).sort(function (a, b) { return String(a.start.iso).localeCompare(String(b.start.iso)); })[0];
  if (!lead) lead = all.filter(function (g) { return g.status === 'live'; })[0];
  if (!lead) lead = all.filter(function (g) { return g.featured; })[0];
  if (!lead && all.length) lead = all[0];
  var own = lead ? AR.owner(lead) : null;

  var h = '<header class="ph ph--tight"><div class="ph-title"><h1 class="ph-big">Today</h1><p class="ph-sub">' + esc(longDate(t.day.ymd).replace(/^(\w{3})\w*day, (\w{3})\w*/, '$1, $2')) + '</p></div><a class="iconbtn" href="' + AR.to('mine.html') + '" aria-label="My teams and settings">' + AR.ico('gear') + '</a></header>';
  h += AR.find({ link: AR.to('search.html', { kb: 1 }) });
  if (lead) h += '<div style="height:var(--s4)"></div>' + AR.panel(lead, { size: 'plate', ids: 'lead-', venue: false });

  var mineAll = myTeams(t), list = mineAll.filter(function (m) { return !(own && String(m.team.id) === String(own.id) && m.team.league === (own.league || lead.league)); });
  if (list.length) {
    h += secLink('My teams', blk('<div class="rows ' + (own && list.length < mineAll.length ? 'rows--cap2' : 'rows--cap') + '">' + list.map(teamRow).join('') + '</div>'), 'All ' + mineAll.length, AR.to('mine.html'));
  } else if (!mineAll.length) {
    /* a new user: a compact way in, then tonight's games straight under it */
    var seenT = {}, sug = [];
    all.concat([]).sort(function (x, y) { return ((y.featured ? 1 : 0) + (y.status === 'live' ? 1 : 0)) - ((x.featured ? 1 : 0) + (x.status === 'live' ? 1 : 0)); }).forEach(function (g) { [g.home, g.away].forEach(function (x) { if (x && x.id != null && !seenT[x.league + x.id] && sug.length < 8) { seenT[x.league + x.id] = 1; sug.push(x); } }); });
    if (!sug.length) t.topScorers.forEach(function (x) { x.rows.forEach(function (r) { if (r.team && r.team.id != null && !seenT[r.team.league + r.team.id] && sug.length < 8) { seenT[r.team.league + r.team.id] = 1; sug.push(r.team); } }); });
    h += secLink('Pick your teams', blk(sug.length ? '<div class="picks">' + sug.map(function (x) { return '<div class="pick">' + AR.crest(x, '40') + '<span class="cut"' + AR.fitAttr([x.short || x.name, x.abbr]) + '>' + esc(x.short || x.name) + '</span>' + AR.follow(false, x.name, AR.fkey('team', x.league, x.id), x) + '</div>'; }).join('') + '</div>' : AR.note('Search for a team and tap Follow.')), 'Search', AR.to('search.html'));
  }
  h += sec('Games', '<div class="segrow">' + AR.seg('day', [{ label: 'Yesterday', value: -1 }, { label: 'Today', value: 0 }, { label: 'Tomorrow', value: 1 }], 0) + '<button class="iconbtn" data-cal aria-label="Pick a date">' + AR.ico('cal') + '</button></div>', { id: 'games-h' }) + '<div id="games" class="after-ctl"></div>';
  if (st.subjects && st.subjects.length) h += secLink('Highlights', blk('<div class="stories">' + st.subjects.map(function (s) { return AR.story(s, AR.to('story.html', { s: s.key })); }).join('') + '</div>'), 'Watch', AR.to('watch.html'));
  if (t.topScorers.length) h += sec('Top scorers', blk(AR.seg('scorers', t.topScorers.map(function (x, i) { return { label: x.label.replace("'s College", ''), value: i }; }), 0) + '<div id="scorers"></div>'), { note: 'Points per game' });
  if (t.topRecruits.length) h += sec('Top recruits', blk(AR.seg('recruits', t.topRecruits.map(function (x, i) { return { label: x.genderLabel + ' ' + x.cls, value: i }; }), 0) + '<div id="recruits"></div>'));
  h += AR.stamp(t) + AR.bar('today');
  app.innerHTML = h;

  var open = {}, shown = t;
  function games(m, anim) {
    shown = m; var el = document.getElementById('games'); if (!el) return;
    var out = m.leagues.map(function (l) {
      if (!l.games.length) return l.note ? sec(l.label, blk(AR.note(l.note))) : '';
      var c = l.counts || { total: l.games.length }, note = c.total + (c.total === 1 ? ' game' : ' games') + (c.live ? ', ' + c.live + ' live' : '');
      /* a college Saturday can hold 150 games: your teams, live games and ranked teams first, then the rest behind one button */
      var gl = l.games, rest = [];
      if (gl.length > 12 && !open[l.league]) {
        var top = gl.filter(function (g) { return g.followed || g.featured || g.status === 'live' || (g.home && g.home.rank) || (g.away && g.away.rank); }).slice(0, 12);
        if (!top.length) top = gl.slice(0, 8);
        rest = gl.filter(function (g) { return top.indexOf(g) < 0; }); gl = top;
      }
      return sec(l.label, blk(rows(gl.map(function (g) { return AR.scoreRow(g, { ctx: true }); })) + (rest.length ? '<button class="foot" data-more="' + l.league + '"><span>All ' + c.total + ' games</span>' + AR.ico('chev', 'ico--s') + '</button>' : '')), { note: note });
    }).join('') || sec('No games', blk(AR.empty('No games on this day', 'Try another date.')));
    if (anim) AR.swap(el, out); else el.innerHTML = out;
  }
  function scorers(i, anim) { var x = t.topScorers[i], el = document.getElementById('scorers'); if (!el || !x) return;
    var out = rows(x.rows.map(function (r) { return leaderRow(r, { unit: 'PTS' }); })) + AR.foot('All ' + x.label + ' leaders' + (x.seasonFinal && x.season ? ', ' + x.season : ''), AR.to('stats.html', { l: x.league }));
    if (anim) AR.swap(el, out); else el.innerHTML = out; }
  function recruits(i, anim) { var x = t.topRecruits[i], el = document.getElementById('recruits'); if (!el || !x) return;
    var out = rows(x.rows.map(function (r) { return AR.row({ rank: r.rank, lead: AR.av({ photo: r.photo, name: r.name }, null, r.committedTo && r.committedTo.team), title: r.name.full, sub: [r.position, r.height, r.school].filter(Boolean).join(', '), subFit: [[r.position, r.school].filter(Boolean).join(', '), r.school], extra: '<span class="lr-s cut' + (r.committed ? ' b' : '') + '" style="display:block' + (r.committed ? ';color:var(--ink)' : '') + '"' + (r.committed && r.committedTo ? AR.fitAttr(['Committed to ' + r.committedTo.name, 'Committed to ' + ((r.committedTo.team && (r.committedTo.team.short || r.committedTo.team.abbr)) || r.committedTo.name.split(' ')[0])]) : '') + '>' + esc(r.committed && r.committedTo ? 'Committed to ' + r.committedTo.name : 'Uncommitted') + '</span>' }); })) + AR.foot('All ' + x.genderLabel.toLowerCase() + ' recruits, class of ' + x.cls, AR.to('stats.html', { v: 'recruits', g: x.gender }));
    if (anim) AR.swap(el, out); else el.innerHTML = out; }
  games(t); scorers(0); recruits(0);
  AR.on.scorers = function (v) { scorers(+v, true); }; AR.on.recruits = function (v) { recruits(+v, true); };
  async function pick(ymd) { open = {}; if (ymd === t.day.ymd) return games(t, true); var m = await RV.today({ date: ymd }); games(m, true); }
  function shift(n) { var d = new Date(t.day.ymd + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); }
  AR.on.day = function (v) { pick(shift(+v)); };
  app.addEventListener('click', function (e) {
    var b = e.target.closest('[data-more]'); if (b) { open[b.getAttribute('data-more')] = true; games(shown); return; }
    if (e.target.closest('[data-follow]') && e.target.closest('.pick')) { setTimeout(function () { location.reload(); }, 350); return; }
    if (e.target.closest('[data-cal]')) {
      var days = []; for (var i = -7; i <= 7; i++) days.push(i);
      var sh = AR.sheet('Pick a date', blk(rows(days.map(function (n) { var ymd = shift(n); return '<button class="lr" data-date="' + ymd + '" data-n="' + n + '"><span class="lr-main"><span class="lr-t">' + esc(n === 0 ? 'Today' : n === -1 ? 'Yesterday' : n === 1 ? 'Tomorrow' : longDate(ymd)) + '</span>' + (Math.abs(n) <= 1 ? '<span class="lr-s" style="display:block">' + esc(longDate(ymd)) + '</span>' : '') + '</span>' + AR.ico('chev', 'ico--s chev') + '</button>'; }))));
      sh.addEventListener('click', function (ev) { var d = ev.target.closest('[data-date]'); if (!d) return; var n = +d.getAttribute('data-n');
        [].forEach.call(app.querySelectorAll('[data-seg="day"]'), function (x) { x.setAttribute('aria-pressed', +x.getAttribute('data-v') === n ? 'true' : 'false'); });
        AR.closeSheet(); pick(d.getAttribute('data-date')); });
    }
  });
  /* the lead score rolls when it changes, not only on load */
  if (lead && lead.status === 'live') setInterval(async function () {
    var m = await RV.today(arg), g = [].concat.apply([], m.leagues.map(function (l) { return l.games; })).filter(function (x) { return x.id === lead.id; })[0]; if (!g) return;
    [['a', 'away'], ['h', 'home']].forEach(function (p) { var el = document.getElementById('lead-' + p[0]), v = String(g[p[1]].score); if (el && el.textContent !== v) AR.roll(el, v); });
  }, 30000);
};

/* ============================== My teams (reached from the gear on Today) ============================== */
S.mine = async function (app) {
  var t = await AR.load(function () { return RV.today({}); });
  var teams = myTeams(t).map(function (m) { return '<div class="lr"><a class="sr-go" href="' + teamHref(m.team) + '" aria-label="' + esc(m.team.name || m.team.short) + '"></a>' + AR.crest(m.team, '40') + '<span class="lr-main"><span class="lr-t clamp2">' + AR.words(m.team.gender ? AR.tname(m.team, Math.floor((Math.min(430, window.innerWidth || 390) - 230) / 9)) : (m.team.name || m.team.short)) + '</span><span class="lr-s clamp2">' + esc([m.team.leagueLabel, m.record && m.record.text].filter(Boolean).join(', ')) + '</span></span><span style="position:relative;z-index:2">' + AR.follow(true, m.team.name, AR.fkey('team', m.team.league, m.team.id), m.team) + '</span></div>'; });
  var pl = (t.follows && t.follows.players) || [];
  var h = AR.ph({ title: 'My teams' });
  h += sec('Teams', blk(teams.length ? rows(teams) : AR.empty('No teams yet', 'Search for a team and tap Follow.', AR.btn('Find a team', AR.to('search.html')))), { note: teams.length ? teams.length + ' followed' : null });
  if (pl.length) h += sec('Players', blk(rows(pl.map(function (p) { var name = p.name && p.name.full ? p.name : { full: p.name || p.short, initials: String(p.short || p.name || '').charAt(0) };
    return AR.row({ href: p.id ? AR.to('player.html', { l: p.league || p.lk, id: p.id }) : null, lead: AR.av({ photo: p.photo || p.img, name: name }, null, p.team && p.team.color ? p.team : { color: p.color }), title: name.full, sub: (p.team && (p.team.short || p.team)) || '', chev: true }); }))));
  h += sec('Add more', blk(rows([AR.row({ href: AR.to('search.html'), title: 'Find a team or player', sub: 'Search, then tap Follow', chev: true })])));
  h += sec('Display', blk(AR.note('Light and dark follow your phone. Follows changed here last until you close the app in this review build.')));
  app.innerHTML = h + AR.bar('today');
};

/* ============================== Game ============================== */
S.game = async function (app) {
  var FX = { final: '401909952', live: '401910201', pre: '401910203' };
  var l = AR.p('l') || 'nba', id = q.get('id') || (AR.fx ? FX[q.get('state') || 'final'] : null);
  var g = id ? await AR.load(function () { return RV.game(l, id); }) : { empty: true };
  if (g.empty || !g.header) { app.innerHTML = AR.gone('Game', g); return; }
  if (g.box && g.box.available) ['home', 'away'].forEach(function (k) { AR.know(((g.box[k] || {}).players || []).map(function (p) { return p.player; })); });
  var hd = g.header, A = hd.away || {}, H = hd.home || {}, live = hd.status === 'live', fin = hd.status === 'final', ks = AR.keys(A, H);
  var h = AR.ph({ title: hd.leagueLabel, sub: hd.start && hd.start.day });
  h += AR.panel(hd, { size: 'hero', link: false, ids: 'g-' });
  if (AR.SHOW_WIN_CHANCE && g.winChance && g.winChance.homePct != null && !fin) h += '<p class="note">' + esc('Win chance: ' + (A.short || 'Away') + ' ' + g.winChance.awayPct + '%, ' + (H.short || 'Home') + ' ' + g.winChance.homePct + '%') + '</p>';
  var flow = live || fin ? AR.flow(g) : '';
  if (flow) h += sec('Game flow', blk(flow), { note: 'Who led, and by how much' });
  var ls = g.lineScore;
  if (ls && ls.periods && ls.periods.length && (live || fin)) {
    var cols = [{ key: 'pts', label: 'T', long: 'Total', unit: 'count' }].concat(ls.periods.map(function (p, i) { return { key: 'p' + i, label: p, unit: 'count' }; }));
    var mk = function (t, arr, tot) { var s = { pts: tot }; (arr || []).forEach(function (v, i) { s['p' + i] = v; }); return { name: t.abbr || t.short || 'TBD', stats: s }; };
    h += sec('By quarter', blk(AR.table(cols, [mk(A, ls.away, ls.awayTotal), mk(H, ls.home, ls.homeTotal)], { first: 'Team', narrow: true, label: 'Line score' })));
  }
  if (g.highlights && g.highlights.length) {
    var secs = g.highlights.reduce(function (a, c) { return a + (c.duration || 0); }, 0);
    h += sec('Highlights', blk(AR.row({ href: AR.to('story.html', { l: l, game: id }), tall: true, lead: '<span class="av">' + AR.ico('play') + '</span>', title: 'Watch the game in ' + g.highlights.length + ' plays', sub: Math.floor(secs / 60) + ' min ' + (secs % 60) + ' sec, in game order', chev: true })));
  }
  var L = g.leaders;
  if (L && ((L.home || []).length || (L.away || []).length)) {
    h += sec(L.basis === 'season' ? 'Season leaders' : 'Leaders', blk(AR.cmpHead(A, H) + rows((L.away || []).map(function (a, i) { var b = (L.home || [])[i] || {}; return AR.cmp(a.label, { text: a.text, name: a.player && a.player.name.short }, { text: b.text, name: b.player && b.player.name.short }, { up: 'both' }); }))));
  }
  if (g.box && g.box.available) h += sec('Box score', blk(AR.seg('box', [{ label: A.short || 'Away', value: 'away' }, { label: H.short || 'Home', value: 'home' }], 'away') + '<div id="box"></div>'), { note: 'Swipe for more' });
  else h += sec('Box score', blk(AR.note('The box score appears at tip-off.')));
  if (g.teamStats && g.teamStats.length) {
    var low = /turnover|foul/i;
    h += sec('Team stats', blk(AR.cmpHead(A, H) + rows(g.teamStats.slice(0, 12).map(function (s) {
      var a = parseFloat(s.away.value), b = parseFloat(s.home.value), up = isNaN(a) || isNaN(b) || a === b ? 'both' : ((a > b) !== low.test(s.label) ? 'a' : 'h');
      return AR.cmp(s.label, { text: s.away.text }, { text: s.home.text }, { up: s.unit === 'made-att' ? 'both' : up, keys: s.unit === 'made-att' ? null : ks, av: a, hv: b }); }))));
  }
  var inj = g.injuries || { home: [], away: [] }, n = (inj.home || []).length + (inj.away || []).length;
  h += sec('Injuries, ' + n, blk(n ? [[A, inj.away || []], [H, inj.home || []]].map(function (p) { return '<div class="sub-t">' + AR.crest(p[0]) + esc(p[0].short || 'TBD') + '</div>' + (p[1].length ? rows(injuryRows(p[1], p[0])) : AR.note('No injuries reported')); }).join('') : AR.note('No injuries reported')));
  h += AR.stamp(g) + AR.bar('today');
  app.innerHTML = h;

  function box(side, btn) {
    var b = g.box[side], el = document.getElementById('box'); if (!el || !b) return;
    var r = b.players.map(function (p) { return { name: p.player.name.short, sub: (p.starter ? 'Starter, ' : '') + (p.player.position || ''), href: playerHref(p.player), stats: p.stats, wide: p.played ? null : cap(p.reason || 'Did not play') }; });
    r.push({ name: 'Team', stats: b.totals, sum: true });
    var out = AR.table(g.box.columns, r, { label: 'Box score' }); if (btn) AR.swap(el, out); else el.innerHTML = out;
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
  var l = AR.p('l') || 'nba', id = q.get('id') || (AR.fx ? '13' : null);
  var t = id ? await AR.load(function () { return RV.team(l, id); }) : { empty: true };
  if (t.empty || !t.header) { app.innerHTML = AR.gone('Team', t); return; }
  var tm = t.header.team, f = AR.field(tm);
  AR.know((t.roster || []).map(function (p) { return p.player; }));
  recent({ kind: 'team', title: tm.name, sub: tm.leagueLabel, href: 'team.html?l=' + l + '&id=' + id, team: tm });
  var sub = [tm.leagueLabel, t.header.rank ? 'No. ' + t.header.rank : null, t.header.standingText].filter(Boolean).join(', ');
  var h = AR.ph({}) + '<div class="th"><div class="th-row">' + AR.crest(tm, '48') + AR.follow(tm.followed, tm.name, AR.fkey('team', l, id), tm) + '</div><h1 class="th-name clamp2">' + AR.words(tm.name || tm.short) + '</h1>' + (tm.gender ? '<p class="th-tag">' + esc(tm.gender) + '</p>' : '') + '<p class="th-sub clamp2">' + esc(sub) + '</p></div>';

  var g = t.live || t.next, body;
  if (g) {
    var v = AR.vs(g, tm.id, true), opp = (v.opp.rank ? 'No. ' + v.opp.rank + ' ' : '') + (v.opp.short || 'TBD'), where = [g.tv && g.tv.label, g.venue && g.venue.name, g.neutral ? 'neutral site' : null].filter(Boolean).join(', ');
    if (t.live) { var me = v.home ? g.home : g.away;
      body = '<div class="field-t">' + AR.live('Live, ' + AR.clock(g)) + '</div>' + AR.n(me.score + '-' + v.opp.score, 'plate', { roll: true }) +
        '<p class="field-l1 clamp2">' + AR.words((tm.short || tm.name) + ' ' + me.score + ', ' + (v.opp.short || 'TBD') + ' ' + v.opp.score) + '</p><p class="field-l2 q">' + esc(v.text + (where ? ', ' + where : '')) + '</p>';
    } else {
      body = '<div class="field-t">Next game</div>' + AR.n(g.start.timeTbd || !g.start.time ? 'TBD' : g.start.time, 'plate', { roll: true }) +
        '<p class="field-l1 clamp2">' + AR.words([g.start.day, (g.neutral ? 'vs ' : v.home ? 'vs ' : 'at ') + opp].filter(Boolean).join(', ')) + '</p>' + (where ? '<p class="field-l2 q">' + esc(where) + '</p>' : '');
    }
    body += '<a class="field-go" href="' + AR.gameHref(g) + '" aria-label="Open game"></a>';
  } else if (t.last) body = '<div class="field-t">Last game</div>' + AR.n(t.last.text.replace(/^[WLT]\s+/, ''), 'plate', { roll: true }) + '<p class="field-l1">' + esc((t.last.won ? 'Won ' : 'Lost ') + (t.last.game ? AR.vs(t.last.game, tm.id, true).text : '')) + '</p><p class="field-l2 q">No game scheduled</p>';
  else body = '<div class="field-t">Next game</div><p class="field-l1">No game scheduled</p>';
  h += '<div class="field" style="' + f.style + '">' + body + '</div>';

  if (t.live && t.next) h += sec('Next game', blk(AR.scoreRow(t.next, { day: true, ctx: !!tm.gender })));
  if (t.last && t.last.game) h += sec('Last game', blk(AR.scoreRow(t.last.game, { day: true, ctx: !!tm.gender })));
  var r = t.record;
  if (r) {
    /* Neutral shows only when the team has played there; Last 10 only once ten games are played; a one game streak reads "Won 1" */
    var played = (r.wins || 0) + (r.losses || 0), figs = [{ value: r.text || '0-0', label: 'Overall' }, { value: r.home || '0-0', label: 'Home' }, { value: r.road || '0-0', label: 'Road' }];
    if (r.neutral && r.neutral !== '0-0') figs.push({ value: r.neutral, label: 'Neutral' });
    var streak = t.header.streakText ? t.header.streakText.replace(/^(Won|Lost) 1 straight$/, '$1 1') : null;
    var line = [r.conference && r.conference !== '0-0' ? 'Conference ' + r.conference : null, r.last10 && played >= 10 ? 'Last 10: ' + r.last10 : null, streak].filter(Boolean).join('. ');
    h += sec('Record', blk(AR.figs(figs) + (line ? AR.note(line + '.', true) : '')));
  }
  if (t.leaders && t.leaders.length) h += sec('Leaders', blk(rows(t.leaders.map(function (x) { return AR.row({ href: playerHref(x.player), lead: AR.av(x.player, null, tm), title: x.player.name.full, sub: x.label + ' per game', value: x.value != null ? AR.num(x.value, 'avg') : x.text }); }))));
  h += sec('Injuries, ' + t.injuries.length, blk(t.injuries.length ? rows(injuryRows(t.injuries, tm)) : AR.note('No injuries reported')));
  if (t.schedule && t.schedule.length) h += sec('Schedule', blk(rows(t.schedule.map(function (s) { var gm = s.game, o = s.opponent || {};
    return AR.row({ href: AR.gameHref(gm), lead: AR.crest(o), title: (s.neutral ? 'vs ' : s.isHome ? 'vs ' : 'at ') + (o.short || 'TBD'), sub: [gm.start.day, s.neutral ? 'neutral site' : null].filter(Boolean).join(', '), end: s.result ? result(s.result.text) : '<span class="lr-word">' + esc(gm.start.timeTbd || !gm.start.time ? 'TBD' : gm.start.time) + '</span>' + (gm.tv && gm.tv.label ? '<span class="q">' + esc(gm.tv.label) + '</span>' : '') }); }))), { note: t.schedule.length + ' games' });
  if (t.roster && t.roster.length) {
    var withPts = t.roster.filter(function (p) { return p.stats && p.stats.pts != null; }).length, showPts = withPts >= t.roster.length / 2;
    h += sec('Roster', blk(rows(t.roster.map(function (p) { var has = showPts && p.stats && p.stats.pts != null;
      return AR.row({ href: playerHref(p.player), lead: AR.av(p.player, null, tm), title: p.player.name.full, sub: [p.player.jersey ? '#' + p.player.jersey : null, p.player.position, p.height, p.classYear].filter(Boolean).join(', '), subFit: [[p.player.jersey ? '#' + p.player.jersey : null, p.player.position, p.height].filter(Boolean).join(', '), [p.player.jersey ? '#' + p.player.jersey : null, p.player.position].filter(Boolean).join(', ')], value: has ? AR.num(p.stats.pts, 'avg') : null, valueNote: has ? 'PTS' : showPts ? 'No games' : null, word: p.injury ? cap(p.injury.status).replace(/-/g, ' ') : null }); })) + (t.rosterNote ? AR.note(t.rosterNote) : '')), { note: t.roster.length + ' players' });
  }
  if (t.teamStats && t.teamStats.length) h += sec('Team stats', blk(AR.figs(t.teamStats.map(function (s) { return { value: s.value != null ? AR.num(s.value, s.unit === 'plusminus' ? 'plusminus' : 'avg') : s.text, label: s.label.replace(' per game', '') }; }))), { note: 'Per game' });
  h += AR.stamp(t) + AR.bar('today');
  app.innerHTML = h;
};

/* ============================== Player ============================== */
S.player = async function (app) {
  var l = AR.p('l') || 'nba', id = q.get('id') || (AR.fx ? '3934672' : null);
  var p = id ? await AR.load(function () { return RV.player(l, id); }) : { empty: true };
  if (p.empty || !p.header) { app.innerHTML = AR.gone('Player', p); return; }
  var pl = p.header.player, tm = p.header.team || {}, f = AR.field(tm), nm = pl.name; AR.know([pl]);
  recent({ kind: 'player', title: nm.full, sub: [p.header.positionLabel, tm.short].filter(Boolean).join(', '), href: 'player.html?l=' + l + '&id=' + id, player: { photo: pl.photo, name: nm, jersey: pl.jersey }, team: tm });
  var by = {}; (p.seasonAverages && p.seasonAverages.stats || []).forEach(function (s) { by[s.key] = s; });
  var jersey = pl.jersey ? '<span class="plate-jersey" aria-hidden="true">' + esc(pl.jersey) + '</span>' : '';
  AR.shotMiss = function (img) { img.parentNode.innerHTML = jersey; };
  var shot = '<div class="plate-shot">' + (pl.photo ? '<img src="' + esc(pl.photo) + '" alt="" onerror="AR.shotMiss(this)">' : jersey) + '</div>';
  var lastName = [nm.last, nm.suffix].filter(Boolean).join(' ') || nm.full, longest = Math.max.apply(0, String(nm.full || '').split(/[\s-]+/).map(function (w) { return w.length; }));
  var h = AR.ph({ right: AR.follow(pl.followed, nm.full, AR.fkey('player', l, id)) });
  h += '<div class="field" style="' + f.style + '"><div class="plate-top' + (longest > 11 ? ' plate-top--tight' : '') + '"><div style="min-width:0"><h1 class="plate-name' + (longest > 8 ? ' is-long' : '') + '">' + (nm.first ? '<span class="cut">' + esc(nm.first) + '</span>' : '') + '<span class="clamp2">' + AR.words(lastName) + '</span></h1>' +
    '<p class="field-l2">' + esc([p.header.positionLabel, pl.jersey ? '#' + pl.jersey : null].filter(Boolean).join(', ')) + '</p><p class="field-l2 q clamp2">' + esc(tm.gender ? (tm.displayName || AR.tname(tm)) : (tm.name || '')) + '</p></div>' + shot + '</div>' +
    AR.figs(['pts', 'reb', 'ast'].map(function (k) { return { value: by[k] ? AR.num(by[k].value, 'avg') : '0.0', label: by[k] ? by[k].long : k }; }), { size: 'plate', roll: true }) + '</div>';
  h += '<p class="note" style="padding-left:var(--s1)">' + esc([(p.seasonAverages && p.seasonAverages.season ? p.seasonAverages.season + ' season, per game' : 'Per game'), by.gp ? by.gp.text + ' games' : null].filter(Boolean).join(', ')) + '</p>';
  if (p.header.injury) h += sec('Injury', blk(AR.row({ title: cap(p.header.injury.status).replace(/-/g, ' '), sub: [p.header.injury.detail, p.header.injury.returnDate && p.header.injury.returnDate.date && 'expected back ' + p.header.injury.returnDate.date].filter(Boolean).join(', ') })));

  var log = (p.gameLog && p.gameLog.rows || []).slice(0, 8).reverse();
  if (log.length) {
    var chart = AR.bars(log.map(function (r) { return { value: r.stats && r.stats.pts || 0, text: String(r.stats && r.stats.pts != null ? r.stats.pts : 0), label: r.opponent ? (r.opponent.abbr || '').slice(0, 4) : '', sub: r.result }; }), tm, { avg: by.pts ? by.pts.value : null, avgLabel: by.pts ? 'Season average, ' + AR.num(by.pts.value, 'avg') + ' points' : '', label: 'Points in the last ' + log.length + ' games' });
    var last = (p.lastGames || []).length ? AR.table(p.gameLog.columns, p.lastGames.map(function (g) { return { name: g.when.date + ' ' + (g.isHome ? 'vs ' : 'at ') + (g.opponent ? g.opponent.abbr || g.opponent.short : ''), sub: [g.result, g.score].filter(Boolean).join(' '), stats: g.stats }; }), { first: 'Game', label: 'Last games', wide: true }) : '';
    h += sec('Last ' + log.length + ' games', blk(chart + last), { note: 'Points, oldest first' });
  }
  var more = ['min', 'fgPct', 'tpPct', 'ftPct', 'stl', 'blk', 'to', 'gp'].filter(function (k) { return by[k]; });
  if (more.length) h += sec('Season averages', blk(AR.figs(more.map(function (k) { var s = by[k]; return { value: s.unit === 'num' ? AR.num(s.value, 'avg') : s.unit === 'pct' ? AR.num(s.value, 'pct') : s.text, label: s.long && s.long.length <= 9 ? s.long : s.label }; }), { wrap: true })), { note: p.seasonAverages.season });
  var c = p.career;
  if (c && c.seasons && c.seasons.length) {
    var cr = c.seasons.slice().reverse().map(function (s) { return { name: s.season, sub: s.team ? (s.team.abbr || s.team.short) : null, stats: s.perGame }; });
    if (c.overall && c.overall.perGame) cr.push({ name: 'Career', stats: c.overall.perGame, sum: true });
    h += sec('Career', blk(AR.table(c.perGameColumns, cr, { first: 'Season', label: 'Career, per game', avg: true })), { note: 'Per game' });
  }
  if (tm.id) h += sec('Team', blk(AR.row({ href: teamHref(tm), lead: AR.crest(tm, '40'), title: tm.name || tm.short, sub: tm.leagueLabel, chev: true })));
  if (p.bio && p.bio.length) h += sec('About', blk(rows(p.bio.map(function (b) { return '<div class="lr" style="min-height:48px"><span class="lr-main q s">' + esc(b.label) + '</span><span class="lr-word" style="text-align:right;max-width:66%">' + esc(b.value) + '</span></div>'; }))));
  h += AR.stamp(p) + AR.bar('today');
  app.innerHTML = h;
};

/* ============================== Search ============================== */
/* Ranking and pairing come from ONE function, AR.searchFn(text). It is RV.search: the page only draws what it returns
   (kind: pair, team, whichOne, player or none; a tile is {team, record, rank, state, live, next, last}). Nothing here
   ranks, pairs or invents a result. The query lives in the address, so Back from a result returns to the same results;
   the bottom bar links to Search with no query, so coming back by a tab starts empty. */
S.search = async function (app) {
  var t = await AR.load(function () { return RV.today({}); });
  AR.searchFn = async function (text) { return window.RV && typeof RV.search === 'function' ? await RV.search(text) : { kind: 'none', empty: true, error: { code: 'no-search' } }; };
  function isF(tm) { return AR.followed(AR.fkey('team', tm.league, tm.id), tm.followed); }
  function tile(x) {
    var tm = x.team, g = x.live || x.next, l1 = 'No game scheduled', l2 = '', rec = x.record && (x.record.text || x.record);
    if (g && g.start) { var v = AR.vs(g, tm.id, true); l1 = g.status === 'live' ? 'Live, ' + AR.clock(g) : [g.start.day, g.start.time].filter(Boolean).join(' ');
      /* fit rule for a half width tile: opponent in full, the channel only if both fit, the abbreviation if the name alone does not */
      var tv = g.tv && g.tv.label ? (g.tv.national && g.tv.national[0] || g.tv.label) : '', room = Math.floor((Math.min(430, window.innerWidth || 390) - 88) / 2 / 7.6);
      l2 = v.text; if (l2.length > room) l2 = v.short; if (tv && (l2 + ', ' + tv).length <= room) l2 += ', ' + tv; }
    else if (x.last && x.last.text) { l1 = 'Last game ' + x.last.text; }
    return AR.teamTile(tm, function () { return '<span class="tile-h"><span class="tile-w">' + esc(tm.gender || tm.leagueLabel || '') + '</span>' + (isF(tm) ? AR.ico('check') + '<span class="vh">Following</span>' : '') + '</span>' +
      '<span class="tile-h" style="justify-content:flex-start;gap:var(--s3)">' + AR.crest(tm, '40') + '<span>' + (typeof rec === 'string' ? AR.n(rec, 'row') : '<span class="n n--row">&nbsp;</span>') + '<span class="fig-l">' + (x.rank ? 'No. ' + x.rank : 'Record') + '</span></span></span><span class="tile-l"><span class="b" style="display:block">' + esc(l1) + '</span><span class="q cut" style="display:block">' + (esc(l2) || '&nbsp;') + '</span></span>'; }, teamHref(tm));
  }
  /* a school that needs a second step: one tile that says which teams it has */
  function schoolTile(s) { var list = s.teams || [], tm = (list[0] || {}).team || {}, kinds = list.map(function (y) { return y.team.gender || y.team.leagueLabel; }).filter(Boolean);
    return AR.teamTile(tm, function () { return AR.crest(tm, '40') + '<span class="tile-w clamp2">' + AR.words(s.school || tm.short || tm.name) + '</span><span class="tile-l q">' + esc(kinds.join(' and ')) + '</span>'; }, list.length > 1 ? AR.to('search.html', { q: s.school, kb: q.get('kb') || '' }) : teamHref(tm)); }
  function playerRows(list) { return rows(list.map(function (p) { var pl = p.player || {}, tm = p.team, ln = p.line || {};
    return AR.row({ href: pl.id != null ? AR.to('player.html', { l: p.league || pl.league, id: pl.id }) : null, lead: AR.av(pl, null, tm), title: (pl.name && pl.name.full) || '', sub: [pl.position, tm && (tm.displayName || tm.short)].filter(Boolean).join(', '), value: ln.pts != null ? AR.num(ln.pts, 'avg') : null, valueNote: ln.pts != null ? 'PTS' : null }); })); }
  function results(r, text) {
    var h = '', groups = (r.teams || []).filter(function (x) { return x && x.teams; }), single = (r.teams || []).filter(function (x) { return x && x.team; });
    if (r.kind === 'pair' && r.pair && r.pair.length) h += sec((r.best && r.best.school) || text, '<div class="tiles">' + r.pair.map(tile).join('') + '</div>', { note: r.pair.length > 1 ? 'Two teams' : null });
    else if (r.kind === 'team') { var one = (r.best && r.best.teams && r.best.teams[0]) || single[0]; if (one) { h += sec(one.team.displayName || one.team.name, '<div class="tiles">' + tile(one) + '</div>'); single = single.filter(function (x) { return x !== one; }); } }
    else if (r.kind === 'whichOne' && r.whichOne && r.whichOne.length) h += sec('Which one?', '<div class="tiles">' + r.whichOne.map(schoolTile).join('') + '</div>', { note: r.whichOne.length + ' matches' });
    if (r.kind === 'player' && r.players && r.players.length) h += sec(r.players.length === 1 ? 'Player' : 'Players', blk(playerRows(r.players.slice(0, 8))));
    if (single.length) h += sec('Teams', blk(rows(single.slice(0, 8).map(function (x) { var tm = x.team; return AR.row({ href: teamHref(tm), lead: AR.crest(tm, '40'), title: tm.displayName || tm.name, sub: [tm.leagueLabel, x.record && x.record.text].filter(Boolean).join(', '), chev: true }); }))));
    if (groups.length) h += sec(r.kind === 'none' ? 'Schools' : 'Other schools', blk(rows(groups.slice(0, 8).map(function (s) { var tm = s.teams[0].team; return AR.row({ href: s.teams.length > 1 ? AR.to('search.html', { q: s.school, kb: q.get('kb') || '' }) : teamHref(tm), lead: AR.crest(tm, '40'), title: s.school, sub: s.teams.map(function (y) { return y.team.gender || y.team.leagueLabel; }).filter(Boolean).join(' and '), chev: true }); })) + (r.moreTeams ? AR.note(r.moreTeams + ' more. Keep typing to narrow it down.') : '')));
    if (r.kind !== 'player' && r.players && r.players.length) h += sec('Players', blk(playerRows(r.players.slice(0, 6))));
    if (!h) h = sec('No match', blk(r.error && r.error.code !== 'not-found' && r.error.code !== 'no-search' ? AR.empty('Search did not load', 'Check the connection and try again.', '<button class="btn" onclick="location.reload()">Try again</button>') : AR.empty('Nothing found for "' + text + '"', 'Try a team or a school, such as Duke or Lakers.')));
    return h;
  }
  function zero() {
    var rc = recents(), h = '';
    if (rc.length) h += sec('Recent', blk(rows(rc.slice(0, 4).map(function (x) { return '<div class="lr"><a class="sr-go" href="' + AR.to(x.href.split('?')[0], Object.fromEntries(new URLSearchParams(x.href.split('?')[1]))) + '" aria-label="' + esc(x.title) + '"></a>' + (x.kind === 'team' ? AR.crest(x.team, '40') : AR.av(x.player, null, x.team)) + '<span class="lr-main"><span class="lr-t clamp2">' + AR.words(x.title) + '</span><span class="lr-s clamp2">' + esc((x.kind === 'team' ? 'Team, ' : 'Player, ') + x.sub) + '</span></span><button class="lr-x" data-forget="' + esc(x.href) + '" aria-label="Remove ' + esc(x.title) + '">' + AR.ico('x', 'ico--s') + '</button></div>'; }))));
    var mt = myTeams(t);
    if (mt.length) h += sec('My teams', '<div class="tiles">' + mt.map(function (m) { return AR.teamTile(m.team, function () { return AR.crest(m.team, '40') + '<span style="min-width:0"><span class="lr-t clamp2">' + AR.words(m.team.short || m.team.name) + '</span><span class="q s cut" style="display:block"' + AR.fitAttr([[m.team.gender || m.team.leagueLabel, m.record && m.record.text].filter(Boolean).join(', '), m.team.gender || m.team.leagueLabel]) + '>' + esc([m.team.gender || m.team.leagueLabel, m.record && m.record.text].filter(Boolean).join(', ')) + '</span></span>'; }, teamHref(m.team), 'door'); }).join('') + '</div>');
    h += sec('Browse', '<div class="tiles">' + [['team', 'Teams', { v: 'standings' }], ['person', 'Players', { v: 'leaders' }], ['stats', 'Leaders', { v: 'leaders' }], ['cap', 'Recruits', { v: 'recruits' }]].map(function (d) { return '<a class="tile door" href="' + AR.to('stats.html', d[2]) + '">' + AR.ico(d[0]) + esc(d[1]) + '</a>'; }).join('') + '</div>');
    return h;
  }
  var text = q.get('q') || '';
  app.innerHTML = '<div id="stitle">' + AR.bigTitle('Search') + '</div><div id="findbox">' + AR.find({ value: text }) + '</div><div id="res" style="margin-top:var(--s4)"></div>' + (q.get('kb') === '1' ? '<div class="kbd">Keyboard area, 300 px (review stand-in)</div>' : AR.bar('search'));
  var res = document.getElementById('res'), title = document.getElementById('stitle'), turn = 0, timer = null;
  async function draw(v, keep) {
    v = v.trim(); title.style.display = v ? 'none' : '';
    if (!keep) { var u = new URLSearchParams(location.search); if (v) u.set('q', v); else u.delete('q'); history.replaceState(null, '', location.pathname + (u.toString() ? '?' + u : '')); }
    if (!v) { turn++; res.innerHTML = zero(); return; }
    var mine = ++turn; res.innerHTML = AR.skTiles || ''; var r = await AR.searchFn(v); if (mine !== turn) return; res.innerHTML = results(r || { kind: 'none' }, v); AR.fit(res);
  }
  await draw(text, true);
  app.addEventListener('input', function (e) { if (e.target.id !== 'find') return; var v = e.target.value; clearTimeout(timer); timer = setTimeout(function () { draw(v); }, 120); });
  app.addEventListener('click', function (e) {
    var x = e.target.closest('[data-clear]'); if (x) { document.getElementById('find').value = ''; draw(''); x.remove(); return; }
    var f = e.target.closest('[data-forget]'); if (f) { try { sessionStorage.setItem('arena-next:recent', JSON.stringify(recents().filter(function (r) { return r.href !== f.getAttribute('data-forget'); }))); } catch (er) {} draw(''); }
  });
};

/* ============================== Unrivaled hub ============================== */
S.unrivaled = async function (app) {
  var pre = q.get('state') === 'pre';
  var u = await AR.load(function () { return RV.unrivaled(AR.fx && !pre ? { fixture: 'inseason' } : {}); });
  if (u.empty) { app.innerHTML = AR.ph({ title: 'Unrivaled' }) + blk(AR.empty('Unrivaled did not load', 'Check the connection and try again.', '<button class="btn" onclick="location.reload()">Try again</button>')) + AR.bar('stats'); return; }
  var h = AR.ph({}) + '<div class="th"><h1 class="th-name">Unrivaled</h1><p class="th-sub">' + esc((u.season ? u.season + ' season' : 'Season') + (u.inSeason ? '' : ', starts soon')) + ', three on three</p></div>';
  var nn = u.hub && u.hub.nextNight;
  var allZero = (u.standings || []).every(function (r) { return !r.wins && !r.losses; }), preseason = u.preseason != null ? !!u.preseason : (!u.inSeason || allZero);
  var nights = (u.hub && u.hub.nextNights) || [];
  if (nights.length) nn = { day: nights[0].day, venues: nights.map(function (x) { return { name: [x.name, x.arena].filter(Boolean).join(', '), city: x.city, games: x.games || [] }; }) };
  var first = (nn && nn.day) || ((u.games || [])[0] || {}).start, opens = first && (first.date || first.day);
  if (nn && nn.day) {
    /* games are grouped by the venue the model gives, never assumed to share one */
    var groups = [], byKey = {};
    (nn.venues || []).forEach(function (v) { groups.push({ label: [v.name, v.city || v.arena].filter(Boolean).join(', '), games: v.games || [] }); });
    if (!groups.length) (nn.games || []).forEach(function (g) { var label = [g.note, g.venue && g.venue.name, g.venue && g.venue.city].filter(Boolean).filter(function (x, i, a) { return a.indexOf(x) === i; }).join(', ') || [nn.name, nn.arena].filter(Boolean).join(', '); if (!byKey[label]) groups.push(byKey[label] = { label: label, games: [] }); byKey[label].games.push(g); });
    var n = groups.reduce(function (a, g) { return a + g.games.length; }, 0);
    /* the hero shows the first listed tip time; TBD only when no game has a time */
    var firstIso = nn.day.iso; if (!firstIso) groups.forEach(function (gr) { gr.games.forEach(function (g) { if (!firstIso && g.start && g.start.iso && !g.start.timeTbd) firstIso = g.start.iso; }); });
    var one = AR.when(firstIso), heroDay = one ? one.day : (nn.day.day || ''); if (one) opens = one.date;
    var tip = one && !nn.day.timeTbd ? one.time : nn.day.time && !nn.day.timeTbd ? nn.day.time : null; if (!tip) groups.forEach(function (gr) { gr.games.forEach(function (g) { if (!tip && g.start && g.start.time && !g.start.timeTbd) tip = g.start.time; }); });
    h += sec(preseason ? 'Opening night' : 'Next night', blk('<div class="sr-top">' + AR.n(tip || 'TBD', 'plate', { roll: true }) + '<span class="q" style="text-align:right">' + esc(heroDay) + '<br>' + esc(groups.length === 1 ? groups[0].label : groups.length + ' arenas') + '</span></div>', 'board') + '<div style="height:var(--s2)"></div>' +
      blk(groups.map(function (gr) { return (groups.length > 1 ? '<div class="sub-t">' + esc(gr.label) + '</div>' : '') + rows(gr.games.map(function (g) { return AR.scoreRow(g, { link: false, meta: false }); })); }).join('')), { note: n + ' games' });
  }
  if (u.hub && u.hub.recent && u.hub.recent.length) h += sec('Latest results', blk(rows(u.hub.recent.map(function (g) { return AR.scoreRow(g, { day: true, link: false, meta: false }); }))));
  if (preseason) h += sec('Standings', blk(AR.empty(opens ? 'Season starts ' + opens : 'The season has not started', 'Standings appear after the first night.')));
  else if (u.standings && u.standings.length) {
    var cols = [{ key: 'pts', label: 'W', long: 'Wins', unit: 'count' }, { key: 'l', label: 'L', unit: 'count' }, { key: 'gb', label: 'GB', unit: 'count' }, { key: 'pf', label: 'PF', unit: 'num' }, { key: 'pa', label: 'PA', unit: 'num' }, { key: 'strk', label: 'STRK', unit: 'count' }];
    h += sec('Standings', blk(AR.table(cols, u.standings.map(function (r) { return { key: (function (k) { return { color: k.color, hollow: !k.color }; })(AR.key(r.team)), name: r.position + '  ' + r.team.name, stats: { pts: r.wins, l: r.losses, gb: r.gamesBehind == null ? '-' : String(r.gamesBehind), pf: r.pointsFor, pa: r.pointsAgainst, strk: r.streak && r.streak.text ? r.streak.text : r.streak } }; }), { first: 'Club', label: 'Standings' })));
  }
  var L = u.leaders;
  if (L && L.groups && L.groups.length) h += sec('Leaders', blk(AR.seg('ulead', L.groups.map(function (g, i) { return { label: g.label, value: i }; }).slice(0, 4), 0) + '<div id="ulead"></div>'), { note: L.basis || null });
  if (u.clubs && u.clubs.length) h += sec('Clubs', '<div class="tiles">' + u.clubs.map(function (c) { var rec = c.record && c.record.text ? c.record.text : (typeof c.record === 'string' ? c.record : null);
    AR.onField = true; var cr = AR.crest(c.team, '40'); AR.onField = false;
    return '<div class="tile tile--team" style="' + AR.field(c.team).style + '"><span class="tile-h">' + cr + (rec ? AR.n(rec, 'row') : '') + '</span><span class="tile-w cut">' + esc(c.team.name) + '</span><span class="tile-l q clamp2">' + esc((c.players || []).slice(0, 3).map(function (p) { return p.name.last; }).join(', ')) + '</span></div>'; }).join('') + '</div>', { note: u.clubs.length + ' clubs' });
  if (u.note) h += '<p class="note" style="margin-top:var(--s3)">' + esc(u.note) + '</p>';
  h += AR.stamp(u) + AR.bar('stats');
  app.innerHTML = h;
  function lead(i, anim) { var g = L.groups[i], el = document.getElementById('ulead'); if (!el || !g) return;
    var out = rows(g.rows.slice(0, 5).map(function (r) { return AR.row({ rank: r.rank, lead: AR.av(r.player, null, r.team), title: r.player.name.full, sub: r.team ? r.team.name : '', value: r.value != null ? AR.num(r.value, 'avg') : r.text }); })); if (anim) AR.swap(el, out); else el.innerHTML = out; }
  if (L && L.groups && L.groups.length) { lead(0); AR.on.ulead = function (v) { lead(+v, true); }; }
};

/* ============================== Stats: leaders, standings, recruits ============================== */
S.stats = async function (app) {
  var view = q.get('v') || 'leaders', l = AR.p('l') || 'nba', stat = q.get('stat') || 'pts', gender = q.get('g') || 'boys', leagues = [['nba', 'NBA'], ['wnba', 'WNBA'], ['ncaam', 'Men'], ['ncaaw', 'Women']];
  app.innerHTML = AR.bigTitle('Stats') + AR.seg('view', [{ label: 'Leaders', value: 'leaders' }, { label: 'Standings', value: 'standings' }, { label: 'Recruits', value: 'recruits' }], view) + '<div id="ctl" style="margin-top:var(--s2)"></div><div id="lead"></div>' + AR.bar('stats');
  var el = document.getElementById('lead'), ctl = document.getElementById('ctl');
  function controls() { ctl.innerHTML = view === 'recruits' ? AR.seg('gender', [{ label: 'Boys', value: 'boys' }, { label: 'Girls', value: 'girls' }], gender) : AR.seg('lg', leagues.map(function (x) { return { label: x[1], value: x[0] }; }), l); }
  async function draw(anim) {
    var h = '';
    if (view === 'leaders') {
      var m = await AR.load(function () { return RV.leaders(l, { stat: stat, limit: 10 }); });
      if (m.empty || !m.rows.length) h = sec('Leaders', blk(AR.empty('No leaders yet', 'They appear once the season has games.')));
      else {
        var top = m.rows[0], f = AR.field(top.team || {}), pick = (m.stats || []).filter(function (s) { return ['pts', 'reb', 'ast', 'stl', 'blk'].indexOf(s.key) >= 0; });
        h = '<div style="margin-top:var(--s2)">' + AR.seg('stat', pick.map(function (s) { return { label: s.label, value: s.key }; }), m.stat.key) + '</div>';
        h += sec(m.stat.long + (m.stat.unit === 'pct' ? '' : ' per game'), '<div class="field" style="' + f.style + '"><a class="field-go" href="' + playerHref(top.player) + '" aria-label="' + esc(top.player.name.full) + '"></a><div class="field-t">No. 1</div>' + AR.n(top.text, 'plate', { roll: true }) + '<p class="field-l1 clamp2">' + AR.words(top.player.name.full) + '</p><p class="field-l2 q">' + esc([(top.team ? top.team.name || top.team.short : null), top.games ? top.games + ' games' : null].filter(Boolean).join(', ')) + '</p></div>', { note: [m.label, m.season].filter(Boolean).join(', ') });
        h += '<div class="blk" style="margin-top:var(--s2)">' + rows(m.rows.slice(1).map(function (r) { return leaderRow(r); })) + '</div>';
        if (m.qualifier && m.qualifier.text) h += '<p class="note">' + esc(m.qualifier.text) + '</p>';
        h += AR.stamp(m);
      }
    } else if (view === 'standings') {
      var s = await AR.load(function () { return RV.standings(l); });
      if (s.empty || !(s.groups || []).length) h = sec('Standings', blk(AR.empty('No standings yet', 'They appear once the season has games.')));
      else {
        var cols = [{ key: 'pts', label: 'W', long: 'Wins', unit: 'count' }, { key: 'l', label: 'L', unit: 'count' }, { key: 'pct', label: 'PCT', unit: 'count' }, { key: 'gb', label: 'GB', unit: 'count' }, { key: 'home', label: 'HOME', unit: 'count' }, { key: 'road', label: 'ROAD', unit: 'count' }, { key: 'strk', label: 'STRK', unit: 'count' }];
        h = s.groups.map(function (g) { return sec(g.name, blk(AR.table(cols, g.rows.map(function (r) { return { key: (function (k) { return { color: k.color, hollow: !k.color }; })(AR.key(r.team)), name: (r.position != null ? r.position + '  ' : '') + (r.team.short || r.team.name), href: teamHref(r.team), stats: { pts: r.wins, l: r.losses, pct: r.pct && r.pct.text, gb: r.gamesBehind, home: r.home, road: r.road, strk: r.streak && r.streak.text } }; }), { first: 'Team', label: g.name + ' standings' }))); }).join('') + AR.stamp(s);
      }
    } else {
      var rc = await AR.load(function () { return RV.recruits({ gender: gender }); });
      h = rc.empty || !(rc.rows || []).length ? sec('Recruits', blk(AR.empty('No recruits listed', 'Try the other list.'))) :
        sec(rc.genderLabel + ', class of ' + rc.cls, blk(rows(rc.rows.slice(0, 25).map(function (r) { return AR.row({ rank: r.rank, lead: AR.av({ photo: r.photo, name: r.name }, null, r.committedTo && r.committedTo.team), title: r.name.full, sub: [r.position, r.height, r.school].filter(Boolean).join(', '), subFit: [[r.position, r.school].filter(Boolean).join(', '), r.school], extra: '<span class="lr-s cut' + (r.committed ? ' b' : '') + '" style="display:block' + (r.committed ? ';color:var(--ink)' : '') + '"' + (r.committed && r.committedTo ? AR.fitAttr(['Committed to ' + r.committedTo.name, 'Committed to ' + ((r.committedTo.team && (r.committedTo.team.short || r.committedTo.team.abbr)) || r.committedTo.name.split(' ')[0])]) : '') + '>' + esc(r.committed && r.committedTo ? 'Committed to ' + r.committedTo.name : 'Uncommitted') + '</span>' }); }))), { note: 'High school' }) + AR.stamp(rc);
    }
    if (view !== 'recruits') h += sec('More', blk(rows([AR.row({ href: AR.to('unrivaled.html'), title: 'Unrivaled', sub: 'Three on three, hub', chev: true })])));
    if (anim) AR.swap(el, h); else el.innerHTML = h;
  }
  AR.on.view = function (v) { view = v; controls(); draw(true); }; AR.on.lg = function (v) { l = v; draw(true); }; AR.on.stat = function (v) { stat = v; draw(true); }; AR.on.gender = function (v) { gender = v; draw(true); };
  controls(); await draw();
};

/* ============================== Watch ============================== */
S.watch = async function (app) {
  var st = await AR.load(function () { return RV.stories(); }), t = await RV.today({});
  var h = AR.bigTitle('Watch', 'Video only'), top = '';
  var subs = st.subjects || [];
  h += '<!--top-->' + sec('Highlights', blk(subs.length ? '<div class="stories">' + subs.map(function (s) { return AR.story(s, AR.to('story.html', { s: s.key })); }).join('') + '</div>' : AR.empty('No new video', 'Highlights from your teams appear here after their games.')), { note: subs.length ? 'Your teams and players' : null });
  var seen = {}, missed = [];
  t.myTeams.forEach(function (m) { if (m.last && m.last.hasHighlights && m.last.game && !seen[m.last.game.id]) { seen[m.last.game.id] = 1; missed.push(m.last.game); } });
  [].concat.apply([], t.leagues.map(function (l) { return l.games; })).forEach(function (g) { if (g.status === 'final' && g.hasHighlights && !seen[g.id]) { seen[g.id] = 1; missed.push(g); } });
  if (missed.length) { var first = missed.shift(), reel = await RV.gameReel(first.league, first.id), n = (reel.clips || []).length;
    top = AR.panel(first, { size: 'plate', venue: false, link: false }) + '<div style="height:var(--s2)"></div>' + blk(AR.row({ href: AR.to('story.html', { l: first.league, game: first.id }), tall: true, lead: '<span class="av">' + AR.ico('play') + '</span>', title: n ? 'Watch the game in ' + n + ' plays' : 'Watch the highlights', sub: [first.start && first.start.day, 'in game order'].filter(Boolean).join(', '), chev: true })); }
  if (missed.length) h += sec('More games you missed', blk(rows(missed.map(function (g) { return AR.scoreRow(g, { day: true }); }))), { note: 'One reel a game' });
  var clips = []; subs.forEach(function (s) { (s.clips || []).slice(0, 2).forEach(function (c, i) { clips.push({ s: s, c: c, i: i }); }); });
  if (clips.length) h += sec('Latest clips', blk(rows(clips.slice(0, 8).map(function (x) { return AR.row({ href: AR.to('story.html', { s: x.s.key, i: x.i }), lead: '<span class="av"' + (x.s.color ? ' style="--k:' + esc(AR.key({ color: x.s.color }).color || '') + '"' : '') + '>' + AR.ico('play') + '</span>', full: true, title: x.c.title || 'Highlight', sub: [x.s.kind === 'team' && x.s.team ? AR.tname(x.s.team) : x.s.team && x.s.kind === 'player' ? (x.s.short || x.s.name) : (x.s.short || x.s.name), x.c.duration ? x.c.duration + ' sec' : null].filter(Boolean).join(', ') }); }))));
  app.innerHTML = h.replace('<!--top-->', top) + AR.stamp(st) + AR.bar('watch');
};

/* ============================== Story viewer ============================== */
S.story = async function (app) {
  var clips = [], who = { name: 'Highlights', sub: '', lead: '' }, key = q.get('s');
  if (q.get('game')) {
    var r = await AR.load(function () { return RV.gameReel(AR.p('l') || 'nba', q.get('game')); });
    clips = r.clips || []; var g = r.game;
    who = { name: g && g.away && g.home ? (g.away.short || 'TBD') + ' at ' + (g.home.short || 'TBD') : 'Game highlights', sub: g && g.start ? [g.statusText, g.start.day].filter(Boolean).join(', ') : '', lead: g && g.home ? AR.crest(g.home, '40') : '' };
  } else {
    var st = await AR.load(function () { return RV.stories(); }), s = (st.subjects || []).filter(function (x) { return x.key === key; })[0] || (st.subjects || [])[0];
    if (s) { var team = s.team || { logo: s.kind === 'team' ? s.image : null, color: s.color, short: s.short }; clips = s.clips || []; who = { name: s.short || s.name, sub: s.newestAt ? s.newestAt.day : '', lead: s.kind === 'player' ? AR.av({ photo: s.image, name: { initials: (s.name || '').charAt(0) } }, null, team) : AR.crest(team, '40') }; }
  }
  var btn = function (act, ico, word) { return '<button class="sv-btn" ' + act + ' aria-label="' + word + '">' + AR.ico(ico) + '<span>' + word + '</span></button>'; };
  if (!clips.length) { app.innerHTML = '<div class="sv"><div class="sv-top"><div class="sv-who"><span class="lr-main"></span>' + btn('data-close', 'x', 'Close') + '</div></div><div class="sv-stage"><div class="sv-ph"><p class="sv-cap">No video yet</p><p>Highlights appear here after a game.</p></div></div></div>'; app.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) goBack(); }); return; }
  var i = Math.max(0, Math.min(clips.length - 1, +(q.get('i') || 0))), paused = q.get('paused') === '1', muted = true, held = false;
  function setPause(on) { paused = on; var sv = app.querySelector('.sv'), v = app.querySelector('video'), b = app.querySelector('[data-act="pause"]'); if (sv) sv.classList.toggle('is-paused', on);
    if (b) { b.innerHTML = AR.ico(on ? 'play' : 'pause') + '<span>' + (on ? 'Play' : 'Pause') + '</span>'; b.setAttribute('aria-label', on ? 'Play' : 'Pause'); } if (v) { if (on) v.pause(); else { var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); } } }
  function draw() {
    var c = clips[i], capt = c.caption && c.caption.text ? c.caption.text : null;
    app.innerHTML = '<div class="sv' + (paused ? ' is-paused' : '') + '">' +
      '<div class="sv-stage"><video playsinline muted preload="metadata" ' + (c.poster ? 'poster="' + esc(c.poster) + '"' : '') + ' src="' + esc(c.mp4 || '') + '"></video></div>' +
      '<div class="sv-tap"><button aria-label="Previous clip" data-step="-1"></button><button aria-label="Next clip" data-step="1"></button></div>' +
      '<div class="sv-top"><div class="sv-prog">' + clips.map(function (x, k) { return '<i class="' + (k < i ? 'is-done' : k === i ? 'is-on' : '') + '"' + (k === i ? ' style="--dur:' + Math.max(4, c.duration || 8) + 's"' : '') + '><b></b></i>'; }).join('') + '</div>' +
      '<div class="sv-who">' + who.lead + '<span class="lr-main"><span class="lr-t cut" style="display:block">' + esc(who.name) + '</span><span class="lr-s q cut" style="display:block">' + esc((i + 1) + ' of ' + clips.length + (who.sub ? ', ' + who.sub : '')) + '</span></span>' +
      btn('data-act="pause"', paused ? 'play' : 'pause', paused ? 'Play' : 'Pause') + btn('data-act="sound"', muted ? 'mute' : 'sound', 'Sound') + btn('data-close', 'x', 'Close') + '</div></div>' +
      '<div class="sv-bot"><p class="sv-cap clamp2">' + esc(c.title || 'Highlight') + '</p>' + (capt ? '<p class="q s">' + esc(capt) + '</p>' : '') + (c.gameId ? AR.btn('Open game', AR.to('game.html', { l: c.league, id: c.gameId }), 'btn--wide') : '') + '</div></div>';
    var v = app.querySelector('video'), stage = app.querySelector('.sv-stage');
    v.muted = muted; v.addEventListener('error', function () { stage.innerHTML = '<div class="sv-ph">' + AR.ico('watch') + '<p class="sv-cap">Video plays here</p><p>The clip could not be reached from this network.</p></div>'; });
    if (!paused) { var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); }
    var bar = app.querySelector('.sv-prog .is-on b'); if (bar) bar.addEventListener('animationend', function () { step(1); });
  }
  function step(d) { var n = i + d; if (n < 0) n = 0; if (n >= clips.length) { goBack(); return; } i = n; draw(); }
  app.addEventListener('click', function (e) {
    if (e.target.closest('[data-close]')) return goBack();
    var a = e.target.closest('[data-act],[data-step]'); if (!a) return;
    if (a.hasAttribute('data-step')) { if (held) { held = false; return; } return step(+a.getAttribute('data-step')); }
    if (a.getAttribute('data-act') === 'pause') setPause(!paused);
    else { muted = !muted; var v = app.querySelector('video'); if (v) v.muted = muted; a.innerHTML = AR.ico(muted ? 'mute' : 'sound') + '<span>Sound</span>'; a.setAttribute('aria-label', muted ? 'Turn sound on' : 'Turn sound off'); }
  });
  /* press and hold pauses, letting go plays again; swipe down closes. Each also has a visible button. */
  var y0 = null, timer = null, wasPaused = false;
  app.addEventListener('pointerdown', function (e) { if (!e.target.closest('.sv-tap')) return; y0 = e.clientY; wasPaused = paused; timer = setTimeout(function () { held = true; setPause(true); }, 220); });
  function up(e) { clearTimeout(timer); if (held && !wasPaused) setPause(false); if (y0 != null && e.clientY - y0 > 90) { held = false; goBack(); } y0 = null; if (held) setTimeout(function () { held = false; }, 50); }
  app.addEventListener('pointerup', up); app.addEventListener('pointercancel', up);
  draw();
};
})();

/* ============================== Hub (review only) ============================== */
(function () {
'use strict';
var AR = window.AR, S = AR.screens;
S.hub = async function (app) {
  var data = AR.q.get('fx') === '1' ? 'fx' : 'live', theme = AR.q.get('theme') || 'phone';
  var groups = [
    ['Today', [['Today, a game night with a live game', 'today.html', {}], ['Today, a new user who follows nothing', 'today.html', { state: 'new' }], ['Today, nothing followed and no games', 'today.html', { state: 'quiet' }]]],
    ['Game', [['Final', 'game.html', { state: 'final' }], ['Live', 'game.html', { state: 'live' }], ['Before the game', 'game.html', { state: 'pre' }]]],
    ['Team', [['Lakers, live tonight', 'team.html', { l: 'nba', id: '13' }], ['Duke men, plays tonight', 'team.html', { l: 'ncaam', id: '150' }], ['Mercyhurst, no logo, colour or photos', 'team.html', { l: 'ncaam', id: '2385' }]]],
    ['Player', [['Jalen Brunson, with a photo', 'player.html', { l: 'nba', id: '3934672' }], ['Kiyoko Proctor, no photo', 'player.html', { l: 'ncaaw', id: '5315599' }], ['Shai Gilgeous-Alexander, a long name', 'player.html', { l: 'nba', id: '4278073' }], ['Michael Porter Jr., injured', 'player.html', { l: 'nba', id: '4278104' }]]],
    ['Search', [['Before typing', 'search.html', {}], ['"South Carolina", keyboard up', 'search.html', { q: 'South Carolina', kb: 1 }], ['"Wildcats", which one?', 'search.html', { q: 'Wildcats', kb: 1 }], ['"Carolina", a school and others', 'search.html', { q: 'Carolina', kb: 1 }], ['"Luka Doncic", a player', 'search.html', { q: 'Luka Doncic' }], ['"zzqx", nothing found', 'search.html', { q: 'zzqx' }]]],
    ['More', [['Unrivaled hub, in season', 'unrivaled.html', {}], ['Unrivaled hub, before the season', 'unrivaled.html', { state: 'pre' }], ['Stats, leaders', 'stats.html', {}], ['Stats, standings', 'stats.html', { v: 'standings' }], ['Stats, recruits', 'stats.html', { v: 'recruits' }], ['Watch', 'watch.html', {}], ['My teams', 'mine.html', {}], ['Today, long slate and unusual games', 'today.html', { state: 'edge' }], ['Story viewer', 'story.html', { s: 'nba:t13' }], ['Game reel in the viewer', 'story.html', { l: 'nba', game: '401909952' }], ['Kit: every token and component', 'kit.html', {}]]]
  ];
  function href(page, p) { var u = new URLSearchParams(p); if (data === 'fx') u.set('fx', '1'); if (theme !== 'phone') u.set('theme', theme); var s = u.toString(); return page + (s ? '?' + s : ''); }
  function draw() {
    app.innerHTML = AR.bigTitle('RIVL Arena', 'The number is the hero') +
      AR.sec('Review switches', AR.seg('data', [{ label: 'Live data', value: 'live' }, { label: 'Sample data', value: 'fx' }], data) + '<div style="height:var(--s2)"></div>' + AR.seg('theme', [{ label: 'Follow phone', value: 'phone' }, { label: 'Light', value: 'light' }, { label: 'Dark', value: 'dark' }], theme)) +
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
  var t = await AR.load(function () { return RV.today({}); }), g = await RV.game('nba', '401909952'), st = await RV.stories(), tm = await RV.team('ncaam', '150'), ld = await RV.leaders('nba', { limit: 3 }), pl = await RV.player('nba', '3934672');
  var all = [].concat.apply([], t.leagues.map(function (l) { return l.games; }));
  var edge = AR.edgeStates ? AR.edgeStates(t, true) : [];
  var live = all.filter(function (x) { return x.status === 'live'; })[0], pre = all.filter(function (x) { return x.status === 'pre' && x.note; })[0], fin = all.filter(function (x) { return x.status === 'final'; })[0];
  var sample = [t.myTeams[0].team, t.myTeams[3].team, t.myTeams[1].team, t.leagues[0].games[3].home, t.leagues[2].games[0].away];
  app.className = ''; app.style.padding = '0';
  app.innerHTML = '<div class="kit-2"><section data-theme="light" id="k-light"></section><section data-theme="dark" id="k-dark"></section></div>';
  ['light', 'dark'].forEach(function (th) {
    var el = document.getElementById('k-' + th); AR.scope = el; AR.chartWidth = Math.max(200, el.clientWidth - 66);
    var tk = function (n) { return AR.tok(n, el); }, C = AR.color.contrast;
    var h = AR.bigTitle('Arena kit', th === 'light' ? 'Light' : 'Dark', th === 'light' ? '<button class="iconbtn" data-theme-toggle aria-label="Switch theme">' + AR.ico('gear') + '</button>' : '');
    h += sec('Neutral palette', blk('<div class="pad">' + ['ground', 'block', 'inset', 'ink', 'ink2', 'line', 'edge', 'live', 'board'].map(function (n) { return '<div class="sw"><i style="background:var(--' + n + ')"></i><span class="b">' + n + '</span><span class="q">' + tk('--' + n) + '</span></div>'; }).join('') + '</div>' +
      AR.note('Block on ground ' + C(tk('--block'), tk('--ground')).toFixed(2) + ' to 1. Block edge on ground ' + C(tk('--edge'), tk('--ground')).toFixed(2) + ', on block ' + C(tk('--edge'), tk('--block')).toFixed(2) + '. Board on ground ' + C(tk('--board'), tk('--ground')).toFixed(2) + '. Text ' + C(tk('--ink'), tk('--block')).toFixed(1) + ', quiet text ' + C(tk('--ink2'), tk('--block')).toFixed(1) + ' on block and ' + C(tk('--ink2'), tk('--ground')).toFixed(1) + ' on ground. Live ' + C(tk('--live'), tk('--block')).toFixed(1) + '.', true)));
    h += sec('Text, 7 sizes and 3 weights', blk('<div class="pad" style="display:grid;gap:var(--s2)">' + [['xl', 34, 'Large title', 'x'], ['l', 28, 'Team name', 'x'], ['h', 22, 'Section title', 'x'], ['b', 17, 'Row text, semibold', 's'], ['b', 17, 'Row text, regular', 'r'], ['s', 15, 'Secondary', 'r'], ['f', 13, 'Footnote', 'r'], ['c', 12, 'PTS REB AST, column labels only', 's']].map(function (x) { return '<div style="font-size:var(--t-' + x[0] + ');font-weight:var(--w-' + x[3] + ');line-height:1.2">' + x[2] + ' <span class="q f" style="font-weight:var(--w-r)">' + x[1] + '</span></div>'; }).join('') + '</div>'));
    h += sec('Numerals, 4 sizes', blk('<div class="pad" style="display:grid;gap:var(--s3)">' + [['hero', 72, '124'], ['plate', 44, '25.3'], ['row', 28, '83'], ['cell', 20, '36.3']].map(function (x) { return '<div style="display:flex;align-items:baseline;gap:var(--s3)">' + AR.n(x[2], x[0], { roll: x[0] === 'hero', id: x[0] === 'hero' ? 'kroll-' + th : null }) + '<span class="q f">' + x[0] + ', ' + x[1] + '</span></div>'; }).join('') + '<button class="btn btn--quiet" data-kroll="' + th + '">Score a basket (number roll)</button></div>'));
    h += sec('Spacing, radius, motion', blk('<div class="pad" style="display:grid;gap:var(--s3)"><div style="display:flex;align-items:flex-end;gap:var(--s2)">' + [4, 8, 12, 16, 24, 32, 48].map(function (v, i) { return '<div style="text-align:center" class="f q"><div style="width:' + v + 'px;height:' + v + 'px;background:var(--ink)"></div>' + v + '</div>'; }).join('') + '</div><div style="display:flex;gap:var(--s3)">' + [4, 8, 12].map(function (v, i) { return '<div class="f q" style="width:64px;height:48px;border:2px solid var(--ink);border-radius:var(--r' + (i + 1) + ');display:grid;place-items:center">' + v + '</div>'; }).join('') + '</div><p class="s q">Two easings: out (.16, 1, .3, 1) and in (.7, 0, .84, 0). Three durations: 90, 180 and 300 ms. The set: digit roll, live pulse, press, section rise on first paint, segment swap, field wipe, chart draw. All of it stops under Reduce Motion.</p></div>'));
    h += sec('Search field', AR.find({ link: '#' }));
    h += sec('The loud panel, a followed team plays', AR.panel(live, { size: 'plate', link: false }), { note: 'That team\'s colour' });
    var other = all.filter(function (x) { return x.status === 'final' && !x.followed; })[0] || fin;
    h += sec('The loud panel, no followed team', AR.panel(other, { size: 'plate', link: false }), { note: 'The home team\'s colour' });
    h += sec('The board', blk(AR.scoreRow(other, { size: 'plate', link: false, board: true }), 'board'), { note: 'Both followed, or no usable colour' });
    h += sec('Score row', blk(rows([live, pre, fin].filter(Boolean).map(function (x) { return AR.scoreRow(x, { link: false }); }))), { note: 'Live, before, final' });
    if (edge.length) h += sec('Score row, other states', blk(rows(edge.map(function (x) { return AR.scoreRow(x, { link: false }); }))), { note: 'Halftime, postponed, team to be decided, long names' });
    h += sec('Score row at hero size', AR.panel(g.header, { size: 'hero', link: false }));
    h += sec('Game flow', blk(AR.flow(g)), { note: 'Chart one of two' });
    h += sec('Last games', blk(AR.bars(pl.gameLog.rows.slice(0, 8).reverse().map(function (r) { return { value: r.stats.pts, text: String(r.stats.pts), label: r.opponent.abbr, sub: r.result }; }), pl.header.team, { avg: 25.3, avgLabel: 'Season average, 25.3 points' })), { note: 'Chart two of two' });
    h += sec('Team colour field', sample.map(function (team) { var f = AR.field(team); return '<div class="field" style="' + f.style + ';margin-bottom:var(--s2)"><div class="field-t">' + esc(team.name) + '</div>' + AR.n('8:00 PM', 'plate') + '<p class="field-l2 q">Raw ' + esc(team.color || 'none') + ', ' + f.how + '. Ink ' + f.ratio.toFixed(1) + ' to 1, quiet ' + AR.color.contrast(f.quiet, f.bg).toFixed(1) + ', field on ground ' + f.edge.toFixed(2) + '.</p></div>'; }).join(''), { note: 'One per screen, single team only' });
    h += sec('Figures', blk(AR.figs([{ value: '8-1', label: 'Overall' }, { value: '5-0', label: 'Home' }, { value: '1-1', label: 'Road' }, { value: '2-0', label: 'Neutral' }])));
    h += sec('Segmented control', AR.seg('k' + th, [{ label: 'Yesterday' }, { label: 'Today' }, { label: 'Tomorrow' }], 'Today') + '<div style="height:var(--s2)"></div>' + blk(AR.seg('k2' + th, [{ label: 'NBA' }, { label: 'WNBA' }, { label: 'Men' }, { label: 'Women' }], 'NBA')));
    h += sec('Buttons and follow mark', blk('<div class="pad" style="display:flex;flex-wrap:wrap;gap:var(--s3);align-items:center">' + AR.btn('Open game', '#') + AR.btn('Try again', '#', 'btn--quiet') + AR.follow(false, '') + AR.follow(true, '') + AR.watch('#', 'Watch') + '<button class="iconbtn" aria-label="Back">' + AR.ico('back') + '</button></div>'));
    h += sec('Crest, avatar, colour key', blk('<div class="pad" style="display:flex;flex-wrap:wrap;gap:var(--s3);align-items:center">' + sample.map(function (x) { return AR.crest(x, '40'); }).join('') + sample.slice(0, 3).map(function (x) { return AR.crest(x); }).join('') + AR.av({ name: { initials: 'KP' }, jersey: '12' }, null, sample[0]) + AR.av({ name: { initials: 'JB' } }, null, sample[3]) + AR.av({ name: { initials: 'JB' } }) + AR.av({ name: { initials: 'LD' } }, '64', sample[0]) + '</div>' + AR.note('With no logo the crest is a solid chip in the team colour. The avatar disc is the team colour, or ink when no team is known, never grey. With no photo it shows the jersey number, then initials. Initials never sit behind a face.', true)));
    h += sec('List rows', blk(rows(ld.rows.map(function (r) { return AR.row({ rank: r.rank, lead: AR.av(r.player, null, r.team), title: r.player.name.full, sub: (r.team ? r.team.short + ', ' : '') + r.games + ' games', value: AR.num(r.value, 'avg'), valueNote: 'PTS' }); })) + AR.foot('All NBA leaders', '#')));
    h += sec('Story circles', blk('<div class="stories">' + st.subjects.slice(0, 4).map(function (s, i) { var c = Object.assign({}, s, { unseen: i < 2 }); return AR.story(c, '#'); }).join('') + '</div>'), { note: 'New, then watched' });
    h += sec('Stat table', blk(AR.table(g.box.columns, g.box.away.players.slice(0, 3).map(function (p) { return { name: p.player.name.short, sub: p.player.position, stats: p.stats }; }).concat([{ name: 'Team', stats: g.box.away.totals, sum: true }]))), { note: 'Name and PTS stay put' });
    h += sec('Two sides, one stat', blk(AR.cmpHead(g.header.away, g.header.home) + rows(g.teamStats.slice(1, 4).map(function (s) { return AR.cmp(s.label, { text: s.away.text }, { text: s.home.text }, { up: s.away.value > s.home.value ? 'a' : 'h', keys: s.unit === 'made-att' ? null : AR.keys(g.header.away, g.header.home), av: parseFloat(s.away.value), hv: parseFloat(s.home.value) }); }))));
    h += sec('Sheet', blk('<div class="pad"><button class="btn btn--quiet" data-ksheet>Open a sheet</button></div>'));
    h += sec('Tiles', '<div class="tiles"><a class="tile door" href="#">' + AR.ico('team') + 'Teams</a><a class="tile door" href="#">' + AR.ico('person') + 'Players</a></div>');
    h += sec('Loading', '<div class="blk rows">' + AR.sk('list').split('<div class="blk rows">')[1].split('</section>')[0]);
    h += sec('Empty state', blk(AR.empty('No games today', 'Follow a team to see its next game here.', AR.btn('Find a team', '#'))));
    h += sec('Bottom bar', '<div class="blk">' + AR.bar('today') + '</div>');
    el.innerHTML = h;
  });
  AR.scope = null; AR.chartWidth = null;
  var sc = { light: 124, dark: 124 };
  app.addEventListener('click', function (e) { if (e.target.closest('[data-ksheet]')) { AR.sheet('Pick a date', blk(rows([AR.row({ title: 'Yesterday', chev: true }), AR.row({ title: 'Today', chev: true }), AR.row({ title: 'Tomorrow', chev: true })]))); return; }
    var b = e.target.closest('[data-kroll]'); if (!b) return; var th = b.getAttribute('data-kroll'); sc[th] += 2 + (Math.random() > .6 ? 1 : 0); AR.roll(document.getElementById('kroll-' + th), sc[th]); });
};
})();
