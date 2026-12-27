import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('postinstall repairs the invoking workspace and leaves executable helpers alone', t => {
  const root = mkdtempSync(join(tmpdir(), 'pilotdeck-pty-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const ui = join(root, 'ui');
  const script = join(ui, 'scripts', 'fix-node-pty.js');
  mkdirSync(join(ui, 'scripts'), { recursive: true });
  copyFileSync(new URL('../../ui/scripts/fix-node-pty.js', import.meta.url), script);
  writeFileSync(join(ui, 'package.json'), '{"type":"module"}');
  const helpers = [root, ui].map(cwd => {
    const pkg = join(cwd, 'node_modules', 'node-pty');
    const dir = join(pkg, 'prebuilds', 'darwin-arm64');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(pkg, 'package.json'), '{}');
    const file = join(dir, 'spawn-helper');
    writeFileSync(file, 'fixture');
    chmodSync(file, 0o644);
    return file;
  });
  const install = cwd => {
    const run = spawnSync(process.execPath, [script], { cwd, encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    return run.stdout;
  };
  install(root);
  const executable = file => Boolean(statSync(file).mode & 0o100);
  assert.equal(executable(helpers[0]), process.platform === 'darwin');
  assert.equal(executable(helpers[1]), false);
  install(ui);
  assert.equal(executable(helpers[1]), process.platform === 'darwin');
  assert.equal(install(ui), '');
});
