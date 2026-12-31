<?php

declare(strict_types=1);

namespace OCA\CalcBase\Service;

/**
 * The model written as an .xlsx package (see XlsxFormat): the parts Excel and
 * LibreOffice need and no more -- content types, relationships, the workbook,
 * one worksheet per sheet, shared strings and a style sheet made of the unique
 * (format, style) pairs the cells use. Formulas go in as Excel writes them
 * (Sheet2!A1, commas) with their last value beside them.
 */
final class XlsxWriter {
	/** @var list<string> */
	private array $strings = [];
	/** @var array<string, int> */
	private array $stringIndex = [];
	/** @var array<string, int> json(fmt, s) => cellXfs index */
	private array $xfs = ['' => 0];
	/** @var list<string> xf xml */
	private array $xfXml = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
	/** @var array<string, int> */
	private array $fonts = [];
	/**
	 * The default font, as Calc writes its own XLSX files: Arial 10. Column widths
	 * are counted in its digit, which is the same in Excel and in every
	 * LibreOffice (Arial, or Liberation Sans drawn in its place).
	 */
	private array $fontXml = ['<font><sz val="' . XlsxFormat::WRITE_SIZE . '"/><name val="' . XlsxFormat::WRITE_FONT . '"/><family val="2"/></font>'];
	/** @var array<string, int> */
	private array $fills = [];
	private array $fillXml = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
	/** @var array<string, int> */
	private array $borders = [];
	private array $borderXml = ['<border><left/><right/><top/><bottom/><diagonal/></border>'];
	/** @var array<string, int> code => numFmtId */
	private array $numFmts = [];

	/** Whether a formula spills (the book then carries xl/metadata.xml). */
	private bool $dynamic = false;

	/** Excel takes this many hyperlinks on a sheet and repairs a file that has more. */
	private const MAX_LINKS = 65530;
	/** @var array<int, list<array{0: string, 1: string, 2: bool}>> sheet number => its relationships: kind, target, outside the file; rId1 is the first */
	private array $sheetRels = [];
	/** @var array<int, array{0: string, 1: string}> sheet number => its comments part and the drawing of their boxes */
	private array $comments = [];
	private int $shapeBlock = 1;
	/** @var array<string, int> json(sheet number, relationship) => its place, from 1 */
	private array $relIndex = [];

	public function __construct(private array $model) {
	}

	public function bytes(): string {
		$names = $this->sheetNames();
		$sheets = [];
		foreach ($this->model['sheets'] as $i => $sheet) {
			$sheets[] = $this->worksheet($sheet, $i === $this->model['active'], $i + 1);
		}
		$parts = [
			'[Content_Types].xml' => $this->contentTypes(count($sheets), $this->dynamic, array_keys($this->comments)),
			'_rels/.rels' => '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' . "\n"
				. '<Relationships xmlns="' . XlsxFormat::NS_PKG_REL . '">'
				. '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
				. '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>'
				. '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>'
				. '</Relationships>',
			'docProps/app.xml' => '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' . "\n"
				. '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>CalcBase/0.0.1</Application></Properties>',
			'docProps/core.xml' => '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' . "\n"
				. '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">'
				. '<dcterms:created xsi:type="dcterms:W3CDTF">' . gmdate('Y-m-d\TH:i:s\Z') . '</dcterms:created></cp:coreProperties>',
			'xl/workbook.xml' => $this->workbook($names),
			'xl/_rels/workbook.xml.rels' => $this->workbookRels(count($sheets), $this->dynamic),
			'xl/styles.xml' => $this->styles(),
			'xl/sharedStrings.xml' => $this->sharedStrings(),
		];
		if ($this->dynamic) {
			$parts['xl/metadata.xml'] = self::DYNAMIC_METADATA;
		}
		foreach ($sheets as $i => $xml) {
			$parts['xl/worksheets/sheet' . ($i + 1) . '.xml'] = $xml;
		}
		foreach ($this->comments as $n => [$comments, $boxes]) {
			$parts['xl/comments' . $n . '.xml'] = $comments;
			$parts['xl/drawings/vmlDrawing' . $n . '.vml'] = $boxes;
		}
		foreach ($this->sheetRels as $n => $rels) {
			$xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' . "\n" . '<Relationships xmlns="' . XlsxFormat::NS_PKG_REL . '">';
			foreach ($rels as $k => [$kind, $target, $outside]) {
				$xml .= '<Relationship Id="rId' . ($k + 1) . '" Type="' . XlsxFormat::NS_REL . '/' . $kind . '" Target="' . self::esc($target) . '"' . ($outside ? ' TargetMode="External"' : '') . '/>';
			}
			$parts['xl/worksheets/_rels/sheet' . $n . '.xml.rels'] = $xml . '</Relationships>';
		}
		return ZipWriter::build($parts);
	}

