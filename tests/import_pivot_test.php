<?php
/**
 * A formula that reads a pivot table (GETPIVOTDATA) comes in as the value the
 * file holds: CalcBase has no pivot tables, and left as a formula it showed
 * #NAME? and the value was gone from every save and export (BUGS #50).
 * fixtures/lo_functions.ods: LibreOffice core, sc/qa/unit/data/ods/, MPL-2.0.
 *
 * Run: php tests/import_pivot_test.php
 */
declare(strict_types=1);
require __DIR__ . '/boot.php';

use OCA\CalcBase\Service\ImportExport;
use OCA\CalcBase\Service\OdsFormat;
use OCA\CalcBase\Service\ZipReader;

$book = OdsFormat::import(new ZipReader((string)file_get_contents(__DIR__ . '/fixtures/lo_functions.ods')));
$sheet = null;
foreach ($book['sheets'] as $i => $s) {
	if ($s['name'] === 'Spreadsheet') { $sheet = $i; }
}
$formulas = static fn (array $b): int => array_sum(array_map(static fn (array $s): int => count(array_filter($s['cells'] ?? [], static fn ($c) => isset($c['f']))), $b['sheets']));
$before = $formulas($book);
$n = ImportExport::keepPivotValues($book);
check('lo_functions.ods: the twelve GETPIVOTDATA cells become values', $n === 12, (string)$n);
check('lo_functions.ods: no other formula is touched', $formulas($book) === $before - 12, (string)($before - $formulas($book)));
$got = [];
foreach (range('A', 'L') as $col) {
	$c = $book['sheets'][$sheet]['cells'][$col . '6'] ?? [];
	$got[] = isset($c['f']) ? 'formula' : ($c['v'] ?? null);
}
check('lo_functions.ods: A6:L6 hold what Calc shows', $got == [24, 4, 4, 4, 4, 3, 4, 4, 0, 12, 9, 9], json_encode($got));

$cells = [
	'A1' => ['f' => 'getpivotdata("q";A5)', 't' => 'n', 'v' => 7],
	'A2' => ['f' => '1+GETPIVOTDATA("q";A5)*2', 't' => 'n', 'v' => 15],
	'A3' => ['f' => 'IF(A1="GETPIVOTDATA(";1;0)', 't' => 'n', 'v' => 0],
	'A4' => ['f' => 'MYGETPIVOTDATA(A1)', 't' => 'n', 'v' => 1],
	'A5' => ['f' => 'GETPIVOTDATA("q";A9)', 't' => 'e', 'v' => '#REF!'],
	'A6' => ['f' => 'GETPIVOTDATA("q";A9)'],
	'A7' => ['f' => 'GETPIVOTDATA("name";A5)', 't' => 's', 'v' => 'apple', 'a' => [2, 1]],
];
$model = ['sheets' => [['name' => 'S', 'cells' => $cells]]];
$n = ImportExport::keepPivotValues($model);
$out = $model['sheets'][0]['cells'];
check('three cells become values', $n === 3, (string)$n);
check('the value stays, the formula goes (also inside a larger formula, and an array)', $out['A1'] === ['t' => 'n', 'v' => 7] && $out['A2'] === ['t' => 'n', 'v' => 15] && $out['A7'] === ['t' => 's', 'v' => 'apple'], json_encode($out));
check('the word in a text, another function, an error and a cell with no value are left alone', $out['A3'] === $cells['A3'] && $out['A4'] === $cells['A4'] && $out['A5'] === $cells['A5'] && $out['A6'] === $cells['A6'], json_encode($out));
$empty = [];
check('a book with no sheets', ImportExport::keepPivotValues($empty) === 0);

finish();
