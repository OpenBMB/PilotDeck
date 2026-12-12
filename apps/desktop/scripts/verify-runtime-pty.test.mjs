import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('./build-runtime.mjs', import.meta.url), 'utf8');

test('the standalone macOS runtime gets the same permission repair as workspace installs', () => {
  const start = source.indexOf('  runPnpm([', source.indexOf('function prepareRuntimeTree('));
  const end = source.indexOf('  rmSync(runtimeRoot,', start);
  assert.ok(start >= 0 && end > start);
  const calls = [];
  const installRoot = '/desktop/.runtime-install';
  runInNewContext(source.slice(start, end), {
    process: { platform: 'darwin' }, installRoot, repoRoot: '/repo', installEnv: {},
    existsSync: file => file === join(installRoot, 'node_modules', 'node-pty', 'package.json'),
    resolve: join, withBundledNodeEnv: env => env, withBundledPlaywrightEnv: env => env,
    runPnpm(args, cwd) { calls.push([args[0], cwd]); },
    runRuntimeNode(args, cwd) { calls.push([args[0], cwd]); },
  });
  assert.deepEqual(calls, [
    ['install', installRoot],
    [join('/repo', 'ui', 'scripts', 'fix-node-pty.js'), installRoot],
  ]);
});

test('runtime staging probes a working PTY with the target Node on Linux and macOS', () => {
  const start = source.indexOf('  verifyRuntimeNativeModule("better-sqlite3", label, runtimeArch);');
  const end = source.indexOf('  verifyRuntimeModuleImport(', start);
  assert.ok(start >= 0 && end > start);
  for (const [platform, arch] of [['linux', 'arm64'], ['darwin', 'arm64'], ['darwin', 'x64'], ['win32', 'x64']]) {
    const probes = [];
    runInNewContext(source.slice(start, end), {
      process: { platform }, label: 'runtime', runtimeArch: arch, runtimeRoot: '/runtime', desktopRoot: '/desktop',
      resolve: join, verifyRuntimeNativeModule() {}, withBundledNodeEnv: () => ({}),
      spawnRuntimeNodeSync(args, options, target) { probes.push([target, options.cwd, ...args]); return { status: 0 }; },
    });
    assert.deepEqual(probes, platform === 'win32' ? [] : [
      [arch, '/runtime', join('/desktop', 'scripts', 'verify-runtime-pty.cjs'), '/runtime'],
    ], platform);
  }
});

const probe = fileURLToPath(new URL('./verify-runtime-pty.cjs', import.meta.url));
for (const scenario of ['success', 'missing-native', 'spawn-failure', 'wrong-output', 'only-in-parent']) {
  test(`runtime PTY probe: ${scenario}`, () => {
    const root = mkdtempSync(join(tmpdir(), 'pilotdeck-pty-'));
    try {
      const moduleRoot = join(root, 'node_modules', 'node-pty');
      mkdirSync(moduleRoot, { recursive: true });
      writeFileSync(join(root, 'package.json'), '{}');
      writeFileSync(join(moduleRoot, 'index.js'), scenario === 'missing-native'
        ? "require('./prebuilds/linux-arm64/pty.node');"
        : `exports.spawn = () => {
          ${scenario === 'spawn-failure' ? "throw new Error('spawn failed');" : ''}
          return {
            onData(cb) { setImmediate(() => cb(${JSON.stringify(scenario === 'wrong-output' ? 'unexpected' : 'pilotdeck-pty-ok')})); },
            onExit(cb) { setImmediate(() => cb({ exitCode: 0 })); },
            kill() {},
          };
        };`);
      const runtime = scenario === 'only-in-parent' ? join(root, 'runtime') : root;
      mkdirSync(runtime, { recursive: true });
      const result = spawnSync(process.execPath, [probe, runtime], {
        encoding: 'utf8', timeout: 15_000, env: { ...process.env, NODE_OPTIONS: '' },
      });
      assert.ifError(result.error);
      if (scenario === 'success') {
        assert.equal(result.status, 0, result.stderr);
        assert.match(result.stdout, /PASS/);
      } else {
        assert.equal(result.status, 1);
        assert.match(result.stderr, {
          'missing-native': /pty\.node/,
          'spawn-failure': /spawn failed/,
          'wrong-output': /AssertionError/,
          'only-in-parent': /Cannot find module.*node-pty/,
        }[scenario]);
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
}
