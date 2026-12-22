<?php
/**
 * Regression tests for the other file formats: XLSX theme colours; control
 * characters in an export; a broken part in an import; numbers and dates in a
 * CSV; formulas hiding in the text of an exported CSV.
 *
 * Run: php tests/file_exchange_test.php
 */
declare(strict_types=1);
require __DIR__ . '/boot.php';
require __DIR__ . '/lo_helper.php';

use OCA\CalcBase\Service\CsvFormat;
use OCA\CalcBase\Service\Model;
use OCA\CalcBase\Service\OdsFormat;
use OCA\CalcBase\Service\XlsxFormat;
use OCA\CalcBase\Service\ZipReader;
use OCA\CalcBase\Service\ZipWriter;

const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

/** A one-sheet XLSX of these parts. */
function xlsx(string $sheetData, array $more = []): string {
	$x = '<?xml version="1.0" encoding="UTF-8"?>';
	$type = 'application/vnd.openxmlformats-officedocument.';
	return ZipWriter::build($more + [
		'[Content_Types].xml' => $x . '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
			. '<Override PartName="/xl/workbook.xml" ContentType="' . $type . 'spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="' . $type . 'spreadsheetml.worksheet+xml"/>'
			. '<Override PartName="/xl/styles.xml" ContentType="' . $type . 'spreadsheetml.styles+xml"/><Override PartName="/xl/theme/theme1.xml" ContentType="' . $type . 'theme+xml"/></Types>',
		'_rels/.rels' => $x . '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' . REL . '/officeDocument" Target="xl/workbook.xml"/></Relationships>',
		'xl/workbook.xml' => $x . '<workbook xmlns="' . MAIN . '" xmlns:r="' . REL . '"><sheets><sheet name="S" sheetId="1" r:id="rId1"/></sheets></workbook>',
		'xl/_rels/workbook.xml.rels' => $x . '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' . REL . '/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="' . REL . '/styles" Target="styles.xml"/><Relationship Id="rId3" Type="' . REL . '/theme" Target="theme/theme1.xml"/></Relationships>',
		'xl/worksheets/sheet1.xml' => $x . '<worksheet xmlns="' . MAIN . '"><sheetData>' . $sheetData . '</sheetData></worksheet>',
	]);
}

echo "--- XLSX: theme colours ---\n";
$clr = static fn (string $n, string $v) => "<a:$n><a:srgbClr val=\"$v\"/></a:$n>";
$theme = '<?xml version="1.0" encoding="UTF-8"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="t"><a:themeElements><a:clrScheme name="c">'
	. '<a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>'
	. $clr('dk2', '44546A') . $clr('lt2', 'E7E6E6') . $clr('accent1', '4472C4') . $clr('accent2', 'ED7D31') . $clr('accent3', 'A5A5A5')
	. $clr('accent4', 'FFC000') . $clr('accent5', '5B9BD5') . $clr('accent6', '70AD47') . $clr('hlink', '0563C1') . $clr('folHlink', '954F72')
	. '</a:clrScheme></a:themeElements></a:theme>';
