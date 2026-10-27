import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { bindModuleRequestAbort, moduleUpstreamSignal } from '../../ui/server/module-request-abort.js';

const express = createRequire(path.resolve('ui/package.json'))('express');
const directory = [
  { id: 'target', tenant_id: 'tenant', name: 'Target', is_overall: false, status: 'active', metadata: { directory_access: { can_manage: true } } },
  { id: 'source /?', tenant_id: 'tenant', name: 'Source', is_overall: true, status: 'inactive' },
  { id: 'hidden', tenant_id: 'other' }, null,
];
const user = { id: 'actor', tenant_id: 'tenant', disabled: false };
const binding = { enabled: true, contract: 'staffdeck.enterprise-copy/v1',
  methods: ['list_agents', 'list_knowledge_bases', 'list_skills', 'import_resources'],
  pilotDeckUserId: 'local', endpoint: 'https://controlled.invalid/path', tenantId: 'tenant',
  actorUserId: 'actor', targetAgentId: 'target', userTokenEnv: 'CONTROLLED_TOKEN', timeoutMs: 23 };
const json = body => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
async function fixture(t, overrides = {}) {
  const calls = [], controller = new AbortController();
  const source = readFileSync('ui/server/routes/staffdeck-copy.js', 'utf8')
    .replace(/^import .*?;\n/gm, '').replaceAll('export async function ', 'async function ').replaceAll('export function ', 'function ');
  const api = vm.runInNewContext(source + '\n;({createStaffDeckCopyRouter, verifyStaffDeckKnowledgeBinding});', {
    express, Error, URL, URLSearchParams, Number, Array, String,
    process: { env: { CONTROLLED_TOKEN: 'fixture-token', ...overrides.env } },
    logUiServerCatch() {}, bindModuleRequestAbort,
    moduleUpstreamSignal: overrides.signalFactory ?? moduleUpstreamSignal,
    async fetch(url, options) {
      const parsed = new URL(url); calls.push({ path: parsed.pathname + parsed.search, options });
      assert.equal(parsed.origin, 'https://controlled.invalid'); assert.equal(options.redirect, 'error');
      assert.equal(options.headers.authorization, 'Bearer fixture-token');
      if (overrides.fetch) return overrides.fetch(parsed, options, calls.length);
      if (parsed.pathname === '/api/auth/me') return json(overrides.user ?? user);
      if (parsed.pathname === '/api/enterprise/agents') return json(overrides.directory ?? directory);
      return json({ selected: true });
    },
  });
  const config = { webui: { staffdeckCopy: { ...binding, ...overrides.binding } }, modules: overrides.modules ?? {} };
  const app = express(); app.use(express.json());
  app.use((req, _res, next) => { req.user = { id: overrides.localUser ?? 'local' }; req.moduleRequestSignal = controller.signal; next(); });
  app.use('/copy', api.createStaffDeckCopyRouter({ loadConfig: () => config }));
  const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(() => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  return { calls, controller, api, config, async post(operation, input) {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/copy/call',
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ operation, input }) });
    return { status: response.status, body: await response.json() };
  } };
}

test('Copy directory projects only visible tenant rows and exact target capabilities', async t => {
  const f = await fixture(t);
  assert.deepEqual(await f.post('list_agents'), { status: 200, body: { result: [
    { id: 'target', tenant_id: 'tenant', name: 'Target', is_overall: false, active: true, copy_target: true, can_manage: true },
    { id: 'source /?', tenant_id: 'tenant', name: 'Source', is_overall: true, active: false, copy_target: false, can_manage: false },
  ] } });
  assert.deepEqual(f.calls.map(x => x.path), ['/api/auth/me', '/api/enterprise/agents?tenant_id=tenant']);
});

