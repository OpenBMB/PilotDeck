import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import './W6-current-wire-compatibility.spec.mjs';

test('API non-object JSON refuses before Gateway and leaves its process serving', () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'tests/nonfrontend-conformance/W6-api-input-shape-worker.mjs'],
    { cwd: process.cwd(), env: { ...process.env, NODE_OPTIONS: '' }, encoding: 'utf8', timeout: 10000 });
  console.log('W6_API_INPUT_SHAPE_CHILD ' + JSON.stringify({ exit: result.status, signal: result.signal,
    stdout: result.stdout, stderr: result.stderr, error: result.error?.message }));
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.signal, null);
  assert.ok(result.stdout.includes('W6_API_INPUT_SHAPE '));
});