// the font colour and the fill of each cell, as a style counts them
$wanted = [
	'A1' => ['theme="4"', 'theme="5"', '#4472c4', '#ed7d31'],
	'A2' => ['theme="0"', 'theme="3"', '#ffffff', '#44546a'],
	'A3' => ['theme="4" tint="-0.499984740745262"', 'theme="4" tint="0.79998168889431442"', '#203864', '#dae3f3'],
	'A4' => ['theme="2"', 'theme="9" tint="0.39997558519241921"', '#e7e6e6', '#a9d18e'],
];
$fonts = '<font><sz val="11"/><color theme="1"/><name val="Calibri"/></font>';
$fills = '<fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>';
$xfs = '<xf fontId="0" fillId="0" borderId="0" numFmtId="0"/>';
$rows = '';
$i = 0;
foreach ($wanted as $ref => [$font, $fill]) {
	$i++;
	$fonts .= '<font><sz val="11"/><color ' . $font . '/><name val="Calibri"/></font>';
	$fills .= '<fill><patternFill patternType="solid"><fgColor ' . $fill . '/></patternFill></fill>';
	$xfs .= '<xf fontId="' . $i . '" fillId="' . ($i + 1) . '" borderId="0" numFmtId="0" applyFont="1" applyFill="1"/>';
	$rows .= '<row r="' . $i . '"><c r="' . $ref . '" s="' . $i . '" t="inlineStr"><is><t>x</t></is></c></row>';
}
$styles = '<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="' . MAIN . '"><fonts>' . $fonts . '</fonts><fills>' . $fills . '</fills><borders><border/></borders><cellStyleXfs><xf/></cellStyleXfs><cellXfs>' . $xfs . '</cellXfs></styleSheet>';
$bytes = xlsx($rows, ['xl/styles.xml' => $styles, 'xl/theme/theme1.xml' => $theme]);
$cells = XlsxFormat::import(new ZipReader($bytes))['sheets'][0]['cells'];
$near = static function (?string $a, string $b): bool {
	if ($a === null) {
		return false;
	}
	foreach ([1, 3, 5] as $at) {
		if (abs(hexdec(substr($a, $at, 2)) - hexdec(substr($b, $at, 2))) > 1) {
			return false;
		}
	}
	return true;
};
foreach ($wanted as $ref => [, , $color, $bg]) {
	$s = $cells[$ref]['s'] ?? [];
	check("$ref: text $color, fill $bg", $near($s['color'] ?? null, $color) && $near($s['bg'] ?? null, $bg), json_encode($s));
}
if (sofficeAvailable()) {
	// LibreOffice's reading of the same file, by way of the ODS it writes
	$dir = sys_get_temp_dir() . '/calcbase-theme-' . getmypid();
	@mkdir($dir);
	file_put_contents("$dir/t.xlsx", $bytes);
	shell_exec('timeout 180 soffice --headless -env:UserInstallation=file://' . loProfile() . ' --convert-to ods --outdir ' . escapeshellarg($dir) . ' ' . escapeshellarg("$dir/t.xlsx") . ' 2>&1');
	$lo = is_file("$dir/t.ods") ? OdsFormat::import(new ZipReader((string)file_get_contents("$dir/t.ods")))['sheets'][0]['cells'] : [];
	foreach ($wanted as $ref => [, , $color, $bg]) {
		$a = $lo[$ref]['s'] ?? [];
		$b = $cells[$ref]['s'] ?? [];
		check("$ref: as LibreOffice reads it", $near($b['color'] ?? null, $a['color'] ?? '#000000') && $near($b['bg'] ?? null, $a['bg'] ?? '#000000'), 'LibreOffice ' . json_encode($a) . ' CalcBase ' . json_encode($b));
	}
	array_map('unlink', glob("$dir/*") ?: []);
	rmdir($dir);
} else {
	echo "SKIP  no soffice\n";
}

echo "--- control characters in an export ---\n";
$bad = "a\x00b\x01c\x0Bd\x1Fe";
$model = Model::clean(['sheets' => [['name' => "S\x01heet", 'cells' => [
	'A1' => ['v' => $bad, 't' => 's'],
	'A2' => ['f' => "=\"x\x02y\"", 'v' => "x\x02y", 't' => 's'],
	'A3' => ['v' => 1, 't' => 'n', 'fmt' => "0\"\x03\""],
	'A4' => ['v' => "tab\there\nand a line 😀", 't' => 's'],
]]], 'active' => 0]);
foreach (['xlsx' => XlsxFormat::class, 'ods' => OdsFormat::class] as $ext => $class) {
	$out = $class::export($model);
	$path = tempnam(sys_get_temp_dir(), 'cbt');
	file_put_contents($path, $out);
	$zip = new ZipArchive();
	$zip->open($path);
	$broken = [];
	for ($n = 0; $n < $zip->numFiles; $n++) {
		$name = (string)$zip->getNameIndex($n);
		if (str_ends_with($name, '.xml') || str_ends_with($name, '.rels')) {
			try {
				ZipReader::parse((string)$zip->getFromIndex($n), $name);
			} catch (\Throwable) {
				$broken[] = $name;
			}
		}
	}
	$zip->close();
	unlink($path);
	check("$ext: every part is well-formed XML", $broken === [], implode(', ', $broken));
	$back = attempt("$ext read back", static fn () => $class::import(new ZipReader($out)))['sheets'][0]['cells'] ?? [];
	check("$ext: the words are still there", ($back['A1']['v'] ?? '') === 'abc de', json_encode($back['A1'] ?? null));
	check("$ext: tabs, line breaks and emoji are untouched", ($back['A4']['v'] ?? '') === "tab\there\nand a line 😀", json_encode($back['A4'] ?? null));
}

