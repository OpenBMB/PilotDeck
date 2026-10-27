import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { startA2AServer } from '../../src/adapters/a2a/A2AServer.js';
import { createA2AServerScope } from '../../src/permission/A2AServerScope.js';
import { createA2AServerContinuationPolicy } from '../../src/permission/A2AServerContinuationPolicy.js';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { GatewayInteractionCoordinator } from '../../src/gateway/client/GatewayInteractionCoordinator.js';
import type { Gateway } from '../../src/gateway/protocol/types.js';

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

test('W6 A2A stale wait-only cancel cannot confirm canceled after continuation starts without original abort', async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'W6-a2a-wait-cancel-')));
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
  const local = createLocalGateway({ projectRoot: root, pilotHome: root });
  const coordinator = new GatewayInteractionCoordinator();
  const cancelEntered = gate(), releaseCancel = gate(), started = gate(), releaseRun = gate();
  let submits = 0, aborts = 0, canceledAppends = 0;
  const gateway = {
    async newSession() { return { sessionKey: 'original-task' }; },
    async *submitTurn(input: { runId: string }) {
      submits++; started.resolve(); await releaseRun.promise;
      yield { type: 'turn_completed', runId: input.runId, resultType: 'aborted', finishReason: 'aborted_streaming', usage: {} };
    },
    async abortTurnWithConfirmation(input: { sessionKey: string; runId: string }) {
      aborts++; releaseRun.resolve(); return { ...input, request: 'requested', cleanup: 'normal_path_completed' };
    },
    async closeSession() {},
    reconnectInteraction: coordinator.reconnect.bind(coordinator), disconnectInteraction: coordinator.disconnect.bind(coordinator),
    async listPermissions() { return { requests: [] }; }, permissionDecide: coordinator.decidePermission.bind(coordinator),
  } as unknown as Gateway;
  const scope = await createA2AServerScope({ projectRoot: root, token: 'W6-local-wait', skills: [] });
  const server = await startA2AServer({ gateway, scope,
    continuation: createA2AServerContinuationPolicy({ kind: 'input', prompt: 'Original task input' }),
    async prepare() {}, facts: {
      read: local.registry.readA2AServerTask.bind(local.registry),
      admit: local.registry.admitA2AServerTask.bind(local.registry),
      suspend: local.registry.suspendA2AServerTask.bind(local.registry),
      consume: local.registry.consumeA2AServerTask.bind(local.registry),
      async append(fact) {
        if (fact.event.kind === 'status' && fact.event.status.state === 'TASK_STATE_CANCELED') {
          canceledAppends++; if (canceledAppends === 1) { cancelEntered.resolve(); await releaseCancel.promise; }
        }
        return local.registry.appendA2AServerTaskEvent(fact);
      },
    } });
  const rpc = async (method: string, params: Record<string, unknown>) => {
    const response = await fetch(server.endpoint, { method: 'POST', headers: {
      authorization: 'Bearer W6-local-wait', 'content-type': 'application/json',
    }, body: JSON.stringify({ jsonrpc: '2.0', id: method, method, params }), signal: AbortSignal.timeout(5000) });
    return response.json();
  };
  let canceling: Promise<any> | undefined;
  try {
    const sent = await rpc('SendMessage', { message: { messageId: 'initial', role: 'ROLE_USER', parts: [{ text: 'wait' }] } });
    assert.equal(sent.result.task.status.state, 'TASK_STATE_INPUT_REQUIRED');
    assert.equal(submits, 0);
    canceling = rpc('CancelTask', { id: 'original-task' }); await cancelEntered.promise;
    const resumed = await rpc('SendMessage', { configuration: { returnImmediately: true }, message: {
      messageId: 'answer', role: 'ROLE_USER', taskId: 'original-task', contextId: sent.result.task.contextId, parts: [{ text: 'run' }],
    } });
    assert.equal(resumed.error, undefined); await started.promise; assert.equal(submits, 1);
    releaseCancel.resolve(); const canceled = await canceling;
    assert.ok(canceled.error || aborts === 1,
      'Stale wait-only cancellation returned canceled while resumed original execution is live and never aborted');
    const view = await local.registry.readA2AServerTask({ projectKey: root, sessionId: 'original-task', taskId: 'original-task' });
    assert.ok(view?.wait?.consumed); assert.equal(submits, 1);
  } finally {
    releaseCancel.resolve(); releaseRun.resolve(); await Promise.allSettled([canceling]);
    await server.dispose().catch(() => {}); coordinator.dispose('closed');
    await local.dispose(); await rm(root, { recursive: true, force: true });
  }
});
