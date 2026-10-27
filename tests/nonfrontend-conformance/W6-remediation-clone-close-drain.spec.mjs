import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EventEmitter, getEventListeners } from 'node:events';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const file = 'ui/server/routes/projects.js';
const ast = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const declaration = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'cloneGitHubRepository');
assert.ok(declaration);
function fixture(onKill = () => {}) {
  const child = new EventEmitter();
  child.stdout = new EventEmitter(); child.stderr = new EventEmitter();
  const kills = [], timers = new Set(), calls = [];
  child.kill = signal => { kills.push(signal); onKill(signal, child); return true; };
  const clone = vm.runInNewContext(declaration.getText(ast).replace(/^export /, '') + '\ncloneGitHubRepository', {
    Error, URL, Number, process: { env: {}, platform: 'darwin' }, logUiServerCatch() {},
    spawn: (...args) => { calls.push(args); return child; },
    setTimeout(fn, ms) { const timer = { fn, ms, unref() {} }; timers.add(timer); return timer; },
    clearTimeout: timer => timers.delete(timer),
  });
  const fire = ms => {
    const timer = [...timers].find(item => item.ms === ms); assert.ok(timer, `missing timer ${ms}`);
    timers.delete(timer); timer.fn();
  };
  return { child, kills, timers, calls, clone, fire };
}
const flush = async () => { await Promise.resolve(); await Promise.resolve(); };

for (const trigger of ['abort', 'timeout']) {
  test(`original clone ${trigger} waits physical close after SIGKILL`, async () => {
    const f = fixture(), controller = new AbortController();
    let settled = false;
    const pending = f.clone('https://controlled.invalid/repository.git', '/owned/stage', null,
      { signal: controller.signal, timeoutMs: 1234 });
    const result = pending.then(value => ({ value }), error => ({ error })).then(value => { settled = true; return value; });
    try {
      if (trigger === 'abort') controller.abort(); else f.fire(1234);
      assert.deepEqual(f.kills, ['SIGTERM']);
      f.fire(5000);
      assert.deepEqual(f.kills, ['SIGTERM', 'SIGKILL']);
      await flush();
      assert.equal(settled, false, 'clone caller released before original child close');
      assert.equal(getEventListeners(controller.signal, 'abort').length, trigger === 'abort' ? 0 : 1);
      f.child.stdout.emit('data', Buffer.from('late original output'));
      f.child.emit('close', null, 'SIGKILL');
      const { error } = await result;
      assert.equal(error.code, trigger === 'abort' ? 'ABORT_ERR' : 'GIT_CLONE_TIMEOUT');
      assert.equal(getEventListeners(controller.signal, 'abort').length, 0);
      assert.equal(f.timers.size, 0);
      f.child.emit('close', 0);
      assert.deepEqual(f.kills, ['SIGTERM', 'SIGKILL']);
    } finally {
      f.child.emit('close', null, 'SIGKILL'); await result;
    }
  });
}

test('original clone synchronous TERM close retires escalation and preserves abort', async () => {
  const f = fixture((signal, child) => { if (signal === 'SIGTERM') child.emit('close', null, signal); });
  const controller = new AbortController();
  const pending = f.clone('https://controlled.invalid/repository.git', '/owned/stage', null, { signal: controller.signal });
  const observed = assert.rejects(pending, error => error.code === 'ABORT_ERR');
  controller.abort(); await observed;
  assert.deepEqual(f.kills, ['SIGTERM']); assert.equal(f.timers.size, 0);
  assert.equal(getEventListeners(controller.signal, 'abort').length, 0);
});

for (const trigger of ['abort', 'timeout']) {
  test(`original clone ${trigger} retains physical drain after child error`, async () => {
    const f = fixture(), controller = new AbortController();
    f.child.pid = 12345;
    let settled = false;
    const pending = f.clone('https://controlled.invalid/repository.git', '/owned/stage', null,
      { signal: controller.signal, timeoutMs: 1234 });
    const result = pending.then(value => ({ value }), error => ({ error })).then(value => { settled = true; return value; });
    try {
      if (trigger === 'abort') controller.abort(); else f.fire(1234);
      f.child.emit('error', new Error('original kill error before close'));
      await flush();
      assert.equal(settled, false, 'child error released original termination before physical close');
      f.fire(5000); f.child.emit('close', null, 'SIGKILL');
      const { error } = await result;
      assert.equal(error.code, trigger === 'abort' ? 'ABORT_ERR' : 'GIT_CLONE_TIMEOUT');
      assert.deepEqual(f.kills, ['SIGTERM', 'SIGKILL']);
      assert.equal(f.timers.size, 0); assert.equal(getEventListeners(controller.signal, 'abort').length, 0);
    } finally { f.child.emit('close', null, 'SIGKILL'); await result; }
  });
}

test('original clone SIGKILL synchronous close retains the initiating timeout', async () => {
  const f = fixture((signal, child) => { if (signal === 'SIGKILL') child.emit('close', 0); });
  const pending = f.clone('https://controlled.invalid/repository.git', '/owned/stage', null, { timeoutMs: 1234 });
  const observed = assert.rejects(pending, error => error.code === 'GIT_CLONE_TIMEOUT');
  f.fire(1234); f.fire(5000); await observed;
  assert.equal(f.timers.size, 0);
});

test('original clone success preserves output and git argument boundaries', async () => {
  const f = fixture(), controller = new AbortController();
  const pending = f.clone('https://controlled.invalid/repository.git', '/owned/stage with spaces', null, { signal: controller.signal });
  f.child.stdout.emit('data', Buffer.from('original stdout'));
  f.child.stderr.emit('data', Buffer.from('original progress'));
  f.child.emit('close', 0);
  const result = await pending;
  assert.equal(result.stdout, 'original stdout'); assert.equal(result.stderr, 'original progress');
  assert.equal(JSON.stringify(f.calls[0][1]), JSON.stringify(['clone', '--progress', '--', 'https://controlled.invalid/repository.git', '/owned/stage with spaces']));
  assert.equal(f.kills.length, 0); assert.equal(f.timers.size, 0);
  assert.equal(getEventListeners(controller.signal, 'abort').length, 0);
});

for (const mode of ['authentication', 'missing-git', 'exact-error']) {
  test(`original clone retains failure projection: ${mode}`, async () => {
    const f = fixture(), controller = new AbortController(), failure = new Error('original spawn error');
    const pending = f.clone('https://controlled.invalid/repository.git', '/owned/stage', null, { signal: controller.signal });
    const observed = assert.rejects(pending, error => mode === 'exact-error' ? error === failure
      : mode === 'missing-git' ? /Git is not installed/.test(error.message) : /Authentication failed/.test(error.message));
    if (mode === 'authentication') { f.child.stderr.emit('data', Buffer.from('Authentication failed')); f.child.emit('close', 128); }
    else { if (mode === 'missing-git') failure.code = 'ENOENT'; f.child.emit('error', failure); f.child.emit('close', -1); }
    await observed;
    assert.equal(f.timers.size, 0); assert.equal(getEventListeners(controller.signal, 'abort').length, 0);
  });
}
