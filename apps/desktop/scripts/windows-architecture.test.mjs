import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import architecture from './windows-architecture.cjs';

test('Windows packaging rejects retired targets before runtime preparation', () => {
  const check = fileURLToPath(new URL('./check-windows-build-host.mjs', import.meta.url));
  for (const target of ['arm64', 'ia32']) {
    const result = spawnSync(process.execPath, [check, target], { encoding: 'utf8' });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /only published for x64/);
  }
  const x64 = spawnSync(process.execPath, [check, 'x64'], { encoding: 'utf8' });
  assert.equal(x64.status === 0, process.platform === 'win32' && process.arch === 'x64');
});

for (const [arch, machine] of [['x64', 0x8664], ['arm64', 0xaa64], ['ia32', 0x14c]]) {
  test(`identifies ${arch} executable headers instead of trusting filenames`, () => {
    const bytes = Buffer.alloc(128);
    bytes.writeUInt16LE(0x5a4d, 0);
    bytes.writeUInt32LE(80, 0x3c);
    bytes.writeUInt32LE(0x4550, 80);
    bytes.writeUInt16LE(machine, 84);
    assert.equal(architecture.peArchitecture(bytes), arch);
  });
}

test('rejects truncated, invalid and unsupported executable headers', () => {
  for (const length of [0, 10, 63, 64]) assert.throws(() => architecture.peArchitecture(Buffer.alloc(length)));
  const bytes = Buffer.alloc(128);
  bytes.writeUInt16LE(0x5a4d, 0);
  bytes.writeUInt32LE(0xffffffff, 0x3c);
  assert.throws(() => architecture.peArchitecture(bytes), /Invalid PE header/);
  bytes.writeUInt32LE(80, 0x3c);
  bytes.writeUInt32LE(0x4550, 80);
  assert.throws(() => architecture.peArchitecture(bytes), /Unsupported PE architecture/);
});

test('uses the official Portable Git archive for each Windows architecture', () => {
  assert.equal(architecture.portableGitArchive('2.51.2', 'x64'), 'PortableGit-2.51.2-64-bit.7z.exe');
  assert.equal(architecture.portableGitArchive('2.51.2', 'arm64'), 'PortableGit-2.51.2-arm64.7z.exe');
  assert.throws(() => architecture.portableGitArchive('2.51.2', 'ia32'), /Unsupported Windows architecture/);
});