	/** Sheet names as Excel allows them: no []:*?/\, 31 characters, each one different. */
	private function sheetNames(): array {
		$out = [];
		$seen = [];
		foreach ($this->model['sheets'] as $i => $sheet) {
			$name = trim(preg_replace('/[\[\]:*?\/\\\\]/u', '_', $sheet['name']) ?? '', "' ");
			$name = mb_substr($name === '' ? 'Sheet' . ($i + 1) : $name, 0, 31);
			$base = $name;
			for ($k = 2; isset($seen[mb_strtolower($name)]); $k++) {
				$name = mb_substr($base, 0, 31 - strlen(' (' . $k . ')')) . ' (' . $k . ')';
			}
			$seen[mb_strtolower($name)] = true;
			$out[] = $name;
		}
		return $out;
	}

	/**
	 * Excel 365's cell metadata for a dynamic array formula (cm="1" on its cell): the one
	 * XLDAPR type with fDynamic, as Excel writes it. Without it Excel reads <f t="array">
	 * as an old Ctrl+Shift+Enter array formula of a fixed size.
	 */
	private const DYNAMIC_METADATA = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' . "\n"
		. '<metadata xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:xda="http://schemas.microsoft.com/office/spreadsheetml/2017/dynamicarray">'
		. '<metadataTypes count="1"><metadataType name="XLDAPR" minSupportedVersion="120000" copy="1" pasteAll="1" pasteValues="1" merge="1" splitFirst="1" rowColShift="1" clearFormats="1" clearComments="1" assign="1" coerce="1" cellMeta="1"/></metadataTypes>'
		. '<futureMetadata name="XLDAPR" count="1"><bk><extLst><ext uri="{bdbb8cdc-fa1e-496e-a857-3c3f30c029c3}"><xda:dynamicArrayProperties fDynamic="1" fCollapsed="0"/></ext></extLst></bk></futureMetadata>'
		. '<cellMetadata count="1"><bk><rc t="1" v="0"/></bk></cellMetadata>'
		. '</metadata>';

	private function contentTypes(int $n, bool $dynamic = false, array $comments = []): string {
		$out = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' . "\n"
			. '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
			. '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
			. '<Default Extension="xml" ContentType="application/xml"/>'
			. ($comments === [] ? '' : '<Default Extension="vml" ContentType="application/vnd.openxmlformats-officedocument.vmlDrawing"/>')
			. '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
			. '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
			. '<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>'
			. '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>'
			. '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>';
		for ($i = 1; $i <= $n; $i++) {
			$out .= '<Override PartName="/xl/worksheets/sheet' . $i . '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
		}
		foreach ($comments as $i) {
			$out .= '<Override PartName="/xl/comments' . $i . '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.comments+xml"/>';
		}
		if ($dynamic) {
			$out .= '<Override PartName="/xl/metadata.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheetMetadata+xml"/>';
		}
		return $out . '</Types>';
	}

