/* Tiny test harness shared by the browser unit suites. */
const tests = [];
export const test = (name, fn) => tests.push({ name, fn });
export const eq = (a, b, msg) => { if (!Object.is(a, b)) throw new Error((msg || 'not equal') + ': got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b)); };
export const ok = (v, msg) => { if (!v) throw new Error(msg || 'expected true'); };
export const deep = (a, b, msg) => eq(JSON.stringify(a), JSON.stringify(b), msg);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function run() {
  const results = [];
  for (const t of tests) {
    const c = document.createElement('div');
    try { await t.fn(c); results.push({ name: t.name, ok: true }); } catch (e) { results.push({ name: t.name, ok: false, error: String((e && e.stack) || e) }); }
    c.remove();
  }
  window.RVTEST = { done: true, results };
  const out = document.getElementById('out');
  if (out) out.textContent = results.map((r) => (r.ok ? 'ok   ' : 'FAIL ') + r.name + (r.ok ? '' : '\n     ' + r.error)).join('\n');
}
