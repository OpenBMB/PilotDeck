import assert from 'node:assert/strict';
import { readFileSync, statSync, mkdirSync, rmSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const file = 'ui/server/services/spreadsheetPreview.js';
const ast = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const names = ['createSpreadsheetPreviewError', 'withPreviewLock', 'withSpreadsheetSourceLock',
  'prepareSpreadsheetWorkbook', 'createSheetPreviewWorkbook', 'getSpreadsheetSheetPreviewPdf', 'getSpreadsheetPreviewManifest', 'getSpreadsheetInteractivePreview'];
const source = ast.statements.filter(node => ts.isFunctionDeclaration(node) && names.includes(node.name?.text))
  .map(node => node.getText(ast).replace(/^export /, '')).join('\n');
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };

async function fixture(stage, { failFirst = false } = {}) {
  assert.ok(process.env.W6_ARTIFACT_ROOT);
  const root = await fs.mkdtemp(path.join(process.env.W6_ARTIFACT_ROOT, 'spreadsheet-source-drain-'));
  const sourcePath = path.join(root, 'source.xlsx'), sibling = path.join(root, 'other.xlsx');
  await fs.writeFile(sourcePath, 'original'); await fs.writeFile(sibling, 'sibling');
  const entered = deferred(), release = deferred(), locks = new Map();
  let held = false, invalidations = 0, extractions = 0;
  const failure = new Error('controlled original preview failure');
  const fsPromises = new Proxy(fs, { get(target, key) {
    if (key === 'stat') return async (...args) => statSync(...args);
    if (key === 'mkdir') return async (...args) => mkdirSync(...args);
    if (key === 'rm') return async (name, options) => {
      if (name.endsWith('/sheets')) invalidations++;
      return rmSync(name, options);
    };
    return target[key];
  } });
  async function gate() {
    if (held) return;
    held = true; entered.resolve(); await release.promise;
    if (failFirst) throw failure;
  }
  const api = vm.runInNewContext(source + '\n({getSpreadsheetSheetPreviewPdf, getSpreadsheetPreviewManifest, getSpreadsheetInteractivePreview});', {
    Error, AggregateError, Promise, Map, Set, Date, process, path, fsPromises,
    spreadsheetPreviewLocks: locks, OFFICE_PREVIEW_CACHE_DIR: path.join(root, 'cache'),
    SPREADSHEET_PREVIEW_EXTENSIONS: new Set(['xlsx']), logUiServerCatch() {},
    crypto: { createHash: () => { let key; return { update(value) { key = path.basename(value.split(':')[0]); return this; }, digest: () => key }; } },
    getActiveVisibleSheetIndex: () => 0,
    loadInteractiveWorkbook: async () => ({ getWorksheet: () => ({ name: 'visible', state: 'visible' }) }),
    parseWorkbookThemeColors: () => ({}), worksheetToUniver: () => ({ id: 'visible' }),
    collectInteractivePreviewWarnings: () => [],
    parseSpreadsheetWorkbookXml: () => ({ visibleSheets: [{ index: 0, name: 'visible' }] }),
    createSingleVisibleSheetWorkbookXml: value => value,
    JSZip: { async loadAsync(bytes) {
      let xml = bytes.toString();
      return { file(_name, value) { if (value !== undefined) { xml = value; return; } return { async: async () => xml }; },
        async generateAsync() { extractions++; if (stage === 'publication') await gate(); return xml; } };
    } },
    async convertOfficeDocumentToPdf(workbookPath) {
      if (stage === 'conversion') await gate();
      return fs.readFile(workbookPath, 'utf8');
    },
  });
  return { api, root, sourcePath, sibling, entered, release, failure, locks,
    get invalidations() { return invalidations; }, get extractions() { return extractions; },
    async close() { release.resolve(); await fs.rm(root, { recursive: true, force: true }); } };
}

for (const stage of ['publication', 'conversion']) {
  for (const entry of ['PreviewManifest', 'InteractivePreview', 'SheetPreviewPdf']) {
  test(`Spreadsheet forced ${entry} waits admitted sheet ${stage} before deleting its cache`, async () => {
    const f = await fixture(stage);
    const first = f.api.getSpreadsheetSheetPreviewPdf(f.sourcePath, 0).then(value => ({ value }), error => ({ error }));
    let refresh;
    try {
      await f.entered.promise;
      refresh = entry === 'SheetPreviewPdf'
        ? f.api.getSpreadsheetSheetPreviewPdf(f.sourcePath, 0, { force: true })
        : f.api[`getSpreadsheet${entry}`](f.sourcePath, { force: true });
      await new Promise(resolve => setImmediate(resolve));
      await new Promise(resolve => setImmediate(resolve));
      const invalidatedEarly = f.invalidations;
      f.release.resolve();
      const original = await first; await refresh;
      assert.equal(original.error, undefined);
      assert.equal(original.value, 'original');
      assert.equal(invalidatedEarly, 0, 'force deleted cache while an original operation still used it');
      assert.equal(f.invalidations, 1);
      assert.equal(await f.api.getSpreadsheetSheetPreviewPdf(f.sourcePath, 0), 'original');
      assert.equal(f.extractions, 2);
      assert.equal(f.locks.size, 0);
    } finally { f.release.resolve(); await first; await refresh; await f.close(); }
  });
  }
}

test('Spreadsheet failed original operation releases source queue for an admitted successor', async () => {
  const f = await fixture('conversion', { failFirst: true });
  const first = f.api.getSpreadsheetSheetPreviewPdf(f.sourcePath, 0).catch(error => error);
  let next;
  try {
    await f.entered.promise;
    next = f.api.getSpreadsheetPreviewManifest(f.sourcePath, { force: true });
    f.release.resolve();
    assert.equal(await first, f.failure);
    assert.equal((await next).sheets[0].name, 'visible');
    assert.equal(f.locks.size, 0);
  } finally { f.release.resolve(); await first; await next; await f.close(); }
});

test('Spreadsheet source queue keeps unrelated source previews independent', async () => {
  const f = await fixture('conversion');
  const first = f.api.getSpreadsheetSheetPreviewPdf(f.sourcePath, 0);
  try {
    await f.entered.promise;
    const sibling = await f.api.getSpreadsheetPreviewManifest(f.sibling, { force: true });
    assert.equal(sibling.sheets[0].name, 'visible');
    assert.equal(f.invalidations, 1);
    f.release.resolve(); assert.equal(await first, 'original');
    assert.equal(f.locks.size, 0);
  } finally { f.release.resolve(); await first; await f.close(); }
});