	private function workbook(array $names): string {
		$out = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' . "\n"
			. '<workbook xmlns="' . XlsxFormat::NS_MAIN . '" xmlns:r="' . XlsxFormat::NS_REL . '">'
			. '<workbookPr date1904="false"/>'
			. '<bookViews><workbookView activeTab="' . $this->model['active'] . '"/></bookViews><sheets>';
		foreach ($names as $i => $name) {
			$out .= '<sheet name="' . self::esc($name) . '" sheetId="' . ($i + 1) . '" r:id="rId' . ($i + 1) . '"/>';
		}
		$out .= '</sheets>';
		// the defined names, as Calc writes them (<definedName>; a sheet's own with its localSheetId)
		$defined = '';
		foreach ($this->model['names'] ?? [] as $name => $def) {
			$defined .= '<definedName name="' . self::esc((string)$name) . '">' . self::esc(FormulaSyntax::toXlsx('=' . $def)) . '</definedName>';
		}
		foreach ($this->model['sheets'] as $i => $sheet) {
			foreach ($sheet['names'] ?? [] as $name => $def) {
				$defined .= '<definedName localSheetId="' . $i . '" name="' . self::esc((string)$name) . '">' . self::esc(FormulaSyntax::toXlsx('=' . $def)) . '</definedName>';
			}
		}
		if ($defined !== '') {
			$out .= '<definedNames>' . $defined . '</definedNames>';
		}
		return $out . '<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>';
	}

	private function workbookRels(int $n, bool $dynamic = false): string {
		$out = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' . "\n" . '<Relationships xmlns="' . XlsxFormat::NS_PKG_REL . '">';
		for ($i = 1; $i <= $n; $i++) {
			$out .= '<Relationship Id="rId' . $i . '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' . $i . '.xml"/>';
		}
		$out .= '<Relationship Id="rId' . ($n + 1) . '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>';
		$out .= '<Relationship Id="rId' . ($n + 2) . '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>';
		if ($dynamic) {
			$out .= '<Relationship Id="rId' . ($n + 3) . '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sheetMetadata" Target="metadata.xml"/>';
		}
		return $out . '</Relationships>';
	}

	// ---- one worksheet ----

	/** A relationship of a sheet, one for each target however often it is used; answers its rId. */
	private function sheetRel(int $n, string $kind, string $target, bool $outside): string {
		$one = [$kind, $target, $outside];
		$key = json_encode([$n, $one]);
		if (!isset($this->relIndex[$key])) {
			$this->sheetRels[$n][] = $one;
			$this->relIndex[$key] = count($this->sheetRels[$n]);
		}
		return 'rId' . $this->relIndex[$key];
	}

	/** An address as a relationship may name it: the characters no address may have are escaped after its host (Excel refuses a file with others). */
	private static function uri(string $url): string {
		preg_match('#^[a-z]+:(?://[^/?\#]*)?#i', $url, $host);
		return $host[0] . preg_replace_callback('/%(?![0-9A-Fa-f]{2})|[\[\]\\\\^`{}|]/', static fn (array $m): string => rawurlencode($m[0]), substr($url, strlen($host[0])));
	}

	/** The hyperlinks of a sheet's cells (<hyperlinks>), their targets in the sheet's relationships. */
	private function hyperlinks(array $sheet, int $n): string {
		$out = '';
		$left = self::MAX_LINKS;
		foreach ($sheet['cells'] as $ref => $cell) {
			if (isset($cell['link']) && $left-- > 0) {
				$out .= '<hyperlink ref="' . $ref . '" r:id="' . $this->sheetRel($n, 'hyperlink', self::uri($cell['link']), true) . '"/>';
			}
		}
		return $out === '' ? '' : '<hyperlinks>' . $out . '</hyperlinks>';
	}

