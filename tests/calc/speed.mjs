// What a recalculation keeps of the columns it reads (lookups and running totals, "what one recalculation
// reads again and again" in cbcalc.js) must never show: random books and random work on them, worked out
// by the engine and by the same engine reading every cell every time, must agree in every cell to the
// last bit, in what is reported as changed, and in what is refused.
//   node tests/calc/speed.mjs [--seeds 1-24] [--steps 14] [--old other/cbcalc.js] [--no-what-if] [--books-only]
// --old compares with another copy of the engine (one from before anything was kept).
// --no-what-if leaves MULTIPLE.OPERATIONS out: one in a circle takes any engine up to 0.1.5 some twenty seconds,
// and then the stack runs out, so many seeds take hours with them.
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { randomOf } from '../random.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const here = dirname(fileURLToPath(import.meta.url));
const file = join(here, '../../js/cbcalc.js');
const source = readFileSync(file, 'utf8');
/** The engine made from a source text. */
const engine = (text, path) => { const m = { exports: {} }; new Function('module', 'exports', 'require', text)(m, m.exports, createRequire(path)); return m.exports; };
const MIN = 'const LOOK_MIN = 32;'; const MOST = 'const LOOK_MOST = 1048576;';
if (source.split(MIN).length !== 2 || source.split(MOST).length !== 2) { console.log('FAIL  the limits this test sets are not in cbcalc.js as it knows them'); process.exit(1); }
const plain = arg('old', '') ? engine(readFileSync(resolve(arg('old', '')), 'utf8'), resolve(arg('old', ''))) : engine(source.replace(MIN, 'const LOOK_MIN = Infinity;'), file);
// kept from two rows on; the same with room for few values only; and as shipped
const kinds = [engine(source.replace(MIN, 'const LOOK_MIN = 1;'), file), engine(source.replace(MIN, 'const LOOK_MIN = 1;').replace(MOST, 'const LOOK_MOST = 25;'), file), engine(source, file)];

const Calc = kinds[2];
const [from, to] = arg('seeds', '1-24').split('-').map(Number); const STEPS = Number(arg('steps', 14)); const NO_WHAT_IF = process.argv.includes('--no-what-if'); const BOOKS_ONLY = process.argv.includes('--books-only');
let books = 0; let steps = 0; let cells = 0; let answers = 0; const wrong = []; const used = {};

/** Everything a book holds, cell by cell, as text that tells every bit (-0 from 0 too). */
function shown(wb) {
  const out = new Map();
  for (const sh of wb.sheets) { for (const x of sh.cells.values()) { out.set(sh.name + '!' + x.r + ',' + x.c, [typeof x.v, Object.is(x.v, -0) ? '-0' : String(x.v), x.t, x.f || '', x.hint || '', x.hintCode || '', x.arr ? JSON.stringify(x.arr) : '', x.of ? x.of.r + ',' + x.of.c : '', !!x.dirty].join('\u0001')); } }
  return out;
}

/** Numbers that Calc takes for equal, or nearly, and the ends of the range. */
const near = [0.3, 0.1 + 0.2, 0.30000000000000004, 0.2999999999999999, 1, 1 + 2e-15, 1 + 4e-15, 1 - 3e-15, 1e16, 1e16 + 2, 1e16 + 40, -1e16, 1e-320, 0, -0, 1.7e308, 100, 100.00000000000001, 100.0000000000004];
/** Texts with wildcards, of either case, that read as numbers, dates or errors, or that fold in odd ways. */
const texts = ['apple', 'Apple', 'APPLE', 'app', 'a*', 'a?ple', '~*', '*', '?', '', ' ', '21', '21.0', '1,234', '50%', '2024/1/5', '10:30', 'TRUE', 'ß', 'SS', 'İ', 'i', 'ｱ', 'ア', 'あ', 'ア*', 'é', 'e\u0301', '-3', '1e3', '^a.*', 'b[0-9]', 'b1', 'b2', '#N/A', '=x', "o'clock"];

