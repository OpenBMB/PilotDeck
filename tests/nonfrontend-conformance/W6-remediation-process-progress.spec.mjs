import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const file = 'ui/server/utils/processTree.js';
const source = readFileSync(file, 'utf8');
const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const compiled = ast.statements.filter(node => !ts.isImportDeclaration(node))
  .map(node => node.getText(ast).replace(/^export /, '')).join('\n');
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
function fixture() {
  const child = new EventEmitter(); child.pid = 123;
  let destroyed = 0, unrefs = 0, spawned = 0;
  for (const name of ['stdout', 'stderr']) { child[name] = new EventEmitter(); child[name].destroy = () => { destroyed++; }; }
  child.unref = () => { unrefs++; };
  const api = vm.runInNewContext(compiled + '\n({runManagedCommand});', {
    scopes: { spawnManaged() { spawned++; return child; } }, identities: {},
    process: { env: {}, platform: 'darwin' }, setTimeout, clearTimeout, logUiServerCatch() {},
  });
  return { ...api, child, destroyed: () => destroyed, unrefs: () => unrefs, spawned: () => spawned };
}

for (const stream of ['stdout', 'stderr']) {
  test(`Managed command ${stream} progress failure enters shared stop and preserves original cause`, async () => {
    const f = fixture(), gate = deferred(); const failure = new Error('controlled progress');
    let stops = 0, progress = 0, settled = false, escaped;
    const pending = f.runManagedCommand('controlled', [], { progress() { progress++; throw failure; }, stop: async () => { stops++; await gate.promise; } });
    const observed = pending.then(() => { settled = true; return { fulfilled: true }; }, error => { settled = true; return { error }; });
    try { f.child[stream].emit('data', Buffer.from('first')); } catch (error) { escaped = error; }
    if (escaped) f.child.emit('managed-exit', 1);
    await Promise.resolve();
    let lateEscaped;
    try { f.child[stream].emit('data', Buffer.from('late')); } catch (error) { lateEscaped = error; }
    f.child.emit('managed-exit', 0);
    try {
      assert.equal(escaped, undefined, 'progress exception cannot escape EventEmitter');
      assert.equal(lateEscaped, undefined);
      assert.equal(stops, 1); assert.equal(settled, false, 'progress failure waits admitted stop');
      assert.equal(progress, 1, 'retired output does not reenter progress');
    } finally { gate.resolve(); await observed; }
    assert.equal((await observed).error, failure);
    assert.equal(f.destroyed(), 2); assert.equal(f.unrefs(), 1); assert.equal(f.spawned(), 1);
  });
}

test('Managed command original processStopFailed remains authoritative after progress failure', async () => {
  const f = fixture(); const cleanup = Object.assign(new Error('controlled stop unknown'), { reason: 'processStopFailed' });
  const pending = f.runManagedCommand('controlled', [], { progress() { throw new Error('progress'); }, stop: async () => { throw cleanup; } });
  const observed = pending.catch(error => error);
  let escaped; try { f.child.stdout.emit('data', Buffer.from('first')); } catch (error) { escaped = error; f.child.emit('managed-exit', 1); }
  assert.equal(await observed, cleanup);
  assert.equal(escaped, undefined);
  assert.equal(f.destroyed(), 2);
});

test('Managed command original successful output stops once then resolves and ignores retired output', async () => {
  const f = fixture(); let text = '', stops = 0;
  const pending = f.runManagedCommand('controlled', [], { progress: value => { text += value; }, stop: async () => { stops++; } });
  f.child.stdout.emit('data', Buffer.from('out')); f.child.stderr.emit('data', Buffer.from('err'));
  f.child.emit('managed-exit', 0); await pending;
  f.child.stdout.emit('data', Buffer.from('late'));
  assert.equal(text, 'outerr'); assert.equal(stops, 1); assert.equal(f.destroyed(), 2);
});

test('Managed command preserves falsy synchronous progress failures after stop', async () => {
  for (const failure of [undefined, null, false, 0, '']) {
    const f = fixture(); let stops = 0;
    const pending = f.runManagedCommand('controlled', [], { progress() { throw failure; }, stop: async () => { stops++; } });
    const observed = pending.then(() => ({ fulfilled: true }), error => ({ error }));
    f.child.stdout.emit('data', Buffer.from('first'));
    const result = await observed;
    assert.equal(Object.hasOwn(result, 'error'), true);
    assert.equal(result.error, failure); assert.equal(stops, 1);
  }
});

test('Managed command retains trailing output while natural completion awaits stop', async () => {
  const f = fixture(), gate = deferred(); let text = '', stops = 0;
  const pending = f.runManagedCommand('controlled', [], { progress: value => { text += value; }, stop: async () => { stops++; await gate.promise; } });
  f.child.stdout.emit('data', Buffer.from('before'));
  f.child.emit('managed-exit', 0);
  f.child.stdout.emit('data', Buffer.from('tail'));
  gate.resolve(); await pending;
  assert.equal(text, 'beforetail'); assert.equal(stops, 1);
});

test('Managed command trailing progress failure during natural stop rejects after shared cleanup', async () => {
  const f = fixture(), gate = deferred(); const failure = new Error('tail'); let stops = 0;
  const pending = f.runManagedCommand('controlled', [], { progress() { throw failure; }, stop: async () => { stops++; await gate.promise; } });
  const observed = pending.catch(error => error);
  f.child.emit('managed-exit', 0);
  f.child.stdout.emit('data', Buffer.from('tail'));
  gate.resolve(); assert.equal(await observed, failure); assert.equal(stops, 1);
});
