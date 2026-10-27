import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { AgentSessionRuntimeBundle } from "../../../src/agent/session/AgentSessionRuntimeBundle.js";
import { createDurableContextRuntime } from "../../../src/agent/modules/context/durableContextRuntime.js";
import { createDurablePermissionAuditRecorder } from "../../../src/agent/modules/permission/durablePermissionAudit.js";
import { AgentSessionEventRecorder } from "../../../src/agent/session/AgentSessionEventRecorder.js";
import { AgentRuntimeScope } from "../../../src/agent/scope/AgentRuntimeScope.js";
import { createNativeInteractionReconnectPort } from "../../../src/interaction/index.js";
import { createAgentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";
import { InMemoryTranscriptWriter } from "../../../src/session/transcript/InMemoryTranscriptWriter.js";
import { ToolRegistry } from "../../../src/tool/registry/ToolRegistry.js";

const config = {
  provider: "test",
  model: "test",
  cwd: process.cwd(),
  permissionMode: "default" as const,
  permissionContext: {
    mode: "default" as const,
    cwd: process.cwd(),
    additionalWorkingDirectories: [],
    canPrompt: false,
    bypassAvailable: false,
    rules: { allow: [], deny: [], ask: [] },
  },
};

const registry = new ToolRegistry();

test("the host session runtime bundle owns its fallback scope and in-memory projection", async () => {
  const resources = new AgentSessionRuntimeBundle({
    sessionId: "fallback-session",
    config,
    dependencies: {
      router: {} as never,
      tools: { registry },
    },
  }).compose();

  assert.equal(resources.scope.state, "active");
  assert.ok(resources.projections);
  assert.equal(typeof resources.dependencies.drainEvents, "function");

  await resources.dispose();

  assert.equal(resources.scope.state, "disposed");
  assert.throws(() => resources.projections?.snapshot(), /projection driver is disposed/);
});

test("the session-owned fallback reconnect provider clears pending interaction state on dispose", async () => {
  const resources = new AgentSessionRuntimeBundle({
    sessionId: "fallback-reconnect",
    config,
    dependencies: {
      router: {} as never,
      tools: { registry },
    },
  }).compose();
  const reconnect = resources.dependencies.interactionReconnect!;
  reconnect.register({
    ownerId: "fallback-reconnect",
    requestId: "request-1",
    kind: "question",
  });
  assert.equal(reconnect.snapshot("fallback-reconnect").length, 1);

  await resources.dispose();

  assert.deepEqual(reconnect.snapshot("fallback-reconnect"), []);
});

test("the session runtime bundle preserves caller ownership of an injected reconnect provider", async () => {
  const reconnect = createNativeInteractionReconnectPort();
  reconnect.register({
    ownerId: "external-reconnect",
    requestId: "request-1",
    kind: "permission",
  });
  const resources = new AgentSessionRuntimeBundle({
    sessionId: "external-reconnect",
    config,
    dependencies: {
      router: {} as never,
      interactionReconnect: reconnect,
      tools: { registry },
    },
  }).compose();

  await resources.dispose();

  assert.equal(reconnect.snapshot("external-reconnect").length, 1);
  reconnect.dispose();
});

test("the session runtime bundle releases an explicitly transferred reconnect provider", async () => {
  const reconnect = createNativeInteractionReconnectPort();
  reconnect.register({
    ownerId: "owned-reconnect",
    requestId: "request-1",
    kind: "question",
  });
  const resources = new AgentSessionRuntimeBundle({
    sessionId: "owned-reconnect",
    config,
    dependencies: {
      router: {} as never,
      interactionReconnect: reconnect,
      tools: { registry },
    },
    ownedInteractionReconnect: true,
  }).compose();

  await resources.dispose();

  assert.deepEqual(reconnect.snapshot("owned-reconnect"), []);
});

test("the session runtime bundle transfers an explicitly owned subagent provider to its registry", async () => {
  let disposed = 0;
  const resources = new AgentSessionRuntimeBundle({
    sessionId: "owned-subagent-provider",
    config,
    dependencies: {
      router: {} as never,
      subagentProvider: {
        name: "owned-provider",
        capabilities: { continuation: false, depthLimit: true, toolFilter: true },
        dispose() { disposed += 1; },
      },
      ownedSubagentProvider: true,
      tools: { registry },
    },
  }).compose();

  await resources.dispose();

  assert.equal(disposed, 1);
  await resources.dispose();
  assert.equal(disposed, 1);
});

test("the session runtime bundle does not dispose an injected scope", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-runtime-bundle-"));
  t.after(async () => {
    await rm(root, { recursive: true, force: true });
  });
  const scope = AgentRuntimeScope.createRoot({
    router: {} as never,
    permission: {} as never,
    toolRegistry: registry,
    toolScheduler: {} as never,
  });
  const storage = createAgentProjectSessionStorage({
    projectRoot: root,
    pilotHome: root,
    sessionId: "injected-scope",
  });
  const resources = new AgentSessionRuntimeBundle({
    sessionId: "injected-scope",
    config: { ...config, cwd: root, permissionContext: { ...config.permissionContext, cwd: root } },
    dependencies: {
      router: {} as never,
      scope,
      tools: { registry },
    },
    storage,
  }).compose();

  assert.equal(resources.scope, scope);
  assert.equal(resources.storage, storage);
  await resources.dispose();

  assert.equal(scope.state, "active");
  assert.equal(storage.persistenceBinding.active, false);
  assert.equal(storage.projectionCheckpointBinding.active, false);
  await scope.dispose();
});

