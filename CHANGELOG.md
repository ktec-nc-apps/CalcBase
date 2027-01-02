# Changelog

All notable changes to CalcBase are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [0.1.12] — 2027-01-02

**Serious: some bond functions gave other results than Excel, by enough to matter. Please check figures you worked out with them.** (重大：債券の関数の一部が、Excel と違う答えを出していました。金額に影響する大きさの違いです。これらの関数で出した数字は、確認してください。)

### Added
- The list at the left can be shut on a wide screen, to leave more room for the sheet. It stays shut after a reload. (左の一覧を閉じて、表の領域を広げられるようになりました。閉じた状態は、開き直しても保たれます。)

### Fixed
- PRICE, YIELD, DURATION and MDURATION gave other results than Excel with day-count basis 2 (actual/360) and 3 (actual/365), and YIELD also in the last coupon period with basis 0. CalcBase had followed LibreOffice Calc; it now follows Excel. For example, PRICE(DATE(2015;7;5); DATE(2020;11;20); 0.133; 0.144; 100; 2; 2) gave 95.786, where Excel gives 95.937. (日数の数え方が 2（実日数／360）と 3（実日数／365）のとき、PRICE・YIELD・DURATION・MDURATION の答えが Excel と違っていました。YIELD は、数え方 0 の最後の利払期間でも違いました。LibreOffice Calc に合わせていたためで、Excel の答えに直しました。たとえば上の式は 95.786 を返していましたが、Excel の答えは 95.937 です。)
- ODDLPRICE and ODDLYIELD gave other results than Excel with basis 1, 2 and 3, and in some cases with basis 0. (ODDLPRICE・ODDLYIELD の答えが、数え方 1・2・3 のときと、0 の一部の場合に、Excel と違っていました。)
- ODDFPRICE and ODDFYIELD answered #VALUE! whatever they were given, as LibreOffice 24.2 does. They now work out the answer, as Excel does. (ODDFPRICE・ODDFYIELD は、LibreOffice 24.2 と同じく、何を指定しても #VALUE! でした。Excel と同じように計算するようにしました。)
- A file with GETPIVOTDATA formulas lost the values they showed: the cells became #NAME?. CalcBase has no pivot tables, so the values are now kept as values, and a message says how many. (GETPIVOTDATA の式があるファイルを取り込むと、表示されていた値が失われて #NAME? になりました。CalcBase にはピボットテーブルがないため、値にして取り込み、件数を表示します。)

### Changed
- As in Excel, TRUE or FALSE given to these eight functions is now #VALUE!. It was read as 1 or 0. (Excel と同じく、この 8 つの関数に TRUE・FALSE を渡すと #VALUE! になります。これまでは 1・0 として計算していました。)
- As in Excel, ODDFPRICE and ODDFYIELD now need a first coupon date that is one of the coupon dates leading to the maturity, and the four ODD functions refuse a date of 0 (Err:502). (Excel と同じく、ODDFPRICE・ODDFYIELD の初回利払日は、満期から数えた利払日のどれかである必要があります。また ODD で始まる 4 つの関数は、日付に 0 を指定すると Err:502 になります。)
- A large book opens faster: with 100,000 rows, the work of the page went from about 7 seconds to about 4. (大きなブックが速く開くようになりました。10 万行の場合、画面の処理が約 7 秒から約 4 秒になります。)
- Each handle that opens or shuts a panel says in its tooltip what it opens or shuts. The hint in the empty formula bar is reworded in Japanese. (パネルを開閉するつまみに、何を開閉するのかを表示します。空の数式バーの案内文を「値や数式を入力」にしました。)

## [0.1.11] — 2027-01-01

Dates in Hebrew, Islamic and other calendars now stay in their calendar. (ヘブライ暦・イスラム暦などの日付が、その暦のまま表示されます。)

