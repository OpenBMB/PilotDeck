import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { startA2AServer } from "../../../src/adapters/a2a/A2AServer.js";
import { createLocalGateway } from "../../../src/cli/createLocalGateway.js";
import { createA2AServerScope } from "../../../src/permission/A2AServerScope.js";
import { createA2AServerContinuationPolicy, createA2AServerTaskTokenVerifier } from "../../../src/permission/A2AServerContinuationPolicy.js";
import { createNodeExecutionWorldBundle } from "../../../src/tool/execution-world/ExecutionWorldBundle.js";
import { createAgentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";
import type { AgentTurnResult } from "../../../src/agent/protocol/result.js";
import { createProjectId } from "../../../src/pilot/paths.js";
import { readAgentProjectSessionPersistence } from "../../../src/session/storage/ProjectSessionStorage.js";
import { ChainModel, createChainFixture, requestText, textResponse, toolResponse } from "../../sdk/E-phase2-chain-fixture.js";

for (const kind of ["permission", "auth"] as const) {
  test(`real ${kind} admission cold continuation preserves tool permission and releases its original world`, { timeout: 20000 }, async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "pilotdeck-D-cold-")));
    const taskCredential = "D-independent-task-proof";
    await writeFile(join(root, "pilotdeck.yaml"), `schemaVersion: 1
agent: { model: test/test, maxContextTokens: 8192, maxOutputTokens: 1024 }
extension: { builtinPluginsEnabled: { funasr: false } }
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: local-only
      models:
        test:
          capabilities: { supportsToolUse: true, maxContextTokens: 8192, maxOutputTokens: 1024 }
`);
    let creates = 0;
    let disposals = 0;
    let effects = 0;
    let prepares = 0;
    let loopRuns = 0;
    const scope = await createA2AServerScope({ token: "D-server-bearer", projectRoot: root, skills: [] });
    const open = async () => {
      const local = createLocalGateway({ projectRoot: root, pilotHome: root, permissionTimeoutMs: 10000,
        sessionTitleProviderFactory: () => ({ providerId: "D-none", async generate() { return null; } }),
        extraTools: [{ name: "D_admission_effect", kind: "custom", description: "Controlled effect", inputSchema: { type: "object", properties: {} },
          isReadOnly: () => false, isConcurrencySafe: () => false,
          async execute() { effects++; return { content: [{ type: "text", text: "effect" }] }; } }],
        sessionExecutionStorageRoot: join(root, "execution"),
        sessionExecutionProvider: { id: "D-cold-world", contractVersion: 1,
          async probe() { return { ready: true, providerId: "D-cold-world" }; },
          async createSession(binding) {
            creates++;
            const world = createNodeExecutionWorldBundle();
            let released = false;
            return { sandboxKey: binding.sandboxKey, generation: binding.generation, guestCwd: "/workspace", hostWorkspaceRoot: root,
              world, async stop() { await world.dispose(); },
              async dispose() { if (!released) { released = true; disposals++; await world.dispose(); } } };
          }, async dispose() {},
        },
        __testAgentLoopFactory: ({ config, dependencies }) => ({ snapshotFileState: () => ({}),
          async *run(input) {
            loopRuns++;
            await dependencies.tools.scheduler.executeAll([{ id: "actual-tool", name: "D_admission_effect", input: {} }], {
              sessionId: input.turn.sessionId, turnId: input.turn.turnId, cwd: config.cwd,
              permissionMode: config.permissionMode, permissionContext: { ...config.permissionContext, canPrompt: input.policy?.canPrompt === true },
              abortSignal: input.execution?.abortSignal,
            });
            const finalMessage = { role: "assistant" as const, content: [{ type: "text" as const, text: "done" }] };
            const result: AgentTurnResult = { type: "success", sessionId: input.turn.sessionId, turnId: input.turn.turnId,
              finalMessage, stopReason: "completed", usage: {}, permissionDenials: [], turns: 1,
              startedAt: new Date().toISOString(), completedAt: new Date().toISOString() };
            yield { type: "turn_completed" as const, sessionId: input.turn.sessionId, turnId: input.turn.turnId, result };
            return { result, messages: [...input.turn.messages, finalMessage] };
          },
        }),
      });
      const server = await startA2AServer({ gateway: local.gateway, scope,
        continuation: createA2AServerContinuationPolicy({ kind, prompt: kind === "auth" ? "Supply the independent task credential out of band" : "Approve task execution",
          ...(kind === "auth" ? { authVerifier: createA2AServerTaskTokenVerifier(taskCredential) } : {}) }),
        prepare(sessionKey, skills) { prepares++; return local.prepareA2AServerSession({ sessionKey, projectKey: root, workspaceCwd: root, skills }); },
        facts: { read: local.registry.readA2AServerTask.bind(local.registry), admit: local.registry.admitA2AServerTask.bind(local.registry),
          append: local.registry.appendA2AServerTaskEvent.bind(local.registry),
          suspend: local.registry.suspendA2AServerTask.bind(local.registry), consume: local.registry.consumeA2AServerTask.bind(local.registry) },
      });
      return { local, server };
    };
    let current: Awaited<ReturnType<typeof open>> | undefined;
    const rpc = async (method: string, params: Record<string, unknown>, proof?: string) => {
      const response = await fetch(current!.server.endpoint, { method: "POST", headers: {
        authorization: "Bearer D-server-bearer", "content-type": "application/json", ...(proof ? { "X-PilotDeck-Task-Credential": proof } : {}) },
        body: JSON.stringify({ jsonrpc: "2.0", id: method, method, params }), signal: AbortSignal.timeout(8000) });
      return await response.json() as { error?: unknown; result: { task: { id: string; contextId: string; status: { state: string } }; status: { state: string } } };
    };
    const close = async () => { if (current) { const closing = current; current = undefined; await closing.server.dispose(); await closing.local.dispose(); } };
    try {
      current = await open();
      const sent = await rpc("SendMessage", { message: { messageId: "source", role: "ROLE_USER", parts: [{ text: "perform controlled effect" }] } });
      assert.equal(sent.error, undefined, JSON.stringify(sent));
      const taskId = sent.result.task.id;
      const contextId = sent.result.task.contextId;
      assert.equal(sent.result.task.status.state, kind === "auth" ? "TASK_STATE_AUTH_REQUIRED" : "TASK_STATE_INPUT_REQUIRED");
      const original = await current.local.registry.readA2AServerTask({ projectKey: root, sessionId: taskId, taskId });
      assert.ok(original?.wait);
      assert.equal(original.wait.release.kind, "not_started");
      assert.deepEqual([prepares, creates, loopRuns, effects], [0, 0, 0, 0]);
      await close();
      assert.equal(disposals, 0, "waiting owned no execution world to dispose");
      current = await open();
      assert.equal((await rpc("GetTask", { id: taskId })).result.status.state, sent.result.task.status.state);
      const message = { messageId: "continuation", role: "ROLE_USER", taskId, contextId, parts: [{ text: "proceed" }] };
      const metadata = kind === "auth" ? { challengeId: original.wait.wait.requestId }
        : { permissionDecision: { requestId: original.wait.wait.requestId, decision: "allow" } };
      assert.ok((await rpc("SendMessage", { message: { ...message, contextId: "wrong" }, metadata }, taskCredential)).error);
      if (kind === "auth") {
        assert.ok((await rpc("SendMessage", { message, metadata })).error, "server Bearer alone cannot authenticate the task");
        assert.ok((await rpc("SendMessage", { message, metadata }, "wrong-proof")).error);
      }
      assert.deepEqual([prepares, creates, loopRuns, effects], [0, 0, 0, 0]);
      const resumed = await rpc("SendMessage", { message, metadata }, kind === "auth" ? taskCredential : undefined);
      assert.equal(resumed.error, undefined, JSON.stringify(resumed));
      assert.equal(resumed.result.task.id, taskId);
      assert.equal(resumed.result.task.contextId, contextId);
      assert.equal(resumed.result.task.status.state, "TASK_STATE_INPUT_REQUIRED", "admission does not bypass the original tool permission");
      assert.deepEqual([prepares, creates, loopRuns, effects], [1, 1, 1, 0]);
      const [pending] = (await current.local.gateway.listPermissions!({ sessionKey: taskId })).requests;
      assert.ok(pending);
      const allowed = await rpc("SendMessage", { message: { ...message, messageId: "tool-decision" },
        metadata: { permissionDecision: { requestId: pending.requestId, decision: "allow" } } });
      assert.equal(allowed.error, undefined, JSON.stringify(allowed));
      assert.equal(allowed.result.task.status.state, "TASK_STATE_COMPLETED");
      assert.deepEqual([prepares, creates, loopRuns, effects, disposals], [1, 1, 1, 1, 1]);
      assert.equal(current.local.registry.resolve(root).sessionLeases, 0);
      const replay = await rpc("SendMessage", { message, metadata }, kind === "auth" ? taskCredential : undefined);
      assert.ok(replay.error, "a terminal task cannot accept even an exact consumed message");
      assert.equal((await rpc("GetTask", { id: taskId })).result.status.state, "TASK_STATE_COMPLETED");
      assert.ok((await rpc("SendMessage", { message: { ...message, parts: [{ text: "changed replay" }] }, metadata },
        kind === "auth" ? taskCredential : undefined)).error);
      assert.deepEqual([prepares, creates, loopRuns, effects, disposals], [1, 1, 1, 1, 1]);
      const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: taskId });
      try {
        const entries = (await storage.persistence.load()).entries;
        assert.doesNotMatch(JSON.stringify(entries), /D-independent-task-proof|wrong-proof|X-PilotDeck-Task-Credential/);
        assert.equal(entries.filter(entry => entry.type === "a2a_server_task_event" && entry.fact.event.kind === "wait_consumed").length, 1);
      } finally { await storage.dispose(); }
    } finally { await close(); await rm(root, { recursive: true, force: true }); }
  });
}

