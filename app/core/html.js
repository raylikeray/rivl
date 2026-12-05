/* RIVL renderer: a small lit-html-like templating helper with no third-party code.

   html`<p class="row ${cls}" ?hidden=${off} .value=${v} @click=${fn}>${text}</p>`
   render(result, container)

   - A template is parsed once per call site (the strings array is the cache key) into a <template> element.
   - Rendering the same template again into the same place keeps every DOM node and only writes values that changed.
   - Text values become text nodes (escaped by construction). Attribute values go through setAttribute.
     Nothing here ever writes innerHTML from a value; the only innerHTML write is of the template's own static strings.
   - Lists: arrays of values. Wrap items in key(k, tpl) to get keyed diffing that moves existing nodes.

   Value positions:
     text         ${v}            string, number, template result, array, key() item, Node, null/undefined/false/nothing
     attribute    name=${v}       or name="a ${v} b"   (null/undefined/nothing on a single-value attribute removes it)
     boolean      ?name=${b}
     property     .name=${v}
     event        @name=${fn}     (fn may change between renders; the listener is bound once)
   Not supported: values inside <script>, <style>, <textarea>, <title> or comments, and values in tag or attribute
   names. Those throw a clear error at first use. Use .value=${v} for a textarea. */

const MARK = 'rv$' + String(Math.random()).slice(2, 9) + '$';   // attribute value placeholder
const NODE_MARK = '?' + MARK;                                      // comment data for a child position
const ATTR_SUFFIX = '$rv$';
const RAW_TEXT = /^(script|style|textarea|title)$/i;
const URL_ATTR = /^(href|src|action|formaction|xlink:href|poster|srcset)$/i;

export const nothing = Symbol('rv-nothing');

class TemplateResult {
  constructor(strings, values, kind) { this.strings = strings; this.values = values; this.kind = kind; }
}
class Keyed {
  constructor(k, value) { this.key = k; this.value = value; }
}

export const html = (strings, ...values) => new TemplateResult(strings, values, 'html');
export const svg = (strings, ...values) => new TemplateResult(strings, values, 'svg');
/** key(k, value): mark a list item so render() can match it to the same item last time, by k, and move its nodes. */
export const key = (k, value) => new Keyed(k, value);
/** cls({a: true, b: false}) -> "a". A plain helper for class attributes. */
export const cls = (map) => Object.keys(map).filter((k) => map[k]).join(' ');

/* ---------- template preparation ---------- */

const templateCache = new WeakMap();   // strings -> {html: Template, svg: Template}

/* Walk the static strings with a small HTML state machine to learn, for each value, whether it sits in text or in an
   attribute, and build the template HTML with markers. */
function scan(strings) {
  let out = '';
  let state = 'text';          // text | tagname | tag | attrname | beforevalue | unquoted | quoted | comment | raw
  let quote = '';
  let tagName = '';
  let rawTag = '';
  let attrName = '';
  let nameEnd = -1;            // index in `out` where the current attribute name ends
  let bound = false;           // has the current attribute already been marked as bound
  const attrs = [];            // bound attribute names, in source order: {name, strings: n}
  const where = [];            // per value: 'child' | 'attr'

  for (let i = 0; i < strings.length; i++) {
    const s = strings[i];
    for (let j = 0; j < s.length; j++) {
      const c = s[j];
      out += c;
      switch (state) {
        case 'text':
          if (c === '<') {
            if (s.startsWith('!--', j + 1)) { state = 'comment'; out += '!--'; j += 3; }
            else if (/[a-zA-Z/]/.test(s[j + 1] || '')) { state = 'tagname'; tagName = ''; }
          }
          break;
        case 'comment':
          if (c === '>' && out.endsWith('-->')) state = 'text';
          break;
        case 'raw':
          if (c === '>' && new RegExp('</' + rawTag + '\\s*>$', 'i').test(out)) state = 'text';
          break;
        case 'tagname':
          if (/\s/.test(c)) state = 'tag';
          else if (c === '>') state = endTag(tagName);
          else tagName += c;
          break;
        case 'tag':
          if (c === '>') state = endTag(tagName);
          else if (!/[\s/]/.test(c)) { state = 'attrname'; attrName = c; bound = false; }
          break;
        case 'attrname':
          if (c === '=') { nameEnd = out.length - 1; state = 'beforevalue'; }
          else if (/\s/.test(c)) state = 'tag';
          else if (c === '>') state = endTag(tagName);
          else attrName += c;
          break;
        case 'beforevalue':
          if (c === '"' || c === "'") { quote = c; state = 'quoted'; }
          else if (c === '>') state = endTag(tagName);
          else if (!/\s/.test(c)) state = 'unquoted';
          break;
        case 'unquoted':
          if (/\s/.test(c)) state = 'tag';
          else if (c === '>') state = endTag(tagName);
          break;
        case 'quoted':
          if (c === quote) state = 'tag';
          break;
      }
    }
    if (i === strings.length - 1) break;

    // the position of value i
    if (state === 'text') { out += '<!--' + NODE_MARK + '-->'; where.push('child'); continue; }
    if (state === 'beforevalue' || state === 'quoted' || state === 'unquoted') {
      if (state === 'unquoted' && !bound) throw new Error('rv html: a value must be the whole unquoted attribute value (' + attrName + ')');
      if (!bound) {
        if (/^on/i.test(attrName)) throw new Error('rv html: use @' + attrName.slice(2) + '=${fn}, not ' + attrName + '=${...}');
        out = out.slice(0, nameEnd) + ATTR_SUFFIX + out.slice(nameEnd);
        attrs.push({ name: attrName, count: 0 });
        bound = true;
      }
      attrs[attrs.length - 1].count++;
      out += MARK;
      if (state === 'beforevalue') state = 'unquoted';
      where.push('attr');
      continue;
    }
    if (state === 'raw') throw new Error('rv html: values are not allowed inside <' + rawTag + '>');
    if (state === 'comment') throw new Error('rv html: values are not allowed inside comments');
    throw new Error('rv html: values are not allowed in tag or attribute names');
  }
  if (state !== 'text') throw new Error('rv html: template ends inside a tag or comment');
  return { out, attrs, where };

  function endTag(name) {
    if (RAW_TEXT.test(name)) { rawTag = name; return 'raw'; }
    return 'text';
  }
}

