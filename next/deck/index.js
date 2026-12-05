/* RIVL Deck: the hub. Links to every screen and state, with a theme switch for review only. */
(function () {
'use strict';
const DK = window.DK, { h, section, group, row, seg, pageHeader, note } = DK;
const fx = () => sessionStorage.getItem('dk:data') === 'fx';   /* live unless the reviewer picks sample data */
const L = (title, sub, page, p) => () => row({ title: title, sub: sub, href: (() => { const q = new URLSearchParams(p || {}); if (fx()) q.set('fx', '1'); const s = q.toString(); return page + '.html' + (s ? '?' + s : ''); })() });
const S = [
  ['First screen', [L('Today', 'A live game, finals, games to come, top scorers, top recruits', 'today'), L('Today, new user', 'Nothing followed: pick your teams, then tonight\'s games', 'today', { new: '1' })]],
  ['Game', [L('Final', 'Lakers at Hawks: line score, highlights, leaders, box score, team stats, injuries', 'game', { league: 'nba', id: '401909952' }), L('Live', 'Third quarter', 'game', { league: 'nba', id: '401910201' }), L('Before the game', 'Thunder at Mavericks', 'game', { league: 'nba', id: '401910203' })]],
  ['Team', [L('Lakers', 'Playing now, full roster with photos', 'team', { league: 'nba', id: '13' }), L('Duke', 'Next game at a neutral site, two players with no photo', 'team', { league: 'ncaam', id: '150' }), L('Mercyhurst', 'No logo, no colour, no photos', 'team', { league: 'ncaam', id: '2385' })]],
  ['Player', [L('Jalen Brunson', 'With a photo, real career table', 'player', { league: 'nba', id: '3934672' }), L('Kiyoko Proctor', 'No photo, no team colour', 'player', { league: 'ncaaw', id: '5315599' }), L('Shai Gilgeous-Alexander', 'A long name, followed', 'player', { league: 'nba', id: '4278073' }), L('Michael Porter Jr.', 'A suffix and an injury', 'player', { league: 'nba', id: '4278104' })]],
  ['Search', [L('Before typing', 'Recent, my teams, browse', 'search'), L('South Carolina', 'Women and Men side by side, above the keyboard area', 'search', { q: 'South Carolina', kb: '1' }), L('Wildcats', 'Which one?', 'search', { q: 'Wildcats', kb: '1' }), L('Luka Doncic', 'A player', 'search', { q: 'Luka Doncic' })]],
  ['More', [L('Unrivaled', 'Before the season, as it is today', 'unrivaled'), L('Unrivaled, in season', 'Invented scores, to show a full hub', 'unrivaled', { v: 'inseason' }), L('Stats', 'Leaders, standings and recruits', 'stats'), L('Watch', 'Stories, games you missed, latest clips', 'watch'), L('My teams', 'Everything followed', 'teams'), L('Story viewer', 'Lakers highlights', 'story', { subject: 'nba:t13' }), L('Game reel', 'Six clips in game order', 'story', { reel: 'nba/401909952' }), L('Kit', 'Every token and component, light and dark', 'kit')]]
];
DK.mount({ bar: false, build: async () => {
  const holder = h('div'); const draw = () => { holder.textContent = ''; DK.add(holder, S.map(s => section(s[0], null, group(s[1].map(f => f()))))); };
  draw();
  return [pageHeader({ large: true, title: 'RIVL Deck', sub: 'The photo card is the hero' }),
    section('Review settings', null, seg([{ key: 'phone', label: 'Follow phone' }, { key: 'light', label: 'Light' }, { key: 'dark', label: 'Dark' }], DK.theme(), k => DK.theme(k === 'phone' ? null : k), 'Theme'),
      seg([{ key: 'live', label: 'Live data' }, { key: 'fx', label: 'Sample data' }], fx() ? 'fx' : 'live', k => { sessionStorage.setItem('dk:data', k); draw(); }, 'Data'),
      group(note('The theme switch is for review only. The app follows the phone. Live data is the default. Sample data works offline and always has a live game.'), row({ title: 'Open the app', sub: 'Today, live data', href: 'today.html' }))), holder];
} });
})();
