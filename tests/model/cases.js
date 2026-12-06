/* The win chance model's edge cases. Runs the same in Node (tests/model/run.mjs) and in the app's own page in Chrome
   (tests/ui/p517_model.py): cases(HW) returns [{ name, ok, got }]. Every game here is made up; the context is built by hand
   in the shape forecastCtx() hands the model. */
(function (root) {
  'use strict';
  function cases(HW) {
    const out = []; const ok = (name, cond, got) => out.push({ name, ok: !!cond, got: got === undefined ? null : got });
    const L = HW.LEAGUES;
    const side = (id, short, extra) => Object.assign({ id: String(id), short, name: short, abbr: short.slice(0, 3).toUpperCase(), score: null, leaders: [], rec: '' }, extra || {});
    const game = (lk, h, a, extra) => Object.assign({ lk, id: 'g' + Math.random().toString(36).slice(2, 8), state: 'pre', status: 'STATUS_SCHEDULED', detail: '', period: 0, clock: '', off: '', tbd: false, neutral: false, note: '', odds: null, home: h, away: a, series: null }, extra || {});
    const elo = (e, gp, prior) => ({ elo: e, gp: gp == null ? 20 : gp, prior: prior || 'last season +0.0' });
    const ctxOf = o => Object.assign({ ratings: null, cur: null, prior: null, b2b: new Set(), inj: null, players: {}, params: null, ppg: {} }, o || {});
    const row = (id, w, l, extra) => Object.assign({ id: String(id), w, l, t: 0, diff: null, ppg: null, opp: null, l10: '' }, extra || {});
    const BAD = /line|market|odds|spread|bet|vegas|sportsbook|book/i;
    const wc = (lk, g, ctx, opts) => HW.winChance(L[lk], g, ctx, opts);
    const shapeOk = w => w && w.version === 2 && Number.isInteger(w.homePct) && w.homePct >= 1 && w.homePct <= 99 && w.homePct + w.awayPct === 100 && Array.isArray(w.reasons) && w.reasons.length <= 3 && w.reasons.every(r => r && typeof r.text === 'string' && r.text && !BAD.test(r.text) && !/—/.test(r.text));

    /* ---- NBA ---- */
    const nbaParams = { hca: 0.5, b2b: 0.5, sd: 13.8, calib: { a: 0.99, b: 0.012 } };
    const nbaRt = { teams: { 2: elo(1645.5, 22), 8: elo(1627.1, 21), 23: elo(1192.7, 21), 10: elo(1736.5, 22), 1: elo(1568.4, 3), 9: elo(1455.8, 4) } };
    const cN = ctxOf({ ratings: nbaRt, params: nbaParams });
    // Celtics at Pistons with the Celtics 5.5 point favourites (the scoreboard's line, home side +5.5)
    const bosdet = game('nba', side(8, 'Pistons'), side(2, 'Celtics'), { odds: { spread: 5.5, total: 207.5 } });
    let w = wc('nba', bosdet, cN); ok('NBA, line present: the shape is whole and plain', shapeOk(w), w);
    ok('NBA, line present: Celtics favoured, about 60 to 70', w && w.favorite === 'away' && w.awayPct >= 60 && w.awayPct <= 70, w && w.awayPct);
    const noLine = Object.assign({}, bosdet, { odds: null }); w = wc('nba', noLine, cN);
    ok('NBA, no line: ratings alone, close to even', w && w.homePct >= 42 && w.homePct <= 58, w && w.homePct);
    ok('NBA, no line: basis ratings', w && w.basis === 'ratings', w && w.basis);
    // a mismatch: Rockets at home to the Kings
    w = wc('nba', game('nba', side(10, 'Rockets'), side(23, 'Kings')), cN);
    ok('NBA mismatch: Rockets well over 85', w && w.homePct >= 85, w && w.homePct);
    ok('NBA mismatch: the first reason is the rating gap, in points', w && w.reasons[0] && /^Better rating by \d+ points?$/.test(w.reasons[0].text) && w.reasons[0].side === 'home', w && w.reasons);
    // neutral floor (the NBA Cup in Las Vegas): no home court, and swapping sides gives the mirror image
    const cupA = game('nba', side(10, 'Rockets'), side(2, 'Celtics'), { neutral: true, note: 'NBA Cup - Championship' });
    const cupB = game('nba', side(2, 'Celtics'), side(10, 'Rockets'), { neutral: true, note: 'NBA Cup - Championship' });
    const a = wc('nba', cupA, cN), b = wc('nba', cupB, cN);
    ok('Neutral site: swapping home and away mirrors the chance', a && b && Math.abs(a.homePct - b.awayPct) <= 1, [a && a.homePct, b && b.awayPct]);
    ok('Neutral site: no Home court reason', a && !a.reasons.some(r => r.key === 'home'), a && a.reasons);
    // early season: both sides under eight games, with a line: the line carries nearly all of it
    const early = game('nba', side(1, 'Hawks'), side(9, 'Warriors'), { odds: { spread: 3 } });
    w = wc('nba', early, cN); const ln = HW.Phi(-3 / HW.MODEL.nba.lineSd) * 100;
    ok('Early season with a line: within 3 points of the line alone', w && Math.abs(w.homePct - ln) <= 3, [w && w.homePct, Math.round(ln)]);
    // rest: Kings played last night, Hawks did not
    const restCtx = ctxOf({ ratings: { teams: { 1: elo(1600, 20), 23: elo(1600, 20) } }, params: { hca: 2, b2b: 2, sd: 13 }, b2b: new Set(['23']) });
    w = wc('nba', game('nba', side(1, 'Hawks'), side(23, 'Kings')), restCtx);
    ok('Rest: the rested home side is favoured and says why', w && w.favorite === 'home' && w.reasons.some(r => r.text === 'Kings played last night') && w.reasons.some(r => r.text === 'Home court'), w && w.reasons);
    // injuries: the Pistons without their best player (a made-up line of 30 points in 35 minutes)
    const star = { name: 'Cade Cunningham', gp: 20, min: 35, pts: 30, reb: 6, ast: 9, stl: 1.2, blk: 0.5, tov: 3.5 };
    const injCtx = ctxOf({ ratings: { teams: { 8: elo(1600, 20), 2: elo(1600, 20) } }, params: { hca: 2, b2b: 1, sd: 13 }, players: { 8: [star] },
      inj: { byTeam: { 8: { list: [{ status: 'Out', athlete: { displayName: 'Cade Cunningham' } }] } } } });
    w = wc('nba', game('nba', side(8, 'Pistons'), side(2, 'Celtics')), injCtx);
    ok('Injuries: a star out flips an even game to the other side', w && w.favorite === 'away', w && w.homePct);
    ok('Injuries: the reason names him', w && w.reasons.some(r => r.key === 'injuries' && r.text === 'Pistons without Cade Cunningham'), w && w.reasons);
    // series: game 7 at 3-3 is the game itself
    const g7 = game('nba', side(10, 'Rockets'), side(2, 'Celtics'), { series: { hw: 3, aw: 3, total: 7, game: 7, done: false } });
    const f7 = HW.forecast(L.nba, g7, cN); const s7 = HW.seriesForecast(L.nba, g7, f7, cN);
    ok('Series at 3-3: the series chance equals the game chance', s7 && Math.abs(s7.pHome - f7.pHome) < 1e-9, s7 && [s7.pHome, f7.pHome]);
    const g1 = game('nba', side(10, 'Rockets'), side(2, 'Celtics'), { series: { hw: 0, aw: 0, total: 7, game: 1, done: false } });
    const f1 = HW.forecast(L.nba, g1, cN); const s1 = HW.seriesForecast(L.nba, g1, f1, cN);
    ok('Series from 0-0: the better team is more likely over seven than in one', s1 && s1.pHome > f1.pHome && s1.pHome < 1, s1 && [s1.pHome, f1.pHome]);

    /* ---- live ---- */
    const liveG = (hs, as, period, clock, extra) => game('nba', side(10, 'Rockets', { score: hs }), side(23, 'Kings', { score: as }), Object.assign({ state: 'in', status: 'STATUS_IN_PROGRESS', period, clock }, extra || {}));
    w = wc('nba', liveG(100, 100, 4, '0.0'), cN); ok('Live: tied at the end of regulation is even, whoever was favoured', w && w.homePct === 50 && w.live, w && w.homePct);
    w = wc('nba', liveG(90, 100, 4, '1:00'), cN); ok('Live: down 10 with a minute left, the favourite is almost out', w && w.homePct <= 3, w && w.homePct);
    ok('Live: the first reason is the score, plain', w && w.reasons[0] && w.reasons[0].key === 'score' && /^(Up|Down) 10 with 1:00 left$/.test(w.reasons[0].text), w && w.reasons);
    const sec = HW.fracLeft(L.nba, { period: 4, clock: '33.9' }); ok('Live: a clock of "33.9" is seconds, not minutes', Math.abs(sec - 33.9 / 60 / 48) < 1e-6, sec);
    w = wc('nba', liveG(52, 48, 2, '0.0', { status: 'STATUS_HALFTIME', detail: 'Halftime' }), cN);
    ok('Live: at halftime the reason says so', w && w.reasons[0] && / at halftime$/.test(w.reasons[0].text), w && w.reasons);
    const pre = wc('nba', game('nba', side(10, 'Rockets'), side(23, 'Kings')), cN), tip = wc('nba', liveG(0, 0, 1, '12:00'), cN);
    ok('Live: at the tip the chance is the pregame chance', pre && tip && Math.abs(pre.homePct - tip.homePct) <= 1, [pre && pre.homePct, tip && tip.homePct]);
    w = wc('nba', liveG(110, 98, 5, '2:00'), cN); ok('Live: overtime counts its own five minutes', w && w.homePct >= 97 && /in overtime$/.test(w.reasons[0].text), w && [w.homePct, w.reasons[0]]);

    /* ---- finals, undecided and called-off games ---- */
    const fin = game('nba', side(10, 'Rockets', { score: 90 }), side(23, 'Kings', { score: 101 }), { state: 'post', status: 'STATUS_FINAL', completed: true });
    w = wc('nba', fin, cN); ok('Final: the pregame call is kept and marked final', w && w.final && !w.live && w.homePct === pre.homePct, w && [w.final, w.homePct]);
    ok('A side not decided yet: no chance', wc('nba', game('nba', side(10, 'Rockets'), side(-1, 'TBD'), { tbd: true }), cN) === null);
    ok('Postponed: no chance', wc('nba', game('nba', side(10, 'Rockets'), side(23, 'Kings'), { off: 'Postponed' }), cN) === null);
    ok('No context: no chance', wc('nba', game('nba', side(10, 'Rockets'), side(23, 'Kings')), null) === null);

    /* ---- college ---- */
    const D1 = {}; for (let i = 0; i < 80; i++) D1[1000 + i] = row(1000 + i, 5, 4, { ppg: 75, opp: 72 });   // a filled-in Division I table
    const cur = (extra) => ({ byId: Object.assign({}, D1, extra), groups: [] });
    // ratings.json missing; the feed sends the season total (+172 over nine games) with no averages, like Duke's
    const duke = row(150, 9, 0, { diff: 172 }), unc = row(153, 8, 1, { diff: 150 });
    const cF = ctxOf({ cur: cur({ 150: duke, 153: unc }), params: null });
    w = wc('ncaam', game('ncaam', side(153, 'North Carolina'), side(150, 'Duke')), cF);
    ok('College, no ratings file, season totals in the feed: two even teams are not 99 to 1', w && w.homePct >= 35 && w.homePct <= 75, w && w.homePct);
    ok('College, no ratings file: the shape is whole', shapeOk(w), w);
    // the same with per-game averages in the row
    const cF2 = ctxOf({ cur: cur({ 150: row(150, 9, 0, { diff: 172, ppg: 82.8, opp: 63.7 }), 153: row(153, 8, 1, { diff: 150, ppg: 80.1, opp: 63.4 }) }) });
    w = wc('ncaam', game('ncaam', side(153, 'North Carolina'), side(150, 'Duke'), { neutral: true }), cF2);
    ok('College, averages in the feed, neutral floor: Duke a modest favourite', w && w.awayPct >= 50 && w.awayPct <= 75, w && w.awayPct);
    // a school outside Division I: not in the standings and not rated
    const ncaamRt = { teams: { 150: elo(1900, 9, 'Atlantic Coast Conference'), 153: elo(1800, 9, 'Atlantic Coast Conference'), 2272: elo(1500, 9, 'Big South Conference'), 77: elo(1426, 3, 'unrated') } };
    const cR = ctxOf({ ratings: ncaamRt, cur: cur({ 150: duke, 153: unc, 2272: row(2272, 4, 5) }), params: { hca: 5, b2b: 2.5, sd: 8, calib: { a: 0.962, b: 0.052 } } });
    w = wc('ncaam', game('ncaam', side(2272, 'High Point'), side(99999, 'Eureka')), cR);
    ok('College vs a school outside Division I (unrated, not in the file): the D1 side at 97 or more', w && w.homePct >= 97, w && w.homePct);
    ok('... and it says why, in plain words', w && w.reasons[0] && w.reasons[0].text === 'Eureka is not a Division I team', w && w.reasons);
    w = wc('ncaam', game('ncaam', side(2272, 'High Point'), side(77, 'Calumet St. Joseph')), cR);
    ok('College vs a school the nightly marks "unrated": the D1 side at 95 or more', w && w.homePct >= 95, w && w.homePct);
    // a Division I team the nightly calls "unrated" (new to the file) is not treated as outside D1
    const cR2 = ctxOf({ ratings: { teams: Object.assign({}, ncaamRt.teams, { 3101: elo(1490, 3, 'unrated') }) }, cur: cur({ 2272: row(2272, 4, 5), 3101: row(3101, 3, 3) }), params: cR.params });
    w = wc('ncaam', game('ncaam', side(2272, 'High Point'), side(3101, 'New Program')), cR2);
    ok('College: a D1 school in the standings but marked unrated is treated as D1', w && w.homePct < 90 && !w.reasons.some(r => r.key === 'division'), w && [w.homePct, w.reasons]);
    // evenly rated D1 teams on a neutral floor with no line: near even, and never more sure than the record says
    const cE = ctxOf({ ratings: { teams: { 1: elo(1700, 9, 'SEC'), 2: elo(1700, 9, 'SEC') } }, cur: cur({ 1: row(1, 6, 3), 2: row(2, 6, 3) }), params: cR.params });
    w = wc('ncaaw', game('ncaaw', side(1, 'Auburn'), side(2, 'Alabama'), { neutral: true }), cE);
    ok('College women, even teams, neutral floor: 50 to 50 and says so', w && w.homePct === 50 && w.favorite === null && w.reasons[0].text === 'Even matchup', w && [w.homePct, w.reasons]);
    // standings did not load and no ratings file: home court only, low confidence
    w = wc('ncaaw', game('ncaaw', side(1, 'Auburn'), side(2, 'Alabama')), ctxOf({}));
    ok('College with nothing loaded: home side a little ahead, low confidence', w && w.homePct > 50 && w.homePct < 70 && w.confidence === 'low', w && [w.homePct, w.confidence]);
    // the college fallback never reads a season total as points a game, even with no row for the opponent
    w = wc('ncaaw', game('ncaaw', side(150, 'Duke'), side(9, 'Nowhere')), ctxOf({ cur: { byId: { 150: row(150, 9, 0, { diff: 300 }) }, groups: [] } }));
    ok('College fallback: a +300 season total is not 99 to 1 by itself', w && w.homePct <= 98, w && w.homePct);

    /* ---- ESPN's pregame number folded in, and the summary helper ---- */
    const g0 = game('ncaaw', side(1, 'Auburn'), side(2, 'Alabama'), { neutral: true });
    const withE = wc('ncaaw', g0, cE, { espn: 0.8 });
    ok('ESPN\'s chance moves an even game toward it when there is no line', withE && withE.homePct >= 70 && withE.homePct < 80, withE && withE.homePct);
    const ex = HW.forecastExtras({ predictor: { homeTeam: { gameProjection: '70.8' }, awayTeam: { gameProjection: '29.2' } }, pickcenter: [{ details: 'DART -4.5', overUnder: 130 }] }, { home: { abbr: 'DART', id: '159' }, away: { abbr: 'IONA', id: '314' } });
    ok('forecastExtras reads the predictor and the summary line', ex && Math.abs(ex.espn - 0.708) < 1e-9 && ex.odds && ex.odds.spread === -4.5, ex);
    ok('forecastExtras with nothing in it', JSON.stringify(HW.forecastExtras(null)) === '{"espn":null,"odds":null}');

    /* ---- the reasons agree with the number ----
       Mavericks at home to the Thunder (the game page fixture, 401910203): the Mavericks rate a little higher and are at
       home, but the line has the Thunder by 6.5 and ESPN gives the Mavericks 31%. The Thunder are favoured; nothing of
       RIVL's own favours them, so no reasons are given (the line and ESPN are never a reason). */
    const dalCtx = ctxOf({ cur: cur({ 6: row(6, 12, 9, { l10: '6-4', diff: 34, ppg: 111.5, opp: 109.9 }), 25: row(25, 11, 11, { l10: '5-5', diff: 0, ppg: 113.2, opp: 113.2 }) }), params: { hca: 2.4, b2b: 1.5, sd: 13 } });
    const dal = game('nba', side(6, 'Mavericks'), side(25, 'Thunder'), { odds: { spread: 6.5, total: 229.5 } });
    w = wc('nba', dal, dalCtx, { espn: 0.312 });
    ok('Mavericks v Thunder: Thunder favoured, as the line and ESPN say', w && w.favorite === 'away' && w.awayPct >= 55 && w.awayPct <= 70, w && [w.awayPct, w.reasons]);
    ok('... and no reasons, since none of RIVL\'s own favour the Thunder', w && w.reasons.length === 0, w && w.reasons);
    // a Thunder rest edge on the same night: that is theirs, and the Mavericks' home court follows it, marked as theirs
    w = wc('nba', dal, Object.assign({}, dalCtx, { b2b: new Set(['6']), params: { hca: 2.4, b2b: 3, sd: 13 } }), { espn: 0.312 });
    ok('... with the Mavericks on a back-to-back: the Thunder\'s reason first, home court after it as the Mavericks\'', w && w.reasons[0] && w.reasons[0].side === 'away' && w.reasons[0].key === 'rest' && w.reasons.some((r, i) => i > 0 && r.key === 'home' && r.side === 'home'), w && w.reasons);
    // the same game with RIVL's own inputs only: the Mavericks are favoured and every reason is theirs
    w = wc('nba', Object.assign({}, dal, { odds: null }), dalCtx);
    ok('... with no line and no ESPN, the Mavericks are favoured for their own reasons', w && w.favorite === 'home' && w.reasons.length && w.reasons.every(r => r.side === 'home'), w && [w.homePct, w.reasons]);
    /* a sweep: 600 made-up games across the four leagues with random ratings, lines, ESPN numbers, rest and stars out.
       Every one: the first reason is for the favourite, at most one reason is for the other side and it comes last. */
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const bad = []; let againstSeen = 0, noneSeen = 0;
    for (let i = 0; i < 600; i++) {
      const lk = ['nba', 'wnba', 'ncaam', 'ncaaw'][i % 4];
      const hid = 100 + i * 2, aid = 101 + i * 2; const ids = [hid, aid];
      const starOf = id => ({ name: 'Star ' + id, gp: 20, min: 34, pts: 18 + rnd() * 14, reb: 6, ast: 5, stl: 1, blk: 0.5, tov: 2.5 });
      const outIds = ids.filter(() => rnd() < 0.2);
      const ctx = ctxOf({ ratings: { teams: { [hid]: elo(1350 + rnd() * 400, 10 + Math.floor(rnd() * 15)), [aid]: elo(1350 + rnd() * 400, 10 + Math.floor(rnd() * 15)) } },
        params: { hca: rnd() * 3, b2b: 1 + rnd(), sd: 12 + rnd() * 2 }, b2b: new Set(ids.filter(() => rnd() < 0.2).map(String)),
        players: Object.fromEntries(outIds.map(id => [id, [starOf(id)]])),
        inj: { byTeam: Object.fromEntries(outIds.map(id => [id, { list: [{ status: 'Out', athlete: { displayName: 'Star ' + id } }] }])) } });
      const g = game(lk, side(hid, 'Home' + i), side(aid, 'Away' + i), { neutral: rnd() < 0.15, odds: rnd() < 0.6 ? { spread: Math.round((rnd() * 30 - 15) * 2) / 2 } : null });
      const r = wc(lk, g, ctx, rnd() < 0.4 ? { espn: 0.05 + rnd() * 0.9 } : undefined);
      if (!r) { bad.push([i, 'no answer']); continue; }
      if (!r.favorite) { if (!(r.reasons.length === 1 && r.reasons[0].key === 'even')) bad.push([i, 'even', r.homePct, r.reasons]); continue; }
      if (r.reasons.some(x => /\b(line|market|odds|spread|bet|betting|vegas|sportsbook)\b|forecast|ESPN|expert|projected/i.test(x.text))) { bad.push([i, 'a reason names an outside source', r.reasons]); continue; }
      if (!r.reasons.length) { noneSeen++; continue; }
      const first = r.reasons[0]; const con = r.reasons.filter(x => x.side !== r.favorite);
      againstSeen += con.length;
      if (!first || first.side !== r.favorite) bad.push([i, 'first not for the favourite', r.favorite, r.homePct, r.reasons]);
      else if (con.length > 1 || (con.length && r.reasons[r.reasons.length - 1] !== con[0])) bad.push([i, 'more than one against, or not last', r.reasons]);
      else if (r.reasons.length > 3 || r.reasons.some(x => !x.side)) bad.push([i, 'shape', r.reasons]);
    }
    ok('Sweep of 600 games: no reasons, or the first is for the favourite, at most one against and last; none names an outside source', !bad.length, bad.slice(0, 3));
    ok('Sweep: games with a reason against and games with none both occur (the sweep reaches those cases)', againstSeen > 20 && noneSeen > 5, [againstSeen, noneSeen]);

    /* ---- the Record page's replay ---- */
    const rc = HW.recordChance(L.nba, { p: 0.5898, m: 3.06, line: 'BOS -1.5', h: 'DET', a: 'BOS', hid: '8', aid: '2', gh: 0, ga: 0 }, nbaParams, null);
    ok('Record replay: early game, the line carries it (Celtics by 1.5 on the road)', rc != null && rc < 0.5 && rc > 0.4, rc);
    ok('spreadFromText: home favourite, away favourite, even', HW.spreadFromText('DET -3', 'DET', 'BOS') === -3 && HW.spreadFromText('BOS -3', 'DET', 'BOS') === 3 && HW.spreadFromText('EVEN', 'DET', 'BOS') === 0);
    ok('PhiInv undoes Phi', [0.01, 0.2, 0.5, 0.77, 0.999].every(p => Math.abs(HW.Phi(HW.PhiInv(p)) - p) < 1e-6));
    return out;
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = cases; else root.RIVL_MODEL_CASES = cases;
})(typeof window !== 'undefined' ? window : globalThis);
