/* RIVL Deck: the screens. Each one asks RV for a model and assembles components from components.js.
   Nothing here draws its own element styles, and no number is written by hand: every value comes from RV. */
(function (root) {
'use strict';
const DK = root.DK, RV = root.RV, { h, add, has, href, link, icon, crest, avatar, live, button, follow, follows, name, score, lead, pick, choice, flow, bars, sheet, seg, section, group, row, figures, note, scoreRow, tile, ticket, scoreCard, duel, hero, answer, story, table, pageHeader, searchField, skeleton, empty, stamp } = DK;
const Q = DK.q;
const defs = () => { const o = {}; RV.stats.defs().forEach(d => { o[d.key] = d; }); return o; };
const longDate = ymd => new Date(ymd + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : (many || one + 's'));
const versus = (g, teamId) => { const home = !!(g.home && g.home.id === teamId), opp = home ? g.away : g.home; return (g.neutral || home ? 'vs ' : 'at ') + DK.teamName(opp); };
const ab = tm => (tm && !tm.tbd && (tm.abbr || tm.short)) || 'TBD';
const notFound = (what, m) => [pageHeader({}), empty({ icon: 'search', title: what + ' is not available', text: RV.isFixtures() ? 'The sample data holds a few pages only. On a phone with a connection this page loads live.' : (m && m.error && m.error.message) || 'Nothing came back for this page.', action: { label: 'Back to Today', href: href('today') } })];
const foot = (label, url, onclick) => button(label, { kind: 'paper', block: true, href: url, onclick: onclick });
/* swap the children of a holder in place: used by segmented controls */
const swap = (holder, nodes) => { holder.textContent = ''; add(holder, nodes); holder.classList.remove('is-swapped'); void holder.offsetWidth; holder.classList.add('is-swapped'); DK.fit(holder); };
const shiftDay = (ymd, n) => new Date(Date.parse(ymd + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
/* live pages ask again every 30 seconds and roll any score that changed; nothing else is redrawn */
function keepFresh(fn, games) { if (RV.isFixtures()) return; setInterval(async () => { if (document.hidden) return; const m = await fn(); games(m).forEach(g => { [g.home, g.away].forEach(tm => { if (tm && DK.played(g)) document.querySelectorAll('[data-score="' + g.id + ':' + (tm.id || 'x') + '"]').forEach(el => DK.roll(el, tm.score)); }); }); }, 30000); }

/* the last result: plain text, or a play link when the game has highlights */
const lastText = (last, tm) => 'Last: ' + last.text + ' ' + versus(last.game, tm.id);
function lastLine(last, tm) {
  const text = lastText(last, tm);
  return last.hasHighlights ? h('a.card__last.card__play', { href: link.reel(last.game), 'aria-label': 'Play highlights. ' + text }, icon('play'), name(text, null, 1)) : name(text, 'card__last', 1);
}
/* ============================================================ Today */
const isToday = g => !!(g && g.start && g.start.relative === 'Today');
const whenLine = (g, tm) => h('span.name.name--1.card__line', null, h('span', { text: ({ postponed: 'Postponed, ', cancelled: 'Cancelled, ', delayed: 'Delayed, ' }[g.status] || '') + (g.start ? g.start.text : 'Date not set') }), h('span', { text: ' ' + versus(g, tm.id) }));
function teamTicket(m) {
  const tm = m.team, o = { team: tm, record: m.record && m.record.text };
  if (m.state === 'live' && m.live) { const g = m.live; o.side = live(DK.clockText(g)); o.href = link.game(g);
    o.line = h('span.name.name--1.card__line', null, h('span', { text: ab(g.away) + ' ' + (g.away.score != null ? g.away.score : 0) + ', ' + ab(g.home) + ' ' + (g.home.score != null ? g.home.score : 0) })); }
  else if (m.next) { o.side = m.next.tv && m.next.tv.label ? m.next.tv.label : null; o.line = whenLine(m.next, tm); }
  else { o.line = m.note || 'No game scheduled'; o.plain = !!m.note; }
  if (m.last) { o.last = lastText(m.last, tm); if (m.last.hasHighlights) o.play = link.reel(m.last.game); }
  return ticket(o);
}
/* the one loud panel on Today: a followed team that is playing now, or plays today */
function leadCard(m) {
  const tm = m.team, g = m.state === 'live' && m.live ? m.live : m.next, body = [], isLive = g.status === 'live';
  const sc = x => [x && !x.tbd ? crest(x, 24) : null, ab(x), score(x && x.score != null ? x.score : 0, null, g.id + ':' + (x && x.id))];
  if (isLive) body.push(h('span.card__scoreline', null, sc(g.away), sc(g.home)));
  else { body.push(h('span.card__words.num', { text: g.start && g.start.time ? g.start.time : 'Time not set' })); body.push(name([versus(g, tm.id), g.tv && g.tv.label, g.neutral ? 'neutral site' : null].filter(Boolean).join(', '), 'card__sub', 1)); }
  return lead({ team: tm, record: m.record && m.record.text, side: isLive ? [live(DK.clockText(g)), g.tv && g.tv.label ? h('span', { text: g.tv.label }) : null] : h('span', { text: 'Plays today' }), body: body, href: link.game(g), aria: tm.name + ', open game',
    play: m.last && m.last.hasHighlights ? { href: link.reel(m.last.game), label: lastText(m.last, tm) } : null });
}
/* followed teams as RV reports them, minus any unfollowed in this visit, plus any followed in this visit.
   Order: playing now, plays today, a game to come, then teams with nothing scheduled (off-season last).
   ?new=1 is a review switch: it ignores RV's follows, to show the screen a new user gets. */
const fresh = () => Q.get('new') === '1';
async function myTeams(td) {
  const list = fresh() ? [] : (td.myTeams || []).filter(x => follows.is(follows.key('team', x.team), true)).map(x => { const l = (td.leagues || []).find(k => k.league === x.team.league); return Object.assign({ note: l && !l.inSeason ? 'Off-season' : null }, x); });
  for (const tm of follows.added('team')) {
    if (list.some(x => x.team.league === tm.league && x.team.id === tm.id)) continue;
    const t = await RV.team(tm.league, tm.id);
    if (!t.empty && t.header.team) { list.push({ team: t.header.team, record: t.record, state: t.live ? 'live' : (t.next ? 'upcoming' : 'idle'), live: t.live, next: t.next, last: t.last }); continue; }
    /* no team page answer: use tonight's game from the scoreboard when there is one */
    let g = null; (td.leagues || []).forEach(l => l.games.forEach(x => { if (!g && ((x.home && x.home.id === tm.id && x.home.league === tm.league) || (x.away && x.away.id === tm.id && x.away.league === tm.league))) g = x; }));
    const me = g ? (g.home.id === tm.id ? g.home : g.away) : null;
    list.push({ team: tm, record: me && me.record ? { text: me.record } : null, state: g && g.status === 'live' ? 'live' : (g && g.status === 'pre' ? 'upcoming' : 'idle'), live: g && g.status === 'live' ? g : null, next: g && g.status === 'pre' ? g : null, last: null });
  }
  const rank = x => (x.state === 'live' && x.live ? 0 : isToday(x.next) ? 1 : x.next ? 2 : x.note ? 4 : 3);
  return list.map((x, i) => ({ x: x, i: i })).sort((a, b) => rank(a.x) - rank(b.x) || a.i - b.i).map(o => o.x);
}
/* teams worth offering to someone who follows nothing: ranked and featured teams playing tonight, then the rest */
function suggestions(td, n) {
  const out = [], seen = new Set(); const add1 = tm => { if (tm && tm.id && !tm.tbd && tm.color && !seen.has(tm.league + tm.id)) { seen.add(tm.league + tm.id); out.push(tm); } };
  const games = (td.leagues || []).reduce((a, l) => a.concat(l.games), []);
  games.filter(g => g.featured || (g.home && g.home.rank) || (g.away && g.away.rank)).forEach(g => { add1(g.home); add1(g.away); });
  games.forEach(g => { add1(g.home); add1(g.away); });
  /* one from each league first, so the row is not all one league */
  const by = {}; out.forEach(t => { (by[t.league] = by[t.league] || []).push(t); }); const mixed = []; let more = true;
  while (more && mixed.length < n) { more = false; Object.keys(by).forEach(k => { const t = by[k].shift(); if (t && mixed.length < n) { mixed.push(t); more = true; } }); }
  return mixed;
}
/* a league's games as one paper block. A college Saturday can hold 150 games, so a long list opens with the
   followed, featured and live games and the rest wait behind one button inside the block. */
function leagueBlock(l) {
  const c = l.counts || {}, aside = !l.games.length ? (l.inSeason === false ? 'Off-season' : 'No games') : [c.live ? c.live + ' live' : null, plural(c.total != null ? c.total : l.games.length, 'game')].filter(Boolean).join(', ');
  const head = h('div.row.row--head', null, h('span.row__body', null, h('h3.row__title', { text: l.label })), h('span.row__value', { text: aside }));
  if (!l.games.length) return group(head);
  const LIMIT = 6, feat = new Set(l.featuredIds || []);
  let first = l.games, rest = [];
  if (l.games.length > LIMIT) { first = l.games.filter(g => g.followed || feat.has(g.id) || g.status === 'live').slice(0, LIMIT); if (first.length < 3) first = l.games.slice(0, LIMIT); rest = l.games.filter(g => first.indexOf(g) < 0); }
  const g = group(head, first.map(x => scoreRow(x)));
  if (rest.length) { const more = h('button.row.row--foot', { type: 'button' }, h('span.row__body', null, h('span.row__title', { text: 'All ' + l.games.length + ' ' + l.label + ' games' })), h('span.row__go', null, icon('next'))); more.addEventListener('click', () => { more.remove(); add(g, rest.map(x => scoreRow(x))); }); g.appendChild(more); }
  return g;
}
async function today() {
  const m = await DK.ask(() => RV.today({}));
  const st = await DK.ask(() => RV.stories());
  const out = [pageHeader({ large: true, title: 'Today', sub: longDate(m.date) }), searchField({ link: href('search', { focus: '1' }) })];
  if (m.error && m.empty) { out.push(section('Games', null, empty({ title: 'Scores did not load', text: 'Check the connection and try again.', action: { label: 'Try again', onclick: () => location.reload() } }))); return out; }

  /* My teams: one lead card when a followed team plays today, then compact tickets. Three rows show at most; the rest are one tap away. */
  const mine = await myTeams(m);
  if (mine.length) {
    const first = (mine[0].state === 'live' && mine[0].live) || (isToday(mine[0].next) && mine[0].next.status === 'pre') ? mine[0] : null, rest = mine.filter(x => x !== first), shown = rest.slice(0, first ? 2 : 3);
    out.push(section('My teams', { aside: button(mine.length > shown.length + (first ? 1 : 0) ? 'All ' + mine.length : 'Edit', { kind: 'paper', href: href('teams'), aria: 'All my teams' }) }, first ? leadCard(first) : null, shown.length ? h('div.stack.stack--lead', null, shown.map(teamTicket)) : null));
  } else {
    /* a first visit: a compact row of teams to follow, in their colours, with tonight's games right under it */
    const sug = suggestions(m, 6), done = button('Show my teams', { kind: 'primary', block: true, onclick: () => location.reload() }); done.hidden = true;
    out.push(section('Pick your teams', { aside: button('Search', { icon: 'search', kind: 'paper', href: href('search', { focus: '1' }) }) }, sug.length ? h('div.shelf', null, sug.map(tm => pick(tm, () => { done.hidden = !follows.added('team').length; }))) : group(note('Search for a team and press Follow. Its next game and last result will sit here.')), done));
  }

  /* Games: one day switch, then one paper block per league. A change of day redraws this section in place. */
  const anchor = m.date, holder = h('div.stack'), days = [['-1', 'Yesterday'], ['0', 'Today'], ['1', 'Tomorrow']].map(d => ({ key: d[0], label: d[1] }));
  const dateBtn = button('Date', { kind: 'paper', onclick: () => pickDay() }), dateText = h('span.sec__aside', { text: m.day.weekday + ', ' + m.day.date });
  let segBox = seg(days, '0', k => show(shiftDay(anchor, +k)), 'Day');
  const setSeg = ymd => { const k = ymd === anchor ? '0' : ymd === shiftDay(anchor, -1) ? '-1' : ymd === shiftDay(anchor, 1) ? '1' : null; segBox.querySelectorAll('.seg__item').forEach((b, i) => { const on = days[i].key === k; b.classList.toggle('is-on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); }); };
  async function show(ymd) {
    const d = ymd === anchor ? m : await DK.ask(() => RV.today({ date: ymd }));
    dateText.textContent = d.day.weekday + ', ' + d.day.date; dateBtn.setAttribute('aria-label', 'Pick a day. Showing ' + d.day.weekday + ', ' + d.day.date); setSeg(ymd);
    swap(holder, d.leagues.length ? d.leagues.map(leagueBlock) : empty({ title: 'No games this day' }));
  }
  function pickDay() {
    const rows = []; let sh = null;
    for (let n = -7; n <= 7; n++) { const ymd = shiftDay(anchor, n), w = RV.fmt.whenDay(ymd); rows.push(h('button.row', { type: 'button', onclick: () => { sh.close(); show(ymd); } }, h('span.row__body', null, name(w.relative || longDate(ymd), 'row__title', 1), w.relative ? name(longDate(ymd), 'row__sub', 1) : null), h('span.row__go', null, icon('next')))); }
    sh = sheet('Pick a day', group(rows)); const now = sh.el.querySelectorAll('.row')[7]; if (now) now.scrollIntoView({ block: 'center' });
  }
  dateBtn.setAttribute('aria-label', 'Pick a day. Showing ' + m.day.weekday + ', ' + m.day.date);
  swap(holder, m.leagues.map(leagueBlock)); holder.classList.remove('is-swapped');
  out.push(section('Games', { aside: dateText }, h('div.segrow', null, segBox, dateBtn), holder));

  if (st.subjects && st.subjects.length) out.push(section('Highlights', { aside: plural(st.subjects.filter(s => s.unseen).length, 'new', 'new') }, h('div.shelf', null, st.subjects.map(s => story(s)))));

  /* Top scorers: three tiles. With a photo the value sits on the plate; without one the value is the face. */
  if (m.topScorers.length) {
    const holder2 = h('div.set');
    const draw = lk => { const g = m.topScorers.find(x => x.league === lk) || m.topScorers[0]; swap(holder2, g.rows.map(r => tile({ player: r.player, team: r.team, corner: r.rank, meta: [r.player.position, r.team && r.team.abbr].filter(Boolean).join(', '), value: r.text, unit: 'PPG', fact: r.text, factUnit: 'PPG', href: link.player(r.player) }))); };
    draw(m.topScorers[0].league); holder2.classList.remove('is-swapped');
    out.push(section('Top scorers', { aside: 'Points per game' }, seg(m.topScorers.map(g => ({ key: g.league, label: g.label.replace(' College', '') })), m.topScorers[0].league, draw, 'League'), holder2, foot('All leaders', href('stats'))));
  }
  /* Top recruits: a shelf of five. The rank is the fact. */
  if (m.topRecruits.length) {
    const holder3 = h('div.shelf');
    const draw = k => { const g = m.topRecruits.find(x => x.gender === k) || m.topRecruits[0]; swap(holder3, g.rows.map(recruitTile)); };
    draw(m.topRecruits[0].gender); holder3.classList.remove('is-swapped');
    out.push(section('Top recruits', { aside: 'Class of ' + m.topRecruits[0].cls }, seg(m.topRecruits.map(g => ({ key: g.gender, label: g.genderLabel })), m.topRecruits[0].gender, draw, 'Boys or girls'), holder3, foot('All recruits', href('stats', { view: 'recruits' }))));
  }
  out.push(stamp(m));
  keepFresh(() => RV.today({}), t => (t.leagues || []).reduce((a, l) => a.concat(l.games), []));
  return out;
}
const recruitTile = r => tile({ player: { name: r.name, photo: r.photo, jersey: null }, team: r.committedTo && r.committedTo.team, corner: r.rank, fact: r.rank, factUnit: [r.position, r.height].filter(Boolean).join(', '), meta: r.committed && r.committedTo ? r.committedTo.name : (r.school || r.status) });

/* ============================================================ Game */
const UNIT = { pts: 'PTS', reb: 'REB', ast: 'AST', stl: 'STL', blk: 'BLK' };
function injuryRows(list, teamOf) {
  return list.map(i => row({ lead: avatar(i.player, teamOf(i), 44), title: i.player.name.full, sub: [teamOf(i) && DK.teamName(teamOf(i)), i.detail, i.returnDate ? 'back ' + (i.returnDate.relative ? i.returnDate.day.toLowerCase() : i.returnDate.day) : null].filter(Boolean).join(', '), value: i.status, plain: true, href: link.player(i.player) }));
}
async function game() {
  const lk = Q.get('league') || 'nba', id = Q.get('id') || '401909952';
  const m = await DK.ask(() => RV.game(lk, id));
  if (m.empty) return notFound('This game', m);
  const g = m.header, out = [pageHeader({ title: g.leagueLabel }), duel(g)];
  if (m.highlights && m.highlights.length) out.push(h('div.sec', null, button('Watch the highlights, ' + plural(m.highlights.length, 'clip'), { icon: 'play', kind: 'primary', block: true, href: link.reel(g) })));

  const fl = DK.played(g) ? flow(m.plays, g.away, g.home, m.lineScore && m.lineScore.periods) : null;
  if (fl) out.push(section('Game flow', { aside: 'Who led, play by play' }, group(fl)));
  if (m.lineScore) {
    const ls = m.lineScore, cols = ls.periods.map((p, i) => ({ key: 'p' + i, label: p })).concat([{ key: 't', label: 'Total' }]);
    const mk = (tm, arr, tot) => { const s = { t: tot }; arr.forEach((v, i) => { s['p' + i] = v; }); return { lead: DK.teamNode(tm, 'tbl__name', 1), stats: s, strong: tm.winner }; };
    out.push(section('Line score', null, group(table({ lead: 'Team', columns: cols, rows: [mk(g.away, ls.away, ls.awayTotal), mk(g.home, ls.home, ls.homeTotal)], pin: 't', narrow: true, label: 'Line score' }))));
  }
  const ld = m.leaders;
  if (ld && (ld.home.length || ld.away.length)) {
    const mk = (list, tm) => list.slice(0, 3).map(x => tile({ player: x.player, team: tm, meta: tm.short + ', ' + x.label.toLowerCase(), value: x.text, unit: UNIT[x.key] || x.label, fact: x.text, factUnit: UNIT[x.key] || x.label, href: link.player(x.player) }));
    out.push(section('Leaders', { aside: ld.basis === 'season' ? 'Season averages' : 'This game' }, h('div.set', null, mk(ld.away, g.away), mk(ld.home, g.home))));
  }
  if (m.box && m.box.available) {
    const holder = h('div.group');
    const draw = k => { const s = m.box[k]; swap(holder, table({ lead: 'Player', columns: m.box.columns, label: 'Box score, ' + s.team.name,
      rows: s.players.map(p => ({ lead: p.player.name.short, sub: [p.player.position, p.starter ? 'starter' : null].filter(Boolean).join(', '), stats: p.stats, reason: p.played ? null : (p.reason || 'Did not play'), href: link.player(p.player) })).concat([{ lead: 'Team', stats: s.totals, strong: true, blank: ' ' }]) })); };
    draw('away');
    out.push(section('Box score', { aside: 'Swipe for more' }, seg([{ key: 'away', label: g.away.short }, { key: 'home', label: g.home.short }], 'away', draw, 'Team'), holder));
  }
  if (m.teamStats && m.teamStats.length) {
    const cols = [{ key: 'away', label: ab(g.away) }, { key: 'home', label: ab(g.home) }];
    const rows = m.teamStats.map(s => ({ lead: s.label, stats: { away: s.away.text, home: s.home.text } }));
    const holder = h('div.group'); const draw = all => swap(holder, table({ lead: 'Stat', columns: cols, rows: all ? rows : rows.slice(0, 8), pin: null, wide: true, label: 'Team stats' }));
    draw(false); const btn = rows.length > 8 ? foot('All ' + rows.length + ' team stats', null, () => { draw(true); btn.remove(); }) : null;
    out.push(section('Team stats', null, holder, btn));
  }
  const inj = (m.injuries.away || []).map(i => Object.assign({ tm: g.away }, i)).concat((m.injuries.home || []).map(i => Object.assign({ tm: g.home }, i)));
  out.push(section(inj.length ? 'Injuries, ' + inj.length : 'Injuries', null, group(inj.length ? injuryRows(inj, i => i.tm) : note('No injuries reported.'))));
  const info = [m.venue && m.venue.name ? row({ title: 'Where', value: [m.venue.name, m.venue.city].filter(Boolean).join(', '), plain: true }) : null, m.tv && m.tv.label ? row({ title: 'Watch on', value: m.tv.label, plain: true }) : null].filter(Boolean);
  if (info.length) out.push(section('Game details', null, group(info)));
  out.push(stamp(m));
  if (g.status === 'live') keepFresh(() => RV.game(lk, id), x => (x.header ? [x.header] : []));
  return out;
}

/* ============================================================ Team */
async function team() {
  const lk = Q.get('league') || 'nba', id = Q.get('id') || '13';
  const m = await DK.ask(() => RV.team(lk, id));
  if (m.empty || !m.header.team) return notFound('This team', m);
  const tm = m.header.team, rec = m.record || {};
  DK.recent.push({ kind: 'team', title: tm.name, sub: tm.leagueLabel, href: location.pathname.split('/').pop() + location.search, team: tm });
  /* the answer on the card: live game, or next game, or the last result */
  let ans;
  if (m.live) ans = answer('Playing now', scoreRow(m.live, { big: true }));
  else if (m.next) { const g = m.next; ans = answer('Next game', [h('p.card__words', { text: g.start ? g.start.text : 'Date not set' }), h('p.card__sub', { text: [versus(g, tm.id), g.venue && g.venue.name, g.tv && g.tv.label ? 'on ' + g.tv.label : null, g.neutral ? 'neutral site' : null].filter(Boolean).join(', ') })]); }
  else if (m.last) ans = answer('Last game', scoreRow(m.last.game, { day: true, big: true }));
  else ans = answer('Next game', h('p.card__sub', { text: 'No game scheduled.' }));
  if (m.last && (m.live || m.next)) ans.push(lastLine(m.last, tm));
  const kicker = (tm.name || '').replace(tm.short || '', '').trim() || tm.leagueLabel;
  const out = [pageHeader({ title: tm.leagueLabel }), hero({ team: tm, kicker: kicker, title: DK.teamName(tm), big: rec.text, bigLabel: 'Record',
    sub: [m.header.rank ? 'No. ' + m.header.rank : null, m.header.standingText || tm.leagueLabel].filter(Boolean).join(', '), followed: tm.followed, answer: ans })];

  const figs = [{ label: 'Overall', value: rec.text }, { label: 'Home', value: rec.home }, { label: 'Road', value: rec.road }].concat(DK.genderOf(tm) || (rec.neutral && rec.neutral !== '0-0') ? [{ label: 'Neutral', value: rec.neutral }] : []);
  const more = [{ label: 'Conference', value: rec.conference }, { label: 'Last 10', value: rec.last10 }, { label: 'Streak', value: rec.streak && rec.streak.text }].concat((m.teamStats || []).filter(s => s.key === 'margin').map(s => ({ label: 'Margin', value: s.text })));
  out.push(section('Record', { aside: m.header.streakText }, group(figures(figs), figures(more.filter(x => has(x.value)), { columns: 4 }))));

  if (m.leaders && m.leaders.length) out.push(section('Leaders', { aside: 'Per game' }, h('div.set', null, m.leaders.slice(0, 3).map(x => tile({ player: x.player, team: tm, meta: x.label, value: x.text, unit: UNIT[x.key], fact: x.text, factUnit: UNIT[x.key], href: link.player(x.player) }))),
    m.leadersPartial ? h('div.group', null, note('Only players among the national scoring leaders are counted.')) : null));

  const inj = m.injuries || [];
  out.push(section(inj.length ? 'Injuries, ' + inj.length : 'Injuries', null, group(inj.length ? injuryRows(inj, () => tm) : note('No injuries reported.'))));

  /* schedule: one compact row a game, eight showing around today */
  if (m.schedule && m.schedule.length) {
    const sc = m.schedule, at = sc.findIndex(s => s.game.status !== 'final'), from = Math.max(0, Math.min((at < 0 ? sc.length : at) - 3, sc.length - 8));
    const one = s => { const g = s.game, res = g.status === 'final' ? (s.result ? s.result.text : 'Final') : g.status === 'live' ? 'Live ' + (g.away.score != null ? g.away.score : 0) + '-' + (g.home.score != null ? g.home.score : 0) : g.status === 'pre' ? (g.start && g.start.time ? g.start.time : 'Time not set') : (g.statusText || g.status);
      return row({ lead: s.opponent && !s.opponent.tbd ? crest(s.opponent, 32) : null, title: versus(g, tm.id), sub: [g.start && g.start.day, g.status === 'pre' && g.tv ? g.tv.label : null, g.neutral ? 'neutral site' : null].filter(Boolean).join(', '), value: res, plain: true, href: link.game(g) }); };
    const holder = h('div.group'); const draw = all => swap(holder, (all ? sc : sc.slice(from, from + 8)).map(one));
    draw(false); holder.classList.remove('is-swapped'); const btn = sc.length > 8 ? foot('All ' + sc.length + ' games', null, () => { draw(true); btn.remove(); }) : null;
    out.push(section('Schedule', { aside: plural(sc.length, 'game') }, holder, btn));
  }
  if (m.roster && m.roster.length) out.push(section('Roster', { aside: plural(m.roster.length, 'player') }, h('div.set', null, m.roster.map(r => tile({ player: r.player, team: tm, meta: [r.player.position, r.height, r.classYear].filter(Boolean).slice(0, 2).join(', '), value: r.stats && r.stats.pts != null ? RV.fmt.stat(r.stats.pts, 'num') : null, unit: r.stats && r.stats.pts != null ? 'PPG' : null, href: link.player(r.player) })))));
  out.push(stamp(m));
  return out;
}

/* ============================================================ Player */
async function player() {
  const lk = Q.get('league') || 'nba', id = Q.get('id') || '3934672';
  const m = await DK.ask(() => RV.player(lk, id));
  if (m.empty || !m.header.player) return notFound('This player', m);
  const p = m.header.player, tm = m.header.team, d = defs();
  DK.recent.push({ kind: 'player', title: p.name.full, sub: [m.header.positionLabel, tm && tm.short].filter(Boolean).join(', '), href: location.pathname.split('/').pop() + location.search, player: p, team: tm });
  const avg = (m.seasonAverages && m.seasonAverages.stats) || [], get = k => avg.find(s => s.key === k);
  const line = ['pts', 'reb', 'ast'].map(k => get(k)).filter(Boolean).map(s => ({ label: s.long || s.label, value: s.text }));
  const ans = line.length ? answer('This season' + (m.seasonAverages.season ? ', ' + m.seasonAverages.season : '') + ', per game', figures(line, { primary: true, columns: 3 })) : answer('This season', h('p.card__sub', { text: 'No games played yet.' }));
  if (m.header.injury) ans.push(h('p.card__sub', { text: [m.header.injury.status, m.header.injury.detail, m.header.injury.comment].filter(Boolean).join(', ') }));
  const out = [pageHeader({ title: tm ? tm.short : null, back: tm ? link.team(tm) : null }), hero({ player: p, team: tm, sub: [m.header.positionLabel, tm && tm.name].filter(Boolean).join(', '), followed: p.followed, answer: ans })];

  const log = ((m.gameLog && m.gameLog.rows) || m.lastGames || []).slice(0, 7).reverse(), pts = get('pts');
  const bb = bars(log.filter(r => r.stats && r.stats.pts != null).map(r => ({ value: r.stats.pts, text: String(r.stats.pts), label: r.opponent ? (r.opponent.abbr || r.opponent.short || '') : '', sub: r.result || '' })), pts ? pts.value : null, { team: tm, avgText: pts ? pts.text + ' points' : '', label: 'Points in the last games' });
  if (bb) out.push(section('Points, last ' + log.length + ' games', { aside: 'Oldest first' }, group(bb)));
  if (m.lastGames && m.lastGames.length) {
    const keys = ['pts', 'reb', 'ast', 'min', 'fg', 'tp', 'ft', 'stl', 'blk', 'to'], cols = keys.map(k => d[k]).filter(Boolean);
    out.push(section('Last ' + m.lastGames.length + ' games', { aside: 'Swipe for more' }, group(table({ lead: 'Game', wide: true, columns: cols, label: 'Last games',
      rows: m.lastGames.map(r => ({ lead: r.when ? r.when.date : 'Game', sub: [(r.isHome ? 'vs ' : 'at ') + (r.opponent.abbr || r.opponent.short), r.result, r.score].filter(Boolean).join(' '), stats: r.stats })) }))));
  }
  const rest = ['gp', 'min', 'fgPct', 'tpPct', 'ftPct', 'stl', 'blk', 'to'].map(k => get(k)).filter(Boolean);
  if (rest.length) out.push(section('Season averages', { aside: m.seasonAverages.season }, group(figures(rest.map(s => ({ label: (s.long || s.label).length > 9 ? s.label : (s.long || s.label), value: s.text })), { columns: 4 }))));
  if (m.career && m.career.seasons.length) {
    const c = m.career;
    out.push(section('Career', { aside: plural(c.seasons.length, 'season') }, group(table({ lead: 'Season', columns: c.perGameColumns, label: 'Career, per game',
      rows: c.seasons.slice().reverse().map(s => ({ lead: s.season, sub: s.team && (s.team.abbr || s.team.short), stats: s.perGame })).concat(c.overall ? [{ lead: 'Career', stats: c.overall.perGame, strong: true }] : []) }))));
  }
  if (m.bio && m.bio.length) out.push(section('About', null, group(m.bio.map(b => row({ title: b.label, value: b.value, plain: true })))));
  out.push(stamp(m));
  return out;
}

/* ============================================================ Search
   RV has no search model yet. This screen builds a small index from RV.today and RV.standings (teams with records and
   next games) and RV.leaders (players). In sample mode one stand-in team is added from search-standin.js. */
async function searchIndex() {
  const idx = new Map(), key = tm => tm.league + '/' + tm.id;
  const put = (tm, more) => { if (!tm || !tm.id) return; const k = key(tm), cur = idx.get(k) || { team: tm }; Object.keys(more || {}).forEach(x => { if (more[x] != null && cur[x] == null) cur[x] = more[x]; }); if (tm.followed) cur.team = tm; idx.set(k, cur); };
  const td = await DK.ask(() => RV.today({}));
  (td.myTeams || []).forEach(x => put(x.team, { record: x.record && x.record.text, game: x.live || x.next, last: x.last }));
  (td.leagues || []).forEach(l => l.games.forEach(g => { put(g.home, { record: g.home.record, rank: g.home.rank, game: g.status !== 'final' ? g : null }); put(g.away, { record: g.away.record, rank: g.away.rank, game: g.status !== 'final' ? g : null }); }));
  for (const lk of ['ncaaw', 'ncaam', 'nba']) {
    const s = await RV.standings(lk);
    (s.groups || []).forEach(gr => gr.rows.forEach(r => put(r.team, { record: r.wins != null && r.losses != null ? r.wins + '-' + r.losses : null, conference: gr.name })));
    ((s.rankings && s.rankings.rows) || []).forEach(r => put(r.team, { rank: r.rank, record: r.record }));
  }
  if (RV.isFixtures() && root.DK_STANDIN) root.DK_STANDIN.teams.forEach(s => { const src = idx.get(s.copyOf); if (src) put(Object.assign({}, src.team, s.as, { followed: false }), { record: s.record, line: s.line, standin: true }); });
  const players = [];
  for (const lk of ['nba', 'ncaaw', 'ncaam', 'wnba']) { const l = await RV.leaders(lk, { limit: 400 }); (l.rows || []).forEach(r => { if (r.player && r.player.name) players.push(Object.assign({}, r, { team: r.team || { id: null, league: lk, short: null, leagueLabel: l.label } })); }); }
  return { teams: Array.from(idx.values()), players, today: td };
}
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, '').trim();
const gameLine = (e) => e.game ? (e.game.status === 'live' ? 'Live, ' + e.game.statusText : [e.game.start && e.game.start.text, versus(e.game, e.team.id)].filter(Boolean).join(' ')) : (e.line || 'No game scheduled');
function teamDoor(e, big) {
  const c = scoreCard(e.team, { paint: DK.colour.paint(e.team), big: big, small: true, compact: true, plainName: true, meta: [e.record, e.rank ? 'No. ' + e.rank : null].filter(Boolean).join(', ') });
  add(c.querySelector('.card__plate'), name(gameLine(e), 'card__sub'));
  return c;
}
const playerRows = list => group(list.map(r => row({ lead: avatar(r.player, r.team, 44), title: r.player.name.full, sub: [r.player.position, r.team && r.team.short, r.team && r.team.leagueLabel].filter(Boolean).join(', '), value: r.text, href: link.player(r.player) })));
const followedFirst = list => list.slice().sort((a, b) => (b.team.followed ? 1 : 0) - (a.team.followed ? 1 : 0) || (DK.genderOf(a.team) === 'Women' ? -1 : 1));

/* THE ONE SEARCH FUNCTION. Everything the results screen draws comes from find().
   It answers {pair: [entry, entry?] or null, schools: [{title, list: [entry]}] or null, teams: [entry], players: [row]}
   where entry = {team, record, rank, game, line}.
   When the data layer has RV.search it is used and only reshaped here. Until then standIn() answers from the index. */
async function find(q, getIndex) {
  if (typeof RV.search === 'function') return fromRV(await RV.search(q));
  return standIn(await getIndex(), q);
}
function entryOf(x) {
  if (!x) return null; const tm = x.team || (x.header && x.header.team) || (x.id != null && (x.name || x.short) ? x : null); if (!tm) return null;
  const rec = x.record && (x.record.text || (typeof x.record === 'string' ? x.record : null));
  return { team: tm, record: rec || (typeof tm.record === 'string' ? tm.record : null), rank: x.rank || (x.header && x.header.rank) || tm.rank || null, game: x.live || x.next || x.game || null, line: x.line || null };
}
function rowOf(p) { if (!p) return null; const pl = p.player || (p.header && p.header.player) || (p.name ? p : null); if (!pl || !pl.name) return null; const nm = pl.name.full ? pl.name : RV.fmt.name(pl.name); return { player: Object.assign({}, pl, { name: nm }), team: p.team || (p.header && p.header.team) || pl.team || null, text: p.text != null ? p.text : null }; }
function schoolsOf(entries) { const out = []; entries.forEach(e => { const k = DK.genderOf(e.team) ? norm(e.team.short || e.team.name) : e.team.league + '/' + e.team.id; let sc = out.find(x => x.key === k); if (!sc) { sc = { key: k, title: e.team.short || e.team.name, list: [] }; out.push(sc); } sc.list.push(e); }); return out; }
function fromRV(r) {
  r = r || {}; const list = a => (a || []).map(entryOf).filter(Boolean);
  const pair = r.pair ? [entryOf(r.pair.women), entryOf(r.pair.men)].filter(Boolean) : null;
  let schools = null;
  if (r.whichOne && r.whichOne.length) schools = r.whichOne.some(x => x && (x.teams || x.list || x.women || x.men)) ? r.whichOne.map(x => ({ title: x.title || x.name || x.short, list: list(x.teams || x.list || [x.women, x.men]) })).filter(sc => sc.list.length).map(sc => Object.assign(sc, { title: sc.title || sc.list[0].team.short })) : schoolsOf(list(r.whichOne));
  return { pair: pair && pair.length ? followedFirst(pair) : null, schools: schools, teams: list(r.teams), players: (r.players || []).map(rowOf).filter(Boolean) };
}
/* the stand-in: an exact name match always comes first, and is the answer */
function standIn(ix, q) {
  const n = norm(q), nm = e => [norm(e.team.short), norm(e.team.location), norm(e.team.name)];
  const hits = ix.teams.filter(e => { const s = norm(e.team.short), f = norm(e.team.name); return s === n || f.startsWith(n) || s.split(' ').some(w => w === n) || (n.length > 2 && s.startsWith(n)); });
  const exact = hits.filter(e => nm(e).indexOf(n) >= 0), others = hits.filter(e => exact.indexOf(e) < 0);
  const players = ix.players.filter(r => norm(r.player.name.full).split(' ').some(w => w.startsWith(n)) || norm(r.player.name.full).startsWith(n)).slice(0, 6);
  const sExact = schoolsOf(exact), sAll = schoolsOf(hits);
  if (sExact.length === 1) { const pair = followedFirst(sExact[0].list).slice(0, 2), ids = new Set(pair.map(e => e.team.league + '/' + e.team.id)); return { pair: pair, schools: null, teams: others, players: ix.players.filter(r => r.team.id && ids.has(r.team.league + '/' + r.team.id)).slice(0, 5).concat(players).slice(0, 6) }; }
  if (sAll.length === 1) return { pair: followedFirst(sAll[0].list).slice(0, 2), schools: null, teams: [], players: players };
  if (sAll.length > 1) { sAll.sort((a, b) => (norm(b.title).startsWith(n) ? 1 : 0) - (norm(a.title).startsWith(n) ? 1 : 0) || a.title.length - b.title.length || a.title.localeCompare(b.title)); return { pair: null, schools: sAll.slice(0, 4), teams: sAll.slice(4).reduce((a, sc) => a.concat(sc.list), []), players: players }; }
  return { pair: null, schools: null, teams: [], players: players };
}
function results(r, q) {
  const out = [], meta = e => [e.record, e.rank ? 'No. ' + e.rank : null].filter(Boolean).join(', ');
  if (r.pair) out.push(section(r.pair[0].team.short || r.pair[0].team.name, { aside: plural(r.pair.length, 'team') }, h('div.set.set--2', null, r.pair.map(e => teamDoor(e, DK.genderOf(e.team) || e.team.leagueLabel)))));
  else if (r.schools && r.schools.length) out.push(section('Which one?', { aside: plural(r.schools.length, 'school') + ' match' }, h('div.set.set--2', null, r.schools.map(sc => choice({ team: sc.list[0].team, title: sc.title,
    options: followedFirst(sc.list).map(e => ({ lead: crest(e.team, 24), label: DK.genderOf(e.team) || e.team.leagueLabel, sub: meta(e) || 'Open team', href: link.team(e.team) })) })))));
  if (r.teams && r.teams.length) out.push(section(r.pair || r.schools ? 'More teams' : 'Teams', null, group(r.teams.slice(0, 8).map(e => row({ lead: crest(e.team, 32), title: DK.teamName(e.team), sub: [e.team.leagueLabel, meta(e)].filter(Boolean).join(', '), href: link.team(e.team) })))));
  if (r.players && r.players.length) out.push(section('Players', null, playerRows(r.players)));
  if (!out.length) out.push(section('No match', null, empty({ icon: 'search', title: 'Nothing matches "' + q + '"', text: 'Try a school, a team or a player name.' }), doors()));
  return out;
}
function doors() {
  return h('div.set.set--2', null, [['Teams', 'team', href('stats', { view: 'standings' })], ['Leaders', 'rank', href('stats')], ['Recruits', 'star', href('stats', { view: 'recruits' })], ['My teams', 'person', href('teams')]].map(d => button(d[0], { icon: d[1], kind: 'paper', block: true, href: d[2] })));
}
async function search() {
  const td = await DK.ask(() => RV.today({})); let q = Q.get('q') || '', ixP = null, turn = 0;
  const getIndex = () => (ixP = ixP || searchIndex());           /* built only when the stand-in is in use */
  const ix = { today: td };
  const holder = h('div'), topSlot = h('div');
  const zero = () => {
    const rec = DK.recent.all(), fol = RV.follows.all(), out = [];
    out.push(section('Recent', null, rec.length ? [group(rec.map(r => row({ lead: r.kind === 'team' ? crest(r.team, 44) : avatar(r.player, r.team, 44), title: r.title, sub: r.sub, href: r.href }))), foot('Clear recent', null, () => { DK.recent.clear(); draw(); })]
      : group(note('Teams, players and games you open will be listed here.'))));
    const mine = ix.today.myTeams || [];
    if (mine.length || (fol.players || []).length) out.push(section('My teams and players', null, h('div.shelf', null,
      mine.map(x => h('a.story.story--plain', { href: link.team(x.team) }, crest(x.team, 44), h('span.story__name', { text: DK.teamName(x.team) }))),
      (fol.players || []).map(p => h('a.story.story--plain', { href: link.player(p) }, avatar({ photo: p.photo, name: RV.fmt.name(p.name) }, { color: p.color }, 44), h('span.story__name', { text: RV.fmt.name(p.name).last }))))));
    out.push(section('Browse', null, doors()));
    out.push(section('Try', null, group(['South Carolina', 'Carolina', 'Duke'].map(x => h('button.row', { type: 'button', onclick: () => { field.querySelector('input').value = x; field.classList.add('has-text'); set(x); } }, h('span.row__go', null, icon('search')), h('span.row__body', null, name(x, 'row__title', 1)))))));
    return out;
  };
  const top = h('div.searchtop'); const draw = async () => { const mine = ++turn; swap(topSlot, q ? null : pageHeader({ large: true, title: 'Search' })); topSlot.classList.remove('is-swapped'); top.classList.toggle('is-first', !!q);
    if (!q) { swap(holder, zero()); return; }
    const r = await find(q, getIndex); if (mine === turn) swap(holder, results(r, q)); };
  /* the query lives in the address, so Back from a result returns to the same query and results.
     The Search tab in the bottom bar links to the bare page, so arriving by the tab always shows an empty field. */
  const set = v => { q = v; const u = new URL(location.href); if (v) u.searchParams.set('q', v); else u.searchParams.delete('q'); u.searchParams.delete('focus'); history.replaceState(null, '', u); draw(); };
  let timer = 0;
  const field = searchField({ value: q, oninput: v => { clearTimeout(timer); timer = setTimeout(() => set(v), 120); }, onsubmit: v => set(v) });
  await draw(); holder.classList.remove('is-swapped');
  if (Q.get('focus') === '1') setTimeout(() => field.querySelector('input').focus(), 0);
  top.appendChild(field);
  return [topSlot, top, holder, Q.get('kb') === '1' ? h('div.kb', { 'aria-hidden': 'true', text: 'Keyboard area, 300 px (stand-in for review)' }) : null];
}

/* ============================================================ Unrivaled hub */
async function unrivaled() {
  const inSeason = Q.get('v') === 'inseason';
  const m = await DK.ask(() => RV.unrivaled(inSeason ? { fixture: 'inseason' } : {}));
  if (m.empty) return notFound('Unrivaled', m);
  const nn = m.hub && m.hub.nextNight, d = defs();
  const league = { name: 'Unrivaled', short: 'Unrivaled', abbr: 'UNR', color: null, logo: null, leagueLabel: 'Unrivaled' };
  const ans = nn ? answer(m.inSeason ? 'Next games' : 'Opening night', [h('p.card__words', { text: nn.day ? nn.day.text : 'Date not set' }), h('p.card__sub', { text: [nn.name, nn.arena, nn.city].filter(Boolean).join(', ') }), nn.games.map(g => scoreRow(g, { bare: true }))]) : null;
  const out = [pageHeader({ title: 'Women, 3 on 3' }), hero({ team: league, plain: true, kicker: 'Season ' + m.season, title: 'Unrivaled', big: String(m.clubs.length), bigLabel: 'Clubs', sub: m.inSeason ? 'In season' : 'Before the season', answer: ans })];
  out.push(section('Clubs', { aside: m.inSeason ? 'Record' : 'Ranked by power' }, h('div.set.set--2', null, m.clubs.slice().sort((a, b) => (a.rank || 99) - (b.rank || 99)).map(c => scoreCard(c.team, { paint: DK.colour.paint(c.team), big: m.inSeason && c.record ? c.record : RV.fmt.stat(c.power, 'num'), small: true, compact: true, tag: m.inSeason ? null : 'Power', meta: [c.rank ? 'No. ' + c.rank : null, c.team.followed ? 'following' : null].filter(Boolean).join(', ') })))));
  if (m.inSeason && m.standings.length) {
    const cols = [{ key: 'w', label: 'W' }, { key: 'l', label: 'L' }, { key: 'pct', label: 'PCT' }, { key: 'gb', label: 'GB' }, { key: 'pf', label: 'PF' }, { key: 'pa', label: 'PA' }, { key: 'strk', label: 'Streak' }];
    out.push(section('Standings', null, group(table({ lead: 'Club', columns: cols, pin: 'w', label: 'Standings', rows: m.standings.map(s => ({ lead: s.position + '  ' + s.team.name, stats: { w: s.wins, l: s.losses, pct: s.pct.text, gb: s.gamesBehind, pf: s.pointsFor, pa: s.pointsAgainst, strk: s.streak && s.streak.text }, blank: 'None', strong: s.team.followed })) }))));
  }
  if (m.leaders && m.leaders.groups.length) {
    const holder = h('div.set'), gs = m.leaders.groups.slice(0, 3);
    const draw = k => { const g = gs.find(x => x.key === k) || gs[0]; swap(holder, g.rows.slice(0, 3).map(r => tile({ player: r.player.name ? r.player : { name: r.player }, team: r.team, corner: r.rank, meta: r.team && r.team.short, value: r.text, unit: UNIT[g.key] || g.label, fact: r.text, factUnit: UNIT[g.key] || g.label }))); };
    draw(gs[0].key);
    out.push(section('Leaders', { aside: m.leaders.basis }, seg(gs.map(g => ({ key: g.key, label: g.label })), gs[0].key, draw, 'Stat'), holder));
  }
  if (m.inSeason && m.hub.recent && m.hub.recent.length) out.push(section('Results', null, group(m.hub.recent.slice(0, 4).map(g => scoreRow(g, { day: true })))));
  if (m.note) out.push(h('div.sec', null, group(note(m.note))));
  out.push(stamp(m));
  return out;
}

/* ============================================================ Stats: leaders, standings, recruits */
async function stats() {
  let view = Q.get('view') || 'leaders', lk = sessionStorage.getItem('dk:league') || 'nba', st = 'pts', gender = 'boys';
  const holder = h('div'), ctl = h('div.stack');
  const leagues = RV.leagues().filter(l => l.key !== 'unrivaled').slice(0, 4).map(l => ({ key: l.key, label: l.label.replace(' College', '') }));
  const draw = async () => {
    swap(ctl, view === 'recruits' ? seg([{ key: 'boys', label: 'Boys' }, { key: 'girls', label: 'Girls' }], gender, k => { gender = k; draw(); }, 'Boys or girls') : seg(leagues, lk, k => { lk = k; sessionStorage.setItem('dk:league', k); draw(); }, 'League')); ctl.classList.remove('is-swapped');
    if (view === 'leaders') {
      const m = await DK.ask(() => RV.leaders(lk, { stat: st, limit: 15 }));
      if (m.empty) { swap(holder, section('Leaders', null, empty({ title: 'No leaders yet', text: 'They appear once games have been played.' }))); return; }
      swap(holder, [section(m.stat.long || m.stat.label, { aside: [m.season, m.seasonFinal ? 'final' : null].filter(Boolean).join(', ') },
        seg(m.stats.slice(0, 4).map(s => ({ key: s.key, label: s.label })), st, k => { st = k; draw(); }, 'Stat'),
        h('div.shelf', null, m.rows.slice(0, 5).map(r => tile({ player: r.player, team: r.team, corner: r.rank, meta: [r.player.position, r.team && r.team.abbr].filter(Boolean).join(', '), value: r.text, unit: m.stat.label, fact: r.text, factUnit: m.stat.label, href: link.player(r.player) }))),
        group(m.rows.slice(5).map(r => row({ rank: r.rank, lead: avatar(r.player, r.team, 44), title: r.player.name.full, sub: [r.player.position, r.team && r.team.short].filter(Boolean).join(', '), value: r.text, href: link.player(r.player) }))),
        m.qualifier && m.qualifier.text ? h('div.group', null, note(m.qualifier.text)) : null), stamp(m)]);
    } else if (view === 'standings') {
      const m = await DK.ask(() => RV.standings(lk));
      if (m.empty || !(m.groups || []).length) { swap(holder, section('Standings', null, empty({ title: 'No standings yet', text: 'They appear once the season starts.' }))); return; }
      const cols = [{ key: 'w', label: 'W' }, { key: 'l', label: 'L' }, { key: 'pct', label: 'PCT' }, { key: 'gb', label: 'GB' }, { key: 'home', label: 'Home' }, { key: 'road', label: 'Road' }, { key: 'l10', label: 'Last 10' }, { key: 'strk', label: 'Streak' }];
      swap(holder, [m.rankings && m.rankings.rows.length ? section(m.rankings.poll || 'Rankings', { aside: m.rankings.week ? 'Week ' + m.rankings.week : null }, group(m.rankings.rows.map(r => row({ rank: r.rank, lead: crest(r.team, 32), title: DK.teamName(r.team), sub: r.team.followed ? 'Following' : null, value: r.record, href: link.team(r.team) })))) : null,
        m.groups.map(g => section(g.name, { aside: m.season || null }, group(table({ lead: 'Team', wide: true, columns: cols, pin: 'w', label: g.name + ' standings', rows: g.rows.map(r => ({ lead: (r.position != null ? r.position + '  ' : '') + DK.teamName(r.team), href: link.team(r.team), strong: r.team.followed, blank: ' ',
          stats: { w: r.wins, l: r.losses, pct: r.pct && r.pct.text, gb: r.gamesBehind, home: r.home, road: r.road, l10: r.last10, strk: r.streak && r.streak.text } })) })))), stamp(m)]);
    } else {
      const m = await DK.ask(() => RV.recruits({ gender: gender }));
      if (m.empty) { swap(holder, section('Recruits', null, empty({ title: 'No recruits listed', text: 'The list did not load.' }))); return; }
      swap(holder, [section('Class of ' + m.cls, { aside: m.genderLabel }, h('div.shelf', null, m.rows.slice(0, 5).map(recruitTile)),
        group(m.rows.slice(5, 25).map(r => row({ rank: r.rank, lead: avatar({ name: r.name, photo: r.photo }, r.committedTo && r.committedTo.team, 44), title: r.name.full, sub: [r.position, r.height, r.committed && r.committedTo ? 'committed to ' + r.committedTo.name : r.school].filter(Boolean).join(', ') }))),
        m.source && m.source.name ? h('div.group', null, note('Ranks from ' + m.source.name + '. A coloured card means the player has committed.')) : null), stamp(m)]);
    }
  };
  await draw(); holder.classList.remove('is-swapped');
  return [pageHeader({ large: true, title: 'Stats' }), h('div.stack', null, seg([{ key: 'leaders', label: 'Leaders' }, { key: 'standings', label: 'Standings' }, { key: 'recruits', label: 'Recruits' }], view, k => { view = k; draw(); }, 'View'), ctl), holder];
}

/* ============================================================ Watch: stories, games you missed, latest clips */
async function watch() {
  const st = await DK.ask(() => RV.stories()), td = await DK.ask(() => RV.today({}));
  const out = [pageHeader({ large: true, title: 'Watch' })], subs = st.subjects || [];
  if (subs.length) out.push(section('Highlights', { aside: plural(subs.filter(s => s.unseen).length, 'new', 'new') }, h('div.shelf', null, subs.map(s => story(s)))));
  const games = []; (td.myTeams || []).forEach(x => { if (x.last && x.last.hasHighlights) games.push(x.last.game); }); (td.leagues || []).forEach(l => l.games.forEach(g => { if (g.hasHighlights && !games.some(k => k.id === g.id)) games.push(g); }));
  out.push(section('Games you missed', null, games.length ? group(games.map(g => row({ lead: crest(g.home, 32), title: DK.teamName(g.away) + ' ' + g.away.score + ', ' + DK.teamName(g.home) + ' ' + g.home.score, sub: [g.start && g.start.day, 'the game in order'].filter(Boolean).join(', '), href: link.reel(g), trail: h('span.row__go', null, icon('play')) }))) : group(note('A reel shows up here soon after one of your teams finishes a game.'))));
  const clips = []; subs.forEach(s => s.clips.slice(0, 3).forEach((c, i) => clips.push({ s: s, c: c, i: i })));
  if (clips.length) out.push(section('Latest clips', null, group(clips.slice(0, 8).map(x => row({ lead: x.s.kind === 'team' ? crest({ logo: x.s.image, short: x.s.short, color: x.s.color }, 32) : avatar({ photo: x.s.image, name: RV.fmt.name(x.s.name) }, { color: x.s.color }, 32), title: x.c.title || 'Highlight', sub: [x.s.short, x.c.at && x.c.at.day].filter(Boolean).join(', '), href: href('story', { subject: x.s.key, at: x.i }), trail: h('span.row__go', null, icon('play')) })))));
  if (!subs.length && !games.length) out.push(empty({ icon: 'watch', title: 'No highlights yet', text: 'Follow a team and its clips will show up here.', action: { label: 'Find a team', href: href('search') } }));
  out.push(stamp(st));
  return out;
}

/* ============================================================ My teams: everything followed, in one place */
async function teams() {
  const td = await DK.ask(() => RV.today({})), mine = await myTeams(td), fol = RV.follows.all();
  const players = (fol.players || []).filter(p => follows.is(follows.key('player', p), true)).concat(follows.added('player').filter(p => !(fol.players || []).some(x => x.id === p.id)));
  return [pageHeader({ title: 'My teams' }),
    section('Teams', { aside: plural(mine.length, 'team') }, mine.length ? h('div.stack', null, mine.map(teamTicket)) : empty({ icon: 'star', title: 'No teams yet', text: 'Open a team and press Follow.' })),
    section('Players', { aside: plural(players.length, 'player') }, players.length ? group(players.map(p => { const nm = p.name && p.name.full ? p.name : RV.fmt.name(p.name); return row({ lead: avatar({ photo: p.photo, name: nm, jersey: p.jersey }, p.team || { color: p.color }, 44), title: nm.full, sub: p.teamAbbr || (p.team && p.team.short) || null, href: link.player(p) }); })) : group(note('Open a player and press Follow.'))),
    section('Add or remove', null, group(note('Open any team or player and use the Follow button. In this review build the change is kept until the tab is closed.')), foot('Find a team or player', href('search', { focus: '1' })))];
}

/* ============================================================ Story viewer */
async function viewer() {
  const reel = Q.get('reel'), subj = Q.get('subject');
  let clips = [], title = 'Highlights', face = null, lead = null, gameOf = null;
  if (reel) { const p = reel.split('/'); const r = await DK.ask(() => RV.gameReel(p[0], p[1])); clips = r.clips || []; gameOf = r.game; title = r.game ? (DK.teamName(r.game.away) + ' at ' + DK.teamName(r.game.home)) : 'Game highlights'; face = r.game && r.game.home; lead = r.game ? crest(r.game.home, 32) : null; }
  else { const s = await DK.ask(() => RV.stories()); const sub = (s.subjects || []).find(x => x.key === subj) || (s.subjects || [])[0]; if (sub) { clips = sub.clips; title = sub.name; face = { color: sub.color }; lead = sub.kind === 'team' ? crest({ logo: sub.image, short: sub.short, color: sub.color }, 32) : avatar({ photo: sub.image, name: RV.fmt.name(sub.name) }, { color: sub.color }, 32); } }
  const close = () => { if (history.length > 1 && document.referrer) history.back(); else location.href = href('today'); };
  if (!clips.length) return [pageHeader({}), empty({ icon: 'watch', title: 'No highlights yet', text: 'Clips show up here soon after a game ends.', action: { label: 'Back to Today', href: href('today') } })];
  const P = DK.colour.paint(face), start = Math.min(clips.length - 1, Math.max(0, +(Q.get('at') || 0)));
  let i = start, paused = Q.get('hold') === '1', muted = true, timer = 0;
  const bars = h('div.viewer__bars', null, clips.map(() => h('span.viewer__bar', null, h('span.viewer__fill'))));
  const name = h('span.viewer__name', { text: title }), age = h('span.viewer__age');
  const stage = h('div.viewer__stage'), cap = h('p.viewer__caption'), ctx = h('p.viewer__context');
  const ctl = (ic, label, fn) => { const b = h('button.viewer__ctl', { type: 'button' }, icon(ic), h('span', { text: label })); b.addEventListener('click', e => { e.stopPropagation(); fn(b); }); return b; };
  const setCtl = (b, ic, label) => { b.textContent = ''; add(b, [icon(ic), h('span', { text: label })]); };
  const pauseBtn = ctl(paused ? 'play' : 'pause', paused ? 'Play' : 'Pause', () => setPaused(!paused));
  const soundBtn = ctl('mute', 'Muted', b => { muted = !muted; setCtl(b, muted ? 'mute' : 'sound', muted ? 'Muted' : 'Sound'); const v = stage.querySelector('video'); if (v) v.muted = muted; });
  const open = button('Open game', { kind: 'paper', block: true, href: '#' });
  const box = h('div.viewer' + (paused ? '.is-paused' : ''), { style: DK.paintVars(P), role: 'dialog', 'aria-label': 'Highlights' }, stage,
    h('div.viewer__top', null, bars, h('div.viewer__headrow', null, lead ? h('span.viewer__lead', null, lead) : null, h('div.viewer__who', null, name, age), pauseBtn, soundBtn, ctl('close', 'Close', close))),
    h('div.viewer__zones', null, h('button.viewer__zone', { type: 'button', 'aria-label': 'Previous clip', onclick: () => go(i - 1) }), h('button.viewer__zone', { type: 'button', 'aria-label': 'Next clip', onclick: () => go(i + 1) })),
    h('div.viewer__bottom', null, cap, ctx, open));
  function setPaused(p) { paused = p; box.classList.toggle('is-paused', p); setCtl(pauseBtn, p ? 'play' : 'pause', p ? 'Play' : 'Pause'); const v = stage.querySelector('video'); if (v) { if (p) v.pause(); else v.play().catch(() => {}); } clearTimeout(timer); if (!p) arm(); }
  function arm() { clearTimeout(timer); if (paused) return; timer = setTimeout(() => go(i + 1), Math.max(4, clips[i].duration || 8) * 1000); }
  function go(n) {
    if (n >= clips.length) { close(); return; } if (n < 0) n = 0; i = n; const c = clips[i];
    bars.querySelectorAll('.viewer__bar').forEach((b, k) => { b.classList.toggle('is-done', k < i); b.classList.remove('is-now'); if (k === i) { void b.offsetWidth; b.classList.add('is-now'); b.style.setProperty('--clip', Math.max(4, c.duration || 8) + 's'); } });
    age.textContent = [c.at && c.at.day, c.caption && c.caption.text].filter(Boolean).join(', ');
    cap.textContent = c.title || 'Highlight';
    ctx.textContent = c.caption ? [c.caption.periodLabel + ' ' + c.caption.clock, 'score ' + c.caption.awayScore + ' to ' + c.caption.homeScore].join(', ') : plural(clips.length, 'clip') + ', ' + (i + 1) + ' of ' + clips.length;
    open.setAttribute('href', c.gameId ? href('game', { league: c.league, id: c.gameId }) : href('today')); open.hidden = !c.gameId;
    /* the surface under the video: team colour mesh with the clip title, shown until (or instead of) the video */
    swap(stage, [h('div.viewer__holder', null, icon('play'), h('span.viewer__holdtitle', { text: c.title || 'Highlight' }))]);
    if (c.poster) { const im = h('img.viewer__poster', { alt: '' }); im.onerror = () => im.remove(); im.src = c.poster; stage.appendChild(im); }
    if (c.mp4) { const v = h('video.viewer__video', { playsinline: true, preload: 'auto' }); v.muted = muted; v.onerror = () => v.remove(); v.addEventListener('ended', () => go(i + 1)); v.addEventListener('loadeddata', () => { if (!paused) v.play().catch(() => {}); }); v.style.visibility = 'hidden'; v.addEventListener('playing', () => { v.style.visibility = 'visible'; }); v.src = c.mp4; stage.appendChild(v); }
    arm();
  }
  /* hold to pause, swipe down to close; each also has a button */
  let holdT = 0, y0 = null, held = false;
  box.addEventListener('pointerdown', e => { y0 = e.clientY; held = false; holdT = setTimeout(() => { held = true; if (!paused) { setPaused(true); box.dataset.held = '1'; } }, 220); });
  box.addEventListener('pointerup', e => { clearTimeout(holdT); if (box.dataset.held) { delete box.dataset.held; setPaused(false); } if (y0 != null && e.clientY - y0 > 120) close(); y0 = null; });
  box.addEventListener('click', e => { if (held) { e.stopPropagation(); e.preventDefault(); held = false; } }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); if (e.key === 'ArrowRight') go(i + 1); if (e.key === 'ArrowLeft') go(i - 1); if (e.key === ' ') setPaused(!paused); });
  go(start);
  return [box];
}

DK.screens = { today, game, team, player, search, unrivaled, stats, watch, teams, viewer };
const SK = { today: () => [pageHeader({ large: true, title: 'Today', sub: longDate(new Date().toLocaleDateString('en-CA')) }), searchField({ link: href('search', { focus: '1' }) }), section('My teams', { aside: h('span.btn.btn--paper', { text: 'All' }) }, skeleton('lead', 2)), section('Games', null, skeleton('seg', 4))], game: () => [skeleton('duel'), skeleton('rows', 4)], team: () => [skeleton('hero'), skeleton('rows', 2), skeleton('tiles', 3)], player: () => [skeleton('hero'), skeleton('rows', 5)], search: () => [skeleton('rows', 5)], unrivaled: () => [skeleton('hero'), skeleton('rows', 4)], stats: () => [skeleton('tiles', 3), skeleton('rows', 6)], watch: () => [skeleton('rows', 6)], teams: () => [skeleton('tickets', 6)] };
const screenName = document.body.getAttribute('data-screen');
if (screenName && DK.screens[screenName]) DK.mount({ tab: document.body.getAttribute('data-tab'), bar: screenName !== 'viewer', skeleton: SK[screenName], build: DK.screens[screenName] });
})(window);
