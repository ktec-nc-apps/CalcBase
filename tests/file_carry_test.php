<?php
/**
 * What a file carries besides its cells comes in and goes out again: opening an
 * XLSX or ODS file, changing one cell and writing it out must not lose what the
 * book itself can hold.
 *
 * The files are fixtures/src/carry.fods as LibreOffice wrote it (carry.ods,
 * carry.xlsx); what the written files hold is read by LibreOffice, not by the
 * readers under test.
 *
 * Run: php tests/file_carry_test.php
 */
declare(strict_types=1);
require __DIR__ . '/boot.php';
require __DIR__ . '/lo_helper.php';

use OCA\CalcBase\Service\Model;
use OCA\CalcBase\Service\OdsFormat;
use OCA\CalcBase\Service\XlsxFormat;
use OCA\CalcBase\Service\ZipReader;
use OCA\CalcBase\Service\ZipWriter;

$lo = sofficeAvailable();
if (!$lo) {
	echo "SKIP  soffice is not installed: the written files are read back by CalcBase only\n";
}
$read = [];
$written = [];
foreach (['ods', 'xlsx'] as $from) {
	$bytes = (string)file_get_contents(__DIR__ . '/fixtures/carry.' . $from);
	$read[$from] = Model::clean($from === 'ods' ? OdsFormat::import(new ZipReader($bytes)) : XlsxFormat::import(new ZipReader($bytes)));
	foreach (['ods', 'xlsx'] as $to) {
		$written[$from][$to] = $to === 'ods' ? OdsFormat::export($read[$from]) : XlsxFormat::export($read[$from]);
	}
}
$again = static fn (string $bytes, string $ext): array => Model::clean($ext === 'ods' ? OdsFormat::import(new ZipReader($bytes)) : XlsxFormat::import(new ZipReader($bytes)))['sheets'][0];
$seen = [];
if ($lo) {
	foreach ($written as $from => $list) {
		foreach ($list as $to => $bytes) {
			$seen["$from to $to"] = loContent($bytes, $to);
			check("$from to $to: LibreOffice opens it", $seen["$from to $to"] !== null);
		}
	}
	$seen = array_filter($seen);
}

