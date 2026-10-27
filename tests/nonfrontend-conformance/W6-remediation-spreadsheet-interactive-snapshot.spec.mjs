import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const file = 'ui/server/services/spreadsheetPreview.js';
const ast = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const names = ['createSpreadsheetPreviewError', 'loadInteractiveWorkbook', 'getSpreadsheetInteractivePreview', 'normalizeSpreadsheetPackage'];
const nodes = ast.statements.filter(node => ts.isFunctionDeclaration(node) && names.includes(node.name?.text));
assert.equal(nodes.length, names.length);

for (const fallback of [false, true]) {
  test(`Spreadsheet interactive ${fallback ? 'namespace fallback' : 'direct parser'} retains the prepared package`, async () => {
    assert.ok(process.env.W6_ARTIFACT_ROOT);
    const root = await fs.mkdtemp(path.join(process.env.W6_ARTIFACT_ROOT, 'spreadsheet-interactive-'));
    const source = path.join(root, 'normalized.xlsx');
    const original = '<p:workbook xmlns:p="http://schemas.openxmlformats.org/spreadsheetml/2006/main"/>', loads = [];
    let prepares = 0;
    class Workbook {
      constructor() {
        this.worksheets = [];
        this.xlsx = {
          readFile: async filePath => this.xlsx.load(await fs.readFile(filePath)),
          load: async bytes => {
            const value = bytes.toString(); loads.push(value);
            if (fallback && value.includes('<p:')) throw new Error('controlled prefixed parser rejection');
            const name = value.includes('replacement') ? 'replacement' : 'original';
            this.worksheets = [{ name, state: 'visible', properties: {}, getImages: () => [] }];
            return this;
          },
        };
      }
      getWorksheet(name) { return this.worksheets.find(sheet => sheet.name === name); }
    }
    const api = vm.runInNewContext(nodes.map(node => node.getText(ast).replace(/^export /, '')).join('\n') + '\ngetSpreadsheetInteractivePreview;', {
      Error, Promise, Object, Number, Map, Set, path, fsPromises: fs,
      withSpreadsheetSourceLock: (_source, callback) => callback(),
      ExcelJS: { Workbook }, SPREADSHEET_MAIN_NAMESPACE: 'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
      normalizeDrawingNamespace: xml => xml, escapeRegularExpression: value => value,
      logUiServerCatch() {},
      async prepareSpreadsheetWorkbook() {
        prepares++;
        await fs.writeFile(source, original);
        const workbookBytes = await fs.readFile(source);
        await fs.writeFile(source, 'replacement workbook');
        return { normalizedWorkbookPath: source, workbookBytes, cacheKey: 'opaque',
          workbook: { visibleSheets: [{ name: 'original', index: 0 }], activeSheetIndex: 0 } };
      },
      JSZip: { async loadAsync(bytes) {
        let xml = bytes.toString();
        return { files: { 'xl/workbook.xml': { dir: false, async: async () => xml } },
          file: (_name, value) => { xml = value; }, generateAsync: async () => xml };
      } },
      parseWorkbookThemeColors: () => ({}),
      worksheetToUniver: worksheet => ({ id: worksheet.name }),
      collectInteractivePreviewWarnings: () => [],
      getActiveVisibleSheetIndex: () => 0,
    });
    try {
      const result = await api(source);
      assert.equal(prepares, 1);
      assert.equal(result.sheets[0].name, 'original');
      assert.deepEqual(loads, fallback ? [original, '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"/>'] : [original]);
      assert.equal(await fs.readFile(source, 'utf8'), 'replacement workbook');
    } finally { await fs.rm(root, { recursive: true, force: true }); }
  });
}
