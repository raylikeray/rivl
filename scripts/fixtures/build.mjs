// Rebuild: node scripts/fixtures/build.mjs scripts/fixtures
// Builds scripts/fixtures/*.html from what the cloud browser showed on prepranks.com (Dec 5 2026).
// Text, links, order and the five-icon star groups follow the accessibility snapshots; class names and the exact
// icon markup are stand-ins (the browser tools do not expose raw HTML).
import { writeFileSync, mkdirSync } from 'node:fs';
const dir = process.argv[2]; mkdirSync(dir, { recursive: true });
const NOTE = n => `<!-- RIVL test fixture, rebuilt from the cloud browser's view of ${n} on Dec 5 2026.
     Text, links and order match the live page; tag names, classes and icon markup are stand-ins, not PrepRanks' own HTML. -->\n`;
const FULL = '<svg viewBox="0 0 24 24" class="pr-star"><path d="M12 2l3 7h7l-5.5 4 2 7-6.5-4.5L5.5 20l2-7L2 9h7z"/></svg>';
const EMPTY = '<svg viewBox="0 0 24 24" class="pr-star pr-star-off"><path d="M12 2l3 7h7l-5.5 4 2 7-6.5-4.5L5.5 20l2-7L2 9h7z"/><path d="M0 0h24v24H0z" fill="none"/></svg>';
const stars = (n, label) => `<button aria-label="What is ${label}?"><span class="pr-stars">${FULL.repeat(n)}${EMPTY.repeat(5 - n)}</span></button>`;
const head = (t) => `<!DOCTYPE html><html><head><title>${t}</title></head><body><header><a href="/"><span>P</span><span>PrepRanks</span></a><nav aria-label="Primary"><button>Sports<svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></button><button>Data<svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></button></nav><a href="/games/">Games</a></header>`;
const foot = `<footer><p>Rankings for high school football and basketball recruits.</p><div>Rankings combine ON3, 247Sports, Rivals and ESPN. PrepRanks is not affiliated with any of them.</div></footer></body></html>`;
const slugName = n => n.toLowerCase().replace(/\./g, '').replace(/'/g, '-').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// [rank, cons, name, slugYear, pos, cls, ht, wt, school, schoolSlug, loc, college, stars, signals, gap, score]
function list(sport, label, year, tracked, rows, more) {
  const tr = rows.map(([rk, cons, n, sy, pos, cls, ht, wt, school, sslug, loc, college, st, sig, gap, score]) => {
    const slug = `/${sport}/recruits/${n === 'CJ Rosser' ? 'c-j-rosser' : slugName(n)}-${sy}/`;
    const commit = college ? `<td><a href="/colleges/${slugName(college)}/">${college}</a></td>` : `<td><button aria-label="What is Commitment Status?">Uncommitted</button></td>`;
    const sigs = sig.length ? `<td><div>${sig.map(s => `<button aria-label="What is ${s === 'MVI' ? 'MVI' : s === 'ELITE' ? 'Elite' : 'Flip Watch'}?"><span><svg viewBox="0 0 24 24"><path d="M4 4h16"/></svg><span>${s}</span></span></button>`).join('')}</div></td>` : '<td><span>—</span></td>';
    return `<tr><td><div><button aria-label="What is PrepRanks National Rank?">${rk}</button><button aria-label="What is Consensus Rank?">·${cons}</button></div></td>`
      + `<td><div><img src="https://example.invalid/photo/${slugName(n)}.png" alt="${n}"><div><a href="${slug}">${n}</a><div><button aria-label="What is Position Codes?">${pos}</button> · <button aria-label="What is Class Year?">'${cls}</button> · ${ht}${wt ? ` · ${wt}` : ''}</div></div></div></td>`
      + `<td><div><a href="/schools/${sslug}/">${school.replace(/'/g, '&#x27;')}</a><button aria-label="What is Region?">${loc}</button></div></td>`
      + commit + `<td>${stars(st, 'Composite Stars')}</td>` + sigs
      + `<td><button aria-label="What is Rank Gap?"><span><svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>${gap}</span></button></td>`
      + `<td><button aria-label="What is PrepRanks Score?"><span><span>PR</span><span>${score}</span></span></button></td></tr>`;
  }).join('\n');
  return NOTE(`/${sport}/recruits/year/${year}/`) + head(`Class of ${year} ${label} Recruits | PrepRanks`)
    + `<main><div><span>${label} · Class of ${year}</span><h1>Class of ${year} ${label} Recruits</h1><span>Ranked by PrepRanks score.</span></div><div><span>Tracking</span><span>${tracked}</span></div>`
    + `<table><thead><tr><th><button aria-label="What is PrepRanks National Rank?">RK<span>i</span></button></th><th>Recruit</th><th>School / State</th><th>Commitment</th><th>Stars</th><th>Signals</th><th>Vs. consensus</th><th>PR Score</th></tr></thead><tbody>\n${tr}\n</tbody></table>`
    + `<div>${more}</div></main>` + foot;
}

const boys27 = [
  [1, 7, 'Lewis Uvwo', 2027, 'C', 27, `6'11"`, 225, 'Prolific Prep', 'prolific-prep', 'Napa, CA', null, 5, ['MVI', 'ELITE'], 6, '100.0'],
  [2, 2, 'CJ Rosser', 2027, 'PF', 27, `6'10"`, 200, 'Southeastern Prep', 'southeastern-prep', 'FL', null, 5, ['MVI', 'ELITE'], 0, '100.0'],
  [3, 5, 'Marcus Spears Jr.', 2027, 'PF', 27, `6'9"`, 210, 'Dynamic Prep', 'dynamic-prep', 'Dallas, TX', null, 5, ['MVI', 'ELITE'], 2, '99.6'],
  [4, 3, 'DeMarcus Henry', 2027, 'SF', 27, `6'7"`, 200, 'Compass Prep', 'compass-prep', 'Chandler, AZ', null, 5, ['MVI', 'ELITE'], 1, '98.7'],
  [5, 4, 'AJ Williams', 2028, 'SF', 27, `6'7"`, 200, "Eagle's Landing Christian Academy", 'eagle-s-landing-christian-academy', 'Mcdonough, GA', null, 5, ['MVI', 'ELITE'], 1, '98.6'],
  [6, 13, 'Darius Wabbington', 2027, 'C', 27, `6'10"`, 245, 'Sunnyslope', 'sunnyslope', 'Phoenix, AZ', 'Indiana Hoosiers', 5, ['ELITE'], 7, '97.4'],
  [7, 20, 'Paul Osaruyi', 2027, 'C', 27, `6'9"`, 225, 'Bella Vista College Preparatory School', 'bella-vista-college-preparatory-school', 'Glendale, AZ', null, 4, [], 13, '97.2'],
  [8, 8, 'Asa Montgomery', 2027, 'SF', 27, `6'7"`, 200, 'Hillgrove', 'hillgrove', 'Powder Springs, GA', null, 5, ['ELITE'], 0, '97.0'],
  [9, 1, 'Beckham Black', 2027, 'PG', 27, `6'3"`, 180, 'Southeastern Prep', 'southeastern-prep', 'FL', null, 5, ['MVI', 'ELITE'], 8, '95.7'],
  [10, 28, 'Ahmed Nur', 2027, 'PF', 27, `6'8"`, 190, 'Bella Vista College Preparatory School', 'bella-vista-college-preparatory-school', 'Glendale, AZ', 'Ole Miss Rebels', 4, ['FLIP WATCH', 'MVI'], 18, '95.0'],
  [11, 17, 'Isaiah Hill', 2027, 'C', 27, `7'0"`, 205, 'Pike', 'pike', 'Indianapolis, IN', 'Purdue Boilermakers', 4, [], 6, '94.8'],
  [48, 38, 'Oneal Delancy', 2027, 'SG', 27, `6'3"`, 170, 'Montverde Academy', 'montverde-academy', 'Montverde, FL', 'Houston Cougars', 4, [], 10, '85.2'],
  [49, 42, 'Deng Ngor', 2027, 'SF', 27, `6'8"`, 195, 'Fort Erie International Academy', 'fort-erie-international-academy', 'Quebec City, AB', 'Ohio State Buckeyes', 4, [], 7, '85.0'],
  [50, 49, 'Justin Wise', 2027, 'SG', 27, `6'4"`, 175, 'North Oconee', 'north-oconee', 'Bogart, GA', 'Georgia Bulldogs', 4, ['MVI'], 1, '84.9']
];
const girls28 = [
  [1, 2, 'Sydney Douglas', 2028, 'PF', 28, `6'6"`, null, 'Centennial', 'centennial', 'Corona, CA', null, 4, ['MVI'], 1, '89.5'],
  [2, 4, 'Ella Peper', 2028, 'SF', 28, `6'4"`, null, 'Dexter School', 'dexter-school', 'Brookline, MA', null, 4, ['MVI'], 2, '86.5'],
  [2, 11, 'Nyajuacni Riak', 2028, 'SF', 28, `6'2"`, null, 'Lafollette', 'lafollette', 'Madison, WI', null, 4, ['MVI'], 9, '86.5'],
  [3, 1, 'Tatianna Griffin', 2028, 'SG', 28, `6'0"`, null, 'Ontario Christian', 'ontario-christian', 'Ontario, CA', null, 4, [], 2, '85.5'],
  [3, 6, 'Amel Cook', 2028, 'SG', 28, `5'11"`, null, 'Windward School', 'windward-school', 'Los Angeles, CA', null, 4, [], 3, '85.5'],
  [4, 5, 'Chloe Johnson', 2028, 'PG', 28, `6'0"`, null, 'Marshall', 'marshall-duluth-mn', 'Duluth, MN', null, 4, [], 1, '84.5'],
  [5, 3, 'Jordyn Haywood', 2028, 'SG', 28, `6'1"`, null, 'Mary Institute and Saint Louis Country Day School', 'mary-institute-and-saint-louis-country-day-school', 'Saint Louis, MO', null, 4, ['MVI'], 2, '83.5'],
  [5, 8, 'Hailey Benbow', 2028, 'SG', 28, `5'9"`, null, 'Rutgers Prep', 'rutgers-prep', 'Somerset, NJ', null, 4, ['MVI'], 3, '83.5'],
  [5, 9, 'Giovanna Burress', 2028, 'SG', 28, `5'10"`, null, 'DePaul Catholic', 'depaul-catholic', 'Wayne, NJ', null, 4, [], 4, '83.5'],
  [5, 10, 'Khloe Nicholson', 2028, 'SF', 28, `6'1"`, null, 'Quincy', 'quincy', 'Quincy, IL', null, 4, ['MVI'], 5, '83.5'],
  [5, 13, 'Reece Gilpatrick', 2028, 'PF', 28, `6'4"`, null, 'Broomfield', 'broomfield', 'Broomfield, CO', null, 4, ['MVI'], 8, '83.5'],
  [5, 20, 'Erin Thomas', 2028, 'SG', 28, `6'1"`, null, 'Princeton', 'princeton', 'Cincinnati, OH', null, 4, ['MVI'], 15, '83.5']
];
const pager = n => `<div>Rank: <button aria-label="What is PrepRanks National Rank?"><span>PrepRanks</span></button> · <button aria-label="What is Consensus Rank?"><span>·consensus</span></button></div><div>Page 1 of ${n} <a href="?page=2">Next →</a></div>`;
writeFileSync(`${dir}/basketball-year-2027.html`, list('basketball', "Men's Basketball", 2027, '337 tracked · 151 committed', boys27, pager(7) + '<!-- rows 12 to 47 of the live page are left out of this fixture -->'));
writeFileSync(`${dir}/womens-basketball-year-2028.html`, list('womens-basketball', "Women's Basketball", 2028, '25 tracked · 0 committed', girls28, '<!-- rows 13 to 25 of the live page are left out of this fixture -->'));

// Profiles
const badge = (label, word, val) => `<button aria-label="What is ${label}?"><span><svg viewBox="0 0 24 24"><path d="M4 4h16"/></svg><span>${word}</span>${val != null ? `<span>${val}</span>` : ''}</span></button>`;
function profile(o) {
  const svc = o.svc.map(([name, rank, st, rating]) => `<div><span>${name}</span>${rank ? `<button aria-label="What is Service National Rank?">#${rank}</button>` : '<span>—</span>'}<div>${stars(st, 'Service Stars')}<button aria-label="What is Service Rating?">${rating}</button></div></div>`).join('');
  const commit = o.commit
    ? `<div><img src="https://example.invalid/logo/${slugName(o.commit)}.png" alt="${o.commit}"><div><div><button aria-label="What is Commitment Status?">● Committed</button>${o.flip ? badge('Flip Watch', 'FLIP WATCH') : ''}</div><span>${o.commit}</span><span>since ${o.since}</span></div></div>`
    : `<div><button aria-label="What is Commitment Status?">○ Uncommitted</button><div><button aria-label="What is Top Predicted Schools?">Top schools:</button>${o.top.join(' · ')}</div></div>`;
  const first = o.n.split(' ')[0], last = o.n.split(' ').slice(1).join(' ');
  return NOTE(o.path) + head(o.title)
    + `<article><a href="${o.back}">← ${o.label} · Recruits · Class of ${o.cls}</a><div><div><span>${o.label.toUpperCase()} · ${o.region} · CLASS OF ${o.cls}</span><h1>${first}<br>${last}.</h1>`
    + `<div><div><span>POSITION</span><span>${o.pos}</span></div><div><button aria-label="What is Class Year?">CLASS<span>i</span></button><span>${o.cls}</span></div><div><span>HT / WT</span><span>${o.htwt}</span></div><div><button aria-label="What is Hometown?">HOMETOWN<span>i</span></button><span>${o.home}</span></div><div><span>SCHOOL</span><a href="/schools/${o.sslug}/">${o.school.replace(/'/g, '&#x27;')}</a></div></div>`
    + `<div>${o.tier ? badge('Elite', 'ELITE') : ''}${badge('MVI', 'MVI', o.mvi)}${badge('Commitment Risk', 'RISK', o.risk)}${badge('Region', 'REGION', o.region)}${o.flip ? badge('Flip Watch', 'FLIP WATCH') : ''}</div><img src="${o.img}" alt="${o.n}"></div>`
    + `<div><button aria-label="What is PrepRanks Score?"><span><span>PR SCORE</span><span>${o.score}</span><span>/ 100</span></span></button><div><button aria-label="What is PrepRanks National Rank?">#<span>${o.rank}</span><span>National</span></button><div><button aria-label="What is Consensus Rank?">Consensus <span>#${o.cons}</span></button> · <button aria-label="What is Consensus Position Rank?">${o.pos} #<span>${o.posRank}</span></button></div></div>`
    + stars(o.stars, 'PrepRanks Stars') + commit + `</div></div>`
    + `<section><div><button aria-label="What is PrepRanks Score?">Composite Score Breakdown<span>i</span></button><span>${o.score}/ 100 (capped)</span></div><p>The PrepRanks Score adds six parts.</p><aside><div>Why this score</div><p>No single board drives the rank. We combine ON3, 247, Rivals, and ESPN, then add offers, momentum, scarcity, cross-service agreement, and elite recognition.</p></aside></section>`
    + `<section><div>Proprietary signals</div><h2>PrepRanks Intelligence</h2></section>`
    + `<section><button aria-label="What is Service Rating?">Cross-service consensus<span>i</span></button><h2>How the services see ${last}</h2><div><button aria-label="What is Service Rating?">Service ratings<span>i</span></button><div>${svc}</div></div></section>`
    + `<section><div>Editorial coverage</div><h2>Recent articles</h2><div>No tagged articles yet.</div></section></article>` + foot;
}
const P = [
  { file: 'aj-williams-2028', path: '/basketball/recruits/aj-williams-2028/', title: 'AJ Williams - SF - Class of 2027 Basketball Recruit | PrepRanks', back: '/basketball/recruits/', label: "Men's Basketball", n: 'AJ Williams', cls: 2027, pos: 'SF', htwt: `6'7" · 200.00 lbs`, home: 'Stockbridge, GA', school: "Eagle's Landing Christian Academy", sslug: 'eagle-s-landing-christian-academy', tier: true, mvi: '+85.0', risk: 0, region: 'GA', img: 'https://example.invalid/photo/aj-williams.png', score: '98.6', rank: 5, cons: 4, posRank: 2, stars: 5, top: ['Auburn', 'Georgia'], svc: [['ON3', 5, 5, '98.00'], ['247', null, 5, '98.00'], ['ESPN', null, 5, '94.00']] },
  { file: 'ahmed-nur-2027', path: '/basketball/recruits/ahmed-nur-2027/', title: 'Ahmed Nur - PF - Class of 2027 Basketball Recruit | PrepRanks', back: '/basketball/recruits/', label: "Men's Basketball", n: 'Ahmed Nur', cls: 2027, pos: 'PF', htwt: `6'8" · 190.00 lbs`, home: 'Hopkins, MN', school: 'Bella Vista College Preparatory School', sslug: 'bella-vista-college-preparatory-school', tier: true, mvi: '+82.0', risk: 81, region: 'AZ', flip: true, img: 'https://example.invalid/photo/ahmed-nur.png', score: '95.0', rank: 10, cons: 28, posRank: 4, stars: 5, commit: 'Ole Miss Rebels', since: 'Oct 2026', svc: [['ON3', 49, 4, '94.00'], ['247', null, 4, '93.00'], ['ESPN', null, 4, '89.00']] },
  { file: 'nyajuacni-riak-2028', path: '/womens-basketball/recruits/nyajuacni-riak-2028/', title: 'Nyajuacni Riak - SF - Class of 2028 | PrepRanks', back: '/womens-basketball/recruits/', label: "Women's Basketball", n: 'Nyajuacni Riak', cls: 2028, pos: 'SF', htwt: `6'2"`, home: 'Madison, WI', school: 'Lafollette', sslug: 'lafollette', tier: false, mvi: '+78.0', risk: 0, region: 'WI', img: 'https://example.invalid/photo/nyajuacni-riak.png', score: '86.5', rank: 2, cons: 11, posRank: 3, stars: 4, top: ['Wisconsin', 'Marquette'], svc: [['ON3', 13, 4, '97.00'], ['ESPN', null, 4, '—']] }
];
for (const o of P) writeFileSync(`${dir}/${o.file}.html`, profile(o));
console.log('fixtures written to', dir);