echo "--- hyperlinks ---\n";
$url = 'https://example.com/a?b=1&c=2';
foreach ($read as $from => $m) {
	$c = $m['sheets'][0]['cells'];
	check("$from: a web address", ($c['A2']['link'] ?? '') === $url && ($c['A2']['v'] ?? '') === 'Site', json_encode($c['A2'] ?? null));
	check("$from: a mail address", ($c['D6']['link'] ?? '') === 'mailto:a@example.com', json_encode($c['D6'] ?? null));
	check("$from: a place in the file itself is not a link of the book", isset($c['A7']) && !isset($c['A7']['link']), json_encode($c['A7'] ?? null));
	foreach (['ods', 'xlsx'] as $to) {
		$a = $again($written[$from][$to], $to)['cells'];
		check("$from to $to: read back the same", ($a['A2']['link'] ?? '') === $url && ($a['D6']['link'] ?? '') === 'mailto:a@example.com', json_encode([$a['A2'] ?? null, $a['D6'] ?? null]));
	}
}
foreach ($seen as $way => $x) {
	$links = [];
	foreach ($x->query('//*[local-name()="a" and namespace-uri()="urn:oasis:names:tc:opendocument:xmlns:text:1.0"]') as $a) {
		$links[$a->textContent] = $a->getAttributeNS('http://www.w3.org/1999/xlink', 'href');
	}
	ksort($links);
	check("$way: LibreOffice has both links", $links === ['Site' => $url, 'a@example.com' => 'mailto:a@example.com'], json_encode($links));
}
$m = Model::clean(['sheets' => [['name' => 'S', 'cells' => [
	'A1' => ['v' => 'call', 't' => 's', 'link' => 'tel:+81-3-1234-5678'], 'A2' => ['v' => 12, 't' => 'n', 'link' => $url], 'A3' => ['link' => $url],
	'B1' => ['v' => 'x', 't' => 's', 'link' => 'javascript:alert(1)'], 'B2' => ['v' => 'y', 't' => 's', 'link' => 'https://example.com/"><b>'], 'B3' => ['v' => 'z', 't' => 's', 'link' => 'file:///etc/passwd'],
]]]]);
$c = $m['sheets'][0]['cells'];
check('a telephone number is a link, as the page has it', ($c['A1']['link'] ?? '') === 'tel:+81-3-1234-5678');
check('no other kind of address is', !isset($c['B1']['link']) && !isset($c['B2']['link']) && !isset($c['B3']['link']), json_encode($c));
foreach (['ods' => OdsFormat::export($m), 'xlsx' => XlsxFormat::export($m)] as $to => $bytes) {
	$a = $again($bytes, $to)['cells'];
	check("$to: a link on a number, and on a cell with nothing in it where the format has such a link", ($a['A2']['link'] ?? '') === $url && ($a['A2']['v'] ?? 0) === 12 && ($a['A3']['link'] ?? '') === ($to === 'ods' ? '' : $url) && ($a['A1']['link'] ?? '') === 'tel:+81-3-1234-5678', json_encode($a));
}
$parts = new ZipReader(XlsxFormat::export($m));
check('xlsx: one relationship for an address however often it is used', substr_count($parts->read('xl/worksheets/_rels/sheet1.xml.rels'), '<Relationship ') === 2, $parts->read('xl/worksheets/_rels/sheet1.xml.rels'));
$odd = XlsxFormat::export(Model::clean(['sheets' => [['name' => 'S', 'cells' => ['A1' => ['v' => 'q', 't' => 's', 'link' => 'https://example.com/?a[]=1&b=50%|{x}%41日本']]]]]));
check('xlsx: the characters an address may not have are escaped', str_contains((new ZipReader($odd))->read('xl/worksheets/_rels/sheet1.xml.rels'), 'Target="https://example.com/?a%5B%5D=1&amp;b=50%25%7C%7Bx%7D%41日本"'), (new ZipReader($odd))->read('xl/worksheets/_rels/sheet1.xml.rels'));
$plain = new ZipReader(XlsxFormat::export(Model::clean(['sheets' => [['name' => 'S', 'cells' => ['A1' => ['v' => 1, 't' => 'n']]]]])));
check('xlsx: a sheet without links has no relationships file', !$plain->has('xl/worksheets/_rels/sheet1.xml.rels'));
// a hyperlink of a range, and one with a place in the page it goes to
$parts = new ZipReader((string)file_get_contents(__DIR__ . '/fixtures/carry.xlsx'));
$all = [];
foreach ($parts->names() as $n) {
	$all[$n] = $parts->read($n);
}
$all['xl/worksheets/sheet1.xml'] = str_replace('<hyperlink ref="A2" ', '<hyperlink ref="A4:B8" location="top" ', $all['xl/worksheets/sheet1.xml']);
$c = XlsxFormat::import(new ZipReader(ZipWriter::build($all)))['sheets'][0]['cells'];
check('xlsx: a link of a range is on each of its cells with something in it', ($c['A4']['link'] ?? '') === $url . '#top' && ($c['B4']['link'] ?? '') === $url . '#top' && ($c['A8']['link'] ?? '') === $url . '#top' && !isset($c['B7']) && !isset($c['A2']['link']), json_encode($c));

