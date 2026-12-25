import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import test from 'node:test';
import { includeRuntimeEntry } from './build-inputs.mjs';

test('desktop staging removes test suites and build metadata while preserving runtime inputs', t => {
  const root = mkdtempSync(join(tmpdir(), 'pilotdeck-runtime-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const source = join(root, 'source'), target = join(root, 'staged');
  const keep = ['dist/src/cli/pilotdeck.js', 'dist/src/extension/plugins/builtin/example/README.md',
    'ui/server/index.js', 'ui/server/services/testRunner.js', 'ui/shared/releaseArtifacts.js'];
  const omit = ['dist/tests/runtime/remote-worker.spec.js', 'dist/tests/fixtures/input.txt',
    'ui/server/services/desktopUpdates.spec.ts', 'ui/server/routes/uploads.test.js',
    'ui/server/test-support/symlink.js', 'ui/shared/format.test.ts', 'dist/src/index.js.map',
    'dist/src/index.d.ts', 'dist/tsconfig.tsbuildinfo'];
  for (const file of [...keep, ...omit]) {
    mkdirSync(dirname(join(source, file)), { recursive: true });
    writeFileSync(join(source, file), 'fixture');
  }
  cpSync(source, target, {
    recursive: true,
    filter: file => includeRuntimeEntry(relative(source, file).replaceAll('\\', '/')),
  });
  for (const file of keep) assert.ok(existsSync(join(target, file)), file);
  for (const file of [...omit, 'dist/tests', 'ui/server/test-support']) {
    assert.equal(existsSync(join(target, file)), false, file);
  }
});
