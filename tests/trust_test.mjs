// Regression tests for the audit of 2026-12 ("the calculation has to be trusted"): one block per
// finding, each made so that it fails on 0.1.4. What is right was measured in LibreOffice 24.2 or
// follows from what the person did; none of it is read off the engine.
//   node tests/trust_test.mjs            CB_SCREEN=…/calcbase.js CB_ENGINE=…/cbcalc.js for another copy
import { page, select, type, copy, paste, wb, uis, at, shown, save, reopen, state, sheetTo, hooks, server, Calc } from './page.mjs';

let failed = 0; let passed = 0;
const eq = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (ok) { passed += 1; } else { failed += 1; } console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (ok ? '' : '\n        got  ' + JSON.stringify(got) + '\n        want ' + JSON.stringify(want))); };
const block = async (name, fn) => { try { await fn(); } catch (e) { failed += 1; console.log('FAIL  ' + name + ': ' + (e && e.message)); } };
const v = (s, a) => at(s, a).v; const f = (s, a) => at(s, a).f || null;
/** A book from sheets of typed cells: { Sheet1: { A1: '5', B1: '=A1' } }. */
function book(sheets, names) {
  const p = page();
  Object.keys(sheets).forEach((n, i) => { if (i) { p.addSheet(); } p.renameSheet = { idx: i, text: n }; p.finishRenameSheet(); });
  if (names) { wb().setNames(names); p.names = Object.assign({}, names); }
  Object.keys(sheets).forEach((n) => { sheetTo(p, n); Object.keys(sheets[n]).forEach((a) => type(p, a, String(sheets[n][a]))); });
  p.active = 0; p.history = []; p.redoStack = []; p.said = [];
  return p;
}
const undone = (p, name, act) => { const was = state(); act(); const now = state(); p.undo(); eq(name + ': undo gives back the very same book', state(), was); p.redo(); eq(name + ': redo too', state(), now); };

