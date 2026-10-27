import assert from 'node:assert/strict';
import test from 'node:test';
import { RemoteGateway } from '../../src/gateway/client/RemoteGateway.js';
import type { GatewayWsClient } from '../../src/gateway/client/GatewayWsClient.js';
import { GatewayWsConnection, type GatewayTextConnection } from '../../src/gateway/server/GatewayWsConnection.js';
import type { Gateway } from '../../src/gateway/protocol/types.js';
import { PILOTDECK_GATEWAY_PROTOCOL_VERSION } from '../../src/gateway/protocol/version.js';

test('W5 3000 original Remote and WebSocket automation dispatch preserve seven uncovered JSON operation results', async () => {
  const calls: { method: string; input: unknown }[] = [], responses: unknown[] = [];
  let receive!: (message: string) => void;
  const pending = new Map<string, (value: unknown) => void>();
  let hello!: () => void;
  const ready = new Promise<void>(resolve => { hello = resolve; });
  const wire: GatewayTextConnection = {
    onMessage(handler) { receive = handler; }, onClose() {}, close() { assert.fail('No protocol close expected'); },
    sendText(message) { const frame = JSON.parse(message); responses.push(frame);
      if (frame.type === 'hello_ok') hello();
      else { assert.equal(frame.type, 'response'); assert.equal(frame.ok, true); const done = pending.get(frame.id); assert.ok(done); pending.delete(frame.id); done(frame.result); }
    },
  };
  const inputs = {
    create: { projectKey: '/project', message: 'Original', schedule: { type: 'once' as const, runAt: '2026-12-01T00:00:00.000Z' } },
    list: { projectKey: '/project', includeHistory: true, limit: 2 },
    delete: { projectKey: '/project', taskId: 'original-task', stopRunning: true },
    stop: { projectKey: '/project', taskId: 'original-task', runId: 'original-run' },
    now: { projectKey: '/project', taskId: 'original-task' },
    apply: { projectKey: '/project', workCycleId: 'original-cycle', projectName: 'Original' },
    rerun: { projectKey: '/project', planId: 'original-plan', projectName: 'Original' },
  };
  const results = {
    create: { task: { taskId: 'original-task', sessionKey: 'cron:original-task', revision: 2 } },
    list: { tasks: [{ taskId: 'original-task' }], recentRuns: [{ runId: 'original-run', outcome: 'result_unknown' }] },
    delete: { deleted: false, stoppedRunId: 'original-run' },
    stop: { stopped: true, taskId: 'original-task', runId: 'original-run', deletedOneTimeTask: true },
    now: { started: false, reason: 'already_running', taskId: 'original-task' },
    apply: { sessionKey: 'always-on/apply:original', error: { code: 'result_unknown', message: 'Query original cycle' } },
    rerun: { runId: 'original-parent', error: { code: 'discovery_busy', message: 'Original owner retained' } },
  };
  const handler = (method: keyof typeof results) => async (input: unknown) => { calls.push({ method, input }); return results[method]; };
  new GatewayWsConnection(wire, { token: 'local-fixture', serverVersion: 'local', gateway: {
    async describeServer() { return { mode: 'in_process' }; },
    cronCreate: handler('create'), cronList: handler('list'), cronDelete: handler('delete'), cronStop: handler('stop'), cronRunNow: handler('now'),
    alwaysOnApply: handler('apply'), alwaysOnRerunPlan: handler('rerun'),
  } as unknown as Gateway });
  receive(JSON.stringify({ type: 'hello', protocolVersion: PILOTDECK_GATEWAY_PROTOCOL_VERSION, clientName: 'test', clientVersion: 'local', token: 'local-fixture' }));
  await ready;
  let sequence = 0;
  const methods: string[] = [];
  const remote = new RemoteGateway({ request(method: string, input: unknown) {
    methods.push(method); const id = 'original-' + ++sequence;
    return new Promise(resolve => { pending.set(id, resolve); receive(JSON.stringify({ type: 'request', id, method, params: input })); });
  } } as unknown as GatewayWsClient);
  const before = JSON.stringify(inputs);
  assert.deepEqual(await remote.cronCreate(inputs.create), results.create);
  assert.deepEqual(await remote.cronList(inputs.list), results.list);
  assert.deepEqual(await remote.cronDelete(inputs.delete), results.delete);
  assert.deepEqual(await remote.cronStop(inputs.stop), results.stop);
  assert.deepEqual(await remote.cronRunNow(inputs.now), results.now);
  assert.deepEqual(await remote.alwaysOnApply(inputs.apply), results.apply);
  assert.deepEqual(await remote.alwaysOnRerunPlan(inputs.rerun), results.rerun);
  assert.deepEqual(methods, ['cron_create', 'cron_list', 'cron_delete', 'cron_stop', 'cron_run_now', 'always_on_apply', 'always_on_rerun_plan']);
  assert.deepEqual(calls, Object.entries(inputs).map(([method, input]) => ({ method, input })));
  assert.equal(responses.length, 8); assert.equal(pending.size, 0); assert.equal(JSON.stringify(inputs), before);
});