echo "--- heights of empty rows, and sizes set by hand beyond the last cell ---\n";
/** The heights and widths of the first table as LibreOffice wrote them, in cm to one decimal, repeats written out (a long repeat ends the list). */
$sizes = static function (DOMXPath $x): array {
	$table = 'urn:oasis:names:tc:opendocument:xmlns:table:1.0';
	$style = 'urn:oasis:names:tc:opendocument:xmlns:style:1.0';
	$of = [];
	foreach ($x->query('//*[local-name()="style" and namespace-uri()="' . $style . '"]') as $st) {
		foreach (['table-row' => 'row-height', 'table-column' => 'column-width'] as $kind => $attr) {
			foreach ($st->getElementsByTagNameNS($style, $kind . '-properties') as $p) {
				$of[$st->getAttributeNS($style, 'name')] = round((float)OCA\CalcBase\Service\Cells::pxOfLength($p->getAttributeNS($style, $attr)) * 2.54 / 96, 1);
			}
		}
	}
	$out = ['table-row' => [], 'table-column' => []];
	$first = $x->query('//*[local-name()="table" and namespace-uri()="' . $table . '"]')->item(0);
	foreach ($out as $kind => $_) {
		foreach ($first->getElementsByTagNameNS($table, $kind) as $el) {
			$n = max(1, (int)$el->getAttributeNS($table, 'number-' . substr($kind, 6) . 's-repeated'));
			if ($n > 100) {
				break;
			}
			for ($i = 0; $i < $n; $i++) {
				$out[$kind][] = $of[$el->getAttributeNS($table, 'style-name')] ?? null;
			}
		}
	}
	return $out;
};
// 2 cm, 1 cm, 4 cm and 6 cm in pixels of 1/96 inch
foreach ($read as $from => $m) {
	$rows = $m['sheets'][0]['rows'];
	$cols = $m['sheets'][0]['cols'];
	check("$from: the spacer row 3 and the rows 9 to 11 below the data keep their heights", ($rows['1'] ?? 0) === 76 && ($rows['3'] ?? 0) === 76 && ($rows['9'] ?? 0) === 38 && ($rows['11'] ?? 0) === 38 && count($rows) === 5, json_encode($rows));
	check("$from: the columns E to H beyond the data keep their widths", ($cols['A'] ?? 0) === 151 && ($cols['E'] ?? 0) === 151 && ($cols['F'] ?? 0) === 227 && ($cols['H'] ?? 0) === 227 && !isset($cols['I']), json_encode($cols));
	foreach (['ods', 'xlsx'] as $to) {
		$a = $again($written[$from][$to], $to);
		check("$from to $to: read back the same", $a['rows'] === $rows && $a['cols'] === $cols, json_encode([$a['rows'], $a['cols']]));
	}
}
foreach ($seen as $way => $x) {
	['table-row' => $rows, 'table-column' => $cols] = $sizes($x);
	check("$way: LibreOffice has the same heights", [$rows[0] ?? 0, $rows[2] ?? 0, $rows[8] ?? 0, $rows[9] ?? 0, $rows[10] ?? 0] === [2.0, 2.0, 1.0, 1.0, 1.0], json_encode($rows));
	check("$way: ... and the same widths", [$cols[0] ?? 0, $cols[4] ?? 0, $cols[5] ?? 0, $cols[7] ?? 0] === [4.0, 4.0, 6.0, 6.0], json_encode($cols));
}
// the rest of the sheet set to one height or width is no size of each of its rows and columns
$flat = '<?xml version="1.0" encoding="UTF-8"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"><office:automatic-styles>'
	. '<style:style style:name="c" style:family="table-column"><style:table-column-properties style:column-width="6cm"/></style:style><style:style style:name="r" style:family="table-row"><style:table-row-properties style:row-height="2cm" style:use-optimal-row-height="false"/></style:style></office:automatic-styles><office:body><office:spreadsheet>'
	. '<table:table table:name="S"><table:table-column table:style-name="c" table:number-columns-repeated="16384"/><table:table-row table:style-name="r"><table:table-cell office:value-type="float" office:value="1"><text:p>1</text:p></table:table-cell></table:table-row>'
	. '<table:table-row table:style-name="r" table:number-rows-repeated="1048575"><table:table-cell table:number-columns-repeated="16384"/></table:table-row></table:table></office:spreadsheet></office:body></office:document-content>';
$m = OdsFormat::import(new ZipReader(ZipWriter::build(['content.xml' => $flat], 'mimetype')));
check('ods: a size of the whole rest of the sheet is not written out row by row', $m['sheets'][0]['rows'] === ['1' => 76] || $m['sheets'][0]['rows'] === [1 => 76], json_encode($m['sheets'][0]['rows']) . json_encode($m['sheets'][0]['cols']));

