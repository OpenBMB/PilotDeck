// W5 diagnostic copy of two original fixtures; production and original assertions remain unchanged.
import { ToolRegistry } from "../../src/tool/registry/ToolRegistry.js";
import { HookRuntime } from "../../src/extension/hooks/execution/HookRuntime.js";
import { LifecycleRuntime } from "../../src/lifecycle/index.js";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";

import { createAgentSession } from "../../src/agent/session/createAgentSession.js";
import { createInitialAgentSessionState } from "../../src/agent/session/AgentSessionState.js";
import type { AgentEvent } from "../../src/agent/protocol/events.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";
import { DefaultContextRuntime } from "../../src/context/DefaultContextRuntime.js";
import { buildPostCompactMessages, truncateHeadPreservingCheckpoint } from "../../src/context/compaction/CompactionEngine.js";
import { readSubagentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";
import { sopNodeSessionId, sopNodeSidechainId } from "../../src/sop/staffdeck/SopNodeSessions.js";
import { InMemoryTranscriptWriter } from "../../src/session/transcript/InMemoryTranscriptWriter.js";
import { JsonlTranscriptWriter } from "../../src/session/transcript/JsonlTranscriptWriter.js";
import { readTranscript } from "../../src/session/transcript/TranscriptReader.js";
import { replayTranscriptEntries } from "../../src/session/transcript/TranscriptReplay.js";
import type { AgentTranscriptWriter } from "../../src/session/transcript/TranscriptWriter.js";
import { SopAgentLoop } from "../../src/sop/staffdeck/SopAgentLoop.js";
import { StaffDeckSopClientError } from "../../src/sop/staffdeck/StaffDeckSopClient.js";
import { SopStateStore } from "../../src/sop/staffdeck/SopStateStore.js";
import { currentKnowledgeAuthority, type SopCapabilityAuthorityPort } from "../../src/composition/sopCapabilityAuthority.js";
import type { ModelInvokerPort, ToolPort } from "../../src/agent/modules/protocol.js";
import { createRouterModelInvokerPort } from "../../src/agent/modules/llm/routerModelInvokerAdapter.js";
import { createRouterRuntime } from "../../src/router/RouterRuntime.js";
import { createModelRuntime, parseModelConfig } from "../../src/model/index.js";
import type { CanonicalModelEvent } from "../../src/model/index.js";
import type { PilotDeckToolDefinition, PilotDeckToolResult } from "../../src/tool/index.js";
import { toolError } from "../../src/tool/index.js";
import type {
  StaffDeckSopBundle,
  StaffDeckSopOperationContext,
  StaffDeckSopPrepareResponse,
  StaffDeckSopRuntimeClient,
  StaffDeckSopRuntimeConfig,
} from "../../src/sop/staffdeck/types.js";

const BUNDLE: StaffDeckSopBundle = {
  sops: [{
    id: "onboarding",
    name: "Onboarding",
    content: {
      start_node_id: "lookup",
      nodes: [{
        node_id: "lookup",
        instruction: "Look up the account before replying.",
        allowed_actions: ["call_tool:lookup_account"],
      }],
    },
  }],
};

test("SOP loop recovers in the same session after an ordinary PilotDeck tool failure", async () => {
  const root = mkdtempSync(join(tmpdir(), "pilotdeck-sop-tool-recovery-"));
  try {
    let modelCall = 0;
    let toolCall = 0;
    let submittedSuccessfulTools: readonly string[] | undefined;
    const model = modelFromStream(async function* () {
      modelCall += 1;
      if (modelCall === 1 || modelCall === 3) {
        yield* yieldToolCall(modelCall === 1 ? "lookup-failed" : "lookup-retry", "lookup_account", { accountId: "ada" });
        return;
      }
      if (modelCall === 2) {
        yield* yieldText("The account lookup failed; retry is required.");
        return;
      }
      yield* yieldToolCall("submit-after-tool-retry", "submit_step_result", {
        status: "completed",
        replyFragment: "Account onboarding recovered.",
      });
    });
    const client = acceptingClient((successfulToolNames) => { submittedSuccessfulTools = successfulToolNames; });
    const session = createSopSession({
      root,
      sessionId: "tool-recovery",
      model,
      client,
      tools: toolPortWithResult(() => {
        toolCall += 1;
        if (toolCall === 1) {
          const now = new Date().toISOString();
          return {
            type: "error",
            toolCallId: "lookup-failed",
            toolName: "lookup_account",
            error: toolError("tool_execution_failed", "lookup unavailable"),
            content: [{ type: "text", text: "lookup unavailable" }],
            startedAt: now,
            completedAt: now,
          };
        }
        return successToolResult("lookup-retry", "lookup_account");
      }),
    });

    await collectSessionTurn(session, "Start onboarding", "tool-recovery-1");
    const failedState = await new SopStateStore(join(root, "sessions")).loadOrCreate("tool-recovery", BUNDLE, "onboarding");
    assert.deepEqual(failedState.state.successful_tool_names, []);
    assert.equal(failedState.state.status, "active");

    const recovered = await collectSessionTurn(session, "Retry onboarding", "tool-recovery-2");
    assert.deepEqual(submittedSuccessfulTools, ["lookup_account"]);
    assert.ok(recovered.some((event) => event.type === "assistant_message"
      && event.message.content[0]?.type === "text"
      && event.message.content[0].text === "Account onboarding recovered."));
    assert.equal((await new SopStateStore(join(root, "sessions")).status("tool-recovery"))?.state.status, "completed");
    const child = await readRealNode(root, "tool-recovery", "lookup");
    assert.equal(child.filter(entry => entry.type === "turn_started").length, 2);
    console.log("W5_METADATA=" + JSON.stringify(child.filter(entry => entry.type === "session_metadata")));
    const metadata = child.filter(entry => entry.type === "session_metadata");
    assert.equal(metadata.length, 3);
    assert.equal(metadata.filter(entry => entry.metadata.parentSessionId === "tool-recovery").length, 1);
    const snapshots = metadata.filter(entry => entry.metadata.loopPluginStateHistory);
    assert.deepEqual(snapshots.map(entry => entry.turnId), ["tool-recovery-1", "tool-recovery-2"]);
    for (const entry of snapshots) {
      const snapshot = entry.metadata.loopPluginStateHistory!;
      assert.equal(entry.runtimeCommit?.owner, "transcript");
      assert.ok(entry.runtimeCommit?.receiptId);
      assert.deepEqual(entry.runtimeCommit?.input, snapshot);
      assert.ok(child.some(anchor => anchor.entryId === snapshot.anchor.entryId
        && anchor.sequence === snapshot.anchor.sequence && anchor.turnId === entry.turnId
        && anchor.type === "turn_result" && anchor.result.type === "success"));
    }
    assert.ok(JSON.stringify(child).includes("lookup-failed"));
    assert.ok(JSON.stringify(child).includes("lookup-retry"));
    await session.dispose();
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("successful tools survive a crash window before SOP submission", async () => {
  const root = mkdtempSync(join(tmpdir(), "pilotdeck-sop-pre-submit-crash-"));
  try {
    let firstModelCall = 0;
    const firstModel = modelFromStream(async function* (_input, context) {
      firstModelCall += 1;
      if (firstModelCall === 1) {
        yield* yieldToolCall("lookup-before-crash", "lookup_account", { accountId: "ada" });
        return;
      }
      if (context.abortSignal?.aborted) return;
      yield { type: "message_start", role: "assistant" };
      yield { type: "tool_call_start", id: "submit-before-crash", name: "submit_step_result" };
      yield { type: "tool_call_delta", id: "submit-before-crash", delta: '{"status":"completed"' };
      yield {
        type: "error",
        error: {
          provider: "test",
          protocol: "openai",
          code: "timeout",
          message: "forced crash before SOP submission",
          retryable: true,
          streamInterruption: { phase: "tool_call", activeToolCalls: [{ id: "submit-before-crash", name: "submit_step_result", argumentChars: 21 }] },
        },
      };
    });
    const client = acceptingClient((successfulToolNames) => assert.deepEqual(successfulToolNames, ["lookup_account"]));
    const first = createSopSession({ root, sessionId: "pre-submit-crash", model: firstModel, client });
    for await (const event of first.submit({ type: "text", text: "Start" }, { turnId: "pre-submit-crash-1" })) {
      if (event.type === "turn_continued") first.abort("forced_process_exit");
    }
    assert.deepEqual(
      (await new SopStateStore(join(root, "sessions")).status("pre-submit-crash"))?.state.successful_tool_names,
      ["lookup_account"],
    );

    const retryModel = modelFromStream(async function* () {
      yield* yieldToolCall("submit-after-restart", "submit_step_result", {
        status: "completed",
        replyFragment: "Recovered after pre-submit crash.",
      });
    });
    const retry = createSopSession({ root, sessionId: "pre-submit-crash", model: retryModel, client });
    const events = await collectSessionTurn(retry, "Retry after restart", "pre-submit-crash-2");
    console.log("W5_LOCK_EVENTS=" + JSON.stringify(events));
    const lockFailure = events.find(event => event.type === "turn_failed");
    assert.ok(lockFailure?.type === "turn_failed");
    assert.equal(lockFailure.error.code, "agent_invalid_state");
    assert.match(lockFailure.error.message, /Session writer ownership unavailable.*\.jsonl\.writer\.lock; active or residual lock requires explicit owner cleanup/);
    await retry.dispose();
    await first.dispose();
    const released = createSopSession({ root, sessionId: "pre-submit-crash", model: retryModel, client });
    const releasedEvents = await collectSessionTurn(released, "Retry after owner release", "pre-submit-crash-3");
    console.log("W5_RELEASED_EVENTS=" + JSON.stringify(releasedEvents));
    assert.ok(releasedEvents.some(event => event.type === "assistant_message"
      && event.message.content[0]?.type === "text"
      && event.message.content[0].text === "Recovered after pre-submit crash."));
    await released.dispose();
  } finally { rmSync(root, { recursive: true, force: true }); }
});
function lookupTool(): PilotDeckToolDefinition {
  return {
    name: "lookup_account",
    description: "Look up an account.",
    kind: "custom",
    inputSchema: { type: "object", additionalProperties: true },
    isReadOnly: () => true,
    isConcurrencySafe: () => true,
    execute: async () => ({ content: [{ type: "text", text: "found" }] }),
  };
}

function toolPort(tool: PilotDeckToolDefinition): ToolPort {
  return {
    list: () => [tool],
    async executeAll(calls): Promise<PilotDeckToolResult[]> {
      const now = new Date().toISOString();
      return calls.map((call) => ({
        type: "success" as const,
        toolCallId: call.id,
        toolName: call.name,
        content: [{ type: "text" as const, text: "found" }],
        startedAt: now,
        completedAt: now,
      }));
    },
  };
}

async function readRealNode(root: string, parentSessionId: string, nodeId: string) {
  const persisted = await readSubagentProjectSessionPersistence({ projectRoot: root, pilotHome: root,
    parentSessionId, sessionId: sopNodeSessionId(parentSessionId, "onboarding", nodeId),
    sidechainId: sopNodeSidechainId("onboarding", nodeId) });
  assert.ok(persisted.entries.length > 0);
  assert.ok(persisted.entries.every(entry => entry.sessionId === sopNodeSessionId(parentSessionId, "onboarding", nodeId)));
  return persisted.entries;
}

function createSopSession(input: {
  root: string;
  sessionId: string;
  model: ModelInvokerPort;
  client: StaffDeckSopRuntimeClient;
  tools?: ToolPort;
  context?: import("../../src/context/ContextRuntime.js").AgentContextRuntime;
  transcript?: AgentTranscriptWriter;
  authorityPort?: SopCapabilityAuthorityPort;
  bundle?: StaffDeckSopBundle;
  contextMode?: "new_session" | "inherit";
  lifecycle?: LifecycleRuntime;
  initialMessages?: import("../../src/model/index.js").CanonicalMessage[];
}) {
  const profile: StaffDeckSopRuntimeConfig = {
    provider: "staffdeck",
    endpoint: "http://unused.test",
    definitionsPath: join(input.root, "definitions.yaml"),
    defaultSopId: "onboarding",
    stateRoot: input.root,
    ...(input.contextMode ? { contextMode: input.contextMode } : {}),
  };
  const lookup = lookupTool();
  return createAgentSession({
    sessionId: input.sessionId,
    collectFileArtifacts: false,
    ...(input.initialMessages ? { initialState: { ...createInitialAgentSessionState(input.sessionId), messages: input.initialMessages } } : {}),
    config: {
      agentLoop: { preset: "legacy" },
      provider: "test",
      model: "test-model",
      cwd: input.root,
      permissionMode: "bypassPermissions",
      permissionContext: createDefaultPermissionContext({ cwd: input.root, mode: "bypassPermissions", canPrompt: false }),
      staffDeckSop: profile,
    },
    dependencies: {
      router: {} as never,
      ports: { model: input.model, tools: input.tools ?? toolPort(lookup) },
      lifecycle: input.lifecycle,
      ...(input.context ? { context: input.context } : {}),
      tools: { registry: Object.assign(new ToolRegistry(), { list: () => [lookup] }), scheduler: { executeAll: async () => [] } as never },
    },
    transcript: input.transcript,
    agentLoopFactory: (factoryInput) => new SopAgentLoop(factoryInput.config, factoryInput.sidecarModules, factoryInput.seedState, {
      profile,
      bundle: input.bundle ?? BUNDLE,
      client: input.client,
      stateStore: new SopStateStore(join(input.root, "sessions")),
      authorityPort: input.authorityPort,
      contextRuntime: factoryInput.contextRuntime,
      internalSessionPorts: factoryInput.internalSessionPorts,
    }),
  });
}

function acceptingClient(onSubmit?: (successfulToolNames: readonly string[]) => void, declaresHandoff = false): StaffDeckSopRuntimeClient {
  return {
    async prepare({ state }) {
      return {
        state: { ...state, status: "active" },
        step: {
          skillId: "onboarding",
          skillName: "Onboarding",
          version: "1",
          nodeId: "lookup",
          node: {},
          instruction: "Look up the account before replying.",
          expectedUserInfo: [],
          knownSlots: {},
          allowedNextStepIds: [],
          transitions: [{
            nextStepId: "confirm",
            condition: "approval_required",
            priority: 10,
            label: "Needs approval",
            targetStep: { name: "Confirm approval", type: "handoff", instruction: "Ask the owner to confirm." },
          }],
          requiredToolNames: ["lookup_account"],
          allowedActions: ["call_tool:lookup_account"],
          isTerminal: true,
          declaresHandoff,
        },
      };
    },
    async submit({ state, successfulToolNames, proposal }) {
      onSubmit?.(successfulToolNames);
      return {
        state: { ...state, status: proposal.status, successful_tool_names: [] },
        result: {
          status: proposal.status,
          replyFragment: proposal.replyFragment,
          slotUpdates: proposal.slotUpdates ?? {},
          events: [{ type: "sop_completed" }],
        },
      };
    },
  };
}

function modelFromStream(
  stream: (input: unknown, context: import("../../src/agent/modules/protocol.js").ModelExecutionContext) => AsyncIterable<CanonicalModelEvent>,
): ModelInvokerPort {
  return {
    async prepare({ request }) {
      return { request, provider: request.provider, model: request.model };
    },
    stream({ prepared, context }) {
      return stream(prepared, context);
    },
  };
}

async function* yieldToolCall(id: string, name: string, input: Record<string, unknown>): AsyncIterable<CanonicalModelEvent> {
  yield { type: "message_start", role: "assistant" };
  yield { type: "tool_call_start", id, name };
  yield { type: "tool_call_end", toolCall: { id, name, input } };
  yield { type: "message_end", finishReason: "tool_call" };
}

async function* yieldText(text: string): AsyncIterable<CanonicalModelEvent> {
  yield { type: "message_start", role: "assistant" };
  yield { type: "text_delta", text };
  yield { type: "message_end", finishReason: "stop" };
}

function toolPortWithResult(result: (call: number) => PilotDeckToolResult): ToolPort {
  let call = 0;
  return {
    list: () => [lookupTool()],
    async executeAll() {
      call += 1;
      return [result(call)];
    },
  };
}

function successToolResult(toolCallId: string, toolName: string): PilotDeckToolResult {
  const now = new Date().toISOString();
  return {
    type: "success",
    toolCallId,
    toolName,
    content: [{ type: "text", text: "found" }],
    startedAt: now,
    completedAt: now,
  };
}

async function collectSessionTurn(
  session: ReturnType<typeof createSopSession>,
  text: string,
  turnId: string,
): Promise<AgentEvent[]> {
  const events: AgentEvent[] = [];
  for await (const event of session.submit({ type: "text", text }, { turnId })) events.push(event);
  return events;
}
