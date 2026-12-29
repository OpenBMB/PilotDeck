import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import verifier from './verify-python-runtime.cjs';
import { createHash } from 'node:crypto';
import { pythonPin, selectPythonTarget, pythonWheelTarget, verifyPythonArchive, pythonBuildIdentity, fetchPythonArchive, withPythonPreparation } from './prepare-python.mjs';

test('all supported native targets have fixed archives and hash-pinned Python 3.12 wheels', () => {
  assert.match(pythonPin.pythonVersion, /^3\.12\.\d+$/);
  for (const platform of ['win32', 'darwin', 'linux']) for (const arch of ['x64', 'arm64']) {
    const target = selectPythonTarget(platform, arch);
    if (platform === 'win32') assert.match(target.msvcp140Sha256, /^[a-f0-9]{64}$/);
    for (const asset of [target.python, target.uv]) assert.match(asset.sha256, /^[a-f0-9]{64}$/);
    assert.ok(target.python.name.includes(pythonPin.pythonVersion));
    const lock = readFileSync(new URL(`../../../scripts/python/requirements-${platform}-${arch}.txt`, import.meta.url), 'utf8');
    assert.match(lock, /numpy==/);
    assert.match(lock, /mcp==/);
    assert.match(lock, /--hash=sha256:/);
    assert.notEqual(pythonBuildIdentity(target, lock), pythonBuildIdentity(target, lock + '\n'));
  }
  assert.throws(() => selectPythonTarget('win32', 'ia32'), /Unsupported/);
});

test('wheel selection targets the deployment baseline while retaining the pinned native CPU', () => {
  for (const [arch, cpu] of [['x64', 'x86_64'], ['arm64', 'aarch64']]) {
    assert.deepEqual(pythonWheelTarget(selectPythonTarget('linux', arch)), { platform: `${cpu}-manylinux_2_31` });
    assert.deepEqual(pythonWheelTarget(selectPythonTarget('darwin', arch)), {
      platform: `${cpu}-apple-darwin`, macosDeploymentTarget: '13.0',
    });
    assert.deepEqual(pythonWheelTarget(selectPythonTarget('win32', arch)), { platform: `${cpu}-pc-windows-msvc` });
  }
});

test('changing the wheel baseline invalidates a staged Python runtime even with the same lock', () => {
  const linux = selectPythonTarget('linux', 'x64');
  const mac = selectPythonTarget('darwin', 'arm64');
  assert.notEqual(pythonBuildIdentity(linux, 'lock'), pythonBuildIdentity(linux, 'lock', { platform: 'x86_64-manylinux_2_34' }));
  assert.notEqual(pythonBuildIdentity(mac, 'lock'), pythonBuildIdentity(mac, 'lock', {
    ...pythonWheelTarget(mac), macosDeploymentTarget: '14.0',
  }));
});

test('Windows verification rejects missing or incorrect app-local VC++ libraries before running Python', t => {
  const root = mkdtempSync(join(tmpdir(), 'pilotdeck-msvcp-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'python'));
  writeFileSync(join(root, 'manifest.json'), JSON.stringify({
    schemaVersion: 1, platform: 'win32', arch: 'arm64', version: pythonPin.pythonVersion, modules: ['pymupdf'],
  }));
  const verify = () => verifier.verifyPythonRuntime(root, 'win32', 'arm64');
  assert.throws(verify, /msvcp140.dll/);
  writeFileSync(join(root, 'python', 'msvcp140.dll'), 'wrong payload');
  assert.throws(verify, /msvcp140.dll/);
});

test('archive integrity rejects tampering before extraction', () => {
  const bytes = Buffer.from('synthetic archive');
  const asset = { name: 'python.tar.gz', sha256: createHash('sha256').update(bytes).digest('hex') };
  verifyPythonArchive(bytes, asset);
  assert.throws(() => verifyPythonArchive(Buffer.from('tampered'), asset), /checksum mismatch/);
});

test('runtime inputs overlap and both must finish successfully before staging', async t => {
  const root = mkdtempSync(join(tmpdir(), 'pilotdeck-runtime-inputs-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'scripts'));
  const script = join(root, 'scripts', 'prepare-python.mjs');
  writeFileSync(script, `
    import { existsSync, writeFileSync } from 'node:fs';
    import { setTimeout as delay } from 'node:timers/promises';
    writeFileSync('started', '');
    for (let i = 0; i < 200 && !existsSync('built'); i++) await delay(25);
    if (!existsSync('built')) process.exit(1);
    writeFileSync('prepared', '');
  `);
  await withPythonPreparation(root, async () => {
    const started = join(root, 'started');
    for (let i = 0; i < 200 && !existsSync(started); i++) await delay(25);
    assert.ok(existsSync(started), 'Python must start before the build finishes');
    writeFileSync(join(root, 'built'), '');
  });
  assert.ok(existsSync(join(root, 'prepared')));
  rmSync(join(root, 'prepared'));
  await assert.rejects(withPythonPreparation(root, () => { throw new Error('build failed'); }), /build failed/);
  assert.ok(existsSync(join(root, 'prepared')), 'Failed builds still wait for Python');
  writeFileSync(script, 'process.exit(7)');
  await assert.rejects(withPythonPreparation(root, () => {}), /Python preparation failed \(7\)/);
});

test('Python archive cache reuses only verified downloads and repairs bad entries', async t => {
  const root = mkdtempSync(join(tmpdir(), 'pilotdeck-python-cache-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const cache = join(root, 'cache');
  const asset = { name: 'uv.zip', sha256: createHash('sha256').update('valid').digest('hex') };
  const cached = join(cache, asset.name);
  const archive = join(root, asset.name);
  let downloads = 0;
  const fetch = () => fetchPythonArchive(asset, 'unused', archive, cache, (_, path) => {
    downloads++;
    writeFileSync(path, 'valid');
  });
  await fetch();
  rmSync(archive);
  await fetch();
  assert.equal(downloads, 1);
  assert.equal(readFileSync(archive, 'utf8'), 'valid');
  writeFileSync(cached, 'bad');
  await fetch();
  assert.equal(downloads, 2);
  assert.equal(readFileSync(cached, 'utf8'), 'valid');
  rmSync(cached);
  await assert.rejects(fetchPythonArchive(asset, 'unused', archive, cache,
    (_, path) => writeFileSync(path, 'bad')), /checksum mismatch/);
  assert.ok(!existsSync(cached));
});