function prepare(result) {
  let entry = templateCache.get(result.strings);
  if (!entry) { entry = {}; templateCache.set(result.strings, entry); }
  if (entry[result.kind]) return entry[result.kind];

  const { out, attrs, where } = scan(result.strings);
  const tpl = document.createElement('template');
  // static strings of our own source code only; values are never part of this string
  tpl.innerHTML = result.kind === 'svg' ? '<svg>' + out + '</svg>' : out; // lint-allow html: the template's own static strings, never a value
  if (result.kind === 'svg') {
    const s = tpl.content.firstChild;
    while (s.firstChild) tpl.content.insertBefore(s.firstChild, s);
    s.remove();
  }

  const parts = [];            // {type, index, name, strings}
  const walker = document.createTreeWalker(tpl.content, 129 /* elements and comments */);
  let index = -1;
  let a = 0;
  let node;
  while ((node = walker.nextNode())) {
    index++;
    if (node.nodeType === 8) {
      if (node.data === NODE_MARK) parts.push({ type: 'child', index });
      continue;
    }
    if (!node.hasAttributes()) continue;
    const names = node.getAttributeNames().filter((n) => n.endsWith(ATTR_SUFFIX));
    for (const lower of names) {
      const meta = attrs[a++];
      const raw = node.getAttribute(lower);
      node.removeAttribute(lower);
      const statics = raw.split(MARK);
      const name = meta.name;
      const p = name[0];
      if (p === '.') parts.push({ type: 'prop', index, name: name.slice(1), strings: statics });
      else if (p === '?') parts.push({ type: 'bool', index, name: name.slice(1).toLowerCase(), strings: statics });
      else if (p === '@') parts.push({ type: 'event', index, name: name.slice(1), strings: statics });
      else parts.push({ type: 'attr', index, name, strings: statics });
    }
  }
  if (a !== attrs.length) throw new Error('rv html: could not match bound attributes (duplicate attribute name?)');
  // sanity: each part consumes (strings.length - 1) values, in source order
  let used = 0;
  for (const p of parts) used += p.type === 'child' ? 1 : p.strings.length - 1;
  if (used !== where.length) throw new Error('rv html: template structure not understood (check for unclosed tags)');
  const t = { el: tpl, parts };
  entry[result.kind] = t;
  return t;
}

/* ---------- parts ---------- */

