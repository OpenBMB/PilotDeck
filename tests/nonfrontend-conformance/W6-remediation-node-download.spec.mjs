import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const file = 'apps/desktop/scripts/download-node.mjs';
const source = readFileSync(file, 'utf8');
const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const compiled = ast.statements.filter(node => !ts.isImportDeclaration(node)).map(node => node.getText(ast)).join('\n')
  .replaceAll('import.meta.url', JSON.stringify('file:///controlled/apps/desktop/scripts/download-node.mjs'));
async function fixture({ platform = 'linux', cached = true, cachedArch = 'arm64', freshArch = 'arm64',
  cachedVersion = 'v22.23.1', freshVersion = 'v22.23.1', versionStatus = 0, requestedArch = 'arm64', elf = 'valid', readFailure } = {}) {
  const calls = [], logs = []; let installed = false, exit;
  const context = {
    Buffer,
    dirname: path.dirname, join: path.join, resolve: path.resolve, fileURLToPath,
    process: { env: { PILOTDECK_DESKTOP_NODE_ARCH: requestedArch }, arch: 'x64', platform,
      exit(code) { exit = code; throw Object.assign(new Error('controlled exit'), { exit: true }); } },
    console: { log(value) { logs.push(value); } },
    existsSync(file) { calls.push(['exists', file]); return file.endsWith('archive.tar.gz') || (file.endsWith('/node') || file.endsWith('node.exe')) && (cached || installed); },
    rmSync(file) { calls.push(['rm', file]); }, mkdirSync(file) { calls.push(['mkdir', file]); },
    chmodSync(file, mode) { calls.push(['chmod', file, mode]); }, renameSync(from, to) { calls.push(['rename', from, to]); installed = true; },
    openSync(file) { calls.push(['open', file]); return 42; }, closeSync(fd) { calls.push(['close', fd]); },
    readSync(_fd, bytes) {
      if (readFailure) throw readFailure;
      bytes.writeUInt32BE(0x7f454c46); bytes[4] = 2; bytes[5] = 1;
      bytes.writeUInt16LE((installed ? freshArch : cachedArch) === 'x64' ? 62 : 183, 18);
      if (elf === 'magic') bytes[0] = 0;
      if (elf === 'class') bytes[4] = 1;
      if (elf === 'endian') bytes[5] = 2;
      return elf === 'short' ? 10 : 20;
    },
    spawnSync(command, args) {
      calls.push(['spawn', command, args]);
      const arch = installed ? freshArch : cachedArch;
      if (args[0] === '--version') return { stdout: installed ? freshVersion : cachedVersion, status: versionStatus };
      if (args[0] === '-p') return { stdout: arch + '\n', status: 0 };
      if (command === 'lipo') return { stdout: arch === 'x64' ? 'x86_64' : arch, status: 0 };
      if (command === 'tar') return { status: 0 };
      assert.fail('Unexpected command: ' + command);
    },
    resolveDownloadSource() { calls.push(['archive']); return { type: 'archive', source: 'fixture', path: '/controlled/archive.tar.gz' }; },
    downloadToFile() { assert.fail('network download excluded'); },
    architecture: { executableArchitecture() { return installed ? freshArch : cachedArch; } },
  };
  let failure;
  try { await vm.runInNewContext('(async()=>{\n' + compiled + '\n})()', context, { filename: file }); }
  catch (error) { if (!error.exit) failure = error; }
  return { calls, logs, failure, exit };
}

test('Linux wrong-architecture cached Node cannot be reused for a different requested target', async () => {
  const f = await fixture({ cachedArch: 'x64' });
  assert.equal(f.failure, undefined);
  assert.equal(f.exit, undefined, 'mismatched cache must continue to selected archive');
  assert.equal(f.calls.filter(([name]) => name === 'archive').length, 1);
  assert.ok(f.logs.some(line => line.includes('bundled Node ready')));
});

test('Fresh Node with wrong architecture refuses ready publication', async () => {
  const f = await fixture({ cached: false, freshArch: 'x64' });
  assert.match(f.failure?.message ?? '', /Bundled Node.*match/);
  assert.equal(f.logs.some(line => line.includes('bundled Node ready')), false);
});

test('Fresh Node with wrong version refuses ready publication', async () => {
  const f = await fixture({ cached: false, freshVersion: 'v20.0.0' });
  assert.match(f.failure?.message ?? '', /Bundled Node.*match/);
  assert.equal(f.logs.some(line => line.includes('bundled Node ready')), false);
});

test('Failed cached Node probe cannot authorize reuse from matching stdout', async () => {
  const f = await fixture({ versionStatus: 1 });
  assert.equal(f.exit, undefined);
  assert.equal(f.logs.some(line => line.includes('already present')), false);
});

test('Matching Node cache reuses selected Linux macOS and Windows target without archive acquisition', async () => {
  for (const platform of ['linux', 'darwin', 'win32']) {
    const f = await fixture({ platform });
    assert.equal(f.failure, undefined); assert.equal(f.exit, 0);
    assert.equal(f.calls.some(([name]) => name === 'archive'), false);
    assert.ok(f.logs.some(line => line.includes('already present')));
  }
});

test('Matching fresh Node validates then reports original ready and pruning behavior', async () => {
  for (const platform of ['linux', 'darwin', 'win32']) {
    const f = await fixture({ cached: false, platform });
    assert.equal(f.failure, undefined);
    assert.ok(f.logs.some(line => line.includes('bundled Node ready')));
    assert.equal(f.calls.filter(([name]) => name === 'rename').length, 1);
    assert.ok(f.calls.some(([name, file]) => name === 'rm' && file.endsWith(platform === 'win32' ? '/npm' : '/bin/npm')));
  }
});

test('Linux ELF admission rejects truncated wrong-magic class or byte-order records and releases descriptor', async () => {
  for (const elf of ['short', 'magic', 'class', 'endian']) {
    const f = await fixture({ cached: false, elf });
    assert.match(f.failure?.message ?? '', /Bundled Node.*match/);
    assert.equal(f.calls.filter(([name]) => name === 'open').length, 1);
    assert.equal(f.calls.filter(([name]) => name === 'close').length, 1);
    assert.equal(f.logs.some(line => line.includes('bundled Node ready')), false);
  }
});

test('Linux ELF read failure preserves original cause and releases descriptor', async () => {
  const failure = new Error('controlled read');
  const f = await fixture({ cached: false, readFailure: failure });
  assert.equal(f.failure, failure);
  assert.equal(f.calls.filter(([name]) => name === 'close').length, 1);
});

test('Selected x64 Linux target is accepted from its ELF machine identity', async () => {
  const f = await fixture({ cached: false, requestedArch: 'x64', freshArch: 'x64' });
  assert.equal(f.failure, undefined);
  assert.ok(f.logs.some(line => line.includes('bundled Node ready')));
});

test('Unsupported requested Node architecture refuses before filesystem or process acquisition', async () => {
  const f = await fixture({ requestedArch: 'invalid' });
  assert.match(f.failure.message, /Unsupported platform/);
  assert.deepEqual(f.calls, []);
});
