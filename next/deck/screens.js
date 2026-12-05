/* RIVL Deck: the screens. Each one asks RV for a model and assembles components from components.js.
   Nothing here draws its own element styles, and no number is written by hand: every value comes from RV. */
(function (root) {
'use strict';
const DK = root.DK, RV = root.RV, { h, add, has, href, link, icon, crest, avatar, live, button, follow, seg, section, group, row, figures, note, scoreRow, tile, ticket, scoreCard, duel, hero, answer, story, table, pageHeader, searchField, skeleton, empty, stamp } = DK;
const Q = DK.q;
const defs = () => { const o = {}; RV.stats.defs().forEach(d => { o[d.key] = d; }); return o; };
const longDate = ymd => new Date(ymd + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : (many || one + 's'));
const versus = (g, teamId) => { const home = !!(g.home && g.home.id === teamId), opp = home ? g.away : g.home; return (g.neutral || home ? 'vs ' : 'at ') + DK.teamName(opp); };
const ab = tm => (tm && !tm.tbd && (tm.abbr || tm.short)) || 'TBD';
const notFound = (what, m) => [pageHeader({}), empty({ icon: 'search', title: what + ' is not here yet', text: RV.isFixtures() ? 'The sample data holds a few pages only. On a phone with a connection this page loads live.' : (m && m.error && m.error.message) || 'Nothing came back for this page.', action: { label: 'Back to Today', href: href('today') } })];
const foot = (label, url, onclick) => button(label, { kind: 'paper', block: true, href: url, onclick: onclick });
/* swap the children of a holder in place: used by segmented controls */
const swap = (holder, nodes) => { holder.textContent = ''; add(holder, nodes); };

/* the last result: plain text, or one button with a play mark when the game has highlights */
function lastLine(last, tm) {
  const text = 'Last: ' + last.text + ' ' + versus(last.game, tm.id);
  return last.hasHighlights ? h('div.card__foot', null, button(text, { icon: 'play', href: link.reel(last.game), aria: 'Play highlights. ' + text })) : h('span.card__sub', { text: text });
}
/* ============================================================ Today */
function teamTicket(m) {
  const tm = m.team, lines = [];
  if (m.state === 'live' && m.live) {
    const g = m.live;
    lines.push(h('span.card__sub', null, live(DK.clockText(g)), g.tv && g.tv.label ? ', ' + g.tv.label : null));
    lines.push(h('span.card__line.card__line--score', null, ab(g.away), h('b.num', { text: g.away && g.away.score != null ? g.away.score : 0 }), ab(g.home), h('b.num', { text: g.home && g.home.score != null ? g.home.score : 0 })));
  } else if (m.next) {
    const g = m.next, off = { postponed: 'Postponed', cancelled: 'Cancelled', suspended: 'Suspended', delayed: 'Delayed' }[g.status];
    lines.push(h('span.card__line', { text: (off ? off + ', ' : '') + (g.start ? g.start.text : 'Date not set') }));
    lines.push(h('span.card__sub', { text: [versus(g, tm.id), g.tv && g.tv.label, g.neutral ? 'neutral site' : null].filter(Boolean).join(', ') }));
  } else lines.push(h('span.card__line', { text: m.note || 'No game scheduled' }));
  if (m.last) lines.push(lastLine(m.last, tm));
  return ticket({ team: tm, record: m.record && m.record.text, label: tm.gender || tm.leagueLabel, lines: lines,
    href: m.state === 'live' && m.live ? link.game(m.live) : link.team(tm) });
}
/* a league's games as one paper block. A college Saturday can hold 150 games, so a long list opens with the
   followed and featured games and the rest wait behind one button inside the block. */
function leagueBlock(l) {
  const c = l.counts || {}, aside = !l.games.length ? null : [c.live ? c.live + ' live' : null, plural(c.total != null ? c.total : l.games.length, 'game')].filter(Boolean).join(', ');
  const head = h('div.row.row--head', null, h('span.row__body', null, h('h3.row__title', { text: l.label })), aside ? h('span.row__value', { text: aside }) : null);
  if (!l.games.length) return group(head, note(l.note || 'No games.'));
  const LIMIT = 8, feat = new Set(l.featuredIds || []);
  let first = l.games, rest = [];
  if (l.games.length > LIMIT) { first = l.games.filter(g => g.followed || feat.has(g.id) || g.status === 'live').slice(0, LIMIT); if (first.length < 4) first = l.games.slice(0, LIMIT); rest = l.games.filter(g => first.indexOf(g) < 0); }
  const g = group(head, first.map(x => scoreRow(x)));
  if (rest.length) { const more = h('button.row.row--foot', { type: 'button' }, h('span.row__body', null, h('span.row__title', { text: 'All ' + l.games.length + ' ' + l.label + ' games' })), h('span.row__go', null, icon('next'))); more.addEventListener('click', () => { more.remove(); add(g, rest.map(x => scoreRow(x))); }); g.appendChild(more); }
  return g;
}
async function today() {
  let date = sessionStorage.getItem('dk:day') || null;
  const m = await DK.ask(() => RV.today(date ? { date: date } : {}));
  const st = await DK.ask(() => RV.stories());
  const out = [pageHeader({ large: true, title: m.isToday ? 'Today' : m.day.day, sub: longDate(m.date), action: button('My teams', { icon: 'sliders', kind: 'paper', href: href('search') }) }),
    searchField({ link: href('search', { focus: '1' }) })];
  if (m.error && m.empty) { out.push(section('Games', null, empty({ title: 'Scores did not load', text: 'Check the connection and try again.', action: { label: 'Try again', onclick: () => location.reload() } }))); return out; }

  /* My teams: the first block, and the one loud thing when a followed team is playing */
  if (m.myTeams.length) {
    const offNote = lk => { const l = m.leagues.find(x => x.league === lk); return l && !l.inSeason ? 'Off-season' : null; };
    const all = m.myTeams.map(x => teamTicket(Object.assign({ note: offNote(x.team.league) }, x)));
    const rest = h('div.stack', { hidden: true }, all.slice(4)), stack = h('div.stack', null, all.slice(0, 4));
    const btn = all.length > 4 ? foot('All ' + all.length + ' teams', null, () => { rest.hidden = false; btn.remove(); }) : null;
    out.push(section('My teams', { aside: m.myTeams.some(x => x.state === 'live') ? 'Playing now first' : null, primary: true }, stack, rest, btn));
  } else out.push(section('My teams', null, empty({ icon: 'star', title: 'Follow a team to see it here', text: 'Its record, next game and last result will sit at the top of this screen.', action: { label: 'Find a team', href: href('search') } })));

  if (st.subjects && st.subjects.length) out.push(section('Highlights', { aside: plural(st.subjects.filter(s => s.unseen).length, 'new', 'new') }, h('div.shelf', null, st.subjects.map(s => story(s)))));

  /* Games: one day switch, then one paper block per league */
  const days = [['-1', 'Yesterday'], ['0', 'Today'], ['1', 'Tomorrow']].map(d => ({ key: d[0], label: d[1] }));
  const base = RV.fmt.whenDay(m.date), todayYmd = RV.fmt.whenDay(new Date().toISOString().slice(0, 10));
  const shift = (ymd, n) => new Date(Date.parse(ymd + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const realToday = m.isToday ? m.date : null;
  const active = m.isToday ? '0' : m.day.relative === 'Yesterday' ? '-1' : m.day.relative === 'Tomorrow' ? '1' : null;
  const go = ymd => { if (ymd) sessionStorage.setItem('dk:day', ymd); else sessionStorage.removeItem('dk:day'); location.reload(); };
  const picker = h('input', { type: 'date', hidden: true, 'aria-label': 'Pick a date', value: m.date, onchange: e => go(e.target.value) });
  const cal = button(m.day.weekday + ', ' + m.day.date, { icon: 'calendar', kind: 'paper', onclick: () => { picker.hidden = false; try { picker.showPicker(); } catch (e) { picker.focus(); } } });
  const anchor = sessionStorage.getItem('dk:today') || realToday || m.date; if (realToday) sessionStorage.setItem('dk:today', realToday);
  cal.setAttribute('aria-label', 'Pick a date. Showing ' + m.day.weekday + ', ' + m.day.date);
  out.push(section('Games', { aside: cal },
    seg(days, active, k => go(k === '0' ? null : shift(anchor, +k)), 'Day'), picker,
    m.leagues.map(leagueBlock)));

  /* Top scorers: three tiles, value printed on each */
  if (m.topScorers.length) {
    const d = defs(), holder = h('div.set');
    const draw = lk => { const g = m.topScorers.find(x => x.league === lk) || m.topScorers[0]; swap(holder, g.rows.map(r => tile({ player: r.player, team: r.team, corner: r.rank, meta: [r.player.position, r.team && r.team.abbr].filter(Boolean).join(', '), value: r.text, unit: 'PPG', href: link.player(r.player) }))); };
    draw(m.topScorers[0].league);
    out.push(section('Top scorers', { aside: 'Points per game' }, seg(m.topScorers.map(g => ({ key: g.league, label: g.label.replace(' College', '') })), m.topScorers[0].league, draw, 'League'), holder, foot('All leaders', href('stats'))));
  }
  /* Top recruits: a shelf of five */
  if (m.topRecruits.length) {
    const holder = h('div.shelf');
    const draw = k => { const g = m.topRecruits.find(x => x.gender === k) || m.topRecruits[0];
      swap(holder, g.rows.map(r => tile({ player: { name: r.name, photo: r.photo, jersey: null }, team: r.committedTo && r.committedTo.team, corner: r.rank, meta: [r.position, r.height].filter(Boolean).join(', '), value: null, unit: null })).map((c, i) => { add(c.querySelector('.card__plate'), h('span.card__meta', { text: g.rows[i].committed && g.rows[i].committedTo ? g.rows[i].committedTo.name : (g.rows[i].school || g.rows[i].status) })); return c; })); };
    draw(m.topRecruits[0].gender);
    out.push(section('Top recruits', { aside: 'Class of ' + m.topRecruits[0].cls }, seg(m.topRecruits.map(g => ({ key: g.gender, label: g.genderLabel })), m.topRecruits[0].gender, draw, 'Boys or girls'), holder, foot('All recruits', href('stats', { view: 'recruits' }))));
  }
  out.push(stamp(m));
  return out;
}

/* ============================================================ Game */
const UNIT = { pts: 'PTS', reb: 'REB', ast: 'AST', stl: 'STL', blk: 'BLK' };
function injuryRows(list, teamOf) {
  return list.map(i => row({ lead: avatar(i.player, teamOf(i), 44), title: i.player.name.full, sub: [teamOf(i) && teamOf(i).short, i.detail, i.returnDate ? 'back ' + i.returnDate.day : null].filter(Boolean).join(', '), value: i.status, plain: true, href: link.player(i.player) }));
}
async function game() {
  const lk = Q.get('league') || 'nba', id = Q.get('id') || '401909952';
  const m = await DK.ask(() => RV.game(lk, id));
  if (m.empty) return notFound('This game', m);
  const g = m.header, out = [pageHeader({ title: g.leagueLabel }), duel(g)];
  if (m.highlights && m.highlights.length) out.push(h('div.sec', null, button('Watch the highlights, ' + plural(m.highlights.length, 'clip'), { icon: 'play', kind: 'primary', block: true, href: link.reel(g) })));

  if (m.lineScore) {
    const ls = m.lineScore, cols = ls.periods.map((p, i) => ({ key: 'p' + i, label: p })).concat([{ key: 't', label: 'Total' }]);
    const mk = (tm, arr, tot) => { const s = { t: tot }; arr.forEach((v, i) => { s['p' + i] = v; }); return { lead: h('span.tbl__name', null, tm.short || tm.name), stats: s, strong: tm.winner }; };
    out.push(section('Line score', null, group(table({ lead: 'Team', columns: cols, rows: [mk(g.away, ls.away, ls.awayTotal), mk(g.home, ls.home, ls.homeTotal)], pin: 't', label: 'Line score' }))));
  }
  const ld = m.leaders;
  if (ld && (ld.home.length || ld.away.length)) {
    const mk = (list, tm) => list.slice(0, 3).map(x => tile({ player: x.player, team: tm, meta: tm.short + ', ' + x.label.toLowerCase(), value: x.text, unit: UNIT[x.key] || x.label, href: link.player(x.player) }));
    const hp = DK.colour.paint(g.home);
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
  const info = [m.venue && m.venue.name ? row({ title: 'Where', value: [m.venue.name, m.venue.city].filter(Boolean).join(', '), plain: true }) : null, m.tv && m.tv.label ? row({ title: 'Watch on', value: m.tv.label, plain: true }) : null, m.odds && m.odds.text ? row({ title: 'Line', value: m.odds.text, plain: true }) : null].filter(Boolean);
  if (info.length) out.push(section('Game details', null, group(info)));
  out.push(stamp(m));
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
  else if (m.next) { const g = m.next; ans = answer('Next game', [h('p.card__title.is-long', { text: g.start ? g.start.text : 'Date not set' }), h('p.card__sub', { text: [versus(g, tm.id), g.venue && g.venue.name, g.tv && g.tv.label ? 'on ' + g.tv.label : null, g.neutral ? 'neutral site' : null].filter(Boolean).join(', ') })]); }
  else if (m.last) ans = answer('Last game', scoreRow(m.last.game, { day: true, big: true }));
  else ans = answer('Next game', h('p.card__sub', { text: 'No game scheduled.' }));
  if (m.last && (m.live || m.next)) ans.push(lastLine(m.last, tm));
  const kicker = (tm.name || '').replace(tm.short || '', '').trim() || tm.leagueLabel;
  const out = [pageHeader({ title: tm.leagueLabel }), hero({ team: tm, kicker: kicker, title: tm.short || tm.name, big: rec.text, bigLabel: 'Record',
    sub: [m.header.rank ? 'No. ' + m.header.rank : null, m.header.standingText || tm.leagueLabel].filter(Boolean).join(', '), followed: tm.followed, answer: ans })];

  const figs = [{ label: 'Overall', value: rec.text }, { label: 'Home', value: rec.home }, { label: 'Road', value: rec.road }, { label: 'Neutral', value: rec.neutral }];
  const more = [{ label: 'Conference', value: rec.conference }, { label: 'Last 10', value: rec.last10 }, { label: 'Streak', value: rec.streak && rec.streak.text }].concat((m.teamStats || []).filter(s => s.key === 'margin').map(s => ({ label: 'Margin', value: s.text })));
  out.push(section('Record', { aside: m.header.streakText }, group(figures(figs), figures(more.filter(x => has(x.value)), { columns: 4 }))));

  if (m.leaders && m.leaders.length) out.push(section('Leaders', { aside: 'Per game' }, h('div.set', null, m.leaders.slice(0, 3).map(x => tile({ player: x.player, team: tm, meta: x.label, value: x.text, unit: UNIT[x.key], href: link.player(x.player) }))),
    m.leadersPartial ? h('div.group', null, note('Only players among the national scoring leaders are counted.')) : null));

  if (m.roster && m.roster.length) {
    const cards = m.roster.map(r => tile({ player: r.player, team: tm, meta: [r.player.position, r.height, r.classYear].filter(Boolean).slice(0, 2).join(', '), value: r.stats && r.stats.pts != null ? RV.fmt.stat(r.stats.pts, 'num') : null, unit: r.stats && r.stats.pts != null ? 'PPG' : null, href: link.player(r.player) }));
    const first = h('div.set', null, cards.slice(0, 9)), rest = h('div.set', { hidden: true }, cards.slice(9));
    const btn = cards.length > 9 ? foot('All ' + cards.length + ' players', null, () => { rest.hidden = false; btn.remove(); }) : null;
    out.push(section('Roster', { aside: plural(cards.length, 'player') }, first, rest, btn));
  }
  if (m.schedule && m.schedule.length) {
    const sc = m.schedule, at = Math.max(0, sc.findIndex(s => s.game.status !== 'final')), from = Math.max(0, (at < 0 ? sc.length : at) - 2);
    const holder = h('div.group'); const draw = all => swap(holder, (all ? sc : sc.slice(from, from + 5)).map(s => scoreRow(s.game, { day: true })));
    draw(false); const btn = sc.length > 5 ? foot('All ' + sc.length + ' games', null, () => { draw(true); btn.remove(); }) : null;
    out.push(section('Schedule', null, holder, btn));
  }
  const inj = m.injuries || [];
  out.push(section(inj.length ? 'Injuries, ' + inj.length : 'Injuries', null, group(inj.length ? injuryRows(inj, () => null) : note('No injuries reported.'))));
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
  const c = scoreCard(e.team, { paint: DK.colour.paint(e.team), big: big, small: true, compact: true, meta: [e.record, e.rank ? 'No. ' + e.rank : null].filter(Boolean).join(', ') });
  add(c.querySelector('.card__plate'), h('span.card__sub', { text: gameLine(e) }));
  return c;
}
function results(ix, q) {
  const n = norm(q), words = n.split(' ');
  const hits = ix.teams.filter(e => { const s = norm(e.team.short), f = norm(e.team.name); return s === n || f.startsWith(n) || s.split(' ').some(w => w === n) || (n.length > 2 && s.startsWith(n)); });
  const exact = hits.filter(e => norm(e.team.short) === n || norm(e.team.location) === n);
  const out = [];
  const order = list => list.slice().sort((a, b) => (b.team.followed ? 1 : 0) - (a.team.followed ? 1 : 0) || (a.team.gender === 'Women' ? -1 : 1));
  if (exact.length && exact.every(e => e.team.gender)) {
    /* one school: its programmes side by side. Followed first, otherwise Women then Men. */
    const pair = order(exact).slice(0, 2);
    out.push(section(exact[0].team.short, { aside: plural(pair.length, 'team') }, h('div.set.set--2', null, pair.map(e => teamDoor(e, e.team.gender)))));
    const ids = new Set(pair.map(e => e.team.league + '/' + e.team.id));
    const pl = ix.players.filter(r => r.team.id && ids.has(r.team.league + '/' + r.team.id)).slice(0, 5);
    if (pl.length) out.push(section('Players', null, group(pl.map(r => row({ lead: avatar(r.player, r.team, 44), title: r.player.name.full, sub: [r.player.position, r.team.short, r.team.leagueLabel].filter(Boolean).join(', '), value: r.text, href: link.player(r.player) })))));
  } else if (hits.length > 1) {
    /* more than one school: one ticket each, so every choice stays above the keyboard */
    out.push(section('Which one?', { aside: plural(hits.length, 'team') + ' match' }, h('div.stack', null, hits.slice().sort((a, b) => a.team.short.localeCompare(b.team.short) || (a.team.gender === 'Women' ? -1 : 1)).slice(0, 4).map(e =>
      ticket({ team: e.team, record: e.team.gender || e.team.leagueLabel, label: e.record, title: e.team.name, lines: [h('span.card__sub', { text: [e.rank ? 'No. ' + e.rank : null, gameLine(e)].filter(Boolean).join(', ') })] })))));
  } else if (hits.length === 1) {
    const e = hits[0]; out.push(section('Team', null, h('div.set.set--2', null, teamDoor(e, e.team.gender || e.team.leagueLabel))));
  }
  const pl = ix.players.filter(r => norm(r.player.name.full).split(' ').some(w => w.startsWith(n)) || norm(r.player.name.full).startsWith(n)).slice(0, 6);
  if (pl.length) out.push(section('Players', null, group(pl.map(r => row({ lead: avatar(r.player, r.team, 44), title: r.player.name.full, sub: [r.player.position, r.team.short, r.team.leagueLabel].filter(Boolean).join(', '), value: r.text, href: link.player(r.player) })))));
  if (!out.length) out.push(section('No match', null, empty({ icon: 'search', title: 'Nothing matches "' + q + '"', text: 'Try a school, a team or a player name.' })));
  return out;
}
function doors() {
  return h('div.set.set--2', null, [['Teams', 'team', href('stats', { view: 'standings' })], ['Players', 'person', href('stats')], ['Leaders', 'rank', href('stats')], ['Recruits', 'star', href('stats', { view: 'recruits' })]].map(d => button(d[0], { icon: d[1], kind: 'paper', block: true, href: d[2] })));
}
async function search() {
  const ix = await searchIndex(); let q = Q.get('q') || '';
  const holder = h('div'), topSlot = h('div');
  const zero = () => {
    const rec = DK.recent.all(), fol = RV.follows.all(), out = [];
    out.push(section('Recent', null, rec.length ? [group(rec.map(r => row({ lead: r.kind === 'team' ? crest(r.team, 44) : avatar(r.player, r.team, 44), title: r.title, sub: r.sub, href: r.href }))), foot('Clear recent', null, () => { DK.recent.clear(); draw(); })]
      : group(note('Teams, players and games you open will be listed here.'))));
    const mine = ix.today.myTeams || [];
    if (mine.length || (fol.players || []).length) out.push(section('My teams and players', null, h('div.shelf', null,
      mine.map(x => h('a.story', { href: link.team(x.team) }, h('span.story__ring.story__ring--team', null, crest(x.team, 44)), h('span.story__name', { text: x.team.short }))),
      (fol.players || []).map(p => h('a.story', { href: link.player(p) }, h('span.story__ring', null, avatar({ photo: p.photo, name: RV.fmt.name(p.name) }, { color: p.color }, 64)), h('span.story__name', { text: RV.fmt.name(p.name).last }))))));
    out.push(section('Browse', null, doors()));
    out.push(section('Try', null, group(['South Carolina', 'Carolina', 'Duke'].map(x => row({ lead: h('span.row__go', null, icon('search')), title: x, href: href('search', { q: x }) })))));
    return out;
  };
  const draw = () => { swap(topSlot, q ? null : pageHeader({ large: true, title: 'Search' })); swap(holder, q ? results(ix, q) : zero()); };
  let timer = 0;
  const field = searchField({ value: q, oninput: v => { clearTimeout(timer); timer = setTimeout(() => { q = v; draw(); }, 120); }, onsubmit: v => { q = v; draw(); } });
  draw();
  if (Q.get('focus') === '1') setTimeout(() => field.querySelector('input').focus(), 0);
  return [topSlot, h('div', { style: { 'padding-top': q ? 'calc(env(safe-area-inset-top, 0px) + var(--s-16))' : null } }, field), holder, Q.get('kb') === '1' ? h('div.kb', { 'aria-hidden': 'true', text: 'Keyboard area, 300 px (stand-in for review)' }) : null];
}

/* ============================================================ Unrivaled hub */
async function unrivaled() {
  const inSeason = Q.get('v') === 'inseason';
  const m = await DK.ask(() => RV.unrivaled(inSeason ? { fixture: 'inseason' } : {}));
  if (m.empty) return notFound('Unrivaled', m);
  const nn = m.hub && m.hub.nextNight, d = defs();
  const league = { name: 'Unrivaled', short: 'Unrivaled', abbr: 'UNR', color: null, logo: null, leagueLabel: 'Unrivaled' };
  const ans = nn ? answer(m.inSeason ? 'Next games' : 'Opening night', [h('p.card__title.is-long', { text: nn.day ? nn.day.text : 'Date not set' }), h('p.card__sub', { text: [nn.name, nn.arena, nn.city].filter(Boolean).join(', ') }), nn.games.map(g => scoreRow(g, { bare: true }))]) : null;
  const out = [pageHeader({ title: 'Women, 3 on 3' }), hero({ team: league, plain: true, kicker: 'Season ' + m.season, title: 'Unrivaled', big: String(m.clubs.length), bigLabel: 'Clubs', sub: m.inSeason ? 'In season' : 'Before the season', answer: ans })];
  out.push(section('Clubs', { aside: m.inSeason ? 'Record' : 'Ranked by power' }, h('div.set.set--2', null, m.clubs.slice().sort((a, b) => (a.rank || 99) - (b.rank || 99)).map(c => scoreCard(c.team, { paint: DK.colour.paint(c.team), big: m.inSeason && c.record ? c.record : RV.fmt.stat(c.power, 'num'), small: true, compact: true, tag: m.inSeason ? null : 'Power', meta: [c.rank ? 'No. ' + c.rank : null, c.team.followed ? 'following' : null].filter(Boolean).join(', ') })))));
  if (m.inSeason && m.standings.length) {
    const cols = [{ key: 'w', label: 'W' }, { key: 'l', label: 'L' }, { key: 'pct', label: 'PCT' }, { key: 'gb', label: 'GB' }, { key: 'pf', label: 'PF' }, { key: 'pa', label: 'PA' }, { key: 'strk', label: 'Streak' }];
    out.push(section('Standings', null, group(table({ lead: 'Club', columns: cols, pin: 'w', label: 'Standings', rows: m.standings.map(s => ({ lead: s.position + '  ' + s.team.name, stats: { w: s.wins, l: s.losses, pct: s.pct.text, gb: s.gamesBehind, pf: s.pointsFor, pa: s.pointsAgainst, strk: s.streak && s.streak.text }, blank: 'None', strong: s.team.followed })) }))));
  }
  if (m.leaders && m.leaders.groups.length) {
    const holder = h('div.set'), gs = m.leaders.groups.slice(0, 3);
    const draw = k => { const g = gs.find(x => x.key === k) || gs[0]; swap(holder, g.rows.slice(0, 3).map(r => tile({ player: r.player.name ? r.player : { name: r.player }, team: r.team, corner: r.rank, meta: r.team && r.team.short, value: r.text, unit: UNIT[g.key] || g.label }))); };
    draw(gs[0].key);
    out.push(section('Leaders', { aside: m.leaders.basis }, seg(gs.map(g => ({ key: g.key, label: g.label })), gs[0].key, draw, 'Stat'), holder));
  }
  if (m.inSeason && m.hub.recent && m.hub.recent.length) out.push(section('Results', null, group(m.hub.recent.slice(0, 4).map(g => scoreRow(g, { day: true })))));
  if (m.note) out.push(h('div.sec', null, group(note(m.note))));
  out.push(stamp(m));
  return out;
}

/* ============================================================ Stats (leaders): top five as a shelf, then rows */
async function stats() {
  let lk = sessionStorage.getItem('dk:league') || 'nba', st = 'pts';
  const holder = h('div');
  const draw = async () => {
    const m = await DK.ask(() => RV.leaders(lk, { stat: st, limit: 15 }));
    if (m.empty) { swap(holder, section('Leaders', null, empty({ title: 'No leaders yet', text: 'They appear once games have been played.' }))); return; }
    swap(holder, [section(m.stat.long || m.stat.label, { aside: [m.season, m.seasonFinal ? 'final' : null].filter(Boolean).join(', ') },
      seg(m.stats.slice(0, 4).map(s => ({ key: s.key, label: s.label })), st, k => { st = k; draw(); }, 'Stat'),
      h('div.shelf', null, m.rows.slice(0, 5).map(r => tile({ player: r.player, team: r.team, corner: r.rank, meta: [r.player.position, r.team && r.team.abbr].filter(Boolean).join(', '), value: r.text, unit: m.stat.label, href: link.player(r.player) }))),
      group(m.rows.slice(5).map(r => row({ rank: r.rank, lead: avatar(r.player, r.team, 44), title: r.player.name.full, sub: [r.player.position, r.team && r.team.short].filter(Boolean).join(', '), value: r.text, href: link.player(r.player) }))),
      m.qualifier && m.qualifier.text ? h('div.group', null, note(m.qualifier.text)) : null), stamp(m)]);
  };
  await draw();
  return [pageHeader({ large: true, title: 'Stats', sub: 'Leaders' }), seg(RV.leagues().filter(l => l.key !== 'unrivaled').slice(0, 4).map(l => ({ key: l.key, label: l.label.replace(' College', '') })), lk, k => { lk = k; sessionStorage.setItem('dk:league', k); draw(); }, 'League'), holder];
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
    h('div.viewer__top', null, bars, h('div.viewer__headrow', null, lead, h('div.viewer__who', null, name, age), pauseBtn, soundBtn, ctl('close', 'Close', close))),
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

DK.screens = { today, game, team, player, search, unrivaled, stats, viewer };
const SK = { today: () => [skeleton('rows', 1), skeleton('tickets', 4)], game: () => [skeleton('duel'), skeleton('rows', 4)], team: () => [skeleton('hero'), skeleton('rows', 2), skeleton('tiles', 3)], player: () => [skeleton('hero'), skeleton('rows', 5)], search: () => [skeleton('rows', 5)], unrivaled: () => [skeleton('hero'), skeleton('rows', 4)], stats: () => [skeleton('tiles', 3), skeleton('rows', 6)] };
const name = document.body.getAttribute('data-screen');
if (name && DK.screens[name]) DK.mount({ tab: document.body.getAttribute('data-tab'), bar: name !== 'viewer', skeleton: SK[name], build: DK.screens[name] });
})(window);
