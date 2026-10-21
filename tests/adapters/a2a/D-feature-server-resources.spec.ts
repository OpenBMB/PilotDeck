import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { startA2AServer } from "../../../src/adapters/a2a/A2AServer.js";
import { createLocalGateway } from "../../../src/cli/createLocalGateway.js";
import { createA2AServerScope } from "../../../src/permission/A2AServerScope.js";
import { createNodeExecutionWorldBundle } from "../../../src/tool/execution-world/ExecutionWorldBundle.js";
import type { AgentTurnResult } from "../../../src/agent/protocol/result.js";
import { GatewayInteractionCoordinator } from "../../../src/gateway/client/GatewayInteractionCoordinator.js";
import { createAgentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";
import { admitServerTask, appendServerTaskEvent, readServerTask } from "../../../src/session/events/A2AObservation.js";
import type { Gateway } from "../../../src/gateway/protocol/types.js";

test("HTTP server binds scope and settles real permissions while releasing original execution resources", { timeout: 20000 }, async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "pilotdeck-D-server-")));
  for (const name of ["inspect", "hidden"]) {
    const directory = join(root, "skills", name);
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, "SKILL.md"), `---\nname: ${name}\ndescription: D scope fixture\n---\n\nD_SKILL_${name}\n`);
  }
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
  let effects = 0;
  let creates = 0;
  let disposals = 0;
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, permissionTimeoutMs: 10000,
    sessionTitleProviderFactory: () => ({ providerId: "D-null", async generate() { return null; } }),
    extraTools: [{ name: "D_effect", kind: "custom", description: "Controlled effect", inputSchema: { type: "object", properties: {} },
      isReadOnly: () => false, isConcurrencySafe: () => false,
      async execute() { effects++; return { content: [{ type: "text", text: "effect" }] }; } }],
    sessionExecutionStorageRoot: join(root, "execution"),
    sessionExecutionProvider: { id: "D-server-node", contractVersion: 1,
      async probe() { return { ready: true, providerId: "D-server-node" }; },
      async createSession(binding) {
        creates++;
        const world = createNodeExecutionWorldBundle();
        let released = false;
        return { sandboxKey: binding.sandboxKey, generation: binding.generation, guestCwd: "/workspace",
          hostWorkspaceRoot: root, world, async stop() { await world.dispose(); },
          async dispose() { if (!released) { released = true; disposals++; await world.dispose(); } } };
      }, async dispose() {},
    },
    __testAgentLoopFactory: ({ config, dependencies }) => ({ snapshotFileState: () => ({}),
      async *run(input) {
        const skillTool = dependencies.tools.registry.get("read_skill")!;
        const skillContext = { sessionId: input.turn.sessionId, turnId: input.turn.turnId, cwd: config.cwd,
          permissionMode: config.permissionMode, permissionContext: config.permissionContext };
        const allowed = await skillTool.execute({ skillName: "inspect" }, skillContext);
        const hidden = await skillTool.execute({ skillName: "hidden" }, skillContext);
        assert.match(JSON.stringify(allowed.content), /D_SKILL_inspect/);
        assert.doesNotMatch(JSON.stringify(hidden.content), /D_SKILL_hidden/);
        assert.match(JSON.stringify(hidden.content), /not found/);
        await dependencies.tools.scheduler.executeAll([{ id: "effect", name: "D_effect", input: {} }], {
          sessionId: input.turn.sessionId, turnId: input.turn.turnId, cwd: config.cwd,
          permissionMode: config.permissionMode,
          permissionContext: { ...config.permissionContext, canPrompt: input.policy?.canPrompt === true },
          abortSignal: input.execution?.abortSignal,
        });
        const finalMessage = { role: "assistant" as const, content: [{ type: "text" as const, text: "done" }] };
        const aborted = input.execution?.abortSignal?.aborted === true;
        const result: AgentTurnResult = { type: aborted ? "aborted" : "success", sessionId: input.turn.sessionId, turnId: input.turn.turnId,
          finalMessage, stopReason: aborted ? "aborted_tools" : "completed", usage: {}, permissionDenials: [], turns: 1,
          startedAt: new Date().toISOString(), completedAt: new Date().toISOString() };
        yield { type: "turn_completed" as const, sessionId: input.turn.sessionId, turnId: input.turn.turnId, result };
        return { result, messages: [...input.turn.messages, finalMessage] };
      },
    }),
  });
  const scope = await createA2AServerScope({ token: "D-server-test", projectRoot: root, skills: ["inspect"] });
  const server = await startA2AServer({ gateway: local.gateway, scope,
    prepare: (sessionKey, skills) => local.prepareA2AServerSession({ sessionKey, projectKey: root, workspaceCwd: root, skills }),
    facts: { read: local.registry.readA2AServerTask.bind(local.registry),
      admit: local.registry.admitA2AServerTask.bind(local.registry), append: local.registry.appendA2AServerTaskEvent.bind(local.registry) },
  });
  let seq = 0;
  const rpc = async (method: string, params: Record<string, unknown>, token = "D-server-test") => {
    const response = await fetch(server.endpoint, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++seq, method, params }), signal: AbortSignal.timeout(5000) });
    // The methods have different result envelopes; each branch asserts its expected wire shape below.
    return { status: response.status, body: await response.json() as any };
  };
  const message = (taskId?: string) => ({ messageId: `m-${++seq}`, role: "ROLE_USER", parts: [{ text: "effect" }], ...(taskId ? { taskId } : {}) });
  const wait = async (check: () => Promise<boolean>) => {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (await check()) return;
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.fail("Expected server state did not settle");
  };
  try {
    const card = await fetch(server.cardUrl, { headers: { authorization: "Bearer D-server-test" } }).then(response => response.json()) as { skills: { id: string }[] };
    assert.deepEqual(card.skills.map(skill => skill.id), ["inspect"]);
    assert.equal((await rpc("SendMessage", { message: message() }, "wrong")).status, 401);
    for (const metadata of [{ projectRoot: tmpdir() }, { skillIds: ["write"] }]) {
      assert.ok((await rpc("SendMessage", { message: message(), metadata })).body.error);
    }
    assert.equal(creates, 0, "scope rejection must precede resource acquisition");
    const sent = await rpc("SendMessage", { message: message(), metadata: { skillIds: ["inspect"] }, configuration: { returnImmediately: true } });
    assert.equal(sent.body.error, undefined, JSON.stringify(sent.body));
    const id = sent.body.result.task.id as string;
    await wait(async () => (await rpc("GetTask", { id })).body.result?.status.state === "TASK_STATE_INPUT_REQUIRED");
    for (const method of ["GetTask", "CancelTask", "SubscribeToTask"]) {
      assert.equal((await rpc(method, { id }, "wrong")).status, 401);
      assert.ok((await rpc(method, { id, metadata: { skillIds: ["write"] } })).body.error);
    }
    assert.equal(effects, 0);
    const [pending] = (await local.gateway.listPermissions!({ sessionKey: id })).requests;
    assert.ok(pending);
    const decision = await rpc("SendMessage", { message: message(id), metadata: { permissionDecision: { requestId: pending.requestId, decision: "allow" } }, configuration: { returnImmediately: true } });
    assert.equal(decision.body.error, undefined, JSON.stringify(decision.body));
    await wait(async () => disposals === 1);
    assert.equal(effects, 1);
    assert.equal(local.registry.resolve(root).sessionLeases, 0);
    const replay = await rpc("SendMessage", { message: message(id), metadata: { permissionDecision: { requestId: pending.requestId, decision: "allow" } } });
    assert.ok(replay.body.error);
    assert.equal(effects, 1);
    const denied = await rpc("SendMessage", { message: message() });
    assert.equal(denied.body.error, undefined, JSON.stringify(denied.body));
    const deniedId = denied.body.result.task.id as string;
    assert.equal(denied.body.result.task.status.state, "TASK_STATE_INPUT_REQUIRED", "blocking send returns at original permission wait");
    const [denyRequest] = (await local.gateway.listPermissions!({ sessionKey: deniedId })).requests;
    await rpc("SendMessage", { message: message(deniedId), metadata: { permissionDecision: { requestId: denyRequest!.requestId, decision: "deny" } } });
    await wait(async () => disposals === 2);
    assert.equal(effects, 1);
    const canceling = await rpc("SendMessage", { message: message(), configuration: { returnImmediately: true } });
    const cancelId = canceling.body.result.task.id as string;
    await wait(async () => (await local.gateway.listPermissions!({ sessionKey: cancelId })).requests.length === 1);
    const canceled = await rpc("CancelTask", { id: cancelId });
    assert.equal(canceled.body.error, undefined, JSON.stringify(canceled.body));
    assert.equal(canceled.body.result.status.state, "TASK_STATE_CANCELED");
    await wait(async () => disposals === 3);
    assert.equal(effects, 1);
    assert.equal((await local.gateway.listPermissions!({ sessionKey: cancelId })).requests.length, 0);
    const streaming = await fetch(server.endpoint, { method: "POST", headers: { authorization: "Bearer D-server-test", "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++seq, method: "SendStreamingMessage", params: { message: message() } }), signal: AbortSignal.timeout(5000) });
    const reader = streaming.body!.getReader();
    const first = await reader.read();
    const frames = new TextDecoder().decode(first.value).split("\n\n").filter(frame => frame.startsWith("data: "));
    const streamedId = JSON.parse(frames[0]!.slice(6)).result.task.id as string;
    await reader.cancel();
    await wait(async () => (await local.gateway.listPermissions!({ sessionKey: streamedId })).requests.length === 1);
    assert.equal(creates, 4, "SSE detach must not create another task or close the waiting owner");
    const [streamRequest] = (await local.gateway.listPermissions!({ sessionKey: streamedId })).requests;
    await rpc("SendMessage", { message: message(streamedId), metadata: { permissionDecision: { requestId: streamRequest!.requestId, decision: "allow" } }, configuration: { returnImmediately: true } });
    await wait(async () => disposals === 4);
    assert.equal(effects, 2, "SSE disconnect preserves exactly one original execution");
    const waiting = await rpc("SendMessage", { message: message(), configuration: { returnImmediately: true } });
    assert.equal(waiting.body.error, undefined, JSON.stringify(waiting.body));
    const waitingId = waiting.body.result.task.id as string;
    await wait(async () => (await local.gateway.listPermissions!({ sessionKey: waitingId })).requests.length === 1);
    await server.dispose();
    assert.equal((await local.gateway.listPermissions!({ sessionKey: waitingId })).requests.length, 0);
    assert.equal(effects, 2);
    assert.equal(disposals, creates);
    assert.equal(local.registry.resolve(root).sessionLeases, 0);
  } finally {
    await server.dispose();
    await local.dispose();
    await rm(root, { recursive: true, force: true });
  }
});

test("unknown fact commit failure still closes the original session and remains visible at server shutdown", { timeout: 10000 }, async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "pilotdeck-D-server-fail-")));
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "failure-task" });
  const coordinator = new GatewayInteractionCoordinator();
  let closes = 0;
  let failed = false;
  const failure = new Error("original unknown fact commit failed");
  const gateway = {
    async newSession() { return { sessionKey: "failure-task" }; },
    async *submitTurn(input: { runId: string }) { yield { type: "turn_started", runId: input.runId }; },
    async closeSession() { closes++; coordinator.closeSession("failure-task", "test_closed"); },
    async abortTurnWithConfirmation(input: { runId: string }) { return { sessionKey: "failure-task", runId: input.runId, request: "no_active_turn", cleanup: "normal_path_completed" }; },
    reconnectInteraction: coordinator.reconnect.bind(coordinator), disconnectInteraction: coordinator.disconnect.bind(coordinator),
    async listPermissions() { return { requests: [] }; },
    async permissionDecide(input: Parameters<typeof coordinator.decidePermission>[0]) { return coordinator.decidePermission(input); },
  // This failure fixture implements only the Gateway methods used by the server under test.
  } as unknown as Gateway;
  const scope = await createA2AServerScope({ token: "D-failure", projectRoot: root, skills: [] });
  const server = await startA2AServer({ gateway, scope, async prepare() {}, facts: {
    async read(bound, history) { return readServerTask((await storage.persistence.load()).entries, bound, history); },
    admit: input => admitServerTask(storage, input),
    async append(fact) {
      if (fact.event.kind === "result_unknown") { failed = true; throw failure; }
      return appendServerTaskEvent(storage, fact);
    },
  } });
  try {
    const response = await fetch(server.endpoint, { method: "POST", headers: { authorization: "Bearer D-failure", "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "SendMessage", params: { configuration: { returnImmediately: true },
        message: { messageId: "m-failure", role: "ROLE_USER", parts: [{ text: "hello" }] } } }), signal: AbortSignal.timeout(3000) });
    await response.json();
    for (let attempt = 0; attempt < 100 && (!failed || closes === 0); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.equal(failed, true);
    assert.equal(closes, 1, "failure to persist unknown must not bypass original resource cleanup");
    await assert.rejects(server.dispose(), AggregateError);
  } finally {
    // The shared shutdown rejection is asserted above; cleanup must still close storage after a failed assertion.
    await server.dispose().catch(() => {});
    coordinator.dispose("test_closed");
    await storage.dispose();
    await rm(root, { recursive: true, force: true });
  }
});
