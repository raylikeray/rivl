// Pulls PrepRanks basketball rankings for RIVL (personal use, with PrepRanks' permission).
// Runs on GitHub Actions once a day and writes data/recruits.json, which the app reads.
// Polite: one list page per class, at most 60 profiles per class, 0.9 s between profiles and 1.5 s between
// classes, an identified user agent, no images copied. A failed profile is retried twice with a longer wait.
//
// Local test against saved pages, no network:
//   PREPRANKS_FIXTURES=scripts/fixtures PREPRANKS_OUT=/tmp/recruits.json node scripts/prepranks.mjs
// A fixture file is the page saved under its last path part: basketball-year-2027.html for
// /basketball/recruits/year/2027/, ahmed-nur-2027.html for /basketball/recruits/ahmed-nur-2027/.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { commitOf } from './recruit-parse.mjs';

const UA = 'RIVL personal app (non-commercial, used with PrepRanks permission)';
const SITE = 'https://www.prepranks.com'; // where prepranks.com redirects; asking it directly saves one redirect per page
const YEARS = [2027, 2028];
const SPORTS = { boys: 'basketball', girls: 'womens-basketball' };
const PROFILES_PER_CLASS = 60;
const FIX = process.env.PREPRANKS_FIXTURES || '';
const OUT = process.env.PREPRANKS_OUT || 'data/recruits.json';
const PAUSE = { profile: FIX ? 0 : 900, list: FIX ? 0 : 1500, retry: FIX ? [0, 0] : [5000, 15000] };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const debug = { markup: {} };
const log = (...a) => console.log(...a);

class HttpError extends Error { constructor(msg, status) { super(msg); this.status = status; } }
async function get(url) {
  if (FIX) {
    const parts = url.replace(/\/+$/, '').split('/');
    const name = /\/year\/\d{4}$/.test(url.replace(/\/+$/, '')) ? `${parts[parts.length - 4]}-year-${parts[parts.length - 1]}` : parts[parts.length - 1];
    const file = `${FIX}/${name}.html`;
    if (!existsSync(file)) throw new HttpError(`no saved page ${file}`, 404);
    return readFileSync(file, 'utf8');
  }
  const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html' } });
  if (!r.ok) throw new HttpError(url + ' ' + r.status, r.status);
  return r.text();
}
// Up to three tries: wait 5 s, then 15 s. A 404 is not retried (the page is gone, a retry would not help).
async function getRetry(url) {
  let last, tries = 0;
  for (let i = 0; i <= PAUSE.retry.length; i++) {
    tries++;
    try { return { html: await get(url), tries }; } catch (e) {
      last = e;
      if (e.status === 404 || i === PAUSE.retry.length) break;
      await sleep(PAUSE.retry[i]);
    }
  }
  const err = new Error(String(last && last.message || last)); err.tries = tries; err.status = last && last.status; throw err;
}

