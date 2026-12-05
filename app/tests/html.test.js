/* Renderer tests. Runs in a real browser (tools/test_unit.py opens app/tests/index.html). Each test gets a fresh
   container. Results go to window.RVTEST = {done, results: [{name, ok, error}]}. */
import { html, svg, render, key, nothing, cls } from '../core/html.js';

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
const eq = (a, b, msg) => { if (!Object.is(a, b)) throw new Error((msg || 'not equal') + ': got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b)); };
const ok = (v, msg) => { if (!v) throw new Error(msg || 'expected true'); };
const throws = (fn, re) => { try { fn(); } catch (e) { if (re && !re.test(e.message)) throw new Error('wrong error: ' + e.message); return; } throw new Error('expected an error'); };
const texts = (el, sel) => [...el.querySelectorAll(sel)].map((n) => n.textContent);

test('renders text and attributes', (c) => {
  render(html`<p class="row ${'live'}" title=${'Q3 4:12'}>${'Lakers'} ${101}</p>`, c);
  const p = c.querySelector('p');
  eq(p.className, 'row live'); eq(p.title, 'Q3 4:12'); eq(p.textContent, 'Lakers 101');
});

test('update in place keeps node identity', (c) => {
  const row = (s) => html`<div class="score"><b>${s.away}</b><span>${s.clock}</span><b>${s.home}</b></div>`;
  render(row({ away: 50, home: 48, clock: 'Q3 4:12' }), c);
  const div = c.querySelector('div'); const bs = [...c.querySelectorAll('b')]; const tn = bs[0].firstChild;
  render(row({ away: 52, home: 48, clock: 'Q3 3:50' }), c);
  ok(c.querySelector('div') === div, 'div replaced');
  ok(c.querySelectorAll('b')[0] === bs[0], 'b replaced');
  ok(bs[0].firstChild === tn, 'text node replaced');
  eq(bs[0].textContent, '52'); eq(c.querySelector('span').textContent, 'Q3 3:50');
});

test('unchanged values are not written again', (c) => {
  const t = (v) => html`<p title=${v.t}>${v.x}</p>`;
  render(t({ t: 'a', x: 'b' }), c);
  const p = c.querySelector('p');
  let writes = 0;
  const mo = new MutationObserver((m) => { writes += m.length; });
  mo.observe(c, { subtree: true, attributes: true, characterData: true, childList: true });
  render(t({ t: 'a', x: 'b' }), c);
  const pending = mo.takeRecords(); mo.disconnect();
  eq(writes + pending.length, 0, 'mutations'); ok(c.querySelector('p') === p);
});

test('focus and typed text kept across updates', (c) => {
  const t = (n) => html`<label>${n}<input class="q" .value=${'start'}></label>`;
  document.body.append(c);
  render(t(1), c);
  const input = c.querySelector('input');
  input.focus(); input.value = 'typed by person'; input.setSelectionRange(3, 3);
  render(t(2), c);
  ok(document.activeElement === input, 'focus lost');
  eq(input.value, 'typed by person', 'property overwritten although unchanged');
  eq(input.selectionStart, 3);
  eq(c.querySelector('label').firstChild.nodeType, 8);
});

test('escapes markup in text and attributes', (c) => {
  const evil = '<script>window.__pwned = 1</script><img src=x onerror="window.__pwned=2">';
  render(html`<p title=${evil}>${evil}</p><a href=${'javascript:alert(1)'}>x</a>`, c);
  const p = c.querySelector('p');
  eq(p.textContent, evil); eq(p.title, evil);
  eq(c.querySelectorAll('script,img').length, 0, 'markup was parsed');
  eq(window.__pwned, undefined);
  eq(c.querySelector('a').getAttribute('href'), 'about:blank');
});

test('boolean and property parts', (c) => {
  const t = (on) => html`<button ?disabled=${on} .myProp=${on ? 'yes' : 'no'} aria-pressed=${String(on)}>x</button>`;
  render(t(true), c);
  const b = c.querySelector('button');
  ok(b.disabled); eq(b.myProp, 'yes'); eq(b.getAttribute('aria-pressed'), 'true');
  render(t(false), c);
  ok(!b.disabled); ok(!b.hasAttribute('disabled')); eq(b.myProp, 'no');
});

test('null removes a single-value attribute; nothing renders nothing', (c) => {
  const t = (v) => html`<img alt="" src=${v}><p>${v}</p>`;
  render(t('a.png'), c);
  eq(c.querySelector('img').getAttribute('src'), 'a.png');
  render(t(null), c);
  ok(!c.querySelector('img').hasAttribute('src')); eq(c.querySelector('p').textContent, '');
  render(t(nothing), c);
  ok(!c.querySelector('img').hasAttribute('src'));
});

test('events: handler swaps without rebinding', (c) => {
  const seen = [];
  const t = (tag) => html`<button @click=${(e) => seen.push(tag + ':' + e.type)}>go</button>`;
  render(t('a'), c);
  const b = c.querySelector('button');
  b.click();
  render(t('b'), c);
  b.click(); b.click();
  eq(seen.join(','), 'a:click,b:click,b:click');
  render(html`<button @click=${null}>go</button>`, c);
  c.querySelector('button').click();
  eq(seen.length, 3);
});

test('events keep camelCase names and custom events work', (c) => {
  let got = null;
  render(html`<div @rivl:select=${(e) => { got = e.detail; }}></div>`, c);
  c.firstElementChild.dispatchEvent(new CustomEvent('rivl:select', { detail: 7 }));
  eq(got, 7);
});

test('nested templates and arrays', (c) => {
  const item = (x) => html`<li>${x}</li>`;
  const t = (xs, title) => html`<section><h2>${title}</h2><ul>${xs.map(item)}</ul>${[[html`<i>a</i>`, 'b'], 'c']}</section>`;
  render(t([1, 2, 3], 'NBA'), c);
  eq(texts(c, 'li').join(), '1,2,3'); eq(c.querySelector('section').textContent, 'NBA123abc');
  const lis = [...c.querySelectorAll('li')];
  render(t([1, 2], 'WNBA'), c);
  eq(texts(c, 'li').join(), '1,2'); ok(c.querySelectorAll('li')[0] === lis[0]); eq(c.querySelector('h2').textContent, 'WNBA');
  render(t([1, 2, 3, 4], 'WNBA'), c);
  eq(texts(c, 'li').join(), '1,2,3,4'); ok(c.querySelectorAll('li')[1] === lis[1]);
  render(t([], 'x'), c);
  eq(c.querySelectorAll('li').length, 0);
});

test('keyed reorder moves existing nodes', (c) => {
  const t = (ids) => html`<ul>${ids.map((id) => key(id, html`<li data-id=${id}>${id}</li>`))}</ul>`;
  render(t(['a', 'b', 'c', 'd', 'e']), c);
  const before = Object.fromEntries([...c.querySelectorAll('li')].map((li) => [li.dataset.id, li]));
  let added = 0;
  const mo = new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1) added++; })));
  mo.observe(c, { childList: true, subtree: true });
  render(t(['e', 'c', 'a', 'b', 'd']), c);
  mo.takeRecords(); mo.disconnect();
  const after = [...c.querySelectorAll('li')];
  eq(after.map((li) => li.dataset.id).join(''), 'ecabd');
  after.forEach((li) => ok(before[li.dataset.id] === li, 'node for ' + li.dataset.id + ' was recreated'));
  ok(added <= 3, 'too many moves: ' + added);
  // insert, remove and reorder together
  render(t(['x', 'd', 'e', 'y', 'a']), c);
  const now = [...c.querySelectorAll('li')];
  eq(now.map((li) => li.dataset.id).join(''), 'xdeya');
  ok(now[1] === before.d && now[2] === before.e && now[4] === before.a);
  // reverse
  render(t(['a', 'y', 'e', 'd', 'x']), c);
  eq(texts(c, 'li').join(''), 'ayedx');
  ok(c.querySelector('li') === before.a);
});