test('Copy resource routes encode source identity and preserve configured import scope', async t => {
  const f = await fixture(t);
  await f.post('list_knowledge_bases', { sourceAgentId: 'source /?' });
  assert.equal(f.calls.at(-1).path, '/api/enterprise/knowledge-bases?tenant_id=tenant&agent_id=source+%2F%3F');
  await f.post('list_skills', { sourceAgentId: 'source /?' });
  assert.equal(f.calls.at(-1).path, '/api/enterprise/agents/source%20%2F%3F/skills?tenant_id=tenant');
  for (const resourceType of ['skill', 'knowledge_base']) {
    const response = await f.post('import_resources', { sourceAgentId: 'source /?', targetAgentId: 'target',
      resourceType, resourceIds: ['original-id'], tenantId: 'ignored-claim' });
    assert.equal(response.status, 200); const call = f.calls.at(-1);
    assert.equal(call.path, '/api/enterprise/agents/target/resources/import'); assert.equal(call.options.method, 'POST');
    assert.deepEqual(JSON.parse(call.options.body), { tenant_id: 'tenant', source_agent_id: 'source /?',
      resource_type: resourceType, resource_ids: ['original-id'] });
  }
  assert.equal(f.calls.filter(x => x.options.method === 'POST').length, 2);
});

test('Copy invalid operation binding and module target refuse before upstream acquisition', async t => {
  for (const [overrides, operation, code] of [
    [{}, 'unknown', 'COPY_OPERATION_UNSUPPORTED'],
    [{ localUser: 'other' }, 'list_agents', 'COPY_USER_FORBIDDEN'],
    [{ binding: { methods: [] } }, 'list_agents', 'COPY_CAPABILITY_UNAVAILABLE'],
    [{ binding: { actorUserId: '' } }, 'list_agents', 'COPY_IDENTITY_UNAVAILABLE'],
    [{ binding: { endpoint: 'file:///controlled' } }, 'list_agents', 'COPY_ENDPOINT_INVALID'],
    [{ modules: { knowledge: { agentId: 'other' } } }, 'list_agents', 'COPY_TARGET_MISMATCH'],
  ]) {
    const f = await fixture(t, overrides); const response = await f.post(operation);
    assert.equal(response.body.error.code, code); assert.deepEqual(f.calls, []);
  }
});

test('Copy identity and directory failures never dispatch resource mutation', async t => {
  for (const [overrides, code] of [
    [{ user: { ...user, id: 'other' } }, 'COPY_IDENTITY_MISMATCH'],
    [{ user: { ...user, disabled: true } }, 'COPY_IDENTITY_MISMATCH'],
    [{ directory: {} }, 'COPY_DIRECTORY_INVALID'],
    [{ directory: [directory[1]] }, 'COPY_TARGET_FORBIDDEN'],
  ]) {
    const f = await fixture(t, overrides), response = await f.post('import_resources', {
      sourceAgentId: 'source /?', targetAgentId: 'target', resourceType: 'skill', resourceIds: ['id'] });
    assert.equal(response.body.error.code, code);
    assert.ok(f.calls.every(call => call.options.method === 'GET'));
  }
});

test('Copy malformed import scope and disabled administrator refuse without POST', async t => {
  for (const input of [
    { sourceAgentId: 'hidden', targetAgentId: 'target', resourceType: 'skill', resourceIds: ['id'] },
    { sourceAgentId: 'source /?', targetAgentId: 'wrong', resourceType: 'skill', resourceIds: ['id'] },
    { sourceAgentId: 'target', targetAgentId: 'target', resourceType: 'skill', resourceIds: ['id'] },
    { sourceAgentId: 'source /?', targetAgentId: 'target', resourceType: 'unknown', resourceIds: ['id'] },
    { sourceAgentId: 'source /?', targetAgentId: 'target', resourceType: 'skill', resourceIds: [' '] },
  ]) {
    const f = await fixture(t); assert.ok((await f.post('import_resources', input)).status >= 400);
    assert.ok(f.calls.every(call => call.options.method === 'GET'));
  }
  const disabled = await fixture(t, { env: { PILOTDECK_MODULE_ADMIN: '0' } });
  assert.equal((await disabled.post('import_resources', { sourceAgentId: 'source /?', targetAgentId: 'target', resourceType: 'skill', resourceIds: ['id'] })).body.error.code, 'COPY_ADMIN_REQUIRED');
  assert.ok(disabled.calls.every(call => call.options.method === 'GET'));
});

test('Copy upstream authentication and resource rejection preserve original refusal without retry', async t => {
  for (const deniedAt of [1, 3]) {
    const f = await fixture(t, { fetch: (_url, _options, index) => index === deniedAt
      ? new Response(JSON.stringify({ detail: 'selected refusal' }), { status: 403 })
      : json(index === 1 ? user : directory) });
    const response = await f.post('list_skills', { sourceAgentId: 'source /?' });
    assert.equal(response.status, 403);
    assert.equal(response.body.error.code, deniedAt === 1 ? 'COPY_IDENTITY_REJECTED' : 'COPY_UPSTREAM_REJECTED');
    assert.equal(f.calls.length, deniedAt);
  }
});

