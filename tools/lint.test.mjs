/* node --test tools/lint.test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { lintText } from './lint.mjs';

const rules = (path, text) => lintText(path, text).map((f) => f.rule);
const LINT = join(dirname(fileURLToPath(import.meta.url)), 'lint.mjs');

test('raw colours fail outside tokens.css', () => {
  assert.deepEqual(rules('app/ui/components.css', '.a { color: #fff; }'), ['colour']);
  assert.deepEqual(rules('app/ui/components.css', '.a { color: rgba(0, 0, 0, .5); }'), ['colour']);
  assert.deepEqual(rules('app/ui/components.css', '.a { color: hsl(0 0% 0%); }'), ['colour']);
  assert.deepEqual(rules('app/ui/tokens.css', ':root { --ink: #111; --hair: 1px; }'), []);
  assert.deepEqual(rules('app/ui/components.css', '.a { color: var(--ink); }'), []);
  assert.deepEqual(rules('app/screens/x.js', "const c = '#c8102e';"), ['colour']);
  assert.deepEqual(rules('app/screens/x.js', "const h = '#today';"), []);
});

test('round 10: the banned blues fail everywhere, tokens.css included', () => {
  assert.deepEqual(rules('app/ui/tokens.css', ':root { --accent: #374EF6; }'), ['blue']);
  assert.deepEqual(rules('app/ui/tokens.css', ':root { --a: #2c6bed; --b: #1D5FE0; }'), ['blue']);
  assert.deepEqual(rules('app/ui/tokens.css', '[data-theme="dark"] { --x: #0F1B3D; --y: #7A8BFF; }'), ['blue']);
  assert.deepEqual(rules('app/ui/components.css', '.a { color: #374EF6; }'), ['colour', 'blue']);
  assert.deepEqual(rules('app/ui/tokens.css', ':root { --brand: #C8102E; }'), []);
});

test('raw px fails outside tokens.css; zero and comments pass', () => {
  assert.deepEqual(rules('app/ui/c.css', '.a { padding: 12px; }'), ['px']);
  assert.deepEqual(rules('app/ui/c.css', '.a { margin: 0px; }'), []);
  assert.deepEqual(rules('app/ui/c.css', '/* a 72px row */ .a { min-height: var(--row); }'), []);
  assert.deepEqual(rules('app/ui/c.css', '.a { width: calc(100% - 1.5px); }'), ['px']);
  assert.deepEqual(rules('app/screens/x.js', 'const t = html`<div class="a">${x}</div>`; // 44px tap'), []);
});

test('!important fails everywhere', () => {
  assert.deepEqual(rules('app/ui/tokens.css', '.a { color: var(--x) !important; }'), ['important']);
});

test('inline styles fail unless they come from the colour or photo helper', () => {
  assert.deepEqual(rules('app/ui/c/row.js', 'html`<div style="color: red">`'), ['style']);
  assert.deepEqual(rules('app/ui/c/row.js', 'html`<div style=${css}>`'), ['style']);
  const ok = "import { teamVars } from '../color.js';\nhtml`<div class=\"band\" style=${teamVars(t)}>`";
  assert.deepEqual(rules('app/ui/c/row.js', ok.replace('../color.js', '../../ui/color.js')), []);
  assert.deepEqual(rules('app/screens/x.js', 'el.style.color = "x";'), ['style']);
  assert.deepEqual(rules('app/screens/x.js', "el.style.setProperty('--team', c);"), ['style']);
  assert.deepEqual(rules('app/ui/color.js', "el.style.setProperty('--team', c);"), []);
  assert.deepEqual(rules('app/ui/color.js', "return '--team: ' + a + '; --team-ink: ' + b;"), []);
  assert.deepEqual(rules('app/ui/color.js', "return '--accent: ' + a;"), ['style']);
  assert.deepEqual(rules('app/screens/x.js', "el.setAttribute('style', s);"), ['style']);
  assert.deepEqual(rules('app/index.html', '<p style="margin:0">x</p>'), ['style']);
  assert.deepEqual(rules('app/index.html', '<style>p{}</style>'), ['style']);
  assert.deepEqual(rules('app/screens/x.js', 'const style = pick(a);'), []);
});

test('raw HTML writes fail; lint-allow exempts one line', () => {
  assert.deepEqual(rules('app/x.js', 'el.innerHTML = s;'), ['html']);
  assert.deepEqual(rules('app/x.js', 'el.innerHTML += s;'), ['html']);
  assert.deepEqual(rules('app/x.js', "el.insertAdjacentHTML('beforeend', s);"), ['html']);
  assert.deepEqual(rules('app/x.js', 'document.write(s);'), ['html']);
  assert.deepEqual(rules('app/x.js', 'if (el.innerHTML === s) go();'), []);
  assert.deepEqual(rules('app/x.js', 'tpl.innerHTML = out; // lint-allow html: static strings'), []);
});

test('em dashes fail', () => {
  assert.deepEqual(rules('app/x.js', "const t = 'Lakers \u2014 Hawks';"), ['dash']);
});

test('the command exits non-zero on a violation and zero when clean', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rvlint-'));
  mkdirSync(join(dir, 'ui'));
  writeFileSync(join(dir, 'ui', 'tokens.css'), ':root { --s1: 4px; --ink: #111; }');
  writeFileSync(join(dir, 'ui', 'c.css'), '.a { padding: var(--s1); color: var(--ink); }');
  let r = spawnSync(process.execPath, [LINT, dir], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  writeFileSync(join(dir, 'ui', 'c.css'), '.a { padding: 4px; }');
  r = spawnSync(process.execPath, [LINT, dir], { encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /c\.css:1: px:/);
});