const pickOf = (rnd, l) => l[Math.floor(rnd() * l.length)];
function maker(rnd, N) {
  const int = (n) => Math.floor(rnd() * n); const pick = (l) => l[int(l.length)];
  /** A value of a kind that a column mostly holds. */
  const value = (kind) => {
    const x = rnd();
    if (x < 0.06) { return null; }
    if (x < 0.12) { return { v: pick(texts), t: 's' }; }
    if (x < 0.15) { return { v: rnd() < 0.5, t: 'b' }; }
    if (x < 0.2) { return { v: pick(near), t: 'n' }; }
    switch (kind) {
      case 0: return { v: int(12), t: 'n' };
      case 1: return { v: pick(near), t: 'n' };
      case 2: return { v: pick(texts), t: 's' };
      case 3: return { v: (rnd() - 0.5) * Math.pow(10, int(30) - 10), t: 'n' };
      default: return { v: pick(['a', 'b', 'c', 'B', 'x1', 'x10', 'x2']), t: 's' };
    }
  };
  const L = 'ABCDEFGH';
  const col = () => L[int(L.length)];
  const span = (c) => { const x = rnd(); const a = 1 + int(x < 0.6 ? 3 : N); const b = a + int(N - a + 4); const d = c || col(); return x < 0.1 ? d + ':' + d : x < 0.75 ? '$' + d + '$' + a + ':$' + d + '$' + b : d + a + ':' + d + b; };
  const wide = () => { const a = int(5); const b = Math.min(7, a + 1 + int(3)); const r = 1 + int(3); return '$' + L[a] + '$' + r + ':$' + L[b] + '$' + (r + int(N)); };
  const other = () => (rnd() < 0.25 ? pick(['S1.', 'S2.', '$S2.']) : '');
  const cell = () => other() + col() + (1 + int(N + 2));
  const literal = () => pick([String(int(12)), '0.3', '0.1+0.2', '1', '1E16', '"apple"', '"APPLE"', '"a*"', '"~*"', '"21"', '""', 'TRUE', '"b?"', '"1,234"', '"ß"', '"zzz"', '-5', '1/0', '"50%"', '1E308*10']);
  const key = () => (rnd() < 0.6 ? cell() : literal());
  const criterion = () => { const x = rnd(); return x < 0.45 ? key() : x < 0.75 ? '"' + pick(['=', '<>', '>', '<', '>=', '<=']) + '"&' + key() : pick(['"="', '"<>"', '"<>a"', '">=b"', '"<5"', '"=TRUE"', '"true"', '"#n/a"', '"#DIV/0!"', '"0.3"', '"1E16"', '"-0"', '">0.3"', '"Err:502"', '"0.30"', 'NA()', '""']); };
  const lookup = (at) => {
    const x = int(26); used[x] = (used[x] || 0) + 1;
    switch (x) {
      case 16: case 17: return 'COUNTIF(' + at.col + ';' + criterion() + ')';
      case 18: return 'SUMIF(' + at.col + ';' + criterion() + pick(['', ';' + cell(), ';' + span()]) + ')';
      case 19: return 'COUNTIFS(' + at.col + ';' + criterion() + ';' + at.col.replace(/[A-H]/g, col()) + ';' + criterion() + ')';
      case 20: return pick(['SUMIFS', 'MINIFS', 'MAXIFS', 'AVERAGEIFS']) + '(' + at.col.replace(/[A-H]/g, col()) + ';' + at.col + ';' + criterion() + (rnd() < 0.5 ? ';' + at.col.replace(/[A-H]/g, col()) + ';' + criterion() : '') + ')';
      case 21: return 'AVERAGEIF(' + at.col + ';' + criterion() + (rnd() < 0.5 ? ';' + span() : '') + ')';
      case 22: return pick(['RANK', 'RANK.AVG', 'RANK.EQ']) + '(' + key() + ';' + at.col + pick(['', ';0', ';1']) + ')';
      case 23: return pick(['LARGE', 'SMALL']) + '(' + pick([at.col, at.wide]) + ';' + (1 + int(6)) + ')';
      case 24: return pick(['PERCENTRANK', 'PERCENTRANK.EXC']) + '(' + at.col + ';' + key() + ')';
      case 25: return 'COUNTIF(' + at.wide + ';' + criterion() + ')';
      case 0: case 1: case 2: return 'VLOOKUP(' + key() + ';' + at.wide + ';' + pick([1, 2, 2, 5]) + ';0)';
      case 3: return 'VLOOKUP(' + key() + ';' + at.wide + ';' + pick([1, 2]) + ')';
      case 4: case 5: return 'MATCH(' + key() + ';' + at.col + ';0)';
      case 6: return 'MATCH(' + key() + ';' + at.col + ';' + pick(['1', '-1']) + ')';
      case 7: return 'LOOKUP(' + key() + ';' + at.col + (rnd() < 0.5 ? ';' + span() : '') + ')';
      case 8: return 'XLOOKUP(' + key() + ';' + at.col + ';' + at.col.replace(/[A-H]/g, 'C') + pick(['', ';"none"', ';"none";-1', ';;1', ';;2', ';;0;-1', ';;0;2']) + ')';
      case 9: return 'XMATCH(' + key() + ';' + at.col + pick(['', ';0', ';2', ';-1', ';1', ';0;-1', ';0;1', ';2;1']) + ')';
      case 10: return 'HLOOKUP(' + key() + ';' + at.wide + ';' + pick([1, 2, 3]) + pick([';0', '']) + ')';
      case 11: return 'INDEX(' + at.col + ';MATCH(' + key() + ';' + at.col + ';0))';
      case 12: return 'SUMPRODUCT(MATCH(' + span() + ';' + at.col + ';0))';
      case 13: return 'MATCH(' + key() + ';INDIRECT("' + at.col.replace(/\$/g, '') + '");0)';
      case 14: return 'LET(q;' + key() + ';IFERROR(VLOOKUP(q;' + at.wide + ';1;FALSE);MATCH(q;' + at.col + ';1)))';
      default: return 'IFERROR(MATCH(' + key() + ';OFFSET(' + at.col.split(':')[0].replace(/([A-H])$/, '$11') + ';0;0;' + (2 + int(N)) + ';1);0);-1)';
    }
  };
  const total = (at, r) => {
    const x = int(12); used['t' + x] = (used['t' + x] || 0) + 1; const top = at.top;
    if (x < 7) { return 'SUM(' + at.d + '$' + top + ':' + at.d + Math.max(top, r + at.off) + ')'; }
    switch (x) {
      case 7: return 'SUM(' + at.d + (r + 1) + ':' + at.d + '$' + (N + 1) + ')';
      case 8: return 'SUM(' + at.d + '$' + top + ':' + at.d + (r + 1) + ';' + pick(['1', '"x"', cell(), '']) + ')';
      case 9: return 'SUM(' + at.col + ')';
      case 10: return 'SUBTOTAL(9;' + at.d + '$' + top + ':' + at.d + (r + 1) + ')+SUM(' + at.d + '$' + top + ':' + at.d + (r + 1) + ')';
      default: return 'IFERROR(SUM(' + at.d + '$' + top + ':' + at.d + (r + 1) + ');' + pick(['0', '-1', cell()]) + ')';
    }
  };
  const small = () => { const f = pick(['=' + cell() + '+1', '=' + cell(), '=1/0', '=NA()', '=""', '=' + cell() + '&""', '=IF(' + cell() + '>3;' + cell() + ';"apple")', '=SUM(' + cell().replace(/^.*\./, '') + ';1)', '=0.1+0.2', '=MULTIPLE.OPERATIONS(' + cell() + ';' + cell() + ';' + cell() + ')', '=SEQUENCE(' + (1 + int(5)) + ';' + (1 + int(2)) + ')', '=SORT(' + span() + ')', '=UNIQUE(' + span() + ')', '=IFERROR(' + cell() + ';7)', '=nm', '=SUM(nm)']); return NO_WHAT_IF && f.startsWith('=MULTIPLE') ? '=NA()' : f; };
  /** The formula filled down a column. */
  const filled = () => { const at = { col: other() + span(), wide: other() + wide(), d: col(), top: 1 + int(3), off: pick([1, 1, 0, -1, 2]) }; const running = rnd() < 0.45; const same = rnd() < 0.5 && !running ? int(1e9) : 0; return (r) => { if (same && rnd() < 0.8) { return '=' + lookup(at); } return '=' + (running ? total(at, r) : lookup(at)); }; };
  return { rnd, int, pick, value, filled, small, lookup, total, cell, span, L };
}

