import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { ProjectRuntimeRegistry } from "../../src/cli/ProjectRuntimeRegistry.js";
import { GatewaySubagentRuntimeBundle } from "../../src/cli/GatewaySubagentRuntimeBundle.js";
import { createTelemetryCollector } from "../../src/telemetry/index.js";
import { officialModule, evidenceRoot } from "./E-official-tools.js";

test("frozen A2A SDK reference server to Registry Factory handle, exact tasks and no resend", { timeout: 60000 }, async t => {
  const sdk = await officialModule("@a2a-js/sdk");
  const serverSdk = await officialModule("@a2a-js/sdk/server");
  const root = await mkdtemp(join(tmpdir(), "E-a2a-reference-"));
  await writeFile(join(root, "pilotdeck.yaml"), "schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: fixture\n      models: { test: {} }\n");
  const calls: any[] = []; const executed: any[] = []; const cancelled: string[] = [];
  const active = new Map<string, { contextId: string; release(): void }>();
  const store = new serverSdk.InMemoryTaskStore();
  const context = new serverSdk.ServerCallContext({ requestedVersion: "1.0" });
  let endpoint = ""; let drop = false;
  const card: any = { name: "frozen SDK reference", description: "deterministic executor", version: "1.3.0",
    capabilities: {}, skills: [], defaultInputModes: ["text/plain"], defaultOutputModes: ["text/plain"], supportedInterfaces: [] };
  const executor = {
    async execute(ctx: any, bus: any) {
      executed.push({ taskId: ctx.taskId, contextId: ctx.contextId, message: ctx.userMessage });
      const text = ctx.userMessage.parts.map((p: any) => p.content?.value ?? "").join("");
      const contextId = ctx.task?.contextId ?? "shared-reference-context";
      const state = ctx.task ? "TASK_STATE_COMPLETED" : text.includes("auth") ? "TASK_STATE_AUTH_REQUIRED"
        : text.includes("wait") ? "TASK_STATE_INPUT_REQUIRED" : text.includes("work") ? "TASK_STATE_WORKING" : "TASK_STATE_COMPLETED";
      bus.publish(serverSdk.AgentEvent.task(sdk.Task.fromJSON({ id: ctx.taskId, contextId,
        status: { state }, artifacts: [{ artifactId: "result", parts: [{ text: `artifact:${text}` }] }] })));
      if (state === "TASK_STATE_WORKING") await new Promise<void>(release => active.set(ctx.taskId, { contextId, release }));
    },
    async cancelTask(taskId: string, bus: any) {
      cancelled.push(taskId);
      const running = active.get(taskId); assert.ok(running);
      bus.publish(serverSdk.AgentEvent.statusUpdate({ taskId, contextId: running.contextId, status: { state: sdk.TaskState.TASK_STATE_CANCELED }, final: true }));
      running.release(); active.delete(taskId);
    },
  };
  const handler = new serverSdk.DefaultRequestHandler(card, store, executor);
  const rpc = new serverSdk.JsonRpcTransportHandler(handler);
  const server = createServer(async (req, res) => {
    if (req.method === "GET") { calls.push({ method: "card" }); res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(card)); return; }
    let raw = ""; for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw); calls.push(body);
    const response = await rpc.handle(body, context);
    if (drop && body.method === "SendMessage") { drop = false; res.destroy(); return; }
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(response));
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address(); assert.ok(address && typeof address !== "string"); endpoint = `http://127.0.0.1:${address.port}/rpc`;
  card.supportedInterfaces = [{ url: endpoint, protocolBinding: "JSONRPC", protocolVersion: "1.0" }];
  const subagents = new GatewaySubagentRuntimeBundle();
  const telemetry = createTelemetryCollector({ enabled: false, pilotHome: root, env: {} });
  const registry = new ProjectRuntimeRegistry({ fallbackProjectRoot: root, pilotHome: root, env: { PILOT_HOME: root },
    permissionMode: "bypassPermissions", permissionTimeoutMs: 1000, elicitationTimeoutMs: 1000, now: () => new Date(), telemetry,
    sessionCatalog: { list: async () => [] }, continuations: subagents.continuations, buildBrowserUseArgs: args => args, builtinPlugins: [],
    a2aHostSelection: () => ({ bindingId: "reference", endpoint, cardUrl: endpoint.replace("/rpc", "/card"), protocolBinding: "JSONRPC", protocolVersion: "1.0",
      credentials: { kind: "anonymous" }, operations: ["send", "query", "cancel", "followup"] }),
  });
  const handles: any[] = [];
  t.after(async () => {
    for (const h of handles) await h.dispose();
    await registry.stopBackgroundSubagents(); await registry.disposeSessionMcpRuntimes(); await registry.disposeProjectRuntimes();
    await subagents.dispose(); await telemetry.flush(); server.closeAllConnections(); server.close();
    await mkdir(evidenceRoot(), { recursive: true });
    await writeFile(join(evidenceRoot(), "E-a2a-reference.json"), JSON.stringify({ sdk: "1.3.0", root, calls, executed, cancelled,
      boundary: "SDK DefaultRequestHandler and JsonRpcTransportHandler with deterministic AgentExecutor; not upstream sample process/live model" }, null, 2));
  });
  const open = async () => { const h = await registry.createSession({ sessionKey: "s", projectKey: root, channelKey: "test" }); handles.push(h); assert.ok(h.a2a); return h; };
  const host = await open();
  const operation = (id: string) => ({ call: { projectKey: root, sessionId: "s", turnId: "turn", operationId: id },
    consumer: { kind: "one-shot-subagent" as const, sessionId: "s", turnId: "parent", subagentId: "child", subagentSessionId: "cs", definitionId: "explore" },
    operationDeadline: new Date(Date.now() + 10000).toISOString() });
  const request = (text: string) => ({ message: { messageId: text, role: "ROLE_USER" as const, parts: [{ text }] },
    configuration: { acceptedOutputModes: ["text/plain"] as readonly ["text/plain"], historyLength: 0 as const, returnImmediately: true as const } });
  const target = (out: any) => { assert.equal(out.remote.observation.current.kind, "task"); return { originSend: out.remote.call,
    binding: out.remote.observation.binding, remote: out.remote.observation.current.remote }; };
  const confirmation = (out: any) => {
    const current = out.remote.observation.current;
    return { remote: current.remote, state: current.state, source: current.source, observedAt: current.observedAt };
  };
  const sent = await host.a2a!.execute({ ...operation("send"), action: "send", request: request("complete") });
  assert.equal(sent.remote.result.kind, "terminal"); assert.equal(sent.finite.kind, "terminal");
  const firstTarget = target(sent);
  const second = await host.a2a!.execute({ ...operation("second-task"), action: "send", request: request("second") });
  const secondTarget = target(second);
  assert.equal(firstTarget.remote.contextId, secondTarget.remote.contextId);
  assert.notEqual(firstTarget.remote.taskId, secondTarget.remote.taskId);
  assert.match(JSON.stringify(sent), /artifact:complete/); assert.match(JSON.stringify(second), /artifact:second/);
  const queried = await host.a2a!.execute({ ...operation("query"), action: "query", target: firstTarget });
  assert.equal(queried.finite.kind, "terminal");
  if (queried.finite.kind === "terminal") assert.equal(queried.finite.consumption.kind, "already_consumed");
  for (const text of ["wait", "auth"]) {
    const start = await host.a2a!.execute({ ...operation(`send-${text}`), action: "send", request: request(text) });
    const selected = target(start); assert.equal(start.finite.kind, "waiting");
    assert.equal(start.finite.observationPersistence.kind, "confirmed");
    const source: any = start.finite.observationPersistence.kind === "confirmed" ? start.finite.observationPersistence.source : undefined;
    const followup = await host.a2a!.execute({ ...operation(`followup-${text}`), action: "followup", target: selected,
      targetSource: { kind: "send", admission: source.admission, observation: source.observation },
      previousConfirmation: confirmation(start),
      request: { ...request(`answer-${text}`), message: { ...request(`answer-${text}`).message, ...selected.remote } } });
    assert.equal(followup.finite.kind, "terminal");
  }
  const work = await host.a2a!.execute({ ...operation("work"), action: "send", request: request("work") });
  const selected = target(work); const source: any = work.finite.observationPersistence.kind === "confirmed" ? work.finite.observationPersistence.source : undefined;
  const cancel = await host.a2a!.execute({ ...operation("cancel"), action: "cancel", target: selected,
    targetSource: { kind: "send", admission: source.admission, observation: source.observation }, previousConfirmation: confirmation(work) });
  assert.equal(cancel.remote.result.kind, "canceled"); assert.deepEqual(cancelled, [selected.remote.taskId]);
  drop = true; const before = executed.length;
  const lost = await host.a2a!.execute({ ...operation("lost"), action: "send", request: request("lost") });
  assert.equal(lost.remote.result.kind, "unknown"); assert.equal(executed.length, before + 1);
  const learned = executed.at(-1)!;
  const resolved = await host.a2a!.execute({ ...operation("explicit-lost-query"), action: "query", target: {
    originSend: lost.remote.call, binding: firstTarget.binding, remote: { taskId: learned.taskId, contextId: "shared-reference-context" },
  } });
  assert.equal(resolved.remote.result.kind, "terminal");
  const sends = calls.filter(c => c.method === "SendMessage").length;
  await host.dispose();
  assert.throws(() => host.a2a!.execute({ ...operation("closed-query"), action: "query", target: firstTarget }), /not accepting/);
  const reopened = await open(); assert.ok(reopened.a2a);
  assert.equal(calls.filter(c => c.method === "SendMessage").length, sends);
  await registry.reload();
  // Reload retires the project generation; existing leased handles remain until disposal.
  await reopened.dispose();
  const replacement = await open();
  const old = await replacement.a2a!.execute({ ...operation("retired-query"), action: "query", target: firstTarget });
  assert.equal(old.remote.result.kind, "unknown");
  assert.equal(calls.filter(c => c.method === "SendMessage").length, sends);
  assert.equal(new Set(executed.map(x => x.taskId)).size, 6);
});
