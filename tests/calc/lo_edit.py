#!/usr/bin/env python3
"""LibreOffice's side of tests/edit_lo_test.mjs: books are made, edited step by step through
UNO, and every cell's formula and value is read back after each step.

  python3 lo_edit.py <workdir> < books.json > answers.json

books.json: [{ sheets: [{ name, cells: { A1: input } }], names: { n: '$Sheet1.$A$1' }, ops: [op] }]
op: { op: 'set', s, a, v } | { op: 'insertRows'|'deleteRows'|'insertCols'|'deleteCols', s, at, n }
  | { op: 'insertCells'|'deleteCells', s, g: 'B2:C3', dir: 'down'|'right'|'up'|'left' }
  | { op: 'move', s, g, ds, d: 'D5' } | { op: 'copy', s, g, ds, d } | { op: 'moveSheet', s, to } | { op: 'renameSheet', s, name }
answers: per book a list (the book as made, then after each op) of { sheet: { A1: [formula, value] } }
"""
import json
import os
import socket
import subprocess
import sys
import time

import uno
from com.sun.star.beans import PropertyValue
from com.sun.star.sheet.CellDeleteMode import COLUMNS as DCOLS, LEFT, ROWS as DROWS, UP
from com.sun.star.sheet.CellInsertMode import COLUMNS as ICOLS, DOWN, RIGHT, ROWS as IROWS
from com.sun.star.table.CellContentType import EMPTY, FORMULA, VALUE

INS = {'down': DOWN, 'right': RIGHT, 'rows': IROWS, 'cols': ICOLS}
DEL = {'up': UP, 'left': LEFT, 'rows': DROWS, 'cols': DCOLS}


def connect(work):
    s = socket.socket()
    s.bind(('127.0.0.1', 0))
    port = s.getsockname()[1]
    s.close()
    proc = subprocess.Popen(['soffice', '--headless', '--norestore', '-env:UserInstallation=file://' + os.path.abspath(work) + '/profile',
                             '--accept=socket,host=127.0.0.1,port=%d;urp;' % port], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(120):
        try:
            local = uno.getComponentContext()
            res = local.ServiceManager.createInstanceWithContext('com.sun.star.bridge.UnoUrlResolver', local)
            ctx = res.resolve('uno:socket,host=127.0.0.1,port=%d;urp;StarOffice.ComponentContext' % port)
            return proc, ctx.ServiceManager.createInstanceWithContext('com.sun.star.frame.Desktop', ctx)
        except Exception:
            time.sleep(0.5)
    proc.kill()
    raise SystemExit('LibreOffice did not answer')


def read(doc, far):
    out = {}
    for sh in doc.Sheets:
        rng = sh.getCellRangeByPosition(0, 0, far[1], far[0])
        forms = rng.getFormulaArray()
        data = rng.getDataArray()
        cells = {}
        for r, row in enumerate(forms):
            for c, f in enumerate(row):
                if f == '':
                    continue
                v = data[r][c]
                if f[:1] == '=':
                    cell = sh.getCellByPosition(c, r)
                    if cell.getError():
                        v = {'err': cell.String}
                    cells[col(c) + str(r + 1)] = [f, v]
                else:
                    cells[col(c) + str(r + 1)] = [None, v]
        out[sh.Name] = cells
    return out


def col(c):
    s = ''
    c += 1
    while c:
        c, m = divmod(c - 1, 26)
        s = chr(65 + m) + s
    return s


def apply(doc, o):
    k = o['op']
    sheets = doc.Sheets
    sh = sheets.getByName(o['s'])
    if k == 'set':
        sh.getCellRangeByName(o['a']).setFormula(o['v'])
    elif k in ('insertRows', 'deleteRows', 'insertCols', 'deleteCols'):
        lines = sh.Rows if k.endswith('Rows') else sh.Columns
        (lines.insertByIndex if k.startswith('insert') else lines.removeByIndex)(o['at'], o['n'])
    elif k == 'insertCells':
        sh.insertCells(sh.getCellRangeByName(o['g']).RangeAddress, INS[o['dir']])
    elif k == 'deleteCells':
        sh.removeRange(sh.getCellRangeByName(o['g']).RangeAddress, DEL[o['dir']])
    elif k in ('move', 'copy'):
        dst = sheets.getByName(o['ds']).getCellRangeByName(o['d']).getCellAddress()
        (sh.moveRange if k == 'move' else sh.copyRange)(dst, sh.getCellRangeByName(o['g']).RangeAddress)
    elif k == 'moveSheet':
        sheets.moveByName(o['s'], o['to'])
    elif k == 'renameSheet':
        sh.Name = o['name']
    else:
        raise ValueError(k)


def main():
    work = sys.argv[1]
    os.makedirs(work, exist_ok=True)
    books = json.load(sys.stdin)
    proc, desk = connect(work)
    answers = []
    try:
        hidden = PropertyValue()
        hidden.Name = 'Hidden'
        hidden.Value = True
        for b in books:
            doc = desk.loadComponentFromURL('private:factory/scalc', '_blank', 0, (hidden,))
            for i, s in enumerate(b['sheets']):
                doc.Sheets.insertNewByName('tmp%d' % i, i)
            while len(doc.Sheets) > len(b['sheets']):
                doc.Sheets.removeByName(doc.Sheets.getByIndex(len(doc.Sheets) - 1).Name)
            for i, s in enumerate(b['sheets']):
                doc.Sheets.getByIndex(i).Name = s['name']
            origin = doc.Sheets.getByIndex(0).getCellByPosition(0, 0).getCellAddress()
            for n, d in (b.get('names') or {}).items():
                doc.NamedRanges.addNewByName(n, d, origin, 0)
            for s in b['sheets']:
                sh = doc.Sheets.getByName(s['name'])
                for a, v in s['cells'].items():
                    cell = sh.getCellRangeByName(a)
                    if isinstance(v, (int, float)):
                        cell.setValue(v)
                    else:
                        cell.setFormula(v)
            far = b.get('far') or [60, 25]
            seen = []
            doc.calculateAll()
            seen.append(read(doc, far))
            for o in b['ops']:
                try:
                    apply(doc, o)
                    # without this LibreOffice itself shows old sums after some "delete cells, shift left"
                    doc.calculateAll()
                    seen.append(read(doc, far))
                except Exception as e:
                    seen.append({'refused': str(e)[:200]})
            answers.append(seen)
            doc.close(True)
    finally:
        try:
            desk.terminate()
        except Exception:
            pass
        try:
            proc.wait(20)
        except Exception:
            proc.kill()
    json.dump(answers, sys.stdout, ensure_ascii=False)


if __name__ == '__main__':
    main()
