import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { WebSocketServer } from "ws";
import { createAgentProjectSessionStorage, type ProjectSessionForkResult } from "../../src/session/index.js";
import { forkWebSession } from "../../src/web/server/forkSession.js";
import { InProcessGateway } from "../../src/gateway/client/InProcessGateway.js";
import { SessionRouter } from "../../src/gateway/SessionRouter.js";
import { GatewayWsConnection } from "../../src/gateway/server/GatewayWsConnection.js";
import { GatewayTransport } from "../../packages/sdk/src/transport.js";
import { createPilotDeckClientWithTransportFactory } from "../../packages/sdk/src/client.js";
import { forkSession } from "../../packages/sdk/src/index.js";
import { commitTranscript } from "../../src/agent/runtime/context/CommitReceipt.js";
import { commitLoopPluginStateHistory, readLoopPluginStateHistory } from "../../src/session/plugins/LoopPluginStateHistory.js";
import { createAgentSession } from "../../src/agent/session/createAgentSession.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";
import { ToolRegistry } from "../../src/tool/registry/ToolRegistry.js";

const recovery: NonNullable<ProjectSessionForkResult["recovery"]> = {
  history: { status: "restored", entryId: "confirmed-entry", sequence: 3 },
  plugins: { status: "unavailable", reason: "snapshot_after_cut" },
  files: { status: "current", reason: "current_storage_copy" },
  world: { status: "unavailable", reason: "execution_state_not_restorable" },
};
const auxiliary: ProjectSessionForkResult["auxiliary"] = { completeness: "complete", scopes: [] };

function assertUnavailable(value: unknown) {
  assert.ok(value && typeof value === "object");
  for (const layer of ["history", "plugins", "files", "world"]) {
    assert.deepEqual((value as Record<string, unknown>)[layer], {
      status: "unavailable", reason: "fork_recovery_unavailable",
    });
  }
}

test("web fork preserves owner recovery and does not infer it from complete auxiliary copying", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-phase3-recovery-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { projectRoot: root, pilotHome: join(root, "home") };
  const source = createAgentProjectSessionStorage({ ...options, sessionId: "source" });
  await source.transcript.recordAcceptedInput("source", "turn", [{ role: "user", content: [{ type: "text", text: "fork" }] }]);
  const fromEntryId = (await source.persistence.load()).entries[0].entryId!;
  await source.dispose();
  const input = { sessionKey: "source", fromEntryId };
  const report = await forkWebSession(input, { ...options,
    sessionForkPort: { async fork() { return { auxiliary, recovery }; } } });
  assert.deepEqual(report.recovery, recovery);
  const legacy = await forkWebSession(input, { ...options,
    sessionForkPort: { async fork() { return { auxiliary }; } } });
  assert.equal(legacy.auxiliary?.completeness, "complete");
  assertUnavailable(legacy.recovery);
  let commits = 0;
  const current = await forkWebSession(input, { ...options,
    sessionForkPort: { async fork() { return { auxiliary, recovery }; } },
    executionStorageFork: async () => ({ capabilities: { storage: "current", historicalFiles: false,
      executionState: false, copiedScopes: ["workspace", "home", "spill", "artifact"] },
      async commit() { commits++; }, async rollback() {} }),
  });
  assert.equal(commits, 1);
  assert.deepEqual(current.recovery?.history, recovery.history);
  assert.deepEqual(current.recovery?.files, { status: "current", reason: "current_storage_copy_not_historical" });
  assert.deepEqual(current.recovery?.world, { status: "unavailable", reason: "execution_state_not_restorable" });
  const unknown = await forkWebSession(input, { ...options,
    sessionForkPort: { async fork() { return { auxiliary, recovery }; } },
    executionStorageFork: async () => ({ async commit() {}, async rollback() {} }),
  });
  assert.deepEqual(unknown.recovery?.files, { status: "unavailable", reason: "execution_fork_capabilities_unknown" });
  let rollbacks = 0;
  const failedCommit = new Error("commit failed");
  await assert.rejects(forkWebSession(input, { ...options,
    sessionForkPort: { async fork() { return { auxiliary, recovery }; } },
    executionStorageFork: async () => ({ capabilities: { storage: "current", historicalFiles: false,
      executionState: false, copiedScopes: ["workspace"] },
      async commit() { throw failedCommit; }, async rollback() { rollbacks++; } }),
  }), error => error === failedCommit);
  assert.equal(rollbacks, 1);
});

