<?php
/**
 * Dates in other calendars (issue #3): the calendar is part of the format, and
 * was lost on the way in from ODS and XLSX, so a Hebrew date showed as a western
 * one. fixtures/lo_calendars.ods and .xlsx were saved by LibreOffice 24.2 from
 * one sheet; the codes below are what has to be kept of them.
 *
 * Run: php tests/calendar_formats_test.php
 */
declare(strict_types=1);
require __DIR__ . '/boot.php';

use OCA\CalcBase\Service\NumberFormats;
use OCA\CalcBase\Service\OdsFormat;
use OCA\CalcBase\Service\XlsxFormat;
use OCA\CalcBase\Service\ZipReader;

$codes = static function (array $book): array {
	$out = [];
	for ($r = 1; $r <= 13; $r++) {
		$out[] = $book['sheets'][0]['cells']["A$r"]['fmt'] ?? '';
	}
	return $out;
};
$read = static fn (string $class, string $bytes): array => $class::import(new ZipReader($bytes));
$fixture = static fn (string $name): string => (string)file_get_contents(__DIR__ . '/fixtures/' . $name);

$fromOds = [
	'[$-409][~jewish]d mmmm yyyy', '[$-409][~jewish]d mmmm yyyy', '[$-40D][~jewish]d mmmm yyyy', '[$-409][~jewish]d mmmm yyyy',
	'[$-401][~hijri]d mmmm yyyy', '[$-401][~hijri]d mmmm yyyy', '[$-41E][~buddhist]d mmmm yyyy', '[$-41E][~buddhist]d mmmm yyyy',
	'[$-404][~ROC]ggge/mm/dd', '[$-404][~ROC]ggge/mm/dd', '[$-404][~ROC]e/m/d', '[$-412][~dangi]yyyy-mm-dd', '[$-412][~hanja]yyyy-mm-dd',
];
// XLSX has a byte for the calendar; LibreOffice writes none for dangi and hanja
$fromXlsx = [
	'[$-1080409]d mmmm yyyy', '[$-1080409]d mmmm yyyy', '[$-108040D]d mmmm yyyy', '[$-1080409]d mmmm yyyy',
	'[$-1060401]d mmmm yyyy', '[$-1060401]d mmmm yyyy', '[$-107041E]d mmmm yyyy', '[$-107041E]d mmmm yyyy',
	'[$-404]ggge/mm/dd', '[$-404]ggge/mm/dd', '[$-404]e/m/d', 'yyyy-mm-dd', 'yyyy-mm-dd',
];

echo "--- read from LibreOffice's files ---\n";
$ods = attempt('ods', static fn () => $read(OdsFormat::class, $fixture('lo_calendars.ods')));
$xlsx = attempt('xlsx', static fn () => $read(XlsxFormat::class, $fixture('lo_calendars.xlsx')));
foreach (['ods' => [$ods, $fromOds], 'xlsx' => [$xlsx, $fromXlsx]] as $ext => [$book, $want]) {
	$got = $codes($book ?? ['sheets' => [['cells' => []]]]);
	foreach ($want as $i => $code) {
		check("$ext A" . ($i + 1) . " keeps $code", $got[$i] === $code, $got[$i]);
	}
}

echo "--- written and read again ---\n";
foreach (['ods' => [OdsFormat::class, $ods, $fromOds], 'xlsx' => [XlsxFormat::class, $xlsx, $fromXlsx]] as $ext => [$class, $book, $want]) {
	$again = attempt("$ext again", static fn () => $codes($read($class, $class::export($book))));
	check("$ext written and read again keeps every code", $again === $want, json_encode($again, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
}

echo "--- codes into XLSX and ODS ---\n";
foreach ([
	'[$-409][~jewish]d mmmm yyyy' => '[$-1080409]d mmmm yyyy',
	'[~jewish]d mmmm yyyy' => '[$-1080409]d mmmm yyyy',
	'[$-40D][~jewish]d mmmm yyyy' => '[$-108040D]d mmmm yyyy',
	'[$-401][~hijri]d mmmm yyyy' => '[$-1060401]d mmmm yyyy',
	'[$-41E][~buddhist]d mmmm yyyy;@' => '[$-107041E]d mmmm yyyy;@',
	'[$-412][~dangi]yyyy-mm-dd' => '[$-1050412]yyyy-mm-dd',
	'[$-404][~ROC]yyyy/mm/dd' => '[$-404]ee/mm/dd',
	'[$-409][~gregorian]d mmm yy' => '[$-409]d mmm yy',
	'[~buddhist]yyyy' => 'yyyy',
	'yyyy"年"m"月"d"日"' => 'yyyy"年"m"月"d"日"',
] as $code => $want) {
	$got = attempt($code, static fn () => NumberFormats::toXlsxCode($code));
	check("XLSX $code → $want", $got === $want, (string)$got);
}
$xml = (string)NumberFormats::toOdsStyle('[$-1080409]d mmmm yyyy', 'N1');
check('ODS keeps the calendar and its locale', str_contains($xml, 'number:language="he"') === false && str_contains($xml, 'number:language="en" number:country="US"') && substr_count($xml, 'number:calendar="jewish"') === 3, $xml);
$xml = (string)NumberFormats::toOdsStyle('[$-404]rr', 'N2');
check('ODS writes a code of era letters alone as a date', str_contains($xml, '<number:era') && str_contains($xml, 'number:calendar="ROC"'), $xml);
foreach (['[$-409]d-mmm-yy' => 'd-mmm-yy', '[$¥-411]#,##0' => '¥#,##0', '[$-F800]dddd' => 'dddd', '[$-411]ggge"年"' => 'ggge"年"', '[$-1030411]ggge' => 'ggge', '[$-404]e/m/d' => '[$-404]e/m/d'] as $code => $want) {
	$got = NumberFormats::cleanXlsxCode($code);
	check("XLSX code read: $code → $want", $got === $want, $got);
}

finish();
