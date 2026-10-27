import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const file = 'ui/server/services/connectionTestTasks.js';
const original = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const body = original.statements.filter(node => !ts.isImportDeclaration(node))
  .map(node => node.getText(original).replace(/^export /, '')).join('\n');
const ast = ts.createSourceFile(file, body, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
// Observe detached tasks without changing the original async function bodies.
const transformed = ts.transform(ast, [context => {
  const visit = node => ts.isVoidExpression(node)
    ? ts.factory.createCallExpression(ts.factory.createIdentifier('track'), undefined, [ts.visitNode(node.expression, visit)])
    : ts.visitEachChild(node, visit, context);
  return node => ts.visitNode(node, visit);
}]);
const compiled = ts.createPrinter().printFile(transformed.transformed[0]);
transformed.dispose();
const deferred = () => { let resolve; const promise = new Promise(yes => { resolve = yes; }); return { promise, resolve }; };
const passed = { testId: 'test', status: 'passed', models: [] };
function fixture(overrides = {}) {
  const tasks = [], logs = [], intervals = [];
  const create = vm.runInNewContext(compiled + '\ncreateConnectionTestTasks;', {
    randomUUID, AbortController, Date,
    setInterval(callback) { const timer = { callback, unref() {} }; intervals.push(timer); return timer; },
    logUiServerCatch(_operation, error) { logs.push(error); },
    track(promise) { tasks.push(promise); promise.catch(() => {}); },
  });
  const manager = create({ prepare: () => async () => passed, persist: async () => {},
    getRecord: () => ({ record: {} }), applyImage: () => passed, ...overrides });
  const settle = async () => {
    for (const task of tasks) await task;
  };
  return { manager, settle, logs, intervals };
}

test('Connection task nullish probe rejection settles to original public failure state', async () => {
  for (const cause of [null, undefined, false, 'probe rejected']) {
    const f = fixture({ prepare: () => async () => { throw cause; } });
    f.manager.start('user', { providerId: 'controlled' });
    await f.settle();
    const task = f.manager.list('user')[0];
    assert.equal(task.status, 'error');
    assert.equal(task.code, 'TEST_FAILED');
    assert.equal(task.message, 'Connection test failed.');
    assert.equal(f.logs[0], cause);
    assert.equal(f.manager.list('other').length, 0);
    assert.equal(f.manager.start('user', { providerId: 'next' }).status, 'testing');
    await f.settle();
  }
});

test('Connection task nullish save rejection remains retryable without probing again', async () => {
  for (const cause of [null, undefined, false, 'save rejected']) {
    let prepares = 0, saves = 0;
    const f = fixture({ prepare: () => { prepares++; return async () => passed; },
      persist: async () => { if (++saves === 1) throw cause; } });
    const task = f.manager.start('user', { providerId: 'controlled' });
    await f.settle();
    assert.equal(f.manager.list('user')[0].status, 'saveError');
    assert.equal(f.manager.list('user')[0].code, 'TEST_SAVE_FAILED');
    assert.equal(f.manager.list('user')[0].message, 'Failed to save connection test.');
    assert.equal(f.logs[0], cause);
    f.manager.retry('user', task.id); await f.settle();
    assert.equal(f.manager.list('user')[0].status, 'success');
    assert.equal(prepares, 1); assert.equal(saves, 2);
  }
});

test('Connection task original coded errors and cancellation drain keep their states', async () => {
  const failure = Object.assign(new Error('controlled failure'), { code: 'CUSTOM' });
  const failed = fixture({ prepare: () => async () => { throw failure; } });
  failed.manager.start('user', { providerId: 'controlled' }); await failed.settle();
  assert.equal(failed.manager.list('user')[0].message, failure.message);
  assert.equal(failed.manager.list('user')[0].code, failure.code);
  assert.equal(failed.logs[0], failure);
  const expired = fixture({ persist: async () => { throw Object.assign(new Error('expired'), { code: 'TEST_EXPIRED' }); } });
  expired.manager.start('user', { providerId: 'controlled' }); await expired.settle();
  assert.equal(expired.manager.list('user')[0].status, 'error');
  assert.equal(expired.manager.list('user')[0].code, 'TEST_EXPIRED');
  const gate = deferred(); let saves = 0;
  const cancelled = fixture({ prepare: () => () => gate.promise, persist: async () => { saves++; } });
  const task = cancelled.manager.start('user', { providerId: 'controlled' });
  assert.equal(cancelled.manager.cancel('user', task.id).status, 'cancelling');
  assert.throws(() => cancelled.manager.start('user', { providerId: 'next' }));
  gate.resolve(passed); await cancelled.settle();
  assert.equal(cancelled.manager.list('user')[0].status, 'cancelled'); assert.equal(saves, 0);
});