echo "--- frozen rows and columns ---\n";
/** The XLSX fixture with something of its first sheet's part changed. */
$changed = static function (callable $edit): string {
	$zip = new ZipReader((string)file_get_contents(__DIR__ . '/fixtures/carry.xlsx'));
	$all = [];
	foreach ($zip->names() as $n) {
		$all[$n] = $zip->read($n);
	}
	$all['xl/worksheets/sheet1.xml'] = $edit($all['xl/worksheets/sheet1.xml']);
	return ZipWriter::build($all);
};
// What LibreOffice 24.2 freezes in the same files (opened, and stored as ODS: HorizontalSplitPosition, VerticalSplitPosition)
foreach ([
	['A1', 'xSplit="1" ySplit="2" topLeftCell="F20" activePane="bottomRight" state="frozen"', 'B3', 'saved while scrolled down to row 20'],
	['A1', 'ySplit="1" topLeftCell="A40" activePane="bottomLeft" state="frozen"', 'A2', 'one heading row, saved while scrolled down to row 40'],
	['A1', 'ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"', 'A2', 'not scrolled'],
	['B5', 'xSplit="1" ySplit="2" topLeftCell="F20" activePane="bottomRight" state="frozen"', 'C7', 'frozen while the view began at B5'],
	['A1', 'xSplit="1" ySplit="2" topLeftCell="F20" activePane="bottomRight" state="frozenSplit"', 'B3', 'state frozenSplit'],
	['A1', 'xSplit="1" ySplit="2" activePane="bottomRight" state="frozen"', 'B3', 'no topLeftCell'],
	['A1', 'xSplit="2000" ySplit="1500" topLeftCell="F20" activePane="bottomRight"', null, 'split, not frozen'],
] as [$view, $pane, $want, $what]) {
	$got = attempt("xlsx: $what", static fn () => XlsxFormat::import(new ZipReader($changed(static fn (string $x): string => (string)preg_replace('#<sheetViews>.*</sheetViews>#s', '<sheetViews><sheetView workbookViewId="0" topLeftCell="' . $view . '"><pane ' . $pane . '/></sheetView></sheetViews>', $x)))));
	check("xlsx: $what", $got !== null && ($got['sheets'][0]['freeze'] ?? null) === $want, json_encode($got['sheets'][0]['freeze'] ?? null));
}

echo "--- one width for many columns ---\n";
// <col min="1" max="100">, a value in CV (the 100th): LibreOffice gives CV that width too, and CW the default
$m = XlsxFormat::import(new ZipReader($changed(static fn (string $x): string => str_replace('<c r="D1"', '<c r="CV1"><v>5</v></c><c r="D1"', (string)preg_replace('#<cols>.*</cols>#s', '<cols><col min="1" max="100" width="4" customWidth="1"/><col min="102" max="16384" width="9" customWidth="1"/></cols>', $x)))));
$cols = $m['sheets'][0]['cols'];
check('xlsx: every column in use has it, beyond the 65th too', count(array_unique([$cols['A'] ?? 0, $cols['BM'] ?? 0, $cols['BN'] ?? 0, $cols['CV'] ?? 0])) === 1 && $cols['A'] < 40, json_encode([$cols['A'] ?? 0, $cols['BM'] ?? 0, $cols['BN'] ?? 0, $cols['CV'] ?? 0]));
check('xlsx: a range to the end of the sheet is not written out to the end', !isset($cols['CW']) && isset($cols['CX']) && count($cols) < 200, (string)count($cols));

