/* Review stand-in for the Search screen, used only in sample mode (?fx=1).
   The RV fixtures hold South Carolina women but not South Carolina men, and RV has no search function yet.
   This one entry is INVENTED so the two-programme answer can be shown. It is shaped like the RV team and game
   row models. Live mode never reads this file's data. */
(function () {
  var team = { id: '2579', league: 'ncaam', leagueLabel: "Men's College", gender: 'Men', name: 'South Carolina Gamecocks', short: 'South Carolina', abbr: 'SC', location: 'South Carolina', color: '#73000a', altColor: '#ffffff', logo: 'https://a.espncdn.com/i/teamlogos/ncaa/500/2579.png', logoGuessed: false, followed: false };
  var opp = { id: '228', league: 'ncaam', leagueLabel: "Men's College", gender: 'Men', name: 'Clemson Tigers', short: 'Clemson', abbr: 'CLEM', location: 'Clemson', color: '#f56600', altColor: '#522d80', logo: 'https://a.espncdn.com/i/teamlogos/ncaa/500/228.png', logoGuessed: false, followed: false };
  var d = new Date(); d.setDate(d.getDate() + 1);
  var day = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  AR.searchStandin = [{ team: team, record: '6-3', next: { id: 'standin', league: 'ncaam', status: 'pre', statusText: '1:00 PM', clock: null, neutral: false, start: { day: 'Tomorrow', date: day, time: '1:00 PM', timeTbd: false }, home: Object.assign({ score: null, record: '6-3' }, team), away: Object.assign({ score: null, record: '7-2' }, opp), tv: { label: 'SECN+', national: ['SECN+'], local: [] } } }];
})();