	private function worksheet(array $sheet, bool $active, int $number): string {
		[$rows, $cols] = Cells::extent($sheet['cells'], $sheet['merges']);
		$out = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' . "\n"
			. '<worksheet xmlns="' . XlsxFormat::NS_MAIN . '" xmlns:r="' . XlsxFormat::NS_REL . '">'
			. '<dimension ref="' . ($rows === 0 ? 'A1' : Cells::rangeName(0, 0, $rows - 1, $cols - 1)) . '"/>'
			. '<sheetViews><sheetView workbookViewId="0"' . ($active ? ' tabSelected="1"' : '') . (($sheet['grid'] ?? true) ? '' : ' showGridLines="0"');
		if (isset($sheet['freeze'])) {
			[$fr, $fc] = Cells::parseRef($sheet['freeze']);
			$out .= '><pane' . ($fc > 0 ? ' xSplit="' . $fc . '"' : '') . ($fr > 0 ? ' ySplit="' . $fr . '"' : '')
				. ' topLeftCell="' . $sheet['freeze'] . '" activePane="' . ($fr > 0 && $fc > 0 ? 'bottomRight' : ($fr > 0 ? 'bottomLeft' : 'topRight')) . '" state="frozen"/></sheetView>';
		} else {
			$out .= '/>';
		}
		// A column with no width of its own is as wide as the screen shows it.
		$out .= '</sheetViews><sheetFormatPr defaultColWidth="' . Cells::number(round(XlsxFormat::charsOfPx(Model::DEFAULT_COL_PX), 4)) . '" defaultRowHeight="18" customHeight="1"/>';
		$list = [];
		foreach ($sheet['cols'] as $col => $px) {
			$list[Cells::colIndex((string)$col) + 1] = $px;
		}
		$gone = [];
		foreach ($sheet['hidden']['cols'] ?? [] as $col) {
			$gone[Cells::colIndex($col) + 1] = true;
		}
		$list += array_fill_keys(array_keys($gone), Model::DEFAULT_COL_PX);
		if ($list !== []) {
			$out .= '<cols>';
			ksort($list);
			foreach ($list as $n => $px) {
				$out .= '<col min="' . $n . '" max="' . $n . '" width="' . Cells::number(round(XlsxFormat::charsOfPx((float)$px), 4)) . '"' . (isset($gone[$n]) ? ' hidden="1"' : '') . ' customWidth="1"/>';
			}
			$out .= '</cols>';
		}
		$away = array_fill_keys($sheet['hidden']['rows'] ?? [], true);
		$out .= '<sheetData>';
		for ($r = 0; $r < $rows; $r++) {
			$cells = '';
			for ($c = 0; $c < $cols; $c++) {
				$ref = Cells::ref($r, $c);
				$cell = $sheet['cells'][$ref] ?? null;
				if ($cell === null) {
					continue;
				}
				$cells .= $this->cell($cell, $ref);
			}
			$look = self::rowLook($sheet['rows'][(string)($r + 1)] ?? null, isset($away[$r + 1]));
			if ($cells === '' && $look === '') {
				continue;
			}
			$out .= '<row r="' . ($r + 1) . '"' . $look . '>' . $cells . '</row>';
		}
		// heights set by hand, and rows not shown, below the last row with something in it
		foreach (array_keys(Cells::beyond($sheet['rows'] + $away, $rows)) as $r) {
			$out .= '<row r="' . ($r + 1) . '"' . self::rowLook($sheet['rows'][(string)($r + 1)] ?? null, isset($away[$r + 1])) . '/>';
		}
		$out .= '</sheetData>';
		if ($sheet['merges'] !== []) {
			$out .= '<mergeCells count="' . count($sheet['merges']) . '">';
			foreach ($sheet['merges'] as $m) {
				$out .= '<mergeCell ref="' . $m . '"/>';
			}
			$out .= '</mergeCells>';
		}
		$out .= $this->hyperlinks($sheet, $number);
		return $out . '<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>' . $this->notes($sheet, $number) . '</worksheet>';
	}