echo "--- hidden columns and rows ---\n";
foreach ($read as $from => $m) {
	$want = ['cols' => ['C'], 'rows' => ['4']];
	check("$from: column C and row 4 are hidden", ($m['sheets'][0]['hidden'] ?? null) === $want, json_encode($m['sheets'][0]['hidden'] ?? null));
	check("$from: ... and what is in them came in", ($m['sheets'][0]['cells']['C2']['v'] ?? 0) === 7 && ($m['sheets'][0]['cells']['B4']['v'] ?? 0) === 100);
	foreach (['ods', 'xlsx'] as $to) {
		$a = $again($written[$from][$to], $to);
		check("$from to $to: read back the same", ($a['hidden'] ?? null) === $want, json_encode($a['hidden'] ?? null));
	}
}
foreach ($seen as $way => $x) {
	$got = [];
	$first = $x->query('//*[local-name()="table" and namespace-uri()="urn:oasis:names:tc:opendocument:xmlns:table:1.0"]')->item(0);
	foreach (['column', 'row'] as $kind) {
		$at = 0;
		foreach ($first->getElementsByTagNameNS('urn:oasis:names:tc:opendocument:xmlns:table:1.0', 'table-' . $kind) as $el) {
			$at++;
			if ($el->getAttributeNS('urn:oasis:names:tc:opendocument:xmlns:table:1.0', 'visibility') === 'collapse') {
				$got[] = $kind . ' ' . $at;
			}
			$at += max(1, (int)$el->getAttributeNS('urn:oasis:names:tc:opendocument:xmlns:table:1.0', 'number-' . $kind . 's-repeated')) - 1;
		}
	}
	check("$way: LibreOffice hides the same", $got === ['column 3', 'row 4'], json_encode($got));
}
// the page says "hidden" with a size of 0
$m = Model::clean(['sheets' => [['name' => 'S', 'cells' => ['A1' => ['v' => 1, 't' => 'n']], 'cols' => ['A' => 120, 'B' => 0, 'F' => 0], 'rows' => ['2' => 0, '9' => 0, '10' => 30]]]]);
foreach (['ods' => OdsFormat::export($m), 'xlsx' => XlsxFormat::export($m)] as $to => $bytes) {
	$a = $again($bytes, $to);
	check("$to: hidden columns and rows beyond the cells", ($a['hidden'] ?? null) === ['cols' => ['B', 'F'], 'rows' => ['2', '9']] && $a['rows'] === [10 => 30] && ($a['cols']['A'] ?? 0) === 120, json_encode($a));
}
// rows a filter leaves out are not rows hidden by hand (SUBTOTAL counts the two differently)
foreach ([
	['a filter with a condition', '<autoFilter ref="A3:B5"><filterColumn colId="0"><filters><filter val="turned"/></filters></filterColumn></autoFilter>', null],
	['a filter that shows every row', '<autoFilter ref="A3:B5"><filterColumn colId="1" hiddenButton="1"/></autoFilter>', ['4']],
	['a filter elsewhere', '<autoFilter ref="A5:B8"><filterColumn colId="0"><filters><filter val="end"/></filters></filterColumn></autoFilter>', ['4']],
] as [$what, $xml, $want]) {
	$got = XlsxFormat::import(new ZipReader($changed(static fn (string $x): string => str_replace('</sheetData>', '</sheetData>' . $xml, $x))))['sheets'][0]['hidden']['rows'] ?? null;
	check("xlsx: row 4 under $what: " . ($want === null ? 'shown' : 'hidden'), $got === $want, json_encode($got));
}
$zip = new ZipReader((string)file_get_contents(__DIR__ . '/fixtures/carry.xlsx'));
$all = [];
foreach ($zip->names() as $n) {
	$all[$n] = $zip->read($n);
}
$all['xl/tables/table1.xml'] = '<?xml version="1.0"?><table xmlns="' . XlsxFormat::NS_MAIN . '" id="1" name="T" displayName="T" ref="A3:B5"><autoFilter ref="A3:B5"><filterColumn colId="0"><customFilters><customFilter operator="notEqual" val="hidden row"/></customFilters></filterColumn></autoFilter></table>';
$all['xl/worksheets/_rels/sheet1.xml.rels'] = str_replace('</Relationships>', '<Relationship Id="rId9" Type="' . XlsxFormat::NS_REL . '/table" Target="../tables/table1.xml"/></Relationships>', $all['xl/worksheets/_rels/sheet1.xml.rels']);
$got = XlsxFormat::import(new ZipReader(ZipWriter::build($all)))['sheets'][0]['hidden'] ?? null;
check('xlsx: a table that filters leaves its rows shown too', $got === ['cols' => ['C']], json_encode($got));