class AttrPart {
  constructor(el, name, strings) { this.el = el; this.name = name; this.strings = strings; this.last = undefined; }
  set(values) {
    const single = this.strings.length === 2 && this.strings[0] === '' && this.strings[1] === '';
    let v;
    if (single) {
      const x = values[0];
      v = x == null || x === nothing || x === false ? null : String(x);
    } else {
      v = this.strings[0];
      for (let i = 0; i < values.length; i++) {
        const x = values[i];
        v += (x == null || x === nothing || x === false ? '' : String(x)) + this.strings[i + 1];
      }
    }
    if (v !== null && URL_ATTR.test(this.name) && /^\s*(javascript|vbscript|data:text\/html)/i.test(v)) v = 'about:blank';
    if (v === this.last) return;
    this.last = v;
    if (v === null) this.el.removeAttribute(this.name);
    else this.el.setAttribute(this.name, v);
  }
}
class BoolPart {
  constructor(el, name) { this.el = el; this.name = name; this.last = undefined; }
  set(values) {
    const on = !!values[0] && values[0] !== nothing;
    if (on === this.last) return;
    this.last = on;
    this.el.toggleAttribute(this.name, on);
  }
}
class PropPart {
  constructor(el, name) { this.el = el; this.name = name; this.last = {}; }
  set(values) {
    const v = values[0] === nothing ? undefined : values[0];
    if (Object.is(v, this.last)) return;   // unchanged since last render: leave what the user did alone
    this.last = v;
    this.el[this.name] = v;
  }
}
class EventPart {
  constructor(el, name) {
    this.el = el; this.name = name; this.fn = null; this.bound = false;
  }
  set(values) {
    const fn = values[0];
    this.fn = typeof fn === 'function' || (fn && typeof fn.handleEvent === 'function') ? fn : null;
    if (this.fn && !this.bound) {
      this.bound = true;
      this.el.addEventListener(this.name, (e) => {
        const f = this.fn;
        if (!f) return;
        if (typeof f === 'function') f.call(this.el, e); else f.handleEvent(e);
      });
    }
  }
}

/* A child part owns the nodes between two comment markers: start (exclusive) and end (exclusive). */
class ChildPart {
  constructor(start, end) {
    this.start = start; this.end = end;
    this.kind = null;      // 'text' | 'tpl' | 'list' | 'node' | null
    this.value = undefined;
    this.inst = null;      // TemplateInstance when kind is 'tpl'
    this.items = null;     // [{key, part}] when kind is 'list'
  }
  get parent() { return this.end.parentNode; }
  clear() {
    let n = this.start.nextSibling;
    while (n && n !== this.end) { const next = n.nextSibling; n.remove(); n = next; }
    this.kind = null; this.value = undefined; this.inst = null; this.items = null;
  }
  set(v) {
    if (v instanceof Keyed) v = v.value;
    if (v == null || v === false || v === nothing || v === '') {
      if (this.kind !== null) this.clear();
      return;
    }
    if (v instanceof TemplateResult) return this.setTemplate(v);
    if (Array.isArray(v) || (typeof v === 'object' && typeof v[Symbol.iterator] === 'function' && !(v instanceof Node))) {
      return this.setList(Array.from(v));
    }
    if (typeof Node !== 'undefined' && v instanceof Node) {
      if (this.kind === 'node' && this.value === v) return;
      this.clear();
      this.parent.insertBefore(v, this.end);
      this.kind = 'node'; this.value = v;
      return;
    }
    const text = typeof v === 'symbol' ? '' : String(v);
    if (this.kind === 'text') {
      if (this.value !== text) { this.start.nextSibling.data = text; this.value = text; }
      return;
    }
    this.clear();
    this.parent.insertBefore(document.createTextNode(text), this.end);
    this.kind = 'text'; this.value = text;
  }
  setTemplate(r) {
    const t = prepare(r);
    if (this.kind === 'tpl' && this.inst.t === t) { this.inst.update(r.values); return; }
    this.clear();
    const inst = new TemplateInstance(t);
    const frag = inst.create();
    inst.update(r.values);
    this.parent.insertBefore(frag, this.end);
    this.kind = 'tpl'; this.inst = inst;
  }
  setList(arr) {
    const keyed = arr.length > 0 && arr.every((x) => x instanceof Keyed);
    if (this.kind !== 'list' || this.keyed !== keyed) { this.clear(); this.kind = 'list'; this.items = []; this.keyed = keyed; }
    const old = this.items;
    const parent = this.parent;
    const next = [];
    if (!keyed) {
      // by position: reuse part i for item i
      for (let i = 0; i < arr.length; i++) next.push({ key: undefined, part: i < old.length ? old[i].part : makePart(parent, this.end) });
      for (let i = arr.length; i < old.length; i++) removePart(old[i].part);
      this.items = next;
      for (let i = 0; i < arr.length; i++) next[i].part.set(arr[i]);
      return;
    }
    // keyed: match by key, move existing nodes, create new ones, remove the ones gone
    const byKey = new Map();
    for (const o of old) byKey.set(o.key, o.part);
    for (const item of arr) {
      let part = byKey.get(item.key);
      if (part) byKey.delete(item.key); else part = makePart(parent, this.end);   // a repeated key gets a fresh part
      next.push({ key: item.key, part });
    }
    for (const part of byKey.values()) removePart(part);
    placeInOrder(parent, next, this.end, old);
    this.items = next;
    for (let i = 0; i < arr.length; i++) next[i].part.set(arr[i].value);
  }
}

