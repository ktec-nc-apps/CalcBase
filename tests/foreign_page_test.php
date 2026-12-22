<?php
/**
 * Regression tests for BookService: a web page that is not a CalcBase workbook
 * is opened read-only and never written over (only its first table is on the
 * screen), and renaming a book says whether the writer's version was current.
 *
 * Run: php tests/foreign_page_test.php
 */
declare(strict_types=1);
require __DIR__ . '/boot.php';

use OCA\CalcBase\Service\BookService;

const PAGE = "<!DOCTYPE html>\n<html><head><meta charset=\"utf-8\"><title>Report</title></head><body><h1>Report</h1><p>Text that only this file holds.</p><table><tr><td>1</td></tr></table></body></html>";

$disk = (object)['content' => PAGE, 'etag' => 'E0', 'name' => 'Report.html'];
$parent = stub(OCP\Files\Folder::class, ['getId' => static fn () => 1, 'getPath' => static fn () => '/u/files/CalcBase',
	'nodeExists' => static fn () => false, 'getNonExistingName' => static fn ($n) => $n]);
$node = static function () use ($disk, $parent) {
	$file = null;
	$file = stub(OCP\Files\File::class, [
		'getEtag' => static fn () => $disk->etag,
		'getContent' => static fn () => $disk->content,
		'putContent' => static function ($c) use ($disk) { $disk->content = $c; $disk->etag .= '+'; },
		'getSize' => static fn () => strlen($disk->content),
		'getName' => static fn () => $disk->name,
		'getId' => static fn () => 42,
		'getPath' => static fn () => '/u/files/CalcBase/' . $disk->name,
		'getParent' => static fn () => $parent,
		'getMTime' => static fn () => 0,
		'isUpdateable' => static fn () => true,
		'move' => static function ($to) use (&$file, $disk) { $disk->name = basename($to); return $file; },
	]);
	return $file;
};
$versions = new class extends OCA\CalcBase\Service\VersionService {
	public function __construct() {
	}
	public function keep(string $userId): int {
		return 0;
	}
	public function follow(OCP\Files\Node $folder, string $was, OCP\Files\File $file): void {
	}
};
$svc = build(BookService::class, [
	'rootFolder' => stub(OCP\Files\IRootFolder::class, ['getUserFolder' => static fn ($u) => stub(OCP\Files\Folder::class, ['getById' => static fn ($id) => [$node()]])]),
	'config' => stub(OCP\IConfig::class),
	'shares' => stub(OCP\Share\IManager::class),
	'users' => stub(OCP\IUserManager::class),
	'versions' => $versions,
	'locking' => stub(OCP\Lock\ILockingProvider::class),
]);

echo "--- a page CalcBase did not make ---\n";
$got = attempt('open', static fn () => $svc->get('u', 42));
check('it is shown read-only, and said to be another kind of page', !empty($got['readOnly']) && !empty($got['foreign']), json_encode([$got['readOnly'] ?? null, $got['foreign'] ?? null]));
$err = null;
try {
	$svc->save('u', 42, BookService::blankBook('Report'), 'E0');
} catch (\Throwable $e) {
	$err = $e;
}
check('saving over it is refused', $err instanceof \InvalidArgumentException, $err ? $err->getMessage() : 'written');
check('... and the file is as it was', $disk->content === PAGE);

echo "--- workbooks, and an empty file ---\n";
foreach (['a new book' => BookService::blankBook('A'), 'an empty file' => '', 'single quotes' => "<section data-name='S' class='x cb-sheet'></section>"] as $what => $content) {
	$disk->content = $content;
	$got = $svc->get('u', 42);
	check($what . ' can be edited', empty($got['readOnly']) && empty($got['foreign']));
	$saved = attempt('save', static fn () => $svc->save('u', 42, BookService::blankBook('B'), $disk->etag));
	check($what . ' is saved', is_array($saved) && str_contains($disk->content, '<title>B</title>'));
}

echo "--- renaming and versions ---\n";
$disk->etag = 'E5';
$r = attempt('rename', static fn () => $svc->rename('u', 42, 'Plan', 'E5'));
check('the writer whose version is current is told so', ($r['current'] ?? null) === true, json_encode($r));
$disk->etag = 'E6';   // somebody else saved
$r = attempt('rename', static fn () => $svc->rename('u', 42, 'Plan 2', 'E5'));
check('one whose version is behind is told it is not', ($r['current'] ?? null) === false, json_encode($r));

finish();
