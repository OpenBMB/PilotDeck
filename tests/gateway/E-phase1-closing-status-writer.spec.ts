import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AgentHandle } from "../../src/agent/scope/AgentHandle.js";
import type { AgentSession } from "../../src/agent/session/AgentSession.js";
import { GatewaySessionHistoryBundle } from "../../src/cli/GatewaySessionHistoryBundle.js";
import { InProcessGateway } from "../../src/gateway/client/InProcessGateway.js";
import { SessionRouter } from "../../src/gateway/SessionRouter.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { nodeProjectSessionStorageProvider } from "../../src/session/storage/ProjectSessionStorageProvider.js";
import { readTranscript } from "../../src/session/transcript/TranscriptReader.js";

function gate() {
  let open!: () => void;
  const promise = new Promise<void>(resolve => { open = resolve; });
  return { promise, open };
}

test("failure status waits for the original JSONL writer close before cold restore", { timeout: 10_000 }, async () => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-e-status-writer-"));
  const closing = gate(), release = gate();
  const trace: string[] = [];
  let creates = 0;
  let path = "";
  const provider = {
    ...nodeProjectSessionStorageProvider,
    create(input: Parameters<typeof nodeProjectSessionStorageProvider.create>[0]) {
      const backend = nodeProjectSessionStorageProvider.create(input);
      const id = ++creates;
      path = input.transcriptPath;
      return { ...backend, persistence: new Proxy(backend.persistence, {
        get(target, key) {
          if (key === "acquireWriter") return async () => {
            trace.push(`acquire:${id}`);
            await target.acquireWriter!();
            trace.push(`acquired:${id}`);
          };
          if (key === "close") return async () => {
            trace.push(`closing:${id}`);
            if (id === 1) { closing.open(); await release.promise; }
            await target.close!();
            trace.push(`closed:${id}`);
          };
          const value = Reflect.get(target, key);
          return typeof value === "function" ? value.bind(target) : value;
        },
      }) };
    },
  };
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "s", storageProvider: provider });
  const history = new GatewaySessionHistoryBundle({ fallbackProjectRoot: root, pilotHome: root,
    storageProvider: provider, sessionCatalog: { list: async () => [] }, now: () => new Date(0),
    transactionOwner: { instanceId: "E", pid: process.pid } });
  const handle = new AgentHandle({ sessionId: "s", abort() {},
    recordAgentStatusMessage: async (turnId, status) => {
      await storage.transcript.recordAgentStatusMessage("s", turnId, status);
      return true;
    },
  } as AgentSession, { onDispose: () => storage.dispose() });
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => handle });
  const gateway = new InProcessGateway(router, { recordAgentStatusMessage: input => history.recordAgentStatusMessage(input) });
  try {
    await storage.restore();
    await router.getOrCreate({ sessionKey: "s", channelKey: "test" });
    const status = { event: "gateway_submit_failed", kind: "error" as const, text: "Original import failed" };
    await gateway.recordAgentStatusMessage({ sessionKey: "s", turnId: "before", status });
    assert.equal(creates, 1, "live append uses the original writer");
    const close = router.close("s");
    await closing.promise;
    let appended = false;
    const append = gateway.recordAgentStatusMessage({ sessionKey: "s", turnId: "failed-import", status }).then(result => {
      appended = true;
      return result;
    });
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(appended, false);
    assert.equal(creates, 1, "no contender is created while the original writer is closing");
    release.open();
    await close;
    assert.deepEqual(await append, { recorded: true });
    assert.equal(creates, 2);
    assert.ok(trace.indexOf("closed:1") < trace.indexOf("acquire:2"), JSON.stringify(trace));
    const entries = (await readTranscript(path)).entries.filter(entry => entry.type === "agent_status_message");
    assert.deepEqual(entries.map(entry => entry.turnId), ["before", "failed-import"]);
  } finally {
    release.open();
    await router.shutdown();
    await storage.dispose();
    await rm(root, { recursive: true, force: true });
  }
});

test("failed original owner release blocks concurrent and later cold status writers", async () => {
  const closing = gate(), release = gate();
  const primary = new Error("original writer close failed");
  const handle = new AgentHandle({ sessionId: "s", abort() {} } as AgentSession, { onDispose: async () => {
    closing.open(); await release.promise; throw primary;
  } });
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => handle });
  let coldWrites = 0;
  const gateway = new InProcessGateway(router, { recordAgentStatusMessage: async () => { coldWrites++; return { recorded: true }; } });
  await router.getOrCreate({ sessionKey: "s", channelKey: "test" });
  const close = router.close("s");
  const rejectedClose = assert.rejects(close, error => error === primary || error instanceof AggregateError && error.errors.includes(primary));
  await closing.promise;
  const input = { sessionKey: "s", turnId: "t", status: { event: "failure", kind: "error" as const, text: "Failed" } };
  const concurrent = assert.rejects(gateway.recordAgentStatusMessage(input));
  release.open();
  await rejectedClose; await concurrent;
  await assert.rejects(gateway.recordAgentStatusMessage(input));
  await assert.rejects(router.getOrCreate({ sessionKey: "s", channelKey: "test" }));
  assert.equal(coldWrites, 0);
  await assert.rejects(router.shutdown(), AggregateError);
});

test("failure status persistence rejection retains the primary submission error", async () => {
  const primary = new Error("original import failed");
  const writerError = new Error("status writer failed");
  const router = { beginTurn: () => true, getOrCreate: async () => { throw primary; }, endTurn() {} } as unknown as SessionRouter;
  const gateway = new InProcessGateway(router, { recordAgentStatusMessage: async () => { throw writerError; } });
  await assert.rejects(async () => {
    for await (const _event of gateway.submitTurn({ sessionKey: "s", channelKey: "test", runId: "r", message: "hello" })) {}
  }, error => error instanceof AggregateError && error.cause === primary
    && error.errors[0] === primary && error.errors[1] === writerError);
});