const ent = s => s.replace(/&amp;/g, '&').replace(/&#39;|&#x27;|&#039;|&rsquo;/g, "'").replace(/&quot;|&#34;/g, '"').replace(/&nbsp;|&#160;/g, ' ');
// Star ratings are drawn as five icons with no text. Before the tags are stripped, each run of five icons becomes
// the text "[[STARS n]]": the filled icons come first and share one markup, the empty ones differ (checked on the
// live page, Dec 5 2026: "4 of 5" shows four gold icons then one grey one, and the grey one has an extra element).
const ICON = '(?:<svg\\b(?:(?!<\\/?svg\\b)[\\s\\S])*<\\/svg>|<img\\b[^>]*>)';
const WRAP = '(?:\\s*<\\/?(?:span|i|div|g)\\b[^>]*>\\s*)*';
const RUN = new RegExp(ICON + '(?:' + WRAP + ICON + '){4}(?!' + WRAP + ICON + ')', 'g');
function starsOf(run) {
  const icons = run.match(new RegExp(ICON, 'g')) || [];
  const norm = s => s.replace(/\s+/g, ' ').replace(/\b(?:id|key|data-[\w-]+)="[^"]*"/g, '');
  const first = norm(icons[0] || '');
  let n = 0; while (n < icons.length && norm(icons[n]) === first) n++;
  return n;
}
const markStars = html => html.replace(RUN, run => ` [[STARS ${starsOf(run)}]] `);
const clean = s => ent(String(s || '').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const num = v => (v == null || v === '' || isNaN(+v) ? null : +v);
// a picture given by the site's own path ("/images/recruits/x.jpg") is kept as a full address on the site
const absUrl = u => (!u ? null : /^https?:\/\//.test(u) ? u : u.startsWith('/') ? SITE + u : null);
const title = x => x.replace(/\b\w/g, c => c.toUpperCase());
const MONTHS = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
const isoMonth = s => { const m = String(s || '').match(/^(\w{3})\w* (\d{4})$/); return m && MONTHS[m[1]] ? `${m[2]}-${String(MONTHS[m[1]]).padStart(2, '0')}` : null; };

// 1) The class list: one table row per recruit, in PrepRanks' own order. RK is PrepRanks' rank, and players on the
// same score share it (1, 2, 2, 3 ...), so the row position is kept too (listPos), and nothing is re-sorted.
// The profile link can carry another year than the class (AJ Williams, class of 2027, lives at aj-williams-2028),
// so any year is accepted inside the table; that was how ranks 5 and 16 of boys 2027 went missing.
function fromList(html, sport, year) {
  const linkRe = new RegExp('<a\\b[^>]*href="(/' + sport + '/recruits/([a-z0-9-]+?)-(\\d{4}))/?"[^>]*>([\\s\\S]*?)</a>');
  let rows = html.match(/<tr\b[\s\S]*?<\/tr>/g) || [];
  if (!rows.some(r => linkRe.test(r))) rows = html.split(/(?=<[a-z]+\b[^>]*role="row")/).slice(1);
  const out = [], seen = new Set(), skipped = [];
  for (const row of rows) {
    const lm = row.match(linkRe);
    if (!lm) { const t = clean(row); if (/^\d{1,3}\b/.test(t)) skipped.push(t.slice(0, 80)); continue; }
    if (seen.has(lm[1])) continue; seen.add(lm[1]);
    if (!debug.markup.listRow) debug.markup.listRow = row.slice(0, 1500);
    const t = clean(markStars(row));
    const name = clean(lm[4]);
    const after = t.slice(t.indexOf(name) + name.length);
    const m = (re, s = t) => (s.match(re) || [])[1] || null;
    const rk = t.match(/^(\d{1,3})\b(?:\s*·\s*(\d{1,4}))?/);
    const school = (row.match(/<a\b[^>]*href="\/schools\/[^"]*"[^>]*>([\s\S]*?)<\/a>/) || [])[1];
    const college = (row.match(/<a\b[^>]*href="\/colleges\/[^"]*"[^>]*>([\s\S]*?)<\/a>/) || [])[1];
    const schoolName = school ? clean(school) : null;
    const img = (row.match(new RegExp('<img[^>]+alt="' + esc(name) + '"[^>]*>', 'i')) || [''])[0];
    out.push({
      n: name,
      rank: rk ? +rk[1] : null,
      listPos: out.length + 1,
      slug: lm[1],
      cls: num(m(/^ ?\S+ · '(\d\d)/, after)) ? 2000 + +m(/^ ?\S+ · '(\d\d)/, after) : year,
      pos: m(/^ ?(\S+) · '\d\d/, after),
      ht: m(/· '\d\d · (\d+'\d+")/, after),
      wt: m(/· \d+'\d+" · (\d{2,3})\b/, after),
      hs: schoolName,
      hsLoc: schoolName ? m(new RegExp(esc(schoolName) + ' (.+?) (?:Uncommitted|Committed|Signed|Enrolled|' + (college ? esc(clean(college)) : '\\[\\[STARS') + ')')) : null,
      cons: rk && rk[2] ? +rk[2] : null,
      status: college ? 'Committed' : m(/\b(Uncommitted|Committed|Signed|Enrolled)\b/),
      commitTo: college ? clean(college) : null,
      compStars: num(m(/\[\[STARS (\d)\]\]/)),
      flip: /FLIP WATCH/.test(t),
      tier: m(/\b(ELITE)\b/),
      score: num(m(/PR (\d+(?:\.\d+)?)\s*$/)),
      img: absUrl((img.match(/src="([^"]+)"/) || [])[1] || null)
    });
  }
  if (out.length && !out.some(r => r.rank)) out.forEach(r => { r.rank = r.listPos; });
  return { rows: out, skipped };
}

// 2) One recruit's profile. Read as text; every field falls back to what the list row already had.
function detail(html, base) {
  const img = (html.match(new RegExp('<img[^>]+alt="' + esc(base.n) + '[^"]*"[^>]*>', 'i')) || [])[0] || '';
  const src = (img.match(/src="([^"]+)"/) || [])[1] || null;
  const t = clean(markStars(html));
  const m = re => (t.match(re) || [])[1] || null;
  if (!debug.markup.profileStars) { const i = html.search(RUN); if (i >= 0) debug.markup.profileStars = html.slice(i, i + 1200); }
  const svc = {};
  for (const name of ['ON3', '247', 'Rivals', 'ESPN']) {
    const r = t.match(new RegExp('(?:^| )' + name + ' (#\\s*\\d+|—) (?:\\[\\[STARS (\\d)\\]\\] )?([\\d.]+|—)'));
    if (r) svc[name] = { rank: r[1] === '—' ? null : +r[1].replace(/\D/g, ''), stars: r[2] ? +r[2] : null, rating: r[3] === '—' ? null : +r[3] };
  }
  const cm = commitOf(t);
  const status = cm ? cm.status : m(/(Uncommitted)(?= Top schools| Composite)/) || base.status;
  const commitTo = cm ? title(cm.school) : base.commitTo || null;
  const logo = commitTo ? ((html.match(new RegExp('<img[^>]+alt="' + esc(commitTo) + '"[^>]*>', 'i')) || [''])[0].match(/src="([^"]+)"/) || [])[1] || null : null;
  // School, then the badges (tier, MVI, RISK, FLIP WATCH), then REGION.
  const seg = m(/ SCHOOL (.+?) (?:REGION [A-Z]{2}\b|PR SCORE)/) || '';
  const hs = seg.split(/ (?:[A-Z]{3,}(?: [A-Z]{2,})* )?(?:MVI [+−-]?[\d.]+|RISK \d+|FLIP WATCH)\b/)[0].replace(/ [A-Z]{4,}(?: [A-Z]{2,})*$/, '').trim();
  const profileRank = num(m(/#\s*(\d+)\s*National/));
  return {
    ...base,
    pos: m(/POSITION (\S+)/) || base.pos,
    ht: m(/HT \/ WT (\d+'\d+")/) || base.ht,
    wt: (m(/HT \/ WT \d+'\d+" · ([\d.]+) lbs/) || '').replace(/\.0+$/, '') || base.wt || null,
    home: m(/HOMETOWN i (.+?) SCHOOL /),
    hs: hs || base.hs,
    region: m(/REGION ([A-Z]{2})\b/),
    tier: m(/ ([A-Z]{4,}(?: [A-Z]{2,})*) (?:MVI|RISK) /) || base.tier || null,
    score: num(m(/PR SCORE ([\d.]+) \/ 100/)) || base.score,
    profileRank,
    cons: num(m(/Consensus #\s*(\d+)/)) || base.cons,
    posRank: m(/Consensus #\s*\d+ · \S+ #\s*(\d+)/),
    stars: num(m(/National Consensus #\s*\d+(?: · \S+ #\s*\d+)? \[\[STARS (\d)\]\]/)),
    status,
    top: (m(/Top schools: (.+?) Composite/) || '').split(' · ').map(x => x.trim()).filter(Boolean),
    commitTo, commitSince: cm ? cm.since : null, commitMonth: cm ? isoMonth(cm.since) : null, commitLogo: logo,
    flip: cm ? cm.flip : !!base.flip,
    svc, img: absUrl(src) || base.img
  };
}

const prev = (() => { try { return JSON.parse(readFileSync(OUT, 'utf8')); } catch { return null; } })();
const FAIL_STOP = 5;
/* A profile that could not be read today keeps what yesterday's run read from it (hometown, region, services, stars,
   position rank), so one bad night never blanks a player's page. Today's list row wins for rank, school, size and
   commitment; top schools and the commit date are only kept when the commitment has not changed. */
const prevBySlug = {};
if (prev) for (const gg of ['boys', 'girls']) for (const rows of Object.values(prev[gg] || {})) for (const r of rows || []) if (r && r.slug && (!r.err || r.profileFrom)) prevBySlug[gg + r.slug] = r;
function keepPrev(list, i, g) {
  const p = prevBySlug[g + list[i].slug]; if (!p) return false;
  const r = list[i]; const same = (p.commitTo || null) === (r.commitTo || null);
  for (const k of ['home', 'region', 'svc', 'stars', 'posRank', 'profileRank']) if (r[k] == null && p[k] != null) r[k] = p[k];
  if (same) for (const k of ['top', 'commitSince', 'commitMonth', 'commitLogo']) if (r[k] == null && p[k] != null) r[k] = p[k];
  if (!r.img && p.img) r.img = p.img;
  r.profileFrom = p.profileFrom || prev.updated || null;   // when the profile was last read
  return true;
}
const result = { updated: new Date().toISOString(), source: 'PrepRanks', url: SITE, boys: {}, girls: {}, missing: [], stale: [] };
for (const [g, sport] of Object.entries(SPORTS)) {
  for (const y of YEARS) {
    const url = `${SITE}/${sport}/recruits/year/${y}/`;
    const key = g + y;
    try {
      const { html } = await getRetry(url);
      const { rows: list, skipped } = fromList(html, sport, y);
      debug[key] = { bytes: html.length, rows: list.length };
      if (!list.length) throw new Error('no recruit rows found on the list page');
      // A list far shorter than yesterday's is a page that did not load whole (or changed shape): keep yesterday's.
      const was = prev && prev[g] && prev[g][y] ? prev[g][y].length : 0;
      // (one day only: when yesterday's was itself kept this way, today's shorter list is taken as PrepRanks' own)
      if (!FIX && was >= 20 && list.length < was / 2 && !(prev.stale || []).includes(key)) throw new Error(`only ${list.length} rows on the list page, ${was} yesterday`);
      for (const s of skipped) { result.missing.push({ gender: g, cls: y, url, error: 'list row without a profile link', row: s }); log(`MISSING ${key} list row without a profile link: ${s}`); }
      let failRun = 0;   // profiles failed in a row in this class
      for (let i = 0; i < Math.min(list.length, PROFILES_PER_CLASS); i++) {
        const purl = SITE + list[i].slug + '/';
        // The site is failing (five profiles in a row, each tried three times): stop asking it for this class.
        if (failRun >= FAIL_STOP) {
          list[i].err = 'not asked: the site failed ' + FAIL_STOP + ' profiles in a row';
          keepPrev(list, i, g); result.missing.push({ gender: g, cls: y, rank: list[i].rank, listPos: list[i].listPos, name: list[i].n, url: purl, error: list[i].err, tries: 0 });
          continue;
        }
        try { const { html: ph, tries } = await getRetry(purl); list[i] = detail(ph, list[i]); failRun = 0; if (tries > 1) log(`retry ok ${key} ${list[i].n} after ${tries} tries`); }
        catch (e) {
          if (e.status !== 404) failRun++;
          list[i].err = String(e.message || e);
          const kept = keepPrev(list, i, g);
          result.missing.push({ gender: g, cls: y, rank: list[i].rank, listPos: list[i].listPos, name: list[i].n, url: purl, error: list[i].err, tries: e.tries });
          log(`MISSING ${key} #${list[i].rank} ${list[i].n} ${purl} :: ${list[i].err} (${e.tries} ${e.tries === 1 ? 'try' : 'tries'}; kept with list-page data${kept ? ' and yesterday\'s profile' : ' only'})`);
          if (failRun === FAIL_STOP) log(`stop ${key}: ${FAIL_STOP} profiles failed in a row; the rest of this class keeps list data and yesterday's profiles`);
        }
        await sleep(PAUSE.profile);
      }
      // Ties: players sharing PrepRanks' number keep it, and say so. Order stays the list's own.
      const count = {}; list.forEach(r => { if (r.rank) count[r.rank] = (count[r.rank] || 0) + 1; });
      list.forEach(r => { r.tied = !!(r.rank && count[r.rank] > 1); if (r.profileRank && r.rank && r.profileRank !== r.rank) log(`note ${key} ${r.n}: list rank ${r.rank}, profile says ${r.profileRank}`); });
      const off = list.filter(r => r.cls && r.cls !== y).map(r => `${r.n} (class ${r.cls})`);
      if (off.length) log(`note ${key}: list shows another class for ${off.join(', ')}`);
      result[g][y] = list;
      debug[key].profiles = list.filter(r => !r.err).length; debug[key].tied = list.filter(r => r.tied).length;
      debug[key].sample = list.slice(0, 1);
    } catch (e) {
      const err = String(e.message || e);
      result.missing.push({ gender: g, cls: y, url, error: 'class list failed: ' + err });
      log(`MISSING ${key} whole class: ${url} :: ${err}`);
      if (prev && prev[g] && prev[g][y]) { result[g][y] = prev[g][y]; result.stale.push(key); log(`kept yesterday's ${key} list (${prev[g][y].length} recruits)`); }
      debug[key] = { error: err };
    }
    await sleep(PAUSE.list);
  }
}
// Stars are read from icon markup that was not checked against the raw page. If every star in the run reads 5, the
// filled and empty icons look alike to the reader and the counts mean nothing: they are dropped (null) rather than shipped.
{
  const vals = []; const each = fn => { for (const gg of ['boys', 'girls']) for (const [yy, rows] of Object.entries(result[gg])) if (!result.stale.includes(gg + yy)) for (const r of rows) fn(r); };
  each(r => { if (r.stars != null) vals.push(r.stars); if (r.compStars != null) vals.push(r.compStars); for (const v of Object.values(r.svc || {})) if (v && v.stars != null) vals.push(v.stars); });
  if (vals.length >= 20 && vals.every(v => v === 5)) {
    each(r => { r.stars = null; r.compStars = null; for (const v of Object.values(r.svc || {})) if (v) v.stars = null; });
    log(`WARN stars: all ${vals.length} star counts read 5, so the star markup was not understood; stars left out of this run`);
  }
}
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(result));
log(`missing: ${result.missing.length}` + (result.missing.length ? ' (see "missing" in ' + OUT + ')' : ''));
// The raw markup of one list row and one star block, so a parser change can be checked against the real page.
for (const k of Object.keys(debug.markup)) debug.markup[k] = debug.markup[k].replace(/\s+/g, ' ').slice(0, 900);
console.log(JSON.stringify(debug, null, 1).slice(0, 6000));
