// Random books, random work on them: after every step what is shown must be what a workbook made
// afresh from the same formulas works out, undo must give back exactly the book there was, redo the
// one after, and a saved file opened again must be the same book.
//   node tests/random_edit_test.mjs [--seeds 1-200] [--steps 60] [--lo workdir] [--verbose]
// --lo: the last state of every book is also worked out by LibreOffice (its values, not our engine's).
// A seed always gives the same book and steps; CB_SCREEN / CB_ENGINE run it against other copies (after 0.1.4, whose engine lacks setRaw).
import { page, select, type, copy, paste, wb, uis, state, reopen, hooks, Calc } from './page.mjs';
import { randomOf } from './random.mjs';
import { execFileSync } from 'child_process';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const [from, to] = arg('seeds', '1-120').split('-').map(Number); const STEPS = Number(arg('steps', 60));
const verbose = process.argv.includes('--verbose'); const loDir = arg('lo', '');
const R = 14; const C = 8;
const NAMES = ['Sheet1', 'S2', '売上 表'];
const quoted = (n) => (/^[A-Za-z]\w*$/.test(n) ? n : "'" + n.replace(/'/g, "''") + "'");
let steps = 0; let cells = 0; let undos = 0; let saves = 0; const count = {}; const wrong = []; const finals = [];

function maker(rnd) {
  const int = (n) => Math.floor(rnd() * n); const pick = (l) => l[int(l.length)];
  const ref = (abs) => (abs && rnd() < 0.25 ? '$' : '') + Calc.refName(0, int(C)).replace(/\d+/, '') + (abs && rnd() < 0.25 ? '$' : '') + (1 + int(R));
  const block = (w, h) => { const r0 = int(R - 1); const c0 = int(C - 1); return { r0, c0, r1: Math.min(R - 1, r0 + int(h || 5)), c1: Math.min(C - 1, c0 + int(w || 3)) }; };
  const name = (g) => Calc.refName(g.r0, g.c0) + (g.r1 > g.r0 || g.c1 > g.c0 ? ':' + Calc.refName(g.r1, g.c1) : '');
  const sheet = () => pick(uis()).name;
  const range = () => {
    const s = rnd() < 0.45 ? quoted(sheet()) + '.' : ''; const x = rnd();
    if (x < 0.12) { return s + pick(['A:A', 'B:C', '$D:$D', 'C:E']); }
    if (x < 0.2) { return s + pick(['2:2', '3:5', '$4:$4']); }
    const g = block(3, 6); return s + (rnd() < 0.2 ? '$' + Calc.refName(g.r0, g.c0).replace(/(\d+)/, '$$$1') + ':' + '$' + Calc.refName(g.r1 + 1, g.c1).replace(/(\d+)/, '$$$1') : Calc.refName(g.r0, g.c0) + ':' + Calc.refName(g.r1, g.c1));
  };
  const one = () => (rnd() < 0.4 ? quoted(sheet()) + '.' : '') + ref(true);
  const formula = () => {
    const x = int(17); const three = () => { const l = uis().map((u) => u.name); const a = int(l.length); const b = a + int(l.length - a); return quoted(l[a]) + '.' + ref() + ':' + quoted(l[b]) + '.' + ref(); };
    switch (x) {
      case 0: case 1: return '=' + one() + pick(['+', '-', '*']) + one();
      case 2: case 3: case 4: return '=SUM(' + range() + ')';
      case 5: return '=COUNTA(' + range() + ')';
      case 6: return '=COUNTIF(' + range() + ';"' + pick(['>3', 'x*', 'apple', '<>5']) + '")';
      case 7: return '=IF(' + one() + '>2;' + one() + ';"no")';
      case 8: return '=MAX(' + range() + ')-MIN(' + range() + ')';
      case 9: return '=' + pick(['total', 'rate', 'area']).replace('area', 'SUM(area)').replace('total', 'total*2');
      case 10: return '=SUM(' + three() + ')';
      case 11: return '=SUBTOTAL(9;' + ref() + ':' + ref() + ')';
      case 12: return '=' + one() + '&"-"&' + one();
      case 13: return '=IFERROR(VLOOKUP(' + one() + ';' + range() + ';1;0);"none")';
      case 14: return '=ROUND(' + one() + '/3;2)';
      case 15: return '=AVERAGE(' + range() + ';' + range() + ')';
      default: return rnd() < 0.4 ? '=SEQUENCE(' + (1 + int(3)) + ';' + (1 + int(2)) + ')' : '=SUM(' + ref() + ':' + ref() + ')';
    }
  };
  const input = () => {
    const x = rnd();
    if (x < 0.42) { return formula(); }
    if (x < 0.68) { return String(int(20) - 3); }
    return pick(['2019/12/25', '2024/2/29 13:45:30', '10:30:15', '12.345%', '0.5%', '3.14159265358979', '1234567.891', 'apple', 'x1', 'xy', '', "'0123", 'TRUE', '5e-7', '税込', 'a"b<c>&d', 'line\nbreak']);
  };
  return { rnd, int, pick, ref, block, name, sheet, formula, input };
}
/** The same book worked out from nothing: formulas only, none of the values kept. */
function afresh() {
  const model = wb().toModel(); const fresh = Calc.workbook({ locale: 'ja' });
  model.sheets.forEach((s) => { 
    const areas = Object.keys(s.cells).filter((a) => s.cells[a].f && s.cells[a].a).map((a) => s.cells[a].a.split(':').map(Calc.parseRef));
    Object.keys(s.cells).forEach((a) => {
      const x = s.cells[a]; const q = Calc.parseRef(a);
      // the answers go, those an array formula put in other cells too; a formula that spills finds out anew how far
      if (x.f || areas.some(([p0, p1]) => q.r >= p0.r && q.r <= (p1 || p0).r && q.c >= p0.c && q.c <= (p1 || p0).c)) { delete x.v; delete x.t; }
      if (x.sp) { delete x.sp; delete x.a; }
      if (!Object.keys(x).length) { delete s.cells[a]; }
    });
   });
  fresh.load(model);
  uis().forEach((u) => { const st = {}; const hid = new Set((u.filter && u.filter.hidden) || []); u.rows.forEach((h, r) => { if (h === 0) { st[r] = hid.has(r) ? 2 : 1; } }); if (fresh.setRowState) { fresh.setRowState(u.name, st); } });
  fresh.rebuild();
  return fresh;
}
const close = (a, b) => a === b || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b)));
function compare() {
  const f = afresh(); const bad = [];
  uis().forEach((u) => {
    const keys = new Set(); [wb(), f].forEach((w) => w.sheet(u.name).cells.forEach((x) => keys.add(x.r * 16384 + x.c)));
    keys.forEach((k) => { const r = Math.floor(k / 16384); const c = k % 16384; const a = wb().get(u.name, r, c); const b = f.get(u.name, r, c); cells += 1; if (a.t !== b.t || !close(a.v, b.v) || (a.fmtHintCode || '') !== (b.fmtHintCode || '')) { bad.push(u.name + '.' + Calc.refName(r, c) + ' ' + (a.f || '') + ' shows ' + JSON.stringify(a.v) + ' ' + (a.fmtHintCode || '') + ', afresh ' + JSON.stringify(b.v) + ' ' + (b.fmtHintCode || '')); } });
  });
  if (bad.length && hasCircle()) { circles += 1; return []; }
  return bad;
}
/** Heights and widths beyond the last used row and column are not written to a file (and never were). */
const inUse = (s) => s.map((x) => { if (!x.cells) { return x; } const at = Object.keys(x.cells).map((a) => Calc.parseRef(a)); const f = x.filter; const r = Math.max(f ? f.at[0] : -1, ...at.map((q) => q.r), ...x.merges.map((g) => Number(g.split(',')[2]))); const c = Math.max(f ? f.at[2] : -1, ...at.map((q) => q.c), ...x.merges.map((g) => Number(g.split(',')[3]))); return Object.assign({}, x, { filter: f ? Object.assign({}, f, { hidden: f.hidden.filter((q) => q <= r) }) : null, rows: x.rows.filter((q) => q[0] <= r), cols: x.cols.filter((q) => q[0] <= c) }); });
// In a circle of formulas the answers depend on where the calculation starts when something in it passes over errors
// (COUNT, IFERROR; LibreOffice the same): there only the formulas and values typed are held against each other.
const circle = (s) => JSON.stringify(s).includes('Err:522'); let circles = 0;
/** Whether some formula of the book reads itself, over others too (what it shows may hide that). */
function hasCircle() {
  const w = wb(); const next = (x) => { const l = []; w.dependents(x.sheet, x.r, x.c, l); if (x.arr) { for (let r = x.arr.r0; r <= x.arr.r1; r += 1) { for (let c = x.arr.c0; c <= x.arr.c1; c += 1) { w.dependents(x.sheet, r, c, l); } } } return l; };
  for (const u of uis()) { for (const cell of w.sheet(u.name).cells.values()) { if (!cell.f) { continue; } const seen = new Set(); const todo = next(cell); while (todo.length) { const x = todo.pop(); if (x === cell) { return true; } if (!seen.has(x)) { seen.add(x); todo.push(...next(x)); } } } }
  return false;
}
const masked = (s) => s.map((x) => (x.cells ? Object.assign({}, x, { cells: Object.fromEntries(Object.entries(x.cells).map(([k, e]) => [k, e[0] || e[4] ? [e[0], '', '', '', e[4], e[5]] : e])) }) : x));
const firstDiff = (a, b) => { const d = diffOf(a, b); return d && (circle(a) || circle(b) || hasCircle()) ? diffOf(masked(a), masked(b)) : d; };
const diffOf = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i += 1) { const x = a[i] || {}; const y = b[i] || {}; for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) { if (JSON.stringify(x[k]) !== JSON.stringify(y[k])) { if (k === 'cells') { for (const c of new Set([...Object.keys(x[k] || {}), ...Object.keys(y[k] || {})])) { if (JSON.stringify((x[k] || {})[c]) !== JSON.stringify((y[k] || {})[c])) { return x.name + '.' + c + ': ' + JSON.stringify((x[k] || {})[c]) + ' for ' + JSON.stringify((y[k] || {})[c]); } } } return x.name + ' ' + k + ': ' + JSON.stringify(x[k]) + ' for ' + JSON.stringify(y[k]); } } } return ''; };