test("the session runtime bundle releases an explicitly owned Context provider through scope disposal", async () => {
  let disposed = 0;
  const resources = new AgentSessionRuntimeBundle({
    sessionId: "owned-context",
    config,
    dependencies: {
      router: {} as never,
      context: {
        async prepareForModel() {
          return { messages: [], systemPromptParts: [], tools: [], diagnostics: [], boundaries: [] };
        },
        dispose() { disposed += 1; },
      },
      ownedContext: true,
      tools: { registry },
    },
  }).compose();

  await resources.dispose();
  assert.equal(disposed, 1);
  await resources.dispose();
  assert.equal(disposed, 1, "provider disposal remains idempotent through the scope");
});

test("the session runtime bundle rebinds inherited durable context and audit to its own recorder", async () => {
  const parentTranscript = new InMemoryTranscriptWriter();
  const parentRecorder = new AgentSessionEventRecorder(parentTranscript);
  await parentRecorder.startTurn("parent-session", "parent-turn");
  const hostAudit = {
    async recordPermission() {},
    async recordTool() {},
  };
  const inheritedContext = createDurableContextRuntime({
    async prepareForModel() {
      return {
        messages: [],
        systemPromptParts: [],
        tools: [],
        diagnostics: [],
        boundaries: [],
        materialization: { runtimeContexts: [] },
      };
    },
  }, parentRecorder);
  const inheritedAudit = createDurablePermissionAuditRecorder(
    hostAudit,
    parentRecorder,
    { sessionId: "parent-session" },
  );
  const childTranscript = new InMemoryTranscriptWriter();
  const resources = new AgentSessionRuntimeBundle({
    sessionId: "child-session",
    config,
    transcript: childTranscript,
    dependencies: {
      router: {} as never,
      context: inheritedContext,
      auditRecorder: inheritedAudit,
      ports: {
        model: {
          async prepare({ request }) {
            return { request, provider: request.provider, model: request.model };
          },
          async *stream() {
            yield { type: "message_end" as const, finishReason: "stop" as const };
          },
        },
      },
      tools: { registry },
    },
  }).compose();
  const execution = {
    sessionId: "child-session",
    turnId: "child-turn",
    runId: "child-run",
  };

  try {
    await resources.eventRecorder.startTurn(execution.sessionId, execution.turnId);
    await resources.context!.prepareForModel({
      ...execution,
      cwd: config.cwd,
      provider: config.provider,
      model: config.model,
      permissionMode: config.permissionMode,
      additionalWorkingDirectories: [],
      messages: [],
      tools: [],
    });
    const request = { provider: config.provider, model: config.model, messages: [], tools: [] };
    const model = resources.dependencies.ports!.model!;
    const prepared = await model.prepare({ request, context: execution });
    for await (const _event of model.stream({ prepared, context: execution })) {
      // Drain the wrapper so the child model admission is recorded.
    }
    await resources.dependencies.auditRecorder!.recordPermissionStarted!({
      type: "permission_started",
      operationId: "child-call",
      sessionId: execution.sessionId,
      turnId: execution.turnId,
      toolCallId: "child-call",
      toolName: "read_file",
      mode: "default",
      createdAt: "2026-09-10T00:00:00.000Z",
    });
    await resources.dependencies.auditRecorder!.recordPermission({
      type: "permission",
      operationId: "child-call",
      sessionId: execution.sessionId,
      turnId: execution.turnId,
      toolCallId: "child-call",
      toolName: "read_file",
      mode: "default",
      decision: "allow",
      reason: { type: "runtime", message: "test" },
      createdAt: "2026-09-10T00:00:00.000Z",
    });

    assert.deepEqual(parentTranscript.entries.map((entry) => entry.type), ["turn_started"]);
    assert.deepEqual(childTranscript.entries.map((entry) => entry.type), [
      "turn_started",
      "step_started",
      "context_snapshot",
      "model_request",
      "model_stream_event",
      "permission_started",
      "permission_completed",
    ]);
  } finally {
    await resources.dispose();
  }
});

