import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createAgentProjectSessionStorage, type ProjectSessionForkResult } from "../../src/session/index.js";
import { forkWebSession } from "../../src/web/server/forkSession.js";
import { once } from "node:events";
import { WebSocketServer } from "ws";
import { InProcessGateway } from "../../src/gateway/client/InProcessGateway.js";
import { GatewayWsConnection } from "../../src/gateway/server/GatewayWsConnection.js";
import { GatewayTransport } from "../../packages/sdk/src/transport.js";
import { createPilotDeckClientWithTransportFactory } from "../../packages/sdk/src/client.js";
import { forkSession } from "../../packages/sdk/src/index.js";
import { SessionRouter } from "../../src/gateway/SessionRouter.js";

test("web fork preserves the provider report and marks old void results unavailable", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-fork-result-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { projectRoot: root, pilotHome: join(root, "home") };
  const source = createAgentProjectSessionStorage({ ...options, sessionId: "source" });
  await source.transcript.recordAcceptedInput("source", "turn", [{ role: "user", content: [{ type: "text", text: "fork" }] }]);
  const fromEntryId = (await source.persistence.load()).entries[0].entryId!;
  await source.dispose();
  const input = { sessionKey: "source", fromEntryId };
  const auxiliary: ProjectSessionForkResult["auxiliary"] = { completeness: "incomplete", scopes: [
    { scope: "tool-results", status: "copied" },
    { scope: "file-history", status: "absent" },
    { scope: "subagents", status: "copied", reason: "subagent_entry_retarget_incomplete" },
  ] };
  const report = await forkWebSession(input, { ...options, sessionForkPort: { async fork() { return { auxiliary }; } } });
  assert.equal(report.auxiliary, auxiliary);
  const legacy = await forkWebSession(input, { ...options, sessionForkPort: { async fork() {} } });
  assert.equal(legacy.auxiliary?.completeness, "incomplete");
  assert.deepEqual(legacy.auxiliary?.scopes.map(item => [item.status, item.reason]),
    Array.from({ length: 3 }, () => ["unavailable", "fork_result_unavailable"]));
  const primary = new Error("fork primary");
  let commits = 0;
  let rollbacks = 0;
  await assert.rejects(forkWebSession(input, { ...options,
    sessionForkPort: { async fork() { throw primary; } },
    executionStorageFork: async () => ({ async commit() { commits++; }, async rollback() { rollbacks++; } }),
  }), error => error === primary);
  assert.equal(commits, 0);
  assert.equal(rollbacks, 1);
});

test("legacy fork missing optional copy methods reports each scope unavailable", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-fork-legacy-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { projectRoot: root, pilotHome: join(root, "home") };
  const source = createAgentProjectSessionStorage({ ...options, sessionId: "source" });
  await source.transcript.recordAcceptedInput("source", "turn", [{ role: "user", content: [{ type: "text", text: "fork" }] }]);
  const fromEntryId = (await source.persistence.load()).entries[0].entryId!;
  await source.dispose();
  let replaced = 0;
  const result = await forkWebSession({ sessionKey: "source", fromEntryId }, { ...options,
    storageForSession: sessionId => {
      const storage = createAgentProjectSessionStorage({ ...options, sessionId });
      if (sessionId === "source") return storage;
      return { ...storage, copyTranscriptSidechains: undefined, copyToolResultArtifacts: undefined,
        copyFileHistoryBackups: undefined, replaceTranscript: async () => { replaced++; } };
    },
  });
  assert.equal(replaced, 1);
  assert.equal(result.auxiliary?.completeness, "incomplete");
  assert.deepEqual(result.auxiliary?.scopes.map(item => [item.scope, item.status, item.reason]),
    ["tool-results", "file-history", "subagents"].map(scope => [scope, "unavailable", "legacy_copy_method_unavailable"]));
});

test("public SDK standalone and resource fork preserve reports over real Gateway WS", async t => {
  const auxiliary: ProjectSessionForkResult["auxiliary"] = { completeness: "complete", scopes: [
    { scope: "tool-results", status: "copied" }, { scope: "file-history", status: "absent" },
    { scope: "subagents", status: "copied" },
  ] };
  let reports = true;
  let calls = 0;
  const gateway = new InProcessGateway(new SessionRouter({ idleSweepIntervalMs: 0,
    createSession: () => assert.fail("fork must not execute a turn") }), { forkSession: async () => {
    calls++;
    return { newSessionKey: "target", prefillText: "", carriedMessageCount: 0, ...(reports ? { auxiliary } : {}) };
  } });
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
    assert.deepEqual((await client.sessions.fork("source", { fromEntryId: "entry" })).auxiliary, auxiliary);
    assert.deepEqual((await forkSession("source", { gatewayUrl: url, authToken: "fixture", fromEntryId: "entry" })).auxiliary, auxiliary);
    reports = false;
    const oldPeer = await client.sessions.fork("source", { fromEntryId: "entry" });
    assert.equal(oldPeer.auxiliary.completeness, "incomplete");
    assert.ok(oldPeer.auxiliary.scopes.every(scope => scope.status === "unavailable"));
    assert.equal(calls, 3);
  } finally {
    await client.close();
    await new Promise<void>(done => server.close(() => done()));
    await gateway.dispose();
  }
});