echo "--- a broken part in an import ---\n";
$row = static fn (int $r, string $v) => "<row r=\"$r\"><c r=\"A$r\" t=\"inlineStr\"><is><t>$v</t></is></c></row>";
$refused = static function (callable $fn): string {
	try {
		return 'read: ' . json_encode($fn()['sheets'][0]['cells']);
	} catch (\InvalidArgumentException $e) {
		return str_contains($e->getMessage(), 'well-formed') ? '' : $e->getMessage();
	}
};
$got = $refused(static fn () => XlsxFormat::import(new ZipReader(xlsx($row(1, 'one') . $row(2, "t\x01wo") . $row(3, 'three')))));
check('xlsx: a sheet with a bad character is refused, not cut short', $got === '', $got);
$strings = '<?xml version="1.0"?><sst xmlns="' . MAIN . '"><si><t>one</t></si><si><t>t' . "\x01" . '</t></si></sst>';
$got = $refused(static fn () => XlsxFormat::import(new ZipReader(xlsx('<row r="1"><c r="A1" t="s"><v>0</v></c></row>', ['xl/sharedStrings.xml' => $strings]))));
check('xlsx: broken shared strings are refused', $got === '', $got);
$ods = OdsFormat::export(Model::clean(['sheets' => [['name' => 'S', 'cells' => ['A1' => ['v' => 'one', 't' => 's'], 'A2' => ['v' => 'MARK', 't' => 's'], 'A3' => ['v' => 'three', 't' => 's']]]], 'active' => 0]));
$path = tempnam(sys_get_temp_dir(), 'cbt');
file_put_contents($path, $ods);
$zip = new ZipArchive();
$zip->open($path);
$zip->addFromString('content.xml', str_replace('MARK', "M\x01", (string)$zip->getFromName('content.xml')));
$zip->close();
$ods = (string)file_get_contents($path);
unlink($path);
$got = $refused(static fn () => OdsFormat::import(new ZipReader($ods)));
check('ods: the same', $got === '', $got);

echo "--- CSV: numbers and dates as when typed ---\n";
$fields = ['"1,234"', '¥500', '2026/04/01', '12%', '10:30', '"-1,234.5"', '00123', '007', '0.5', '0', '1234567890123456789', '09012345678', '#N/A', ' spaced  words ', '=1+1'];
$c = CsvFormat::import(implode(',', $fields) . "\n", 'n.csv')['sheets'][0]['cells'];
$is = static fn (string $ref, array $want) => check($ref . ' ' . json_encode($want), ($c[$ref] ?? null) === $want, json_encode($c[$ref] ?? null, JSON_UNESCAPED_UNICODE));
$is('A1', ['v' => 1234, 't' => 'n', 'fmt' => '#,##0']);
$is('B1', ['v' => 500, 't' => 'n', 'fmt' => '¥#,##0']);
$is('C1', ['v' => 46113, 't' => 'n', 'fmt' => 'yyyy/mm/dd']);
$is('D1', ['v' => 0.12, 't' => 'n', 'fmt' => '0%']);
$is('E1', ['v' => 0.4375, 't' => 'n', 'fmt' => 'h:mm']);
$is('F1', ['v' => -1234.5, 't' => 'n', 'fmt' => '#,##0.0']);
foreach (['G1' => '00123', 'H1' => '007', 'K1' => '1234567890123456789', 'L1' => '09012345678', 'M1' => '#N/A', 'N1' => ' spaced  words ', 'O1' => '=1+1'] as $ref => $text) {
	$is($ref, ['v' => $text, 't' => 's']);
}
$is('I1', ['v' => 0.5, 't' => 'n']);
$is('J1', ['v' => 0, 't' => 'n']);

echo "--- CSV: a text is not written as a formula ---\n";
$texts = ['=HYPERLINK("http://example.org")', '+1+cmd', '-2+3', '@SUM(1)', "\tx", '-', '-5', '+81 90 1234 5678', 'a=b'];
$cells = [];
foreach ($texts as $n => $t) {
	$cells['A' . ($n + 1)] = ['v' => $t, 't' => 's'];
}
$cells['B1'] = ['v' => -5, 't' => 'n'];
$cells['B2'] = ['v' => -500, 't' => 'n', 'd' => '-¥500'];
$cells['B3'] = ['f' => '=A1', 'v' => '=1+1', 't' => 's'];
$sheet = Model::clean(['sheets' => [['name' => 'S', 'cells' => $cells]], 'active' => 0])['sheets'][0];
$csv = CsvFormat::export($sheet);
$out = iterator_to_array(CsvFormat::rows($csv, ','), false);
foreach (['\'=HYPERLINK("http://example.org")', "'+1+cmd", "'-2+3", "'@SUM(1)", "'\tx", '-', '-5', '+81 90 1234 5678', 'a=b'] as $n => $want) {
	check('text written as ' . json_encode($want), ($out[$n][0] ?? null) === $want, json_encode($out[$n][0] ?? null));
}
check('numbers are written as they are', $out[0][1] === '-5' && $out[1][1] === '-¥500', json_encode([$out[0][1], $out[1][1]], JSON_UNESCAPED_UNICODE));
check('a formula whose result is such a text is marked too', $out[2][1] === "'=1+1", json_encode($out[2][1]));
$back = CsvFormat::import($csv, 'back.csv')['sheets'][0]['cells'];
check('read back, the mark is gone and the text is as it was', ($back['A1']['v'] ?? '') === $texts[0] && ($back['A4']['v'] ?? '') === '@SUM(1)', json_encode([$back['A1'] ?? null, $back['A4'] ?? null]));

finish();