function settlementRouter() {
  return {
    async decide() {
      return {
        provider: "test",
        model: "test",
        scenarioType: "explicit" as const,
        isSubagent: false,
        orchestrating: false,
        resolvedFrom: "explicit" as const,
        mutations: {},
      };
    },
    async *execute(_decision: unknown, _request: unknown, context: {
      logicalCallId: string;
      onAttemptAccounting?: (accounting: {
        attemptId: string;
        provider: string;
        model: string;
        status: "completed";
        usage: { inputTokens: number; outputTokens: number; totalTokens: number };
        usageSource: "provider";
        costUsd: number;
        costSource: "provider_reported";
      }) => void;
      onAccountingCoverage?: (coverage: "attempts") => void;
    }) {
      context.onAttemptAccounting?.({
        attemptId: `${context.logicalCallId}:attempt`,
        provider: "test",
        model: "test",
        status: "completed",
        usage: { inputTokens: 2, outputTokens: 1, totalTokens: 3 },
        usageSource: "provider",
        costUsd: 0.01,
        costSource: "provider_reported",
      });
      context.onAccountingCoverage?.("attempts");
      yield { type: "message_end" as const, finishReason: "stop" as const };
    },
  };
}

test("legacy transcript host settles successfully without appending a new settlement fact", async () => {
  const transcript = new InMemoryTranscriptWriter();
  const legacyTranscript = Object.create(transcript) as InMemoryTranscriptWriter;
  Object.defineProperty(legacyTranscript, "queryInvocationAccounting", { value: undefined });
  const resources = new AgentSessionRuntimeBundle({
    sessionId: "legacy-settlement-host",
    config,
    transcript: legacyTranscript,
    dependencies: { router: settlementRouter() as never, tools: { registry } },
  }).compose();
  const context = {
    sessionId: "legacy-settlement-host",
    turnId: "turn-1",
    runId: "run-1",
    operationId: "operation-1",
    invocationId: "invocation-1",
  };
  try {
    await resources.eventRecorder.startTurn(context.sessionId, context.turnId);
    const model = resources.dependencies.ports!.model!;
    const prepared = await model.prepare({ request: { provider: "test", model: "test", messages: [] }, context });
    for await (const _event of model.stream({ prepared, context })) {
      // Drain the durable wrapper so accounting finalization runs.
    }
    const settled = await model.settleInvocation!({ prepared, context });
    assert.equal(settled?.invocationId, context.invocationId);
    assert.equal(transcript.entries.filter(entry => entry.type === "model_invocation_settled").length, 0);
  } finally {
    await resources.dispose();
  }
});

test("native transcript host records one settlement fact through the shared owner", async () => {
  const transcript = new InMemoryTranscriptWriter();
  const resources = new AgentSessionRuntimeBundle({
    sessionId: "native-settlement-host",
    config,
    transcript,
    dependencies: { router: settlementRouter() as never, tools: { registry } },
  }).compose();
  const context = {
    sessionId: "native-settlement-host",
    turnId: "turn-1",
    runId: "run-1",
    operationId: "operation-1",
    invocationId: "invocation-1",
  };
  try {
    await resources.eventRecorder.startTurn(context.sessionId, context.turnId);
    const model = resources.dependencies.ports!.model!;
    const prepared = await model.prepare({ request: { provider: "test", model: "test", messages: [] }, context });
    for await (const _event of model.stream({ prepared, context })) {
      // Drain the durable wrapper so native settlement is persisted.
    }
    const settled = await model.settleInvocation!({ prepared, context });
    assert.equal(settled?.invocationId, context.invocationId);
    assert.equal(transcript.entries.filter(entry => entry.type === "model_invocation_settled").length, 1);
    assert.equal((await transcript.queryInvocationAccounting(context)).state, "settled");
  } finally {
    await resources.dispose();
  }
});