test('keyed list keeps focus on an item that did not move', (c) => {
  document.body.append(c);
  const t = (ids) => html`<div>${ids.map((id) => key(id, html`<button data-id=${id}>${id}</button>`))}</div>`;
  render(t(['a', 'b', 'c']), c);
  const b = c.querySelector('[data-id=b]');
  b.focus();
  render(t(['a', 'b', 'c', 'd']), c);
  render(t(['b', 'c', 'd']), c);
  ok(document.activeElement === b, 'focus lost');
});

test('keyed items update their content in place', (c) => {
  const t = (rows) => html`<ul>${rows.map((r) => key(r.id, html`<li>${r.score}</li>`))}</ul>`;
  render(t([{ id: 1, score: 10 }, { id: 2, score: 20 }]), c);
  const li = c.querySelector('li'); const tn = li.firstChild;
  render(t([{ id: 2, score: 21 }, { id: 1, score: 12 }]), c);
  eq(texts(c, 'li').join(), '21,12'); ok(c.querySelectorAll('li')[1] === li); ok(li.firstChild === tn);
});

test('switching templates replaces the content', (c) => {
  const a = (x) => html`<p class="a">${x}</p>`;
  const b = (x) => html`<div class="b"><span>${x}</span></div>`;
  const shell = (x) => html`<main>${x}</main>`;
  render(shell(a(1)), c);
  const main = c.querySelector('main');
  render(shell(b(2)), c);
  ok(c.querySelector('main') === main); ok(!c.querySelector('.a')); eq(c.querySelector('.b span').textContent, '2');
  render(shell('just text'), c);
  eq(main.textContent, 'just text');
  render(shell(a(3)), c);
  eq(main.querySelector('.a').textContent, '3');
  render(b(4), c);
  ok(!c.querySelector('main')); eq(c.querySelector('.b').textContent, '4');
});

