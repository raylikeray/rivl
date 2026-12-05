/* Review stand-in. The RV fixtures hold no halftime, postponed or "team to be decided" game, and no long slate.
   AR.edgeStates(today) returns the same RV.today answer with such rows ADDED by copying real RV game rows and
   changing only their status fields, names and count. Used by today.html?state=edge and by the kit. Never live. */
(function () {
  function copy(o) { return JSON.parse(JSON.stringify(o)); }
  AR.edgeStates = function (t, listOnly) {
    var all = [].concat.apply([], t.leagues.map(function (l) { return l.games; })), base = all.filter(function (g) { return g.status === 'pre'; }), fin = all.filter(function (g) { return g.status === 'final'; })[0] || all[0];
    if (!base.length) return listOnly ? [] : t;
    var half = copy(all.filter(function (g) { return g.status === 'live'; })[0] || fin); half.id += '-h'; half.status = 'live'; half.statusText = 'Halftime'; half.clock = { period: 2, periodLabel: 'Halftime', display: null, text: 'Halftime' };
    var post = copy(base[0]); post.id += '-p'; post.status = 'postponed'; post.statusText = 'Postponed'; post.home.score = '0'; post.away.score = '0'; post.tv = null;
    var tbd = copy(base[base.length - 1]); tbd.id += '-t'; tbd.home = { id: null, short: null, name: null, abbr: null, logo: null, color: null, altColor: null, score: '0', record: null, rank: null, winner: false, tbd: true }; tbd.note = 'Winner of the early game';
    var long = copy(fin); long.id += '-l'; long.away.short = 'Texas A&M Corpus Christi'; long.away.abbr = 'AMCC'; long.away.location = long.away.short; long.away.logo = null; long.home.location = 'Southeastern Louisiana'; long.home.short = 'Southeastern Louisiana'; long.home.abbr = 'SELA'; long.home.logo = null; long.away.rank = 25;
    var extra = [half, post, tbd, long]; if (listOnly) return extra;
    var out = copy(t), lg = out.leagues.filter(function (l) { return l.league === 'ncaam'; })[0] || out.leagues[0];
    lg.games = lg.games.concat(extra);
    for (var i = 0; i < 40; i++) { var g = copy(base[i % base.length]); g.id += '-x' + i; g.followed = false; g.featured = false; g.home.rank = null; g.away.rank = null; lg.games.push(g); }
    lg.counts.total = lg.games.length;
    return out;
  };
})();
