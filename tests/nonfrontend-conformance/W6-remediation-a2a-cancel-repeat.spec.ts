import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { startA2AServer } from '../../src/adapters/a2a/A2AServer.js';
import { createA2AServerScope } from '../../src/permission/A2AServerScope.js';
import { createAgentProjectSessionStorage } from '../../src/session/storage/ProjectSessionStorage.js';
import { admitServerTask, appendServerTaskEvent, readServerTask } from '../../src/session/events/A2AObservation.js';
import { GatewayInteractionCoordinator } from '../../src/gateway/client/GatewayInteractionCoordinator.js';
import type { Gateway } from '../../src/gateway/protocol/types.js';

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}
const tick = () => new Promise<void>(resolve => setImmediate(resolve));

for (const confirmed of [true, false]) {
  test(`W6 A2A repeated CancelTask with lost response shares original ${confirmed ? 'confirmed' : 'unknown'} cancellation`, async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), 'W6-a2a-cancel-')));
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: 'original-task' });
    const coordinator = new GatewayInteractionCoordinator();
    const started = gate(), abortEntered = gate(), releaseAbort = gate(), releaseRun = gate();
    const closeEntered = gate(), releaseClose = gate(), secondRead = gate();
    let submits = 0, aborts = 0, closes = 0, disconnects = 0, prepares = 0, cancelReads = 0;
    let countCancelReads = false;
    const gateway = {
      async newSession() { return { sessionKey: 'original-task' }; },
      async *submitTurn(input: { runId: string }) {
        submits++; started.resolve(); await releaseRun.promise;
        yield { type: 'turn_completed', runId: input.runId, resultType: 'aborted', finishReason: 'aborted_streaming', usage: {} };
      },
      async abortTurnWithConfirmation(input: { sessionKey: string; runId: string }) {
        assert.equal(input.sessionKey, 'original-task'); aborts++; abortEntered.resolve();
        await releaseAbort.promise; releaseRun.resolve();
        return { ...input, request: 'requested', cleanup: confirmed ? 'normal_path_completed' : 'unknown' };
      },
      async closeSession(input: { sessionKey: string }) {
        assert.equal(input.sessionKey, 'original-task'); closes++; closeEntered.resolve();
        await releaseClose.promise; coordinator.closeSession(input.sessionKey, 'closed');
      },
      reconnectInteraction: coordinator.reconnect.bind(coordinator),
      async disconnectInteraction(input: Parameters<GatewayInteractionCoordinator['disconnect']>[0]) {
        disconnects++; return coordinator.disconnect(input);
      },
      async listPermissions() { return { requests: [] }; },
      permissionDecide: coordinator.decidePermission.bind(coordinator),
    } as unknown as Gateway;
    const scope = await createA2AServerScope({ token: 'W6-cancel-only', projectRoot: root, skills: [] });
    const read = async () => readServerTask((await storage.persistence.load()).entries,
      { projectKey: root, sessionId: 'original-task', taskId: 'original-task' });
    const server = await startA2AServer({ gateway, scope, async prepare() { prepares++; }, facts: {
      async read(bound, history) {
        if (countCancelReads && ++cancelReads === 2) secondRead.resolve();
        return readServerTask((await storage.persistence.load()).entries, bound, history);
      },
      admit: input => admitServerTask(storage, input),
      append: fact => appendServerTaskEvent(storage, fact),
    } });
    const rpc = async (id: string, method: string, params: Record<string, unknown>, signal?: AbortSignal) => {
      const response = await fetch(server.endpoint, { method: 'POST', headers: {
        authorization: 'Bearer W6-cancel-only', 'content-type': 'application/json',
      }, body: JSON.stringify({ jsonrpc: '2.0', id, method, params }), signal });
      return response.json();
    };
    const lost = new AbortController();
    let first: Promise<unknown> | undefined, second: Promise<any> | undefined;
    try {
      const sent = await rpc('send', 'SendMessage', { configuration: { returnImmediately: true },
        message: { messageId: 'original-message', role: 'ROLE_USER', parts: [{ text: 'hello' }] } });
      assert.equal(sent.result.task.id, 'original-task'); await started.promise;
      countCancelReads = true;
      first = rpc('lost-cancel', 'CancelTask', { id: 'original-task' }, lost.signal).then(
        () => { throw new Error('Lost request unexpectedly received acknowledgement'); }, () => 'lost');
      await abortEntered.promise;
      lost.abort(); assert.equal(await first, 'lost');
      second = rpc('surviving-cancel', 'CancelTask', { id: 'original-task' });
      let settled = false; void second.then(() => { settled = true; });
      await secondRead.promise; await tick();
      assert.equal(settled, false); assert.equal(aborts, 1); assert.equal(closes, 0);
      releaseAbort.resolve(); await closeEntered.promise; await tick();
      assert.equal(settled, false); assert.equal(closes, 1);
      const beforeRelease = await read(); assert.ok(beforeRelease);
      assert.equal(beforeRelease.execution.kind, confirmed ? 'known' : 'result_unknown');
      assert.equal((beforeRelease.task.status as { state: string }).state,
        confirmed ? 'TASK_STATE_CANCELED' : 'TASK_STATE_WORKING');
      releaseClose.resolve(); const result = await second;
      if (confirmed) {
        assert.equal(result.error, undefined);
        assert.equal(result.result.status.state, 'TASK_STATE_CANCELED');
      } else {
        assert.equal(result.error.code, -32603);
        assert.deepEqual(result.error.data, { taskId: 'original-task', execution: 'result_unknown' });
      }
      countCancelReads = false;
      const query = await rpc('query', 'GetTask', { id: 'original-task' });
      assert.equal(query.result.id, 'original-task');
      if (!confirmed) assert.equal(query.result.metadata.pilotdeck.execution, 'result_unknown');
      const repeated = await rpc('late-cancel', 'CancelTask', { id: 'original-task' });
      assert.equal(repeated.error.code, -32002);
      assert.deepEqual(await read(), beforeRelease);
      const entries = (await storage.persistence.load()).entries;
      const cold = readServerTask(entries, { projectKey: root, sessionId: 'original-task', taskId: 'original-task' });
      assert.deepEqual(cold, beforeRelease);
      await server.dispose();
      assert.deepEqual({ submits, aborts, closes, disconnects, prepares },
        { submits: 1, aborts: 1, closes: 1, disconnects: 1, prepares: 1 });
    } finally {
      lost.abort(); releaseAbort.resolve(); releaseRun.resolve(); releaseClose.resolve();
      await Promise.allSettled([first, second]); await server.dispose().catch(() => {});
      coordinator.dispose('closed'); await storage.dispose(); await rm(root, { recursive: true, force: true });
    }
  });
}
