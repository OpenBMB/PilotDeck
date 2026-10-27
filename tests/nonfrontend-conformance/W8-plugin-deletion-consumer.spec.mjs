import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import ts from 'typescript';

const text = fs.readFileSync(new URL('../../ui/server/routes/plugins.js', import.meta.url), 'utf8');
const parsed = ts.createSourceFile('plugins.js', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const route = parsed.statements.find(node => ts.isExpressionStatement(node)
  && node.expression.expression?.getText(parsed) === 'router.delete');
assert.ok(route);
const executable = route.getText(parsed).replace("await import('../pilotdeck-bridge.js')", 'await bridge()');

// Explicit resource fixtures exercise the actual route; they do not establish owner coverage.
function harness(mode = 'success') {
  const events = [];
  let handler;
  let exists = true;
  let request;
  let config = { demo: { enabled: true }, other: { enabled: false } };
  const original = { dev: 3, ino: 5, isDirectory: () => true, isSymbolicLink: () => false };
  const failure = () => { throw Error(mode); };
  const gateway = {
    async beginPluginDeletion(input) {
      events.push('begin'); request = input;
      if (mode === 'begin-throw') failure();
      const result = { ...input, status: 'permitted', permitId: 'opaque-original-permit' };
      if (mode === 'begin-unknown') return { version: 1, status: 'result_unknown', reason: 'coverage unavailable' };
      if (mode === 'wrong-version') result.version = 2;
      if (mode === 'wrong-operation') result.operationId = 'foreign';
      if (mode === 'wrong-name') result.pluginName = 'foreign';
      if (mode === 'wrong-path') result.pluginPath = '/plugins/foreign';
      if (mode === 'empty-permit') result.permitId = '';
      return mode === 'missing-permit' ? undefined : result;
    },
    async finishPluginDeletion(input) {
      events.push('finish');
      assert.deepEqual(JSON.parse(JSON.stringify(input)), { version: 1, operationId: request.operationId,
        permitId: 'opaque-original-permit', outcome: 'deleted' });
      assert.equal(exists, false);
      assert.equal(config.demo, undefined);
      if (mode === 'finish-throw') failure();
      return mode === 'finish-unknown' ? { version: 1, status: 'result_unknown' }
        : mode === 'finish-wrong-version' ? { version: 2, status: 'released' } : { version: 1, status: 'released' };
    },
    reloadExtensions() { assert.fail('Reload must not authorize deletion'); },
  };
  if (mode === 'unsupported') delete gateway.beginPluginDeletion;
  if (mode === 'missing-finish') delete gateway.finishPluginDeletion;
  const context = vm.createContext({ path, randomUUID,
    createPluginDeletionParticipant: () => {
      if (mode === 'missing-plugin') return null;
      if (mode === 'outside-scope') throw Object.assign(Error('outside scope'), { code: 'result_unknown' });
      return { pluginPath: '/plugins/demo',
        async stop() {
          if (mode === 'changed-directory') failure();
          events.push('stop'); if (mode === 'stop-unknown') failure();
        },
        commit() {
          events.push('files'); if (mode === 'partial-delete') failure(); exists = false;
          events.push('config'); if (mode === 'config-unknown') failure(); delete config.demo;
        },
        confirm() {}, complete() {}, release() {},
      };
    },
    router: { delete: (_path, callback) => { handler = callback; } },
    withPluginRuntimeOperation: async (_name, operation) => { events.push('owner'); return operation(); },
    getPluginDir: () => mode === 'missing-plugin' ? null : '/plugins/demo', getPluginsDir: () => '/plugins',
    fs: {
      realpathSync: target => mode === 'outside-scope' && target === '/plugins/demo' ? '/outside/demo' : target,
      lstatSync: () => {
        if (!exists) throw Object.assign(Error('absent'), { code: 'ENOENT' });
        return mode === 'changed-directory' && events.includes('begin') ? { ...original, ino: 9 } : original;
      },
      rmSync: target => {
        events.push('files'); assert.equal(target, '/plugins/demo');
        if (mode === 'partial-delete') failure();
        exists = false;
      },
    },
    bridge: async () => ({ getPilotDeckGateway: async () => gateway }),
    stopPluginServer: async name => { events.push('stop'); assert.equal(name, 'demo'); if (mode === 'stop-unknown') failure(); },
    updatePluginsConfig: update => { events.push('config'); if (mode === 'config-unknown') failure(); config = update(config); },
    markPluginRuntimeUnknown: ({ error }) => { events.push('unknown'); return error.message; },
    logUiServerCatch() {},
    operationFailure: (res, error) => res.status(503).json({ code: error.code }),
  });
  vm.runInContext(executable, context);
  const response = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = JSON.parse(JSON.stringify(body)); return this; } };
  return { async run() { await handler({ params: { name: 'demo' } }, response); return response; }, events,
    inspect: () => ({ exists, config, request }) };
}

test('permit is held through stop, exact directory removal, config and confirmed finish', async () => {
  const fixture = harness();
  const response = await fixture.run();
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.success, true);
  assert.deepEqual(fixture.events, ['owner', 'begin', 'stop', 'files', 'config', 'finish']);
  assert.deepEqual(fixture.inspect().config, { other: { enabled: false } });
});

for (const mode of ['unsupported', 'missing-finish', 'begin-throw', 'begin-unknown', 'wrong-version', 'wrong-operation',
  'wrong-name', 'wrong-path', 'empty-permit', 'missing-permit', 'changed-directory', 'stop-unknown']) {
  test(`${mode} preserves files/config and retains unknown without finish`, async () => {
    const fixture = harness(mode);
    const response = await fixture.run();
    assert.equal(response.statusCode, 503);
    assert.equal(response.body.success, false);
    assert.equal(response.body.code, 'result_unknown');
    assert.equal(response.body.deletion.filesPreserved, true);
    assert.equal(fixture.inspect().exists, true);
    assert.deepEqual(fixture.inspect().config, { demo: { enabled: true }, other: { enabled: false } });
    assert.equal(fixture.events.includes('files'), false);
    assert.equal(fixture.events.includes('finish'), false);
    assert.equal(fixture.events.at(-1), 'unknown');
  });
}

for (const mode of ['partial-delete', 'config-unknown', 'finish-throw', 'finish-unknown', 'finish-wrong-version']) {
  test(`${mode} cannot report success or cancel the original fence`, async () => {
    const fixture = harness(mode);
    const response = await fixture.run();
    assert.equal(response.statusCode, 503);
    assert.equal(response.body.deletion.filesPreserved, false);
    assert.equal(fixture.events.at(-1), 'unknown');
    assert.equal(fixture.events.filter(item => item === 'finish').length, mode.startsWith('finish-') ? 1 : 0);
    assert.equal(response.body.deletion.filesDeleted, mode.startsWith('finish-'));
  });
}

test('missing plugin does not acquire a Gateway permit', async () => {
  const fixture = harness('missing-plugin');
  assert.equal((await fixture.run()).statusCode, 404);
  assert.deepEqual(fixture.events, ['owner']);
});

test('original target must be a direct managed directory', async () => {
  const fixture = harness('outside-scope');
  assert.equal((await fixture.run()).statusCode, 503);
  assert.deepEqual(fixture.events, ['owner']);
});
