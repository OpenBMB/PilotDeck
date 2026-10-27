import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const file = 'ui/server/services/spreadsheetPreview.js';
const ast = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const names = ['createSpreadsheetPreviewError', 'withPreviewLock', 'prepareSpreadsheetWorkbook', 'createSheetPreviewWorkbook'];
const nodes = ast.statements.filter(node => ts.isFunctionDeclaration(node) && names.includes(node.name?.text));
assert.equal(nodes.length, names.length);

for (const replacement of ['new workbook with reordered sheets', null]) {
  test(`Spreadsheet sheet extraction retains prepared bytes after normalized path ${replacement ? 'replacement' : 'removal'}`, async () => {
    assert.ok(process.env.W6_ARTIFACT_ROOT);
    const root = await fs.mkdtemp(path.join(process.env.W6_ARTIFACT_ROOT, 'spreadsheet-snapshot-'));
    const source = path.join(root, 'source.xlsx');
    const oldBytes = 'old workbook with original sheets';
    const reads = [];
    const fsPromises = new Proxy(fs, { get(target, key) {
      if (key === 'readFile') return async (...args) => { reads.push(args[0]); return fs.readFile(...args); };
      return target[key];
    } });
    const api = vm.runInNewContext(nodes.map(node => node.getText(ast)).join('\n')
      + '\n({prepareSpreadsheetWorkbook, createSheetPreviewWorkbook});', {
      Error, Promise, Map, Set, Date, process, path, fsPromises,
      OFFICE_PREVIEW_CACHE_DIR: path.join(root, 'cache'),
      SPREADSHEET_PREVIEW_EXTENSIONS: new Set(['xlsx']), spreadsheetPreviewLocks: new Map(),
      crypto: { createHash: () => ({ update() { return this; }, digest: () => 'opaque' }) },
      logUiServerCatch() {},
      parseSpreadsheetWorkbookXml: value => ({ originalXml: value, visibleSheets: [{ index: 0 }, { index: 1 }] }),
      createSingleVisibleSheetWorkbookXml: (xml, index) => `${xml}:sheet-${index}`,
      JSZip: { async loadAsync(bytes) {
        let xml = bytes.toString();
        return { file(name, value) {
          assert.equal(name, 'xl/workbook.xml');
          if (value !== undefined) { xml = value; return; }
          return { async: async () => xml };
        }, generateAsync: async () => xml };
      } },
    });
    try {
      await fs.writeFile(source, oldBytes);
      const prepared = await api.prepareSpreadsheetWorkbook(source);
      assert.equal(prepared.workbook.originalXml, oldBytes);
      if (replacement) await fs.writeFile(source, replacement);
      else await fs.rm(source);
      const outputs = [path.join(root, 'first.xlsx'), path.join(root, 'second.xlsx')];
      const outcomes = await Promise.allSettled(outputs.map((output, index) => api.createSheetPreviewWorkbook(prepared, index, output)));
      assert.deepEqual(outcomes.map(value => value.status), ['fulfilled', 'fulfilled']);
      assert.equal(await fs.readFile(outputs[0], 'utf8'), `${oldBytes}:sheet-0`);
      assert.equal(await fs.readFile(outputs[1], 'utf8'), `${oldBytes}:sheet-1`);
      assert.deepEqual(reads, [source]);
      assert.equal(await prepared.zip.file('xl/workbook.xml').async('string'), oldBytes);
      assert.equal((await fs.readdir(root)).filter(name => name.endsWith('.tmp')).length, 0);
    } finally { await fs.rm(root, { recursive: true, force: true }); }
  });
}
