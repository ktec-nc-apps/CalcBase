// Edits against LibreOffice: random books on several sheets are edited step by step in the
// engine and in LibreOffice (UNO, tests/calc/lo_edit.py), and after every step every cell
// must hold the same value on both sides. So the expected values do not come from CalcBase.
//   node tests/edit_lo_test.mjs [--seeds 1-40] [--steps 12] [--verbose]
//   CB_ENGINE=path runs it against another copy of the engine
// Without soffice or python3-uno the test says so and is skipped.
import { createRequire } from 'module';
import { spawnSync } from 'child_process';
import { mkdtempSync, rmSync } from 'fs';
import { dirname, join } from 'path';
import { tmpdir } from 'os';
import { fileURLToPath } from 'url';
import { randomOf } from './random.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const C = createRequire(import.meta.url)(process.env.CB_ENGINE || join(here, '..', 'js', 'cbcalc.js'));
const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i < 0 ? def : process.argv[i + 1]; };
const [from, to] = arg('seeds', '1-40').split('-').map(Number);
const STEPS = Number(arg('steps', 12));
const verbose = process.argv.includes('--verbose');
const probe = spawnSync('python3', ['-c', 'import uno'], { stdio: 'pipe' });
if (probe.status !== 0 || spawnSync('soffice', ['--version'], { stdio: 'pipe' }).status !== 0) { console.log('SKIPPED: soffice or python3-uno is not installed'); process.exit(0); }

const colName = C.colName;
const NAMES = ['Sheet1', 'S2', '売上 表'];
const q = (n) => (/^[A-Za-z]\w*$/.test(n) ? n : "'" + n + "'");
const FAR = [45, 21];

/** A book: figures and words in A–E, formulas in F–I that read them, the sheets reading one another. */
function book(seed) {
  const rnd = randomOf(seed); const pick = (a) => a[Math.floor(rnd() * a.length)]; const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const names = NAMES.slice(0, int(2, 3));
  const addr = (c1) => (rnd() < 0.25 ? '$' : '') + colName(int(0, c1)) + (rnd() < 0.25 ? '$' : '') + int(1, 12);
  const pre = () => (rnd() < 0.45 ? q(pick(names)) + '.' : '');
  const range = () => { const a = int(0, 4); const b = int(a, 4); const r = int(1, 10); const e = int(r, 12); return pre() + colName(a) + r + ':' + colName(b) + e; };
  const cols = () => { const a = int(0, 4); return pre() + colName(a) + ':' + colName(int(a, 4)); };
  const formula = () => pick([
    () => '=' + pre() + addr(4) + '+' + pre() + addr(4) + '*2',
    () => '=SUM(' + range() + ')', () => '=SUM(' + range() + ';' + pre() + addr(4) + ')',
    () => '=SUM(' + cols() + ')', () => '=COUNTA(' + cols() + ')', () => '=COUNT(' + range() + ')',
    () => '=IF(' + pre() + addr(4) + '>50;"big";' + pre() + addr(4) + ')',
    () => '=MAX(' + range() + ')-MIN(' + range() + ')', () => '=SUMIF(' + range() + ';">30")',
    () => '=COUNTIF(' + range() + ';"x*")', () => '=SUM(total;' + pre() + addr(4) + ')', () => '=one*2',
    () => '=' + pre() + addr(4) + '&"-"&' + pre() + addr(4),
  ])();
  const sheets = names.map((name) => {
    const cells = {};
    for (let i = 0; i < 26; i += 1) { cells[colName(int(0, 4)) + int(1, 12)] = rnd() < 0.8 ? int(-50, 200) / pick([1, 1, 4]) : pick(['x', 'xy', 'text', '商品']); }
    for (let i = 0; i < 12; i += 1) { cells[colName(int(5, 8)) + int(1, 12)] = formula(); }
    return { name, cells };
  });
  const ops = [];
  const block = () => { const r = int(1, 10); const c = int(0, 5); return { r, c, h: int(1, 3), w: int(1, 3) }; };
  const text = (b) => colName(b.c) + b.r + ':' + colName(b.c + b.w - 1) + (b.r + b.h - 1);
  for (let i = 0; i < STEPS; i += 1) {
    const s = pick(names); const b = block();
    ops.push(pick([
      () => ({ op: 'insertRows', s, at: int(0, 12), n: int(1, 2) }), () => ({ op: 'deleteRows', s, at: int(0, 11), n: 1 }),
      () => ({ op: 'insertCols', s, at: int(0, 6), n: 1 }), () => ({ op: 'deleteCols', s, at: int(0, 6), n: 1 }),
      () => ({ op: 'insertCells', s, g: text(b), dir: pick(['down', 'right']) }), () => ({ op: 'deleteCells', s, g: text(b), dir: pick(['up', 'left']) }),
      () => ({ op: 'move', s, g: text(b), ds: s, d: colName(int(0, 8)) + int(1, 14) }), () => ({ op: 'move', s, g: text(b), ds: pick(names), d: colName(int(0, 8)) + int(1, 14) }),
      () => ({ op: 'set', s, a: colName(int(0, 4)) + int(1, 12), v: String(int(0, 99)) }), () => ({ op: 'set', s, a: colName(int(5, 8)) + int(1, 12), v: formula() }),
      () => ({ op: 'moveSheet', s, to: int(0, names.length - 1) }),
    ])());
  }
  const abs = (r, c) => '$' + colName(c) + '$' + r;
  return { seed, sheets, ops, far: FAR, names: { total: '$' + q(pick(names)) + '.' + abs(2, 1) + ':' + abs(8, 2), one: '$' + q(pick(names)) + '.' + abs(int(1, 9), int(0, 4)) } };
}
function make(b) {
  const wb = C.workbook({ locale: 'en' });
  wb.load({ names: b.names, sheets: b.sheets.map((s) => ({ name: s.name, cells: Object.fromEntries(Object.entries(s.cells).map(([a, v]) => [a, typeof v === 'number' ? { v, t: 'n' } : v[0] === '=' ? { f: v } : { v, t: 's' }])) })) });
  return wb;
}
function apply(wb, o) {
  const p = o.a ? C.parseRef(o.a) : null;
  if (o.op === 'set') { wb.setInput(o.s, p.r, p.c, o.v); } else if (o.op === 'insertRows' || o.op === 'deleteRows' || o.op === 'insertCols' || o.op === 'deleteCols') { wb[o.op](o.s, o.at, o.n); } else if (o.op === 'insertCells' || o.op === 'deleteCells') { wb[o.op](o.s, o.g, o.dir); } else if (o.op === 'move') { wb.moveRange(o.s, o.g, o.d, o.ds); } else if (o.op === 'moveSheet') { wb.moveSheet(o.s, o.to); }
}
const books = []; for (let s = from; s <= to; s += 1) { books.push(book(s)); }
const work = mkdtempSync(join(tmpdir(), 'cb-lo-edit-'));
let answers;
try {
  const r = spawnSync('python3', [join(here, 'calc', 'lo_edit.py'), work], { input: JSON.stringify(books), maxBuffer: 1 << 30 });
  if (r.status !== 0) { console.log('FAIL  LibreOffice did not answer: ' + String(r.stderr).slice(-500)); process.exit(1); }
  answers = JSON.parse(String(r.stdout));
} finally { rmSync(work, { recursive: true, force: true }); }

