import { test, eq, ok, sleep, run } from './harness.js';

/* a fake RV that counts calls and answers after a short wait */
const calls = [];
let answer = (fn, args) => ({ empty: false, error: null, updatedAt: '2026-12-05T00:00:00Z', fn, args, n: calls.length });
window.RV = new Proxy({}, {
  get: (_, fn) => (fn === 'then' ? undefined : fn === 'useFixtures' ? () => Promise.resolve() : async (...args) => { calls.push(fn); await sleep(20); return answer(fn, args); }),
});
const D = await import('../core/data.js');

test('query starts one load and shares the in-flight request', async () => {
  D._reset(); calls.length = 0;
  const a = D.query('team', 'nba', '13');
  eq(a.status, 'loading');
  const b = D.query('team', 'nba', '13');
  ok(a === b);
  const p1 = D.load('team', 'nba', '13'); const p2 = D.load('team', 'nba', '13');
  await Promise.all([p1, p2]);
  eq(calls.length, 1, 'requests');
  eq(a.status, 'fresh'); eq(a.data.fn, 'team');
});

test('a fresh answer is served from cache', async () => {
  D._reset(); calls.length = 0;
  await D.load('leaders', 'nba');
  D.query('leaders', 'nba'); await D.load('leaders', 'nba');
  eq(calls.length, 1);
});

test('subscribers hear about changes, batched', async () => {
  D._reset(); calls.length = 0;
  let n = 0;
  const off = D.subscribe(() => n++);
  D.query('player', 'nba', '1'); D.query('player', 'nba', '2');
  await D.load('player', 'nba', '2'); await sleep(50);
  off();
  ok(n >= 1 && n <= 3, 'notifications ' + n);
});

test('an error keeps the last good answer and marks it stale', async () => {
  D._reset(); calls.length = 0;
  await D.load('standings', 'nba');
  const e = D.query('standings', 'nba');
  const good = e.data;
  answer = () => ({ empty: true, error: { code: 'net', message: 'offline' } });
  await D.refresh(() => true);
  ok(e.data === good, 'kept'); eq(e.status, 'stale'); eq(e.error.code, 'net');
  answer = (fn, args) => ({ empty: false, error: null, fn, args });
});

test('rivl:final expires today and the teams involved', async () => {
  D._reset(); calls.length = 0;
  D.beginRender(); D.query('today', {}); D.query('team', 'nba', '13'); D.query('team', 'nba', '99'); D.endRender();
  await sleep(60);
  calls.length = 0;
  document.dispatchEvent(new CustomEvent('rivl:final', { detail: { league: 'nba', id: '1', teams: ['13'] } }));
  await sleep(60);
  eq(calls.sort().join(), 'team,today');
});

test('a live game turning final is detected', async () => {
  D._reset(); calls.length = 0;
  let status = 'live';
  answer = () => ({ empty: false, error: null, leagues: [{ games: [{ league: 'nba', id: '5', status, home: { id: '1' }, away: { id: '2' } }] }] });
  let seen = null;
  const on = (e) => { seen = e.detail; };
  document.addEventListener('rivl:final', on);
  await D.load('today', {});
  status = 'final';
  await D.refresh(() => true);
  await sleep(30);
  document.removeEventListener('rivl:final', on);
  ok(seen, 'no final event'); eq(seen.id, '5'); eq(seen.teams.join(), '1,2');
  answer = (fn, args) => ({ empty: false, error: null, fn, args });
});

run();
