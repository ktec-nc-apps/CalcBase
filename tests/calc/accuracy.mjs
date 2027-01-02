// The accuracy of the calculation engine: node tests/calc/accuracy.mjs
//   cases-findings.json   what the audit of 2026-12-23 found wrong in 0.1.4
//   accuracy-cases.json   some cases for every function, with answers from the definition (worked out with 50 to 400
//                         digits) or, marked LO, from LibreOffice 24.2.7; the errors of LibreOffice itself are put right
//   and random numbers    rounding and MOD against whole-number arithmetic on the decimal digits
// CB_ENGINE=path runs the same checks against another copy of the engine (0.1.4 fails 4,495 of them; the A2 cases,
// which never end there, are then left out).
import { createRequire } from 'module';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

process.env.TZ = 'Asia/Tokyo';
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
// the clock stands still: a date typed without its year takes the current one
const RealDate = Date;
let clock = RealDate.parse('2026-12-23T12:00:00+09:00');
globalThis.Date = class extends RealDate {
  constructor(...a) { if (a.length) { super(...a); } else { super(clock); } }
  static now() { return clock; }
};
const C = require(process.env.CB_ENGINE || join(here, '..', '..', 'js', 'cbcalc.js'));

let passed = 0; const failures = [];
const say = (ok, text) => { if (ok) { passed++; } else { failures.push(text); } };
const plain = (v) => (v === true ? 1 : v === false ? 0 : v);

/** A book with the given sheets and a sheet T whose first cells take the formulas. */
function book(sheets) {
  const wb = C.workbook({ locale: 'en' });
  wb.load({ sheets: [...sheets.map((s) => ({ name: s.name, cells: {} })), { name: 'T', cells: {} }] });
  for (const s of sheets) {
    s.rows.forEach((row, r) => row.forEach((v, c) => {
      if (v === null) { return; }
      wb.setCell(s.name, r, c, typeof v === 'string' && v[0] === '=' ? { f: v } : { v, t: typeof v === 'number' ? 'n' : typeof v === 'boolean' ? 'b' : 's' });
    }));
  }
  return (f) => {
    try { wb.setCell('T', 0, 0, { f }); const g = wb.get('T', 0, 0) || { v: '', t: 's' }; return { v: g.v ?? '', t: g.t }; } catch (e) { return { v: 'threw: ' + e.message, t: 'x' }; }
  };
}
function same(g, want, tol) {
  if (g.t === 'x') { return false; }
  if (want === '#ANY') { return true; }
  if (want === '#ERR') { return g.t === 'e'; }
  if (g.t === 'e') { return g.v === want; }
  const w = plain(want); const v = plain(g.v);
  if (typeof w === 'number') { return typeof v === 'number' && Math.abs(v - w) <= tol * (w === 0 ? 1 : Math.abs(w)); }
  return String(v) === w;
}
const check = (calc, f, want, tol, from) => { const g = calc(f); say(same(g, want, tol), `${f}  got ${JSON.stringify(g.v)}  want ${JSON.stringify(want)}  (${from})`); };

const findings = require('./cases-findings.json');
let calc = book(findings.fixtureSheets);
for (const c of [...findings.failing, ...findings.alreadyPassing]) {
  if (c.finding === 'A2' && process.env.CB_ENGINE) { continue; }
  check(calc, c.formula, c.expected, c.tolerance || 0, c.finding);
}
for (const c of findings.typedInput.cases) {
  const now = clock; if (c.finding === 'A12') { clock = RealDate.parse('2027-01-01T08:30:00+09:00'); }
  const p = C.parseInput(c.text, c.locale); clock = now;
  say(p.t === 'n' && Math.abs(p.v - c.expected) < 1e-12, `typed ${c.text} (${c.locale})  got ${JSON.stringify(p.v)}  want ${c.expected}  (${c.finding})`);
}

const all = require('./accuracy-cases.json');
calc = book(all.sheets);
for (const [f, want, tol, from] of all.cases) { check(calc, f, want, tol || 1e-13, from || 'exact'); }
calc = book(all.criteriaSheets);
for (const [f, want, tol, from] of all.criteria) { check(calc, f, want, tol || 1e-13, from || 'exact'); }

// random decimals of up to 15 digits, worked out on their digits
calc = book([]);
let seed = 20261223;
const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const whole = (n) => Math.floor(rnd() * n);
const text = (n, d) => { const neg = n < 0n; const s = String(neg ? -n : n).padStart(d + 1, '0'); return (neg ? '-' : '') + (d ? s.slice(0, -d) + '.' + s.slice(-d) : s); };
const floorDiv = (a, b) => { const q = a / b; return a % b !== 0n && (a < 0n) !== (b < 0n) ? q - 1n : q; };
for (let i = 0; i < 4000; i++) {
  const d = 1 + whole(6); const n = (rnd() < 0.5 ? -1n : 1n) * BigInt(whole(10 ** (3 + whole(12)))); const x = text(n, d);
  const k = whole(d); const p = 10n ** BigInt(d - k); const a = n < 0n ? -n : n; const sign = n < 0n ? -1n : 1n;
  const near = Number(text(sign * ((a + p / 2n) / p), k)); const down = Number(text(sign * (a / p), k)); const up = Number(text(sign * ((a + p - 1n) / p), k));
  check(calc, `=ROUND(${x};${k})`, near, 0, 'decimal'); check(calc, `=ROUNDDOWN(${x};${k})`, down, 0, 'decimal'); check(calc, `=ROUNDUP(${x};${k})`, up, 0, 'decimal');
  check(calc, `=INT(${x})`, Number(floorDiv(n, 10n ** BigInt(d))), 0, 'decimal');
  const m = BigInt(1 + whole(999)) * (rnd() < 0.2 ? -1n : 1n); const q = floorDiv(n, m);
  check(calc, `=MOD(${x};${text(m, d)})`, Number(text(n - q * m, d)), 0, 'decimal'); check(calc, `=QUOTIENT(${x};${text(m, d)})`, Number(n / m), 0, 'decimal');
}

// bond functions against Excel's answers (Excel is followed where LibreOffice differs)
calc = book(all.sheets);
for (const [f, want, from] of require('./bond-excel.json').cases) {
  const g = calc(f);
  say(want === '#ERR' ? g.t === 'e' : g.t !== 'e' && typeof g.v === 'number' && Math.abs(g.v - want) <= 1e-8 * Math.max(1, Math.abs(want)),
    `${f}  got ${JSON.stringify(g.v)}  want ${JSON.stringify(want)}  (Excel: ${from})`);
}

for (const f of failures.slice(0, 40)) { console.log('FAIL  ' + f.slice(0, 300)); }
if (failures.length > 40) { console.log(`… and ${failures.length - 40} more`); }
console.log(`${passed} passed, ${failures.length} failed`);
process.exit(failures.length ? 1 : 0);
