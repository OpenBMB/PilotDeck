import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const file = 'ui/server/routes/onboarding.js';
const ast = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const route = ast.statements.find(node => ts.isExpressionStatement(node) && ts.isCallExpression(node.expression)
  && node.expression.expression.getText(ast) === 'router.put'
  && node.expression.arguments[0]?.text === '/model-configuration');
assert.ok(route);
const helpers = ast.statements.filter(node => ts.isFunctionDeclaration(node) && ['apiError', 'text', 'hasOnlyKeys'].includes(node.name?.text))
  .map(node => node.getText(ast)).join('\n');
function fixture({ writeFailure, reloadFailure, mismatch = false } = {}) {
  const record = { id: 'tested', status: 'passed', provider: { providerId: 'ollama', protocol: 'openai', endpoint: 'http://controlled/v1' },
    retry: { maxRetries: 1 }, models: [{ modelId: 'model', imageInput: 'unsupported' }] };
  const tests = new Map([[record.id, record]]), calls = [];
  let current = { agent: { model: 'before' }, model: { providers: { ollama: { models: { retained: {} }, apiKey: 'old' } } } };
  const body = { testId: 'tested', providerId: 'ollama', protocol: 'openai', endpoint: 'http://controlled/v1',
    models: [{ modelId: 'model', textInput: true, imageInput: false }], retryPolicy: { maxRetries: 1 } };
  let id = 0;
  const handler = vm.runInNewContext(helpers + '\n' + route.expression.arguments[1].getText(ast), {
    Map, Set, Object, Date, Error,
    tests,
    getTest(req, res) { const value = tests.get(req.body.testId); if (!value) res.status(404).json({ code: 'TEST_NOT_FOUND' }); return value; },
    resolveProvider: () => mismatch ? { ...record.provider, endpoint: 'http://different/v1' } : record.provider,
    retryPolicy: () => record.retry, presetIdFor: () => 'ollama',
    randomUUID: () => 'controlled-' + ++id,
    readPilotDeckConfigFile: () => ({ config: current, raw: 'opaque revision' }),
    withPilotDeckConfigWrite: async callback => { calls.push('queue'); return callback(); },
    configRevision: value => value,
    suppressNextWatchEvent() {},
    async writePilotDeckConfig(config) {
      calls.push('write');
      if (writeFailure) throw writeFailure;
      current = config; return { config };
    },
    async reloadPilotDeckConfig(config) { calls.push('reload'); assert.equal(config, current); if (reloadFailure) throw reloadFailure; },
    logUiServerCatch() {},
  });
  return { calls, tests, get config() { return current; }, async run() {
    const response = { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; },
      json(value) { this.body = JSON.parse(JSON.stringify(value)); return this; } };
    await handler({ body, user: { id: 'controlled' } }, response);
    return response;
  } };
}

test('Onboarding original save publishes once, reloads exact committed config and consumes test on success', async () => {
  const f = fixture(), response = await f.run();
  assert.equal(response.statusCode, 200);
  assert.deepEqual(f.calls, ['queue', 'write', 'reload']);
  assert.equal(f.tests.size, 0);
  assert.equal(f.config.agent.model, 'ollama/model');
  assert.equal(f.config.model.providers.ollama.apiKey, undefined);
  assert.equal(f.config.model.providers.ollama.models.model.multimodal.input[0], 'text');
  assert.ok(f.config.model.providers.ollama.models.retained);
  assert.equal((await f.run()).statusCode, 404);
  assert.equal(f.calls.filter(value => value === 'write').length, 1);
});

test('Onboarding original write refusal avoids reload and retains tested record', async () => {
  const failure = Object.assign(new Error('stale'), { code: 'CONFIG_CONFLICT', statusCode: 409 });
  const f = fixture({ writeFailure: failure }), response = await f.run();
  assert.equal(response.statusCode, 409); assert.equal(response.body.code, 'CONFIG_CONFLICT');
  assert.deepEqual(f.calls, ['queue', 'write']); assert.equal(f.tests.size, 1);
  assert.equal(f.config.agent.model, 'before');
  const mismatch = fixture({ mismatch: true });
  assert.equal((await mismatch.run()).body.code, 'CONFIGURATION_MISMATCH');
  assert.deepEqual(mismatch.calls, []);
});

test('Onboarding reload failure retains original committed state and permits explicit repeated save', async () => {
  const f = fixture({ reloadFailure: new Error('reload refused') });
  const response = await f.run();
  assert.equal(response.statusCode, 409); assert.equal(response.body.code, 'CONFIGURATION_MISMATCH');
  assert.equal(f.config.agent.model, 'ollama/model'); assert.equal(f.tests.size, 1);
  const firstId = f.config.webui.onboarding.modelConfigurationId;
  await f.run();
  assert.equal(f.calls.filter(value => value === 'write').length, 2);
  assert.notEqual(f.config.webui.onboarding.modelConfigurationId, firstId);
});
