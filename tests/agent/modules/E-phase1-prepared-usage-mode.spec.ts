import { ToolRegistry } from "../../../src/tool/registry/ToolRegistry.js";
import assert from "node:assert/strict";
import test from "node:test";
import { createHostModelInvokerPort } from "../../../src/agent/modules/llm/hostModelInvokerPort.js";
import { createSidecarDefaultModuleDispatcher } from "../../../src/agent/modules/transport/sidecarDefaultModuleDispatcher.js";
import { createSidecarModuleComposition } from "../../../src/agent/modules/transport/sidecarHostModulePorts.js";
import { HostSteerCommit } from "../../../src/agent/modules/steer/HostSteerCommit.js";
import { HostToolCheckpoint } from "../../../src/agent/modules/checkpoint/hostToolCheckpoint.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import { AgentLoopSidecarServer } from "../../../src/agent/modules/transport/agentLoopSidecarServer.js";
import { AgentLoopSidecarTcpServer } from "../../../src/agent/modules/transport/tcpAgentLoopSidecarServer.js";
import { createTcpAgentLoopSidecarConnectionFactory } from "../../../src/agent/modules/transport/tcpAgentLoopSidecarConnection.js";
import { createAgentLoopSidecarRuntimeFactory, type AgentLoopSidecarConnection } from "../../../src/agent/modules/transport/agentLoopSidecarClient.js";
import type { AgentLoop } from "../../../src/agent/loop/AgentLoop.js";
import type { CanonicalUsageMode } from "../../../src/model/protocol/canonical.js";
import type { ModelInvokerPort, ModuleCallRequest, ModuleCapabilities, ModuleMessage } from "../../../src/agent/modules/protocol.js";
import { createSidecarExecution } from "../../../src/cli/pilotdeck-agent-loop-default-factory.js";
import { createAgentSession } from "../../../src/agent/session/createAgentSession.js";

const context = { sessionId: "s", turnId: "t", runId: "r", operationId: "o", invocationId: "i" };
const request = { provider: "fixture", model: "snapshot", messages: [] };
const config = { provider: "fixture", model: "snapshot", cwd: process.cwd(), permissionMode: "default" as const,
  permissionContext: createDefaultPermissionContext({ cwd: process.cwd(), canPrompt: false }) };

for (const peer of ["new", "old", "subset"] as const) {
  test(`default AgentLoop over real TCP ${peer} peer supplies the negotiated prepare allowlist`, { timeout: 10_000 }, async () => {
    const expected = peer === "new" ? ["snapshot", "delta"] : peer === "subset" ? ["delta"] : undefined;
    const preparations: Array<readonly CanonicalUsageMode[] | undefined> = [];
    const selected: Array<CanonicalUsageMode | undefined> = [];
    let sends = 0;
    const model: ModelInvokerPort = {
      preparedUsageModes: ["snapshot", "delta"],
      async prepare({ request, usageModes }) {
        preparations.push(usageModes);
        const usageMode = usageModes?.[0];
        selected.push(usageMode);
        return { request, provider: request.provider, model: request.model, ...(usageMode ? { usageMode } : {}) };
      },
      async *stream({ prepared }) {
        sends++;
        yield { type: "text_delta", text: "Default loop complete" };
        yield { type: "usage", usage: { inputTokens: 3, outputTokens: 2 },
          ...(prepared.usageMode ? { usageMode: prepared.usageMode, attemptId: "original-default-attempt" } : {}) };
        yield { type: "message_end", finishReason: "stop" };
      },
    };
    const capabilities: ModuleCapabilities = { capabilitiesVersion: `fixture-${peer}`, agentLoopPlugins: 2,
      ...(peer === "subset" ? { preparedUsageModes: ["delta" as const] } : {}),
      methods: [{ name: "execute", enabled: true, profiles: ["streaming"] }] };
    const server = new AgentLoopSidecarTcpServer(new AgentLoopSidecarServer(createSidecarExecution,
      peer === "new" ? {} : { capabilities }));
    let session: ReturnType<typeof createAgentSession> | undefined;
    try {
      const agentLoopFactory = createAgentLoopSidecarRuntimeFactory({
        connect: createTcpAgentLoopSidecarConnectionFactory(await server.listen({ port: 0 })),
      });
      session = createAgentSession({ sessionId: `default-${peer}`, config: { ...config, agentLoop: { preset: "minimal" } },
        dependencies: { router: {} as never, ports: { model, tools: { list: () => [], executeAll: async () => [] } },
          tools: { registry: new ToolRegistry(), scheduler: { executeAll: async () => [] } as never } },
        agentLoopFactory, collectFileArtifacts: false });
      const events = [];
      for await (const event of session.submit({ type: "text", text: "hello" },
        { turnId: "default-turn", execution: { runId: "default-run", operationId: "default-operation" } })) events.push(event);
      assert.deepEqual(preparations, [expected]);
      assert.deepEqual(selected, [expected?.[0]]);
      assert.equal(sends, 1);
      const completed = events.find(event => event.type === "turn_completed");
      assert.equal(completed?.result.type, "success", JSON.stringify(events));
      assert.match(JSON.stringify(session.snapshot().messages), /Default loop complete/);
    } finally { await session?.dispose(); await server.close(); }
  });
}

