import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const file = 'ui/server/services/spreadsheetPreview.js';
const ast = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const names = ['createSpreadsheetPreviewError', 'withPreviewLock', 'prepareSpreadsheetWorkbook'];
const selected = ast.statements.filter(node => ts.isFunctionDeclaration(node) && names.includes(node.name?.text));
assert.equal(selected.length, names.length);
const source = selected.map(node => node.getText(ast)).join('\n');
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };

function fixture() {
  let bytes = 'old', conversions = 0, reads = 0, holdRead = false, failConversion = false;
  const reading = deferred(), releaseRead = deferred(), converting = deferred(), releaseConversion = deferred();
  const calls = [];
  const normalized = '/controlled/cache/opaque/spreadsheet/normalized.xlsx';
  const fsPromises = {
    async stat(filePath) {
      if (filePath === '/controlled/source.ods') return { isFile: () => true, size: 42, mtimeMs: 1 };
      assert.equal(filePath, normalized);
      return { isFile: () => bytes !== null };
    },
    async mkdir() {},
    async rm(filePath) { calls.push(['rm', filePath]); if (filePath === normalized) bytes = null; },
    async readFile(filePath) {
      assert.equal(filePath, normalized); reads += 1;
      if (holdRead && reads === 1) { reading.resolve(); await releaseRead.promise; }
      if (bytes === null) throw new Error('normalized file disappeared');
      return bytes;
    },
  };
  const api = vm.runInNewContext(source + '\nprepareSpreadsheetWorkbook;', {
    path, Error, Map, Promise, Set,
    crypto: { createHash(algorithm) {
      assert.equal(algorithm, 'sha256');
      return { update() { return this; }, digest() { return 'opaque'; } };
    } },
    OFFICE_PREVIEW_CACHE_DIR: '/controlled/cache',
    SPREADSHEET_PREVIEW_EXTENSIONS: new Set(['ods', 'xlsx']),
    spreadsheetPreviewLocks: new Map(),
    fsPromises,
    JSZip: { async loadAsync(value) { return { file(name) {
      assert.equal(name, 'xl/workbook.xml'); return { async: async () => value };
    } }; } },
    parseSpreadsheetWorkbookXml: value => ({ value }),
    logUiServerCatch() {},
    async convertSpreadsheetToXlsx() {
      conversions += 1; converting.resolve(); await releaseConversion.promise;
      if (failConversion) throw new Error('conversion failed');
      bytes = 'new';
    },
  });
  return { run: options => api('/controlled/source.ods', options), calls, reading, releaseRead, converting, releaseConversion,
    holdRead() { holdRead = true; }, failConversion() { failConversion = true; },
    get bytes() { return bytes; }, get conversions() { return conversions; } };
}

test('Spreadsheet forced normalization preserves a workbook admitted to an earlier reader', async () => {
  const f = fixture(); f.holdRead();
  const first = f.run().then(value => ({ value }), error => ({ error }));
  await f.reading.promise;
  const refresh = f.run({ force: true }).then(value => ({ value }), error => ({ error }));
  await f.converting.promise;
  f.releaseRead.resolve();
  const original = await first;
  f.releaseConversion.resolve();
  const updated = await refresh;
  assert.equal(original.error, undefined);
  assert.equal(original.value.workbook.value, 'old');
  assert.equal(updated.error, undefined);
  assert.equal(updated.value.workbook.value, 'new');
  assert.equal(f.conversions, 1);
});

test('Spreadsheet failed forced normalization preserves the existing published workbook for retry', async () => {
  const f = fixture(); f.failConversion();
  const refresh = f.run({ force: true });
  const observed = refresh.catch(error => error);
  await f.converting.promise; f.releaseConversion.resolve();
  assert.equal((await observed).message, 'conversion failed');
  assert.equal(f.bytes, 'old');
  assert.equal((await f.run()).workbook.value, 'old');
});

test('Spreadsheet cache hit avoids conversion and overlapping forced refreshes share original lock', async () => {
  const f = fixture();
  assert.equal((await f.run()).workbook.value, 'old');
  assert.equal(f.conversions, 0);
  const first = f.run({ force: true }), second = f.run({ force: true });
  await f.converting.promise; f.releaseConversion.resolve();
  assert.equal((await first).workbook.value, 'new');
  assert.equal((await second).workbook.value, 'new');
  assert.equal(f.conversions, 1);
});

test('Spreadsheet original native conversion publishes by rename and keeps old bytes on conversion failure', async () => {
  assert.ok(process.env.W6_ARTIFACT_ROOT);
  const root = await fs.mkdtemp(path.join(process.env.W6_ARTIFACT_ROOT, 'spreadsheet-native-'));
  const output = path.join(root, 'normalized.xlsx');
  const convertNode = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'convertSpreadsheetToXlsx');
  assert.ok(convertNode);
  let fail = true, held = false;
  const converting = deferred(), release = deferred();
  const spaces = [];
  const convert = vm.runInNewContext(selected[0].getText(ast) + '\n' + convertNode.getText(ast) + '\nconvertSpreadsheetToXlsx;', {
    Error, Promise, path, fsPromises: fs, process,
    pathToFileURL: value => ({ href: 'file://' + value }),
    LIBREOFFICE_TIMEOUT_MS: 100,
    logUiServerCatch() {},
    getLibreOfficeStatus: async () => ({ available: true, binaryPath: '/controlled/no-executable' }),
    async createLibreOfficeConversionWorkspace() {
      const tempDir = await fs.mkdtemp(path.join(root, 'convert-'));
      const profileDir = await fs.mkdtemp(path.join(root, 'profile-'));
      spaces.push(tempDir, profileDir); return { tempDir, profileDir };
    },
    async execFileAsync(binary, args, options) {
      assert.equal(binary, '/controlled/no-executable'); assert.equal(options.timeout, 100);
      if (fail) throw new Error('controlled conversion failure');
      await fs.writeFile(path.join(args[args.indexOf('--outdir') + 1], 'converted.xlsx'), 'new native bytes');
      if (held) { converting.resolve(); await release.promise; }
      return { stdout: '', stderr: '' };
    },
  });
  try {
    await fs.writeFile(output, 'old native bytes');
    await assert.rejects(convert('/controlled/source.ods', output, root), /controlled conversion failure/);
    assert.equal(await fs.readFile(output, 'utf8'), 'old native bytes');
    fail = false; held = true;
    const task = convert('/controlled/source.ods', output, root);
    await converting.promise;
    assert.equal(await fs.readFile(output, 'utf8'), 'old native bytes');
    release.resolve(); await task;
    assert.equal(await fs.readFile(output, 'utf8'), 'new native bytes');
    for (const directory of spaces) await assert.rejects(fs.stat(directory), error => error.code === 'ENOENT');
    assert.deepEqual(await fs.readdir(root), ['normalized.xlsx']);
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});
