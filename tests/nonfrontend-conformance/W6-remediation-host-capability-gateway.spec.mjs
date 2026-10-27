import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createPilotDeckHostCapabilityGateway, PILOTDECK_HOST_UI_OPERATIONS, PILOTDECK_HOST_CALLBACK_OPERATIONS,
} from '../../ui/server/pilotdeck-host-capability-gateway.mjs';

function gate() { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
const refusal = code => error => error.code === code;

for (const callback of [false, true]) test(`Host capability selected Port preserves all declared ${callback ? 'callback' : 'UI'} operations`, async () => {
  const operations = callback ? PILOTDECK_HOST_CALLBACK_OPERATIONS : PILOTDECK_HOST_UI_OPERATIONS;
  const principal = { actor: 'original' }, controller = new AbortController(), calls = [];
  const response = { status: 207, body: { original: true } };
  const port = { operations, async call(...args) { calls.push(args); return response; } };
  const api = createPilotDeckHostCapabilityGateway({ gateway: { moduleHostCapabilities: port }, principal });
  for (const operation of operations) {
    const input = { original: operation };
    assert.equal(await api.call(operation, input, { callback, signal: controller.signal }), response);
    const call = calls.at(-1); assert.equal(call[0], operation); assert.equal(call[1], input); assert.equal(call[2].principal, principal); assert.equal(call[2].signal, controller.signal);
  }
  assert.equal(calls.length, operations.length);
});

test('Host capability refuses wrong operation domain, malformed input and scope override before dispatch', async () => {
  let calls = 0; const operations = [...PILOTDECK_HOST_UI_OPERATIONS, ...PILOTDECK_HOST_CALLBACK_OPERATIONS];
  const api = createPilotDeckHostCapabilityGateway({ port: { operations, call() { calls++; } } });
  await assert.rejects(api.call('task_start'), refusal('PILOTDECK_HOST_OPERATION_UNSUPPORTED'));
  await assert.rejects(api.call('list_tools', {}, { callback: true }), refusal('PILOTDECK_HOST_OPERATION_UNSUPPORTED'));
  for (const input of [null, [], false, 'input']) await assert.rejects(api.call('list_tools', input), refusal('PUBLIC_INPUT_INVALID'));
  for (const key of ['tenantId', 'tenant_id', 'actorUserId', 'actor_user_id', 'credentialId', 'agentId', 'agent_id']) {
    await assert.rejects(api.call('list_tools', { [key]: undefined }), refusal('PUBLIC_SCOPE_OVERRIDE'));
  }
  assert.equal(calls, 0);
});

test('Host capability requires selected declaration and never falls back after selected refusal', async () => {
  let fallback = 0;
  for (const port of [{ operations: [], call() {} }, { operations: ['list_model_catalog'] }, { call() {}, operations: 'list_model_catalog' }]) {
    const api = createPilotDeckHostCapabilityGateway({ gateway: { modelCatalogList() { fallback++; } }, port });
    await assert.rejects(api.call('list_model_catalog'), refusal('PILOTDECK_HOST_CAPABILITY_UNAVAILABLE'));
  }
  assert.equal(fallback, 0);
});

test('Host capability preserves original selected error once without fallback or replay', async () => {
  const original = new Error('original provider refusal'); let calls = 0, fallback = 0;
  const api = createPilotDeckHostCapabilityGateway({ gateway: { modelCatalogList() { fallback++; } }, port: { operations: ['list_model_catalog'], async call() { calls++; throw original; } } });
  await assert.rejects(api.call('list_model_catalog'), error => error === original);
  assert.equal(calls, 1); assert.equal(fallback, 0);
});

test('Host capability validates returned status without transforming valid response identity', async () => {
  for (const status of [undefined, '200', 99, 600, 200.5]) {
    const api = createPilotDeckHostCapabilityGateway({ port: { operations: ['list_tools'], async call() { return { status, body: {} }; } } });
    await assert.rejects(api.call('list_tools'), refusal('PILOTDECK_HOST_RESPONSE_INVALID'));
  }
});

test('Host capability abort fences before dispatch and after held selected result', async () => {
  const pending = gate(), controller = new AbortController(); let calls = 0;
  const api = createPilotDeckHostCapabilityGateway({ port: { operations: ['list_tools'], call() { calls++; return pending.promise; } } });
  const task = api.call('list_tools', {}, { signal: controller.signal });
  const reason = new Error('original cancellation'); controller.abort(reason); pending.resolve({ status: 200, body: {} });
  await assert.rejects(task, error => error === reason); assert.equal(calls, 1);
  await assert.rejects(api.call('list_tools', {}, { signal: controller.signal }), error => error === reason); assert.equal(calls, 1);
});

test('Host capability public catalog fallback maps only original model and skill projections', async () => {
  const calls = [], items = [{ provider: 'p', model: 'm', displayName: 'Original', available: false, extra: 7 }];
  const api = createPilotDeckHostCapabilityGateway({ gateway: {
    async modelCatalogList(input) { calls.push(['models', input]); return { items, defaultSelection: { provider: 'p', model: 'm' } }; },
    async skillsList(input) { calls.push(['skills', input]); return { items: [{ slug: 'original', extra: 8 }] }; },
  } });
  assert.deepEqual((await api.call('list_model_catalog')).body.data, [{ ...items[0], name: 'Original', enabled: false, is_default: true }]);
  assert.deepEqual((await api.call('list_general_skills')).body.data, [{ slug: 'original', extra: 8, id: 'original' }]);
  await assert.rejects(api.call('create_tool'), refusal('PILOTDECK_HOST_CAPABILITY_UNAVAILABLE'));
  assert.deepEqual(calls, [['models', { includeAuto: false }], ['skills', {}]]);
});

test('Host capability fallback malformed catalog and postabort result refuse without retry', async () => {
  for (const operation of ['list_model_catalog', 'list_general_skills']) {
    const api = createPilotDeckHostCapabilityGateway({ gateway: { async modelCatalogList() { return {}; }, async skillsList() { return { items: null }; } } });
    await assert.rejects(api.call(operation), refusal('PILOTDECK_HOST_RESPONSE_INVALID'));
  }
  const pending = gate(), controller = new AbortController(); let calls = 0;
  const api = createPilotDeckHostCapabilityGateway({ gateway: { modelCatalogList() { calls++; return pending.promise; } } });
  const task = api.call('list_model_catalog', {}, { signal: controller.signal }); const reason = new Error('cancelled catalog');
  controller.abort(reason); pending.resolve({ items: [] }); await assert.rejects(task, error => error === reason); assert.equal(calls, 1);
});
