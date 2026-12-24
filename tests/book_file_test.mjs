// The book's own file (.html): what is set on a sheet is there again when the
// book is saved and opened. The page's real code, on the DOM of mini_dom.mjs.
// Run: node tests/book_file_test.mjs
//   CB_SCREEN=path runs the same checks against another copy of calcbase.js
import { page, select, server, type, reopen, uis, wb, hooks } from './page.mjs';

let failed = 0;
const check = (name, ok, detail) => { console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (!ok && detail !== undefined ? '  (' + detail + ')' : '')); if (!ok) { failed += 1; } };
server.answer = () => ({});
const list = (map) => JSON.stringify(Array.from(map).sort((a, b) => a[0] - b[0]));

// ---- widths and heights outside the used range ----
{
  const p = page(); type(p, 'B2', '5');
  p.sizeLines('col', [0], 120); p.sizeLines('col', [5, 6, 7], 200); p.sizeLines('col', [8], 0); p.sizeLines('col', [30], 80);
  p.sizeLines('row', [0], 40); p.sizeLines('row', [8, 9, 10], 50); p.sizeLines('row', [20], 0); p.sizeLines('row', [1048575], 30);
  const cols = '[[0,120],[5,200],[6,200],[7,200],[8,0]]'; const rows = '[[0,40],[8,50],[9,50],[10,50],[20,0],[1048575,30]]';
  check('the sizes are set', list(uis()[0].cols) === cols && list(uis()[0].rows) === rows, list(uis()[0].cols) + list(uis()[0].rows));
  const html = reopen(p);
  check('the widths are there again', list(uis()[0].cols) === cols, list(uis()[0].cols));
  check('the heights are there again', list(uis()[0].rows) === rows, list(uis()[0].rows));
  check('the table itself is no larger', (html.match(/<tr/g) || []).length === 2 && (html.match(/<col /g) || []).length === 2, html.length);
  check('a second save writes the same file', reopen(p) === html);
  const q = page(); type(q, 'B2', '5'); q.sizeLines('col', [0], 120);
  check('a book without such sizes is written as before', !q.currentHtml().includes('data-sizes'));
}
{
  // what is no size is left out
  const p = page(); type(p, 'A1', '1');
  const html = p.currentHtml().replace('<section class="cb-sheet"', '<section class="cb-sheet" data-sizes="{&quot;cols&quot;:{&quot;C:D&quot;:99,&quot;x&quot;:5,&quot;E:E&quot;:-1,&quot;F:F&quot;:99999,&quot;A:A&quot;:&quot;q&quot;},&quot;rows&quot;:[1,2]}"');
  p.loadContent(html);
  check('only sizes are taken from the file', list(uis()[0].cols) === '[[2,99],[3,99]]' && uis()[0].rows.size === 0, list(uis()[0].cols) + list(uis()[0].rows));
}