	/**
	 * The comments of a sheet's cells: their part, the drawing with a box for each (Excel
	 * shows no comment without one, and keeps it hidden until the cell is pointed at), and
	 * the sheet's word of that drawing. '' without comments.
	 */
	private function notes(array $sheet, int $number): string {
		$list = '';
		$boxes = '';
		$k = 0;
		foreach ($sheet['cells'] as $ref => $cell) {
			if (!isset($cell['note'])) {
				continue;
			}
			[$r, $c] = Cells::parseRef((string)$ref);
			$k++;
			$list .= '<comment ref="' . $ref . '" authorId="0"><text><r><rPr><sz val="9"/><color indexed="81"/><rFont val="Tahoma"/><family val="2"/></rPr><t xml:space="preserve">' . self::esc($cell['note']) . '</t></r></text></comment>';
			// the box: from the next column to two further on (before the cell at the right edge), four rows high
			$left = $c + 3 < Cells::MAX_COLS ? $c + 1 : $c - 3;
			$top = min(max(0, $r - 1), Cells::MAX_ROWS - 5);
			$boxes .= '<v:shape id="_x0000_s' . (1024 * $this->shapeBlock + $k) . '" type="#_x0000_t202" style="position:absolute;margin-left:60pt;margin-top:2pt;width:108pt;height:60pt;z-index:' . $k . ';visibility:hidden" fillcolor="#ffffe1" o:insetmode="auto">'
				. '<v:fill color2="#ffffe1"/><v:shadow on="t" color="black" obscured="t"/><v:path o:connecttype="none"/><v:textbox style="mso-direction-alt:auto"><div style="text-align:left"></div></v:textbox>'
				. '<x:ClientData ObjectType="Note"><x:MoveWithCells/><x:SizeWithCells/><x:Anchor>' . $left . ', 15, ' . $top . ', 2, ' . ($left + 2) . ', 15, ' . ($top + 4) . ', 4</x:Anchor><x:AutoFill>False</x:AutoFill><x:Row>' . $r . '</x:Row><x:Column>' . $c . '</x:Column></x:ClientData></v:shape>';
		}
		if ($k === 0) {
			return '';
		}
		// the shapes are numbered in blocks of 1,024, no block on two sheets
		$last = $this->shapeBlock + intdiv($k, 1024);
		$ids = implode(',', range($this->shapeBlock, $last));
		$this->shapeBlock = $last + 1;
		$this->comments[$number] = [
			'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' . "\n" . '<comments xmlns="' . XlsxFormat::NS_MAIN . '"><authors><author></author></authors><commentList>' . $list . '</commentList></comments>',
			'<xml xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><o:shapelayout v:ext="edit"><o:idmap v:ext="edit" data="' . $ids . '"/></o:shapelayout>'
				. '<v:shapetype id="_x0000_t202" coordsize="21600,21600" o:spt="202" path="m,l,21600r21600,l21600,xe"><v:stroke joinstyle="miter"/><v:path gradientshapeok="t" o:connecttype="rect"/></v:shapetype>' . $boxes . '</xml>',
		];
		$this->sheetRel($number, 'comments', '../comments' . $number . '.xml', false);
		return '<legacyDrawing r:id="' . $this->sheetRel($number, 'vmlDrawing', '../drawings/vmlDrawing' . $number . '.vml', false) . '"/>';
	}

	/** The attributes of a row with a height of its own (pixels), or one that is not shown. */
	private static function rowLook(?int $height, bool $hidden): string {
		return ($height === null ? '' : ' ht="' . Cells::number(round($height * 72 / 96, 2)) . '" customHeight="1"') . ($hidden ? ' hidden="1"' : '');
	}

