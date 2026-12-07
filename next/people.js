/* RIVL next: people (round 12, stream R). Adds two RV functions; load after vm.js (core/data.js loads it on first use).

   RV.coach(league, teamId, coachId, name) -> the coach card, from ESPN core (sports.core.api.espn.com, the host the team
     page already reads for the depth chart and team statistics):
       {league, teamId, id, name, photo, age, birthplace, team, season:{label, text, wins, losses} or null,
        career:{text, wins, losses} or null (regular season, every team), playoffs:{text, wins, losses} or null,
        yearsWithTeam (count of seasons in a row with this team, this one included) or null, experience, empty, error,
        updatedAt}
     The photo is ESPN's coach headshot (only the NBA sends one) and is kept only when the coach record's first and last
     name equal the roster's coach name exactly and the record's team is this team. Else null: the page draws initials.
     NBA.com and WNBA.com coach pictures need their own person ids, which nothing the app reads carries, and no college
     athletics site has a reliable address rule, so those coaches keep their initials.

   RV.transactions(league, teamId) -> the Transactions view on the team's Roster:
       {league, teamId, source ('feed' | 'roster'), note, arrivals:[row], departures:[row], empty, error, updatedAt}
       row: {key, player:{id, name, photo, href}, type ('Signed', 'Waived', 'Traded', 'Claimed', 'Assigned',
             'Recalled', 'Released', 'Roster change'), from (team or null), fromText, to (team or null), toText,
             date (ISO) or null, dateText or null}
     NBA and WNBA: ESPN's transactions feed for the team (site.api.espn.com .../transactions?team=<id>, the same host as
     every scoreboard). Each sentence is read for its verb and the players it names. A WNBA team with nothing in the
     feed, and every college team, compares this season's roster with last season's (ESPN core seasons/<y-1>/teams/<id>/
     athletes): newcomers are arrivals with their previous school when ESPN has them on another team last season, and
     players who left are departures with their new team when ESPN has them on another team (or in the NBA) this season.
     Those rows say "Roster change" and carry no date. A photo is used only when it belongs to that person: the athlete's
     own ESPN id, or an exact name on the same team.

   ?fx=1 reads the raw ESPN answers saved in fixtures/people.js (RVFIX.raw, keyed by address) through the same code. */