echo "--- comments ---\n";
$words = "first line\nsecond line";
/** The comments LibreOffice has: cell address => text. */
$comments = static function (DOMXPath $x): array {
	$out = [];
	$table = 'urn:oasis:names:tc:opendocument:xmlns:table:1.0';
	foreach ($x->query('//*[local-name()="table" and namespace-uri()="' . $table . '"]') as $sheet) {
		$r = 0;
		foreach ($sheet->getElementsByTagNameNS($table, 'table-row') as $row) {
			$c = 0;
			foreach ($row->childNodes as $cell) {
				if (!($cell instanceof DOMElement) || !in_array($cell->localName, ['table-cell', 'covered-table-cell'], true)) {
					continue;
				}
				foreach ($cell->childNodes as $a) {
					if ($a instanceof DOMElement && $a->localName === 'annotation') {
						$lines = [];
						foreach ($a->getElementsByTagNameNS('urn:oasis:names:tc:opendocument:xmlns:text:1.0', 'p') as $p) {
							$lines[] = $p->textContent;
						}
						$out[$sheet->getAttributeNS($table, 'name') . '.' . OCA\CalcBase\Service\Cells::ref($r, $c)] = implode("\n", $lines) . ($a->getAttributeNS('urn:oasis:names:tc:opendocument:xmlns:office:1.0', 'display') === 'true' ? ' (always shown)' : '');
					}
				}
				$c += max(1, (int)$cell->getAttributeNS($table, 'number-columns-repeated'));
			}
			$r += max(1, (int)$row->getAttributeNS($table, 'number-rows-repeated'));
		}
	}
	return $out;
};
foreach ($read as $from => $m) {
	check("$from: the comment on B2, and its cell's value", ($m['sheets'][0]['cells']['B2']['note'] ?? '') === $words && ($m['sheets'][0]['cells']['B2']['v'] ?? 0) === 3, json_encode($m['sheets'][0]['cells']['B2'] ?? null));
	foreach (['ods', 'xlsx'] as $to) {
		$a = $again($written[$from][$to], $to)['cells']['B2'] ?? [];
		check("$from to $to: read back the same", ($a['note'] ?? '') === $words && ($a['v'] ?? 0) === 3, json_encode($a));
	}
}
foreach ($seen as $way => $x) {
	check("$way: LibreOffice has it, shown when pointed at", $comments($x) === ['Data.B2' => $words], json_encode($comments($x)));
}
// on an empty cell, at the edges of the sheet, on two sheets, with characters XML has other uses for
$note = "a <b> & \"c\"  two spaces\n\n日本語";
$m = Model::clean(['sheets' => [
	['name' => 'S', 'cells' => ['A1' => ['v' => 1, 't' => 'n', 'note' => $note], 'C5' => ['note' => 'alone'], 'XFD1' => ['note' => 'edge'], 'A2' => ['v' => 2, 't' => 'n', 'note' => "  \n "]]],
	['name' => 'None', 'cells' => ['A1' => ['v' => 1, 't' => 'n']]],
	['name' => 'T', 'cells' => ['B2' => ['v' => 'x', 't' => 's', 'note' => 'third', 'link' => $url]]],
]]);
check('an empty comment is none', !isset($m['sheets'][0]['cells']['A2']['note']));
foreach (['ods' => OdsFormat::export($m), 'xlsx' => XlsxFormat::export($m)] as $to => $bytes) {
	$a = $again($bytes, $to)['cells'];
	check("$to: comments of odd places come back", ($a['A1']['note'] ?? '') === $note && ($a['C5']['note'] ?? '') === 'alone' && ($a['XFD1']['note'] ?? '') === 'edge' && !isset($a['C5']['t']), json_encode($a, JSON_UNESCAPED_UNICODE));
	$x = $lo ? loContent($bytes, $to) : null;
	if ($x !== null) {
		// (a second space is an element of its own in ODF, <text:s/>)
		check("$to: ... in LibreOffice", $comments($x) === ['S.A1' => str_replace('  ', ' ', $note), 'S.XFD1' => 'edge', 'S.C5' => 'alone', 'T.B2' => 'third'], json_encode($comments($x), JSON_UNESCAPED_UNICODE));
	}
}
$zip = new ZipReader(XlsxFormat::export($m));
check('xlsx: a comments part and a drawing for the sheets that have comments only', $zip->has('xl/comments1.xml') && $zip->has('xl/drawings/vmlDrawing1.vml') && !$zip->has('xl/comments2.xml') && $zip->has('xl/comments3.xml') && !$zip->has('xl/worksheets/_rels/sheet2.xml.rels'), implode(' ', $zip->names()));
preg_match_all('/data="([\d,]+)"/', $zip->read('xl/drawings/vmlDrawing1.vml') . $zip->read('xl/drawings/vmlDrawing3.vml'), $blocks);
check('xlsx: the boxes of two sheets have numbers of their own', $blocks[1] === ['1', '2'] && str_contains($zip->read('xl/drawings/vmlDrawing3.vml'), '_x0000_s2049'), json_encode($blocks[1]));
$many = [];
for ($i = 1; $i <= 1500; $i++) {
	$many['A' . $i] = ['v' => $i, 't' => 'n', 'note' => 'n' . $i];
}
$zip = new ZipReader(XlsxFormat::export(Model::clean(['sheets' => [['name' => 'S', 'cells' => $many], ['name' => 'T', 'cells' => ['A1' => ['note' => 'x']]]]])));
check('xlsx: ... also with more than a block of 1,024 on one', str_contains($zip->read('xl/drawings/vmlDrawing1.vml'), 'data="1,2"') && str_contains($zip->read('xl/drawings/vmlDrawing2.vml'), 'data="3"') && str_contains($zip->read('xl/drawings/vmlDrawing2.vml'), '_x0000_s3073'));
check('csv: a comment alone adds no rows', OCA\CalcBase\Service\CsvFormat::export(['cells' => ['A1' => ['v' => 1, 't' => 'n'], 'C9' => ['note' => 'x']]]) === "\xEF\xBB\xBF1\r\n");