function fixture() {
  const allowed: (readonly CanonicalUsageMode[] | undefined)[] = [];
  let sends = 0;
  const model: ModelInvokerPort = {
    preparedUsageModes: ["snapshot", "delta"],
    async prepare({ request, usageModes }) {
      allowed.push(usageModes);
      const mode = request.model === "delta" ? "delta" : "snapshot";
      return { request, provider: request.provider, model: request.model,
        ...(usageModes?.includes(mode) ? { usageMode: mode } : {}) };
    },
    async *stream({ prepared }) {
      sends++;
      yield { type: "usage", usage: { inputTokens: 3 }, ...(prepared.usageMode ? { usageMode: prepared.usageMode, attemptId: "original-attempt" } : {}) };
      yield { type: "message_end", finishReason: "stop" };
    },
  };
  const modules = createSidecarModuleComposition({ model, toolExecution: { list: () => [], executeAll: async () => [] } });
  const dispatcher = createSidecarDefaultModuleDispatcher({ config, modules,
    input: { turn: { sessionId: "s", turnId: "t", messages: [] } },
    steerCommit: new HostSteerCommit(undefined, message => message), checkpoint: new HostToolCheckpoint({}),
    capabilityResultObserver: { onCapabilityResults: async () => undefined }, planTodoHandler: async () => ({}),
  });
  let calls = 0;
  const host = createHostModelInvokerPort(async input => {
    calls++;
    const payload = await dispatcher.handlers.model!({ ...input, kind: "request", messageId: input.requestId, method: "module_call" } as ModuleCallRequest);
    return { kind: "response", messageId: "response", inReplyTo: input.requestId, ok: true, payload };
  }, { methods: ["prepare", "stream_next", "close_stream", "settle_invocation", "materialize_prepared_request"], preparedUsageModes: ["snapshot", "delta"] });
  return { dispatcher, host, modules, allowed, sends: () => sends, calls: () => calls };
}

test("per-prepared modes bind the original capability and reject mode, route, identity and foreign tampering before sends", async () => {
  const f = fixture();
  f.dispatcher.bindModelUsageModes("generation-1", ["snapshot", "delta"]);
  try {
    for (const mode of ["snapshot", "delta"] as const) {
      const prepared = await f.host.prepare({ request: { ...request, model: mode }, context, usageModes: [mode] });
      assert.equal(prepared.usageMode, mode);
      for await (const event of f.host.stream({ prepared: { ...prepared }, context })) {
        if (event.type === "usage") assert.equal(event.usageMode, mode);
      }
      const before = f.calls();
      const changed = { ...prepared, usageMode: mode === "snapshot" ? "delta" as const : "snapshot" as const };
      await assert.rejects(async () => { for await (const _event of f.host.stream({ prepared: changed, context })) {} }, /original host capability/);
      await assert.rejects(f.host.materializePreparedRequest!(changed, request, context), /original host capability/);
      await assert.rejects(f.host.settleInvocation!({ prepared: changed, context }), /original host capability/);
      await assert.rejects(f.host.settleInvocation!({ prepared, context: { ...context, operationId: "foreign" } }), /original scope/);
      await assert.rejects(async () => { for await (const _event of f.host.stream({ prepared: structuredClone(prepared), context })) {} }, /original prepared capability/);
      await assert.rejects(async () => { for await (const _event of f.host.stream({ prepared: { ...prepared, provider: "foreign" }, context })) {} }, /original host capability/);
      assert.equal(f.calls(), before);
    }
    assert.equal(f.sends(), 2);
    assert.throws(() => f.dispatcher.bindModelUsageModes("generation-2", []), /no longer supports/);
  } finally { await f.dispatcher.dispose(); }
});

test("missing and empty per-call allowlists keep producer legacy even with bridge capability", async () => {
  const f = fixture();
  f.dispatcher.bindModelUsageModes("generation-1", ["snapshot", "delta"]);
  try {
    assert.equal((await f.host.prepare({ request, context })).usageMode, undefined);
    assert.equal((await f.host.prepare({ request, context, usageModes: [] })).usageMode, undefined);
    assert.deepEqual(f.allowed, [undefined, undefined]);
  } finally { await f.dispatcher.dispose(); }
});