// ---- a file opened, changed and written: what the page keeps of the model ----
/** A file with this model imported on a page, as "Import" does it; then sent(p) is the model "Export" sends. */
async function imported(model) {
  let saved = ''; let sent = null;
  const p = page();
  server.answer = (url, o) => {
    const body = o.body ? JSON.parse(o.body) : {};
    if (/api\/import$/.test(url)) { return { name: 'x', model }; }
    if (/api\/export$/.test(url)) { sent = body.model; return { path: 'x' }; }
    if (/api\/books$/.test(url) && o.method === 'POST') { return { id: 5 }; }
    if (/api\/books\/5$/.test(url)) { if (o.method === 'PUT') { saved = body.content; return { etag: 'E' }; } return { id: 5, name: 'x.html', title: 'x', path: '/x.html', content: hooks.buildHtml('x', [], () => null, 0, 'ja', {}), etag: 'E' }; }
    return {};
  };
  p.openPicker = async () => ({ id: 1, name: 'x.xlsx', path: '/x.xlsx' });
  await p.importBook();
  p.exportFmt = 'xlsx';
  return { p, file: () => saved, sent: async () => { await p.doExport(); return sent.sheets[0]; } };
}
{
  const model = { active: 0, sheets: [{ name: 'S', cells: { A1: { v: 1, t: 'n' }, A2: { v: 10, t: 'n' }, A3: { v: 100, t: 'n' }, B1: { f: '=SUBTOTAL(109,A1:A3)', v: 101, t: 'n' }, B2: { f: '=SUBTOTAL(9,A1:A3)', v: 111, t: 'n' } }, cols: { C: 120 }, rows: {}, merges: [], hidden: { cols: ['C'], rows: ['2'] }, freeze: 'A2' }] };
  const b = await imported(model); const { p } = b;
  check('a hidden row of a file is hidden in the book', uis()[0].rows.get(1) === 0 && uis()[0].cols.get(2) === -120, list(uis()[0].rows) + list(uis()[0].cols));
  check('SUBTOTAL(109) leaves it out, SUBTOTAL(9) does not', wb().get('S', 0, 1).v === 101 && wb().get('S', 1, 1).v === 111, wb().get('S', 0, 1).v + ' ' + wb().get('S', 1, 1).v);
  type(p, 'A1', '2');
  check('... also after a change (102, 112)', wb().get('S', 0, 1).v === 102 && wb().get('S', 1, 1).v === 112, wb().get('S', 0, 1).v + ' ' + wb().get('S', 1, 1).v);
  let s = await b.sent();
  check('it is written hidden', JSON.stringify(s.hidden) === '{"cols":["C"],"rows":["2"]}' && !s.rows['2'], JSON.stringify([s.rows, s.cols, s.hidden]));
  p.active = 0; p.sel = { ranges: [{ r0: 1, c0: 0, r1: 1, c1: 0 }], cur: { r: 1, c: 0 }, anchor: { r: 1, c: 0 } };
  p.hideRows(false);
  check('shown again, it counts again', wb().get('S', 0, 1).v === 112, wb().get('S', 0, 1).v);
  s = await b.sent();
  check('... and is written shown', s.rows['2'] === undefined, JSON.stringify(s.rows));
}
{
  // a row the filter leaves out goes out as high as it was, not as one hidden by hand
  const b = await imported({ active: 0, sheets: [{ name: 'S', cells: { A1: { v: 'h', t: 's' }, A2: { v: 'x', t: 's' }, A3: { v: 'y', t: 's' } }, cols: {}, rows: { 3: 50 }, merges: [] }] });
  uis()[0].filter = { r0: 0, c0: 0, r1: 2, c1: 0, cols: { 0: ['x'] }, hidden: [], was: {} };
  b.p.refilter(uis()[0]);
  const s = await b.sent();
  check('a filtered row is written with its height', uis()[0].rows.get(2) === 0 && s.rows['3'] === 50, JSON.stringify(s.rows));
}

{
  const b = await imported({ active: 0, sheets: [{ name: 'S', cells: { A1: { v: 1, t: 'n' }, B2: { v: 2, t: 'n' } }, cols: {}, rows: {}, merges: [], freeze: 'B2' }] });
  check('what a file freezes is written frozen', (await b.sent()).freeze === 'B2');
  b.p.toggleFreeze();
  const s = await b.sent();
  check('... and no longer once it is not', !uis()[0].freeze && s.freeze === undefined, JSON.stringify([uis()[0].freeze, s.freeze]));
}

{
  // the comments of a book go out with it; those of a file are not put on the sheet
  const b = await imported({ active: 0, sheets: [{ name: 'S', cells: { A1: { v: 1, t: 'n' }, B1: { v: 2, t: 'n', note: 'of the file' } }, cols: {}, rows: {}, merges: [] }] });
  const at = (r, c) => { b.p.sel = { ranges: [{ r0: r, c0: c, r1: r, c1: c }], cur: { r, c }, anchor: { r, c } }; return b.p.curNote; };
  check('a comment in a file is not put on the sheet', at(0, 1) === '' && !b.file().includes('of the file'), at(0, 1));
  b.p.setMeta(uis()[0], 0, 0, { note: 'one\ntwo' }); b.p.setMeta(uis()[0], 4, 2, { note: 'alone' });
  const s = await b.sent();
  check('the comments made in the book are in what is written', at(4, 2) === 'alone' && s.cells.A1.note === 'one\ntwo' && s.cells.C5.note === 'alone', JSON.stringify(s.cells));
}