echo "--- an empty cell with a look of its own ---\n";
// as the page sends it: a fill, a link and a comment on cells with nothing in them
$m = Model::clean(['sheets' => [['name' => 'S', 'cells' => [
	'A1' => ['v' => 1, 't' => 'n'], 'A2' => ['v' => '', 't' => '', 's' => ['bg' => '#ff0000']], 'A3' => ['v' => '', 't' => '', 'link' => $url], 'A4' => ['v' => '', 't' => '', 'note' => 'n'], 'A5' => ['f' => '=""', 'v' => '', 't' => 's'],
	'C1' => ['f' => '=COUNTA(A1:A4)', 'v' => 1, 't' => 'n'], 'C2' => ['f' => '=ISBLANK(A2)', 'v' => true, 't' => 'b'], 'C3' => ['f' => '=COUNTA(A5)', 'v' => 1, 't' => 'n'],
]]]]);
check('it is not an empty text', !isset($m['sheets'][0]['cells']['A2']['t']) && !isset($m['sheets'][0]['cells']['A3']['t']) && !isset($m['sheets'][0]['cells']['A4']['t']) && ($m['sheets'][0]['cells']['A5']['t'] ?? '') === 's', json_encode($m['sheets'][0]['cells']));
foreach (['ods' => OdsFormat::export($m), 'xlsx' => XlsxFormat::export($m)] as $to => $bytes) {
	$a = $again($bytes, $to)['cells'];
	check("$to: nothing in the written cell, its fill kept", !isset($a['A2']['t']) && ($a['A2']['s']['bg'] ?? '') === '#ff0000', json_encode($a['A2'] ?? null));
	if ($lo) {
		$file = sys_get_temp_dir() . '/calcbase-carry-' . getmypid() . '.' . $to;
		file_put_contents($file, $bytes);
		$rows = loSheets($file, false)['S'] ?? [];
		unlink($file);
		check("$to: COUNTA counts 1 and ISBLANK is TRUE in LibreOffice too", [$rows[0][2] ?? '', $rows[1][2] ?? '', $rows[2][2] ?? ''] === ['1', 'TRUE', '1'], json_encode($rows));
	}
}

finish();
