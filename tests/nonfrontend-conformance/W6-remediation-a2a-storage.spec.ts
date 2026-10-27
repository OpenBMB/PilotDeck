import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { startA2AServer } from "../../src/adapters/a2a/A2AServer.js";
import { createA2AServerScope } from "../../src/permission/A2AServerScope.js";
import { InMemorySessionPersistence } from "../../src/session/persistence/InMemorySessionPersistence.js";
import { InMemorySessionProjectionCheckpointStore } from "../../src/session/projection/checkpoint/InMemorySessionProjectionCheckpointStore.js";
import type { ProjectSessionStorageBackends } from "../../src/session/storage/ProjectSessionStorageProvider.js";
import { createNodeExecutionWorldBundle } from "../../src/tool/execution-world/ExecutionWorldBundle.js";
import type { AgentTurnResult } from "../../src/agent/protocol/result.js";

test("actual A2A host uses selected alternate storage for delivery, unknown, cancel and idempotent facts", { timeout: 25000 }, async () => {
  const root = await realpath(await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "a2a-storage-")));
  await writeFile(join(root, "pilotdeck.yaml"), "schemaVersion: 1\nagent: { model: local/test }\nrouter: { enabled: false }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    local:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models: { test: {} }\n");
  const backends = new Map<string, ProjectSessionStorageBackends & { path: string }>();
  const executions: string[] = [];
  let releases = 0;
  let creates = 0;
  const local = createLocalGateway({ projectRoot: root, pilotHome: root,
    sessionExecutionStorageRoot: join(root, "execution"),
    sessionTitleProviderFactory: () => ({ providerId: "w6-null", async generate() { return null; } }),
    storageProvider: { create(input) {
      let backend = backends.get(input.sessionId);
      if (!backend) {
        backend = { persistence: new InMemorySessionPersistence(), projectionCheckpointStore: new InMemorySessionProjectionCheckpointStore(), path: input.transcriptPath };
        backends.set(input.sessionId, backend);
      }
      return backend;
    } },
    sessionExecutionProvider: { id: "w6-local-world", contractVersion: 1,
      async probe() { return { ready: true, providerId: this.id }; },
      async createSession(binding) {
        creates++;
        const world = createNodeExecutionWorldBundle({ projectRoot: root, sandboxMode: "danger-full-access" });
        let disposed = false;
        return { sandboxKey: binding.sandboxKey, generation: binding.generation, guestCwd: root, hostWorkspaceRoot: root, world,
          async stop() { await world.dispose(); },
          async dispose() { if (!disposed) { disposed = true; releases++; await world.dispose(); } } };
      }, async dispose() {},
    },
    __testAgentLoopFactory: () => ({ snapshotFileState: () => ({}), async *run(input) {
      const text = input.turn.messages.flatMap(message => message.content).filter(part => part.type === "text").map(part => part.text).join(" ");
      executions.push(input.turn.sessionId);
      if (text.includes("unknown")) throw new Error("W6 controlled original execution failure");
      if (text.includes("cancel")) await new Promise<void>(resolve => {
        if (input.execution?.abortSignal?.aborted) resolve();
        else input.execution?.abortSignal?.addEventListener("abort", () => resolve(), { once: true });
      });
      const aborted = input.execution?.abortSignal?.aborted === true;
      const message = { role: "assistant" as const, content: [{ type: "text" as const, text: "W6 delivered" }] };
      const result: AgentTurnResult = { type: aborted ? "aborted" : "success", sessionId: input.turn.sessionId, turnId: input.turn.turnId,
        finalMessage: message, stopReason: aborted ? "aborted_tools" : "completed", usage: {}, permissionDenials: [], turns: 1,
        startedAt: new Date().toISOString(), completedAt: new Date().toISOString() };
      yield { type: "assistant_message", sessionId: input.turn.sessionId, turnId: input.turn.turnId, message };
      yield { type: "turn_completed", sessionId: input.turn.sessionId, turnId: input.turn.turnId, result };
      return { result, messages: [...input.turn.messages, message] };
    } }),
  });
  const scope = await createA2AServerScope({ token: "w6-storage", projectRoot: root, skills: [] });
  const server = await startA2AServer({ gateway: local.gateway, scope,
    prepare: (sessionKey, skills) => local.prepareA2AServerSession({ sessionKey, projectKey: root, workspaceCwd: root, skills }),
    facts: { read: local.registry.readA2AServerTask.bind(local.registry), admit: local.registry.admitA2AServerTask.bind(local.registry), append: local.registry.appendA2AServerTaskEvent.bind(local.registry) },
  });
  let sequence = 0;
  const rpc = async (method: string, params: unknown) => {
    const response = await fetch(server.endpoint, { method: "POST", headers: { authorization: "Bearer w6-storage", "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++sequence, method, params }), signal: AbortSignal.timeout(5000) });
    return await response.json() as any;
  };
  const send = (text: string) => rpc("SendMessage", { message: { messageId: "m-" + text, role: "ROLE_USER", parts: [{ text }] }, configuration: { returnImmediately: true } });
  const wait = async (check: () => Promise<boolean>) => {
    for (let i = 0; i < 200; i++) { if (await check()) return; await new Promise(resolve => setTimeout(resolve, 10)); }
    assert.fail("W6 original owner did not settle");
  };
  try {
    const sent = await send("success"); assert.equal(sent.error, undefined, JSON.stringify(sent));
    const id = sent.result.task.id;
    await wait(async () => (await rpc("GetTask", { id, historyLength: 20 })).result?.status.state === "TASK_STATE_COMPLETED");
    await wait(async () => releases === 1);
    const backend = backends.get(id)!;
    const saved = (await backend.persistence.load()).entries;
    assert.equal(existsSync(backend.path), false, "selected backend must not acquire a parallel JSONL writer");
    assert.ok(saved.some(entry => entry.type === "a2a_server_task_admitted"));
    const delivered = saved.find(entry => entry.type === "a2a_server_task_event" && entry.fact.event.kind === "artifact");
    assert.ok(delivered && delivered.type === "a2a_server_task_event");
    await local.registry.appendA2AServerTaskEvent(delivered.fact);
    const queried = await rpc("GetTask", { id, historyLength: 20 });
    assert.match(JSON.stringify(queried.result.artifacts), /W6 delivered/);
    assert.equal((await backend.persistence.load()).entries.length, saved.length, "same fact and query never append a second save");
    assert.equal(executions.filter(sessionId => sessionId === id).length, 1);

    const unknown = await send("unknown"); const unknownId = unknown.result.task.id;
    await wait(async () => releases === 2);
    const unknownEntries = (await backends.get(unknownId)!.persistence.load()).entries;
    assert.equal(unknownEntries.filter(entry => entry.type === "a2a_server_task_event" && entry.fact.event.kind === "result_unknown").length, 1);
    const view = await local.registry.readA2AServerTask({ projectKey: root, sessionId: unknownId, taskId: unknownId });
    assert.equal(view?.execution.kind, "result_unknown");
    const unknownQuery = await rpc("GetTask", { id: unknownId }); assert.ok(unknownQuery.result);
    assert.equal((await rpc("SubscribeToTask", { id: unknownId })).error.code, -32004);
    assert.equal((await backends.get(unknownId)!.persistence.load()).entries.length, unknownEntries.length);

    const pending = await send("cancel"); const cancelId = pending.result.task.id;
    await wait(async () => executions.includes(cancelId));
    const canceled = await rpc("CancelTask", { id: cancelId }); assert.equal(canceled.error, undefined, JSON.stringify(canceled));
    assert.equal(canceled.result.status.state, "TASK_STATE_CANCELED");
    await wait(async () => releases === 3);
    assert.equal((await rpc("GetTask", { id: cancelId })).result.status.state, "TASK_STATE_CANCELED");
    assert.equal(executions.filter(sessionId => sessionId === cancelId).length, 1);
    assert.equal(local.registry.resolve(root).sessionLeases, 0);
    assert.equal(releases, creates);
  } finally { await server.dispose(); await local.dispose(); await rm(root, { recursive: true, force: true }); }
});
