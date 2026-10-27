import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { startA2AServer } from "../../src/adapters/a2a/A2AServer.js";
import { createA2AServerScope } from "../../src/permission/A2AServerScope.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { admitServerTask, appendServerTaskEvent, readServerTask } from "../../src/session/events/A2AObservation.js";
import { GatewayInteractionCoordinator } from "../../src/gateway/client/GatewayInteractionCoordinator.js";
import type { Gateway } from "../../src/gateway/protocol/types.js";

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}
const flushed = () => new Promise<void>(resolve => setImmediate(resolve));
function taskState(value: unknown) {
  assert.ok(value && typeof value === "object" && "state" in value);
  return value.state;
}

test("W6 A2A shutdown waits admitted original fact append and close while native facts retain success or unknown", { timeout: 15000 }, async () => {
  for (const rejectAppend of [false, true]) {
    const root = await realpath(await mkdtemp(join(tmpdir(), "W6-a2a-append-")));
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "saved-task" });
    const coordinator = new GatewayInteractionCoordinator();
    const appending = gate(), releaseAppend = gate(), closing = gate(), releaseClose = gate(), factSettled = gate();
    const original = new Error("original artifact append refused");
    let submits = 0, closes = 0, aborts = 0, prepares = 0, artifactAttempts = 0, unknownAppends = 0, stopped = false;
    const gateway = {
      async newSession() { return { sessionKey: "saved-task" }; },
      async *submitTurn(input: { runId: string }) {
        submits++;
        yield { type: "assistant_text_delta", runId: input.runId, blockId: "original-block", text: "original artifact" };
        yield { type: "turn_completed", runId: input.runId, resultType: "aborted", finishReason: "aborted_streaming", usage: {} };
      },
      async closeSession(input: { sessionKey: string }) {
        assert.equal(input.sessionKey, "saved-task"); closes++; closing.resolve(); await releaseClose.promise;
        coordinator.closeSession(input.sessionKey, "test_closed");
      },
      async abortTurnWithConfirmation(input: { sessionKey: string; runId: string }) {
        assert.equal(input.sessionKey, "saved-task"); aborts++;
        return { ...input, request: "requested", cleanup: "normal_path_completed" };
      },
      reconnectInteraction: coordinator.reconnect.bind(coordinator), disconnectInteraction: coordinator.disconnect.bind(coordinator),
      async listPermissions() { return { requests: [] }; },
      permissionDecide: coordinator.decidePermission.bind(coordinator),
    } as unknown as Gateway;
    const scope = await createA2AServerScope({ token: "W6-local-append", projectRoot: root, skills: [] });
    const read = async () => readServerTask((await storage.persistence.load()).entries,
      { projectKey: root, sessionId: "saved-task", taskId: "saved-task" });
    const server = await startA2AServer({ gateway, scope, async prepare() { prepares++; }, facts: {
      async read(bound, history) { return readServerTask((await storage.persistence.load()).entries, bound, history); },
      admit: input => admitServerTask(storage, input),
      async append(fact) {
        assert.equal(fact.binding.sessionId, "saved-task"); assert.equal(fact.binding.taskId, "saved-task");
        if (fact.event.kind === "artifact") {
          artifactAttempts++; appending.resolve(); await releaseAppend.promise; if (rejectAppend) throw original;
        }
        if (fact.event.kind === "result_unknown") unknownAppends++;
        const result = await appendServerTaskEvent(storage, fact);
        if (fact.event.kind === "result_unknown" || fact.event.kind === "status" && fact.event.status.state === "TASK_STATE_CANCELED") factSettled.resolve();
        return result;
      },
    } });
    try {
      const response = await fetch(server.endpoint, { method: "POST", headers: {
        authorization: "Bearer W6-local-append", "content-type": "application/json",
      }, body: JSON.stringify({ jsonrpc: "2.0", id: "original-send", method: "SendMessage", params: {
        configuration: { returnImmediately: true }, message: { messageId: "original-message", role: "ROLE_USER", parts: [{ text: "hello" }] },
      } }), signal: AbortSignal.timeout(3000) });
      const wire = await response.json(); assert.equal(wire.result.task.id, "saved-task");
      await appending.promise;
      const stopping = server.dispose(); assert.equal(server.dispose(), stopping);
      void stopping.then(() => { stopped = true; });
      await flushed(); assert.equal(stopped, false); assert.equal(closes, 0);
      const before = await read(); assert.equal(taskState(before?.task.status), "TASK_STATE_WORKING");
      assert.equal((before?.task.artifacts as unknown[] | undefined)?.length ?? 0, 0);
      releaseAppend.resolve(); await closing.promise; await factSettled.promise; await flushed(); assert.equal(stopped, false);
      const settled = await read(); assert.ok(settled); assert.equal(settled.binding.sessionId, "saved-task");
      if (rejectAppend) {
        assert.equal(settled.execution.kind, "result_unknown"); assert.equal(unknownAppends, 1);
        assert.equal((settled.task.artifacts as unknown[] | undefined)?.length ?? 0, 0);
      } else {
        assert.equal(settled.execution.kind, "known"); assert.equal(taskState(settled.task.status), "TASK_STATE_CANCELED");
        assert.equal((settled.task.artifacts as unknown[]).length, 1); assert.equal(unknownAppends, 0);
      }
      releaseClose.resolve(); await stopping; assert.equal(server.dispose(), stopping);
      assert.equal(submits, 1); assert.equal(prepares, 1); assert.equal(closes, 1); assert.equal(aborts, 1); assert.equal(artifactAttempts, 1);
      const cold = await read(); assert.deepEqual(cold, settled);
    } finally {
      releaseAppend.resolve(); releaseClose.resolve(); await server.dispose().catch(() => {});
      coordinator.dispose("test_closed"); await storage.dispose(); await rm(root, { recursive: true, force: true });
    }
  }
});
