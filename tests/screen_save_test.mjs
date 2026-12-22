// Regression tests for the screen's saving (js/calcbase.js): after a save
// conflict or a restored version the undo steps are gone and the unsaved edits
// are kept as a book of their own; a rename does not take over somebody else's
// version. Run: node tests/screen_save_test.mjs
//   CB_SCREEN=path runs the same checks against another copy of calcbase.js
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import vm from 'vm';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
let options = null;
let server = null;
const calls = [];
const context = {
  console, setTimeout, clearTimeout, Blob,
  navigator: { language: 'en' },
  document: { documentElement: { lang: 'en' }, head: { dataset: {} }, getElementById: () => null },
  fetch: async (url, init) => {
    const call = { path: url.replace(/^.*?\/apps\/calcbase\/api\//, ''), method: init.method, body: init.body ? JSON.parse(init.body) : null };
    calls.push(call);
    const [status, body] = server(call);
    return { status, ok: status < 300, headers: { get: () => 'application/json' }, json: async () => body };
  },
};
context.window = context;
context.CalcBaseCalc = require(join(here, '..', 'js', 'cbcalc.js'));
context.Vue = { createApp: (o) => { options = o; return { config: {}, mount() {} }; } };
vm.runInNewContext(readFileSync(process.env.CB_SCREEN || join(here, '..', 'js', 'calcbase.js'), 'utf8'), context);

let failed = 0;
const check = (name, ok, detail) => { console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (!ok && detail !== undefined ? '  (' + detail + ')' : '')); if (!ok) { failed += 1; } };

/** The page's methods on a stand-in for the screen: what is drawn is not drawn, the sheet is a string. */
function screen(extra) {
  const s = {
    book: { id: 7, name: 'Plan', etag: 'E1', readOnly: false, download: true },
    settings: { autosave: false }, books: [], edit: { on: false }, dirty: true, saving: false, saveError: '',
    history: [{ undo() {} }], redoStack: [{ redo() {} }], canUndo: true, canRedo: true,
    shown: 'mine', notes: [],
  };
  Object.assign(s, options.methods, {
    t: (text, vars) => String(text).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? vars[k] : m)),
    notify(msg) { this.notes.push(msg); },
    overLimit: () => '', currentHtml() { return this.shown; }, cancelEdit() {}, layout() {}, loadBooks: async () => {},
    ensureFontCatalogue: async () => {},
  }, extra || {});
  return s;
}
/** loadContent as it is, up to the point where it reads the page (there is no DOM here). */
function loading(s) {
  const real = options.methods.loadContent;
  s.loadContent = function (html) { this.shown = html; try { real.call(this, html); } catch (e) { /* no DOMParser */ } };
  context.DOMParser = class { parseFromString() { return { body: null, title: '', documentElement: null, querySelector: () => null, querySelectorAll: () => [] }; } };
}
const theirs = { content: 'theirs', etag: 'E2', stale: true };
const conflicting = (call) => {
  if (call.method === 'PUT' && call.path === 'books/7') { return [409, theirs]; }
  if (call.method === 'POST' && call.path === 'books') { return [200, { id: 8, name: call.body.name + '.html', etag: 'C1' }]; }
  return [404, {}];
};

// ---- a save conflict ----
{
  const s = screen(); loading(s);
  server = conflicting; calls.length = 0;
  await s.save(false);
  const copy = calls.find((c) => c.method === 'POST' && c.path === 'books');
  check('theirs is shown', s.shown === 'theirs' && s.book.etag === 'E2', s.shown + ' ' + s.book.etag);
  check('Ctrl+Z has nothing of the old content left to write over theirs', s.history.length === 0 && s.redoStack.length === 0 && s.canUndo === false, s.history.length);
  check('the unsaved edits are kept as a book of their own', !!copy && copy.body.content === 'mine', JSON.stringify(calls));
  check('... and the person is told its name', s.notes.some((n) => n.includes('Plan (unsaved edits)')), JSON.stringify(s.notes));
}
// ---- the copy cannot be made: nothing changes, nothing is written ----
for (const [what, set, answer] of [
  ['the server refuses the copy', () => {}, (c) => (c.method === 'PUT' ? [409, theirs] : [507, { error: 'full' }])],
  ['the share forbids copies', (s) => { s.book.download = false; }, conflicting],
]) {
  const s = screen(); loading(s); set(s);
  server = answer; calls.length = 0;
  const ok = await s.save(false);
  check(what + ': the edits stay on the screen, unsaved', !ok && s.shown === 'mine' && s.dirty === true && s.book.etag === 'E1', [ok, s.shown, s.dirty, s.book.etag].join(' '));
  check(what + ': said so, and theirs is not written over', s.notes.some((n) => n.includes('could not be kept')) && calls.filter((c) => c.method === 'PUT').length === 1, JSON.stringify(s.notes));
  if (s.book.download === false) { check(what + ': no copy is asked for', !calls.some((c) => c.method === 'POST')); }
}
// ---- another version put on the screen ----
{
  const s = screen(); loading(s);
  s.loadContent('a version put back');
  check('a restored version starts with no undo steps', s.history.length === 0 && s.redoStack.length === 0, s.history.length);
}
// ---- renaming ----
for (const [what, current, want] of [['somebody else saved', false, 'E1'], ['nobody else saved', true, 'E9']]) {
  const s = screen({ touch() {} }); s.dirty = false;
  server = () => [200, { name: 'New.html', etag: 'E9', current }]; calls.length = 0;
  s.book.name = 'New';
  await s.applyTitle();
  check('rename when ' + what + ': the version held is ' + want, s.book.etag === want, s.book.etag);
  check('rename sends the version held', calls[0].body.etag === 'E1', JSON.stringify(calls[0].body));
}

console.log(failed ? failed + ' FAILED' : 'ALL PASS');
process.exit(failed ? 1 : 0);