test("public SDK fork entry points preserve layered recovery over real local Gateway WS and mark old peers unavailable", async () => {
  let reports = true;
  const gateway = new InProcessGateway(new SessionRouter({ idleSweepIntervalMs: 0,
    createSession: () => assert.fail("fork must not execute a turn") }), { forkSession: async () => ({
    newSessionKey: "target", prefillText: "", carriedMessageCount: 0, auxiliary,
    ...(reports ? { recovery } : {}),
  }) });
  const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  server.on("connection", socket => new GatewayWsConnection({
    onMessage: handler => socket.on("message", data => handler(data.toString())),
    onClose: handler => socket.on("close", handler), sendText: message => socket.send(message),
    close: (code, reason) => socket.close(code, reason),
  }, { token: "fixture", serverVersion: "fixture", gateway }));
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const url = `ws://127.0.0.1:${address.port}`;
  const client = createPilotDeckClientWithTransportFactory({}, () => new GatewayTransport({ url, token: "fixture" }));
  try {
    assert.deepEqual((await client.sessions.fork("source", { fromEntryId: "entry" })).recovery, recovery);
    assert.deepEqual((await forkSession("source", { gatewayUrl: url, authToken: "fixture", fromEntryId: "entry" })).recovery, recovery);
    reports = false;
    assertUnavailable((await client.sessions.fork("source", { fromEntryId: "entry" })).recovery);
    assertUnavailable((await forkSession("source", { gatewayUrl: url, authToken: "fixture", fromEntryId: "entry" })).recovery);
  } finally {
    await client.close();
    await new Promise<void>(resolve => server.close(() => resolve()));
    await gateway.dispose();
  }
});

test("native middle-history fork restores the matching earlier plugin snapshot and excludes a later save", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-phase3-native-history-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { projectRoot: root, pilotHome: join(root, "home") };
  const source = createAgentProjectSessionStorage({ ...options, sessionId: "source" });
  try {
    for (const [turnId, count] of [["first", 7], ["second", 99]] as const) {
      await source.transcript.recordSessionEvent("source", turnId, { type: "turn_started" });
      await source.transcript.recordAcceptedInput("source", turnId, [{ role: "user", content: [{ type: "text", text: turnId }] }]);
      await source.transcript.recordSessionEvent("source", turnId, { type: "step_started", step: 1 });
      await source.transcript.recordDurableMessage("source", turnId, { role: "assistant", content: [{ type: "text", text: `${count}` }] });
      await source.transcript.recordSessionEvent("source", turnId, { type: "step_completed", step: 1, outcome: "completed" });
      const result = { type: "success" as const, sessionId: "source", turnId, stopReason: "completed" as const,
        usage: {}, permissionDenials: [], turns: 1, startedAt: "2026-10-20T00:00:00.000Z", completedAt: "2026-10-20T00:00:00.001Z" };
      await commitTranscript(source.transcript, `${turnId}:result`, result,
        () => source.transcript.recordTurnResult("source", turnId, result), {
          sessionId: "source", turnId, expectedEntries: [{ type: "turn_result", result }],
        });
      const anchor = (await source.persistence.load()).entries.find(entry => entry.type === "turn_result" && entry.turnId === turnId)!;
      await commitLoopPluginStateHistory({ writer: source.transcript, readHistory: () => source.persistence.load(),
        sessionId: "source", turnId, anchor: { entryId: anchor.entryId!, sequence: anchor.sequence },
        state: { counter: { version: 1, value: count } }, operationId: `${turnId}:plugin-state` });
    }
    const original = (await source.persistence.load()).entries;
    for (const [turnId, kind, expected] of [["second", "assistant_message", "restored"],
      ["second", "accepted_input", "restored"], ["first", "assistant_message", "unavailable"]] as const) {
      const selected = original.find(entry => entry.type === kind && entry.turnId === turnId)!;
      const fork = await forkWebSession({ sessionKey: "source", fromEntryId: selected.entryId! }, options);
      assert.notEqual(fork.newSessionKey, "source");
      assert.equal(fork.recovery?.history.status, "restored");
      assert.equal(fork.recovery?.plugins.status, expected);
      const cold = createAgentProjectSessionStorage({ ...options, sessionId: fork.newSessionKey });
      try {
        const entries = (await cold.restore()).entries;
        const last = entries.at(-1)!;
        const state = readLoopPluginStateHistory(entries, fork.newSessionKey, { entryId: last.entryId!, sequence: last.sequence });
        assert.equal(state.status, expected);
        if (state.status === "restored") assert.deepEqual(state.snapshot.state, { counter: { version: 1, value: 7 } });
        assert.equal(entries.some(entry => entry.type === "session_metadata"
          && entry.metadata.loopPluginStateHistory?.state.counter?.value === 99), false);
        let restoredInput: unknown;
        const session = createAgentSession({ sessionId: fork.newSessionKey, storage: cold, restoredEntries: entries,
          config: { provider: "fixture", model: "fixture", cwd: root, permissionMode: "default",
            permissionContext: createDefaultPermissionContext({ cwd: root, canPrompt: false }) },
          dependencies: { router: {} as never,
            tools: { registry: new ToolRegistry(), scheduler: { executeAll: async () => [] } as never } },
          agentLoopFactory(input) {
            restoredInput = input.pluginState;
            return { snapshotFileState: () => ({}), async *run() { return assert.fail("restore must not replay an effect"); } };
          },
        });
        try {
          assert.deepEqual(restoredInput, expected === "restored" ? { counter: { version: 1, value: 7 } } : undefined);
        } finally { await session.dispose(); }
      } finally { await cold.dispose(); }
    }
    assert.deepEqual((await source.persistence.load()).entries, original);
  } finally { await source.dispose(); }
});