// ---- hidden columns and rows keep the size they had ----
{
  const p = page(); const ui = () => uis()[0]; const W = () => [0, 1, 2, 3, 4].map((c) => (ui().cols.has(c) ? Math.max(0, ui().cols.get(c)) : 80)).join(' '); const H = () => [0, 1, 2, 3].map((r) => (ui().rows.has(r) ? Math.max(0, ui().rows.get(r)) : 24)).join(' ');
  type(p, 'E4', '1'); select(p, 'A:A'); p.sizeLines('col', [0], 120); p.sizeLines('col', [1], 200); p.sizeLines('col', [3], 60); p.sizeLines('row', [0], 40); p.sizeLines('row', [1], 50);
  select(p, 'B:C'); p.hideCols(true); check('two columns are hidden', W() === '120 0 0 60 80', W());
  select(p, 'A:D'); p.hideCols(false); check('shown again they are as wide as they were, and the columns beside them keep their width', W() === '120 200 80 60 80', W());
  p.undo(); check('... undone', W() === '120 0 0 60 80', W()); p.undo(); check('... twice', W() === '120 200 80 60 80', W()); p.redo(); p.redo(); check('... and done again', W() === '120 200 80 60 80', W());
  const steps = p.history.length; p.hideCols(false); check('nothing hidden among them: nothing done', p.history.length === steps && W() === '120 200 80 60 80', W());
  select(p, '1:3'); p.hideRows(true); p.hideRows(true); check('three rows are hidden', H() === '0 0 0 24', H()); select(p, '1:4'); p.hideRows(false); check('shown again they are as high as they were', H() === '40 50 24 24', H());
  // through the file, and beside a column put in
  select(p, 'B:B'); p.hideCols(true); select(p, '2:2'); p.hideRows(true); p.sizeLines('col', [30], 150); p.sizeLines('col', [30], 0);
  const html = p.currentHtml(); const q = page(html); check('hidden after the book is opened again', W() === '120 0 80 60 80' && H() === '40 0 24 24' && ui().cols.get(30) === -150, W() + ' | ' + H() + ' ' + ui().cols.get(30));
  check('the file says 0 px, as before', html.includes('<col style="width:0px">') && html.includes('style="height:0px"'));
  check('the file is the same when it is written again', q.currentHtml() === html);
  select(q, 'A:A'); q.insertCols(false); check('a column put in before it moves it on', W() === '80 120 0 80 60', W()); select(q, 'A:E'); q.hideCols(false); check('... and it still knows its width', W() === '80 120 200 80 60', W());
  select(q, '1:3'); q.hideRows(false); check('the row too', H() === '40 50 24 24', H());
}
{
  // out of a file and into one: the width is there, and that it is hidden
  const b = await imported({ active: 0, sheets: [{ name: 'S', cells: { A1: { v: 1, t: 'n' }, D4: { v: 1, t: 'n' } }, cols: { B: 96, C: 25 }, rows: { 2: 50 }, hidden: { cols: ['B'], rows: ['2'] }, merges: [] }] });
  let s = await b.sent(); check('a hidden column goes out hidden, with its width', s.cols.B === 96 && s.cols.C === 25 && s.rows['2'] === 50 && JSON.stringify(s.hidden) === '{"cols":["B"],"rows":["2"]}', JSON.stringify([s.cols, s.rows, s.hidden]));
  select(b.p, 'A:C'); b.p.hideCols(false); s = await b.sent(); check('... and shown, with the same width', s.cols.B === 96 && s.cols.C === 25 && JSON.stringify(s.hidden) === '{"cols":[],"rows":["2"]}', JSON.stringify([s.cols, s.hidden]));
}
{
  // rows the filter leaves out are the filter's: "show hidden rows" does not bring them back, the filter does, each as it was
  const p = page(); const ui = () => uis()[0]; const H = () => [0, 1, 2, 3, 4].map((r) => (ui().rows.has(r) ? Math.max(0, ui().rows.get(r)) : 24)).join(' ');
  ['h', 'x', 'y', 'x', 'y'].forEach((v, r) => type(p, 'A' + (r + 1), v)); p.sizeLines('row', [2], 50); p.sizeLines('row', [4], 60); select(p, '5:5'); p.hideRows(true);
  ui().filter = { r0: 0, c0: 0, r1: 4, c1: 0, cols: { 0: ['x'] }, hidden: [], was: {} }; p.refilter(ui()); check('the filter leaves out two rows', H() === '24 24 0 24 0', H());
  select(p, '1:5'); p.hideRows(false); check('they stay out', H() === '24 24 0 24 0', H());
  const html = p.currentHtml(); page(html); const q = page(html); q.showFiltered(ui()); check('without the filter the one hidden by hand is still hidden, the other as high as it was', H() === '24 24 50 24 0', H()); select(q, '5:5'); q.hideRows(false); check('... and shown it is as high as it was', H() === '24 24 50 24 60', H());
}

console.log(failed ? failed + ' FAILED' : 'ALL PASS');
process.exit(failed ? 1 : 0);
