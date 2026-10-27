import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
const file = 'ui/server/routes/modules.js';
const ast = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const names = ['callKnowledgeModule', 'knowledgeHeaders', 'withKnowledgeDefaults', 'withTrustedKnowledgeIdentity', 'hasKnowledgeIdentity', 'isRecord'];
const nodes = ast.statements.filter(node => ts.isFunctionDeclaration(node) && names.includes(node.name?.text));
assert.equal(nodes.length, names.length);
const source = nodes.map(node => node.getText(ast).replace(/^export /, '')).join('\n');
function fixture(fetcher) {
  const calls = [];
  const api = vm.runInNewContext(source + '\n({callKnowledgeModule,withKnowledgeDefaults,hasKnowledgeIdentity});', {
    URL, JSON, Date, Math, Number, Array, Object, Error,
    process: { env: { CONTROLLED_TOKEN: 'synthetic-credential' } },
    moduleUpstreamSignal(signal, timeout) { calls.push(['signal', signal, timeout]); return signal; },
    fetch: async (url, options) => { calls.push(['fetch', url.href, options]); return fetcher(url, options); },
    logUiServerCatch() {},
  });
  return { api, calls };
}
const binding = { endpoint: 'http://controlled.invalid', callPath: '/v2/module/call', credentialEnv: 'CONTROLLED_TOKEN',
  tenantId: ' tenant ', actorUserId: ' actor ', defaultBaseId: ' base ', resultLimit: 3 };

test('Module legacy Knowledge transport forwards original correlation, identity defaults and exact signal once', async () => {
  const response = { ok: true, status: 200, json: async () => ({ kind: 'response', payload: { result: 'controlled' } }) };
  const f = fixture(async () => response), controller = new AbortController();
  const original = { tenantId: 'spoof', tenant_id: 'spoof', actorUserId: 'spoof', actor_user_id: 'spoof', query: 'text' };
  const input = f.api.withKnowledgeDefaults(binding, original);
  assert.equal(input.tenantId, 'tenant'); assert.equal(input.tenant_id, 'tenant');
  assert.equal(input.actorUserId, 'actor'); assert.equal(input.actor_user_id, 'actor');
  assert.equal(input.baseId, 'base'); assert.equal(input.limit, 3);
  assert.equal(original.tenantId, 'spoof'); assert.equal(f.api.hasKnowledgeIdentity(binding), true);
  const result = await f.api.callKnowledgeModule(binding, 'query', input, controller.signal);
  assert.equal(result.response, response);
  const call = f.calls.find(value => value[0] === 'fetch'), body = JSON.parse(call[2].body);
  assert.equal(call[1], 'http://controlled.invalid/v2/module/call'); assert.equal(call[2].signal, controller.signal);
  assert.equal(call[2].headers.authorization, 'Bearer synthetic-credential');
  assert.equal(body.messageId, result.messageId); assert.equal(body.payload.operation, 'query');
  assert.equal(body.payload.input.tenantId, 'tenant'); assert.equal(f.calls.filter(value => value[0] === 'fetch').length, 1);
});

test('Module legacy mutation transport retains exact fetch rejection without replay', async () => {
  for (const reason of [new Error('lost response'), false, null, undefined]) {
    const f = fixture(async () => { throw reason; });
    let threw = false;
    try { await f.api.callKnowledgeModule(binding, 'delete_document', { id: 'synthetic' }, undefined); }
    catch (error) { threw = true; assert.equal(error, reason); }
    assert.equal(threw, true); assert.equal(f.calls.filter(value => value[0] === 'fetch').length, 1);
  }
});

test('Module legacy malformed response body remains undefined with original status and no replay', async () => {
  const response = { ok: true, status: 200, json: async () => { throw new Error('malformed body'); } };
  const f = fixture(async () => response);
  const result = await f.api.callKnowledgeModule(binding, 'create_base', {}, undefined);
  assert.equal(result.response, response); assert.equal(result.body, undefined);
  assert.equal(f.calls.filter(value => value[0] === 'fetch').length, 1);
  const cleared = f.api.withKnowledgeDefaults({}, { tenantId: 'spoof', actor_user_id: 'spoof', limit: 7 });
  assert.equal(cleared.tenantId, undefined); assert.equal(cleared.actor_user_id, undefined);
  assert.equal(cleared.limit, 7);
});
