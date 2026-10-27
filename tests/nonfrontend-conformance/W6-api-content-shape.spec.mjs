import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

for (const scene of ['object', 'text-part', 'top-level-control']) {
  test(`API content shape ${scene} refuses before Gateway without process exit`, () => {
    const worker = scene === 'top-level-control' ? 'W6-api-input-shape-worker.mjs' : 'W6-api-content-shape-worker.mjs';
    const result = spawnSync(process.execPath, ['--import', 'tsx', 'tests/nonfrontend-conformance/' + worker, scene],
      { cwd: process.cwd(), env: { ...process.env, NODE_OPTIONS: '' }, encoding: 'utf8', timeout: 10000 });
    console.log('W6_API_CONTENT_CHILD ' + JSON.stringify({ scene, exit: result.status, signal: result.signal,
      stdout: result.stdout, stderr: result.stderr, error: result.error?.message }));
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.signal, null);
    assert.ok(result.stdout.includes(scene === 'top-level-control' ? 'W6_API_INPUT_SHAPE ' : 'W6_API_CONTENT_SHAPE '));
  });
}