### Fixed
- A date format in the Hebrew, Islamic, Buddhist, Minguo or Dangi calendar was lost when an .ods or .xlsx file was opened. The date showed in the western calendar, TEXT gave a different result from LibreOffice, and saving dropped the calendar. For a book made from such a file before this version, open the original file again. (#3) (ヘブライ暦・イスラム暦・仏暦・民国暦・檀紀の表示形式が、.ods・.xlsx を開くと消えていました。西暦で表示され、TEXT の結果が LibreOffice と違い、保存すると暦の指定もなくなっていました。以前の版でこうしたファイルから作ったブックは、元のファイルを開き直してください。)

## [0.1.10] — 2026-12-27

The button that makes a book from a file now says Excel. No calculation changes. (ファイルからブックを作るボタンに、Excel と表示するようにしました。計算は、何も変わりません。)

### Changed
- The "+CSV" button beside "New book" is now "+Excel/CSV", and its description names Excel. CalcBase could already open .xlsx and .ods files, but the screen did not say so. The quick manual is updated too; a copy you have written in is left as it is. (「新しいブック」の横の「＋CSV」ボタンを「＋Excel/CSV」にし、説明にも Excel を入れました。以前から .xlsx と .ods を開けましたが、画面からは分かりませんでした。使い方のブックも直しました。書き込んだブックは、そのまま残ります。)

### Fixed
- An .xlsm file can now be chosen. It was greyed out in the file list, although CalcBase can read it. Macros are not run. (.xlsm のファイルを選べるようになりました。CalcBase は読めるのに、ファイル一覧で薄く表示されて選べませんでした。マクロは実行しません。)

## [0.1.9] — 2026-12-27

Photos for the AI assistant, taken with a phone, a better screen on a tablet, and menus that stay on the screen. No calculation changes. (スマートフォンの写真を、AI アシスタントに送れるようになりました。タブレットの画面を改良し、メニューが画面からはみ出さないようにしました。計算は、何も変わりません。)

### Added
- On a smartphone or tablet, the AI assistant has a button to choose photos, up to four at a time. (スマートフォンやタブレットでは、AI アシスタントに写真を選ぶボタンが出ます。一度に 4 枚まで送れます。)

### Fixed
- The menu of number formats and the second menu of the right-click menu stay on the screen. They could run off its right edge, and in a low window the second menu was not to be seen at all. (表示形式のメニューと、右クリックメニューの 2 段目が、画面の中に収まります。これまでは、右にはみ出すことがあり、高さの低いウィンドウでは 2 段目がまったく見えませんでした。)
- On a tablet held sideways, the AI assistant leaves more room for the sheet. (横向きのタブレットで、AI アシスタントを開いたときに、シートが広く見えます。)

## [0.1.8] — 2026-12-26

CalcBase with a finger: select a range, set the width of a column and use the filter on a smartphone or tablet. Nothing changes with a mouse, and no calculation changes. (スマートフォンやタブレットで、範囲の選択、列の幅の変更、フィルターの操作が、指でできるようになりました。マウスでの操作と計算は、何も変わりません。)

### Added
- After a cell is tapped, the selection has a round handle at two corners. Pull one to select a range; at the edge of the sheet, the sheet scrolls along. (セルをタップすると、選択範囲の 2 つの角に丸いつまみが出ます。つまみを動かすと範囲を選べます。シートの端まで動かすと、シートも一緒にスクロールします。)
- Tap the head of a column or row: it has a grip to set its width or height. (列や行の見出しをタップすると、つまみが出て、列の幅や行の高さを変えられます。)

### Fixed
- The filter button ▼ in a heading opens the filter when tapped. Only the cell was selected. (見出しの ▼ をタップすると、フィルターが開きます。これまでは、セルが選択されるだけでした。)
- The AI assistant no longer speaks of Ctrl+V and dragging on a smartphone or tablet. (スマートフォンやタブレットでは、AI アシスタントに Ctrl+V とドラッグの案内を表示しません。)

## [0.1.7] — 2026-12-26

CalcBase on a smartphone: the sheet has most of the screen, upright and on its side. Nothing changes on a computer's full-size window, and no calculation changes. (スマートフォンで、縦向きでも横向きでも、シートが画面の大部分に表示されるようにしました。パソコンの通常の大きさの画面と、計算の内容は変わりません。)

### Improved
- On its side, the sheet can be seen. The bars filled the whole screen and left no row of it. (横向きでも、シートが見えます。これまでは、上のバーが画面を占め、1 行も見えませんでした。)
- The tools are one row that a finger pushes sideways, in place of four to six rows. Print, web preview, paper setup and the HTML view are in the ⋯ menu. (ツールバーは、4〜6 段から 1 段になり、横に送って使えます。印刷、Web プレビュー、用紙設定、HTML の表示は「⋯」のメニューにあります。)
- The menus for text colour, fill, borders and number formats open where they can be seen. (文字色、塗りつぶし、罫線、表示形式のメニューが、見える位置に開きます。これまでは、押しても見えませんでした。)
- The formula field has the width of the screen while you type in it. (数式の入力欄が、入力中は画面の幅いっぱいになります。)
- Dialogs have the width of the screen, and their title and buttons stay in view. (ダイアログは画面の幅いっぱいに開き、見出しとボタンは常に見えます。)
- The AI assistant opens over the sheet, with room to read. (AI アシスタントはシートの上に開き、会話を広く読めます。)
- Touch a cell to read its comment. Hold a finger on a button to read its name. (セルに触れるとコメントを、ボタンを押し続けるとその名前を表示します。)
- Buttons are larger, and an iPhone no longer enlarges the page when a field is touched. (ボタンを押しやすい大きさにしました。iPhone で入力欄に触れても、画面が勝手に拡大しません。)

### Fixed
- Lifting the finger after holding it on a cell no longer presses what stands under it in the menu, such as Cut. (セルを長押ししてメニューを開いた後、指を離しても、下にある「切り取り」などが押されません。)

## [0.1.6] — 2026-12-25

Fixes for wrong results, files, printing and data from other apps, and much faster recalculation of long columns. **Please update.** Some results in existing books change to the right ones, above all in books with Japanese text, with arrays in formulas (`{"a";"b"}`) and with `SUMPRODUCT`. What an earlier import left out, such as hidden rows, comes back when the file is imported again. (計算の誤り、ファイルの取り込みと書き出し、印刷、ほかのアプリからの取り込みの修正です。長い列の再計算も大幅に速くなりました。**必ず更新してください。** 既存のブックの結果の一部が、正しい値に変わります。おもに、日本語の文字を比べる式、`{"a";"b"}` のような配列を書いた式、`SUMPRODUCT` を使う式です。以前の取り込みで入らなかった物（非表示の行など）は、元のファイルを取り込み直すと入ります。)

### Fixed: calculation
- Texts are equal only when their characters are. In Japanese, `="あ"="ア"`, `="A"="Ａ"` and `="1"="１"` were TRUE, so totals such as `SUMPRODUCT((A1:A9="ア")*B1:B9)` counted rows they should not. The answer could also depend on which formula was worked out first. (同じ文字のときだけ、等しいと判定します。これまでは、日本語の設定で `="あ"="ア"`、`="A"="Ａ"`、`="1"="１"` が TRUE になり、`SUMPRODUCT((A1:A9="ア")*B1:B9)` のような集計に、別の行まで入っていました。どの式が先に計算されるかで、答えが変わることもありました。)
- An array typed in a formula is used whole in every formula, not only in array formulas: `=OR(A1={"x";"y"})`, `=SUM(COUNTIF(A1:A9;{"a";"b"}))`, `=VLOOKUP(x;CHOOSE({1;2};…);2;0)`. Only its first value was used. (数式に書いた配列を、どの式でも最後まで使います。これまでは、配列数式でないと、最初の値しか使いませんでした。)
- Formulas that work through a range or an array give the right answer: `SUMPRODUCT(--ISBLANK(A1:A9))`, `SUMPRODUCT(MID(A1;ROW(INDIRECT("1:5"));1)*1)`, `MATCH(1;INDEX((A1:A9="x")*(B1:B9=5);0);0)`, totals of the rows a filter shows with `SUBTOTAL` and `OFFSET`, and `SUMIF` over several sheets with `INDIRECT`. They gave a wrong number or an error. (範囲や配列を順に調べる式が、正しい答えになります。空のセルの数、文字を 1 字ずつ取り出す計算、2 つの条件での検索、`SUBTOTAL` と `OFFSET` による表示行だけの集計、`INDIRECT` による複数シートの `SUMIF` などです。これまでは、違う数やエラーになっていました。)
- A sum that comes to nothing but for the rounding of decimals is 0, as in LibreOffice: `=SUM(0.1;0.2;-0.3)=0` is TRUE. (小数の誤差だけが残る合計は、LibreOffice と同じく 0 になります。`=SUM(0.1;0.2;-0.3)=0` は TRUE です。)
- Lookups in sorted data do not tell capitals from small letters, as in LibreOffice and Excel. (並べ替え済みの表の検索で、LibreOffice や Excel と同じく、大文字と小文字を区別しません。)
- A range may end where a function says, `SUM(A1:INDEX(A:A;5))`; `INDEX(A1:C9;2)` is the whole row; `INDIRECT` reads `"RC[-1]"` and `"R1C1:R5C1"`. These gave errors or the first value only. (`SUM(A1:INDEX(A:A;5))` のように、範囲の端を関数で決められます。`INDEX(A1:C9;2)` は行全体を返します。`INDIRECT` は `"RC[-1]"` や `"R1C1:R5C1"` も読めます。これまでは、エラーか、最初の値だけになっていました。)
- `SECOND` gives the nearest second, as in LibreOffice and Excel: 1.5 seconds are 2, not 1. (`SECOND` は、LibreOffice や Excel と同じく、最も近い秒を返します。1.5 秒は、1 ではなく 2 になります。)
- A `MULTIPLE.OPERATIONS` formula that needs its own result shows `Err:522`, as in LibreOffice. The formula typed was lost, and a file with one could not be imported. (自分自身の結果を必要とする `MULTIPLE.OPERATIONS` の式は、LibreOffice と同じく `Err:522` を表示します。これまでは、入力した式が消え、そのような式のあるファイルは取り込めませんでした。)

### Fixed: XLSX and ODS files
- Hidden rows and columns stay hidden, in both directions. They came in shown, and totals that leave out hidden rows, such as `SUBTOTAL(109;…)`, were wrong. (非表示の行と列が、取り込みでも書き出しでも非表示のままになります。これまでは表示された状態で入り、`SUBTOTAL(109;…)` のような、非表示の行を除く集計の答えも違っていました。)
- Frozen rows and columns are the ones the file freezes, not the place it was scrolled to, and a file that names no such place can be imported. (固定した行・列が、ファイルのとおりに入ります。これまでは、保存時にスクロールしていた位置まで固定されました。その位置が書かれていないファイルは、取り込めませんでした。)
- Heights of empty rows, sizes outside the used range and one width for more than 65 columns are kept. (空の行の高さ、使っている範囲の外の高さと幅、65 列を超えてまとめて指定した列幅が、消えないようにしました。)
- Links and comments made in CalcBase are written to the exported file. (CalcBase で付けたリンクとコメントを、書き出したファイルにも入れます。)
- An empty cell that has only a format is exported empty, so `COUNTA` gives the same count as in the book. (書式だけの空のセルを、空のまま書き出します。書き出し先でも、`COUNTA` の答えが同じになります。)

### Fixed: hidden rows and columns
- Shown again, a hidden row or column has the size it had, also after the book is saved, and the rows and columns selected with it keep theirs. They were all set to the default size. (隠した行や列をもう一度表示すると、元の高さと幅に戻ります。ブックを保存した後でも同じです。一緒に選んだ、見えている行や列の大きさも変わりません。これまでは、選んだ行や列がすべて標準の大きさになっていました。)

### Fixed: printing
- Cells beside a merged range with hidden rows or columns in it are printed in their places. (非表示の行・列を含む結合セルの隣で、セルが消えたり 1 列ずれたりしないようにしました。)
- Pictures over repeated rows, and pictures cut by a page break, are printed on every page they belong to. (繰り返し行に重なる画像と、改ページをまたぐ画像の続きを印刷します。)

### Fixed: data from other apps
- FormulaBase: formulas with trigonometric, probability and other functions come in as formulas that follow their variables; about one in fourteen came in as a number only. (FormulaBase：三角関数や確率などの関数を使う式も、変数の値を変えると計算し直される数式として入ります。これまでは、約 14 本に 1 本の式が数値だけになっていました。)
- Calendar: events have the time of your clock (they were nine hours early in Japan), the last day of the range is included, and an event that has a length instead of an end gets its end. (カレンダー：予定の時刻が、画面の時計のとおりになります。これまでは、日本では 9 時間早く入っていました。期間の最終日も含まれます。終了の代わりに長さが書かれた予定にも、終了の時刻が入ります。)
- RegiBase: a field of several choices comes in as the choices, not as FALSE. (RegiBase：複数選択の欄が、FALSE ではなく、選んだ項目として入ります。)
- NetBase: first seen and last seen are in your time zone, and a device with a randomised address has no maker instead of an internal sign. (NetBase：初回と最終の検出時刻が、使う人の時間帯で入ります。ランダムなアドレスの機器のメーカー欄は、内部の記号ではなく空欄になります。)
- Contacts: the company and its departments come in without the separator ";". (連絡先：会社名と部署名の間に、区切り記号の「;」が入らないようにしました。)
- Tables: links and people are readable text, and check boxes are TRUE or FALSE. (Tables：リンクと人の欄が、読める文字で入ります。チェック欄は TRUE か FALSE になります。)

### Faster
- Running totals, `VLOOKUP`, `MATCH`, `LOOKUP` and `XLOOKUP` over long columns: a running total of 20,000 rows takes under a second instead of 39. (長い列の累計と `VLOOKUP`・`MATCH`・`LOOKUP`・`XLOOKUP` が速くなりました。20,000 行の累計は、39 秒から 1 秒以内になりました。)
- `COUNTIF`, `SUMIF`, `AVERAGEIF`, `COUNTIFS`, `SUMIFS`, `RANK`, `LARGE` and `SMALL` in every row of a long column: 10,000 rows take about 1.4 seconds instead of 26, `RANK` instead of 55. (長い列の各行に入れた `COUNTIF`・`SUMIF`・`AVERAGEIF`・`COUNTIFS`・`SUMIFS`・`RANK`・`LARGE`・`SMALL` が速くなりました。10,000 行で、`COUNTIF` と `SUMIF` は 26 秒から約 1.4 秒、`RANK` は 55 秒から約 1.3 秒になりました。)

## [0.1.5] — 2026-12-23

Fixes for wrong results. **Please update.** The functions were checked one by one against exact arithmetic and LibreOffice, and recalculation, copying and undo were checked step by step. Some results in existing books will change to the right ones; when a book is opened whose stored results were out of date, CalcBase says so. (計算の誤りの修正です。**必ず更新してください。** 関数を一つずつ、厳密な計算と LibreOffice の結果に照らして確かめ、再計算・コピー・元に戻す操作も 1 手順ずつ確かめました。既存のブックの結果の一部が、正しい値に変わります。古い計算結果が保存されていたブックは、開いたときにお知らせします。)

### Fixed: recalculation and editing
- A total follows changes on another sheet from the moment the book is opened. When the sheet with the total stood before the sheet it adds up, it kept the old value, and that value could be saved. (別のシートの変更が、ブックを開いた直後から合計に反映されるようにしました。合計のシートが参照先のシートより前にあると、古い合計のまま保存されることがありました。)
- Undo, copy, sort, fill and replace keep the value itself, not the text shown: the year of a date, seconds, the decimals of a percentage and leading zeros are no longer lost. (元に戻す・コピー・並べ替え・フィル・置換で、日付の年、秒、% の端数、先頭の 0 が失われないようにしました。)
- Rows hidden by a filter are left alone when you delete, clear, copy, fill or format. The filter is saved with the book. (フィルターで隠れた行を、削除・消去・コピー・フィル・書式の対象にしないようにしました。フィルターはブックに保存されます。)
- References follow inserted, deleted, moved and cut cells as in LibreOffice, also across sheets, and undo puts all of them back. (セルの挿入・削除・移動・切り取りで、参照が LibreOffice と同じように追従します。別のシートへの切り取りでも同じです。元に戻すと、すべての式が戻ります。)
- Whole-column totals of sheets whose names need quotes or look like a cell (`'My sheet'`, `S2`), references through several sheets, and `$4:$4` are worked out correctly. (引用符が要る名前や `S2` のような名前のシートの列全体の合計、複数のシートにまたがる参照、`$4:$4` を正しく計算します。)
- Values under merged cells are kept in the file, and merged ranges shrink correctly when rows or columns inside them are deleted. (結合セルに隠れた値をファイルに残します。途中の行・列を削除しても、結合の範囲が正しく縮みます。)
- Clearing, sorting and filling thousands of cells is much faster. (数千のセルの消去・並べ替え・フィルが、大幅に速くなりました。)
- Security fix. (セキュリティの修正。)

### Fixed: functions
- `COUNTIF`, `SUMIF` and the like find texts that look like numbers ("001"), and one error cell no longer spoils the whole result. (`COUNTIF`・`SUMIF` などが、「001」のような数字の文字列に一致するようになりました。範囲にエラーのセルがあっても、集計できます。)
- `MOD`, `QUOTIENT`, `INT` and the rounding functions work on the decimal digits you see: `=MOD(4.35;0.05)` is 0. (`MOD`・`QUOTIENT`・`INT` と丸めの関数が、見えているとおりの小数で計算します。)
- An argument left empty counts as 0, not as the default: `=VLOOKUP(x;range;2;)` is an exact match. (「;」だけを書いて省略した引数を、既定値ではなく 0 として扱います。)
- Very large arguments no longer freeze the page, and a formula that fails no longer keeps the book from opening. (とても大きい引数で画面が止まったり、数式の失敗でブックが開けなくなったりしないようにしました。)
- Interest, loans, bonds, statistics, distributions and Bessel functions keep their digits; `CONVERT` uses the exact definitions of the units. (利息・ローン・債券・統計・分布・ベッセル関数の誤差をなくし、`CONVERT` の換算を単位の定義どおりにしました。)
- Times and dates of negative numbers, fractions of a second, and typed input such as －５ and -1:30. (負の日付・時刻と秒の小数の表示、「－５」「-1:30」などの入力を直しました。)
- ODS and XLSX files keep every digit of a number. (書き出した ODS・XLSX で、数値の桁が減らないようにしました。)

## [0.1.4] — 2026-12-22

Fixes for lost or altered data. Please update. (データが失われたり変わったりする不具合の修正です。更新してください。)

### Fixed
- When the book was changed elsewhere, Ctrl+Z no longer writes your old content over that version; your unsaved edits are kept as a separate book. (別の場所で変更されたときに、Ctrl+Z で古い内容を上書きしないようにしました。未保存の編集は、別のブックに残します。)
- Renaming a book no longer lets the next save overwrite someone else's changes. (名前を変えた後の保存で、他の人の変更を上書きしないようにしました。)
- An HTML file not made by CalcBase is now opened read-only, so the rest of the page is not lost. (CalcBase で作っていない HTML は、読み取り専用で開きます。)
- XLSX import keeps theme colours. (XLSX の取り込みで、テーマの色が消えないようにしました。)
- Control characters no longer break exported XLSX / ODS files. (制御文字が混じっていても、書き出したファイルが壊れないようにしました。)
- CSV import reads numbers with separators, currency and dates as values; CSV export guards against formula injection. (CSV の桁区切り・通貨・日付を値として取り込み、書き出しでは数式として実行されないようにしました。)

## [0.1.3] — 2026-11-16

### Fixed
- "Rename…" for a sheet did nothing while the sheet tabs under the sheet were hidden, which they are by default: the field for the new name exists only in the tabs. Now, without the tabs, it asks for the name in a small dialog. (GitHub #1)
  （シートの「名前の変更」が、シートの下のタブを表示していないとき（既定）に何もしませんでした。名前を入れる欄がタブの中にしかなかったためです。タブを表示していないときは、小さな画面で新しい名前を聞くようにしました。）

## [0.1.2] — 2026-11-08

The AI assistant can now work with all of the writer's books; Excel 365's dynamic array functions; the screen in twenty-one languages.
（AI アシスタントが、開いているブックだけでなく、利用者のすべてのブックを扱えるようになりました。Excel 365 の動的配列の関数に対応しました。画面が 21 言語になりました。）

### Added
- **The AI assistant can work with the writer's other books** (with AI-Hub). Besides changing the cells of the open book, as before, it can list the writer's books (their own and those shared with them), read them, make a new book with its sheets and cells, write cells into a book that is not open, rename a book, put one in the trash bin, and list and put back a book's versions. It acts with the rights of the person asking: a book shared read-only is not written. Before every write, a version of the book as it was is kept, so "Versions…" can put it back; a deleted book goes to the Files trash bin with its versions. The book open in front of the writer is still changed only through the assistant's proposed cells, applied as one step that Ctrl+Z undoes. The book list is read again as soon as the answer comes, and what was actually done is listed under the answer, apart from the assistant's words (a failure as a failure). In the administration settings, "The writer's own books" has two new choices, off until the administrator turns them on: reading the other books, and making, changing and deleting books.
  （**AI アシスタントが、AI-Hub を通して、利用者のほかのブックも扱えるようになりました。** 開いているブックのセルを変えることに加えて、利用者のブック（自分のブックと共有されたブック）の一覧と中身を読み、シートとセルを入れた新しいブックを作り、開いていないブックにセルを書き込み、ブックの名前を変え、ごみ箱に移し、バージョンの一覧を見て元に戻します。操作は質問した人の権限で行い、読み取り専用で共有されたブックには書き込みません。書き込む前には必ずその時点のバージョンを残すので、「バージョン…」から元に戻せます。削除したブックは、バージョンと一緒に Files のごみ箱に入ります。開いているブックは、これまでどおり AI が示したセルを 1 つの操作として反映し、Ctrl+Z で取り消せます。AI が答えると、ブックの一覧もすぐ新しい内容に変わり、実際に行った操作が AI の文章とは別に答えの下に並びます（失敗したものは失敗と表示します）。管理設定の「利用者自身のブック」に、「ほかのブックを読む」と「ブックの作成・変更・削除」の 2 つの選択肢を足しました。管理者がオンにするまではオフです。）
- **Excel 365's dynamic arrays**: FILTER, SORT, SORTBY, UNIQUE, SEQUENCE, RANDARRAY, VSTACK, HSTACK, TOCOL, TOROW, WRAPROWS, WRAPCOLS, TAKE, DROP, CHOOSEROWS, CHOOSECOLS, EXPAND and LET. A formula that returns an array spills into the cells beside it, as in Excel: #SPILL! when something is in the way (a value, or merged cells), #CALC! for an empty result; typing into a cell it spilled into gives #SPILL!.
  （**Excel 365 の動的配列に対応しました。** FILTER・SORT・SORTBY・UNIQUE・SEQUENCE・RANDARRAY・VSTACK・HSTACK・TOCOL・TOROW・WRAPROWS・WRAPCOLS・TAKE・DROP・CHOOSEROWS・CHOOSECOLS・EXPAND・LET です。配列を返す式は、Excel と同じように隣のセルへ広がります（スピル）。広がる先に値や結合セルがあると #SPILL!、結果が空だと #CALC! になります。広がった先のセルに入力すると #SPILL! になります。）
- Text and regular expressions from Excel 365: TEXTSPLIT, TEXTBEFORE, TEXTAFTER, ARRAYTOTEXT, VALUETOTEXT, REGEXTEST, REGEXEXTRACT, REGEXREPLACE, and PERCENTOF and ERROR.TYPE. A regular expression is read as Excel reads it (PCRE2); what JavaScript cannot match the same way gives #VALUE!, never a different match.
  （Excel 365 の文字列と正規表現の関数 TEXTSPLIT・TEXTBEFORE・TEXTAFTER・ARRAYTOTEXT・VALUETOTEXT・REGEXTEST・REGEXEXTRACT・REGEXREPLACE と、PERCENTOF・ERROR.TYPE に対応しました。正規表現は Excel と同じ規則（PCRE2）で読みます。同じ結果を出せない書き方は、違う結果を出さずに #VALUE! にします。）
- LibreOffice Calc's FOURIER and MULTIPLE.OPERATIONS, the last of its functions CalcBase had left out. The engine now has 523 functions (494 before).
  （LibreOffice Calc の関数のうち、残っていた FOURIER と MULTIPLE.OPERATIONS に対応しました。関数は 494 から 523 になりました。）
- The screen in twenty-one languages: Chinese (Simplified), Korean, German, French, Spanish, Italian, Portuguese (Brazil and Portugal), Russian, Ukrainian, Polish, Czech, Turkish, Arabic, Persian, Hindi, Indonesian, Vietnamese and Thai, besides Japanese and English. All of them can be chosen in the settings.
  （画面が 21 言語になりました。日本語と英語に加えて、中国語（簡体字）・韓国語・ドイツ語・フランス語・スペイン語・イタリア語・ポルトガル語（ブラジル・ポルトガル）・ロシア語・ウクライナ語・ポーランド語・チェコ語・トルコ語・アラビア語・ペルシャ語・ヒンディー語・インドネシア語・ベトナム語・タイ語です。どの言語も設定で選べます。）

### Fixed
- The new functions are written to ODS and XLSX as LibreOffice and Excel write them (COM.MICROSOFT.… in ODS, _xlfn. and LET's _xlpm. names in XLSX), so a book exported from CalcBase calculates the same in LibreOffice and Excel. A spilling formula keeps Excel's dynamic-array mark in XLSX, both ways.
  （新しい関数を、LibreOffice や Excel と同じ書き方で ODS と XLSX に書き出すようにしました（ODS では COM.MICROSOFT.…、XLSX では _xlfn. と LET の _xlpm.）。CalcBase から書き出したブックは、LibreOffice や Excel でも同じ結果になります。スピルする式は、XLSX の読み書きで Excel の動的配列の印を保ちます。）
- The language list in the settings showed only some of the languages the screen is translated into.
  （設定の言語の一覧に、翻訳のある言語の一部しか出ていなかった問題を直しました。）
- **Translations reviewed in every language.** The cell styles Neutral and Note and the special-character groups Numbers and Punctuation showed one another's names in every language but Japanese (Neutral read "Numbers", for example). Japanese was gone through in full — the date format "Date (Japanese)", which is year-month-day in the Western calendar, no longer says it is the Japanese era — and every other language line by line for wrong meanings, literal phrasing and terms used two ways.
  （**すべての言語の訳を見直しました。** 日本語以外のすべての言語で、セルのスタイルの Neutral と Note、特殊文字の分類の Numbers と Punctuation の名前が、たがいに入れ違って表示されていました（たとえば Neutral が「数字」）。日本語は全体を点検し、西暦の年月日の書式なのに「和暦風」と表示していた「日付（年月日）」などを直しました。ほかの言語も、1 行ずつ、意味の誤り・直訳・用語の揺れを点検しました。）

## [0.1.1] — 2026-10-11

Only the Japanese text was rewritten — the README, the App Store description and the changelog — to read naturally. No feature was added or changed.
（README・App Store の説明・変更履歴の日本語の文章を、自然な日本語に差し替えただけです。機能の追加や変更はありません。）

## [0.1.0] — 2026-10-09

The first public release.

### Added
- Workbooks saved as self-contained `.html` files in the user's Files (folder `CalcBase` by default): one HTML table per sheet, each cell carrying what it shows with its formula, exact value and number format beside it; versions kept beside the file; autosave; a conflict with a newer copy on the server is caught.
- A calculation engine compatible with LibreOffice Calc: 494 functions, references across sheets, dependency-ordered recalculation, Calc's error values, number formats including Japanese era dates, input recognised as numbers, percentages, currency, dates and times. Its test suite (3,563 checks, many of them LibreOffice 24.2's own answers) passes.
- A grid with Calc's keyboard and mouse handling, the formula bar with function hints, copy and paste with other spreadsheet programs, the fill handle, insert and delete rows and columns, merged cells, freeze panes, sort, an autofilter, find and replace, cell properties (number format, alignment, font, borders, fill), images with cropping, alternative text and compression, and printing with a page setup.
- The screen of EditBase: categories and books in the sidebar, the tool rows, the rail for insert, import and data, the sheet bar at the right (its width can be dragged, and the pictures grow with it), tooltips, a status bar. Sheet tabs under the sheet are off by default and can be switched on in the settings.
- Fonts: the fonts of the book, with Google Fonts to choose from; paper and page settings kept in the book.
- Import of CSV/TSV (UTF-8, Shift_JIS), ODS and XLSX; export to CSV, ODS and XLSX. Import also from the other apps of the series and from Nextcloud: RegiBase, FormulaBase, EditBase, NetBase, Tables, Contacts, Calendar, a web page and a Markdown file.
- An AI assistant through the AI-Hub app, off until the administrator turns it on; the width of its panel can be dragged.
- Settings in the look shared by the Base-series apps; light and dark themes; Japanese and English; a layout for phones.

### Limits
- CalcBase is for tables kept by hand, not for bulk data. A book holds 100,000 cells by default, a sheet 30,000 rows and a file 24 MB. The limit can be raised in the settings, or removed, at the user's own risk. A book over the limit opens read-only; nothing in it is lost.

### Not yet
- Charts, pivot tables, conditional formatting, data validation, array formulas (Ctrl+Shift+Enter), macros, and several people editing one workbook at once.