const OPS = {
  type(p, m) { const a = m.ref(); const t = m.input(); type(p, a, t); return a + ' ' + t; },
  typeMore(p, m) { return OPS.type(p, m); },
  format(p, m) { const g = m.block(); const f = m.pick(['0.00', '0%', 'yyyy/mm/dd', '@', 'General', 'hh:mm', '#,##0']); select(p, m.name(g)); p.setFmt(f); return m.name(g) + ' ' + f; },
  style(p, m) { const g = m.block(); select(p, m.name(g)); p.setStyle(m.pick(['b', 'i']), m.pick([1, ''])); if (m.rnd() < 0.4) { p.setStyle('bg', m.pick(['#ffff00', ''])); } return m.name(g); },
  note(p, m) { select(p, m.ref()); p.setNote(m.pick(['memo', ''])); return ''; },
  clear(p, m) { const g = m.block(); select(p, m.name(g)); const w = m.pick(['contents', 'contents', 'all', 'formats']); p.clearCells(w); return m.name(g) + ' ' + w; },
  insertRows(p, m) { const g = m.block(1, 3); select(p, m.name(g)); const a = m.int(2); p.insertRows(a); return m.name(g) + (a ? ' below' : ' above'); },
  deleteRows(p, m) { const g = m.block(1, 3); select(p, m.name(g)); p.deleteRows(); return m.name(g); },
  insertCols(p, m) { const g = m.block(2, 1); select(p, m.name(g)); const a = m.int(2); p.insertCols(a); return m.name(g) + (a ? ' right' : ' left'); },
  deleteCols(p, m) { const g = m.block(2, 1); select(p, m.name(g)); p.deleteCols(); return m.name(g); },
  async insertCells(p, m) { const g = m.block(2, 3); const d = m.pick(['down', 'right']); select(p, m.name(g)); p.askFor = async () => d; await p.insertCells(); return m.name(g) + ' ' + d; },
  async deleteCells(p, m) { const g = m.block(2, 3); const d = m.pick(['up', 'left']); select(p, m.name(g)); p.askFor = async () => d; await p.deleteCells(); return m.name(g) + ' ' + d; },
  move(p, m) { const g = m.block(2, 3); const r = m.int(R); const c = m.int(C); const d = { r0: r, c0: c, r1: r + g.r1 - g.r0, c1: c + g.c1 - g.c0 }; select(p, m.name(g)); p.moveCells(g, d); return m.name(g) + ' to ' + m.name(d); },
  copyPaste(p, m) { const a = m.name(m.block()); const s = p.sheetName(); const d = copy(p, a); if (m.rnd() < 0.4) { p.active = m.int(uis().length); } const t = m.rnd() < 0.7 ? m.ref() : m.name(m.block()); const v = m.rnd() < 0.15; paste(p, t, m.rnd() < 0.1 ? { 'text/plain': d['text/plain'] } : d, v); return s + '.' + a + ' to ' + p.sheetName() + '.' + t + (v ? ' values' : ''); },
  cutPaste(p, m) { const a = m.name(m.block()); const s = p.sheetName(); const d = copy(p, a, true); if (m.rnd() < 0.5) { p.active = m.int(uis().length); } const t = m.ref(); paste(p, t, d); return s + '.' + a + ' to ' + p.sheetName() + '.' + t; },
  whole(p, m) {
    const line = () => { if (m.rnd() < 0.5) { const c = Calc.refName(0, m.int(C)).replace(/\d/g, ''); return c + ':' + c; } const r = 1 + m.int(R); return r + ':' + r; };
    const a = line(); const s = p.sheetName(); const x = m.int(4);
    if (x === 0) { select(p, a); p.clearCells('contents'); return a + ' cleared'; }
    if (x === 1 && /[A-Z]/.test(a)) { select(p, a); p.setFmt('0.0'); return a + ' formatted'; }
    // (a whole row formatted is 16,384 cells: right, but too slow to compare at every step)
    const d = copy(p, a, x === 3); if (m.rnd() < 0.4) { p.active = m.int(uis().length); }
    const t = /[A-Z]/.test(a) ? Calc.refName(0, m.int(C)) : 'A' + (1 + m.int(R)); paste(p, t, d); return s + '.' + a + (x === 3 ? ' cut' : ' copied') + ' to ' + p.sheetName() + '.' + t;
  },
  sort(p, m) { const g = m.block(4, 8); p.sortRows(g, [{ col: g.c0 + m.int(g.c1 - g.c0 + 1), dir: m.pick([1, -1]) }], g.r0); return m.name(g); },
  fill(p, m) { const g = m.block(2, 5); select(p, m.name(g)); const d = m.pick(['down', 'right', 'up', 'left']); p.fillSelection(d); return m.name(g) + ' ' + d; },
  drag(p, m) { const g = m.block(2, 2); const d = m.pick(['down', 'right']); const n = 1 + m.int(4); const t = d === 'down' ? { r0: g.r1 + 1, c0: g.c0, r1: g.r1 + n, c1: g.c1, dir: d } : { r0: g.r0, c0: g.c1 + 1, r1: g.r1, c1: g.c1 + n, dir: d }; select(p, m.name(g)); p.fillRange(g, t, m.rnd() < 0.3); return m.name(g) + ' ' + d + ' ' + n; },
  merge(p, m) { const g = m.block(2, 3); select(p, m.name(g)); p.toggleMerge(); return m.name(g); },
  height(p, m) { const r = m.int(R); p.sizeLines(m.pick(['row', 'col']), [r], m.pick([40, 0, 60])); return String(r); },
  filter(p, m) { select(p, m.ref()); const had = p.sheet().filter; p.toggleFilter(); return had ? 'off' : 'on'; },
  choose(p, m) { const f = p.sheet().filter; if (!f) { return null; } const c = f.c0 + m.int(f.c1 - f.c0 + 1); p.openFilterPop(c, { getBoundingClientRect: () => ({ left: 0, top: 0, bottom: 0, right: 0, width: 0, height: 0 }) }); p.filterPop.values = p.filterPop.values || []; const all = Array.from(p.filterPop.checked); p.filterPop.checked = new Set(all.filter(() => m.rnd() < 0.7)); p.applyFilterPop(); return 'column ' + c; },
  dedupe(p, m) { select(p, m.ref()); p.removeDuplicates(); return ''; },
  replace(p, m) { p.find.query = m.pick(['1', 'x', '2', 'a', '/']); p.find.replace = m.pick(['3', '$&', '', 'y']); p.runFind(); p.replaceAll(); return p.find.query + ' by ' + p.find.replace; },
  deleteContents(p, m) { const g = m.block(); select(p, m.name(g)); p.delWhat = Object.assign({}, p.delWhat); p.clearCells(m.pick(['contents', 'all'])); return m.name(g); },
  sum(p, m) { select(p, m.ref()); p.autoSum(); const t = p.edit.text; p.commitEdit(); return t; },
  addSheet(p) { if (uis().length > 4) { return null; } p.addSheet(); return p.sheetName(); },
  duplicate(p, m) { if (uis().length > 4) { return null; } const i = m.int(uis().length); p.duplicateSheet(i); return String(i); },
  moveSheet(p, m) { const i = m.int(uis().length); p.moveSheet(i, m.pick([-1, 1])); return String(i); },
  rename(p, m) { const i = m.int(uis().length); const n = m.pick(['Q1', 'Data', "O'Neil", '表2', 'S2', 'New name']); p.renameSheet = { idx: i, text: n }; p.finishRenameSheet(); return i + ' ' + n; },
  removeSheet(p, m) { if (uis().length < 3) { return null; } const i = m.int(uis().length); p.deleteSheet(i); return String(i); },
  bring(p, m) { if (uis().length > 3) { return null; } const h = m.pick(['here', 'sheets']); select(p, m.ref()); p.insertFragment({ names: { rate: "$'売上 表'.$B$1", fresh: "$'売上 表'.$A$1" }, sheets: [{ name: '売上 表', cells: { A1: { v: 4, t: 'n' }, B1: { f: '=A1*2', v: 8, t: 'n' }, B2: { f: '=rate+fresh', v: 12, t: 'n' } } }, { name: 'More', cells: { A1: { f: "='売上 表'.B1", v: 8, t: 'n' } } }] }, h); return h; },
  name(p, m) { const n = m.pick(['total', 'rate', 'area', '合計']); p.nameForm = { name: n, range: '$' + m.pick(uis().map((u) => quoted(u.name))) + '.$' + m.ref().replace(/(\d+)/, '$$$1') + (n === 'area' ? ':$E$9' : '') }; p.addName(); return n; },
  freeze(p, m) { select(p, m.ref()); if (!p.toggleFreeze) { return null; } p.toggleFreeze(); return ''; },
};
const WEIGHT = { type: 6, typeMore: 6, copyPaste: 3, cutPaste: 3, move: 2, insertRows: 2, deleteRows: 2, insertCells: 2, deleteCells: 2, sort: 2, fill: 2, filter: 1, choose: 3, note: 0.4, freeze: 0.3, bring: 0.4, height: 0.7 };
const table = Object.keys(OPS); const sum = table.reduce((a, k) => a + (WEIGHT[k] || 1), 0);

