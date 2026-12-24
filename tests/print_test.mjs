// What is printed: the pages doPrint makes, laid out here by the rules of HTML tables (a cell goes
// to the first free column, colspan and rowspan take columns and rows of the grid), so that a cell
// is where its column is on the sheet. What Calc does with the same sheets was measured with
// LibreOffice 24.2 (its PDF): hidden columns and rows inside a merge are not there and the merge
// keeps its text.
// Run: node tests/print_test.mjs
//   CB_SCREEN=path runs the same checks against another copy of calcbase.js
import { page, server, type, uis } from './page.mjs';

let failed = 0;
const check = (name, ok, detail) => { console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (!ok && detail !== undefined ? '  (' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) + ')' : '')); if (!ok) { failed += 1; } };
server.answer = () => ({});
const num = (text, re) => { const m = re.exec(text); return m ? Number(m[1]) : 0; };

/** The pages printed: on each the words with their box, and the pictures with what is seen of them. */
function printed(p, range) {
  p.print.range = range || 'sheet'; p.doPrint();
  return p.lastPrintHtml.split('<section class="pg').slice(1).map((part) => {
    const table = part.slice(0, part.indexOf('</table>')); const rest = part.slice(table.length);
    const widths = (table.match(/<col [^>]*>/g) || []).map((x) => num(x, /width:([\d.]+)px/));
    const words = {}; const taken = []; let y = 0;
    const rows = table.split('<tr').slice(1); const heights = rows.map((x) => num(x, /^[^>]*height:([\d.]+)px/));
    rows.forEach((row, r) => {
      let c = 0; taken[r] = taken[r] || [];
      row.split(/<t[dh](?=[ >])/).slice(1).forEach((cell) => {
        while (taken[r][c]) { c += 1; }
        const tag = cell.slice(0, cell.indexOf('>')); const cs = num(tag, /colspan="(\d+)"/) || 1; const rs = num(tag, /rowspan="(\d+)"/) || 1;
        for (let i = 0; i < rs; i += 1) { taken[r + i] = taken[r + i] || []; for (let k = 0; k < cs; k += 1) { taken[r + i][c + k] = true; } }
        const sum = (l, a, n) => l.slice(a, a + n).reduce((m, v) => m + v, 0);
        const word = cell.slice(tag.length + 1).replace(/<[^>]*>/g, '');
        if (word) { words[word] = c < widths.length ? [sum(widths, 0, c), y, sum(widths, c, cs), sum(heights, r, rs)].join(' ') : 'off the table'; }
        c += cs;
      });
      y += heights[r];
    });
    const box = (x) => ({ x: num(x, /left:(-?[\d.]+)px/), y: num(x, /top:(-?[\d.]+)px/), w: num(x, /width:([\d.]+)px/), h: num(x, /height:([\d.]+)px/) });
    const pics = (rest.match(/(<div style="position:absolute;overflow:hidden[^>]*>)?<img [^>]*>/g) || []).map((x) => {
      const cut = x.startsWith('<div') ? box(x.slice(0, x.indexOf('>'))) : null; const im = box(x.slice(x.indexOf('<img')));
      return { alt: /alt="([^"]*)"/.exec(x)[1], cut, im: cut ? Object.assign(im, { x: im.x + cut.x, y: im.y + cut.y }) : im };
    });
    return { words, pics, height: y, width: widths.reduce((m, v) => m + v, 0) };
  });
}
const sheet = (cells) => { const p = page(); Object.keys(cells).forEach((k) => type(p, k, cells[k])); return p; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

console.log('--- hidden columns and rows inside a merge ---');
{
  // A1:C1 is one cell; columns are 80 px wide, rows 24 px high (the page's defaults)
  const across = () => { const p = sheet({ A1: 'merged', D1: 'after', A2: 'a', B2: 'b', C2: 'c', D2: 'd' }); uis()[0].merges.push({ r0: 0, c0: 0, r1: 0, c1: 2 }); return p; };
  let p = across();
  check('none hidden', same(printed(p)[0].words, { merged: '0 0 240 24', after: '240 0 80 24', a: '0 24 80 24', b: '80 24 80 24', c: '160 24 80 24', d: '240 24 80 24' }), printed(p)[0].words);
  p.sizeLines('col', [1], 0);
  check('the middle column: what follows the merge is in its own column', same(printed(p)[0].words, { merged: '0 0 160 24', after: '160 0 80 24', a: '0 24 80 24', c: '80 24 80 24', d: '160 24 80 24' }), printed(p)[0].words);
  p = across(); p.sizeLines('col', [0], 0);
  check('the first column: the merge keeps its text', same(printed(p)[0].words, { merged: '0 0 160 24', after: '160 0 80 24', b: '0 24 80 24', c: '80 24 80 24', d: '160 24 80 24' }), printed(p)[0].words);
  p.sizeLines('col', [1], 0);
  check('all but the last', same(printed(p)[0].words, { merged: '0 0 80 24', after: '80 0 80 24', c: '0 24 80 24', d: '80 24 80 24' }), printed(p)[0].words);
  p.sizeLines('col', [2], 0);
  check('all of them: the merge is not there', same(printed(p)[0].words, { after: '0 0 80 24', d: '0 24 80 24' }), printed(p)[0].words);
  const down = () => { const q = sheet({ A1: 'merged', B1: 'b1', B2: 'b2', B3: 'b3', A4: 'a4', B4: 'b4' }); uis()[0].merges.push({ r0: 0, c0: 0, r1: 2, c1: 0 }); return q; };
  p = down(); p.sizeLines('row', [1], 0);
  check('a row in the middle', same(printed(p)[0].words, { merged: '0 0 80 48', b1: '80 0 80 24', b3: '80 24 80 24', a4: '0 48 80 24', b4: '80 48 80 24' }), printed(p)[0].words);
  p = down(); p.sizeLines('row', [0], 0);
  check('the first row', same(printed(p)[0].words, { merged: '0 0 80 48', b2: '80 0 80 24', b3: '80 24 80 24', a4: '0 48 80 24', b4: '80 48 80 24' }), printed(p)[0].words);
}

console.log(failed ? failed + ' FAILED' : 'ALL PASS');
process.exit(failed ? 1 : 0);
