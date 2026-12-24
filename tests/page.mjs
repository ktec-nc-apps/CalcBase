// The page (js/calcbase.js) without a browser: its own methods and data on a stand-in for the
// screen, where nothing is drawn. What the tests do is what the buttons and keys call.
//   CB_SCREEN, CB_ENGINE: run against other copies of calcbase.js and cbcalc.js
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import vm from 'vm';
import { DOMParser } from './mini_dom.mjs';

const here = dirname(fileURLToPath(import.meta.url));
/** What the server says to the page: answer(url, options) gives the JSON. */
export const server = { answer: null };
let options = null; let current = null;
const nothing = () => {};
const store = new Map();
const context = {
  console, setTimeout: () => 0, clearTimeout: nothing, setInterval: () => 0, clearInterval: nothing, Blob, URL, TextEncoder, performance, DOMParser,
  navigator: { language: 'ja' }, localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
  document: { documentElement: { lang: 'ja', style: {} }, head: { dataset: {} }, body: { appendChild: nothing }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: nothing, removeEventListener: nothing,
    createElement: () => ({ getContext: () => ({ measureText: (t) => ({ width: String(t).length * 7 }), set font(v) { /* */ } }), style: {}, setAttribute: nothing }) },
  confirm: () => true, matchMedia: () => ({ matches: false, addEventListener: nothing }), innerWidth: 1400, innerHeight: 900, addEventListener: nothing, removeEventListener: nothing,
  fetch: async (url, o) => { if (!server.answer) { throw new Error('no server in this test'); } const body = JSON.stringify(server.answer(String(url), o || {})); return { ok: true, status: 200, headers: { get: () => 'application/json' }, text: async () => body, json: async () => JSON.parse(body) }; },
};
context.window = context;
export const Calc = createRequire(import.meta.url)(process.env.CB_ENGINE || join(here, '..', 'js', 'cbcalc.js'));
context.CalcBaseCalc = Calc;
context.Vue = { createApp: (o) => { options = o; return { config: {}, mount: nothing }; } };
vm.runInNewContext(readFileSync(process.env.CB_SCREEN || join(here, '..', 'js', 'calcbase.js'), 'utf8'), context);
export const hooks = context.__cbtest;

