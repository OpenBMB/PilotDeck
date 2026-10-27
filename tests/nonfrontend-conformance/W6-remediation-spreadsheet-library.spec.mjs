import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const require = createRequire(path.resolve('ui/package.json'));
const ExcelJS = require('exceljs'), JSZip = require('jszip');
const file = 'ui/server/services/spreadsheetPreview.js';
const ast = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const names = ['createSpreadsheetPreviewError', 'escapeRegularExpression', 'normalizeDrawingNamespace', 'normalizeSpreadsheetPackage', 'loadInteractiveWorkbook'];
const nodes = ast.statements.filter(node => ts.isFunctionDeclaration(node) && names.includes(node.name?.text));
assert.equal(nodes.length, names.length);
const logs = [];
const load = vm.runInNewContext(nodes.map(node => node.getText(ast)).join('\n') + '\nloadInteractiveWorkbook;', {
  ExcelJS, JSZip, Error, Number, String, Object,
  SPREADSHEET_MAIN_NAMESPACE: 'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
  SPREADSHEET_DRAWING_NAMESPACE: 'http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing',
  logUiServerCatch: (...args) => logs.push(args),
});

for (const prefixed of [false, true]) {
  test(`Spreadsheet actual ExcelJS/JSZip byte load preserves workbook${prefixed ? ' through namespace fallback' : ''}`, async () => {
    const workbook = new ExcelJS.Workbook();
    const main = workbook.addWorksheet('original');
    main.getCell('A1').value = 'original value';
    main.getCell('B1').value = { formula: '1+2', result: 3 };
    main.mergeCells('A2:B2');
    workbook.addWorksheet('hidden').state = 'hidden';
    let bytes = Buffer.from(await workbook.xlsx.writeBuffer());
    if (prefixed) {
      const zip = await JSZip.loadAsync(bytes);
      for (const [name, entry] of Object.entries(zip.files)) {
        if (entry.dir || !name.endsWith('.xml')) continue;
        const xml = await entry.async('string');
        if (!xml.includes('xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"')) continue;
        zip.file(name, xml.replace('xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"',
          'xmlns:p="http://schemas.openxmlformats.org/spreadsheetml/2006/main"')
          .replace(/<(\/?)([A-Za-z_][\w.-]*)(?=[\s/>])/g, '<$1p:$2'));
      }
      bytes = await zip.generateAsync({ type: 'nodebuffer' });
    }
    const before = Buffer.from(bytes), logCount = logs.length;
    const restored = await load(bytes);
    assert.deepEqual(restored.worksheets.map(sheet => sheet.name), ['original', 'hidden']);
    assert.equal(restored.getWorksheet('hidden').state, 'hidden');
    assert.equal(restored.getWorksheet('original').getCell('A1').value, 'original value');
    assert.deepEqual(restored.getWorksheet('original').getCell('B1').value, { formula: '1+2', result: 3 });
    assert.deepEqual(restored.getWorksheet('original').model.merges, ['A2:B2']);
    assert.ok(bytes.equals(before));
    assert.equal(logs.length - logCount, prefixed ? 1 : 0);
  });
}
