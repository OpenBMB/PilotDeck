import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { auditDeployment, inspectApp, minimumVersion } from './verify-mac-deployment.mjs';

const modern = (version, platform = 'MACOS') => [
  'Load command 6', '      cmd LC_BUILD_VERSION', '  cmdsize 32',
  ' platform ' + platform, '    minos ' + version, '      sdk 26.0', '   ntools 1',
].join('\n');

test('uses the minimum OS rather than the linked SDK and handles legacy macOS load commands', () => {
  assert.equal(minimumVersion(modern('12.0')), '12.0');
  assert.equal(minimumVersion(modern('13.1', '1')), '13.1');
  assert.equal(minimumVersion('cmd LC_VERSION_MIN_MACOSX\n cmdsize 16\n version 11.0\n sdk 14.0'), '11.0');
  assert.throws(() => minimumVersion(modern('12.0', 'IOS')), /No minimum/);
  assert.throws(() => minimumVersion('cmd LC_UUID\ncmdsize 24'), /No minimum/);
});

test('reads minos after the SDK in LLVM output without treating the SDK as the target', () => {
  const llvm = 'cmd LC_BUILD_VERSION\n  cmdsize 32\n platform 1\n      sdk 26.0\n    minos 13.0\n   ntools 1';
  assert.equal(minimumVersion(llvm), '13.0');
  assert.equal(minimumVersion(llvm.replace('26.0', 'n/a')), '13.0');
  assert.throws(() => minimumVersion(llvm.replace('minos 13.0', '')), /No minimum/);
  assert.throws(() => minimumVersion(llvm.replace('platform 1', 'platform 2')), /No minimum/);
});

test('only the Apple Silicon slice counts, including helpers with spaces and trailing parentheses', () => {
  const root = resolve('Fixture App.app');
  const bin = join(root, 'Contents', 'MacOS', 'PilotDeck');
  const node = join(root, 'Contents', 'Resources', 'node', 'bin', 'node');
  const driver = join(root, 'PilotDeck Computer Use.app', 'cua-driver');
  const helper = join('Contents', 'Frameworks', 'PilotDeck Helper (GPU).app', 'Contents', 'MacOS', 'PilotDeck Helper (GPU)');
  const paths = [bin, node, driver, join(root, 'arm64.so'), join(root, 'linux.node'), join(root, 'universal.dylib'), join(root, helper)];
  const inspect = (tool, args) => {
    if (tool === '/usr/bin/file') return [
      bin + ': Mach-O 64-bit executable arm64', node + ':    Mach-O 64-bit executable arm64',
      join(root, helper) + ': Mach-O 64-bit executable arm64',
      driver + ': Mach-O universal binary with 2 architectures: [x86_64] [arm64]',
      paths[5] + ': Mach-O universal binary with 2 architectures',
      paths[5] + ' (for architecture arm64): Mach-O 64-bit dynamically linked shared library',
      paths[3] + ': Mach-O 64-bit bundle x86_64', paths[4] + ': ELF 64-bit LSB shared object',
    ].join('\n');
    assert.equal(tool, '/usr/bin/otool');
    assert.deepEqual(args.slice(0, -1), ['-arch', 'arm64', '-m', '-l']);
    assert.ok(paths.includes(args.at(-1)), 'otool must receive the entire binary path');
    return modern(args.at(-1) === driver ? '14.0' : '12.0');
  };
  const versions = inspectApp(root, paths, inspect);
  assert.equal(versions.size, 5);
  assert.equal(versions.get(helper), '12.0');
  assert.equal(versions.get('universal.dylib'), '12.0');
  assert.deepEqual(auditDeployment(versions), [join('PilotDeck Computer Use.app', 'cua-driver') + ': 14.0']);
  assert.throws(() => inspectApp(root, [bin], inspect), /Missing arm64 deployment metadata/);
});

test('Ventura is a compatibility target and the supported Sonoma baseline stays enforced', () => {
  assert.deepEqual(auditDeployment([['node', '13.0.0'], ['pty.node', '13.1']]), ['pty.node: 13.1']);
  assert.throws(() => auditDeployment([['Python', '14.0.1'], ['native.dylib', '15.0']]),
    /Python: 14\.0\.1\nnative\.dylib: 15\.0/);
});
