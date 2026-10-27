import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

test('W8 desktop readiness aborts its owned probe after managed exit', async () => {
  const sourceText = readFileSync(new URL('../../apps/desktop/src/main.ts', import.meta.url), 'utf8');
  const source = sourceText.slice(sourceText.indexOf('function waitForPort('), sourceText.indexOf('async function killProcessTree('));
  const timers = [];
  let connections = 0;
  const context = vm.createContext({
    AbortController,
    Date,
    Error,
    logDesktopCatch() {},
    net: { createConnection() {
      connections++;
      const socket = new EventEmitter();
      socket.destroy = () => {};
      queueMicrotask(() => socket.emit('error', new Error('W8-no-listener')));
      return socket;
    } },
    setTimeout(callback) { timers.push(callback); return timers.length; },
    clearTimeout() {},
  });
  const code = ts.transpileModule(source + '\nglobalThis.waitForManagedPort = waitForPortOrProcessExit;', {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInContext(code, context);
  const child = new EventEmitter();
  const readiness = context.waitForManagedPort(child, 'gateway', 0, '127.0.0.1', 90000, '/W8-fixture.log');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(connections, 1);
  child.emit('managed-exit', 2, null);
  await assert.rejects(readiness, /gateway exited before it was ready/);
  assert.equal(child.listenerCount('managed-exit'), 0);
  timers.shift()();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(connections, 1);
});