	private function cell(array $cell, string $ref): string {
		$s = $this->xf($cell);
		$attrs = ' r="' . $ref . '"' . ($s > 0 ? ' s="' . $s . '"' : '');
		$t = $cell['t'] ?? null;
		$v = $cell['v'] ?? null;
		$f = '';
		if (isset($cell['f'])) {
			// an array formula says the range it fills (<f t="array" ref="C63:C63">)
			$box = isset($cell['a']) ? Cells::parseRange($cell['a']) : null;
			// a formula that spills: Excel 365's dynamic array, marked with cell metadata (xl/metadata.xml)
			if ($box !== null && !empty($cell['sp'])) {
				$attrs .= ' cm="1"';
				$this->dynamic = true;
			}
			$f = ($box !== null ? '<f t="array" ref="' . Cells::rangeName(...$box) . '">' : '<f>') . self::esc(FormulaSyntax::toXlsx($cell['f'])) . '</f>';
		}
		if ($t === 'n' && is_numeric($v)) {
			return '<c' . $attrs . '>' . $f . '<v>' . Cells::number((float)$v) . '</v></c>';
		}
		if ($t === 'b') {
			return '<c' . $attrs . ' t="b">' . $f . '<v>' . ($v ? 1 : 0) . '</v></c>';
		}
		if ($t === 'e') {
			return '<c' . $attrs . ' t="e">' . $f . '<v>' . self::esc((string)$v) . '</v></c>';
		}
		if ($t === 's' && is_string($v)) {
			if ($f !== '') {
				return '<c' . $attrs . ' t="str">' . $f . '<v>' . self::esc($v) . '</v></c>';
			}
			return '<c' . $attrs . ' t="s"><v>' . $this->string($v) . '</v></c>';
		}
		return '<c' . $attrs . '>' . $f . '</c>';
	}

	private function string(string $s): int {
		if (!isset($this->stringIndex[$s])) {
			$this->stringIndex[$s] = count($this->strings);
			$this->strings[] = $s;
		}
		return $this->stringIndex[$s];
	}

	private function sharedStrings(): string {
		$out = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' . "\n"
			. '<sst xmlns="' . XlsxFormat::NS_MAIN . '" count="' . count($this->strings) . '" uniqueCount="' . count($this->strings) . '">';
		foreach ($this->strings as $s) {
			$out .= '<si><t xml:space="preserve">' . self::esc(str_replace("\r\n", "\n", $s)) . '</t></si>';
		}
		return $out . '</sst>';
	}

	// ---- styles ----

	private function xf(array $cell): int {
		$s = $cell['s'] ?? [];
		$fmt = $cell['fmt'] ?? '';
		if ($s === [] && $fmt === '') {
			return 0;
		}
		$key = json_encode([$s, $fmt]);
		if (isset($this->xfs[$key])) {
			return $this->xfs[$key];
		}
		$numFmtId = 0;
		if ($fmt !== '') {
			$numFmtId = NumberFormats::xlsxBuiltinId($fmt) ?? $this->numFmt(NumberFormats::toXlsxCode($fmt));
		}
		$fontId = $this->font($s);
		$fillId = isset($s['bg']) ? $this->fill($s['bg']) : 0;
		$borderId = $this->border($s);
		$align = '';
		if (isset($s['ha'])) {
			$align .= ' horizontal="' . $s['ha'] . '"';
		}
		if (isset($s['va'])) {
			$align .= ' vertical="' . ($s['va'] === 'middle' ? 'center' : $s['va']) . '"';
		}
		if (!empty($s['wrap'])) {
			$align .= ' wrapText="1"';
		}
		$xml = '<xf numFmtId="' . $numFmtId . '" fontId="' . $fontId . '" fillId="' . $fillId . '" borderId="' . $borderId . '" xfId="0"'
			. ($numFmtId > 0 ? ' applyNumberFormat="1"' : '') . ($fontId > 0 ? ' applyFont="1"' : '') . ($fillId > 0 ? ' applyFill="1"' : '')
			. ($borderId > 0 ? ' applyBorder="1"' : '') . ($align !== '' ? ' applyAlignment="1"><alignment' . $align . '/></xf>' : '/>');
		$this->xfs[$key] = count($this->xfXml);
		$this->xfXml[] = $xml;
		return $this->xfs[$key];
	}

	private function numFmt(string $code): int {
		if (!isset($this->numFmts[$code])) {
			$this->numFmts[$code] = 164 + count($this->numFmts);
		}
		return $this->numFmts[$code];
	}

