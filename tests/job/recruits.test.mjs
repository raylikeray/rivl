// The recruit job's readers and a dry run against the saved PrepRanks pages (no network).
//   node --test tests/job/recruits.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { commitOf } from '../../scripts/recruit-parse.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

test('a commitment line keeps the school and drops PrepRanks badges (M13: "LOCK Baylor Bears")', () => {
  assert.deepEqual(commitOf('x ● Committed LOCK Baylor Bears since Nov 2026 y'), { status: 'Committed', school: 'Baylor Bears', flip: false, lock: true, since: 'Nov 2026' });
  assert.equal(commitOf('● Committed FLIP WATCH Ole Miss Rebels since Oct 2026').school, 'Ole Miss Rebels');
  assert.equal(commitOf('● Committed FLIP WATCH Ole Miss Rebels since Oct 2026').flip, true);
  assert.equal(commitOf('● Signed LSU Tigers since Nov 2026').school, 'LSU Tigers', 'an all-capital school is not a badge');
  assert.equal(commitOf('● Committed UCLA Bruins since Sep 2026').school, 'UCLA Bruins');
  assert.equal(commitOf('Uncommitted Top schools: Kentucky'), null);
});

test('dry run on the saved pages: every row keeps its own class and the source address, commitments are clean', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'rec-')), 'recruits.json');
  execFileSync('node', ['scripts/prepranks.mjs'], { cwd: root, env: Object.assign({}, process.env, { PREPRANKS_FIXTURES: 'scripts/fixtures', PREPRANKS_OUT: out }), stdio: 'pipe' });
  const d = JSON.parse(readFileSync(out, 'utf8'));
  const boys = d.boys['2027'];
  const aj = boys.find((r) => r.n === 'AJ Williams');
  assert.ok(aj, 'AJ Williams is on the 2027 list');
  assert.equal(aj.cls, 2027, "the list shows '27 for him");
  assert.equal(aj.slug, '/basketball/recruits/aj-williams-2028', 'the source address is kept as it is');
  for (const g of ['boys', 'girls']) for (const rows of Object.values(d[g])) for (const r of rows) {
    if (r.commitTo) assert.ok(!/^(LOCK|FLIP WATCH)\b/.test(r.commitTo), r.n + ': ' + r.commitTo);
  }
});
