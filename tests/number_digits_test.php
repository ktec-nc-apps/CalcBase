<?php
/**
 * A number written to a file is the number that was in the cell. Until 0.1.4 it
 * was written with 15 digits, or with 20 decimals where that needed an exponent:
 * 1/3 lost its last digits, 0.1 + 0.2 became 0.3 and 6.62607015E-34 became 0.
 *
 * Run: php tests/number_digits_test.php
 */
declare(strict_types=1);
require __DIR__ . '/boot.php';

use OCA\CalcBase\Service\Cells;
use OCA\CalcBase\Service\Model;
use OCA\CalcBase\Service\OdsFormat;
use OCA\CalcBase\Service\XlsxFormat;
use OCA\CalcBase\Service\ZipReader;

echo "--- the digits ---\n";
foreach ([
	[0.1, '0.1'], [1 / 3, '0.3333333333333333'], [0.1 + 0.2, '0.30000000000000004'], [-2.5, '-2.5'], [1.5e-7, '0.00000015'], [123456.789, '123456.789'],
	[1234567890123456.0, '1234567890123456'], [1e20, '100000000000000000000'], [6.62607015E-34, '6.62607015E-34'], [1.7976931348623157E308, '1.7976931348623157E308'], [-0.0, '0'], [100, '100'],
] as [$v, $want]) {
	check($want, Cells::number($v) === $want, Cells::number($v));
}
check('to read, 0.1 + 0.2 is 0.3', Cells::shownNumber(0.1 + 0.2) === '0.3', Cells::shownNumber(0.1 + 0.2));

echo "--- every number reads back as itself ---\n";
mt_srand(20261223);
$bad = [];
$values = [];
for ($i = 0; $i < 100000; $i++) {
	do {
		$v = unpack('d', pack('V2', mt_rand(0, 0xffffffff), mt_rand(0, 0xffffffff)))[1];
	} while (!is_finite($v));
	foreach ([$v, (float)(mt_rand(1, 100000) / mt_rand(1, 100000))] as $x) {
		if ((float)Cells::number($x) !== $x) {
			$bad[] = var_export($x, true);
		} elseif (count($values) < 500) {
			$values[] = $x;
		}
	}
}
check('200,000 random numbers', $bad === [], implode(' ', array_slice($bad, 0, 5)));

$cells = [];
foreach ($values as $i => $x) {
	$cells['A' . ($i + 1)] = ['v' => $x, 't' => 'n'];
}
$book = Model::clean(['sheets' => [['name' => 'S', 'cells' => $cells]], 'active' => 0]);
foreach (['ODS' => [OdsFormat::class, OdsFormat::export($book)], 'XLSX' => [XlsxFormat::class, XlsxFormat::export($book)]] as $name => [$class, $bytes]) {
	$again = $class::import(new ZipReader($bytes))['sheets'][0]['cells'];
	$lost = 0;
	foreach ($values as $i => $x) {
		$lost += (float)($again['A' . ($i + 1)]['v'] ?? NAN) === $x ? 0 : 1;
	}
	check("500 of them through $name", $lost === 0, "$lost changed");
}

finish();