/** A screen with an empty book of one sheet open. */
export function page(html) {
  const p = {}; current = p;
  const data = options.data.call(p);
  Object.assign(p, data, { $refs: {}, $el: null, $nextTick: (fn) => { if (fn) { fn(); } } });
  Object.keys(options.methods).forEach((k) => { p[k] = options.methods[k]; });
  Object.keys(options.computed).forEach((k) => { const c = options.computed[k]; Object.defineProperty(p, k, { configurable: true, get: (typeof c === 'function' ? c : c.get).bind(p), set: nothing }); });
  p.said = [];
  Object.assign(p, {
    t: (text, vars) => String(text).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? String(vars[k]) : m)),
    notify(m) { this.said.push(m); }, layout: nothing, paint: nothing, paintImages: nothing, scheduleThumbs: nothing, scheduleAutosave: nothing, focusGrid: nothing, placeEditor: nothing, syncSel: nothing,
    ensureVisible: nothing, applyBookFonts: nothing, refreshUsedFonts: nothing, updateHints: nothing, writeSystemClipboard: nothing,
  });
  p.settings = Object.assign({}, p.settings, { autosave: false, autolink: false });
  p.book = { id: 1, name: 'T', etag: 'E', readOnly: false, download: true };
  p.loadContent(html || hooks.buildHtml('T', [], () => null, 0, 'ja', {}));
  p.dirty = false; p.said = [];
  return p;
}
/** The selection put on a block ('B2:C5', or 'A:A', '3:4'), as a click or a drag leaves it. */
export function select(p, text) {
  const cols = /^([A-Z]+):([A-Z]+)$/.exec(text); const rows = /^(\d+):(\d+)$/.exec(text);
  let g;
  if (cols) { g = { r0: 0, c0: Calc.parseRef(cols[1] + '1').c, r1: 1048575, c1: Calc.parseRef(cols[2] + '1').c }; } else if (rows) { g = { r0: Number(rows[1]) - 1, c0: 0, r1: Number(rows[2]) - 1, c1: 16383 }; } else { const [a, b] = text.split(':').map((x) => Calc.parseRef(x)); g = { r0: a.r, c0: a.c, r1: (b || a).r, c1: (b || a).c }; }
  p.sel = { ranges: [g], cur: { r: g.r0, c: g.c0 }, anchor: { r: g.r0, c: g.c0 } };
  return g;
}
export function type(p, addr, text) { select(p, addr); p.startEdit('full', text); p.commitEdit(); }
export function sheetTo(p, name) { p.active = hooks.uis().findIndex((u) => u.name === name); }
/** Ctrl+C / Ctrl+X here and Ctrl+V there, by the app's own clipboard. */
export function copy(p, range, cut) { select(p, range); const e = { preventDefault: nothing, clipboardData: { data: {}, setData(k, v) { this.data[k] = v; } } }; if (cut) { p.onCut(e); } else { p.onCopy(e); } return e.clipboardData.data; }
export function paste(p, at, data, valuesOnly) { select(p, at); p.pasteFrom((data && data['text/html']) || '', (data && data['text/plain']) || '', !!valuesOnly); }
export const wb = () => hooks.wb();
export const uis = () => hooks.uis();
export function at(name, addr) { const r = Calc.parseRef(addr); return hooks.wb().get(name, r.r, r.c); }
export function shown(p, name, addr) { const r = Calc.parseRef(addr); const g = at(name, addr); return Calc.format(g.v, g.t, p.fmtAt(uis().find((u) => u.name === name), r.r, r.c, g), 'ja'); }
/** The file as Save writes it, and the book opened again from it. */
export const save = (p) => p.currentHtml();
export function reopen(p) { const html = p.currentHtml(); p.loadContent(html); return html; }
/** Everything that makes the book what it is, comparable: cells (formula, value, type, format), looks, notes, merges, sizes, filter, names, order of sheets. */
export function state(opts) {
  const o = opts || {};
  const w = hooks.wb();
  return hooks.uis().map((u) => {
    const cells = {};
    const es = w.sheet(u.name);
    const keys = new Set(Array.from(es.cells.values()).map((x) => x.r * 16384 + x.c)); u.meta.forEach((m, k) => keys.add(k));
    Array.from(keys).sort((a, b) => a - b).forEach((k) => {
      const r = Math.floor(k / 16384); const c = k % 16384; const g = w.get(u.name, r, c); const m = u.meta.get(k) || {};
      const look = JSON.stringify([m.s ? Object.keys(m.s).sort().map((x) => [x, m.s[x]]) : null, m.note || '', m.link || '', m.style || '']);
      const fmt = current.fmtAt(u, r, c, g);
      const e = [g.f || '', o.formulasOnly && g.f ? '' : g.t, o.formulasOnly && (g.f || g.a || g.spill) ? '' : g.v, fmt, g.a || g.spill || '', look];
      if (e[0] || g.t || fmt || look !== '[null,"","",""]') { cells[Calc.refName(r, c)] = e; }
    });
    const f = u.filter;
    return { name: u.name, cells, merges: u.merges.map((m) => [m.r0, m.c0, m.r1, m.c1].join()).sort(), rows: Array.from(u.rows).sort((a, b) => a[0] - b[0]), cols: Array.from(u.cols).sort((a, b) => a[0] - b[0]), freeze: u.freeze ? [u.freeze.r, u.freeze.c] : null,
      filter: f ? { at: [f.r0, f.c0, f.c1], cols: JSON.parse(JSON.stringify(f.cols)), hidden: (f.hidden || []).slice().sort((a, b) => a - b) } : null, names: w.getNames(u.name) };
  }).concat([{ names: w.getNames() }]);
}
