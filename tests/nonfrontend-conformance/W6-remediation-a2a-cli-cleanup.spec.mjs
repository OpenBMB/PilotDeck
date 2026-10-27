import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

function fixture({ startupFailure, failStartup = true, serverFailure, rootFailure, syncCleanup = false }) {
  const events = []; const process = Object.assign(new EventEmitter(), { argv: [], cwd: () => '/original-project' });
  const source = ts.transpileModule(readFileSync('src/cli/pilotdeck-a2a.ts', 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText.replace(/^import .*?;\n/gms, '').replaceAll('export ', '')
    .replace('await import("./createLocalGateway.js")', 'await loadLocalGateway()')
    .replace(/if \(process\.argv\[1\][\s\S]*$/, '');
  const cleanup = (name, failure) => {
    events.push(name);
    if (syncCleanup) { if (failure) throw failure; return; }
    return failure ? Promise.reject(failure) : Promise.resolve();
  };
  const root = { gateway: {}, registry: {}, dispose() { return cleanup('root', rootFailure); } };
  const run = runInNewContext(`${source}\n;runA2ACli`, { process, resolve: value => value, realpath: async value => value,
    stat: async () => ({ isDirectory: () => true }), createA2AServerScope: async () => ({}),
    loadLocalGateway: async () => ({ createLocalGateway: () => root }), console: { error() {} }, logCaughtError() {},
    startA2AServer: async () => {
      if (failStartup) throw startupFailure;
      queueMicrotask(() => process.emit('SIGTERM'));
      return { endpoint: 'http://local-controlled', dispose() { return cleanup('server', serverFailure); } };
    }, queueMicrotask,
  });
  return { run: () => run({ argv: ['--project-root', '/original-project', '--skills', ''], env: {} }), events, process };
}

for (const primary of [new Error('original startup failure'), undefined, false]) {
  test(`A2A CLI retains original startup rejection with root cleanup failure (${String(primary)})`, async () => {
    const cleanup = new Error('original root cleanup failure'); const f = fixture({ startupFailure: primary, rootFailure: cleanup });
    await assert.rejects(f.run(), error => {
      assert.equal(error.name, 'AggregateError'); assert.equal(error.cause, primary);
      assert.deepEqual(Array.from(error.errors), [primary, cleanup]); return true;
    });
    assert.deepEqual(f.events, ['root']);
    assert.equal(f.process.listenerCount('SIGTERM'), 0); assert.equal(f.process.listenerCount('SIGINT'), 0);
  });
}

test('A2A CLI keeps primary failure identity after successful cleanup', async () => {
  const primary = new Error('original'); const f = fixture({ startupFailure: primary });
  await assert.rejects(f.run(), error => error === primary);
  assert.deepEqual(f.events, ['root']);
});

for (const syncCleanup of [false, true]) test(`A2A CLI drains server then root and aggregates both cleanup failures after signal (sync ${syncCleanup})`, async () => {
  const serverFailure = new Error('server release'); const rootFailure = new Error('root release');
  const f = fixture({ failStartup: false, serverFailure, rootFailure, syncCleanup });
  await assert.rejects(f.run(), error => {
    assert.equal(error.name, 'AggregateError'); assert.deepEqual(Array.from(error.errors), [serverFailure, rootFailure]); return true;
  });
  assert.deepEqual(f.events, ['server', 'root']);
  assert.equal(f.process.listenerCount('SIGTERM'), 0);
});