test('switching between list, text and template in one place', (c) => {
  const t = (v) => html`<div>${v}</div>`;
  render(t(['a', 'b']), c); eq(c.textContent, 'ab');
  render(t('z'), c); eq(c.textContent, 'z');
  render(t([key(1, 'k1'), key(2, 'k2')]), c); eq(c.textContent, 'k1k2');
  render(t(['p', 'q', 'r']), c); eq(c.textContent, 'pqr');
  render(t(html`<b>t</b>`), c); eq(c.textContent, 't');
  render(t(null), c); eq(c.textContent, '');
});

test('multi-part and unquoted attributes', (c) => {
  const t = (a, b) => html`<p class="x ${a} y ${b}" data-n=${a}></p>`;
  render(t('one', 'two'), c);
  eq(c.querySelector('p').className, 'x one y two'); eq(c.querySelector('p').dataset.n, 'one');
  render(t(null, 3), c);
  eq(c.querySelector('p').className, 'x  y 3'); ok(!c.querySelector('p').hasAttribute('data-n'));
  eq(cls({ a: true, b: false, c: 1 }), 'a c');
});

test('tables keep rows in place', (c) => {
  const row = (r) => key(r.id, html`<tr><td>${r.name}</td><td>${r.pts}</td></tr>`);
  const t = (rows) => html`<table><tbody>${rows.map(row)}</tbody></table>`;
  render(t([{ id: 1, name: 'A', pts: 3 }, { id: 2, name: 'B', pts: 5 }]), c);
  eq(c.querySelectorAll('tbody > tr').length, 2);
  const tr = c.querySelector('tr');
  render(t([{ id: 2, name: 'B', pts: 7 }, { id: 1, name: 'A', pts: 3 }]), c);
  eq(c.querySelectorAll('tbody > tr')[1], tr); eq(c.querySelector('tr td:last-child').textContent, '7');
});

test('svg templates and attributes on svg', (c) => {
  const icon = (n) => html`<svg class="ic" aria-hidden="true"><use href=${'#i-' + n}></use></svg>`;
  render(icon('star'), c);
  eq(c.querySelector('use').getAttribute('href'), '#i-star');
  render(icon('bell'), c);
  eq(c.querySelector('use').getAttribute('href'), '#i-bell');
  render(html`<svg>${svg`<circle r=${4}></circle>`}</svg>`, c);
  eq(c.querySelector('circle').namespaceURI, 'http://www.w3.org/2000/svg'); eq(c.querySelector('circle').getAttribute('r'), '4');
});

test('values in the wrong place throw clear errors', () => {
  throws(() => render(html`<div ${'x'}></div>`, document.createElement('div')), /names/);
  throws(() => render(html`<textarea>${'x'}</textarea>`, document.createElement('div')), /textarea/);
  throws(() => render(html`<p onclick=${'x'}></p>`, document.createElement('div')), /@click/);
  throws(() => render(html`<!-- ${'x'} -->`, document.createElement('div')), /comments/);
});

test('same template in two containers is independent', (c) => {
  const t = (x) => html`<b>${x}</b>`;
  const c2 = document.createElement('div');
  render(t(1), c); render(t(2), c2); render(t(3), c);
  eq(c.textContent, '3'); eq(c2.textContent, '2');
});

test('first render takes over the container', (c) => {
  c.append(document.createElement('hr'), 'placeholder');
  render(html`<p>new</p>`, c);
  eq(c.querySelectorAll('hr').length, 0); eq(c.textContent, 'new');
});

test('a Node value is placed as is', (c) => {
  const n = document.createElement('video');
  render(html`<div>${n}</div>`, c);
  ok(c.querySelector('video') === n);
  render(html`<div>${n}</div>`, c);
  ok(c.querySelector('video') === n);
});

test('large keyed list: 500 rows reversed, every node reused', (c) => {
  const ids = Array.from({ length: 500 }, (_, i) => i);
  const t = (xs) => html`<ol>${xs.map((i) => key(i, html`<li>${i}</li>`))}</ol>`;
  render(t(ids), c);
  const first = c.querySelector('li');
  const t0 = performance.now();
  render(t([...ids].reverse()), c);
  const ms = performance.now() - t0;
  eq(c.querySelector('li:last-child'), first); eq(c.querySelector('li').textContent, '499');
  ok(ms < 200, 'slow: ' + ms);
});

(async () => {
  const results = [];
  for (const t of tests) {
    const c = document.createElement('div');
    try { await t.fn(c); results.push({ name: t.name, ok: true }); } catch (e) { results.push({ name: t.name, ok: false, error: String(e && e.stack || e) }); }
    c.remove();
  }
  window.RVTEST = { done: true, results };
  const out = document.getElementById('out');
  if (out) out.textContent = results.map((r) => (r.ok ? 'ok   ' : 'FAIL ') + r.name + (r.ok ? '' : '\n     ' + r.error)).join('\n');
})();
