import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

function fixture({ primary, failOperation = true, closeFailure, abortFailure, pendingAbort = false }) {
  const process = Object.assign(new EventEmitter(), { env: {}, stdout: { write() {} }, stdin: { isTTY: true } });
  let releaseAbort; const gate = new Promise(resolve => { releaseAbort = resolve; });
  const events = [];
  const run = {
    async *events() { if (pendingAbort) { process.emit('SIGTERM'); await Promise.resolve(); } if (failOperation) throw primary; },
    async result() { return { status: 'completed', output: 'value' }; },
    async abort() { events.push('abort'); if (pendingAbort) await gate; if (abortFailure) throw abortFailure; },
  };
  const client = { sessions: {
    async create() { return { sessionId: 'original' }; },
    async list() { if (failOperation) throw primary; return []; },
  }, runs: { start() { return run; } }, async close() { events.push('close'); if (closeFailure) throw closeFailure; } };
  const source = ts.transpileModule(readFileSync('src/cli/sdkCli.ts', 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText.replace(/^import .*?;\n/gms, '').replaceAll('export ', '');
  const cli = runInNewContext(`${source}\n;runSdkCli`, { process, createPilotDeckClient: () => client,
    logCaughtError() {}, console: { log() {} }, resolveSettings() {}, updateSettings() {} });
  return { run: command => cli([...command, '--gateway-url', 'ws://controlled', '--auth-token', 'local']), events, process, releaseAbort };
}

for (const command of [['run', 'prompt'], ['sessions', 'list']]) {
  for (const primary of [new Error('original operation'), undefined, false]) {
    test(`SDK CLI ${command[0]} preserves primary and cleanup failures (${String(primary)})`, async () => {
      const cleanup = new Error('client release'); const f = fixture({ primary, closeFailure: cleanup });
      await assert.rejects(f.run(command), error => {
        assert.equal(error.name, 'AggregateError'); assert.equal(error.cause, primary);
        assert.deepEqual(Array.from(error.errors), [primary, cleanup]); return true;
      });
      assert.deepEqual(f.events, ['close']); assert.equal(f.process.listenerCount('SIGTERM'), 0);
    });
  }
}

test('SDK CLI drains signal abort before close and retains abort failure without unhandled rejection', async () => {
  const abort = new Error('abort control failed'); const close = new Error('close failed');
  const f = fixture({ failOperation: false, abortFailure: abort, closeFailure: close, pendingAbort: true });
  const result = f.run(['run', 'prompt']);
  const outcome = result.then(() => ({ fulfilled: true }), error => ({ error }));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(f.events, ['abort']);
  f.releaseAbort();
  const { error } = await outcome;
  assert.equal(error.name, 'AggregateError'); assert.deepEqual(Array.from(error.errors), [abort, close]);
  assert.deepEqual(f.events, ['abort', 'close']); assert.equal(f.process.listenerCount('SIGINT'), 0);
});

test('SDK CLI successful cleanup keeps primary identity and successful command closes once', async () => {
  const primary = new Error('original'); const failed = fixture({ primary });
  await assert.rejects(failed.run(['run', 'prompt']), error => error === primary);
  const success = fixture({ failOperation: false }); await success.run(['sessions', 'list']);
  assert.deepEqual(success.events, ['close']);
});
