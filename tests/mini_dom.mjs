// Just enough of a DOM for the page's parseBook() and tableFromHtml() to run in Node: a parser for
// the well-formed HTML CalcBase and the tests write, and the few selectors the page asks for.
// The browser's own parser is what reads books in use; tests/browser_test.mjs runs there.
const VOID = new Set(['meta', 'link', 'img', 'br', 'col', 'input', 'hr']);
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (m, k) => (k[0] === '#' ? String.fromCodePoint(k[1] === 'x' || k[1] === 'X' ? parseInt(k.slice(2), 16) : Number(k.slice(1))) : { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' }[k.toLowerCase()]));
class Text { constructor(v) { this.nodeType = 3; this.nodeValue = v; this.parentNode = null; } get textContent() { return this.nodeValue; } cloneNode() { return new Text(this.nodeValue); } }
class El {
  constructor(tag) { this.nodeType = 1; this.localName = tag; this.tagName = tag.toUpperCase(); this.attrs = new Map(); this.childNodes = []; this.parentNode = null; }
  get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
  get textContent() { return this.childNodes.map((n) => n.textContent).join(''); }
  get nextSibling() { const l = this.parentNode ? this.parentNode.childNodes : []; return l[l.indexOf(this) + 1] || null; }
  getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
  hasAttribute(k) { return this.attrs.has(k); }
  append(n) { n.parentNode = this; this.childNodes.push(n); }
  put(n, off, drop) { const l = this.parentNode.childNodes; const x = typeof n === 'string' ? new Text(n) : n; x.parentNode = this.parentNode; l.splice(l.indexOf(this) + off, drop, x); }
  after(n) { this.put(n, 1, 0); }
  replaceWith(n) { this.put(n, 0, 1); }
  remove() { const l = this.parentNode.childNodes; l.splice(l.indexOf(this), 1); }
  cloneNode() { const e = new El(this.localName); e.attrs = new Map(this.attrs); this.childNodes.forEach((n) => e.append(n.cloneNode(true))); return e; }
  is(sel) { return sel.split(',').some((one) => matches(this, one.trim())); }
  closest(sel) { let e = this; while (e && e.nodeType === 1) { if (e.is(sel)) { return e; } e = e.parentNode; } return null; }
  querySelectorAll(sel) { const out = []; const walk = (e) => e.children.forEach((c) => { if (c.is(sel)) { out.push(c); } walk(c); }); walk(this); return out; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}
const steps = new Map();
function matches(el, sel) {
  if (!steps.has(sel)) { steps.set(sel, sel.replace(/\s*>\s*/g, ' > ').split(/\s+/).map((p) => (p === '>' ? p : { tag: (/^[\w-]+/.exec(p) || [''])[0], cls: (p.match(/\.[\w-]+/g) || []).map((x) => x.slice(1)), att: (p.match(/\[[^\]]+\]/g) || []).map((x) => { const m = /^\[([\w:-]+)(?:="([^"]*)")?\]$/.exec(x); return [m[1], m[2]]; }) }))); }
  const parts = steps.get(sel);
  const one = (e, p) => e && e.nodeType === 1 && (!p.tag || e.localName === p.tag) && p.cls.every((c) => String(e.getAttribute('class') || '').split(/\s+/).includes(c)) && p.att.every(([k, v]) => e.hasAttribute(k) && (v === undefined || e.getAttribute(k) === v));
  const from = (e, i) => {
    if (!one(e, parts[i])) { return false; }
    if (!i) { return true; }
    if (parts[i - 1] === '>') { return from(e.parentNode, i - 2); }
    for (let p = e.parentNode; p; p = p.parentNode) { if (from(p, i - 1)) { return true; } }
    return false;
  };
  return from(el, parts.length - 1);
}
export class DOMParser {
  parseFromString(html) {
    const root = new El('#document'); let at = root;
    const re = /<!--[\s\S]*?-->|<!doctype[^>]*>|<(\/?)([a-zA-Z][\w-]*)((?:\s+[^\s=>\/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*\/?>|[^<]+|</gi;
    let m;
    while ((m = re.exec(html))) {
      if (!m[2]) { if (m[0][1] !== '!' && at !== root) { at.append(new Text(decode(m[0].replace(/\r\n?/g, '\n')))); } continue; }
      const tag = m[2].toLowerCase();
      if (m[1]) { let e = at; while (e && e.localName !== tag) { e = e.parentNode; } if (e) { at = e.parentNode; } continue; }
      const el = new El(tag);
      for (const a of m[3].matchAll(/([^\s=>\/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) { const k = a[1].toLowerCase(); if (!el.attrs.has(k)) { el.attrs.set(k, decode((a[2] ?? a[3] ?? a[4] ?? '').replace(/\r\n?/g, '\n'))); } }
      at.append(el);
      if (tag === 'style' || tag === 'script') { const end = html.indexOf('</' + tag, re.lastIndex); el.append(new Text(html.slice(re.lastIndex, end))); re.lastIndex = html.indexOf('>', end) + 1; continue; }
      if (!VOID.has(tag)) { at = el; }
    }
    root.documentElement = root.querySelector('html') || root; root.body = root.querySelector('body') || root;
    const title = root.querySelector('title'); root.title = title ? title.textContent.trim() : '';
    return root;
  }
}