for (let seed = from; seed <= to && wrong.length < 5; seed++) {
  const rnd = randomOf(seed); const kind = seed % 4 === 0 ? 2 : seed % 4 === 1 ? 1 : 0;
  // (some with chains deeper than the engine follows at one go, NEST)
  const deep = seed % 5 === 0;
  const N = deep ? 110 + Math.floor(rnd() * 110) : kind === 2 ? 34 + Math.floor(rnd() * 60) : 4 + Math.floor(rnd() * 24);
  const m = maker(rnd, N); const { int, pick, L } = m;
  const sheet = (name) => {
    const out = {};
    for (let c = 0; c < 8; c++) {
      const chain = deep && c < 7 && rnd() < 0.5; const next = pick([L[c], L[c + 1]]); const link = pick(['+1', '*1', '&""', '']);
      const formulas = chain || rnd() < 0.55; const kindOf = int(5); const fill = m.filled();
      const f = chain ? (r) => (r > N - 3 ? '=' + (r + 1) : rnd() < 0.02 ? fill(r) : '=' + (rnd() < 0.2 ? next : L[c]) + (r + 2) + link) : fill;
      const col = []; for (let r = 0; r < N; r++) { col.push(m.value(kindOf)); }
      if (!formulas && rnd() < 0.4) { col.sort((a, b) => { const x = a && a.v; const y = b && b.v; return typeof x === typeof y ? (x < y ? -1 : x > y ? 1 : 0) : typeof x < typeof y ? -1 : 1; }); if (rnd() < 0.3) { col.reverse(); } }
      for (let r = 0; r < N; r++) {
        const x = formulas ? (rnd() < 0.85 ? { f: f(r) } : rnd() < 0.5 ? { f: m.small() } : col[r]) : rnd() < 0.06 ? { f: m.small() } : col[r];
        if (x) { out[L[c] + (r + 1)] = x; }
      }
    }
    return { name, cells: out };
  };
  const model = { sheets: [sheet('S1'), sheet('S2')], names: { nm: '$S1.$A$1:$A$' + N } };
  if (rnd() < 0.4) { model.calc = pick([{ regex: true }, { caseSensitive: false }, { regex: true, caseSensitive: false }]); }
  const locale = pick(['en', 'ja', 'de']);
  const two = [plain.workbook({ locale }), kinds[kind].workbook({ locale })];
  const log = [];
  /** The same work on both books; what comes back, or what is refused, has to be the same, and all cells. */
  const both = (what, fn) => {
    log.push(what); steps++;
    const said = two.map((wb) => { try { const x = fn(wb); return JSON.stringify(x === undefined ? null : x); } catch (e) { const why = String(e.code || e.message || e); return 'refused: ' + (/stack/i.test(why) ? 'out of stack' : why); } }); // the engine's words for a full stack vary
    const [a, b] = two.map(shown); let bad = '';
    if (said[0] !== said[1]) { bad = 'answers ' + said[0].slice(0, 200) + ' / ' + said[1].slice(0, 200); }
    if (a.size !== b.size) { bad = 'number of cells ' + a.size + ' / ' + b.size; }
    for (const [k, v] of a) { cells++; if (v.split('\u0001')[3]) { answers++; } if (b.get(k) !== v) { bad = k + ': ' + JSON.stringify(v) + ' / ' + JSON.stringify(b.get(k)); break; } }
    if (bad) { wrong.push('seed ' + seed + ' (' + ['kept from 2 rows', 'little room', 'as shipped'][kind] + ', ' + locale + ') after ' + log.slice(-3).join(' | ') + '\n      ' + bad); }
    return !bad;
  };
  books++;
  if (!both('load', (wb) => wb.load(JSON.parse(JSON.stringify(model))))) { continue; }
  for (let i = 0; i < STEPS; i++) {
    const x = rnd(); const s = int(2); const r = int(N); const c = int(8); let ok;
    if (x < 0.4) { const v = m.value(int(5)); ok = both('put ' + s + ' ' + L[c] + (r + 1), (wb) => wb.setCell(s, r, c, v ? { v: v.v, t: v.t } : { v: null })); } else if (x < 0.5) { const f = m.small(); ok = both('formula ' + s + ' ' + L[c] + (r + 1) + ' ' + f, (wb) => wb.setCell(s, r, c, { f })); } else if (x < 0.6) {
      const f = m.filled(); const fs = []; for (let k = 0; k < N; k++) { fs.push(f(k)); }
      ok = both('fill ' + s + ' ' + L[c] + ' ' + fs[0], (wb) => wb.batch(() => { fs.forEach((t, k) => wb.setCell(s, k, c, { f: t })); }));
    } else if (x < 0.68) {
      const vs = []; for (let k = 0; k < 6; k++) { vs.push([int(N), int(8), m.value(int(5))]); } const read = rnd() < 0.5;
      ok = both('several ' + s, (wb) => { let seen = ''; wb.batch(() => { for (const [a, b, v] of vs) { try { wb.setCell(s, a, b, v ? { v: v.v, t: v.t } : { v: null }); } catch (e) { seen += 'x'; } if (read) { seen += JSON.stringify(wb.get(s, a, (b + 1) % 8)); } } }); return seen; });
    } else if (x < 0.74) { const n = 1 + int(2); ok = both('insert rows ' + s + ' ' + r, (wb) => wb.insertRows(s, r, n)); } else if (x < 0.79) { ok = both('delete rows ' + s + ' ' + r, (wb) => wb.deleteRows(s, r, 1)); } else if (x < 0.84) {
      const g = L[c] + (r + 1) + ':' + L[c] + Math.min(N, r + 3); const to2 = L[int(8)] + (1 + int(N)); ok = both('move ' + g + ' to ' + to2, (wb) => wb.moveRange(s, g, to2));
    } else if (x < 0.9) { const g = L[c] + (r + 1) + ':' + L[c] + (r + 1 + int(4)); const f = pick(['=MATCH(' + m.span() + ';' + m.span() + ';0)', '=SUM(' + m.span() + ')', '=' + m.span() + '*2', '=VLOOKUP(' + m.span() + ';$A$1:$C$' + N + ';2;0)']); ok = both('array ' + g + ' ' + f, (wb) => wb.setArrayFormula(s, g, f)); } else if (x < 0.93) { const h = [int(N), int(N)]; ok = both('hide rows', (wb) => wb.setRowState(s, { hidden: h })); } else if (x < 0.96) { const f = '=' + m.lookup({ col: m.span(), wide: '$A$1:$D$' + N }); ok = both('evaluate ' + f, (wb) => wb.evaluate(s, r, c, f, { value: 3 })); } else { ok = both('recalc', (wb) => wb.recalc()); }
    if (!ok) { break; }
  }
}
// every kind of value looked for, in every way there is to look, in columns that hold all of them
let looked = 0;
for (const calc of BOOKS_ONLY ? [] : [null, { regex: true }, { caseSensitive: false }, { regex: true, caseSensitive: false }]) {
  for (const locale of ['en', 'ja', 'de']) {
    for (let order = 0; order < 4 && wrong.length < 5; order++) {
      const rnd = randomOf(9000 + order); const all = near.concat(texts, [true, false, 5, 21, 1234, 0.5, 45296]); const cells = {};
      const held = all.concat(all.slice(0, 20)).map((v) => [rnd(), v]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
      if (order === 3) { held.sort((a, b) => (typeof a === typeof b ? (a < b ? -1 : a > b ? 1 : 0) : typeof a === 'string' ? 1 : -1)); }
      const put = (at, v) => { cells[at] = { v, t: typeof v === 'string' ? 's' : typeof v === 'boolean' ? 'b' : 'n' }; };
      held.forEach((v, r) => { if (r % 17 === 5) { cells['A' + (r + 1)] = { f: r % 2 ? '=1/0' : '=""' }; } else if (r % 13 !== 7) { put('A' + (r + 1), v); } put('B' + (r + 1), r); });
      const A = '$A$1:$A$' + held.length; const B = '$B$1:$B$' + held.length; const AB = '$A$1:$B$' + held.length;
      const ways = ['VLOOKUP(#;' + AB + ';2;0)', 'VLOOKUP(#;' + AB + ';2;1)', 'MATCH(#;' + A + ';0)', 'MATCH(#;' + A + ';1)', 'MATCH(#;' + A + ';-1)', 'LOOKUP(#;' + A + ';' + B + ')'];
      ways.push('COUNTIF(' + A + ';#)', 'COUNTIF(' + A + ';"="&#)', 'COUNTIF(' + A + ';"<>"&#)', 'COUNTIF(' + A + ';">"&#)', 'COUNTIF(' + A + ';"<="&#)', 'SUMIF(' + A + ';#;' + B + ')', 'COUNTIFS(' + A + ';#;' + B + ';">9")', 'SUMIFS(' + B + ';' + A + ';#;' + A + ';"<>"&#)', 'RANK(#;' + B + ')', 'LARGE(' + B + ';#)', 'SMALL(' + B + ';#)', 'PERCENTRANK(' + B + ';#)');
      for (const mode of [0, -1, 1, 2]) { for (const search of [1, -1, 2, -2]) { ways.push('XMATCH(#;' + A + ';' + mode + ';' + search + ')'); } ways.push('XLOOKUP(#;' + A + ';' + B + ';"none";' + mode + ')'); }
      all.concat(['A', 'b[0-9', 'zz', 'app*', '?1', '~?', '~~', '1/5/2024', '1E3', '0,5', '1.234'], [2, 0.3000000000000001, 1e-321, -1e16]).forEach((q, r) => { put('D' + (r + 1), q); ways.forEach((w, c) => { cells[Calc.refName(r, 5 + c)] = { f: '=' + w.replace('#', '$D' + (r + 1)) }; looked++; }); });
      const model = { sheets: [{ name: 'S', cells }] }; if (calc) { model.calc = calc; }
      const [a, b] = [plain, kinds[0]].map((e) => { const wb = e.workbook({ locale }); wb.load(JSON.parse(JSON.stringify(model))); return shown(wb); });
      for (const [k, v] of a) { if (b.get(k) !== v) { wrong.push('looked for: ' + JSON.stringify(calc) + ' ' + locale + ' ' + k + ': ' + JSON.stringify(v) + ' / ' + JSON.stringify(b.get(k))); break; } }
    }
  }
}
// totals read where the engine follows no deeper (NEST): a total that waits for a cell which itself needs a shorter
// total of the same column, whose rows are still to be worked out and must not be taken into what is kept
for (const long of [90, 94, 95, 96, 97, 98, 120, 200]) {
  for (const last of [50, 70, 120]) {
    const cells = {};
    for (let r = 1; r < long; r++) { cells['D' + r] = { f: '=D' + (r + 1) + '+1' }; }
    cells['D' + long] = { f: '=SUM(B$1:B' + last + ')' };
    for (let r = 1; r <= last; r++) { cells['B' + r] = { f: '=' + r }; }
    cells['B' + last] = { f: '=C1+1' }; cells['B' + (last - 5)] = { f: '=C2+1' }; cells.C1 = { f: '=SUM(B$1:B' + (last - 1) + ')' }; cells.C2 = { f: '=SUM(B$1:B' + (last - 6) + ')' };
    const said = [plain, ...kinds].map((e) => { const wb = e.workbook({ locale: 'en' }); wb.load(JSON.parse(JSON.stringify({ sheets: [{ name: 'S', cells }] }))); const one = JSON.stringify([...shown(wb)]); wb.setCell(0, 2, 1, { v: 100, t: 'n' }); return one + JSON.stringify([...shown(wb)]); });
    if (said.some((x) => x !== said[0])) { wrong.push('a total of ' + last + ' rows, ' + long + ' cells deep'); }
  }
}
// counting down a column: ranges that grow and that shrink from row to row, what meets a criterion in the column's own order
// (the first error among the cells added up is the answer), and a sum range that spills into the criteria while it is read
for (const calc of [null, { regex: true }]) {
  for (let way = 0; way < 6; way++) {
    const rnd = randomOf(7000 + way); const rows = 120; const cells = {}; const like = [1, 1 - 3e-15, 1 + 3e-15, '1', true, 'x', 'X', 2, null, '1.0'];
    for (let r = 1; r <= rows; r++) {
      const v = like[Math.floor(rnd() * like.length)]; if (v !== null) { cells['A' + r] = { v, t: typeof v === 'string' ? 's' : typeof v === 'boolean' ? 'b' : 'n' }; }
      cells['B' + r] = rnd() < 0.04 ? { f: pickOf(rnd, ['=1/0', '=NA()', '=SQRT(-1)']) } : { v: (rnd() - 0.5) * Math.pow(10, Math.floor(rnd() * 30)), t: 'n' };
      const end = way % 2 ? rows + 1 - r : r; const what = ['1', '"1"', '"=x"', '">1"', 'TRUE', '"<>1"'][Math.floor(rnd() * 6)];
      cells['D' + r] = { f: '=COUNTIF(A$1:A' + end + ';' + what + ')' }; cells['E' + r] = { f: '=SUMIF(A$1:A' + end + ';' + what + ';B$1:B' + end + ')' };
      cells['F' + r] = { f: '=SUMIFS(B$1:B' + rows + ';A$1:A' + rows + ';' + what + ';A$1:A' + rows + ';"<>' + (r % 3) + '")' };
      cells['G' + r] = { f: '=COUNTIF(A' + r + ':A' + rows + ';A' + r + ')' }; cells['H' + r] = { f: '=IFERROR(SMALL(A$1:A' + end + ';' + (1 + r % 5) + ');"-")&RANK(A' + r + ';A$1:A' + rows + ';' + (r % 2) + ')' };
      if (way > 3) { cells['J' + r] = { v: r % 3, t: 'n' }; cells['K' + r] = r === 40 || r === 80 ? { f: '=SEQUENCE(3;' + (way === 4 ? 3 : 1) + ';1)' } : { f: '=L' + r + '*2+' + r }; cells['M' + r] = { f: '=SUMIF(J$1:J' + rows + ';' + (r % 3) + ';K$1:K' + rows + ')+COUNTIF(L$1:L' + rows + ';' + (r % 4) + ')' }; if (r > 45) { delete cells['K' + r]; } }
    }
    const model = { sheets: [{ name: 'S', cells }] }; if (calc) { model.calc = calc; }
    const said = [plain, ...kinds].map((e) => { const wb = e.workbook({ locale: 'en' }); wb.load(JSON.parse(JSON.stringify(model))); const one = [...shown(wb)]; wb.setCell(0, 4, 0, { v: 1, t: 'n' }); wb.setCell(0, 60, 0, { v: 'x', t: 's' }); return one.concat([...shown(wb)]).map((x) => x.join('=')); });
    said.forEach((x, k) => { const i = x.findIndex((y, j) => y !== said[0][j]); if (i >= 0 || x.length !== said[0].length) { wrong.push('counting, way ' + way + ', engine ' + k + ': ' + said[0][i] + ' / ' + x[i]); } });
  }
}
console.log((wrong.length ? 'FAIL  ' : 'ok    ') + looked + ' lookups of every kind, ' + books + ' books, ' + steps + ' steps, ' + cells + ' cells compared, ' + answers + ' of them formulas' + (wrong.length ? '\n  ' + wrong.join('\n  ') : ''));

// a column of ten thousand rows: seconds instead of minutes (the time is generous: the point is the order of growth)
const N = 10000; const big = {};
for (let i = 1; i <= N; i++) { big['A' + i] = { v: 'k' + i, t: 's' }; big['B' + i] = { v: i, t: 'n' }; big['C' + i] = { f: '=SUM(B$1:B' + i + ')' }; big['D' + i] = { f: '=VLOOKUP("K' + ((i * 7919) % N + 1) + '";A$1:B$' + N + ';2;0)' }; }
const wb = kinds[2].workbook({ locale: 'en' }); const t0 = Date.now(); wb.load({ sheets: [{ name: 'S', cells: big }] }); const ms = Date.now() - t0;
let right = true; for (let i = 1; i <= N; i++) { if (wb.get(0, i - 1, 2).v !== i * (i + 1) / 2 || wb.get(0, i - 1, 3).v !== (i * 7919) % N + 1) { right = false; } }
const quick = ms < 6000;
console.log((right ? 'ok    ' : 'FAIL  ') + 'ten thousand running totals and lookups come to what they are');
console.log((quick ? 'ok    ' : 'FAIL  ') + 'and quickly (' + ms + ' ms)');
if (process.argv.includes('--verbose')) { console.log(used); }
if (wrong.length || !right || !quick) { process.exit(1); }
console.log('ALL PASS');