for (let seed = from; seed <= to; seed += 1) {
  const m = maker(randomOf(seed)); const p = page(); const log = [];
  const fail = (what) => { wrong.push('seed ' + seed + ', step ' + log.length + ' (' + log[log.length - 1] + '): ' + what); if (verbose) { console.log(log.join('\n')); } return true; };
  NAMES.slice(1).forEach((n) => { p.addSheet(); p.renameSheet = { idx: p.active, text: n }; p.finishRenameSheet(); });
  wb().setNames({ total: '$Sheet1.$A$1', rate: "$'売上 表'.$B$2", area: '$S2.$B$2:$D$6' }); p.names = wb().getNames();
  uis().forEach((u, i) => { p.active = i; for (let k = 0; k < 22; k += 1) { type(p, m.ref(), m.input()); } });
  // an array formula as a file brings it (there is no key for one on the screen)
  if (m.rnd() < 0.6) { const u = m.pick(uis()); wb().setRaw([{ s: u.name, r: 10, c: 5, raw: null }, { s: u.name, r: 11, c: 5, raw: null }]); wb().setRaw([{ s: u.name, r: 10, c: 5, raw: { f: '=A1:A2*2', a: 'F11:F12' } }]); }
  p.active = 0; reopen(p); p.history = []; p.redoStack = [];
  // what the book was before and after each step of the undo stack
  const before = new Map(); const after = new Map();
  let now = state(); let stop = false; log.push('the book as made');
  { const bad = compare(); if (bad.length) { stop = fail(bad.slice(0, 3).join(' | ')); } }
  for (let i = 0; i < STEPS && !stop; i += 1) {
    const x = m.rnd();
    if (x < 0.1 && p.history.length) {
      const n = 1 + m.int(Math.min(6, p.history.length)); log.push('undo ' + n);
      for (let k = 0; k < n && !stop; k += 1) { const s = p.history[p.history.length - 1]; p.undo(); undos += 1; now = state(); const d = firstDiff(now, before.get(s)); if (d) { stop = fail('undo: ' + d); } }
    } else if (x < 0.16 && p.redoStack.length) {
      const n = 1 + m.int(p.redoStack.length); log.push('redo ' + n);
      for (let k = 0; k < n && !stop; k += 1) { const s = p.redoStack[p.redoStack.length - 1]; p.redo(); undos += 1; now = state(); const d = firstDiff(now, after.get(s)); if (d) { stop = fail('redo: ' + d); } }
    } else if (x < 0.19) {
      log.push('save and open again'); saves += 1; const a = p.active; reopen(p); const got = state(); const d = firstDiff(inUse(got), inUse(now)); if (d) { stop = fail('reopened: ' + d); } now = got; p.active = Math.min(a, uis().length - 1);
    } else {
      let y = m.rnd() * sum; const op = table.find((k) => { y -= WEIGHT[k] || 1; return y < 0; }) || 'type';
      p.active = m.rnd() < 0.7 ? Math.min(p.active, uis().length - 1) : m.int(uis().length);
      const top = p.history[p.history.length - 1]; const size = p.history.length; let said;
      log.push(op + ' on ' + p.sheetName());
      try { said = await OPS[op](p, m); } catch (e) { stop = fail('threw ' + e.stack.split('\n').slice(0, 4).join(' ')); break; }
      if (said == null) { log.pop(); continue; }
      log[log.length - 1] += ' ' + said; count[op] = (count[op] || 0) + 1;
      const got = state(); const made = p.history.length - size;
      if (p.history[p.history.length - 1] === top && !(size >= 100)) { const d = firstDiff(got, now); if (d) { stop = fail('changed the book without a step to undo it: ' + d); } } else if (made === 1) { before.set(p.history[p.history.length - 1], now); after.set(p.history[p.history.length - 1], got); }
      if (!stop && made >= 1) {
        for (let k = 0; k < made; k += 1) { p.undo(); } let d = firstDiff(state(), now); undos += 1;
        if (d) { stop = fail('undone at once: ' + d); } else { for (let k = 0; k < made; k += 1) { before.set(p.redoStack[p.redoStack.length - 1], state()); const s = p.redoStack[p.redoStack.length - 1]; p.redo(); after.set(s, state()); } d = firstDiff(state(), got); if (d) { stop = fail('done again: ' + d); } }
      }
      now = got;
    }
    steps += 1;
    if (!stop) { const bad = compare(); if (bad.length) { stop = fail(bad.slice(0, 3).join(' | ')); } }
  }
  if (!stop && loDir && !hasCircle()) { finals.push({ seed, model: wb().toModel(), hidden: uis().some((u) => Array.from(u.rows.values()).includes(0)) }); }
}
if (loDir) {
  // COUNTIF of what is not 5 (LibreOffice leaves out empty columns of a range, Excel does not), spilled and array formulas, a sheet's own names and what a filter hides are not put to it: those cells go as their values
  let held = 0; let asked = 0; const kept = [];
  finals.forEach((x) => {
    if (x.model.sheets.some((t) => t.names)) { return; }
    kept.push(Object.assign(x, { book: { names: x.model.names, ops: [], far: [80, 40], sheets: x.model.sheets.map((t) => {
      const areas = Object.values(t.cells).filter((c) => c.a).map((c) => c.a.split(':').map(Calc.parseRef)); const out = {}; x.f = x.f || {};
      Object.keys(t.cells).forEach((a) => {
        const c = t.cells[a]; const q = Calc.parseRef(a); if (!c.t && !c.f) { return; }
        const given = !c.f || c.f.includes('#REF!') || (c.f.includes('COUNTIF') && c.f.includes('<>')) || c.f.includes('SEQUENCE') || areas.some(([p0, p1]) => q.r >= p0.r && q.r <= (p1 || p0).r && q.c >= p0.c && q.c <= (p1 || p0).c) || (x.hidden && c.f.includes('SUBTOTAL'));
        if (!given) { out[a] = c.f; x.f[t.name + '.' + a] = c; } else if (c.t === 'n') { out[a] = c.v; } else if (c.t === 'b') { out[a] = c.v ? '=TRUE()' : '=FALSE()'; } else if (c.t === 'e') { out[a] = { '#N/A': '=NA()', '#DIV/0!': '=1/0' }[c.v] || '=#REF!'; } else if (c.v !== '') { out[a] = "'" + c.v; }
      });
      return { name: t.name, cells: out };
    }) } }));
  });
  for (let i = 0; i < kept.length; i += 25) {
    const part = kept.slice(i, i + 25);
    const answers = JSON.parse(execFileSync('python3', [join(dirname(fileURLToPath(import.meta.url)), 'calc', 'lo_edit.py'), loDir], { input: JSON.stringify(part.map((x) => x.book)), maxBuffer: 1 << 30 }));
    part.forEach((x, k) => { held += 1; const seen = answers[k][0]; const bad = [];
      Object.keys(x.f).forEach((key) => { const dot = key.lastIndexOf('.'); const got = (seen[key.slice(0, dot)] || {})[key.slice(dot + 1)]; const c = x.f[key]; if (!got) { return; } asked += 1; const lo = got[1]; const mine = c.t === 'b' ? (c.v ? 1 : 0) : c.v; const loErr = lo && typeof lo === 'object';
        if (loErr ? c.t !== 'e' : !(close(mine, lo) || String(mine) === String(lo))) { bad.push(key + ' ' + c.f + ' shows ' + JSON.stringify(c.v) + ', LibreOffice ' + JSON.stringify(loErr ? lo.err : lo)); } });
      if (bad.length) { wrong.push('seed ' + x.seed + ', the last state in LibreOffice: ' + bad.slice(0, 3).join(' | ')); } });
  }
  console.log('last states held against LibreOffice: ' + held + ' books, ' + asked + ' formulas');
}
console.log('books ' + (to - from + 1) + ', steps ' + steps + ', undo/redo checked ' + undos + ', saved and opened again ' + saves + ', cells compared with a book worked out afresh ' + cells + (circles ? ' (' + circles + ' steps with a circle left out)' : ''));
console.log(Object.keys(count).map((k) => k + ' ' + count[k]).join(', '));
wrong.forEach((w) => console.log('FAIL  ' + w));
console.log(wrong.length ? wrong.length + ' books FAILED' : 'ALL PASS');
process.exit(wrong.length ? 1 : 0);
