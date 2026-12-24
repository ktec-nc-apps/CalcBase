// What is printed: the pages doPrint makes, laid out here by the rules of HTML tables (a cell goes
// to the first free column, colspan and rowspan take columns and rows of the grid), so that a cell
// is where its column is on the sheet. What Calc does with the same sheets was measured with
// LibreOffice 24.2 (its PDF): hidden columns and rows inside a merge are not there and the merge
// keeps its text; pictures over the repeated rows are on every page; one that a page break cuts goes on.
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

console.log('--- pictures ---');
{
  const src = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const pic = (alt, r, c, w, h) => ({ id: alt, r, c, dx: 3, dy: 5, w, h, src, alt });
  const rows = (n) => { const o = {}; for (let i = 1; i <= n; i += 1) { o['A' + i] = 'r' + i; } return sheet(o); };
  let p = rows(120); const each = printed(p).map((x) => x.height / 24); const first = each[0];
  uis()[0].images = [pic('small', 2, 1, 60, 40)];
  let got = printed(p);
  check('one that fits is where it is on the sheet, whole', got.length === each.length && same(got.map((x) => x.pics), [[{ alt: 'small', cut: null, im: { x: 83, y: 53, w: 60, h: 40 } }], ...each.slice(1).map(() => [])]), got.map((x) => x.pics));
  // from the last row but one of the first page, 200 px high
  uis()[0].images = [pic('cut', first - 2, 1, 60, 200)];
  got = printed(p); let a = got[0].pics[0]; let b = got[1].pics[0];
  check('one that the page break cuts is on both pages', got.length === each.length && a && b && got.slice(2).every((x) => !x.pics.length), got.map((x) => x.pics));
  check('... the first 43 px at the foot of one, the other 157 px at the head of the next', a && b && same([a.cut.y, a.cut.h, a.im.y], [first * 24 - 43, 43, first * 24 - 43]) && same([b.cut.y, b.cut.h, b.im.y], [0, 157, -43]) && a.cut.x === 83 && b.cut.x === 83 && b.cut.w === 60, [a, b]);
  p.paper = Object.assign({}, p.paper, { repeat: 1 });
  uis()[0].images = [pic('logo', 0, 1, 60, 15)];
  got = printed(p);
  check('one over the repeated row is on every page, at the same place', got.length > 1 && got.every((x) => same(x.pics, [{ alt: 'logo', cut: null, im: { x: 83, y: 5, w: 60, h: 15 } }])), got.map((x) => x.pics));
  uis()[0].images = [pic('logo', 0, 1, 60, 60)];
  got = printed(p);
  check('... one higher than that row whole on the first page only', same(got[0].pics, [{ alt: 'logo', cut: null, im: { x: 83, y: 5, w: 60, h: 60 } }]) && got.slice(1).every((x) => same(x.pics.map((o) => [o.cut.y, o.cut.h]), [[5, 19]])), got.map((x) => x.pics));
  // under the data, near the foot of the only page
  p = rows(first - 3); uis()[0].images = [pic('chart', first - 2, 0, 300, 400)];
  got = printed(p); a = got[0].pics[0]; b = got[1] && got[1].pics[0];
  check('one that goes on below the last row takes a page more', got.length === 2 && a.cut.h + (first * 24 - (first - 2) * 24 - 5 - a.cut.h) === 43 && a.cut.h === 43 && b.im.y === -43 && b.im.h === 400, got.map((x) => x.pics));
  p = rows(5); uis()[0].images = [pic('chart', 6, 0, 300, 400)];
  got = printed(p);
  check('... one that has room there does not, and the table is no larger', got.length === 1 && same(got[0].pics, [{ alt: 'chart', cut: null, im: { x: 3, y: 149, w: 300, h: 400 } }]) && got[0].height === 7 * 24, got.map((x) => [x.pics, x.height]));
}

console.log(failed ? failed + ' FAILED' : 'ALL PASS');
process.exit(failed ? 1 : 0);
