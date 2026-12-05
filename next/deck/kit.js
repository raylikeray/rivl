/* RIVL Deck: the kit page. Every token and every component, drawn twice: light and dark. Data comes from RV. */
(function () {
'use strict';
const DK = window.DK, RV = window.RV, { lead, choice, flow, bars, sheet, name, score, h, add, icon, crest, avatar, live, button, follow, seg, section, group, row, figures, note, scoreRow, tile, ticket, duel, hero, answer, story, table, pageHeader, searchField, bottomBar, skeleton, empty } = DK;
const C = DK.colour, r2 = n => (Math.round(n * 100) / 100).toFixed(2);
function tokens(scope) {
  const cs = getComputedStyle(scope), v = k => cs.getPropertyValue(k).trim(), rgb = k => C.hex2rgb(v(k));
  const pair = (a, b) => r2(C.ratio(rgb(a), rgb(b))) + ' to 1';
  const neutrals = ['--ground', '--paper', '--well', '--text', '--text-2', '--line', '--live'].map(k => h('div.row', null, h('span.chip', { style: { background: 'var(' + k + ')', width: '44px', flex: 'none' } }), h('span.row__body', null, h('span.row__title', { text: k.slice(2) }), h('span.row__sub', { text: v(k) }))));
  const measured = [['Paper on ground (section edge)', '--paper', '--ground'], ['Well on paper', '--well', '--paper'], ['Text on paper', '--text', '--paper'], ['Text on ground', '--text', '--ground'], ['Quiet text on paper', '--text-2', '--paper'], ['Quiet text on ground', '--text-2', '--ground'], ['Quiet text on well', '--text-2', '--well'], ['Live red on paper', '--live', '--paper'], ['Live red on ground', '--live', '--ground']]
    .map(m => row({ title: m[0], value: pair(m[1], m[2]), plain: true }));
  return [section('Neutrals', null, group(neutrals)), section('Measured contrast', null, group(measured))];
}
function faces(td, scope) {
  const cs = getComputedStyle(scope), ground = C.hex2rgb(cs.getPropertyValue('--ground').trim());
  const teams = []; td.leagues.forEach(l => l.games.forEach(g => { teams.push(g.home, g.away); })); td.myTeams.forEach(m => teams.push(m.team));
  const pick = ab => teams.find(t => t.abbr === ab), list = [['Dark team', pick('DEN')], ['Dark team', pick('CAL')], ['Light team', pick('GS')], ['Light team', pick('LV')], ['Mid team', pick('LAL')], ['Mid team', pick('ATL')], ['No colour', pick('MERC')]].filter(x => x[1]);
  const sw = (label, tm, against) => { const p = C.paint(tm, against); return h('div.swatch', { style: DK.paintVars(p) }, h('span', { text: label + ': ' + (tm.short || tm.name) + ' ' + (tm.color || 'none') + ' becomes ' + p.face }), h('span', { text: 'ink ' + r2(p.inkRatio) + ', quiet ink ' + r2(p.softRatio) + ', number ' + r2(p.artRatio) + ', edge ' + r2(C.ratio(p.rgb, ground)) + '. ' + p.source })); };
  const ku = pick('UK'), ks = pick('KU'), du = pick('DUKE'), az = pick('ARIZ');
  const out = [section('Team colour on a card face', { aside: 'ratios to 1' }, group(list.map(x => sw(x[0], x[1]))))];
  const pairs = [[ku, ks], [du, az]].filter(p => p[0] && p[1]);
  if (pairs.length) out.push(section('Two similar teams in one game', null, group(pairs.map(p => { const hp = C.paint(p[1]); return [sw('Home', p[1]), sw('Away, moved apart', p[0], hp.rgb)]; }))));
  return out;
}
function type() {
  const T = [['34', 'Screen title', 'heavy'], ['28', 'Card name, the answer in words', 'heavy'], ['22', 'Section title', 'heavy'], ['17', 'Row text', 'semi'], ['15', 'Quiet text', 'regular'], ['13', 'Footnotes and labels, the smallest', 'regular']];
  const N = [['56', 'Game score'], ['40', 'Primary figure, the fact on a tile face'], ['28', 'Score in a row'], ['22', 'Tile value, corner number']];
  return [section('Type', { aside: '6 sizes, 3 weights' }, group(T.map(x => h('div.type', { style: { 'font-size': 'var(--t-' + x[0] + ')', 'line-height': 'var(--lh-' + x[0] + ')', 'font-weight': 'var(--w-' + x[2] + ')' }, text: x[0] + ' ' + x[1] })))),
    section('Numerals', { aside: 'tabular, rounded on iPhone' }, group(N.map(x => h('div.row', null, h('span.num', { style: { 'font-size': 'var(--n-' + x[0] + ')', 'line-height': '1.1', 'font-weight': 'var(--w-heavy)' }, text: '108' }), h('span.row__body', null, h('span.row__sub', { text: x[0] + ' ' + x[1] })))))),
    section('Space, radius, motion', null, group(row({ title: 'Space', value: '4, 8, 12, 16, 24, 32, 48', plain: true }), row({ title: 'Radius', value: '12, 20, 28', plain: true }), row({ title: 'Durations', value: '90, 180, 320 ms', plain: true }), row({ title: 'Easings', value: 'one out, one in', plain: true }), row({ title: 'Tap target', value: '44 px or more', plain: true })))];
}
/* states the sample data does not hold, made by changing a real row: postponed, a side not decided, halftime,
   and the longest names the components must survive */
function hard(td, pl) {
  const g = td.leagues[0].games, base = g.find(x => x.status === 'pre') || g[0], liveG = g.find(x => x.status === 'live') || g[0], col = td.leagues.find(l => l.league === 'ncaam').games[1];
  const cp = (o, ch) => Object.assign(JSON.parse(JSON.stringify(o)), ch);
  const zero = tm => Object.assign({}, tm, { score: 0 });
  const postponed = cp(base, { status: 'postponed', statusText: 'Postponed', home: zero(base.home), away: zero(base.away) });
  const tbd = cp(base, { home: { id: null, tbd: true, name: null, short: null, abbr: null, logo: null, color: null, score: 0, record: null, rank: null, winner: false }, note: 'Winner plays the top seed' });
  const half = cp(liveG, { statusText: 'Halftime', clock: { period: 2, periodLabel: 'Q2', display: '0:00', text: 'Halftime' } });
  const long = cp(col, { home: Object.assign({}, col.home, { short: 'Texas A&M Corpus Christi', name: 'Texas A&M Corpus Christi Islanders', rank: 25 }), away: Object.assign({}, col.away, { short: 'Southeast Missouri State', name: 'Southeast Missouri State Redhawks' }), note: 'Southland Conference Tournament, quarterfinal' });
  const p = pl.header.player, nm = RV.fmt.name('Giannis Antetokounmpo-Papadopoulos III');
  return [section('Hard cases, score row', { aside: 'made from real rows' }, group(scoreRow(postponed), scoreRow(tbd), scoreRow(half), scoreRow(long))),
    section('Hard cases, game header', null, duel(postponed), duel(tbd), duel(half), duel(long)),
    section('Hard cases, long names', null, h('div.set', null, tile({ player: Object.assign({}, p, { name: nm }), team: pl.header.team, meta: 'Forward, 6 ft 11', value: '31.4', unit: 'PPG' }), tile({ player: { name: nm, photo: null, jersey: '34' }, team: pl.header.team, meta: 'No photo', value: '100.0%', unit: 'FT%' }), tile({ player: { name: RV.fmt.name('Bo Li'), photo: null, jersey: null }, team: null, meta: 'Short name', value: '2', unit: 'PPG' })),
      ticket({ team: long.home, record: '100-100', side: 'ESPN Deportes', line: 'Wed, Dec 30, 10:30 PM vs Southeast Missouri State', last: 'Last: L 101-104 at Southeast Missouri State' }),
      hero({ player: { name: nm, jersey: '34', photo: null }, team: long.home, sub: 'Forward, Texas A&M Corpus Christi Islanders', answer: answer('This season, per game', figures([{ label: 'Points', value: '31.4' }, { label: 'Rebounds', value: '12.5' }, { label: 'Assists', value: '10.2' }], { primary: true, columns: 3 })) }))];
}
function parts(td, tmD, tmL, gm, st, pl) {
  const g = td.leagues[0].games, col = td.leagues.find(l => l.league === 'ncaam').games, d = {}; RV.stats.defs().forEach(x => { d[x.key] = x; });
  const noPhoto = tmD.roster.filter(r => !r.player.photo), withPhoto = tmD.roster.filter(r => r.player.photo);
  const mt = td.myTeams, rec = tmL.record;
  return [
    section('Page header', null, pageHeader({ large: true, title: 'Today', sub: 'Large, for the four tabs', action: button('My teams', { icon: 'sliders', kind: 'paper' }) }), pageHeader({ title: 'Pushed page' })),
    section('Search field', null, searchField({ link: '#' })),
    section('Buttons and marks', { aside: 'primary, secondary, paper' }, h('div.set', null, button('Primary', { kind: 'primary' }), button('Secondary', { kind: 'secondary' }), button('Paper', { kind: 'paper', icon: 'play' })), group(h('div.row', null, follow(false, 'team'), follow(true, 'team'), live('Q3 4:39')))),
    section('Segmented control', null, seg([{ key: 'a', label: 'Yesterday' }, { key: 'b', label: 'Today' }, { key: 'c', label: 'Tomorrow' }], 'b')),
    section('Crest and avatar', { aside: 'with their fallbacks' }, group(h('div.row', null, crest(tmL.header.team, 24), crest(tmL.header.team, 32), crest(tmL.header.team, 44), crest(tmL.header.team, 64), crest({ abbr: 'MERC', logo: null, color: null }, 44), crest({ abbr: 'UK', logo: null, color: '#0033a0' }, 44)),
      h('div.row', null, avatar(pl.header.player, pl.header.team, 32), avatar(pl.header.player, pl.header.team, 44), avatar(pl.header.player, pl.header.team, 64), avatar(noPhoto[0] && noPhoto[0].player, tmD.header.team, 44), avatar({ name: { initials: 'KP' } }, null, 44)))),
    section('Card, tile cut', { aside: 'photo, no photo, no number' }, h('div.set', null,
      withPhoto[0] ? tile({ player: withPhoto[0].player, team: tmD.header.team, meta: 'With a photo', value: RV.fmt.stat(withPhoto[0].stats.pts, 'num'), unit: 'PPG' }) : null,
      noPhoto[0] ? tile({ player: noPhoto[0].player, team: tmD.header.team, meta: 'No photo', value: noPhoto[0].classYear }) : null,
      tile({ player: { name: pl.header.player.name, photo: null, jersey: null }, team: tmL.header.team, meta: 'No photo: the stat', value: pl.seasonAverages.stats.find(s => s.key === 'pts').text, unit: 'PPG' }))),
    section('Card, ticket cut', { aside: 'one height, logo badge' }, h('div.stack', null, mt.slice(0, 3).map(m => ticket({ team: m.team, record: m.record.text, side: m.next && m.next.tv ? m.next.tv.label : null, line: m.next ? m.next.start.text : 'Off-season', plain: !m.next && !m.live, last: m.last ? 'Last: ' + m.last.text : null, play: m.last && m.last.hasHighlights ? '#' : null })))),
    section('Card, full cut (the lead game)', { aside: 'the one loud panel' }, lead({ team: mt[0].team, record: mt[0].record.text, tag: 'NBA', href: '#', body: [h('span.card__sub', null, live('Q3 4:39'), ', ESPN'), (() => { const a = score(g[0].away.score, null, 'kit:a'), b = score(g[0].home.score, null, 'kit:b'); const line = h('span.card__scoreline', null, g[0].away.abbr, a, g[0].home.abbr, b); line.dataset.kit = '1'; return line; })()], play: { href: '#', label: 'Last: W 129-123 at Pelicans' } }),
      button('Play a score change', { kind: 'paper', block: true, onclick: e => { const s = e.currentTarget.closest('.sec').querySelector('[data-score="kit:a"]'); DK.roll(s, +s.textContent + 2); } })),
    section('Choice card', { aside: 'Which one?' }, h('div.set.set--2', null, choice({ team: tmD.header.team, title: 'Duke', options: [{ label: 'Women', sub: '7-2', href: '#' }, { label: 'Men', sub: '8-1, No. 3', href: '#' }] }), choice({ team: null, title: 'Texas A&M Corpus Christi', options: [{ label: 'Men', sub: '4-5', href: '#' }] }))),
    section('Game flow', { aside: 'team colour on paper' }, group(flow(gm.plays, gm.header.away, gm.header.home, gm.lineScore.periods))),
    section('Last games bars', null, group(bars((pl.gameLog.rows || []).slice(0, 7).reverse().map(r => ({ value: r.stats.pts, text: String(r.stats.pts), label: r.opponent.abbr, sub: r.result })), pl.seasonAverages.stats.find(s => s.key === 'pts').value, { team: pl.header.team, avgText: pl.seasonAverages.stats.find(s => s.key === 'pts').text + ' points' }))),
    section('Sheet', null, button('Open a sheet', { kind: 'paper', block: true, onclick: () => sheet('Pick a day', group(row({ title: 'Today' }), row({ title: 'Tomorrow' }))) })),
    section('Card, score cut (game header)', null, duel(g[0]), duel(g[g.length - 1]), duel(col[2] || g[2])),
    section('Card, full cut (team)', null, hero({ team: tmL.header.team, kicker: tmL.header.team.location, title: tmL.header.team.short, big: rec.text, bigLabel: 'Record', sub: tmL.header.standingText, followed: true, answer: answer('Next game', [h('p.card__words', { text: tmL.next.start.text }), h('p.card__sub', { text: 'The answer sits on the plate' })]) })),
    section('Card, full cut (player, no photo)', null, hero({ player: noPhoto[0] ? noPhoto[0].player : { name: pl.header.player.name, jersey: '12', photo: null }, team: tmD.header.team, sub: 'Forward, ' + tmD.header.team.name, answer: answer('This season, per game', figures([{ label: 'Points', value: pl.seasonAverages.stats.find(s => s.key === 'pts').text }, { label: 'Rebounds', value: pl.seasonAverages.stats.find(s => s.key === 'reb').text }, { label: 'Assists', value: pl.seasonAverages.stats.find(s => s.key === 'ast').text }], { primary: true, columns: 3 })) })),
    section('Story circles', { aside: 'new, then watched' }, h('div.shelf', null, st.subjects.slice(0, 5).map((s, i) => story(Object.assign({}, s, { unseen: i < 3 }))))),
    section('Score row', { aside: 'live, before, final' }, group(scoreRow(g[0]), scoreRow(g[2]), scoreRow(g[g.length - 1]), scoreRow(col[1]))),
    section('List row and figures', null, group(row({ rank: 1, lead: avatar(pl.header.player, pl.header.team, 44), title: pl.header.player.name.full, sub: 'Two lines and a value', value: pl.seasonAverages.stats.find(s => s.key === 'pts').text, href: '#' }), row({ title: 'A row with words at the end', value: 'Out', plain: true }), row({ title: 'A row that opens something', href: '#' }), figures([{ label: 'Overall', value: rec.text }, { label: 'Home', value: rec.home }, { label: 'Road', value: rec.road }, { label: 'Neutral', value: rec.neutral }]), note('A note sits inside the block it belongs to.')), button('See all sits at the foot', { kind: 'paper', block: true })),
    section('Stat table', { aside: 'Points pinned' }, group(table({ lead: 'Player', columns: gm.box.columns, rows: gm.box.away.players.slice(0, 4).map(p => ({ lead: p.player.name.short, sub: p.player.position, stats: p.stats })) }))),
    hard(td, pl),
    section('Loading', { aside: 'same shapes as the content' }, skeleton('tickets', 1), skeleton('tiles', 3), skeleton('rows', 2)),
    section('Empty state', null, empty({ icon: 'star', title: 'Follow a team to see it here', text: 'Its record, next game and last result will sit at the top.', action: { label: 'Find a team', href: '#' } })),
    section('Bottom bar', { aside: 'solid, labelled' }, bottomBar('today'))
  ];
}
DK.mount({ bar: false, build: async () => {
  const td = await RV.today({}), tmD = await RV.team('ncaam', '150'), tmL = await RV.team('nba', '13'), gm = await RV.game('nba', '401909952'), st = await RV.stories(), pl = await RV.player('nba', '3934672');
  return ['light', 'dark'].map(th => {
    const box = h('div.theme', { 'data-theme': th }); document.body.appendChild(box);   /* attached first so the tokens can be read */
    add(box, [pageHeader({ large: true, title: 'Deck kit', sub: th === 'light' ? 'Light' : 'Dark' }), tokens(box), faces(td, box), th === 'light' ? type() : null, parts(td, tmD, tmL, gm, st, pl)]);
    return box;
  });
} });
})();
