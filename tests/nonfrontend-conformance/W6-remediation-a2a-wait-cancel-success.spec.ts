import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { startA2AServer } from '../../src/adapters/a2a/A2AServer.js';
import { createA2AServerScope } from '../../src/permission/A2AServerScope.js';
import { createA2AServerContinuationPolicy } from '../../src/permission/A2AServerContinuationPolicy.js';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { readAgentProjectSessionPersistence } from '../../src/session/storage/ProjectSessionStorage.js';
import type { Gateway } from '../../src/gateway/protocol/types.js';

test('W6 A2A guarded wait cancellation persists original identity across cold read and rejects continuation', async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'W6-a2a-wait-canceled-')));
  await writeFile(join(root, 'pilotdeck.yaml'), `schemaVersion: 1
agent: { model: test/test }
extension: { builtinPluginsEnabled: { funasr: false } }
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: local-only
      models: { test: {} }
`);
  let local = createLocalGateway({ projectRoot: root, pilotHome: root });
  let submits = 0, prepares = 0, aborts = 0;
  const gateway = {
    async newSession() { return { sessionKey: 'original-task' }; },
    async *submitTurn() { submits++; throw new Error('Canceled admission must not execute'); },
    async abortTurnWithConfirmation() { aborts++; throw new Error('No execution exists'); },
    async closeSession() {},
  } as unknown as Gateway;
  const scope = await createA2AServerScope({ projectRoot: root, token: 'local-only', skills: [] });
  const start = () => startA2AServer({ gateway, scope,
    continuation: createA2AServerContinuationPolicy({ kind: 'input', prompt: 'Original input' }),
    async prepare() { prepares++; }, facts: {
      read: local.registry.readA2AServerTask.bind(local.registry),
      admit: local.registry.admitA2AServerTask.bind(local.registry),
      append: local.registry.appendA2AServerTaskEvent.bind(local.registry),
      suspend: local.registry.suspendA2AServerTask.bind(local.registry),
      consume: local.registry.consumeA2AServerTask.bind(local.registry),
    } });
  let server = await start();
  const rpc = async (method: string, params: Record<string, unknown>) => {
    const response = await fetch(server.endpoint, { method: 'POST', headers: {
      authorization: 'Bearer local-only', 'content-type': 'application/json',
    }, body: JSON.stringify({ jsonrpc: '2.0', id: method, method, params }), signal: AbortSignal.timeout(5000) });
    return response.json();
  };
  const bound = { projectKey: root, sessionId: 'original-task', taskId: 'original-task' };
  try {
    const sent = await rpc('SendMessage', { message: { messageId: 'initial', role: 'ROLE_USER', parts: [{ text: 'wait' }] } });
    assert.equal(sent.result.task.status.state, 'TASK_STATE_INPUT_REQUIRED');
    const before = await local.registry.readA2AServerTask(bound); assert.ok(before?.wait);
    const canceled = await rpc('CancelTask', { id: bound.taskId });
    assert.equal(canceled.error, undefined); assert.equal(canceled.result.status.state, 'TASK_STATE_CANCELED');
    const view = await local.registry.readA2AServerTask(bound); assert.ok(view);
    const guards = view.events.filter(fact => fact.event.kind === 'status' && fact.event.expectedWaitId !== undefined);
    assert.equal(guards.length, 1); assert.equal(guards[0]!.binding.runId, before.binding.runId);
    assert.equal(guards[0]!.event.kind, 'status');
    if (guards[0]!.event.kind === 'status') assert.equal(guards[0]!.event.expectedWaitId, before.wait.wait.waitId);
    const snapshot = await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: bound.sessionId });
    assert.equal(snapshot.entries.filter(entry => entry.type === 'accepted_input' || entry.type === 'turn_result').length, 0);
    await server.dispose(); await local.dispose();
    local = createLocalGateway({ projectRoot: root, pilotHome: root }); server = await start();
    assert.deepEqual(await local.registry.readA2AServerTask(bound), view);
    assert.deepEqual((await rpc('GetTask', { id: bound.taskId })).result, canceled.result);
    const late = await rpc('SendMessage', { message: { messageId: 'late', role: 'ROLE_USER', taskId: bound.taskId,
      contextId: sent.result.task.contextId, parts: [{ text: 'must not resume' }] } });
    assert.equal(late.error.code, -32004);
    assert.equal((await rpc('CancelTask', { id: bound.taskId })).error.code, -32002);
    assert.deepEqual((await readAgentProjectSessionPersistence({ projectRoot: root, pilotHome: root, sessionId: bound.sessionId })).entries, snapshot.entries);
    assert.deepEqual({ submits, prepares, aborts }, { submits: 0, prepares: 0, aborts: 0 });
  } finally { await server.dispose(); await local.dispose(); await rm(root, { recursive: true, force: true }); }
});
