import assert from 'node:assert/strict';
import { promises as fs, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync('ui/server/services/officePreview.js', 'utf8');
const ast = ts.createSourceFile('officePreview.js', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const compiled = ast.statements.filter(node => !ts.isImportDeclaration(node))
  .map(node => node.getText(ast).replace(/^export /, '')).join('\n');
const artifactRoot = process.env.W6_ARTIFACT_ROOT;
assert.ok(artifactRoot, 'W6 snapshot runner required');

async function fixture(t, { failConversion = false, failCleanup = false, seedCache = false } = {}) {
  const root = await fs.mkdtemp(path.join(artifactRoot, 'office-cleanup-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const cacheDir = path.join(root, 'cache'), lockDir = `${cacheDir}.lock`;
  if (seedCache) { await fs.mkdir(cacheDir); await fs.writeFile(path.join(cacheDir, 'existing.pdf'), 'cached'); }
  const calls = []; let released = false, conversions = 0;
  const successor = ['convert-successor', 'successor.tmp'];
  const io = { ...fs, async rm(file, options) {
    calls.push(['rm', file, released]);
    if (file === lockDir) {
      await fs.rm(file, options); released = true;
      await fs.mkdir(path.join(cacheDir, successor[0]), { recursive: true });
      await fs.writeFile(path.join(cacheDir, successor[1]), 'next-owner');
      return;
    }
    if (failCleanup && path.basename(file).startsWith('convert-') && path.basename(file) !== successor[0]) throw new Error('controlled cleanup failure');
    return fs.rm(file, options);
  } };
  const api = vm.runInNewContext(compiled + '\n({convertOfficeDocumentToPdfWithCache});', {
    fsPromises: io, fs: {}, os: { tmpdir: () => root }, path, pathToFileURL,
    crypto: { createHash() { assert.fail('cache identity computation excluded'); } },
    process: { env: {}, pid: process.pid, platform: process.platform },
    logUiServerCatch() {}, console: { warn() {} }, setTimeout,
    readPilotDeckConfigFile() { assert.fail('config discovery excluded'); },
    isPathInsideOrEqual(parent, target) { const relative = path.relative(parent, target); return relative === '' || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative)); },
    execFile() { assert.fail('native child excluded'); },
    promisify: () => async (_binary, args) => {
      conversions++;
      if (failConversion) throw new Error('controlled conversion failure');
      const output = args[args.indexOf('--outdir') + 1];
      await fs.writeFile(path.join(output, 'preview.pdf'), 'controlled-output');
      return { stdout: 'controlled', stderr: '' };
    },
  });
  return { root, cacheDir, lockDir, calls, successor, conversions: () => conversions,
    run: force => api.convertOfficeDocumentToPdfWithCache({ binary: '/controlled/soffice', cacheDir, force, resolvedSourcePath: path.join(root, 'source.docx') }) };
}

test('Office cleanup never removes a successor workspace admitted after directory lock release', async t => {
  const f = await fixture(t);
  assert.equal(await f.run(false), path.join(f.cacheDir, 'preview.pdf'));
  assert.equal(f.conversions(), 1);
  assert.equal(await fs.readFile(path.join(f.cacheDir, 'successor.tmp'), 'utf8'), 'next-owner');
  assert.ok((await fs.stat(path.join(f.cacheDir, 'convert-successor'))).isDirectory());
  assert.deepEqual(f.calls.filter(([op, file, released]) => op === 'rm' && released && file !== f.lockDir), [], 'retired cleanup cannot touch successor paths');
});

test('Office conversion failure releases lock after cleanup and preserves successor paths', async t => {
  const f = await fixture(t, { failConversion: true });
  await assert.rejects(f.run(false), /controlled conversion failure/);
  assert.equal(await fs.readFile(path.join(f.cacheDir, 'successor.tmp'), 'utf8'), 'next-owner');
  assert.ok((await fs.stat(path.join(f.cacheDir, 'convert-successor'))).isDirectory());
});

test('Office cleanup failure still releases lock without touching admitted successor', async t => {
  const f = await fixture(t, { failCleanup: true });
  assert.equal(await f.run(false), path.join(f.cacheDir, 'preview.pdf'));
  assert.equal(await fs.readFile(path.join(f.cacheDir, 'successor.tmp'), 'utf8'), 'next-owner');
  assert.equal(f.calls.filter(([, file]) => file === f.lockDir).length, 1);
});

test('Office existing cached PDF reuses original result without acquiring or releasing lock', async t => {
  const f = await fixture(t, { seedCache: true });
  assert.equal(await f.run(false), path.join(f.cacheDir, 'existing.pdf'));
  assert.equal(f.conversions(), 0);
  assert.deepEqual(f.calls, []);
});

test('Office forced conversion replaces cached output then retires cleanup before release', async t => {
  const f = await fixture(t, { seedCache: true });
  assert.equal(await f.run(true), path.join(f.cacheDir, 'preview.pdf'));
  assert.equal(f.conversions(), 1);
  assert.equal(await fs.readFile(path.join(f.cacheDir, 'preview.pdf'), 'utf8'), 'controlled-output');
  await assert.rejects(fs.stat(path.join(f.cacheDir, 'existing.pdf')), { code: 'ENOENT' });
  assert.equal(await fs.readFile(path.join(f.cacheDir, 'successor.tmp'), 'utf8'), 'next-owner');
  assert.equal(f.calls.filter(([, file]) => file === f.lockDir).length, 1);
});
