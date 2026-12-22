<?php
/**
 * What the audit of 2026-12 found in reading and writing files (each part fails on 0.1.4):
 *   - what a merged cell covers was lost in ODS and XLSX, both ways: a SUM over it came out smaller;
 *   - [.A:.B] and [.1:.2] in an ODS file (newer LibreOffice's whole columns and rows) were not read;
 *   - a sheet named in Japanese without quotes (売上.A1), one that reads like a cell with ! and
 *     whole columns (S2!A:B), and Excel's Sheet1:Sheet3!A1 were written or read wrong.
 * LibreOffice opens what was written and works it out.
 *
 * Run: php tests/trust_files_test.php
 */
declare(strict_types=1);
require __DIR__ . '/boot.php';
require __DIR__ . '/lo_helper.php';

use OCA\CalcBase\Service\FormulaSyntax as F;
use OCA\CalcBase\Service\HtmlTables;
use OCA\CalcBase\Service\Model;
use OCA\CalcBase\Service\OdsFormat;
use OCA\CalcBase\Service\XlsxFormat;
use OCA\CalcBase\Service\ZipReader;

$n = static fn ($v): array => ['v' => $v, 't' => 'n'];
$book = Model::clean(['sheets' => [
	['name' => 'S', 'merges' => ['A1:B2', 'D1:E1'], 'cells' => [
		'A1' => $n(10), 'B1' => $n(20), 'A2' => ['f' => '=B1*2'] + $n(40), 'B2' => $n(43832) + ['fmt' => 'yyyy/mm/dd'], 'D1' => ['v' => 'over', 't' => 's'], 'E1' => ['v' => 'under', 't' => 's'],
		'A5' => ['f' => '=SUM(A1:B2)'] + $n(43902), 'A6' => ['f' => '=SUM(売上.A1:B2)'] + $n(3), 'A7' => ['f' => '=SUM(S2!A:B)'] + $n(12), 'A8' => ['f' => "=SUM(売上.A1:'集計'.B2)"] + $n(115), 'A9' => ['f' => '=SUM($1:$1)'] + $n(30), 'A10' => ['f' => '=E1&"!"', 'v' => 'under!', 't' => 's'],
	]],
	['name' => '売上', 'cells' => ['A1' => $n(1), 'B2' => $n(2)]],
	['name' => 'S2', 'cells' => ['A1' => $n(5), 'B2' => $n(7)]],
	['name' => '集計', 'cells' => ['B1' => $n(100)]],
]]);
$want = ['A5' => '03/12/2020', /* 43902, as the date in it makes it show */ 'A6' => '3', 'A7' => '12', 'A8' => '115', 'A9' => '30', 'A10' => 'under!'];
foreach (['ods' => OdsFormat::class, 'xlsx' => XlsxFormat::class] as $ext => $class) {
	echo "--- $ext ---\n";
	$bytes = attempt("export $ext", static fn () => $class::export($book));
	$back = attempt("import $ext", static fn () => $class::import(new ZipReader($bytes)));
	$c = $back['sheets'][0]['cells'] ?? [];
	check('the merges come back', ($back['sheets'][0]['merges'] ?? []) === ['A1:B2', 'D1:E1'], json_encode($back['sheets'][0]['merges'] ?? null));
	check('what they cover comes back: a number, a formula, a date, a text', [$c['B1']['v'] ?? null, $c['A2']['f'] ?? null, $c['B2']['v'] ?? null, $c['B2']['fmt'] ?? null, $c['E1']['v'] ?? null] == [20, '=B1*2', 43832, 'yyyy/mm/dd', 'under'], json_encode([$c['B1'] ?? null, $c['A2'] ?? null, $c['B2'] ?? null, $c['E1'] ?? null]));
	if (!sofficeAvailable()) {
		echo "SKIP  LibreOffice is not here\n";
		continue;
	}
	$tmp = sys_get_temp_dir() . '/calcbase-trust-' . getmypid() . '.' . $ext;
	file_put_contents($tmp, $bytes);
	$rows = loSheets($tmp, false)['S'] ?? [];
	unlink($tmp);
	foreach ($want as $ref => $value) {
		$got = $rows[(int)substr($ref, 1) - 1][0] ?? '';
		check("LibreOffice works out $ref {$book['sheets'][0]['cells'][$ref]['f']} as $value", $got === $value, $got);
	}
}

echo "--- formulas ---\n";
foreach ([
	'of:=SUM([.A:.A])' => '=SUM(A:A)', 'of:=SUM([.$4:.$5])' => '=SUM($4:$5)', 'of:=SUM([$S2.A:.B])' => '=SUM($S2.A:B)', "of:=SUM([\$'売上 表'.\$A:.\$B])" => "=SUM(\$'売上 表'.\$A:\$B)",
] as $in => $out) {
	check("$in → $out", F::fromOds($in) === $out, F::fromOds($in));
}
foreach ([
	"SUM('S 1:S 3'!A1:B2)" => "=SUM('S 1'!A1:'S 3'!B2)", 'SUM(Jan:Mar!$B$4)' => "=SUM('Jan'!\$B\$4:'Mar'!\$B\$4)", 'SUM(Jan:Mar!A:A)' => "=SUM('Jan'!A\$1:'Mar'!A\$1048576)",
] as $in => $out) {
	check("$in → $out", F::fromXlsx($in) === $out, F::fromXlsx($in));
	check('… and back', F::fromXlsx(F::toXlsx($out)) === $out, F::toXlsx($out));
}
foreach (['=売上.A1*2' => ["of:=['売上'.A1]*2", "'売上'!A1*2"], '=SUM(S2!A:B)' => ['of:=SUM([$S2.A1:.B1048576])', "SUM('S2'!A:B)"], '=税込+売上高*A1' => ['of:=税込+売上高*[.A1]', '税込+売上高*A1']] as $in => [$ods, $xlsx]) {
	check("$in → $ods", F::toOds($in) === $ods, F::toOds($in));
	check("$in → $xlsx", F::toXlsx($in) === $xlsx, F::toXlsx($in));
}

echo "--- a book's own file read by the server ---\n";
$html = '<html><body><section class="cb-sheet" data-name="S"><table><tbody><tr><td colspan="2" data-t="n" data-v="1" data-under="' . htmlspecialchars(json_encode([['r' => 0, 'c' => 1, 't' => 'n', 'v' => 5], ['r' => 0, 'c' => 7, 't' => 'n', 'v' => 9]])) . '">1</td><td data-t="n" data-v="6" data-f="=A1+B1">6</td></tr></tbody></table></section></body></html>';
$c = HtmlTables::fromHtml($html)[0]['cells'] ?? [];
check('the covered cell is there, and nothing outside the merge', ($c['B1']['v'] ?? null) === 5 && ($c['C1']['f'] ?? '') === '=A1+B1' && count($c) === 3, json_encode($c));
finish();