(function (root) {
  'use strict';
  const RV = root.RV, HW = root.HW;
  if (!RV || !HW) throw new Error('people.js: load vm.js first');
  const U = RV._util;
  const LEAGUES = HW.LEAGUES;
  const SELF = (document.currentScript && document.currentScript.src) || '';
  const BASE = SELF.replace(/[^/]*$/, '');

  /* ---------- fetching ---------- */
  const CORE_HOST = /^https?:\/\/sports\.core\.api\.espn\.com\/v2\//;
  /* an ESPN core $ref (sent as http://) as an address the app may ask for: ESPN's base (or the worker's), no lang/region */
  const coreUrl = (ref) => (ref ? HW.ESPN.core + String(ref).replace(CORE_HOST, '').replace(/[?&]lang=en&region=us$/, '').replace(/\?$/, '') : null);
  const keyOf = (url) => String(url).replace(/^https?:\/\/[^/]+\/(espn\/core\/|espn\/site\/)?/, '').replace(/^v2\//, '').replace(/^apis\/site\/v2\/sports\//, 'site/');
  let fxReady = null;
  function fxLoad() {
    if (root.RVFIX && root.RVFIX.raw && root.RVFIX.rawPeople) return Promise.resolve();
    if (!fxReady) fxReady = new Promise((res) => { const s = document.createElement('script'); s.src = BASE + 'fixtures/people.js'; s.onload = res; s.onerror = res; document.head.appendChild(s); });
    return fxReady;
  }
  async function get(url, ttl) {
    if (!url) return null;
    if (RV.isFixtures()) { await fxLoad(); const hit = root.RVFIX && root.RVFIX.raw && root.RVFIX.raw[keyOf(url)]; return hit ? JSON.parse(JSON.stringify(hit)) : null; }
    return U.soft(HW.jSoft(url, ttl == null ? 3600000 : ttl), 8000);
  }
  const idFrom = (ref, what) => { const m = new RegExp(what + '/(\\d+)').exec(String((ref && (ref.$ref || ref)) || '')); return m ? m[1] : null; };
  const leagueSlug = (L) => L.path.split('/')[1];
  const wl = (rec) => {
    if (!rec) return null; const st = {}; (rec.stats || []).forEach((s) => { st[s.name] = s.value; });
    const m = /^(\d+)-(\d+)/.exec(String(rec.summary || rec.displayValue || ''));
    const w = st.wins != null ? Math.round(st.wins) : m ? +m[1] : null, l = st.losses != null ? Math.round(st.losses) : m ? +m[2] : null;
    return w == null || l == null ? null : { text: `${w}-${l}`, wins: w, losses: l };
  };
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  const ageOn = (iso, now) => { const b = Date.parse(iso || ''); if (!isFinite(b)) return null; const d = new Date(b), n = new Date(now);
    let a = n.getUTCFullYear() - d.getUTCFullYear(); if (n.getUTCMonth() < d.getUTCMonth() || (n.getUTCMonth() === d.getUTCMonth() && n.getUTCDate() < d.getUTCDate())) a -= 1; return a > 0 && a < 110 ? a : null; };
  const nowMs = () => (U.nowMs ? U.nowMs() : Date.now());
  const stampOf = (src) => U.stamp(Date.now(), src);
  const done = (o) => U.finish(o);
  const failOf = (base, e) => done(Object.assign(base, { empty: true, error: { code: 'error', message: String((e && e.message) || e) }, updatedAt: U.stamp(null, null) }));

  /* ============================== the coach ============================== */
  async function coach(league, teamId, coachId, name) {
    const L = LEAGUES[league];
    const base = { league: league || null, teamId: teamId == null ? null : String(teamId), id: coachId == null ? null : String(coachId), name: name || null, photo: null, age: null, birthplace: null, team: null,
      season: null, career: null, playoffs: null, yearsWithTeam: null, experience: null };
    if (!L || !coachId) return done(Object.assign(base, { empty: true, error: { code: 'not-found', message: 'No coach id.' }, updatedAt: U.stamp(null, null) }));
    try {
      const lg = `${HW.ESPN.core}sports/basketball/leagues/${leagueSlug(L)}`;
      const y0 = HW.seasonYear();
      /* this season's record, else last season's (the WNBA between seasons) */
      let yr = y0, doc = await get(`${lg}/seasons/${yr}/coaches/${coachId}`);
      if (!doc) { yr = y0 - 1; doc = await get(`${lg}/seasons/${yr}/coaches/${coachId}`); }
      const ctx = await U.baseCtx([league]);
      base.team = U.teamModel(L, { id: String(teamId) }, ctx);
      if (!doc) return done(Object.assign(base, { empty: true, error: null, updatedAt: stampOf('ESPN') }));
      const full = [doc.firstName, doc.lastName].filter(Boolean).join(' ');
      base.name = name || full || null;
      const docTeam = idFrom(doc.team, 'teams') || idFrom(((doc.records || [])[0] || {}).team, 'teams');
      const same = !!name && norm(full) === norm(name) && docTeam === String(teamId);
      base.photo = same && doc.headshot && doc.headshot.href ? String(doc.headshot.href) : null;
      base.age = ageOn(doc.dateOfBirth, nowMs());
      const bp = doc.birthPlace || {}; base.birthplace = [bp.city, bp.state || bp.country].filter(Boolean).join(', ') || null;
      base.experience = doc.experience != null && isFinite(+doc.experience) ? +doc.experience : null;
      const recRef = ((doc.records || []).find((r) => idFrom(r.team, 'teams') === String(teamId)) || {}).record;
      const person = await get(coreUrl(doc.person && doc.person.$ref) || `${lg}/coaches/${coachId}`);
      const [season, careers] = await Promise.all([
        get(coreUrl(recRef && recRef.$ref) || `${lg}/seasons/${yr}/types/2/coaches/${coachId}/record`, 600000),
        Promise.all(((person && person.careerRecords) || []).map((r) => get(coreUrl(r.$ref))))]);
      const s = wl(season); if (s && docTeam === String(teamId)) base.season = Object.assign({ label: yr === y0 ? 'This season' : 'Last season' }, s);
      const byName = (re) => careers.find((c) => c && re.test(String(c.name || c.type || '')));
      base.career = wl(byName(/regular/i)); base.playoffs = wl(byName(/post|playoff/i));
      /* seasons in a row with this team, newest first; one season ESPN does not answer leaves the count unknown */
      const years = ((person && person.coachSeasons) || []).map((r) => +((/seasons\/(\d{4})/.exec(r.$ref || '') || [])[1])).filter((x) => x && x <= yr).sort((a, b) => b - a);
      if (years.length && years[0] === yr && docTeam === String(teamId)) {
        const docs = await Promise.all(years.slice(1, 16).map((y) => get(`${lg}/seasons/${y}/coaches/${coachId}`)));
        let n = 1, known = true;
        for (let i = 0; i < docs.length; i++) {
          if (years[i + 1] !== years[i] - 1) break;                     // a gap: the run with this team ended
          const d = docs[i]; if (!d) { known = false; break; }
          if (idFrom(d.team, 'teams') !== String(teamId)) break;
          n += 1;
        }
        base.yearsWithTeam = known ? n : null;
      }
      return done(Object.assign(base, { empty: false, error: null, updatedAt: stampOf('ESPN coaches') }));
    } catch (e) { return failOf(base, e); }
  }

  /* ============================== transactions ============================== */
  /* the verbs ESPN writes, the direction each one moves a player, and the word the row shows */
  const VERBS = [
    [/^re-?signed\b/i, null], [/^signed\b/i, 'in', 'Signed'], [/^claimed\b/i, 'in', 'Claimed'], [/^acquired\b/i, 'in', 'Traded'], [/^recalled\b/i, 'in', 'Recalled'],
    [/^activated\b/i, null], [/^waived\b/i, 'out', 'Waived'], [/^released\b/i, 'out', 'Released'], [/^traded\b/i, 'out', 'Traded'], [/^assigned\b/i, 'out', 'Assigned'],
    [/^(exercised|declined|guaranteed|converted|placed|named|hired|fired|promoted|extended|suspended|reinstated|terminated)\b/i, null]];
  const VERB_WORDS = 'Re-signed|Signed|Claimed|Acquired|Recalled|Activated|Waived|Released|Traded|Assigned|Exercised|Declined|Guaranteed|Converted|Placed|Named|Hired|Fired|Promoted|Extended|Suspended|Reinstated|Terminated';
  const SPLIT = new RegExp('\\.\\s+(?=(?:' + VERB_WORDS + ')\\b)');
  const POS = '(?:(?:PG|SG|SF|PF|G|F|C)(?:[/-](?:G|F|C))?s?)';
  const NAMEWORD = "[A-Z][A-Za-z'’.\\-]*";
  const LINK = "(?:de|del|da|di|van|der|la|le)";
  /* the people a run of words names: "Fs Giannis Antetokounmpo and Bobby Portis", "Gs Tyler Herro, Jaime Jaquez Jr. and
     Kasparas Jakucionis, C Kel'el Ware and draft considerations" */
  function namesIn(words) {
    const out = []; if (!words) return out;
    words.split(/,\s*|\s+and\s+/).forEach((part) => {
      const t = part.trim().replace(/\.$/, (m) => (/\b(Jr|Sr)$/.test(part.trim().slice(0, -1)) ? m : ''));
      if (!/^[A-Z]/.test(t)) return;                                      // "draft considerations", "a 2032 second-round pick", "cash"
      const m = new RegExp(`^(?:${POS}\\s+)?(${NAMEWORD}(?:\\s+(?:${NAMEWORD}|${LINK}))+)$`).exec(t);
      if (m && !/^(?:(?:The|A|An)\s|(?:G-League|G League|NBA|WNBA)\b)/.test(m[1])) out.push(m[1].replace(/\s+/g, ' '));
    });
    return out;
  }
  /* "Signed G Cam Thomas to a rest-of-season contract" -> the words between the verb and the first stop word */
  const headNames = (rest) => { const cut = rest.search(/\s+(?:to|from|off|in|on|for|with|as)\s+(?:a|an|the|two|three|rest|waivers|exchange|[A-Z]|\d)/); return namesIn(cut >= 0 ? rest.slice(0, cut) : rest.replace(/\.$/, '')); };

  /** parse(description) -> [{dir, type, name, fromText, toText}] for one ESPN transaction description. Exported for tests. */
  function parse(desc) {
    const out = []; if (!desc) return out;
    String(desc).trim().split(SPLIT).forEach((sent) => {
      const s = sent.trim().replace(/\s+/g, ' '); const v = VERBS.find(([re]) => re.test(s)); if (!v || !v[1]) return;
      if (/\bextension\b/i.test(s)) return;                                 // a contract extension keeps a player: not a move
      const rest = s.replace(/^\S+\s+/, '');
      const kind = v[2];
      if (/^acquired/i.test(s)) {
        const fm = /\bfrom\s+(.+?)(?:\s+in exchange for\s+(.+?))?\.?$/.exec(rest); const fromText = fm ? fm[1].replace(/^the\s+/i, '').replace(/\s+(in a|via)\b.*$/, '') : null;
        headNames(rest).forEach((n) => out.push({ dir: 'in', type: kind, name: n, fromText, toText: null }));
        if (fm && fm[2]) namesIn(fm[2].replace(/\.$/, '')).forEach((n) => out.push({ dir: 'out', type: kind, name: n, fromText: null, toText: fromText }));
        return;
      }
      let fromText = null, toText = null;
      const to = /\bto\s+(?:the\s+)?(.+?)(?:\s+(?:for|in exchange for)\b.*)?\.?$/.exec(rest);
      if (kind === 'Traded' && to) toText = to[1].replace(/\.$/, '');
      if (kind === 'Assigned') toText = /g[- ]?league/i.test(rest) ? 'G League' : null;
      if (kind === 'Recalled') fromText = /g[- ]?league/i.test(rest) ? 'G League' : null;
      if (kind === 'Claimed') { const f = /\bfrom\s+(?:the\s+)?(.+?)\.?$/.exec(rest); fromText = f ? f[1] : null; }
      /* "Signed F Myron Gardner to a rest-of-season contract and G Trevor Keels to a two-way contract": every person named */
      const names = []; rest.split(/\s+and\s+(?=(?:[A-Z]{1,2}s?\s+)?[A-Z][a-z])/).forEach((chunk) => headNames(chunk).forEach((n) => names.push(n)));
      names.forEach((n) => out.push({ dir: v[1], type: kind, name: n, fromText, toText }));
    });
    return out;
  }

  /* a team named in words ("Utah", "the Milwaukee Bucks", "Oklahoma City Thunder") among the league's teams; null when
     the words fit none or more than one */
  function teamNamed(L, words, ctx) {
    const w = norm(words).replace(/^the\s+/, ''); if (!w) return null;
    const all = Object.values((ctx.idx[L.key] || { byId: {} }).byId);
    const tries = [(t) => norm(t.name) === w, (t) => norm(t.loc) === w, (t) => norm(t.short) === w || norm(t.nick) === w, (t) => norm(t.abbr) === w];
    for (const f of tries) { const hit = all.filter(f); if (hit.length === 1) return U.teamModel(L, hit[0], ctx); if (hit.length > 1) return null; }
    return null;
  }
  const dateText = (iso) => { const t = Date.parse(iso || ''); if (!isFinite(t)) return null; return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }); };
  const pHref = (lk, id) => (id ? `#player/${lk}/${id}` : null);

  async function transactions(league, teamId) {
    const L = LEAGUES[league]; const id = teamId == null ? null : String(teamId);
    const base = { league: league || null, teamId: id, source: null, note: null, arrivals: [], departures: [] };
    if (!L || !id || league === 'unrivaled') return done(Object.assign(base, { empty: true, error: { code: 'not-found', message: 'No transactions for this team.' }, updatedAt: U.stamp(null, null) }));
    try {
      const college = /^ncaa/.test(league);
      const ctx = await U.baseCtx(college ? [league, 'nba'] : [league]);
      const me = U.teamModel(L, { id }, ctx);
      const teamVm = await RV.team(league, id);
      const roster = ((teamVm && teamVm.roster) || []).map((r) => r.player).filter(Boolean);
      if (!college) {
        const feed = await get(`${HW.ESPN.site}${L.path}/transactions?team=${id}&limit=100`, 1800000);
        const list = (feed && feed.transactions) || [];
        if (list.length) return done(Object.assign(base, feedRows(L, list, me, roster, ctx, await U.dataFile('leaders.json')), { source: 'feed', empty: false, error: null, updatedAt: stampOf('ESPN transactions') }));
        if (!feed && league === 'nba') return done(Object.assign(base, { empty: true, error: { code: 'feed', message: 'The transactions feed did not answer.' }, updatedAt: stampOf(null) }));
      }
      const cmp = await rosterRows(L, id, me, roster, teamVm, ctx);
      return done(Object.assign(base, cmp, { source: 'roster', empty: !(cmp.arrivals.length || cmp.departures.length), error: null, updatedAt: stampOf('ESPN rosters') }));
    } catch (e) { return failOf(base, e); }
  }

  /* NBA and WNBA: one row per player per move, newest first; the same move sent twice (ESPN repeats some) shows once */
  function feedRows(L, list, me, roster, ctx, hub) {
    const hubPs = ((hub && hub.leagues && hub.leagues[L.key]) || {}).players || [];
    const onRoster = (n) => roster.find((p) => norm(p.name && (p.name.full || p.name)) === norm(n));
    /* a photo only for that person: an exact name on the team the row puts them on now */
    const hubOn = (n, team) => (team && team.abbr ? hubPs.find((p) => norm(p.n) === norm(n) && String(p.team || '').toUpperCase() === String(team.abbr).toUpperCase()) : null);
    const seen = new Set(); const arrivals = [], departures = [];
    list.slice().sort((a, b) => Date.parse(b.date || 0) - Date.parse(a.date || 0)).forEach((t) => {
      parse(t.description).forEach((mv) => {
        const k = `${mv.dir}|${norm(mv.name)}|${mv.type}`;
        const prev = [...seen].find((x) => x.startsWith(k + '|')); const ts = Date.parse(t.date || 0);
        if (prev && Math.abs(+prev.split('|').pop() - ts) < 14 * 864e5) return; seen.add(k + '|' + ts);
        const fromT = mv.dir === 'in' ? (mv.fromText && mv.fromText !== 'G League' ? teamNamed(L, mv.fromText, ctx) : null) : me;
        const toT = mv.dir === 'out' ? (mv.toText && mv.toText !== 'G League' ? teamNamed(L, mv.toText, ctx) : null) : me;
        let player = { id: null, name: mv.name, photo: null, href: null };
        const here = mv.dir === 'in' ? onRoster(mv.name) : null;
        const h = here ? null : hubOn(mv.name, mv.dir === 'in' ? me : toT);
        if (here) player = { id: here.id || null, name: mv.name, photo: here.photo || null, href: here.href || pHref(L.key, here.id) };
        else if (h) { const ph = U.photoOf(L, h.id, h.img); player = { id: String(h.id), name: mv.name, photo: ph.photo, href: pHref(L.key, h.id) }; }
        const row = { key: `${mv.dir}-${norm(mv.name)}-${ts}`, player, type: mv.type, from: fromT, fromText: fromT ? null : mv.fromText || null, to: toT, toText: toT ? null : mv.toText || null, date: t.date || null, dateText: dateText(t.date) };
        (mv.dir === 'in' ? arrivals : departures).push(row);
      });
    });
    return { arrivals, departures, note: null };
  }

  /* college (and a WNBA team with nothing in the feed): this season's roster against last season's */
  async function rosterRows(L, id, me, roster, teamVm, ctx) {
    const lg = `${HW.ESPN.core}sports/basketball/leagues/${leagueSlug(L)}`;
    const y = HW.seasonYear();
    const last = await get(`${lg}/seasons/${y - 1}/teams/${id}/athletes?limit=200`);
    const lastIds = ((last && last.items) || []).map((x) => idFrom(x, 'athletes')).filter(Boolean);
    if (!last || !lastIds.length || !roster.length) return { arrivals: [], departures: [], note: !last ? "Last season's roster did not load." : null };
    const now = new Set(roster.map((p) => String(p.id)));
    const newIds = roster.filter((p) => p.id && !lastIds.includes(String(p.id))).slice(0, 30);
    const goneIds = lastIds.filter((x) => !now.has(x)).slice(0, 30);
    const teamOf = async (lk, ref) => { const tid = idFrom(ref, 'teams'); if (!tid) return null; const LL = LEAGUES[lk]; return LL ? U.teamModel(LL, { id: tid }, ctx) : null; };
    const arrivals = await Promise.all(newIds.map(async (p) => {
      const was = await get(`${lg}/seasons/${y - 1}/athletes/${p.id}`);
      const tid = was && idFrom(was.team, 'teams');
      const from = tid && tid !== id ? await teamOf(L.key, was.team) : null;
      return { key: `in-${p.id}`, player: { id: String(p.id), name: p.name && (p.name.full || p.name), photo: p.photo || null, href: p.href || pHref(L.key, p.id) }, type: 'Roster change', from, fromText: null, to: me, toText: null, date: null, dateText: null };
    }));
    const departures = (await Promise.all(goneIds.map(async (aid) => {
      const [was, nowDoc] = await Promise.all([get(`${lg}/seasons/${y - 1}/athletes/${aid}`), get(`${lg}/seasons/${y}/athletes/${aid}`)]);
      const name = was && (was.displayName || was.fullName); if (!name) return null;    // a player ESPN no longer answers for is left out, never guessed
      let to = null, toText = null;
      const nt = nowDoc && idFrom(nowDoc.team, 'teams');
      if (nt && nt !== id) to = await teamOf(L.key, nowDoc.team);
      const pro = (nowDoc && nowDoc.proAthlete) || (was && was.proAthlete);
      if (!to && pro && pro.$ref) {
        const proLk = /leagues\/wnba\//.test(pro.$ref) ? 'wnba' : /leagues\/nba\//.test(pro.$ref) ? 'nba' : null;
        const pd = proLk ? await get(coreUrl(pro.$ref)) : null;
        to = pd && pd.team ? await teamOf(proLk, pd.team) : null; if (!to && proLk) toText = proLk === 'nba' ? 'NBA' : 'WNBA';
      }
      const photo = was.headshot && was.headshot.href ? String(was.headshot.href) : null;   // ESPN's picture for this athlete id
      return { key: `out-${aid}`, player: { id: String(aid), name, photo, href: pHref(L.key, aid) }, type: 'Roster change', from: me, fromText: null, to, toText, date: null, dateText: null };
    }))).filter(Boolean);
    const byName = (a, b) => String(a.player.name).localeCompare(String(b.player.name));
    return { arrivals: arrivals.filter((r) => r.player.name).sort(byName), departures: departures.sort(byName), note: "From this season's and last season's rosters. Dates are not published." };
  }

  RV.coach = coach;
  RV.transactions = transactions;
  RV._people = { parse, namesIn, teamNamed, coreUrl, keyOf, wl, ageOn };
})(typeof window !== 'undefined' ? window : globalThis);
