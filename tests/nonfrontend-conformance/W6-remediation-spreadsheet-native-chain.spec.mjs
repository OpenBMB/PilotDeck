import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const require = createRequire(path.resolve('ui/package.json'));
const ExcelJS = require('exceljs'), JSZip = require('jszip');
const file = 'ui/server/services/spreadsheetPreview.js';
const ast = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const source = ast.statements.filter(node => !ts.isImportDeclaration(node))
  .map(node => node.getText(ast).replace(/^export /, '')).join('\n');

test('Spreadsheet full original public chain drains native sheet package before forced refresh with real parser libraries', async () => {
  assert.ok(process.env.W6_ARTIFACT_ROOT);
  const root = await fs.mkdtemp(path.join(process.env.W6_ARTIFACT_ROOT, 'spreadsheet-native-chain-'));
  const sourcePath = path.join(root, 'source.xlsx');
  let enter, release;
  const entered = new Promise(resolve => { enter = resolve; });
  const held = new Promise(resolve => { release = resolve; });
  let conversions = 0, invalidations = 0;
  const api = vm.runInNewContext(source + '\n({getSpreadsheetSheetPreviewPdf, getSpreadsheetPreviewManifest, getSpreadsheetInteractivePreview, spreadsheetPreviewLocks});', {
    ExcelJS, JSZip, Error, AggregateError, Promise, Object, Number, String, Map, Set, Date, process, Buffer, path,
    promisify, pathToFileURL, execFile() { throw new Error('Native converter excluded'); },
    fsPromises: new Proxy(fs, { get(target, key) {
      if (key === 'rm') return async (name, options) => {
        if (name.endsWith('/sheets')) invalidations++;
        return fs.rm(name, options);
      };
      return target[key];
    } }),
    crypto: { createHash: () => ({ update() { return this; }, digest: () => 'opaque' }) },
    OFFICE_PREVIEW_CACHE_DIR: path.join(root, 'cache'),
    logUiServerCatch() {},
    async convertOfficeDocumentToPdf(workbookPath) {
      conversions++;
      if (conversions === 1) { enter(); await held; }
      return fs.readFile(workbookPath);
    },
  });
  const original = new ExcelJS.Workbook();
  original.views = [{ activeTab: 0 }];
  const firstSheet = original.addWorksheet('first');
  firstSheet.getCell('A1').value = 'old first value';
  firstSheet.getCell('B1').value = { formula: '2+3', result: 5 };
  firstSheet.mergeCells('A2:B2');
  original.addWorksheet('hidden').state = 'hidden';
  original.addWorksheet('second').getCell('A1').value = 'old second value';
  let first, refresh;
  try {
    await fs.writeFile(sourcePath, Buffer.from(await original.xlsx.writeBuffer()));
    const manifest = await api.getSpreadsheetPreviewManifest(sourcePath);
    assert.deepEqual(Array.from(manifest.sheets, sheet => sheet.name), ['first', 'second']);
    const interactive = await api.getSpreadsheetInteractivePreview(sourcePath);
    assert.deepEqual(Array.from(interactive.sheets, sheet => sheet.name), ['first', 'second']);
    first = api.getSpreadsheetSheetPreviewPdf(sourcePath, 0);
    await entered;
    const replacement = new ExcelJS.Workbook();
    replacement.addWorksheet('replacement').getCell('A1').value = 'new value';
    await fs.writeFile(sourcePath, Buffer.from(await replacement.xlsx.writeBuffer()));
    refresh = api.getSpreadsheetPreviewManifest(sourcePath, { force: true });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(invalidations, 0);
    release();
    const oldPackage = await first;
    const loaded = new ExcelJS.Workbook(); await loaded.xlsx.load(oldPackage);
    assert.deepEqual(loaded.worksheets.map(sheet => sheet.name), ['first', 'hidden', 'second']);
    assert.equal(loaded.getWorksheet('first').state, 'visible');
    assert.equal(loaded.getWorksheet('second').state, 'hidden');
    assert.equal(loaded.getWorksheet('hidden').state, 'hidden');
    assert.equal(loaded.getWorksheet('first').getCell('A1').value, 'old first value');
    assert.deepEqual(loaded.getWorksheet('first').getCell('B1').value, { formula: '2+3', result: 5 });
    assert.deepEqual(loaded.getWorksheet('first').model.merges, ['A2:B2']);
    assert.deepEqual(Array.from((await refresh).sheets, sheet => sheet.name), ['replacement']);
    assert.equal(invalidations, 1);
    const refreshedBytes = await api.getSpreadsheetSheetPreviewPdf(sourcePath, 0);
    const refreshed = new ExcelJS.Workbook(); await refreshed.xlsx.load(refreshedBytes);
    assert.equal(refreshed.getWorksheet('replacement').getCell('A1').value, 'new value');
    assert.equal(conversions, 2);
    assert.equal(api.spreadsheetPreviewLocks.size, 0);
  } finally { release(); await first; await refresh; await fs.rm(root, { recursive: true, force: true }); }
});
