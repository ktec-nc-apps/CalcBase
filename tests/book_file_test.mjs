// The book's own file (.html): what is set on a sheet is there again when the
// book is saved and opened. The page's real code, on the DOM of mini_dom.mjs.
// Run: node tests/book_file_test.mjs
//   CB_SCREEN=path runs the same checks against another copy of calcbase.js
import { page, server, type, reopen, uis, wb, hooks } from './page.mjs';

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

console.log(failed ? failed + ' FAILED' : 'ALL PASS');
process.exit(failed ? 1 : 0);