let steps = 0; let compared = 0; let bad = 0; let circular = 0; let revived = 0;
const differ = (v, x) => {
  if (x && typeof x === 'object') { return v.t !== 'e' || String(v.v) !== x.err; }
  if (typeof x === 'number') { return typeof v.v === 'boolean' ? Number(v.v) !== x : v.t !== 'n' || Math.abs(v.v - x) > 1e-9 * Math.max(1, Math.abs(x)); }
  return (v.t ? String(v.v) : '') !== x;
};
books.forEach((b, i) => {
  const wb = make(b);
  let lost = false; // LibreOffice has shown a formula with #REF! in it
  for (let k = 0; k < answers[i].length; k += 1) {
    const want = answers[i][k];
    if (k) { if (want.refused) { console.log('seed ' + b.seed + ' step ' + k + ': LibreOffice refused ' + want.refused); break; } apply(wb, b.ops[k - 1]); }
    // a formula that came to read itself: the order of the reading decides what is shown, so the book ends here
    if (/Err:52[23]/.test(JSON.stringify(want))) { circular += 1; break; }
    steps += 1;
    const wrong = [];
    for (const name of Object.keys(want)) {
      for (let r = 0; r <= FAR[0]; r += 1) {
        for (let c = 0; c <= FAR[1]; c += 1) {
          const a = colName(c) + (r + 1); const w = want[name][a]; const g = wb.get(name, r, c);
          if (!w && !g.t) { continue; }
          compared += 1;
          // two errors in one formula, one of them the lost reference: which is met first is no more than an order
          if (w && w[1] && w[1].err && g.t === 'e' && String(g.f || '').includes('#REF!') && String(w[0]).includes('#REF!')) { continue; }
          if (!w ? g.t !== '' && g.v !== '' : differ(g, w[1])) { wrong.push(name + '.' + a + ' ' + (g.f || '') + ' → ' + g.v + '   LibreOffice ' + (w ? (w[0] || '') + ' → ' + JSON.stringify(w[1]) : 'empty')); }
        }
      }
    }
    // LibreOffice brings a reference to a deleted cell back to life when rows go in there later
    // (=E$#REF! becomes =E$6 again); #REF! stays #REF! here, so the book ends at such a step
    if (wrong.length && lost && wrong.some((x) => / =.*#REF!.* → #REF!   LibreOffice =/.test(x))) { revived += 1; steps -= 1; break; }
    lost = lost || /"=[^"]*#REF!/.test(JSON.stringify(want));
    if (wrong.length) { bad += 1; console.log('FAIL  seed ' + b.seed + ' after step ' + k + ' ' + (k ? JSON.stringify(b.ops[k - 1]) : '(as made)') + '\n      ' + wrong.slice(0, verbose ? 50 : 4).join('\n      ')); break; }
  }
});
console.log((bad ? bad + ' of ' : '') + books.length + ' books, ' + steps + ' steps and ' + compared + ' cells compared with LibreOffice' + (circular ? ' (' + circular + ' books ended early at a circular reference)' : '') + (revived ? ' (' + revived + ' ended where LibreOffice revives a deleted reference)' : '') + (bad ? ' FAILED' : ': ALL PASS'));
process.exit(bad ? 1 : 0);
