import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { startGatewayServer } from "../../src/gateway/server/GatewayServer.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";

test("installed public fork preserves original source cut, new native identity and independent writes with cold operation query", { timeout: 30000 }, async () => {
  const consumer = process.env.E_F234_CONSUMER; assert.ok(consumer);
  const api = await import(pathToFileURL(join(consumer, "node_modules/@pilotdeck/sdk/dist/index.js")).href);
  const root = await mkdtemp(join(tmpdir(), "E-installed-fork-"));
  await writeFile(join(root, "pilotdeck.yaml"), "schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false }\ntelemetry: { enabled: false }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: unused\n      models: { test: {} }\n");
  const source = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "fork-source" });
  await source.restore();
  await source.transcript.recordAcceptedInput("fork-source", "turn", [{ role: "user", content: [{ type: "text", text: "source request" }] }]);
  await source.transcript.recordDurableMessage("fork-source", "turn", { role: "assistant", content: [{ type: "text", text: "selected answer" }] });
  const cut = (await source.events.read()).entries.find(entry => entry.type === "assistant_message")!;
  await source.transcript.recordDurableMessage("fork-source", "later", { role: "assistant", content: [{ type: "text", text: "excluded later answer" }] });
  await source.dispose();
  const open = async () => {
    const local = createLocalGateway({ projectRoot: root, pilotHome: root, env: { PILOT_HOME: root }, sessionTitleProviderFactory: () => ({ providerId: "none", generate: async () => null }) }); await local.ready;
    const server = await startGatewayServer({ gateway: local.gateway, port: 0, token: "local-fork" });
    const sdk = api.createPilotDeckClient({ gatewayUrl: server.wsUrl, authToken: server.token, projectKey: root });
    return { sdk, close: async () => { await sdk.close(); await server.close(); await local.dispose(); } };
  };
  let host: Awaited<ReturnType<typeof open>> | undefined;
  let target: ReturnType<typeof createAgentProjectSessionStorage> | undefined;
  try {
    host = await open();
    const fork = await host.sdk.sessions.fork("fork-source", { projectKey: root, fromEntryId: cut.entryId, operationId: "public-fork-op" });
    assert.ok(fork.sessionId); assert.notEqual(fork.sessionId, "fork-source");
    target = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: fork.sessionId });
    const restored = await target.restore(); assert.ok(restored.entries.every(entry => entry.sessionId === fork.sessionId));
    assert.match(JSON.stringify(restored.entries), /selected answer/); assert.doesNotMatch(JSON.stringify(restored.entries), /excluded later answer/);
    const originalBytes = await readFile(source.transcriptPath, "utf8");
    await target.transcript.recordDurableMessage(fork.sessionId, "independent", { role: "assistant", content: [{ type: "text", text: "target independent" }] });
    assert.equal(await readFile(source.transcriptPath, "utf8"), originalBytes);
    const targetBytes = await readFile(target.transcriptPath, "utf8");
    const query = await host.sdk.sessions.queryForkOperation("fork-source", "public-fork-op", { projectKey: root });
    assert.equal(query.status, "completed"); assert.equal(query.operationId, "public-fork-op"); assert.equal(query.result.newSessionKey, fork.sessionId);
    assert.deepEqual(await host.sdk.sessions.queryForkOperation("fork-source", "public-fork-op", { projectKey: root }), query);
    assert.equal((await host.sdk.sessions.queryForkOperation("foreign-session", "public-fork-op", { projectKey: root })).status, "not_found");
    await host.close(); host = await open();
    assert.deepEqual(await host.sdk.sessions.queryForkOperation("fork-source", "public-fork-op", { projectKey: root }), query);
    assert.equal(await readFile(source.transcriptPath, "utf8"), originalBytes); assert.equal(await readFile(target.transcriptPath, "utf8"), targetBytes);
    console.log(JSON.stringify({ consumer, targetSessionId: fork.sessionId, operationId: query.operationId, cut: { entryId: cut.entryId, sequence: cut.sequence }, sameOriginalOperationQuery: true, independentWrites: true, noQueryWrites: true }));
  } finally { await host?.close(); await target?.dispose(); await source.dispose(); await rm(root, { recursive: true, force: true }); }
});