function makePart(parent, before) {
  const s = document.createComment('');
  const e = document.createComment('');
  parent.insertBefore(s, before);
  parent.insertBefore(e, before);
  return new ChildPart(s, e);
}
function removePart(part) {
  part.clear();
  part.start.remove();
  part.end.remove();
}
function nodesOf(part) {
  const out = [];
  for (let n = part.start; n; n = n.nextSibling) { out.push(n); if (n === part.end) break; }
  return out;
}
const move = (parent, node, before) => {
  if (typeof parent.moveBefore === 'function' && node.parentNode === parent) {
    try { parent.moveBefore(node, before); return; } catch (e) { /* fall back */ }
  }
  parent.insertBefore(node, before);
};

/* Put the parts in `next` in order before `end`, moving as few as possible: parts already in increasing order (a longest
   increasing run of their old positions) stay; the rest are moved. Moving keeps the nodes and their state. */
function placeInOrder(parent, next, end, old) {
  const oldIndex = new Map();
  old.forEach((o, i) => oldIndex.set(o.part, i));
  const keep = lisSet(next.map((n) => (oldIndex.has(n.part) ? oldIndex.get(n.part) : -1)));
  let before = end;
  for (let i = next.length - 1; i >= 0; i--) {
    const part = next[i].part;
    if (!keep.has(i) && part.end.nextSibling !== before) for (const n of nodesOf(part)) move(parent, n, before);
    before = part.start;
  }
}
/* indices (into pos) of a longest increasing subsequence of pos, ignoring -1 entries */
function lisSet(pos) {
  const tails = [];
  const prev = new Array(pos.length).fill(-1);
  const idx = [];
  for (let i = 0; i < pos.length; i++) {
    const v = pos[i];
    if (v < 0) continue;
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (tails[mid] < v) lo = mid + 1; else hi = mid; }
    tails[lo] = v; idx[lo] = i;
    prev[i] = lo > 0 ? idx[lo - 1] : -1;
  }
  const keep = new Set();
  let k = tails.length ? idx[tails.length - 1] : -1;
  while (k >= 0) { keep.add(k); k = prev[k]; }
  return keep;
}

class TemplateInstance {
  constructor(t) { this.t = t; this.parts = []; }
  create() {
    const frag = document.importNode(this.t.el.content, true);
    const walker = document.createTreeWalker(frag, 129);
    const nodes = [];
    let n;
    while ((n = walker.nextNode())) nodes.push(n);
    for (const d of this.t.parts) {
      const node = nodes[d.index];
      if (d.type === 'child') {
        const start = document.createComment('');
        node.parentNode.insertBefore(start, node);
        node.data = '';
        this.parts.push({ part: new ChildPart(start, node), n: 1 });
      } else if (d.type === 'attr') this.parts.push({ part: new AttrPart(node, d.name, d.strings), n: d.strings.length - 1 });
      else if (d.type === 'bool') this.parts.push({ part: new BoolPart(node, d.name), n: 1 });
      else if (d.type === 'prop') this.parts.push({ part: new PropPart(node, d.name), n: 1 });
      else this.parts.push({ part: new EventPart(node, d.name), n: 1 });
    }
    return frag;
  }
  update(values) {
    let i = 0;
    for (const { part, n } of this.parts) {
      if (part instanceof ChildPart) part.set(values[i]);
      else part.set(values.slice(i, i + n));
      i += n;
    }
  }
}

/* ---------- render ---------- */

const roots = new WeakMap();

/** render(value, container): draw value into container. The first call empties the container and takes it over;
    later calls patch in place. Returns the container. */
export function render(value, container) {
  let part = roots.get(container);
  if (!part) {
    while (container.firstChild) container.firstChild.remove();
    const s = document.createComment('');
    const e = document.createComment('');
    container.append(s, e);
    part = new ChildPart(s, e);
    roots.set(container, part);
  }
  part.set(value);
  return container;
}

/** isTemplate(v): true for a result of html`` or svg``. */
export const isTemplate = (v) => v instanceof TemplateResult;