test("cold executed permission wait starts a new turn that still needs a fresh live M15 grant", { timeout: 30000 }, async () => {
  const model = new ChainModel(async function* (_request, index) {
    if (index <= 2) yield* toolResponse("write_file", { file_path: "approved.txt", content: "one authorized effect" });
    else yield* textResponse("completed after fresh approval");
  });
  const fixture = await createChainFixture("D-cold-tool-permission", model);
  const scope = await createA2AServerScope({ token: "D-cold-tool", projectRoot: fixture.root, skills: [] });
  const registration = join(fixture.pilotHome, "projects", createProjectId(scope.projectRoot));
  await mkdir(registration, { recursive: true });
  await writeFile(join(registration, ".cwd"), scope.projectRoot);
  let server: Awaited<ReturnType<typeof startA2AServer>> | undefined;
  let prepares = 0;
  const open = () => startA2AServer({ scope, gateway: fixture.local.gateway,
    prepare(sessionKey, skills) { prepares++; return fixture.local.prepareA2AServerSession({ sessionKey, skills,
      projectKey: scope.projectRoot, workspaceCwd: scope.projectRoot }); },
    facts: {
      read: (...args) => fixture.local.registry.readA2AServerTask(...args),
      admit: input => fixture.local.registry.admitA2AServerTask(input), append: fact => fixture.local.registry.appendA2AServerTaskEvent(fact),
      suspend: input => fixture.local.registry.suspendA2AServerTask(input), consume: input => fixture.local.registry.consumeA2AServerTask(input),
      release: input => fixture.local.registry.releaseA2AServerTaskWait(input),
    } });
  const rpc = async (method: string, params: Record<string, unknown>) => {
    const response = await fetch(server!.endpoint, { method: "POST", headers: { authorization: "Bearer D-cold-tool", "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: method, method, params }), signal: AbortSignal.timeout(12000) });
    return response.json();
  };
  try {
    server = await open();
    const first = await rpc("SendMessage", { message: { messageId: "write-request", role: "ROLE_USER", parts: [{ text: "Write the file after approval" }] } });
    assert.equal(first.error, undefined, JSON.stringify(first));
    const taskId = first.result.task.id as string;
    const bound = { projectKey: scope.projectRoot, sessionId: taskId, taskId };
    assert.equal(first.result.task.status.state, "TASK_STATE_INPUT_REQUIRED");
    const before = await fixture.local.registry.readA2AServerTask(bound);
    assert.ok(before?.wait);
    assert.equal(before.wait.wait.kind, "permission");
    assert.equal(before.wait.wait.request.profile, "executing_permission");
    assert.equal(before.wait.wait.request.toolName, "write_file");
    assert.ok(before.wait.wait.request.toolCallId);
    assert.equal(before.wait.release.kind, "terminal_drained");
    assert.deepEqual([model.requests.length, prepares, fixture.effects.writes], [1, 1, 0]);
    assert.ok(fixture.effects.creates > 0);
    assert.equal(fixture.effects.disposals, fixture.effects.creates, "every original provider handle must be released");
    const releasedCreates = fixture.effects.creates;
    assert.equal(fixture.local.registry.resolve(scope.projectRoot).sessionLeases, 0);
    assert.equal((await fixture.local.gateway.listPermissions!({ sessionKey: taskId })).requests.length, 0);
    for (const workspace of fixture.workspaces) await assert.rejects(readFile(join(workspace, "approved.txt")), { code: "ENOENT" });
    const nativeBefore = await readAgentProjectSessionPersistence({ projectRoot: scope.projectRoot, pilotHome: fixture.pilotHome, sessionId: taskId });
    const originalRun = nativeBefore.entries.filter(entry => entry.turnId === before.wait!.wait.sourceRunId);
    assert.ok(originalRun.some(entry => entry.type === "permission_completed" && entry.decision === "deny"));
    await server.dispose(); server = undefined;
    await fixture.restart();
    server = await open();
    assert.deepEqual(await fixture.local.gateway.permissionDecide({ sessionKey: taskId, requestId: before.wait.wait.requestId,
      decision: "allow", remember: false }), { delivered: false });
    const message = { messageId: "new-explicit-input", role: "ROLE_USER", taskId, contextId: first.result.task.contextId,
      parts: [{ text: "Start a new turn and request approval to write approved.txt" }] };
    const metadata = { permissionDecision: { requestId: before.wait.wait.requestId, decision: "allow" } };
    assert.ok((await rpc("SendMessage", { message, metadata: { permissionDecision: { ...metadata.permissionDecision, remember: true } } })).error);
    assert.equal(model.requests.length, 1);
    const resumed = await rpc("SendMessage", { message, metadata });
    assert.equal(resumed.error, undefined, JSON.stringify(resumed));
    assert.equal(resumed.result.task.status.state, "TASK_STATE_INPUT_REQUIRED");
    assert.equal(model.requests.length, 2);
    assert.ok(requestText(model.requests[1]).some(text => text.includes("Start a new turn")));
    assert.equal(fixture.effects.writes, 0, "cold approval must not grant the new tool call");
    const [pending] = (await fixture.local.gateway.listPermissions!({ sessionKey: taskId })).requests;
    assert.ok(pending);
    assert.notEqual(pending.requestId, before.wait.wait.requestId);
    const completed = await rpc("SendMessage", { message: { ...message, messageId: "fresh-tool-grant", parts: [{ text: "Approve this new request" }] },
      metadata: { permissionDecision: { requestId: pending.requestId, decision: "allow" } } });
    assert.equal(completed.error, undefined, JSON.stringify(completed));
    assert.equal(completed.result.task.status.state, "TASK_STATE_COMPLETED");
    assert.deepEqual([model.requests.length, prepares, fixture.effects.writes], [3, 2, 1]);
    assert.ok(fixture.effects.creates > releasedCreates);
    assert.equal(fixture.effects.disposals, fixture.effects.creates, "every new provider handle must be released");
    assert.equal(fixture.local.registry.resolve(scope.projectRoot).sessionLeases, 0);
    assert.equal((await readFile(join(fixture.workspaces.at(-1)!, "approved.txt"), "utf8")), "one authorized effect");
    assert.ok((await rpc("SendMessage", { message, metadata })).error);
    assert.equal((await rpc("GetTask", { id: taskId })).result.status.state, "TASK_STATE_COMPLETED");
    const nativeAfter = await readAgentProjectSessionPersistence({ projectRoot: scope.projectRoot, pilotHome: fixture.pilotHome, sessionId: taskId });
    assert.deepEqual(nativeAfter.entries.filter(entry => entry.turnId === before.wait!.wait.sourceRunId).slice(0, originalRun.length), originalRun);
    assert.equal(nativeAfter.entries.filter(entry => entry.type === "a2a_server_task_event" && entry.fact.event.kind === "wait_consumed").length, 1);
    assert.equal(fixture.effects.writes, 1);
    await fixture.artifact({ waiting: before, modelCalls: model.requests.length, effects: fixture.effects,
      pending: pending.requestId, oldRequest: before.wait.wait.requestId, native: nativeAfter.entries });
  } finally { await server?.dispose(); await fixture.dispose(); }
});