for (const peer of ["new", "old", "fixed-unsupported"] as const) {
  test(`real TCP ${peer} peer negotiates producer per preparation`, async t => {
    const f = fixture();
    let observedModes: unknown;
    const server = new AgentLoopSidecarServer(async ({ request: execution, callModule }) => {
      observedModes = (execution.payload.hostModules as { model: { preparedUsageModes?: unknown } }).model.preparedUsageModes;
      return { input: {} as never, loop: {
        async *run() {
          const host = createHostModelInvokerPort(callModule, { methods: ["prepare", "stream_next", "close_stream"], preparedUsageModes: ["snapshot", "delta"] });
          const child = { sessionId: "s", turnId: "t", runId: execution.runId, operationId: execution.operationId, invocationId: "tcp-i" };
          const prepared = await host.prepare({ request, context: child, usageModes: ["snapshot", "delta"] });
          assert.equal(prepared.usageMode, peer === "new" ? "snapshot" : undefined);
          for await (const _event of host.stream({ prepared, context: child })) {}
          return { result: { type: "success", sessionId: "s", turnId: "t", stopReason: "completed", usage: {}, permissionDenials: [], turns: 1,
            startedAt: new Date(0).toISOString(), completedAt: new Date(1).toISOString() }, messages: [] };
        },
      } as unknown as AgentLoop };
    }, peer === "new" ? {} : { capabilities: { capabilitiesVersion: "old", agentLoopPlugins: 2,
      methods: [{ name: "execute", enabled: true, profiles: ["streaming"] }] } });
    const tcp = new AgentLoopSidecarTcpServer(server);
    const address = await tcp.listen({ port: 0 });
    t.after(async () => { await tcp.close(); await f.dispatcher.dispose(); });
    const modules = peer === "fixed-unsupported" ? { ...f.modules, model: { ...f.modules.model, execution: { ...f.modules.model.execution, usageMode: "snapshot" as const } } } : f.modules;
    const runtime = createAgentLoopSidecarRuntimeFactory({ connect: createTcpAgentLoopSidecarConnectionFactory(address) });
    const runner = runtime({ config, sidecarModules: modules } as never);
    const run = async () => { for await (const _event of runner.run({ turn: { sessionId: "s", turnId: "t", messages: [] } })) {} };
    if (peer === "fixed-unsupported") {
      await assert.rejects(run(), /fixed model usage mode/);
      assert.equal(f.allowed.length, 0);
    } else {
      await run();
      assert.deepEqual(observedModes, peer === "new" ? ["snapshot", "delta"] : []);
      assert.deepEqual(f.allowed, peer === "new" ? [["snapshot", "delta"]] : [undefined]);
      assert.equal(f.sends(), 1);
    }
  });
}

test("real TCP reconnect refuses an original prepared mode lost by the next peer generation before stream send", async t => {
  const f = fixture();
  const capabilities: ModuleCapabilities = { capabilitiesVersion: "fixture", agentLoopPlugins: 2, preparedUsageModes: ["snapshot"],
    methods: [{ name: "execute", enabled: true, profiles: ["streaming"], resumeSupport: "streaming" },
      { name: "resume", enabled: true }, { name: "ack", enabled: true }, { name: "status", enabled: true }] };
  const server = new AgentLoopSidecarTcpServer(new AgentLoopSidecarServer(({ request: execution, callModule }) => ({
    input: {} as never, loop: { async *run() {
      const host = createHostModelInvokerPort(callModule, { methods: ["prepare", "stream_next", "close_stream"], preparedUsageModes: ["snapshot"] });
      const child = { ...context, runId: execution.runId, operationId: execution.operationId };
      const prepared = await host.prepare({ request, context: child, usageModes: ["snapshot"] });
      for await (const _event of host.stream({ prepared, context: child })) {}
      throw new Error("Unsupported resumed mode must not reach stream completion");
    } } as unknown as AgentLoop,
  }), { capabilities }));
  const connect = createTcpAgentLoopSidecarConnectionFactory(await server.listen({ port: 0 }));
  t.after(async () => { await server.close(); await f.dispatcher.dispose(); });
  let preparationCall: string | undefined;
  let lost = false;
  const generations = new Set<string>();
  const wrap = (connection: AgentLoopSidecarConnection): AgentLoopSidecarConnection => ({
    async send(message) {
      if (!lost && message.kind === "response" && message.inReplyTo === preparationCall) {
        lost = true;
        capabilities.preparedUsageModes = [];
        await connection.close?.("prepared reply lost before generation capability change");
        throw new Error("fixture lost prepared reply");
      }
      await connection.send(message);
    },
    async *receive() {
      for await (const value of connection.receive()) {
        const message = value as ModuleMessage;
        if (message.kind === "response" && message.connectionGeneration) generations.add(message.connectionGeneration);
        if (message.kind === "request" && message.method === "module_call" && message.module === "model"
          && message.payload.operation === "prepare") preparationCall = message.messageId;
        yield value;
      }
    },
    reconnect: async input => wrap(await connection.reconnect!(input)),
    close: reason => connection.close?.(reason),
  });
  const factory = createAgentLoopSidecarRuntimeFactory({ connect: async input => wrap(await connect(input)) });
  const runner = factory({ config, sidecarModules: f.modules } as never);
  await assert.rejects(async () => {
    for await (const _event of runner.run({ turn: { sessionId: "s", turnId: "t", messages: [] } })) {}
  }, /no longer supports the prepared usage mode/);
  assert.equal(lost, true);
  assert.ok(generations.size >= 2);
  assert.deepEqual(f.allowed, [["snapshot"]]);
  assert.equal(f.sends(), 0);
});
