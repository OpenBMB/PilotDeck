import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import test from 'node:test';
import { incompatibleGlibcVersions, verifyLinuxAbi } from './verify-linux-abi.mjs';

const versions = `Version symbols section '.gnu.version' contains 5 entries:
  000:   0 (*local*)       2 (GLIBC_2.40)
Version definition section '.gnu.version_d' contains 1 entry:
  000000: Rev: 1  Flags: none  Index: 2  Cnt: 1  Name: GLIBC_2.40
Version needs section '.gnu.version_r' contains 1 entry:
  000000: Version: 1  File: libc.so.6  Cnt: 3
  0x0010:   Name: GLIBC_2.2.5  Flags: none  Version: 3
  0x0020:   Name: GLIBC_2.9  Flags: none  Version: 4
  0x0030:   Name: GLIBC_2.31  Flags: none  Version: 5`;

test('readelf gate compares numeric needs and ignores provided symbols and unrelated libraries', () => {
  assert.deepEqual(incompatibleGlibcVersions(versions), []);
  assert.deepEqual(incompatibleGlibcVersions(`${versions}
  0x0040:   Name: GLIBC_2.32  Flags: none  Version: 6
  0x0050:   Name: GLIBC_2.34  Flags: none  Version: 7
  0x0060:   Name: GLIBC_2.34  Flags: none  Version: 8
  0x0070:   Name: GLIBC_ABI_DT_RELR  Flags: none  Version: 9
  0x0080:   Name: GLIBCXX_3.4.22  Flags: none  Version: 10`),
  ['GLIBC_2.32', 'GLIBC_2.34', 'GLIBC_ABI_DT_RELR']);
});

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'pilotdeck-abi-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, 'resources', 'runtime');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'loader.js'), 'GLIBC_2.34');
  return { root, dir };
}

function elf(machine) {
  const header = Buffer.alloc(20);
  header.writeUInt32BE(0x7f454c46);
  header[4] = 2;
  header[5] = 1;
  header.writeUInt16LE(machine, 18);
  return header;
}

test('installed app scan covers nested native modules and extensionless binaries for the selected CPU', t => {
  const { root, dir } = fixture(t);
  writeFileSync(join(dir, 'pty.node'), elf(62));
  writeFileSync(join(root, 'node'), elf(62));
  writeFileSync(join(dir, 'arm64.so'), elf(183));
  const scanned = [];
  const inspect = file => { scanned.push(basename(file)); return versions; };
  assert.equal(verifyLinuxAbi(root, 'x64', inspect), 2);
  assert.deepEqual(scanned.sort(), ['node', 'pty.node']);
  assert.throws(() => verifyLinuxAbi(root, 'arm64', () => `${versions}\n  Name: GLIBC_2.34`),
    /arm64\.so: GLIBC_2\.34/);
  assert.throws(() => verifyLinuxAbi(root, 'x64', () => { throw new Error('readelf failed'); }), /readelf failed/);
});

test('empty, unsupported or truncated payloads cannot silently pass the ABI gate', t => {
  const { root, dir } = fixture(t);
  assert.throws(() => verifyLinuxAbi(root, 'ia32'), /Unsupported Linux/);
  assert.throws(() => verifyLinuxAbi(root, 'arm64'), /No arm64 ELF binaries/);
  writeFileSync(join(dir, 'truncated'), elf(183).subarray(0, 10));
  assert.throws(() => verifyLinuxAbi(root, 'arm64'), /Truncated ELF header/);
});