	private function font(array $s): int {
		$keys = array_intersect_key($s, array_flip(['b', 'i', 'u', 'strike', 'color', 'font', 'size']));
		if ($keys === []) {
			return 0;
		}
		$key = json_encode($keys);
		if (!isset($this->fonts[$key])) {
			$xml = '<font>' . (!empty($s['b']) ? '<b/>' : '') . (!empty($s['i']) ? '<i/>' : '') . (!empty($s['u']) ? '<u/>' : '') . (!empty($s['strike']) ? '<strike/>' : '')
				. '<sz val="' . Cells::number($s['size'] ?? XlsxFormat::WRITE_SIZE) . '"/>'
				. (isset($s['color']) ? '<color rgb="FF' . strtoupper(substr($s['color'], 1)) . '"/>' : '')
				. '<name val="' . self::esc($s['font'] ?? XlsxFormat::WRITE_FONT) . '"/><family val="2"/></font>';
			$this->fonts[$key] = count($this->fontXml);
			$this->fontXml[] = $xml;
		}
		return $this->fonts[$key];
	}

	private function fill(string $bg): int {
		if (!isset($this->fills[$bg])) {
			$this->fills[$bg] = count($this->fillXml);
			$this->fillXml[] = '<fill><patternFill patternType="solid"><fgColor rgb="FF' . strtoupper(substr($bg, 1)) . '"/><bgColor indexed="64"/></patternFill></fill>';
		}
		return $this->fills[$bg];
	}

	private function border(array $s): int {
		$sides = array_intersect_key($s, array_flip(['bl', 'br', 'bt', 'bb']));
		if ($sides === []) {
			return 0;
		}
		$key = json_encode($sides);
		if (!isset($this->borders[$key])) {
			$xml = '<border>';
			foreach (['bl' => 'left', 'br' => 'right', 'bt' => 'top', 'bb' => 'bottom'] as $k => $side) {
				$parts = isset($s[$k]) ? Model::borderParts($s[$k]) : null;
				if ($parts === null) {
					$xml .= '<' . $side . '/>';
					continue;
				}
				[$w, $style, $colour] = $parts;
				$name = match ($style) {
					'dashed' => $w >= 2 ? 'mediumDashed' : 'dashed',
					'dotted' => 'dotted',
					'double' => 'double',
					default => $w >= 3 ? 'thick' : ($w === 2 ? 'medium' : 'thin'),
				};
				$xml .= '<' . $side . ' style="' . $name . '"><color rgb="FF' . strtoupper(substr($colour, 1)) . '"/></' . $side . '>';
			}
			$this->borders[$key] = count($this->borderXml);
			$this->borderXml[] = $xml . '<diagonal/></border>';
		}
		return $this->borders[$key];
	}

	private function styles(): string {
		$out = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' . "\n" . '<styleSheet xmlns="' . XlsxFormat::NS_MAIN . '">';
		if ($this->numFmts !== []) {
			$out .= '<numFmts count="' . count($this->numFmts) . '">';
			foreach ($this->numFmts as $code => $id) {
				$out .= '<numFmt numFmtId="' . $id . '" formatCode="' . self::esc($code) . '"/>';
			}
			$out .= '</numFmts>';
		}
		$out .= '<fonts count="' . count($this->fontXml) . '">' . implode('', $this->fontXml) . '</fonts>';
		$out .= '<fills count="' . count($this->fillXml) . '">' . implode('', $this->fillXml) . '</fills>';
		$out .= '<borders count="' . count($this->borderXml) . '">' . implode('', $this->borderXml) . '</borders>';
		$out .= '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>';
		$out .= '<cellXfs count="' . count($this->xfXml) . '">' . implode('', $this->xfXml) . '</cellXfs>';
		$out .= '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>';
		return $out . '</styleSheet>';
	}

	public static function esc(string $s): string {
		// XML 1.0 has no way to hold most control characters, not even as a
		// reference: one of them makes the whole part unreadable. A vertical tab
		// or form feed (a line break pasted from a slide) becomes a space, the
		// others are left out.
		$s = htmlspecialchars($s, ENT_XML1 | ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
		$s = str_replace(["\x0B", "\x0C"], ' ', $s);
		return preg_replace('/[^\x{9}\x{A}\x{D}\x{20}-\x{D7FF}\x{E000}-\x{FFFD}\x{10000}-\x{10FFFF}]/u', '', $s) ?? $s;
	}
}