await block('1', () => {
  const p = book({ Sheet1: { A1: '=SUM(Sheet2.A1:A3)' }, Sheet2: { A1: 1, A2: 2, A3: 3 } });
  reopen(p); sheetTo(p, 'Sheet2'); type(p, 'A1', '100');
  eq('1 a total on an earlier sheet follows a change after the book was opened', v('Sheet1', 'A1'), 105);
});
await block('1b', () => {
  const p = book({ Sheet1: { A1: '=Sheet2.A1*2' }, Sheet2: { A1: 7 } });
  const stale = save(p).replace('data-v="14"', 'data-v="10"').replace('>14<', '>10<');
  p.api = null; p.loadContent(stale);
  eq('1 a stale total in a file made by 0.1.4 is shown right', v('Sheet1', 'A1'), 14);
  p.dirty = false; if (p.sayOutdated) { p.sayOutdated(); }
  eq('1 … it is said, and the book is not marked as changed', [p.said.length, p.said.join('').includes('Sheet1.A1'), p.dirty], [1, true, false]);
  p.said = []; p.loadContent(save(p)); if (p.sayOutdated) { p.sayOutdated(); }
  eq('1 … and nothing is said of a book that is right', p.said, []);
});
await block('2', () => {
  const p = book({ Sheet1: { A1: '2019/12/25', A2: '12.345%', A3: '2024/2/29 13:45:30', A4: '10:30:15', A5: '0.123456%' } });
  const was = ['A1', 'A2', 'A3', 'A4', 'A5'].map((a) => v('Sheet1', a));
  eq('2 the date as typed', was[0], 43824);
  select(p, 'A1:A5'); p.clearCells('contents'); p.undo();
  eq('2 undo of Delete keeps year, seconds and digits', ['A1', 'A2', 'A3', 'A4', 'A5'].map((a) => v('Sheet1', a)), was);
  copy(p, 'A1:A5'); paste(p, 'C1');
  eq('2 copy and paste', ['C1', 'C2', 'C3', 'C4', 'C5'].map((a) => v('Sheet1', a)), was);
  select(p, 'A1:B1'); p.fillSelection('right'); select(p, 'A2:B2'); p.fillSelection('right');
  eq('2 Ctrl+R', [v('Sheet1', 'B1'), v('Sheet1', 'B2')], [was[0], was[1]]);
  select(p, 'A1'); p.startEdit('full'); const text = p.edit.text; p.commitEdit();
  eq('2 F2 shows the date with its year; Enter changes nothing', [text, v('Sheet1', 'A1')], ['2019/12/25', was[0]]);
  select(p, 'A5'); p.startEdit('full'); eq('2 F2 shows every digit of a percentage', p.edit.text, '0.123456%'); p.cancelEdit();
});
await block('2b', () => {
  const p = book({ Sheet1: { A1: 'd', B1: 'n', A2: '2020/3/1', B2: 2, A3: '2018/5/6', B3: 1 } });
  select(p, 'B2'); p.sortSel(1);
  eq('2 sorting keeps the years', [v('Sheet1', 'A2'), v('Sheet1', 'A3')], [43226, 43891]);
  p.find.query = '3/1'; p.find.replace = '4/1'; p.runFind(); const hits = p.find.hits.length; p.find.query = '3'; p.find.replace = '4'; p.find.hits = [{ r: 2, c: 0 }]; p.replaceAll();
  eq('2 replacing in a date keeps its year', [hits, v('Sheet1', 'A3')], [0, 43922]);
});
await block('3', () => {
  const rows = { A1: 'k', B1: 'n' }; for (let i = 2; i <= 9; i += 1) { rows['A' + i] = i % 2 ? 'odd' : 'even'; rows['B' + i] = i; }
  const make = () => { const p = book({ Sheet1: rows }); select(p, 'A1'); p.toggleFilter(); p.filterPop = { open: true, col: 0, values: ['even', 'odd'], checked: new Set(['even']) }; p.applyFilterPop(); return p; };
  let p = make(); select(p, 'A2:B7'); undone(p, '3 deleting rows', () => p.deleteRows());
  eq('3 rows the filter hides are not deleted with the ones in sight', ['A2', 'A3', 'A4', 'A5', 'A6'].map((a) => v('Sheet1', a)), ['odd', 'odd', 'odd', 'even', 'odd']);
  p = make(); select(p, 'B2:B9'); p.clearCells('contents');
  eq('3 nor cleared', [2, 3, 4, 5].map((r) => v('Sheet1', 'B' + r)), [null, 3, null, 5]);
  p = make(); type(p, 'D2', '1'); select(p, 'D2:D9'); p.fillSelection('down');
  eq('3 nor filled', [2, 3, 4, 5].map((r) => v('Sheet1', 'D' + r)), [1, null, 1, null]);
  p = make(); copy(p, 'B2:B6'); paste(p, 'F12');
  eq('3 a copy takes the rows in sight (LibreOffice: b2, b4, b6)', [12, 13, 14, 15].map((r) => v('Sheet1', 'F' + r)), [2, 4, 6, null]);
  p = make(); copy(p, 'B2:B9', true); const n = state(); paste(p, 'F12'); const m = p.said.length;
  eq('3 cutting across hidden rows is refused and said', [m > 0, v('Sheet1', 'B3'), n[0].cells.B3 != null], [true, 3, true]);
});
await block('4', () => {
  const bad = 'red"><img src=x onerror=alert(1)>';
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const html = '<html><body class="cb-book"><section class="cb-sheet" data-name="S"><table><tbody><tr>' + ['color', 'background-color', 'border-top', 'border'].map((k) => '<td data-t="s" style="' + k + ':' + esc(bad) + '">x</td>').join('') + '<td data-t="s" style="background:url(https://example.invalid/t.png)">y</td><td data-t="s" style="color:#c00;background-color:rgb(1, 2, 3);border-top:1px solid #000000;border-bottom:.5pt dashed windowtext">z</td></tr></tbody></table></section></body></html>';
  const p = page(html);
  const styles = [0, 1, 2, 3, 4].map((c) => (uis()[0].meta.get(c) || {}).s || null);
  eq('4 a colour or a border that is none is not taken from a file', styles, [null, null, null, null, null]);
  eq('4 real ones are', uis()[0].meta.get(5).s, { color: '#c00', bg: 'rgb(1, 2, 3)', bt: '1px solid #000000', bb: '.5pt dashed windowtext' });
  const q = { cls: 'main', left: 0, top: 0, w: 900, h: 300, r0: 0, r1: 3, c0: 0, c1: 6, ox: 0, oy: 0 };
  uis()[0].meta.set(0, { fmt: '', s: { color: bad, bg: bad, bt: bad } });
  p.familyOf = () => 'Arial'; p.editRefs = () => [];
  const drawn = p.paintQuadrant(q, { sh: uis()[0], z: 1 });
  eq('4 and nothing of a style can become a tag when it is drawn', /<img/i.test(drawn), false);
});
await block('5', () => {
  const p = book({ Sheet1: { B5: 'below', C2: 'x' } });
  select(p, 'B2:C4'); p.toggleMerge(); select(p, 'A1:A2'); undone(p, '5 deleting rows through a merge', () => p.deleteRows());
  eq('5 rows 2–4 merged, 1–2 deleted: 1–2 are left and the cell below is free', uis()[0].merges, [{ r0: 0, c0: 1, r1: 1, c1: 2 }]);
  const q = book({ Sheet1: { E2: 'right' } });
  select(q, 'B2:D3'); q.toggleMerge(); select(q, 'A1:B1'); q.deleteCols();
  eq('5 the same for columns', uis()[0].merges, [{ r0: 1, c0: 0, r1: 2, c1: 1 }]);
});
await block('6', () => {
  const p = book({ Sheet1: { A1: 10, A2: 20, B1: '2020/1/2', B2: '=A2*2', D1: '=SUM(A1:B2)' } });
  select(p, 'A1:B2'); p.toggleMerge(); p.setNote; const total = v('Sheet1', 'D1'); const was = state();
  reopen(p);
  eq('6 what a merge covers is in the file: the sum stays', v('Sheet1', 'D1'), total);
  eq('6 … with its values, formulas and formats', state(), was);
  select(p, 'A1:B2'); p.toggleMerge();
  eq('6 … and is there again when the cells are split', [v('Sheet1', 'A2'), v('Sheet1', 'B1'), f('Sheet1', 'B2')], [20, 43832, '=A2*2']);
  p.loadContent(save(p).replace(/ data-under="[^"]*"/g, '')); eq('6 a file without it still opens', uis().length, 1);
});
await block('8', () => {
  const p = book({ Sheet1: { A1: 1, A2: 2, C1: '=A1+A2', C2: '=SUM(A1:A2)' }, Sheet2: { A1: '=Sheet1.A1' } });
  undone(p, '8 dragging cells', () => p.moveCells({ r0: 0, c0: 0, r1: 1, c1: 0 }, { r0: 4, c0: 4, r1: 5, c1: 4 }));
  eq('8 the formulas followed', [f('Sheet1', 'C1'), f('Sheet1', 'C2'), f('Sheet2', 'A1')], ['=E5+E6', '=SUM(E5:E6)', '=Sheet1.E5']);
  p.undo(); eq('8 and went back', [f('Sheet1', 'C1'), f('Sheet2', 'A1')], ['=A1+A2', '=Sheet1.A1']);
});
await block('9', () => {
  const p = book({ Sheet1: { A1: 1, A2: '=A1+B1', A3: '=B1*2', B1: 5, C1: '=A1', C2: '=SUM(A1:A3)', C3: '=SUM(A1:B3)' }, S2: { D4: 77, F1: '=Sheet1.A1', B1: 1000 } });
  copy(p, 'A1:A3', true); sheetTo(p, 'S2'); undone(p, '9 cut and paste across sheets', () => paste(p, 'D4'));
  // LibreOffice 24.2: the moved formulas read what they read before, the others follow
  eq('9 the moved formulas still read Sheet1', [f('S2', 'D5'), v('S2', 'D5'), v('S2', 'D6')], ['=D4+Sheet1.B1', 6, 10]);
  eq('9 the others follow', [f('Sheet1', 'C1'), f('Sheet1', 'C2'), f('Sheet1', 'C3'), f('S2', 'F1')], ['=S2.D4', '=SUM(S2.D4:D6)', '=SUM(A1:B3)', '=S2.D4']);
});
await block('10', () => {
  const p = book({ Sheet1: { A1: 1 }, Data: { A1: 111 } }, { rate: '$Data.$A$1' });
  p.insertFragment({ names: { rate: '$Data.$A$1', extra: '$Data.$A$1' }, sheets: [{ name: 'Data', cells: { A1: { v: 5, t: 'n' } } }, { name: 'Calc', cells: { A1: { f: '=Data.A1*2', v: 10, t: 'n' }, A2: { f: '=rate', v: 5, t: 'n' }, A3: { f: '=extra', v: 5, t: 'n' } } }] }, 'sheets');
  eq('10 a book brought in reads its own sheets and names, not the ones of this book', [v('Calc', 'A1'), v('Calc', 'A2'), v('Calc', 'A3')], [10, 5, 5]);
  type(p, 'E1', '=rate'); eq('10 and this book its own', wb().getNames().rate, '$Data.$A$1');
});
await block('12', async () => {
  const p = book({ Sheet1: { A1: 1, A2: 2, A3: 3, A4: 4, A5: 5, A6: 100, B3: 30, D1: '=SUM(A1:A5)', D2: '=SUM(A1:B5)', D3: '=A3' } });
  p.askFor = async () => 'down'; select(p, 'A3'); await p.insertCells();
  eq('12 cells put into a summed range widen it (LibreOffice)', [f('Sheet1', 'D1'), v('Sheet1', 'D1'), f('Sheet1', 'D2'), f('Sheet1', 'D3')], ['=SUM(A1:A6)', 15, '=SUM(A1:B5)', '=A4']);
  p.undo(); p.askFor = async () => 'up'; select(p, 'A2:A3'); await p.deleteCells();
  eq('12 cells taken out narrow it', [f('Sheet1', 'D1'), v('Sheet1', 'D1'), f('Sheet1', 'D3')], ['=SUM(A1:A3)', 10, '=#REF!']);
  p.undo(); eq('12 undo', [f('Sheet1', 'D1'), f('Sheet1', 'D3')], ['=SUM(A1:A5)', '=A3']);
});
await block('13', () => {
  const long = Array.from({ length: 30 }, (x, i) => '$Sheet1.$A$' + (i * 7 + 1)).join('+');
  const p = book({ Sheet1: { A1: 3, B1: '=größe*2', B2: '=viele', B3: '=税率' } }, { 'größe': '$Sheet1.$A$1', viele: long, 税率: '$Sheet1.$A$1' });
  const was = [v('Sheet1', 'B1'), v('Sheet1', 'B2'), v('Sheet1', 'B3')]; eq('13 names with any letter, and long ones', was, [6, 3, 3]);
  reopen(p); eq('13 … are still there when the book is opened again', [v('Sheet1', 'B1'), v('Sheet1', 'B2'), v('Sheet1', 'B3'), wb().getNames().viele], was.concat([long]));
});
await block('14', () => {
  const p = book({ Sheet1: { A1: 1, C1: '=$A$1+A$1+$A1' } });
  copy(p, 'A1', true); paste(p, 'B7'); eq('14 $ stays when the cell pointed at is cut and pasted', f('Sheet1', 'C1'), '=$B$7+B$7+$B7');
});
await block('15', () => {
  const p = book({ Sheet1: { A1: 1, A2: 2 } });
  type(p, 'A1', '10'); select(p, 'A2:A2'); p.setStyle('b', 1); select(p, 'A3'); p.sizeLines('row', [2], 60); select(p, 'A1'); p.insertRows(0);
  p.undo(); p.undo(); p.undo(); p.undo();
  eq('15 the steps before an undone row insertion still work', [v('Sheet1', 'A1'), uis()[0].meta.size, uis()[0].rows.size], [1, 0, 0]);
  p.redo(); p.redo(); p.redo(); p.redo(); eq('15 and can be done again', [v('Sheet1', 'A2'), uis()[0].rows.get(3), (uis()[0].meta.get(2 * 16384) || uis()[0].meta.get(Array.from(uis()[0].meta.keys())[0]) || {}).s], [10, 60, { b: 1 }]);
});
await block('17', () => {
  const p = page(); select(p, 'A1:A3'); p.setFmt('@'); type(p, 'A1', '0123'); type(p, 'A2', '1-2'); type(p, 'B1', '0123');
  eq('17 a cell formatted as text keeps what is typed', [v('Sheet1', 'A1'), v('Sheet1', 'A2'), v('Sheet1', 'B1')], ['0123', '1-2', 123]);
  select(p, 'A1'); p.startEdit('full'); eq('17 and shows it as it was typed', p.edit.text, '0123'); p.cancelEdit();
  reopen(p); eq('17 also after saving', [v('Sheet1', 'A1'), at('Sheet1', 'A1').t], ['0123', 's']);
});
await block('18', () => {
  const p = book({ Sheet1: { A1: 'k', A2: 'a', A3: 'b', A4: 'a', C1: '=SUBTOTAL(3;A2:A4)' } });
  p.sizeLines('row', [2], 50); p.history = [];
  select(p, 'A1:A4'); undone(p, '18 the filter', () => p.toggleFilter()); p.filterPop = { open: true, col: 0, values: ['a', 'b'], checked: new Set(['a']) }; undone(p, '18 choosing in it', () => p.applyFilterPop());
  eq('18 SUBTOTAL leaves the hidden row out', v('Sheet1', 'C1'), 2);
  reopen(p); eq('18 the filter is in the file', [!!uis()[0].filter, v('Sheet1', 'C1'), uis()[0].filter && uis()[0].filter.hidden], [true, 2, [2]]);
  select(p, 'A1'); p.insertRows(0); eq('18 it follows a row put in above', [uis()[0].filter.r0, uis()[0].filter.hidden, uis()[0].rows.get(3)], [1, [3], 0]);
  p.toggleFilter(); eq('18 taken off, the row is as high as it was', uis()[0].rows.get(3), 50);
});
await block('19', () => {
  const p = book({ Sheet1: { A1: 1 }, Sheet2: { A1: 2 }, Sheet3: { A1: 4 }, Sum: { A1: '=SUM(Sheet1.A1:Sheet3.A1)' } });
  sheetTo(p, 'Sheet2'); type(p, 'A1', '20'); const mid = v('Sum', 'A1'); sheetTo(p, 'Sheet3'); type(p, 'A1', '40');
  eq('19 a sum through several sheets follows each of them', [mid, v('Sum', 'A1')], [25, 61]);
  p.moveSheet(1, -1); eq('19 and the order of the sheets (Sheet2 moved out in front)', v('Sum', 'A1'), 41);
});
await block('20', () => {
  const p = book({ Sheet1: { A1: '=SUM(S2.A:A)', A2: '=SUM(Q1.1:1)', A3: '=SUM(S2!A:B)' }, S2: { A1: 1, A2: 2, B1: 4 }, Q1: { A1: 10, B1: 20 } });
  eq('20 whole columns and rows of a sheet called like a cell', [v('Sheet1', 'A1'), v('Sheet1', 'A2'), v('Sheet1', 'A3')], [3, 30, 7]);
});
await block('23, 24', () => {
  const p = book({ Sheet1: { A1: 'cost' } }); p.find.query = 'cost'; p.find.replace = '$& $1'; p.runFind(); p.replaceAll();
  eq('23 $& in the replacement is text', v('Sheet1', 'A1'), '$& $1');
  p.addSheet(); p.renameSheet = { idx: 1, text: 'SHEET1' }; p.said = []; p.finishRenameSheet(); eq('24 a name that differs only in capitals is refused and said', [uis()[1].name, p.said.length], ['Sheet2', 1]);
});
await block('25', () => {
  const p = page(); p.loadContent(save(p));
  wb().load({ sheets: [{ name: 'Sheet1', names: { mine: '$Sheet1.$A$1' }, cells: { A1: { v: 1, t: 'n' }, A2: { v: 2, t: 'n' }, B1: { f: '=A1:A2*10', a: 'B1:B2', v: 10, t: 'n' }, B2: { v: 20, t: 'n' }, C1: { f: '=mine', v: 1, t: 'n' } } }] }); p.refreshUsed();
  p.duplicateSheet(0); const n = uis()[1].name;
  eq('25 a sheet is duplicated with its array formulas and its names', [at(n, 'B1').a, v(n, 'B2'), v(n, 'C1')], ['B1:B2', 20, 1]);
  p.active = 1; type(p, 'A2', '5'); eq('25 and the array works there', v(n, 'B2'), 50);
});
await block('26', () => {
  const p = book({ Sheet1: { A1: "=SUM('売上 表'.A:B)", A2: "=SUM('売上 表'.B:B)", A3: '=合計' }, '売上 表': { A1: 1, B1: 10, B2: 100 } }, { 合計: "$'売上 表'.$B$2" });
  eq('26 whole columns of a sheet whose name needs quotes', [v('Sheet1', 'A1'), v('Sheet1', 'A2')], [111, 110]);
  eq("27 a name that points into such a sheet ($'売上 表'.$B$2, as the Names window writes it)", v('Sheet1', 'A3'), 100);
  sheetTo(p, '売上 表'); select(p, 'A1'); p.insertCols(0); eq('26 … and they are still columns after one is put in', f('Sheet1', 'A1'), "=SUM('売上 表'.B:C)");
});
await block('28', () => {
  book({ Sheet1: { A1: '=1/0', A2: 'xy', A3: 'x', B1: 1, B2: 2, B3: 4, C1: '=COUNTIF(A1:A3;"x*")', C2: '=SUMIF(A1:A3;"xy";B1:B3)', C3: '=COUNTIF(A1:A3;"<>x")' } });
  eq('28 COUNTIF and SUMIF with a text criterion pass over errors in the range (LibreOffice)', [v('Sheet1', 'C1'), v('Sheet1', 'C2'), v('Sheet1', 'C3')], [2, 2, 2]);
});
await block('36', () => {
  // the answers are LibreOffice's
  book({ Sheet1: { A1: 5, A2: 'x', A3: 7, A4: 0, D1: 1, D2: '=1/0', D3: 4, D4: 8, D12: 64, G1: '=COUNTIF(A:A;"<>5")', G2: '=COUNTIF(A2:A500;"<>x")', G3: '=COUNTIF(A1:A20;F9)', G4: '=SUMIF(A1:A20;F9;D1:D20)', G5: '=SUMIF(A50:A62;"";D3:D15)', G6: '=SUMIF(A1:A3;"x";D1:D3)', G7: '=SUMIF(A1:A3;"<>x";D1:D3)', G8: '=AVERAGEIF(A1:A3;"x";D1:D3)', G9: '=COUNTIFS(A:A;"")' } });
  eq('36 COUNTIF counts the empty cells beyond the used part of the sheet too', [v('Sheet1', 'G1'), v('Sheet1', 'G2'), v('Sheet1', 'G9')], [1048575, 498, 1048572]);
  eq('36 an empty cell as the criterion looks for 0', [v('Sheet1', 'G3'), v('Sheet1', 'G4')], [1, 8]);
  eq('36 SUMIF where the tested range lies below everything', v('Sheet1', 'G5'), 76);
  eq('36 an error in a cell that is added up shows, one in a cell that is not does not', [v('Sheet1', 'G6'), v('Sheet1', 'G7'), v('Sheet1', 'G8')], ['#DIV/0!', 5, '#DIV/0!']);
});
await block('37', () => {
  // the answers are LibreOffice's
  const p = book({ Sheet1: { A1: 1, D4: 7, F1: '=SUM($4:$4)', F2: "=SUM(Sheet1.A1:'売上 表'.B2)", F3: "=SUM('売上 表'.A1:'売上 表'.B2)", F6: '=COUNTA(1/0)', F7: '=COUNT(1/0;3)' }, '売上 表': { A1: 10, B2: 100 } });
  eq('37 $4:$4, and a range whose second end names a sheet in quotes, are read', [v('Sheet1', 'F1'), v('Sheet1', 'F2'), v('Sheet1', 'F3')], [7, 111, 110]);
  eq('37 an error as an argument of COUNTA and COUNT', [v('Sheet1', 'F6'), v('Sheet1', 'F7')], [1, 1]);
  select(p, 'A2'); p.insertRows(0); eq('37 … and they follow the rows', f('Sheet1', 'F1'), '=SUM($5:$5)');
});
await block('29', () => {
  const p = book({ Sheet1: { A1: 'one', A2: 'two' } }); const data = copy(p, 'A1:A2', true);
  const other = '<html><body class="cb-book"><section class="cb-sheet" data-name="Sheet1"><table><tbody><tr><td data-t="s">keep</td></tr><tr><td data-t="s">this</td></tr></tbody></table></section></body></html>';
  p.loadContent(other); paste(p, 'C1', data);
  eq('29 cut in one book and pasted in another leaves the other book’s own cells', [v('Sheet1', 'A1'), v('Sheet1', 'A2'), v('Sheet1', 'C1')], ['keep', 'this', 'one']);
});
await block('29b', () => {
  const p = book({ Sheet1: { A1: 'head', A5: 'cut me', A4: 'not me' } }); copy(p, 'A5', true); select(p, 'A1'); p.insertRows(0); paste(p, 'C1');
  eq('29 cut, a row put in, pasted: the cell that was cut, not the one that slid into its place', [v('Sheet1', 'C1'), v('Sheet1', 'A5')], ['cut me', 'not me']);
});
await block('30', () => {
  const p = book({ Sheet1: { A5: 7, B1: '=total' } }, { total: '$Sheet1.$A$5' });
  select(p, 'A2'); p.insertRows(0); p.nameForm = { name: 'more', range: '$Sheet1.$B$1' }; p.addName();
  eq('30 a name defined after rows moved leaves the other names where they went', [wb().getNames().total, v('Sheet1', 'B1')], ['$Sheet1.$A$6', 7]);
});
await block('31', async () => {
  const html = '<html><body class="cb-book"><section class="cb-sheet" data-name="S"><table><tbody><tr><td data-t="n" data-v="1" style="font-weight:700">1</td></tr></tbody></table></section></body></html>';
  const p = page(html); select(p, 'A1'); p.setStyle('b', ''); p.saveNow = async () => true; p.exportFmt = 'xlsx'; p.book.folder = '/Books';
  server.answer = (url, o) => { server.sent = JSON.parse(o.body); return {}; };
  await p.doExport(); if (!server.sent) { throw new Error(p.said.join()); }
  eq('31 a look taken off is not in what is exported', [server.sent.model.sheets[0].cells.A1.v, server.sent.model.sheets[0].cells.A1.s || null], [1, null]);
});
await block('32', () => {
  const p = book({ Sheet1: { A1: 1, C1: '=COUNTA(A1:A5)', D1: '=ISBLANK(A3)' } }); select(p, 'A2:A4'); p.setFmt('0.00'); p.setStyle('bg', '#ffff00');
  select(p, 'A9'); p.insertRows(0); p.undo();
  eq('32 empty cells with a format are empty after an undone row insertion', [v('Sheet1', 'C1'), v('Sheet1', 'D1')], [1, true]);
});
await block('33', () => {
  const p = book({ Sheet1: { B1: 'x' } }); select(p, 'A1:A3'); p.toggleMerge();
  const spill = '<html><body class="cb-book"><section class="cb-sheet" data-name="Sheet1"><table><tbody><tr><td data-t="n" data-f="=SEQUENCE(3)" data-v="1">1</td></tr></tbody></table></section></body></html>';
  p.loadContent(spill); eq('33 a formula spills in a book opened after one with merged cells at that place', [v('Sheet1', 'A1'), v('Sheet1', 'A3')], [1, 3]);
});
await block('34', () => {
  const p = book({ Sheet1: { A1: '2020/5/5' } }); select(p, 'A1'); p.clearCells('all'); type(p, 'A1', '7');
  eq('34 a number typed where a date was deleted with its format is a number', shown(p, 'Sheet1', 'A1'), '7');
});
await block('35', () => {
  const p = book({ Sheet1: { A1: '0.5', B1: '=A1' } }); select(p, 'A1'); p.setFmt('0%'); type(p, 'C1', '=A1'); const now = [shown(p, 'Sheet1', 'B1'), shown(p, 'Sheet1', 'C1')]; reopen(p);
  eq('35 a formula takes the format of the cell it reads at once, not only when the book is opened again', now, [shown(p, 'Sheet1', 'B1'), shown(p, 'Sheet1', 'C1')]);
});
console.log(failed ? passed + ' passed, ' + failed + ' FAILED' : 'ALL PASS (' + passed + ')');
process.exit(failed ? 1 : 0);