test('Knowledge copy binding refuses every explicit alternate identity before auth then preserves signal', async t => {
  const f = await fixture(t), selected = { tenantId: 'tenant', actorUserId: 'actor', agentId: 'target' };
  for (const key of ['tenantId', 'tenant_id', 'actorUserId', 'actor_user_id', 'agentId', 'agent_id'])
    await assert.rejects(f.api.verifyStaffDeckKnowledgeBinding(f.config, { id: 'local' }, selected, { [key]: 'other' }, f.controller.signal),
      error => error.code === 'KNOWLEDGE_SCOPE_FORBIDDEN');
  assert.deepEqual(f.calls, []);
  await f.api.verifyStaffDeckKnowledgeBinding(f.config, { id: 'local' }, selected, {}, f.controller.signal);
  assert.equal(f.calls.length, 2); assert.ok(f.calls.every(call => !call.options.signal.aborted));
});

test('Copy abort during held upstream body prevents next request and returns visible error', async t => {
  let entered;
  const ready = new Promise(resolve => { entered = resolve; });
  const f = await fixture(t, { fetch: (_url, options) => new Response(new ReadableStream({ start(stream) {
    options.signal.addEventListener('abort', () => stream.error(options.signal.reason), { once: true }); entered();
  } })) });
  const pending = f.post('list_agents'); await ready;
  f.controller.abort(new Error('cancelled body'));
  const response = await pending;
  assert.ok(response.status >= 400); assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].options.signal.aborted, true);
});

test('Successful upstream with invalid JSON never reports copy resource or import success', async t => {
  for (const operation of ['list_skills', 'import_resources']) {
    const f = await fixture(t, { fetch: (_url, _options, index) =>
      index === 1 ? json(user) : index === 2 ? json(directory) : new Response('invalid JSON') });
    const response = await f.post(operation, { sourceAgentId: 'source /?', targetAgentId: 'target',
      resourceType: 'skill', resourceIds: ['id'] });
    assert.equal(response.status, 502); assert.equal(response.body.error.code, 'COPY_UPSTREAM_UNAVAILABLE');
    assert.equal(f.calls.length, 3);
    assert.equal(f.calls.filter(call => call.options.method === 'POST').length, operation === 'import_resources' ? 1 : 0);
  }
});

test('Import body cancellation refuses success without retrying admitted mutation', async t => {
  let entered;
  const ready = new Promise(resolve => { entered = resolve; });
  const f = await fixture(t, { fetch: (_url, options, index) => {
    if (index < 3) return json(index === 1 ? user : directory);
    return new Response(new ReadableStream({ start(stream) {
      options.signal.addEventListener('abort', () => stream.error(options.signal.reason), { once: true }); entered();
    } }));
  } });
  const pending = f.post('import_resources', { sourceAgentId: 'source /?', targetAgentId: 'target',
    resourceType: 'skill', resourceIds: ['id'] });
  await ready; f.controller.abort(new Error('import response cancelled'));
  const response = await pending;
  assert.equal(response.status, 502); assert.equal(response.body.error.code, 'COPY_UPSTREAM_UNAVAILABLE');
  assert.equal(f.calls.length, 3); assert.equal(f.calls.filter(call => call.options.method === 'POST').length, 1);
});

test('Rejected upstream with unreadable body preserves HTTP refusal and never retries import', async t => {
  const f = await fixture(t, { fetch: (_url, _options, index) =>
    index === 1 ? json(user) : index === 2 ? json(directory) : new Response('invalid refusal body', { status: 409 }) });
  const response = await f.post('import_resources', { sourceAgentId: 'source /?', targetAgentId: 'target',
    resourceType: 'skill', resourceIds: ['id'] });
  assert.equal(response.status, 409); assert.equal(response.body.error.code, 'COPY_UPSTREAM_REJECTED');
  assert.match(response.body.error.message, /409/);
  assert.equal(f.calls.length, 3); assert.equal(f.calls.filter(call => call.options.method === 'POST').length, 1);
});
