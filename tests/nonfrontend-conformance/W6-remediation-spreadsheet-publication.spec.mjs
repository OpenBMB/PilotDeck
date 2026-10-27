import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const file = 'ui/server/services/spreadsheetPreview.js';
const ast = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const names = ['createSpreadsheetPreviewError', 'convertSpreadsheetToXlsx', 'createSheetPreviewWorkbook'];
const nodes = ast.statements.filter(node => ts.isFunctionDeclaration(node) && names.includes(node.name?.text));
assert.equal(nodes.length, names.length);

for (const kind of ['normalize', 'sheet']) {
  test(`Spreadsheet ${kind} rename failure removes its candidate and preserves published bytes and original error`, async () => {
    assert.ok(process.env.W6_ARTIFACT_ROOT);
    const root = await fs.mkdtemp(path.join(process.env.W6_ARTIFACT_ROOT, 'spreadsheet-publication-'));
    const output = path.join(root, 'published.xlsx');
    const failure = new Error('controlled rename failure');
    const logs = [];
    const cleanupFailure = new Error('controlled cleanup failure');
    let failRename = true, failCleanup = false, renames = 0;
    const fsPromises = new Proxy(fs, { get(target, key) {
      if (key === 'rm') return async (filePath, options) => {
        if (failCleanup && filePath.endsWith('.tmp')) throw cleanupFailure;
        return fs.rm(filePath, options);
      };
      if (key === 'rename') return async (from, to) => {
        renames++;
        assert.equal(to, output);
        assert.equal(await fs.readFile(output, 'utf8'), 'old published bytes');
        assert.equal(await fs.readFile(from, 'utf8'), 'new candidate bytes');
        if (failRename) throw failure;
        return fs.rename(from, to);
      };
      return target[key];
    } });
    const api = vm.runInNewContext(nodes.map(node => node.getText(ast)).join('\n')
      + '\n({convertSpreadsheetToXlsx, createSheetPreviewWorkbook});', {
      Error, Promise, path, process, fsPromises, Date: { now: () => 7 },
      pathToFileURL: value => ({ href: 'file://' + value }),
      LIBREOFFICE_TIMEOUT_MS: 100,
      logUiServerCatch: (...args) => logs.push(args),
      getLibreOfficeStatus: async () => ({ available: true, binaryPath: '/controlled/no-executable' }),
      async createLibreOfficeConversionWorkspace() {
        return { tempDir: await fs.mkdtemp(path.join(root, 'convert-')),
          profileDir: await fs.mkdtemp(path.join(root, 'profile-')) };
      },
      async execFileAsync(_binary, args) {
        await fs.writeFile(path.join(args[args.indexOf('--outdir') + 1], 'converted.xlsx'), 'new candidate bytes');
        return { stdout: '', stderr: '' };
      },
      JSZip: { async loadAsync(bytes) {
        assert.equal(bytes.toString(), 'source package bytes');
        return { file(name, value) {
          assert.equal(name, 'xl/workbook.xml');
          if (value !== undefined) { assert.equal(value, 'selected workbook XML'); return; }
          return { async: async () => 'original workbook XML' };
        }, generateAsync: async () => 'new candidate bytes' };
      } },
      createSingleVisibleSheetWorkbookXml: (xml, index) => {
        assert.equal(xml, 'original workbook XML'); assert.equal(index, 2); return 'selected workbook XML';
      },
    });
    try {
      const source = path.join(root, 'source.xlsx');
      await fs.writeFile(source, 'source package bytes');
      await fs.writeFile(output, 'old published bytes');
      const run = () => kind === 'normalize'
        ? api.convertSpreadsheetToXlsx(source, output, root)
        : api.createSheetPreviewWorkbook({ normalizedWorkbookPath: source, workbookBytes: Buffer.from('source package bytes') }, 2, output);
      await assert.rejects(run(), error => error === failure);
      assert.equal(await fs.readFile(output, 'utf8'), 'old published bytes');
      assert.deepEqual((await fs.readdir(root)).sort(), ['published.xlsx', 'source.xlsx']);
      failRename = false;
      await run();
      assert.equal(await fs.readFile(output, 'utf8'), 'new candidate bytes');
      assert.equal(renames, 2);
      assert.deepEqual((await fs.readdir(root)).sort(), ['published.xlsx', 'source.xlsx']);
      assert.equal(logs.length, 0);

      await fs.writeFile(output, 'old published bytes');
      failRename = true; failCleanup = true;
      await assert.rejects(run(), error => error === failure);
      assert.equal(await fs.readFile(output, 'utf8'), 'old published bytes');
      assert.equal(logs.length, 1);
      assert.equal(logs[0][1], cleanupFailure);
      failCleanup = false;
      const candidatePath = `${output}.${process.pid}.7.tmp`;
      assert.equal(await fs.readFile(candidatePath, 'utf8'), 'new candidate bytes');
      await fs.writeFile(candidatePath, 'unowned collision bytes');
      const beforeCollision = renames;
      await assert.rejects(run(), error => error.code === 'EEXIST');
      assert.equal(renames, beforeCollision);
      assert.equal(await fs.readFile(candidatePath, 'utf8'), 'unowned collision bytes');
      assert.equal(await fs.readFile(output, 'utf8'), 'old published bytes');
    } finally { await fs.rm(root, { recursive: true, force: true }); }
  });
}
