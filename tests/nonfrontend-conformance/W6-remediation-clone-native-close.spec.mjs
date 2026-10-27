import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { EventEmitter, getEventListeners, once } from 'node:events';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const file = 'ui/server/routes/projects.js';
const ast = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const helper = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'cloneGitHubRepository');
assert.ok(helper);

for (const trigger of ['abort', 'timeout']) {
  test(`original clone ${trigger} drains actual owned Node child after ignored SIGTERM`, async () => {
    let child, physicallyClosed = false, timeoutCallback;
    const kills = [], controller = new AbortController(), ready = new EventEmitter();
    const clone = vm.runInNewContext(helper.getText(ast).replace(/^export /, '') + '\ncloneGitHubRepository', {
      Error, URL, Number, process: { env: {}, platform: process.platform }, logUiServerCatch() {},
      spawn() {
        child = spawn(process.execPath, ['-e', "process.on('SIGTERM', () => {}); process.stdout.write('ready'); setInterval(() => {}, 1000);"],
          { stdio: ['ignore', 'pipe', 'pipe'], env: { PILOTDECK_TELEMETRY_ENABLED: '0' } });
        const kill = child.kill.bind(child);
        child.kill = signal => { kills.push(signal); return kill(signal); };
        child.once('close', () => { physicallyClosed = true; });
        child.stdout.once('data', () => ready.emit('ready'));
        return child;
      },
      setTimeout(fn, ms) {
        if (ms === 1234) { timeoutCallback = fn; return { unref() {} }; }
        return setTimeout(fn, ms === 5000 ? 25 : ms);
      },
      clearTimeout,
    });
    const waiting = once(ready, 'ready');
    const pending = clone('https://controlled.invalid/repository.git', '/unused/owned-stage', null,
      { signal: controller.signal, timeoutMs: 1234 });
    const result = pending.then(value => ({ value }), error => ({ error }));
    const closed = once(child, 'close');
    try {
      await waiting;
      if (trigger === 'abort') controller.abort(); else timeoutCallback();
      const { error } = await result;
      assert.equal(error.code, trigger === 'abort' ? 'ABORT_ERR' : 'GIT_CLONE_TIMEOUT');
      assert.equal(physicallyClosed, true, 'actual owned child must close before clone caller returns');
      assert.equal(child.signalCode, 'SIGKILL');
      assert.deepEqual(kills, ['SIGTERM', 'SIGKILL']);
      assert.equal(getEventListeners(controller.signal, 'abort').length, 0);
    } finally {
      if (!physicallyClosed) child.kill('SIGKILL');
      await closed; await result;
    }
  });
}
