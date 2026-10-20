// Read-only reproductions of current audit findings; these assert observed defects.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, readdir, rm, stat, writeFile, readFile, appendFile, realpath, rename } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TurnRunner } from "../../../../src/agent/turn/TurnRunner.ts";
import { AgentSession } from "../../../../src/agent/session/AgentSession.ts";
import { AgentHandle, asAgentHandle } from "../../../../src/agent/scope/AgentHandle.ts";
import { InMemoryTranscriptWriter } from "../../../../src/session/transcript/InMemoryTranscriptWriter.ts";
import { JsonlTranscriptWriter } from "../../../../src/session/transcript/JsonlTranscriptWriter.ts";
import { SessionMetadataStore } from "../../../../src/session/metadata/SessionMetadataStore.ts";
import { SessionRuntime } from "../../../../src/session/events/SessionRuntime.ts";
import { validateSessionDomainLog } from "../../../../src/session/events/SessionDomainValidation.ts";
import { commitTranscript, CommitResultUnknownError } from "../../../../src/agent/runtime/context/CommitReceipt.ts";
import { projectAgentTranscriptEntries } from "../../../../src/session/projection/AgentTranscriptProjections.ts";
import { ManualCompactionController } from "../../../../src/agent/session/ManualCompactionController.ts";
import { AgentSessionEventRecorder } from "../../../../src/agent/session/AgentSessionEventRecorder.ts";
import { InMemorySessionPersistence } from "../../../../src/session/persistence/InMemorySessionPersistence.ts";
import { attachSessionPersistence } from "../../../../src/session/persistence/SessionPersistenceBinding.ts";
import { SessionProjectionRegistry } from "../../../../src/session/projection/SessionProjectionRegistry.ts";
import { SessionProjectionDriver } from "../../../../src/session/projection/SessionProjectionDriver.ts";
import { SessionProjectionCheckpointBinding } from "../../../../src/session/projection/checkpoint/SessionProjectionCheckpointBinding.ts";
import { JsonFileSessionProjectionCheckpointStore } from "../../../../src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts";
import { InMemorySessionEventStore } from "../../../../src/session/events/InMemorySessionEventStore.ts";
import { JsonlSessionPersistence } from "../../../../src/session/persistence/JsonlSessionPersistence.ts";
import { createAgentProjectSessionStorage, readAgentProjectSessionTranscript } from "../../../../src/session/storage/ProjectSessionStorage.ts";
import { recoverPendingLastTurnReplacements, replaceLastWebSessionTurn } from "../../../../src/web/server/replaceLastTurn.ts";
import { SteerMailbox } from "../../../../src/agent/session/SteerMailbox.ts";
import { TurnSteerDelivery } from "../../../../src/agent/turn/TurnSteerDelivery.ts";
import { HostTurnUnitRuntime } from "../../../../src/agent/turn/HostTurnUnitRuntime.ts";
import { LifecycleUnitEvents } from "../../../../src/agent/lifecycle/lifecycleUnits.ts";
import { SessionAgentLoopOperationLedger } from "../../../../src/agent/modules/transport/sessionOperationLedger.ts";
import { getPilotProjectChatDir } from "../../../../src/pilot/index.ts";
import { nodeProjectSessionForkPort } from "../../../../src/session/fork/NodeProjectSessionForkPort.ts";
import { readTranscript } from "../../../../src/session/transcript/TranscriptReader.ts";
import { buildConversationChain } from "../../../../src/session/transcript/TranscriptChain.ts";
import { searchNodeSessionHistory } from "../../../../src/session/search/NodeSessionSearchPort.ts";
import { listProjectSessions } from "../../../../src/session/storage/SessionList.ts";
import { createLocalGateway } from "../../../../src/cli/createLocalGateway.ts";
import { DEFAULT_MODEL_CAPABILITIES } from "../../../../src/model/protocol/capabilities.ts";
import { FileArtifactCollector } from "../../../../src/session/artifacts/FileArtifactCollector.ts";
import { createGatewayAsyncTranscriptStorageAdapter } from "../../../../src/gateway/storage/AsyncTranscriptStorageAdapter.ts";
import { mapAgentEvent } from "../../../../src/gateway/client/GatewayAgentEventProjector.ts";
import { readWebSessionMessages } from "../../../../src/web/server/readSessionMessages.ts";
import { createNodeSessionCatalog } from "../../../../src/session/catalog/NodeSessionCatalog.ts";
import { InProcessGateway } from "../../../../src/gateway/client/InProcessGateway.ts";
import { GatewayTurnEventCoordinator } from "../../../../src/gateway/client/GatewayTurnEventCoordinator.ts";
import { GatewayToolResultArtifactStore } from "../../../../src/gateway/client/GatewayToolResultArtifactStore.ts";
import { GatewayUserDialogJournal } from "../../../../src/gateway/user-dialog/GatewayUserDialogJournal.ts";
import { SessionRouter } from "../../../../src/gateway/SessionRouter.ts";
import { FileRunRegistry } from "../../../../src/gateway/run/RunRegistry.ts";
import { startGatewayServer } from "../../../../src/gateway/server/GatewayServer.ts";
import { GatewayWsClient } from "../../../../src/gateway/client/GatewayWsClient.ts";
import { RemoteGateway } from "../../../../src/gateway/client/RemoteGateway.ts";
import { createNodeExecutionWorldBundle } from "../../../../src/tool/execution-world/ExecutionWorldBundle.ts";
import { SessionExecutionProviderHost } from "../../../../src/sandbox/SessionExecutionProviderHost.ts";
import { GatewayManualCompactionCoordinator } from "../../../../src/gateway/client/GatewayManualCompactionCoordinator.ts";
import { createAgentSessionWithStorage } from "../../../../src/agent/session/createAgentSession.ts";
import { resumeAgentSession } from "../../../../src/session/resume/resumeAgentSession.ts";
import { AgentSessionRuntimeBundle } from "../../../../src/agent/session/AgentSessionRuntimeBundle.ts";
import { CommitLedger } from "../../../../src/agent/loop/CommitLedger.ts";
import { AgentRuntimeScope } from "../../../../src/agent/scope/AgentRuntimeScope.ts";
import { createDurableContextRuntime } from "../../../../src/agent/modules/context/durableContextRuntime.ts";
import { createDurablePermissionAuditRecorder } from "../../../../src/agent/modules/permission/durablePermissionAudit.ts";
import { createNativeInteractionReconnectPort } from "../../../../src/interaction/InteractionReconnect.ts";
import { createDurableToolPort } from "../../../../src/agent/modules/capability/durableToolPort.ts";
import { createBashTool } from "../../../../src/tool/builtin/bash.ts";
import { ToolRuntime } from "../../../../src/tool/execution/ToolRuntime.ts";
import { ToolRegistry } from "../../../../src/tool/registry/ToolRegistry.ts";
import { ConcurrentToolScheduler } from "../../../../src/tool/scheduler/ConcurrentToolScheduler.ts";
import { PermissionRuntime } from "../../../../src/permission/index.ts";
import { ToolExecution } from "../../../../src/agent/loop/tools/toolExecution.ts";
import { AgentLoop } from "../../../../src/agent/loop/AgentLoop.ts";
import { createSidecarAgentTurnCapabilities } from "../../../../src/agent/runtime/createSidecarAgentTurnCapabilities.ts";
import { createDurableModelInvokerPort } from "../../../../src/agent/modules/llm/durableModelInvokerPort.ts";
import { resolveAgentLoopDeploymentProfile } from "../../../../src/agent/modules/transport/AgentLoopDeploymentProfile.ts";
import { createStdioAgentLoopSidecarConnectionFactory } from "../../../../src/agent/modules/transport/stdioAgentLoopSidecarConnection.ts";
import { createAgentLoopSidecarRuntimeFactory } from "../../../../src/agent/modules/transport/agentLoopSidecarClient.ts";
import { ToolResultBudget } from "../../../../src/context/budget/ToolResultBudget.ts";

function digestText(value) {
  return createHash("sha256").update(value).digest("hex");
}

async function inputCandidateMismatch() {
  const writer = new InMemoryTranscriptWriter();
  let release, entered;
  const gate = new Promise(resolve => { release = resolve; });
  const started = new Promise(resolve => { entered = resolve; });
  writer.queryCommitEntries = async () => { entered(); await gate; return []; };
  const blocks = [{ type: "text", text: "original" }];
  const loop = {
    snapshotFileState: () => ({}),
    async *run(input) {
      return { result: { type: "success", sessionId: "s", turnId: "t", stopReason: "completed",
        usage: {}, permissionDenials: [], turns: 1, startedAt: "now", completedAt: "now" },
      messages: input.turn.messages };
    },
  };
  const runner = new TurnRunner(loop, writer, undefined, undefined, undefined,
    { cwd: process.cwd(), transcriptPath: "", collectFileArtifacts: false });
  const draining = (async () => {
    for await (const _event of runner.run({ sessionId: "s", turnId: "t", messages: [],
      input: { type: "blocks", content: blocks } })) {}
  })();
  await started;
  blocks[0].text = "changed";
  release();
  await draining;
  const entry = writer.entries.find(value => value.type === "accepted_input");
  const actual = { saved: entry.messages[0].content[0].text,
    receiptInput: entry.runtimeCommit.input[0].content[0].text };
  assert.deepEqual(actual, { saved: "changed", receiptInput: "original" });
  console.log("A-INPUT-001", JSON.stringify(actual));
}

async function syntheticInputCandidateMismatch() {
  const writer = new InMemoryTranscriptWriter();
  let release, entered;
  const gate = new Promise(resolve => { release = resolve; });
  const started = new Promise(resolve => { entered = resolve; });
  writer.queryCommitEntries = async () => { entered(); await gate; return []; };
  const syntheticMessages = [{
    role: "user",
    content: [{ type: "text", text: "synthetic-original" }],
    metadata: { synthetic: true, purpose: "probe" },
  }];
  const loop = {
    snapshotFileState: () => ({}),
    async *run(input) {
      return { result: { type: "success", sessionId: "s", turnId: "t", stopReason: "completed",
        usage: {}, permissionDenials: [], turns: 1, startedAt: "now", completedAt: "now" },
      messages: input.turn.messages };
    },
  };
  const runner = new TurnRunner(loop, writer, undefined, undefined, undefined,
    { cwd: process.cwd(), transcriptPath: "", collectFileArtifacts: false });
  const draining = (async () => {
    for await (const _event of runner.run({ sessionId: "s", turnId: "t", messages: [],
      input: { type: "text", text: "ordinary" }, syntheticMessages })) {}
  })();
  await started;
  syntheticMessages[0].content[0].text = "synthetic-changed";
  release();
  await draining;
  const entry = writer.entries.find(value => value.type === "accepted_input");
  const saved = entry.messages.find(message => message.metadata?.purpose === "probe");
  const receipt = entry.runtimeCommit.input.find(message => message.metadata?.purpose === "probe");
  const actual = { saved: saved.content[0].text, receiptInput: receipt.content[0].text };
  assert.deepEqual(actual, { saved: "synthetic-changed", receiptInput: "synthetic-original" });
  console.log("A-INPUT-001 synthetic", JSON.stringify(actual));
}

async function nativeInputCandidateMismatch() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-input-native-"));
  const projectRoot = join(root, "project");
  const pilotHome = join(root, "home");
  const sessionId = "web:input-native";
  const turnId = "turn-input-native";
  await mkdir(projectRoot, { recursive: true });
  await mkdir(pilotHome, { recursive: true });
  try {
    const storage = createAgentProjectSessionStorage({ projectRoot, pilotHome, sessionId });
    let release;
    let entered;
    const gate = new Promise(resolve => { release = resolve; });
    const started = new Promise(resolve => { entered = resolve; });
    storage.transcript.queryCommitEntries = async () => {
      entered();
      await gate;
      return [];
    };
    const blocks = [{ type: "text", text: "native-original" }];
    const loop = {
      snapshotFileState: () => ({}),
      async *run(input) {
        return {
          result: {
            type: "success",
            sessionId,
            turnId,
            stopReason: "completed",
            usage: {},
            permissionDenials: [],
            turns: 1,
            startedAt: "2026-10-18T00:00:00.000Z",
            completedAt: "2026-10-18T00:00:01.000Z",
          },
          messages: input.turn.messages,
        };
      },
    };
    const runner = new TurnRunner(
      loop,
      storage.transcript,
      undefined,
      undefined,
      undefined,
      { cwd: projectRoot, transcriptPath: storage.transcriptPath, collectFileArtifacts: false },
    );
    const draining = (async () => {
      for await (const _event of runner.run({
        sessionId,
        turnId,
        messages: [],
        input: { type: "blocks", content: blocks },
      })) {}
    })();
    await started;
    blocks[0].text = "native-changed";
    release();
    await draining;
    await storage.dispose();

    const reopenedStorage = createAgentProjectSessionStorage({ projectRoot, pilotHome, sessionId });
    const restored = await reopenedStorage.restore();
    const accepted = restored.entries.find(entry => entry.type === "accepted_input");
    const actual = {
      live: {
        saved: accepted?.messages[0]?.content[0]?.text,
        receiptInput: accepted?.runtimeCommit?.input?.[0]?.content?.[0]?.text,
      },
      reopened: {
        acceptedInput: restored.entries
          .find(entry => entry.type === "accepted_input")?.messages[0]?.content[0]?.text,
        receiptInput: restored.entries
          .find(entry => entry.type === "accepted_input")?.runtimeCommit?.input?.[0]?.content?.[0]?.text,
        entryTypes: restored.entries.map(entry => entry.type),
        diagnostics: restored.diagnostics,
      },
    };
    assert.deepEqual(actual.live, { saved: "native-changed", receiptInput: "native-original" });
    assert.deepEqual(actual.reopened.acceptedInput, "native-changed");
    assert.deepEqual(actual.reopened.receiptInput, "native-original");
    assert.equal(actual.reopened.diagnostics.length, 0);
    console.log("A-INPUT-001 native-jsonl", JSON.stringify(actual));
    await reopenedStorage.dispose();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function factoryHandleInputCandidateMismatch() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-input-handle-native-"));
  const sessionId = "web:input-handle-native";
  const turnId = "turn-input-handle-native";
  try {
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    let release;
    let entered;
    const gate = new Promise(resolve => { release = resolve; });
    const started = new Promise(resolve => { entered = resolve; });
    const loop = {
      snapshotFileState: () => ({}),
      async *run(input) {
        const result = {
          type: "success",
          sessionId,
          turnId,
          stopReason: "completed",
          usage: {},
          permissionDenials: [],
          turns: 1,
          startedAt: "2026-10-18T00:00:00.000Z",
          completedAt: "2026-10-18T00:00:01.000Z",
        };
        yield { type: "turn_completed", sessionId, turnId, result };
        return { result, messages: input.turn.messages };
      },
    };
    const { handle } = createAgentSessionWithStorage({
      sessionId,
      config: {
        provider: "test",
        model: "test",
        cwd: root,
        isSubagent: true,
        permissionMode: "default",
        permissionContext: {
          mode: "default",
          cwd: root,
          additionalWorkingDirectories: [],
          canPrompt: false,
          bypassAvailable: false,
          rules: { allow: [], deny: [], ask: [] },
        },
      },
      dependencies: {
        router: {},
        tools: { registry: { list: () => [] } },
      },
      storage,
      transcript: storage.transcript,
      __agentLoopFactory: () => loop,
    });
    const blocks = [{ type: "text", text: "handle-native-original" }];
    const timeline = [];
    storage.transcript.queryCommitEntries = async (operationId) => {
      if (operationId !== `${turnId}:accepted-input`) return [];
      timeline.push({ stage: "query-enter", text: blocks[0].text });
      entered();
      await gate;
      timeline.push({ stage: "query-release", text: blocks[0].text });
      return [];
    };
    const events = [];
    const draining = (async () => {
      for await (const event of handle.submit({ type: "blocks", content: blocks }, { turnId })) events.push(event.type);
    })();
    await entered;
    timeline.push({ stage: "caller-mutate-before", text: blocks[0].text });
    blocks[0].text = "handle-native-changed";
    timeline.push({ stage: "caller-mutate-after", text: blocks[0].text });
    release();
    await draining;
    await storage.dispose();
    const reopenedStorage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    const restored = await reopenedStorage.restore();
    const accepted = restored.entries.find(entry => entry.type === "accepted_input");
    const actual = {
      events,
      acceptedInput: accepted?.messages[0]?.content[0]?.text,
      receiptInput: accepted?.runtimeCommit?.input?.[0]?.content?.[0]?.text,
      entryTypes: restored.entries.map(entry => entry.type),
      diagnostics: restored.diagnostics,
      timeline,
    };
    console.log("A-INPUT-001 factory-handle-native", JSON.stringify(actual));
    assert.equal(actual.events.includes("turn_completed"), true);
    assert.equal(actual.acceptedInput, "handle-native-changed");
    assert.equal(actual.receiptInput, "handle-native-changed");
    assert.deepEqual(actual.entryTypes, ["turn_started", "accepted_input", "session_metadata", "turn_result", "session_metadata"]);
    assert.deepEqual(actual.diagnostics, []);
    await reopenedStorage.dispose();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function factoryFollowupInputCandidateIsolation() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-input-followup-native-"));
  const sessionId = "web:input-followup-native";
  const turnId = "turn-input-followup-native";
  try {
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    let release;
    let entered;
    const gate = new Promise(resolve => { release = resolve; });
    const started = new Promise(resolve => { entered = resolve; });
    const timeline = [];
    const loop = {
      snapshotFileState: () => ({}),
      async *run(input) {
        const result = {
          type: "success",
          sessionId,
          turnId,
          stopReason: "completed",
          usage: {},
          permissionDenials: [],
          turns: 1,
          startedAt: "2026-10-18T00:00:00.000Z",
          completedAt: "2026-10-18T00:00:01.000Z",
        };
        yield { type: "turn_completed", sessionId, turnId, result };
        return { result, messages: input.turn.messages };
      },
    };
    const { handle } = createAgentSessionWithStorage({
      sessionId,
      config: {
        provider: "test",
        model: "test",
        cwd: root,
        isSubagent: true,
        permissionMode: "default",
        permissionContext: {
          mode: "default",
          cwd: root,
          additionalWorkingDirectories: [],
          canPrompt: false,
          bypassAvailable: false,
          rules: { allow: [], deny: [], ask: [] },
        },
      },
      dependencies: {
        router: {},
        tools: { registry: { list: () => [] } },
      },
      storage,
      transcript: storage.transcript,
      __agentLoopFactory: () => loop,
    });
    const blocks = [{ type: "text", text: "followup-original" }];
    storage.transcript.queryCommitEntries = async (operationId) => {
      if (operationId !== `${turnId}:accepted-input`) return [];
      timeline.push({ stage: "query-enter", text: blocks[0].text });
      entered();
      await gate;
      timeline.push({ stage: "query-release", text: blocks[0].text });
      return [];
    };
    const admission = await handle.followup({ type: "blocks", content: blocks }, { itemId: "item-input-followup-native", turnId });
    timeline.push({ stage: "admission-resolved", text: blocks[0].text, itemId: admission.itemId });
    await entered;
    blocks[0].text = "followup-changed";
    timeline.push({ stage: "caller-mutate-after-admission", text: blocks[0].text });
    release();
    await handle.whenIdle();
    await handle.dispose();
    const reopenedStorage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    const restored = await reopenedStorage.restore();
    const accepted = restored.entries.find(entry => entry.type === "accepted_input");
    const actual = {
      acceptedInput: accepted?.messages[0]?.content[0]?.text,
      receiptInput: accepted?.runtimeCommit?.input?.[0]?.content?.[0]?.text,
      entryTypes: restored.entries.map(entry => entry.type),
      diagnostics: restored.diagnostics,
      timeline,
    };
    console.log("A-INPUT-001 factory-followup-native", JSON.stringify(actual));
    assert.equal(actual.acceptedInput, "followup-original");
    assert.equal(actual.receiptInput, "followup-original");
    assert.deepEqual(actual.diagnostics, []);
    await reopenedStorage.dispose();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function factoryFollowupSyntheticCandidateIsolation() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-input-followup-synthetic-"));
  const sessionId = "web:input-followup-synthetic-native";
  const turnId = "turn-input-followup-synthetic-native";
  try {
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    let release;
    let entered;
    const gate = new Promise(resolve => { release = resolve; });
    const started = new Promise(resolve => { entered = resolve; });
    const syntheticMessages = [{
      role: "user",
      content: [{ type: "text", text: "followup-synthetic-original" }],
      metadata: { synthetic: true, purpose: "followup-synthetic-probe" },
    }];
    const loop = {
      snapshotFileState: () => ({}),
      async *run(input) {
        const result = {
          type: "success",
          sessionId,
          turnId,
          stopReason: "completed",
          usage: {},
          permissionDenials: [],
          turns: 1,
          startedAt: "2026-10-18T00:00:00.000Z",
          completedAt: "2026-10-18T00:00:01.000Z",
        };
        yield { type: "turn_completed", sessionId, turnId, result };
        return { result, messages: input.turn.messages };
      },
    };
    const { handle } = createAgentSessionWithStorage({
      sessionId,
      config: {
        provider: "test",
        model: "test",
        cwd: root,
        isSubagent: true,
        permissionMode: "default",
        permissionContext: {
          mode: "default",
          cwd: root,
          additionalWorkingDirectories: [],
          canPrompt: false,
          bypassAvailable: false,
          rules: { allow: [], deny: [], ask: [] },
        },
      },
      dependencies: {
        router: {},
        tools: { registry: { list: () => [] } },
      },
      storage,
      transcript: storage.transcript,
      __agentLoopFactory: () => loop,
    });
    const timeline = [];
    storage.transcript.queryCommitEntries = async (operationId) => {
      if (operationId !== `${turnId}:accepted-input`) return [];
      timeline.push({ stage: "query-enter", text: syntheticMessages[0].content[0].text });
      entered();
      await gate;
      timeline.push({ stage: "query-release", text: syntheticMessages[0].content[0].text });
      return [];
    };
    await handle.followup(
      { type: "text", text: "followup ordinary input" },
      { itemId: "item-input-followup-synthetic-native", turnId, syntheticMessages },
    );
    await entered;
    syntheticMessages[0].content[0].text = "followup-synthetic-changed";
    timeline.push({ stage: "caller-mutate-after-admission", text: syntheticMessages[0].content[0].text });
    release();
    await handle.whenIdle();
    await handle.dispose();
    const reopenedStorage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    const restored = await reopenedStorage.restore();
    const accepted = restored.entries.find(entry => entry.type === "accepted_input");
    const savedSynthetic = accepted?.messages.find(message => message.metadata?.purpose === "followup-synthetic-probe");
    const receiptSynthetic = accepted?.runtimeCommit?.input?.find(message => message.metadata?.purpose === "followup-synthetic-probe");
    const actual = {
      acceptedMessages: accepted?.messages,
      saved: savedSynthetic?.content?.[0]?.text,
      receiptInput: receiptSynthetic?.content?.[0]?.text,
      entryTypes: restored.entries.map(entry => entry.type),
      diagnostics: restored.diagnostics,
      timeline,
    };
    console.log("A-INPUT-001 factory-followup-synthetic-native", JSON.stringify(actual));
    assert.equal(actual.saved, "followup-synthetic-original");
    assert.equal(actual.receiptInput, "followup-synthetic-original");
    assert.deepEqual(actual.diagnostics, []);
    await reopenedStorage.dispose();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function factoryHandleSyntheticCandidateMismatch() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-input-synthetic-handle-"));
  const sessionId = "web:input-synthetic-handle";
  const turnId = "turn-input-synthetic-handle";
  try {
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    let release;
    let entered;
    const gate = new Promise(resolve => { release = resolve; });
    const started = new Promise(resolve => { entered = resolve; });
    const syntheticMessages = [{
      role: "user",
      content: [{ type: "text", text: "synthetic-handle-original" }],
      metadata: { synthetic: true, purpose: "public-handle-probe" },
    }];
    const timeline = [];
    const loop = {
      snapshotFileState: () => ({}),
      async *run(input) {
        const result = {
          type: "success",
          sessionId,
          turnId,
          stopReason: "completed",
          usage: {},
          permissionDenials: [],
          turns: 1,
          startedAt: "2026-10-18T00:00:00.000Z",
          completedAt: "2026-10-18T00:00:01.000Z",
        };
        yield { type: "turn_completed", sessionId, turnId, result };
        return { result, messages: input.turn.messages };
      },
    };
    const { handle } = createAgentSessionWithStorage({
      sessionId,
      config: {
        provider: "test",
        model: "test",
        cwd: root,
        isSubagent: true,
        permissionMode: "default",
        permissionContext: {
          mode: "default",
          cwd: root,
          additionalWorkingDirectories: [],
          canPrompt: false,
          bypassAvailable: false,
          rules: { allow: [], deny: [], ask: [] },
        },
      },
      dependencies: {
        router: {},
        tools: { registry: { list: () => [] } },
      },
      storage,
      transcript: storage.transcript,
      __agentLoopFactory: () => loop,
    });
    storage.transcript.queryCommitEntries = async (operationId) => {
      timeline.push({ stage: "query-enter", operationId, text: syntheticMessages[0].content[0].text });
      if (operationId !== `${turnId}:accepted-input`) return [];
      entered();
      syntheticMessages[0].content[0].text = "synthetic-handle-changed";
      timeline.push({ stage: "query-mutate", operationId, text: syntheticMessages[0].content[0].text });
      await gate;
      timeline.push({ stage: "query-release", operationId, text: syntheticMessages[0].content[0].text });
      return [];
    };
    const events = [];
    const draining = (async () => {
      for await (const event of handle.submit(
        { type: "text", text: "public ordinary input" },
        { turnId, syntheticMessages },
      )) events.push(event.type);
    })();
    await entered;
    timeline.push({ stage: "caller-mutate-before", text: syntheticMessages[0].content[0].text });
    release();
    await draining;
    await handle.dispose();
    const reopenedStorage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    const restored = await reopenedStorage.restore();
    const accepted = restored.entries.find(entry => entry.type === "accepted_input");
    const savedSynthetic = accepted?.messages.find(message => message.metadata?.purpose === "public-handle-probe");
    const receiptSynthetic = accepted?.runtimeCommit?.input?.find(message => message.metadata?.purpose === "public-handle-probe");
    const actual = {
      events,
      saved: savedSynthetic?.content?.[0]?.text,
      receiptInput: receiptSynthetic?.content?.[0]?.text,
      entryTypes: restored.entries.map(entry => entry.type),
      diagnostics: restored.diagnostics,
      timeline,
    };
    console.log("A-INPUT-001 factory-handle-synthetic", JSON.stringify(actual));
    assert.equal(actual.events.includes("turn_completed"), true);
    assert.equal(actual.saved, "synthetic-handle-changed");
    assert.equal(actual.receiptInput, "synthetic-handle-original");
    assert.deepEqual(actual.diagnostics, []);
    await reopenedStorage.dispose();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function factoryHandleRecordKindSearchBoundary() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-record-kind-handle-"));
  const sessionId = "web:record-kind-handle";
  const turnId = "turn-record-kind-handle";
  try {
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    const assistant = {
      role: "assistant",
      content: [{ type: "text", text: "assistant-public-record-kind" }],
    };
    const toolResult = {
      role: "user",
      content: [{
        type: "tool_result",
        toolCallId: "record-kind-tool",
        content: [{ type: "text", text: "tool-public-record-kind" }],
      }],
    };
    const loop = {
      snapshotFileState: () => ({}),
      async *run(input) {
        const assistantReceipt = await input.host.persistence.commitMessage(assistant, "record-kind-assistant-public");
        const toolReceipt = await input.host.persistence.commitMessage(toolResult, "record-kind-tool-public");
        yield { type: "assistant_message", sessionId, turnId, message: assistant };
        yield { type: "tool_result", sessionId, turnId, result: {
          type: "success",
          toolCallId: "record-kind-tool",
          toolName: "probe",
          content: [{ type: "text", text: "tool-public-record-kind" }],
          startedAt: "2026-10-18T00:00:00.000Z",
          completedAt: "2026-10-18T00:00:00.000Z",
        } };
        const result = {
          type: "success",
          sessionId,
          turnId,
          stopReason: "completed",
          usage: {},
          permissionDenials: [],
          turns: 1,
          startedAt: "2026-10-18T00:00:00.000Z",
          completedAt: "2026-10-18T00:00:01.000Z",
        };
        return { result, messages: [...input.turn.messages, assistant, toolResult], receipts: [assistantReceipt, toolReceipt] };
      },
    };
    const { handle } = createAgentSessionWithStorage({
      sessionId,
      config: {
        provider: "test",
        model: "test",
        cwd: root,
        isSubagent: true,
        permissionMode: "default",
        permissionContext: {
          mode: "default",
          cwd: root,
          additionalWorkingDirectories: [],
          canPrompt: false,
          bypassAvailable: false,
          rules: { allow: [], deny: [], ask: [] },
        },
      },
      dependencies: { router: {}, tools: { registry: { list: () => [] } } },
      storage,
      transcript: storage.transcript,
      __agentLoopFactory: () => loop,
    });
    const events = [];
    for await (const event of handle.submit({ type: "text", text: "record kind public" }, { turnId })) events.push(event.type);
    await handle.dispose();
    const reopenedStorage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    const restored = await reopenedStorage.restore();
    const messageEntries = restored.entries.filter(entry => ["assistant_message", "tool_result_message", "durable_message"].includes(entry.type));
    const searchedAssistant = await searchNodeSessionHistory({ projectRoot: root, pilotHome: root, sessionId, query: "assistant-public-record-kind" });
    const searchedTool = await searchNodeSessionHistory({ projectRoot: root, pilotHome: root, sessionId, query: "tool-public-record-kind" });
    const actual = {
      events,
      recordKinds: messageEntries.map(entry => entry.type),
      assistantMatches: searchedAssistant.matches.map(match => ({ role: match.role, text: match.text })),
      toolMatches: searchedTool.matches.map(match => ({ role: match.role, text: match.text })),
      diagnostics: restored.diagnostics,
    };
    console.log("A-RECORDKIND-001 factory-handle-native", JSON.stringify(actual));
    assert.equal(actual.events.includes("turn_completed"), true);
    assert.deepEqual(actual.recordKinds, ["assistant_message", "tool_result_message"]);
    assert.deepEqual(actual.assistantMatches, [{ role: "assistant", text: "assistant-public-record-kind" }]);
    assert.deepEqual(actual.toolMatches, []);
    assert.deepEqual(actual.diagnostics, []);
    await reopenedStorage.dispose();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function asyncTranscriptAdapterBoundary() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-async-adapter-"));
  try {
    const records = new Map();
    const artifactRecords = new Map();
    const keyId = key => `${key.sessionId}|${key.transcriptPath}`;
    const cloneResult = key => ({
      entries: structuredClone(records.get(keyId(key)) ?? []),
      diagnostics: [],
    });
    const store = {
      async append(key, entry) {
        const id = keyId(key);
        const entries = records.get(id) ?? [];
        entries.push(structuredClone(entry));
        records.set(id, entries);
      },
      async read(key) { return cloneResult(key); },
      async list() {
        return [...records.entries()].filter(([id]) => !id.includes("/subagents/" )).map(([id, entries]) => {
          const [sessionId] = id.split("|", 1);
          return { sessionId, lastModified: entries.length, fileSize: entries.length };
        });
      },
      async has(key) { return records.has(keyId(key)); },
      async delete(key) { records.delete(keyId(key)); },
      async deleteSession(key) {
        const prefix = `${key.sessionId}|`;
        for (const id of records.keys()) if (id.startsWith(prefix)) records.delete(id);
        const artifactPrefix = `${key.sessionId}|`;
        for (const id of artifactRecords.keys()) if (id.startsWith(artifactPrefix)) artifactRecords.delete(id);
      },
      async replace(key, entries) { records.set(keyId(key), structuredClone(entries)); },
      toolResultArtifacts: {
        async write(key, name, bytes) { artifactRecords.set(`${keyId(key)}|${name}`, Uint8Array.from(bytes)); },
        async read(key, name) {
          const bytes = artifactRecords.get(`${keyId(key)}|${name}`);
          return bytes ? Uint8Array.from(bytes) : undefined;
        },
        async delete(key, name) { artifactRecords.delete(`${keyId(key)}|${name}`); },
        async deleteAll(key) {
          const prefix = `${keyId(key)}|`;
          for (const name of artifactRecords.keys()) if (name.startsWith(prefix)) artifactRecords.delete(name);
        },
      },
    };
    const adapter = createGatewayAsyncTranscriptStorageAdapter({ store });
    const input = { projectRoot: join(root, "project"), pilotHome: join(root, "home"), sessionId: "web:async-main" };
    const storage = adapter.createSessionStorage(input);
    await storage.transcript.recordAcceptedInput(input.sessionId, "turn-1", [{
      role: "user", content: [{ type: "text", text: "async host store" }],
    }]);
    await storage.transcript.recordDurableMessage(input.sessionId, "turn-1", {
      role: "assistant", content: [{ type: "text", text: "durable response" }],
    });
    const sidechain = storage.transcript.forSubagent("child-1");
    await sidechain.writer.recordAcceptedInput("child-session", "child-turn", [{
      role: "user", content: [{ type: "text", text: "sidechain input" }],
    }]);
    await storage.toolResultArtifactStorage.write("tool-output.txt", new TextEncoder().encode("artifact-body"));
    const restored = await storage.restore();
    const listed = await adapter.listSessions?.({ ...input, limit: 10, offset: 0 });
    const artifact = new TextDecoder().decode(await storage.toolResultArtifactStorage.read("tool-output.txt"));
    const childKey = [...records.keys()].find(id => id.includes("child-1.jsonl"));
    const actual = {
      external: storage.externalTranscriptStore,
      mainEntries: restored.entries.map(entry => entry.type),
      mainReadEntries: (await storage.readTranscript()).entries.map(entry => entry.type),
      sidechainEntries: childKey ? records.get(childKey)?.map(entry => entry.type) : [],
      artifact,
      listed: listed?.map(session => session.sessionId),
      has: await storage.transcriptExists?.(),
    };
    assert.deepEqual(actual, {
      external: true,
      mainEntries: ["accepted_input", "assistant_message"],
      mainReadEntries: ["accepted_input", "assistant_message"],
      sidechainEntries: ["accepted_input"],
      artifact: "artifact-body",
      listed: ["web:async-main"],
      has: true,
    });
    await storage.deleteSessionTranscripts?.();
    assert.equal(await storage.transcriptExists?.(), false);
    console.log("A-M04-X11-X14-async-adapter", JSON.stringify(actual));
    await storage.dispose();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function asyncTranscriptAdapterReadFaults() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-async-adapter-read-faults-"));
  try {
    const records = new Map();
    const readDiagnostics = new Map();
    const keyId = key => `${key.sessionId}|${key.transcriptPath}`;
    const store = {
      async append(key, entry) {
        const id = keyId(key);
        const entries = records.get(id) ?? [];
        entries.push(structuredClone(entry));
        records.set(id, entries);
      },
      async read(key) {
        const id = keyId(key);
        return {
          entries: structuredClone(records.get(id) ?? []),
          diagnostics: structuredClone(
            readDiagnostics.get(id)
              ?? (key.sessionId === "web:source" && key.transcriptPath.endsWith("child-broken.jsonl")
                ? [{ code: "transcript_entry_invalid", severity: "error", message: "broken sidechain payload", line: 1 }]
                : []),
          ),
        };
      },
      async list() {
        return [
          { sessionId: "web:valid", lastModified: 3, fileSize: 3 },
          { sessionId: "web:empty", lastModified: 2, fileSize: 0 },
          { sessionId: "web:broken", lastModified: 1, fileSize: 1 },
        ];
      },
      async replace(key, entries) {
        records.set(keyId(key), structuredClone(entries));
      },
    };
    const adapter = createGatewayAsyncTranscriptStorageAdapter({ store });
    const projectInput = { projectRoot: join(root, "project"), pilotHome: join(root, "home") };
    const valid = adapter.createSessionStorage({ ...projectInput, sessionId: "web:valid" });
    await valid.transcript.recordAcceptedInput("web:valid", "turn-1", [
      { role: "user", content: [{ type: "text", text: "valid session" }] },
    ]);
    const broken = adapter.createSessionStorage({ ...projectInput, sessionId: "web:broken" });
    readDiagnostics.set(keyId({ sessionId: "web:broken", transcriptPath: broken.transcriptPath }), [{
      code: "transcript_line_invalid", severity: "error", message: "broken host payload", line: 2,
    }]);
    const listed = await adapter.listSessions?.({ ...projectInput, limit: 10, offset: 0 });

    const source = adapter.createSessionStorage({ ...projectInput, sessionId: "web:source" });
    const target = adapter.createSessionStorage({ ...projectInput, sessionId: "web:target" });
    const child = source.transcript.forSubagent("child-broken");
    const childStart = {
      type: "subagent_started", sessionId: "web:source", turnId: "turn-1", sequence: 1,
      createdAt: "2026-10-18T00:00:00.000Z", entryId: "start-1", parentEntryId: null,
      subagentId: "child-broken", transcriptRelativePath: "web:source/subagents/child-broken.jsonl",
      promptPreview: "child", promptTruncated: false,
    };
    let copyError;
    try {
      await target.copyTranscriptSidechains?.({
        sourceStorage: source,
        sourceTranscriptEntries: [childStart],
        transformEntry: entry => structuredClone(entry),
      });
    } catch (error) {
      copyError = error?.message;
    }
    const targetSidechainIds = [...records.keys()].filter(id => id.startsWith("web:target|"));
    const actual = {
      listed: listed?.map(session => session.sessionId),
      copyError,
      targetSidechainIds,
      targetPrimaryEntries: (await target.readTranscript?.()).entries.length,
    };
    assert.deepEqual(actual, {
      listed: ["web:valid"],
      copyError: `Cannot copy fork sidechain transcript ${child.transcriptPath}: broken sidechain payload`,
      targetSidechainIds: [],
      targetPrimaryEntries: 0,
    });
    console.log("A-M04-X11-X14-async-adapter-read-faults", JSON.stringify(actual));
    await Promise.all([valid.dispose(), broken.dispose(), source.dispose(), target.dispose()]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function asyncTranscriptAdapterNestedArtifactFork() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-async-nested-artifact-fork-"));
  try {
    const records = new Map();
    const artifacts = new Map();
    const backups = new Map();
    const recordKey = key => key.transcriptPath;
    const artifactKey = (key, name) => `${key.transcriptPath}\u0000${name}`;
    const store = {
      async append(key, entry) {
        const entries = records.get(recordKey(key)) ?? [];
        entries.push(structuredClone(entry));
        records.set(recordKey(key), entries);
      },
      async read(key) {
        return { entries: structuredClone(records.get(recordKey(key)) ?? []), diagnostics: [] };
      },
      async replace(key, entries) {
        records.set(recordKey(key), structuredClone(entries));
      },
      toolResultArtifacts: {
        async write(key, name, bytes) {
          artifacts.set(artifactKey(key, name), Uint8Array.from(bytes));
        },
        async read(key, name) {
          const bytes = artifacts.get(artifactKey(key, name));
          return bytes ? Uint8Array.from(bytes) : undefined;
        },
        async delete() {},
        async deleteAll() {},
      },
      fileHistoryBackups: {
        async write(key, name, bytes) {
          backups.set(`${key.transcriptPath}\u0000${name}`, Uint8Array.from(bytes));
        },
        async read(key, name) {
          const bytes = backups.get(`${key.transcriptPath}\u0000${name}`);
          return bytes ? Uint8Array.from(bytes) : undefined;
        },
        async delete() {},
        async deleteAll() {},
      },
    };
    const adapter = createGatewayAsyncTranscriptStorageAdapter({ store });
    const projectRoot = join(root, "project");
    const source = adapter.createSessionStorage({
      projectRoot,
      pilotHome: join(root, "home"),
      sessionId: "web:nested-source",
    });
    const target = adapter.createSessionStorage({
      projectRoot,
      pilotHome: join(root, "home"),
      sessionId: "web:nested-target",
    });
    const child = source.createSidechainStorage({
      sessionId: "child-session",
      subagentId: "child-agent",
    });
    const artifactName = "child-result.txt";
    const backupName = "child-checkpoint@v1";
    // The adapter's inherited createSidechainStorage currently exposes no
    // toolResultArtifactStorage. Seed the host store directly to model a
    // child payload written by a host implementation, then test fork copy.
    artifacts.set(`${child.transcriptPath}\u0000${artifactName}`, new TextEncoder().encode("child artifact"));
    backups.set(`${child.transcriptPath}\u0000${backupName}`, new TextEncoder().encode("child checkpoint"));
    await child.transcript.recordDurableMessage("child-session", "child-turn", {
      role: "assistant",
      content: [{
        type: "tool_result_reference",
        toolCallId: "child-call",
        path: join(child.toolResultsDir, artifactName),
        originalBytes: 13,
        preview: "child artifact",
        hasMore: false,
      }],
    });
    await child.transcript.recordFileSnapshot("child-session", "child-turn", {
      messageId: "child-turn",
      trackedFileBackups: {
        [join(projectRoot, "child.txt")]: {
          backupFileName: backupName,
          version: 1,
          backupTime: "2026-10-18T00:00:00.000Z",
        },
      },
      snapshotTimestamp: "2026-10-18T00:00:00.000Z",
    });
    await source.transcript.recordSubagentStarted("web:nested-source", "parent-turn", {
      subagentId: "child-agent",
      subagentType: "general-purpose",
      prompt: "nested artifact",
      transcriptRelativePath: source.transcript.relativeSubagentPath("child-agent"),
      subagentSessionId: "child-session",
    });
    const sourceEntries = (await source.readTranscript()).entries;
    await target.copyToolResultArtifacts?.({
      sourceStorage: source,
      sourceTranscriptEntries: sourceEntries,
    });
    await target.copyFileHistoryBackups?.({
      sourceStorage: source,
      sourceTranscriptEntries: sourceEntries,
    });
    const targetArtifactKey = `${target.transcriptPath}\u0000${artifactName}`;
    const actual = {
      sourceArtifactPath: join(child.toolResultsDir, artifactName),
      parentToolResultsDir: source.toolResultsDir,
      childToolResultsDir: child.toolResultsDir,
      childArtifactStorageExposed: Boolean(child.toolResultArtifactStorage),
      childFileHistoryStorageExposed: Boolean(child.fileHistoryBackupStorage),
      targetArtifactCopied: artifacts.has(targetArtifactKey),
      targetArtifactCount: [...artifacts.keys()].filter(key => key.startsWith(`${target.transcriptPath}\u0000`)).length,
      targetBackupCopied: backups.has(`${target.transcriptPath}\u0000${backupName}`),
    };
    assert.equal(actual.childArtifactStorageExposed, false);
    assert.equal(actual.childFileHistoryStorageExposed, false);
    assert.equal(actual.targetArtifactCopied, false);
    assert.equal(actual.targetArtifactCount, 0);
    assert.equal(actual.targetBackupCopied, false);
    console.log("A-ARTIFACT-001 async-nested-sidechain-fork", JSON.stringify(actual));
    await Promise.all([source.dispose(), child.dispose(), target.dispose()]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function projectSessionRestoreAppendInterleave() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-restore-append-interleave-"));
  try {
    const entries = [];
    let releaseLoad;
    let loadStarted;
    const loadGate = new Promise(resolve => { releaseLoad = resolve; });
    const started = new Promise(resolve => { loadStarted = resolve; });
    const persistence = {
      async append(entry) { entries.push(structuredClone(entry)); },
      async load() {
        const snapshot = structuredClone(entries);
        loadStarted();
        await loadGate;
        return { entries: snapshot, diagnostics: [] };
      },
      async flush() {},
    };
    const checkpoints = {
      async load() { return undefined; },
      async save() {},
    };
    const storageProvider = { create() { return { persistence, projectionCheckpointStore: checkpoints }; } };
    const sessionId = "restore-append-interleave";
    const storage = createAgentProjectSessionStorage({
      projectRoot: root,
      pilotHome: root,
      sessionId,
      storageProvider,
    });
    const restore = storage.restore();
    await started;
    await storage.events.append(sessionId, "turn-live-1", {
      type: "session_metadata",
      metadata: { title: "live append during restore" },
    });
    releaseLoad();
    await restore;
    const afterRestore = (await storage.events.read()).entries;
    await storage.events.append(sessionId, "turn-live-2", {
      type: "session_metadata",
      metadata: { title: "post restore append" },
    });
    const actual = {
      persistenceSequences: entries.map(entry => entry.sequence),
      runtimeAfterRestoreSequences: afterRestore.map(entry => entry.sequence),
      runtimeAfterAppendSequences: (await storage.events.read()).entries.map(entry => entry.sequence),
      restoreDiagnostics: (await storage.persistence.load()).diagnostics,
    };
    assert.deepEqual(actual.persistenceSequences, [1, 1]);
    assert.deepEqual(actual.runtimeAfterRestoreSequences, []);
    assert.deepEqual(actual.runtimeAfterAppendSequences, [1]);
    console.log("A-RESTORE-003 restore-append-interleave", JSON.stringify(actual));
    await storage.dispose();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function projectSessionDisposeFlushFailure() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-storage-dispose-flush-failure-"));
  let disposeError;
  let secondDisposeError;
  let snapshotError;
  try {
    const persistence = {
      async append() {},
      async load() { return { entries: [], diagnostics: [] }; },
      async flush() { throw new Error("persistence flush failed"); },
    };
    const checkpoints = {
      async load() { return undefined; },
      async save() {},
    };
    const storage = createAgentProjectSessionStorage({
      projectRoot: root,
      pilotHome: root,
      sessionId: "storage-dispose-flush-failure",
      storageProvider: { create() { return { persistence, projectionCheckpointStore: checkpoints }; } },
    });
    try {
      await storage.events.append("storage-dispose-flush-failure", "turn-1", {
        type: "session_metadata",
        metadata: { title: "flush failure" },
      });
      try { await storage.dispose(); } catch (error) { disposeError = error?.message; }
      try { await storage.dispose(); } catch (error) { secondDisposeError = error?.message; }
      try { storage.projections.snapshot(); } catch (error) { snapshotError = error?.message; }
      const actual = {
        disposeError,
        secondDisposeError,
        checkpointActive: storage.projectionCheckpointBinding.active,
        persistenceSubscriptionActive: storage.persistenceBinding.active,
        projectionsDisposed: snapshotError === "Session projection driver is disposed.",
      };
      assert.deepEqual(actual, {
        disposeError: "persistence flush failed",
        secondDisposeError: "persistence flush failed",
        checkpointActive: false,
        persistenceSubscriptionActive: false,
        projectionsDisposed: true,
      });
      console.log("A-DISPOSE-001 storage-flush-failure-cleans-up", JSON.stringify(actual));
    } finally {
      await storage.dispose().catch(() => undefined);
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function asyncTranscriptAdapterReadRecoveryOrdering() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-read-recovery-ordering-"));
  let storage;
  try {
    const calls = [];
    const recoverError = new Error("host recovery failed");
    const readError = new Error("host read failed");
    const listError = new Error("host list failed");
    let recoverFails = false;
    let readFails = false;
    let listFails = false;
    let releaseRecovery;
    let recoveryStarted;
    const recoveryGate = new Promise(resolve => { releaseRecovery = resolve; });
    const started = new Promise(resolve => { recoveryStarted = resolve; });
    const adapter = createGatewayAsyncTranscriptStorageAdapter({
      store: {
        async append() {},
        async read(_key, options) {
          calls.push({ type: "read", maxBytes: options?.maxBytes });
          if (readFails) throw readError;
          return { entries: [], diagnostics: [] };
        },
        async recoverReplacements() {
          calls.push({ type: "recover-start" });
          recoveryStarted();
          await recoveryGate;
          if (recoverFails) throw recoverError;
          calls.push({ type: "recover-end" });
        },
        async list() {
          calls.push({ type: "list" });
          if (listFails) throw listError;
          return [{ sessionId: "read-recovery", lastModified: 1, fileSize: 0 }];
        },
      },
    });
    const input = { projectRoot: root, pilotHome: root };
    storage = adapter.createSessionStorage({ ...input, sessionId: "read-recovery" });
    const reading = readAgentProjectSessionTranscript(storage, { maxBytes: 512 });
    await started;
    const beforeRelease = structuredClone(calls);
    assert.deepEqual(beforeRelease, [{ type: "recover-start" }]);
    releaseRecovery();
    assert.deepEqual(await reading, { entries: [], diagnostics: [] });
    const afterRecovery = calls.splice(0);
    assert.deepEqual(afterRecovery, [
      { type: "recover-start" }, { type: "recover-end" }, { type: "read", maxBytes: 512 },
    ]);

    recoverFails = true;
    await assert.rejects(readAgentProjectSessionTranscript(storage), error => error === recoverError);
    const recoveryFailure = calls.splice(0);
    assert.deepEqual(recoveryFailure, [{ type: "recover-start" }]);

    recoverFails = false;
    readFails = true;
    await assert.rejects(readAgentProjectSessionTranscript(storage), error => error === readError);
    const readFailure = calls.splice(0);
    assert.deepEqual(readFailure.map(call => call.type), ["recover-start", "recover-end", "read"]);

    listFails = true;
    await assert.rejects(adapter.listSessions(input), error => error === listError);
    const listFailure = calls.splice(0);
    assert.deepEqual(listFailure, [{ type: "list" }]);
    listFails = false;
    await assert.rejects(adapter.listSessions(input), error => error === readError);
    const listReadFailure = calls.splice(0);
    assert.deepEqual(listReadFailure.map(call => call.type), ["list", "read"]);
    console.log("A-M04-X11-X14-async-read-recovery-ordering", JSON.stringify({
      beforeRelease,
      afterRecovery,
      recoveryFailure,
      readFailure: readFailure.map(call => call.type),
      listFailure,
      listReadFailure: listReadFailure.map(call => call.type),
      originalErrorsPreserved: true,
    }));
  } finally {
    await storage?.dispose().catch(() => undefined);
    await rm(root, { recursive: true, force: true });
  }
}

async function asyncReplacementCatalogRecoveryBoundary() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-async-replacement-catalog-"));
  let local, server, client;
  const storages = [];
  try {
    const projectRoot = join(root, "project");
    await mkdir(projectRoot, { recursive: true });
    await writeFile(join(projectRoot, "pilotdeck.yaml"),
      "schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test\n      models:\n        test: {}\n", "utf8");
    const sessionId = "web:async-replacement-catalog";
    const records = new Map();
    const index = new Map();
    const backups = new Map();
    const calls = [];
    let recoveryEnabled = false;
    const store = {
      async append(key, entry) {
        const entries = records.get(key.transcriptPath) ?? [];
        entries.push(structuredClone(entry));
        records.set(key.transcriptPath, entries);
        index.set(key.sessionId, key.transcriptPath);
      },
      async read(key) {
        calls.push("read");
        return { entries: structuredClone(records.get(key.transcriptPath) ?? []), diagnostics: [] };
      },
      async list() {
        calls.push("list");
        return [...index.keys()].map(sessionId => ({ sessionId, lastModified: 1 }));
      },
      async prepareReplacement(key, input) {
        calls.push("prepare");
        backups.set(input.transactionId, {
          path: key.transcriptPath,
          replacementTurnId: input.replacementTurnId,
          entries: structuredClone(records.get(key.transcriptPath) ?? []),
        });
        records.set(key.transcriptPath, structuredClone(input.entries));
      },
      async finalizeReplacement(_key, input) {
        calls.push(`finalize:${input.action}`);
        const backup = backups.get(input.transactionId);
        if (!backup) throw new Error("Missing audit replacement transaction");
        if (input.action === "rollback") records.set(backup.path, structuredClone(backup.entries));
        backups.delete(input.transactionId);
      },
      async recoverReplacements(key) {
        calls.push("recover");
        if (!recoveryEnabled) return;
        for (const [transactionId, backup] of backups) {
          if (backup.path !== key.transcriptPath) continue;
          const accepted = (records.get(backup.path) ?? []).some(entry =>
            entry.type === "accepted_input" && entry.turnId === backup.replacementTurnId);
          if (!accepted) records.set(backup.path, structuredClone(backup.entries));
          backups.delete(transactionId);
        }
      },
    };
    const baseAdapter = createGatewayAsyncTranscriptStorageAdapter({ store });
    const adapter = {
      ...baseAdapter,
      createSessionStorage(input) {
        const storage = baseAdapter.createSessionStorage(input);
        storages.push(storage);
        return storage;
      },
    };
    const seed = adapter.createSessionStorage({ projectRoot, pilotHome: projectRoot, sessionId });
    await seed.transcript.recordSessionEvent(sessionId, "original-turn", { type: "turn_started" });
    await seed.transcript.recordAcceptedInput(sessionId, "original-turn", [
      { role: "user", content: [{ type: "text", text: "original recoverable catalog prompt" }] },
    ]);
    await seed.transcript.recordDurableMessage(sessionId, "original-turn", {
      role: "assistant", content: [{ type: "text", text: "original completed reply" }],
    });
    await seed.transcript.recordTurnResult(sessionId, "original-turn", {
      type: "success", sessionId, turnId: "original-turn", stopReason: "completed", usage: {},
      permissionDenials: [], turns: 1, startedAt: "2026-10-18T00:00:00.000Z",
      completedAt: "2026-10-18T00:00:01.000Z",
    });
    await seed.dispose();
    const start = async () => {
      local = createLocalGateway({ projectRoot, pilotHome: projectRoot, fallbackProjectRoot: projectRoot,
        nativeSessionStorage: adapter });
      server = await startGatewayServer({ gateway: local.gateway, host: "127.0.0.1", port: 0,
        token: "audit-replacement-catalog-token" });
      client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "sdk" });
      await client.connect();
      return new RemoteGateway(client);
    };
    const stop = async () => {
      client?.close();
      client = undefined;
      await server?.close();
      server = undefined;
      await local?.dispose();
      local = undefined;
    };
    let remote = await start();
    const before = await remote.listSessions({ projectKey: projectRoot });
    const replacement = await remote.replaceLastTurn({ projectKey: projectRoot, sessionKey: sessionId,
      expectedTurnId: "original-turn", replacementTurnId: "unaccepted-replacement" });
    assert.ok(replacement.transactionId);
    assert.equal(backups.size, 1);
    await stop();
    recoveryEnabled = true;
    calls.length = 0;
    remote = await start();
    const startupCalls = calls.splice(0);
    const afterRestart = await remote.listSessions({ projectKey: projectRoot });
    const catalogCalls = calls.splice(0);
    const pendingBeforeRead = backups.size;
    const history = await remote.readSessionMessages({ projectKey: projectRoot, sessionKey: sessionId });
    const historyCalls = calls.splice(0);
    const afterRead = await remote.listSessions({ projectKey: projectRoot });
    const sessionIds = result => result.sessions.map(session => session.sessionKey ?? session.sessionId);
    const actual = {
      before: sessionIds(before),
      afterRestart: sessionIds(afterRestart),
      startupCalls,
      catalogCalls,
      pendingBeforeRead,
      historyHasOriginal: history.messages.some(message => message.text === "original recoverable catalog prompt"),
      historyCalls,
      pendingAfterRead: backups.size,
      afterRead: sessionIds(afterRead),
    };
    assert.deepEqual(actual.before, [sessionId]);
    assert.deepEqual(actual.afterRestart, []);
    assert.equal(startupCalls.includes("recover"), false);
    assert.deepEqual(catalogCalls, ["list", "read"]);
    assert.equal(pendingBeforeRead, 1);
    assert.equal(actual.historyHasOriginal, true);
    assert.deepEqual(historyCalls, ["recover", "recover", "read", "list", "read"]);
    assert.equal(backups.size, 0);
    assert.deepEqual(actual.afterRead, [sessionId]);
    await stop();

    const nativeProject = join(root, "native-project");
    await mkdir(nativeProject, { recursive: true });
    await writeFile(join(nativeProject, "pilotdeck.yaml"), await readFile(join(projectRoot, "pilotdeck.yaml")));
    const nativeSeed = createAgentProjectSessionStorage({
      projectRoot: nativeProject, pilotHome: nativeProject, sessionId,
    });
    storages.push(nativeSeed);
    for (const entry of (await seed.persistence.load()).entries) {
      await nativeSeed.transcript.recordEntry(entry);
    }
    await nativeSeed.dispose();
    const startNative = async () => {
      local = createLocalGateway({ projectRoot: nativeProject, pilotHome: nativeProject,
        fallbackProjectRoot: nativeProject });
      server = await startGatewayServer({ gateway: local.gateway, host: "127.0.0.1", port: 0,
        token: "audit-native-replacement-catalog-token" });
      client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "sdk" });
      await client.connect();
      return new RemoteGateway(client);
    };
    remote = await startNative();
    await remote.replaceLastTurn({ projectKey: nativeProject, sessionKey: sessionId,
      expectedTurnId: "original-turn", replacementTurnId: "native-unaccepted-replacement" });
    await stop();
    remote = await startNative();
    const nativeAfterRestart = sessionIds(await remote.listSessions({ projectKey: nativeProject }));
    const nativeHistory = await remote.readSessionMessages({ projectKey: nativeProject, sessionKey: sessionId });
    const nativeHistoryHasOriginal = nativeHistory.messages.some(message =>
      message.text === "original recoverable catalog prompt");
    assert.deepEqual(nativeAfterRestart, []);
    assert.equal(nativeHistoryHasOriginal, false);
    const nativeRecovery = recoverPendingLastTurnReplacements(nativeProject, { isProcessAlive: () => false });
    assert.equal(nativeRecovery.rolledBack, 1);
    const nativeAfterRecovery = sessionIds(await remote.listSessions({ projectKey: nativeProject }));
    assert.deepEqual(nativeAfterRecovery, [sessionId]);
    console.log("A-M04-X11-X14-async-replacement-catalog-recovery", JSON.stringify({
      ...actual, nativeControl: { liveOwnerAfterRestart: nativeAfterRestart,
        liveOwnerHistoryHasOriginal: nativeHistoryHasOriginal,
        injectedDeadOwnerRolledBack: nativeRecovery.rolledBack, afterRecovery: nativeAfterRecovery },
    }));
    await stop();
  } finally {
    client?.close();
    await server?.close();
    await local?.dispose();
    for (const storage of storages) await storage.dispose().catch(() => undefined);
    await rm(root, { recursive: true, force: true });
  }
}

async function asyncForkPartialFailureCleanup(worker) {
  const root = worker?.root ?? await mkdtemp(join(tmpdir(), "pilotdeck-a-async-fork-cleanup-"));
  const cases = [];
  try {
    for (const failure of worker ? [worker.phase] : ["none", "nested-read", "artifact-after-write", "primary-before-write", "primary-after-write"]) {
      const projectRoot = join(root, failure);
      await mkdir(projectRoot, { recursive: true });
      await writeFile(join(projectRoot, "pilotdeck.yaml"),
        "schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test\n      models:\n        test: {}\n", "utf8");
      const sourceId = "web:fork-cleanup-source";
      const records = new Map();
      const backups = new Map();
      const artifacts = new Map();
      const storages = [];
      const deletes = [];
      const writes = [];
      const blobKey = (key, name) => `${key.transcriptPath}\u0000${name}`;
      const removeBlobs = (map, key) => {
        for (const name of map.keys()) if (name.startsWith(`${key.transcriptPath}\u0000`)) map.delete(name);
      };
      let grandchildPath;
      let armed = false;
      const persistFixture = async key => {
        if (!worker) return;
        await writeFile(join(root, "store.json"), JSON.stringify({
          projectRoot, sourceId, records: [...records],
          backups: [...backups].map(([name, bytes]) => [name, [...bytes]]),
          artifacts: [...artifacts].map(([name, bytes]) => [name, [...bytes]]),
          cleanupCalls: deletes,
        }), "utf8");
        if (armed && key && key.sessionId !== sourceId && (
          (failure === "sidechain-after-write" && key.transcriptPath.includes("/subagents/")) ||
          (failure === "primary-after-write" && !key.transcriptPath.includes("/subagents/")))) {
          await writeFile(join(root, "ready.json"), JSON.stringify(key), "utf8");
          await new Promise(() => {});
        }
      };
      const store = {
        async append(key, entry) {
          const entries = records.get(key.transcriptPath) ?? [];
          entries.push(structuredClone(entry));
          records.set(key.transcriptPath, entries);
          await persistFixture();
        },
        async read(key) {
          if (armed && failure === "nested-read" && key.transcriptPath === grandchildPath) {
            return { entries: [], diagnostics: [{ code: "transcript_entry_invalid", severity: "error",
              message: "audit nested source read failed", line: 1 }] };
          }
          return { entries: structuredClone(records.get(key.transcriptPath) ?? []), diagnostics: [] };
        },
        async replace(key, entries) {
          const primary = !key.transcriptPath.includes("/subagents/");
          writes.push(primary ? "primary" : "sidechain");
          if (armed && failure === "primary-before-write" && primary && key.sessionId !== sourceId) {
            throw new Error("audit primary publish failed");
          }
          records.set(key.transcriptPath, structuredClone(entries));
          await persistFixture(key);
          if (armed && failure === "primary-after-write" && primary && key.sessionId !== sourceId) {
            throw new Error("audit primary publish acknowledgement failed");
          }
        },
        async has(key) { return records.has(key.transcriptPath); },
        async delete(key) { deletes.push("delete"); records.delete(key.transcriptPath); },
        async deleteSession(key) {
          deletes.push("deleteSession");
          const prefix = key.transcriptPath.replace(/\.jsonl$/, "/");
          for (const path of records.keys()) {
            if (path === key.transcriptPath || path.startsWith(prefix)) records.delete(path);
          }
        },
        fileHistoryBackups: {
          async write(key, name, bytes) {
            writes.push("backup"); backups.set(blobKey(key, name), bytes.slice()); await persistFixture();
          },
          async read(key, name) { return backups.get(blobKey(key, name))?.slice(); },
          async delete(key, name) { deletes.push("backup.delete"); backups.delete(blobKey(key, name)); },
          async deleteAll(key) { deletes.push("backup.deleteAll"); removeBlobs(backups, key); },
        },
        toolResultArtifacts: {
          async write(key, name, bytes) {
            writes.push("artifact");
            artifacts.set(blobKey(key, name), bytes.slice());
            await persistFixture();
            if (armed && failure === "artifact-after-write" && key.sessionId !== sourceId) {
              throw new Error("audit artifact write acknowledgement failed");
            }
          },
          async read(key, name) { return artifacts.get(blobKey(key, name))?.slice(); },
          async delete(key, name) { deletes.push("artifact.delete"); artifacts.delete(blobKey(key, name)); },
          async deleteAll(key) { deletes.push("artifact.deleteAll"); removeBlobs(artifacts, key); },
        },
      };
      const base = createGatewayAsyncTranscriptStorageAdapter({ store });
      const adapter = { ...base, createSessionStorage(input) {
        const storage = base.createSessionStorage(input);
        storages.push({ sessionId: input.sessionId, storage });
        return storage;
      } };
      const source = adapter.createSessionStorage({ projectRoot, pilotHome: projectRoot, sessionId: sourceId });
      const child = source.transcript.forSubagent("child-agent");
      const grandchild = child.writer.forSubagent("grandchild-agent");
      grandchildPath = grandchild.transcriptPath;
      await source.transcript.recordSessionEvent(sourceId, "parent-turn", { type: "turn_started" });
      await source.transcript.recordAcceptedInput(sourceId, "parent-turn", [
        { role: "user", content: [{ type: "text", text: "fork with nested sidechains and blobs" }] },
      ]);
      await source.transcript.recordSubagentStarted(sourceId, "parent-turn", {
        subagentId: child.subagentId, subagentType: "general-purpose", prompt: "child",
        transcriptRelativePath: source.transcript.relativeSubagentPath(child.subagentId),
      });
      await child.writer.recordAcceptedInput("child-session", "child-turn", [
        { role: "user", content: [{ type: "text", text: "child input" }] },
      ]);
      await child.writer.recordSubagentStarted("child-session", "child-turn", {
        subagentId: grandchild.subagentId, subagentType: "general-purpose", prompt: "grandchild",
        transcriptRelativePath: child.writer.relativeSubagentPath(grandchild.subagentId),
      });
      await grandchild.writer.recordAcceptedInput("grandchild-session", "grandchild-turn", [
        { role: "user", content: [{ type: "text", text: "grandchild input" }] },
      ]);
      const backupName = "parent-backup@v1";
      const artifactName = "parent-result.txt";
      await source.fileHistoryBackupStorage.write(backupName, new TextEncoder().encode("original backup"));
      await source.toolResultArtifactStorage.write(artifactName, new TextEncoder().encode("original artifact"));
      await source.transcript.recordFileSnapshot(sourceId, "parent-turn", {
        messageId: "parent-turn", trackedFileBackups: { [join(projectRoot, "note.txt")]: {
          backupFileName: backupName, version: 1, backupTime: "2026-10-18T00:00:00.000Z",
        } }, snapshotTimestamp: "2026-10-18T00:00:00.000Z",
      });
      await source.transcript.recordDurableMessage(sourceId, "parent-turn", {
        role: "assistant", content: [{ type: "tool_result_reference", toolCallId: "parent-call",
          path: join(source.toolResultsDir, artifactName), originalBytes: 17,
          preview: "original artifact", hasMore: false }],
      });
      await source.transcript.recordTurnResult(sourceId, "parent-turn", {
        type: "success", sessionId: sourceId, turnId: "parent-turn", stopReason: "completed",
        usage: {}, permissionDenials: [], turns: 1, startedAt: "2026-10-18T00:00:00.000Z",
        completedAt: "2026-10-18T00:00:01.000Z",
      });
      const sourceRecordsBefore = structuredClone(records);
      const sourceBefore = sourceRecordsBefore.get(source.transcriptPath);
      const forkPoint = sourceBefore.find(entry => entry.type === "assistant_message");
      assert.ok(forkPoint?.entryId);
      await source.dispose();
      let local, server, client;
      try {
        local = createLocalGateway({ projectRoot, pilotHome: projectRoot, fallbackProjectRoot: projectRoot,
          nativeSessionStorage: adapter });
        server = await startGatewayServer({ gateway: local.gateway, host: "127.0.0.1", port: 0,
          token: "audit-fork-cleanup-token" });
        client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "sdk" });
        await client.connect();
        const remote = new RemoteGateway(client);
        armed = true;
        writes.length = 0;
        let result, error;
        try {
          result = await remote.forkSession({ projectKey: projectRoot, sessionKey: sourceId,
            fromEntryId: forkPoint.entryId, resumeAt: true });
        } catch (caught) { error = caught?.message; }
        const target = storages.find(item => item.sessionId !== sourceId)?.storage;
        assert.ok(target);
        const targetPrimary = records.get(target.transcriptPath);
        const targetPrefix = `${target.transcriptPath.replace(/\.jsonl$/, "")}/`;
        const sidechainPaths = [...records.keys()].filter(path => path.startsWith(targetPrefix));
        const targetBackups = [...backups.keys()].filter(key => key.startsWith(`${target.transcriptPath}\u0000`));
        const targetArtifacts = [...artifacts.keys()].filter(key => key.startsWith(`${target.transcriptPath}\u0000`));
        const actual = { failure, returnedSession: Boolean(result?.newSessionKey),
          error: error?.replaceAll(root, "..."), writes: [...writes],
          targetPrimary: Boolean(targetPrimary), targetSidechains: sidechainPaths.length,
          targetBackups: targetBackups.length, targetArtifacts: targetArtifacts.length,
          cleanupCalls: [...deletes], sourceUnchanged: [...sourceRecordsBefore].every(([path, entries]) =>
            JSON.stringify(records.get(path)) === JSON.stringify(entries)) };
        assert.equal(actual.sourceUnchanged, true);
        assert.deepEqual(actual.cleanupCalls, []);
        if (failure === "none") {
          assert.equal(actual.returnedSession, true);
          assert.equal(actual.targetPrimary, true);
          assert.deepEqual([actual.targetSidechains, actual.targetBackups, actual.targetArtifacts], [2, 1, 1]);
        } else {
          assert.equal(actual.returnedSession, false);
          assert.equal(actual.targetPrimary, failure === "primary-after-write");
          assert.ok(error?.includes(failure === "nested-read" ? "audit nested source read failed"
            : failure === "artifact-after-write" ? "audit artifact write acknowledgement failed"
              : failure === "primary-after-write" ? "audit primary publish acknowledgement failed" : "audit primary publish failed"));
          assert.deepEqual([actual.targetSidechains, actual.targetBackups, actual.targetArtifacts],
            failure === "nested-read" ? [1, 0, 0] : [2, 1, 1]);
        }
        cases.push(actual);
      } finally {
        client?.close();
        await server?.close();
        await local?.dispose();
        for (const { storage } of storages) await storage.dispose().catch(() => undefined);
        assert.deepEqual(deletes, []);
      }
    }
    console.log("A-ARTIFACT-001 async-fork-partial-failure-cleanup", JSON.stringify(cases));
  } finally { if (!worker) await rm(root, { recursive: true, force: true }); }
}

async function asyncForkChildKillResidue() {
  const artifactRoot = new URL("./artifacts/async-fork-child-kill/", import.meta.url).pathname;
  await mkdir(artifactRoot, { recursive: true });
  const root = await mkdtemp(join(artifactRoot, "run-"));
  const results = [];
  const runChild = args => {
    const child = spawn(process.execPath, ["--import", "tsx", ...args], {
      cwd: process.cwd(), env: process.env, stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "", stderr = "";
    const closed = new Promise((resolve, reject) => {
      child.once("error", reject);
      child.once("close", (code, signal) => resolve({ code, signal }));
    });
    child.stdout.on("data", chunk => { stdout += String(chunk); });
    child.stderr.on("data", chunk => { stderr += String(chunk); });
    return { child, closed, output: () => ({ stdout, stderr }) };
  };
  try {
    for (const phase of ["sidechain-after-write", "primary-after-write"]) {
      const caseRoot = join(root, phase);
      await mkdir(caseRoot);
      const worker = runChild([new URL(import.meta.url).pathname, "--m04-async-fork-kill-worker", phase, caseRoot]);
      let workerClosed = false;
      worker.closed.then(() => { workerClosed = true; }, () => { workerClosed = true; });
      let key;
      try {
        for (let attempt = 0; attempt < 1500; attempt += 1) {
          try { key = JSON.parse(await readFile(join(caseRoot, "ready.json"), "utf8")); break; } catch {}
          if (workerClosed) throw new Error(`Fork worker exited before ready: ${JSON.stringify(worker.output())}`);
          await new Promise(resolve => setTimeout(resolve, 10));
        }
        assert.ok(key, `Fork worker ready timeout: ${JSON.stringify(worker.output())}`);
        assert.equal(worker.child.kill("SIGKILL"), true);
        const exit = await worker.closed;
        assert.deepEqual(exit, { code: null, signal: "SIGKILL" });
        const readerSource = `
          import { readFile } from "node:fs/promises";
          import { createGatewayAsyncTranscriptStorageAdapter } from ${JSON.stringify(join(process.cwd(), "src/gateway/storage/AsyncTranscriptStorageAdapter.ts"))};
          import { readAgentProjectSessionTranscript } from ${JSON.stringify(join(process.cwd(), "src/session/storage/ProjectSessionStorage.ts"))};
          const saved = JSON.parse(await readFile(${JSON.stringify(join(caseRoot, "store.json"))}, "utf8"));
          const key = ${JSON.stringify(key)};
          const primaryPath = key.transcriptPath.split("/subagents/")[0].replace(/\\.jsonl$/, "") + ".jsonl";
          const records = new Map(saved.records);
          const backups = new Map(saved.backups), artifacts = new Map(saved.artifacts);
          const blob = map => ({
            async read(k, name) { const bytes = map.get(k.transcriptPath + "\\u0000" + name); return bytes && Uint8Array.from(bytes); },
            async write() { throw new Error("reader must not write"); }, async delete() {}, async deleteAll() {},
          });
          const store = {
            async read(k) { return { entries: records.get(k.transcriptPath) ?? [], diagnostics: [] }; },
            async append() { throw new Error("reader must not append"); },
            fileHistoryBackups: blob(backups), toolResultArtifacts: blob(artifacts),
          };
          const storage = createGatewayAsyncTranscriptStorageAdapter({ store }).createSessionStorage({
            projectRoot: saved.projectRoot, pilotHome: saved.projectRoot, sessionId: key.sessionId,
          });
          const loaded = await readAgentProjectSessionTranscript(storage);
          const artifact = await storage.toolResultArtifactStorage.read("parent-result.txt");
          const backup = await storage.fileHistoryBackupStorage.read("parent-backup@v1");
          console.log(JSON.stringify({
            primaryPresent: records.has(primaryPath), primaryEntries: loaded.entries.length,
            sidechains: [...records.keys()].filter(path => path.startsWith(primaryPath.replace(/\\.jsonl$/, "/"))).length,
            artifact: artifact && new TextDecoder().decode(artifact),
            backup: backup && new TextDecoder().decode(backup), diagnostics: loaded.diagnostics,
            cleanupCalls: saved.cleanupCalls,
          }));
          await storage.dispose();
        `;
        const reader = runChild(["--input-type=module", "--eval", readerSource]);
        const watchdog = setTimeout(() => reader.child.kill("SIGKILL"), 15000);
        let readerExit;
        try { readerExit = await reader.closed; } finally { clearTimeout(watchdog); }
        assert.equal(readerExit.code, 0, JSON.stringify(reader.output()));
        const actual = JSON.parse(reader.output().stdout.trim());
        assert.equal(actual.primaryPresent, phase === "primary-after-write");
        assert.equal(actual.primaryEntries > 0, phase === "primary-after-write");
        assert.equal(actual.sidechains, phase === "primary-after-write" ? 2 : 1);
        assert.equal(actual.artifact, phase === "primary-after-write" ? "original artifact" : undefined);
        assert.equal(actual.backup, phase === "primary-after-write" ? "original backup" : undefined);
        assert.deepEqual(actual.diagnostics, []);
        assert.deepEqual(actual.cleanupCalls, []);
        results.push({ phase, exit, readerExit, ...actual });
      } finally {
        if (!workerClosed) worker.child.kill("SIGKILL");
        await worker.closed;
      }
    }
    await writeFile(join(root, "result.json"), JSON.stringify({ node: process.version,
      platform: process.platform, results,
      boundary: "File-backed host-store fixture, actual SIGKILL and independent adapter reader; no fsync/power-loss or remote backend claim.",
    }, null, 2) + "\n", "utf8");
    console.log("A-ARTIFACT-001 async-fork-child-kill-residue", JSON.stringify({ artifactRoot: root, results }));
  } catch (error) {
    await writeFile(join(root, "failure.json"), JSON.stringify({ message: error?.message, results }, null, 2) + "\n", "utf8");
    throw error;
  }
}

async function asyncForkResidueGatewayDiscoveryAndDelete() {
  const retainedRoot = new URL("./artifacts/async-fork-child-kill/run-EmmFe5/", import.meta.url).pathname;
  const outputRoot = new URL("./artifacts/async-fork-residue-gateway/", import.meta.url).pathname;
  await mkdir(outputRoot, { recursive: true });
  const runRoot = await mkdtemp(join(outputRoot, "run-"));
  const results = [];
  for (const mode of ["sidechain-only", "published-primary", "transcript-delete-ack-loss", "backup-delete-failure", "artifact-delete-failure"]) {
    const phase = mode === "sidechain-only" ? "sidechain-after-write" : "primary-after-write";
    const saved = JSON.parse(await readFile(join(retainedRoot, phase, "store.json"), "utf8"));
    const targetKey = JSON.parse(await readFile(join(retainedRoot, phase, "ready.json"), "utf8"));
    const records = new Map(saved.records);
    const backups = new Map(saved.backups), artifacts = new Map(saved.artifacts);
    const deletes = [];
    const storages = [];
    const targetId = targetKey.sessionId;
    const projectRoot = saved.projectRoot;
    const primaryPath = targetKey.transcriptPath.split("/subagents/")[0].replace(/\.jsonl$/, "") + ".jsonl";
    const sourceBefore = saved.records.filter(([path]) => path !== primaryPath &&
      !path.startsWith(primaryPath.replace(/\.jsonl$/, "/")));
    const countTarget = () => ({
      primary: records.has(primaryPath),
      sidechains: [...records.keys()].filter(path => path.startsWith(primaryPath.replace(/\.jsonl$/, "/"))).length,
      backups: [...backups.keys()].filter(key => key.startsWith(`${primaryPath}\u0000`)).length,
      artifacts: [...artifacts.keys()].filter(key => key.startsWith(`${primaryPath}\u0000`)).length,
    });
    const blobs = (map, name) => ({
      async read(key, file) { const bytes = map.get(`${key.transcriptPath}\u0000${file}`); return bytes && Uint8Array.from(bytes); },
      async write() { throw new Error("discovery fixture must not write"); },
      async delete(key, file) { deletes.push(`${name}.delete`); map.delete(`${key.transcriptPath}\u0000${file}`); },
      async deleteAll(key) {
        deletes.push(`${name}.deleteAll`);
        if (mode === "backup-delete-failure" && name === "backup") throw new Error("audit backup delete failed");
        if (mode === "artifact-delete-failure" && name === "artifact") throw new Error("audit artifact delete failed");
        for (const file of map.keys()) if (file.startsWith(`${key.transcriptPath}\u0000`)) map.delete(file);
      },
    });
    const store = {
      async read(key) { return { entries: structuredClone(records.get(key.transcriptPath) ?? []), diagnostics: [] }; },
      async append() { throw new Error("discovery fixture must not append"); },
      async has(key) { return records.has(key.transcriptPath); },
      async list() {
        // Include the orphan target in the host index to test Gateway filtering, not index omission.
        return [saved.sourceId, targetId].map(sessionId => ({ sessionId, lastModified: 1 }));
      },
      async deleteSession(key) {
        deletes.push("deleteSession");
        for (const path of records.keys()) {
          if (path === key.transcriptPath || path.startsWith(key.transcriptPath.replace(/\.jsonl$/, "/"))) records.delete(path);
        }
        if (mode === "transcript-delete-ack-loss") throw new Error("audit transcript delete acknowledgement failed");
      },
      fileHistoryBackups: blobs(backups, "backup"), toolResultArtifacts: blobs(artifacts, "artifact"),
    };
    const base = createGatewayAsyncTranscriptStorageAdapter({ store });
    const adapter = { ...base, createSessionStorage(input) {
      const storage = base.createSessionStorage(input); storages.push(storage); return storage;
    } };
    let local, server, client;
    const stop = async () => {
      client?.close(); client = undefined;
      await server?.close(); server = undefined;
      await local?.dispose(); local = undefined;
    };
    const start = async () => {
      local = createLocalGateway({ projectRoot, pilotHome: projectRoot, fallbackProjectRoot: projectRoot,
        nativeSessionStorage: adapter });
      server = await startGatewayServer({ gateway: local.gateway, host: "127.0.0.1", port: 0,
        token: "audit-fork-residue-token" });
      client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "sdk" });
      await client.connect();
      return new RemoteGateway(client);
    };
    try {
      let remote = await start();
      const listIds = async () => (await remote.listSessions({ projectKey: projectRoot })).sessions
        .map(session => session.sessionKey ?? session.sessionId);
      const before = countTarget();
      const listedBefore = (await listIds()).includes(targetId);
      const history = await remote.readSessionMessages({ projectKey: projectRoot, sessionKey: targetId });
      const errors = [];
      for (let attempt = 0; attempt < (["sidechain-only", "published-primary"].includes(mode) ? 1 : 2); attempt += 1) {
        if (attempt === 1) { await stop(); remote = await start(); }
        try { await remote.deleteSession({ projectKey: projectRoot, sessionKey: targetId }); }
        catch (error) { errors.push({ code: error?.code, message: error?.message }); }
      }
      const actual = { mode, indexedTarget: true, listedBefore,
        retryAfterGatewayReconstruction: errors.length === 2,
        historyHasParentPrompt: history.messages.some(message => message.text === "fork with nested sidechains and blobs"),
        before, errors, cleanupCalls: [...deletes], after: countTarget(),
        listedAfter: (await listIds()).includes(targetId),
        sourceUnchanged: sourceBefore.every(([path, entries]) => JSON.stringify(records.get(path)) === JSON.stringify(entries)),
      };
      assert.equal(actual.sourceUnchanged, true);
      assert.equal(actual.listedBefore, mode !== "sidechain-only");
      assert.equal(actual.historyHasParentPrompt, mode !== "sidechain-only");
      assert.equal(actual.listedAfter, false);
      if (mode === "sidechain-only") {
        assert.deepEqual(actual.after, { primary: false, sidechains: 1, backups: 0, artifacts: 0 });
        assert.deepEqual(deletes, []);
        assert.match(errors[0]?.message ?? "", /Session not found/);
      } else if (mode === "published-primary") {
        assert.deepEqual(errors, []);
        assert.deepEqual(deletes, ["deleteSession", "backup.deleteAll", "artifact.deleteAll"]);
        assert.deepEqual(actual.after, { primary: false, sidechains: 0, backups: 0, artifacts: 0 });
      } else {
        assert.deepEqual(deletes, mode === "transcript-delete-ack-loss" ? ["deleteSession"]
          : mode === "backup-delete-failure" ? ["deleteSession", "backup.deleteAll"]
            : ["deleteSession", "backup.deleteAll", "artifact.deleteAll"]);
        assert.match(errors[0]?.message ?? "", mode === "transcript-delete-ack-loss"
          ? /audit transcript delete acknowledgement failed/ : mode === "backup-delete-failure"
            ? /audit backup delete failed/ : /audit artifact delete failed/);
        assert.match(errors[1]?.message ?? "", /Session not found/);
        assert.deepEqual(actual.after, { primary: false, sidechains: 0,
          backups: mode === "artifact-delete-failure" ? 0 : 1, artifacts: 1 });
      }
      await writeFile(join(runRoot, `${mode}.json`), JSON.stringify({
        actual, records: [...records], backups: [...backups], artifacts: [...artifacts],
      }, null, 2) + "\n", "utf8");
      results.push(actual);
    } finally {
      await stop();
      for (const storage of storages) await storage.dispose().catch(() => undefined);
    }
  }
  await writeFile(join(runRoot, "result.json"), JSON.stringify({ node: process.version, results,
    source: "../async-fork-child-kill/run-EmmFe5", boundary: "Retained real-kill snapshots; in-memory read/delete fixture, indexed orphan control, injected deletion failures and fresh Gateway retry. No new kill or remote backend claim.",
  }, null, 2) + "\n", "utf8");
  console.log("A-ARTIFACT-001 async-fork-residue-gateway-discovery-delete", JSON.stringify({ runRoot, results }));
}

async function asyncToolResultPayloadRestoreDiagnosis(modes = ["orphan-reference", "paired-reference", "paired-missing-payload", "paired-stale-alias"]) {
  const artifactRoot = new URL("./artifacts/async-payload-restore/", import.meta.url).pathname;
  await mkdir(artifactRoot, { recursive: true });
  const runRoot = await mkdtemp(join(artifactRoot, "run-"));
  const results = [];
  for (const mode of modes) {
    const projectRoot = join(runRoot, mode);
    await mkdir(projectRoot);
    await writeFile(join(projectRoot, "pilotdeck.yaml"),
      "schemaVersion: 1\nagent:\n  model: test/test\n  maxContextTokens: 65536\n  maxOutputTokens: 8192\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test\n      models:\n        test:\n          capabilities:\n            supportsToolUse: true\n            maxContextTokens: 32768\n            maxOutputTokens: 8192\n", "utf8");
    const sessionId = "sdk:a-payload-restore";
    const records = new Map(), payloads = new Map(), calls = [], storages = [];
    const blobKey = (key, name) => `${key.transcriptPath}\u0000${name}`;
    const store = {
      async append(key, entry) {
        const entries = records.get(key.transcriptPath) ?? []; entries.push(structuredClone(entry));
        records.set(key.transcriptPath, entries);
      },
      async read(key) { return { entries: structuredClone(records.get(key.transcriptPath) ?? []), diagnostics: [] }; },
      async has(key) { return records.has(key.transcriptPath); },
      async delete(key) { calls.push("transcript.delete"); records.delete(key.transcriptPath); },
      toolResultArtifacts: {
        async write(key, name, bytes) { calls.push("payload.write"); payloads.set(blobKey(key, name), bytes.slice()); },
        async read(key, name) { calls.push("payload.read"); return payloads.get(blobKey(key, name))?.slice(); },
        async delete(key, name) { payloads.delete(blobKey(key, name)); },
        async deleteAll(key) {
          calls.push("payload.deleteAll");
          for (const name of payloads.keys()) if (name.startsWith(`${key.transcriptPath}\u0000`)) payloads.delete(name);
        },
      },
    };
    const base = createGatewayAsyncTranscriptStorageAdapter({ store });
    const adapter = { ...base, createSessionStorage(input) {
      const storage = base.createSessionStorage(input); storages.push(storage); return storage;
    } };
    const storage = adapter.createSessionStorage({ projectRoot, pilotHome: projectRoot, sessionId });
    const payload = `restart tool-result marker\n${"payload ".repeat(80)}`;
    const budget = new ToolResultBudget({ toolResultsDir: storage.toolResultsDir,
      artifactStorage: storage.toolResultArtifactStorage, maxResultSizeChars: 64, maxResultSizeTokens: 20, previewBytes: 32 });
    const persisted = await budget.applyToMessage({ role: "user", content: [{ type: "tool_result",
      toolCallId: "seed-host-tool-result", content: [{ type: "text", text: payload }] }] }, { turnId: "seed-turn" });
    const reference = persisted.content.find(block => block.type === "tool_result_reference");
    assert.ok(reference?.readFilePath);
    const assistant = { role: "assistant", content: [{ type: "tool_call", id: "seed-host-tool-result",
      name: "read_file", input: { file_path: "seed.txt" } }] };
    const snapshotMessages = mode === "orphan-reference" ? [persisted] : [assistant, persisted];
    await storage.transcript.recordAcceptedInput(sessionId, "seed-turn", [{ role: "user",
      content: [{ type: "text", text: "seed persistent result" }] }]);
    if (mode !== "orphan-reference") await storage.transcript.recordDurableMessage(sessionId, "seed-turn", assistant);
    await storage.transcript.recordDurableMessage(sessionId, "seed-turn", persisted);
    await storage.transcript.recordTurnResult(sessionId, "seed-turn", { type: "success", sessionId, turnId: "seed-turn",
      stopReason: "completed", usage: {}, permissionDenials: [], turns: 1,
      startedAt: "2026-09-10T00:00:00.000Z", completedAt: "2026-09-10T00:00:01.000Z" });
    await storage.transcript.recordCompactionReplacement(sessionId, "seed-turn", { kind: "compact", subtype: "compact_boundary",
      compactMetadata: { compactionId: "seed-tool-reference-compact", trigger: "auto", preTokens: 10000,
        postTokens: 500, messagesSummarized: 1, summaryGenerated: true } }, snapshotMessages);
    await storage.dispose();
    await rm(storage.toolResultsDir, { recursive: true, force: true });
    const aliasPath = join(projectRoot, reference.readFilePath);
    if (mode !== "paired-live-alias-allocation") await rm(aliasPath, { force: true });
    if (mode === "paired-missing-payload") payloads.clear();
    if (mode === "paired-stale-alias") {
      await mkdir(join(aliasPath, ".."), { recursive: true });
      await writeFile(aliasPath, "stale local alias bytes", "utf8");
    }
    let peer;
    const peerPayload = `peer session B payload\n${"peer ".repeat(80)}`;
    if (mode === "paired-reallocated-alias" || mode === "paired-live-alias-allocation") {
      const peerStorage = adapter.createSessionStorage({ projectRoot, pilotHome: projectRoot,
        sessionId: "sdk:b-payload-restore" });
      const peerBudget = new ToolResultBudget({ toolResultsDir: peerStorage.toolResultsDir,
        artifactStorage: peerStorage.toolResultArtifactStorage,
        maxResultSizeChars: 64, maxResultSizeTokens: 20, previewBytes: 32 });
      const peerMessage = await peerBudget.applyToMessage({ role: "user", content: [{ type: "tool_result",
        toolCallId: "peer-host-tool-result", content: [{ type: "text", text: peerPayload }] }] }, { turnId: "peer-turn" });
      const peerReference = peerMessage.content.find(block => block.type === "tool_result_reference");
      assert.ok(peerReference?.readFilePath);
      peer = { sessionId: "sdk:b-payload-restore", reference: peerReference,
        aliasContent: await readFile(join(projectRoot, peerReference.readFilePath), "utf8"),
        sharesAlias: peerReference.readFilePath === reference.readFilePath,
        canonicalPath: peerStorage.toolResultsDir };
      assert.equal(peer.aliasContent, peerPayload);
      assert.equal(peer.sharesAlias, mode === "paired-reallocated-alias");
      await peerStorage.transcript.recordAcceptedInput(peer.sessionId, "peer-turn", [{ role: "user",
        content: [{ type: "text", text: "peer durable input" }] }]);
      await peerStorage.transcript.recordDurableMessage(peer.sessionId, "peer-turn", { role: "assistant",
        content: [{ type: "tool_call", id: "peer-host-tool-result", name: "read_file", input: { file_path: "peer.txt" } }] });
      await peerStorage.transcript.recordDurableMessage(peer.sessionId, "peer-turn", peerMessage);
      await peerStorage.transcript.recordTurnResult(peer.sessionId, "peer-turn", { type: "success",
        sessionId: peer.sessionId, turnId: "peer-turn", stopReason: "completed", usage: {}, permissionDenials: [], turns: 1,
        startedAt: "2026-09-10T00:00:00.000Z", completedAt: "2026-09-10T00:00:01.000Z" });
      peer.transcriptPath = peerStorage.transcriptPath;
      peer.entriesBefore = structuredClone(records.get(peerStorage.transcriptPath));
      await peerStorage.dispose();
    }
    calls.length = 0;
    let modelCalls = 0;
    const modelRequests = [];
    const model = {
      async *stream(request) {
        modelCalls += 1;
        modelRequests.push(structuredClone(request));
        yield { type: "request_started", provider: "test", model: "test" };
        yield { type: "message_start", role: "assistant" };
        if (modelCalls === 1) {
          yield { type: "tool_call_start", id: "read-restored-tool-result", name: "read_file" };
          yield { type: "tool_call_end", toolCall: { id: "read-restored-tool-result", name: "read_file",
            input: { file_path: reference.readFilePath, offset: 1, limit: 2 } } };
          yield { type: "message_end", finishReason: "tool_call" }; return;
        }
        yield { type: "text_delta", text: "restored host payload inspected" };
        yield { type: "message_end", finishReason: "stop" };
      },
      async complete() { return { role: "assistant", content: [{ type: "text", text: '{"title":"Payload audit"}' }], finishReason: "stop" }; },
      getCapabilities: () => DEFAULT_MODEL_CAPABILITIES, getMultimodal: () => ({ input: ["text"] }),
      getProviderProtocol: () => "openai", getProviderBaseUrl: () => undefined,
    };
    const local = createLocalGateway({ projectRoot, pilotHome: projectRoot, fallbackProjectRoot: projectRoot,
      permissionMode: "bypassPermissions", nativeSessionStorage: adapter, __testModelFactory: () => model });
    const events = [];
    let server, client;
    try {
      const socketPath = Boolean(peer);
      let gateway = local.gateway;
      if (socketPath) {
        server = await startGatewayServer({ gateway: local.gateway, host: "127.0.0.1", port: 0,
          token: "audit-payload-alias-token" });
        client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "sdk" });
        await client.connect();
        gateway = new RemoteGateway(client);
      }
      for await (const event of gateway.submitTurn({ sessionKey: sessionId, projectKey: projectRoot,
        workspaceCwd: projectRoot, channelKey: "test", message: "read the restored host payload",
        mode: "bypassPermissions", runId: "restore-payload-turn" })) events.push(event);
      const readResult = events.find(event => event.type === "tool_call_finished" && event.toolCallId === "read-restored-tool-result");
      const alias = await readFile(aliasPath, "utf8").catch(() => undefined);
      const beforeDeleteEntries = (await storage.readTranscript()).entries;
      const seedReferenceEntries = beforeDeleteEntries.filter(entry =>
        ["tool_result_message", "durable_message"].includes(entry.type) &&
        entry.message.content.some(block => block.type === "tool_result_reference"));
      const snapshotCount = beforeDeleteEntries.filter(entry => entry.type === "control_boundary" &&
        entry.boundary.kind === "compact" && entry.boundary.subtype === "compact_boundary").length;
      const actual = { mode, modelCalls, calls: [...calls], aliasMaterialized: alias === payload,
        aliasContent: alias,
        socketPath, peer,
        readResult, errors: events.filter(event => event.type === "error"),
        terminals: events.filter(event => event.type === "turn_completed"),
        referenceCount: seedReferenceEntries.length, snapshotCount };
      if (peer) {
        const nextRequest = JSON.stringify(modelRequests[1]?.messages);
        const newEntries = beforeDeleteEntries.filter(entry => entry.turnId === "restore-payload-turn");
        const history = await gateway.readSessionMessages({ projectKey: projectRoot, sessionKey: sessionId });
        actual.peerInNextModelRequest = nextRequest.includes("peer session B payload");
        actual.peerInNewDurableEntries = JSON.stringify(newEntries).includes("peer session B payload");
        actual.peerInGatewayHistory = JSON.stringify(history).includes("peer session B payload");
        actual.canonicalCacheMatchesHost = await readFile(reference.path, "utf8") === payload;
        actual.peerTranscriptUnchanged = JSON.stringify(records.get(peer.transcriptPath)) === JSON.stringify(peer.entriesBefore);
        assert.equal(actual.canonicalCacheMatchesHost, true);
        assert.equal(actual.peerTranscriptUnchanged, true);
        for (const field of ["peerInNextModelRequest", "peerInNewDurableEntries", "peerInGatewayHistory"]) {
          assert.equal(actual[field], mode === "paired-reallocated-alias", field);
        }
      }
      assert.deepEqual(actual.calls, ["payload.read"]);
      assert.equal(seedReferenceEntries.length, 1);
      assert.deepEqual(JSON.parse(JSON.stringify(seedReferenceEntries[0].message.content)),
        JSON.parse(JSON.stringify(persisted.content)));
      assert.equal(snapshotCount, 1);
      if (mode === "orphan-reference") {
        assert.equal(modelCalls, 0);
        assert.equal(actual.aliasMaterialized, true);
        assert.equal(readResult, undefined);
        assert.match(actual.errors[0]?.message ?? "", /Unpaired tool result: seed-host-tool-result/);
        assert.equal(actual.terminals[0]?.finishReason, "model_error");
      } else {
        assert.equal(modelCalls, 2);
        assert.deepEqual(actual.errors, []);
        assert.equal(actual.terminals[0]?.finishReason, "completed");
        if (mode === "paired-reference" || mode === "paired-live-alias-allocation") {
          assert.equal(actual.aliasMaterialized, true);
          assert.equal(readResult?.ok, true);
          assert.match(readResult?.resultPreview ?? "", /restart tool-result marker/);
        } else if (mode === "paired-missing-payload") {
          assert.equal(alias, undefined);
          assert.equal(readResult?.ok, false);
          assert.equal(readResult?.errorCode, "tool_execution_failed");
          assert.match(readResult?.resultPreview ?? "", /ENOENT: no such file or directory/);
        } else {
          const staleContent = mode === "paired-reallocated-alias" ? peerPayload : "stale local alias bytes";
          assert.equal(alias, staleContent);
          assert.equal(readResult?.ok, true);
          assert.ok(readResult?.resultPreview?.includes(staleContent.split("\n")[0]));
          assert.doesNotMatch(readResult?.resultPreview ?? "", /restart tool-result marker/);
          assert.equal(await readFile(reference.path, "utf8"), payload);
        }
      }
      const replay = [];
      for await (const event of gateway.submitTurn({ sessionKey: sessionId, projectKey: projectRoot,
        workspaceCwd: projectRoot, channelKey: "test", message: "read the restored host payload",
        mode: "bypassPermissions", runId: "restore-payload-turn" })) replay.push(event);
      assert.equal(modelCalls, actual.modelCalls);
      assert.deepEqual(calls, actual.calls);
      actual.duplicateReplayEvents = replay.length;
      await gateway.deleteSession({ sessionKey: sessionId, projectKey: projectRoot });
      assert.equal(records.has(storage.transcriptPath), false);
      assert.equal(payloads.size, peer ? 1 : 0);
      if (peer) {
        actual.peerAliasAfterDelete = await readFile(join(projectRoot, peer.reference.readFilePath), "utf8");
        assert.equal(actual.peerAliasAfterDelete, peerPayload);
        assert.equal([...payloads.values()].some(bytes => new TextDecoder().decode(bytes) === peerPayload), true);
        assert.deepEqual(records.get(peer.transcriptPath), peer.entriesBefore);
      }
      actual.deleteCalls = calls.slice(actual.calls.length);
      assert.deepEqual(actual.deleteCalls, ["transcript.delete", "payload.deleteAll"]);
      await writeFile(join(projectRoot, "diagnosis.json"), JSON.stringify({ actual, events,
        reference, modelRequests, beforeDeleteEntries, entriesAfterDelete: [...records],
        payloadsAfterDelete: [...payloads].map(([key, bytes]) => [key, [...bytes]]) }, null, 2) + "\n", "utf8");
      console.log("A-M04-X14 async-payload-restore-case", JSON.stringify(actual));
      results.push(actual);
    } finally {
      client?.close(); await server?.close();
      await local.dispose();
      for (const item of storages) await item.dispose().catch(() => undefined);
    }
  }
  await writeFile(join(runRoot, "result.json"), JSON.stringify({ node: process.version, results }, null, 2) + "\n", "utf8");
  console.log("A-M04-X14 async-payload-restore-diagnosis", runRoot);
}

async function artifactFingerprintSamplingRace() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-artifact-sampling-"));
  const filePath = join(root, "report.txt");
  let hashCalls = 0;
  try {
    await writeFile(filePath, "before", "utf8");
    const collector = await FileArtifactCollector.start({
      cwd: root,
      hashFile: async (target) => {
        hashCalls++;
        const sampled = await readFile(target, "utf8");
        if (hashCalls === 2) await writeFile(target, "after-materialize", "utf8");
        return digestText(sampled);
      },
    });
    await writeFile(filePath, "after-scan", "utf8");
    collector.observeToolResult({
      type: "success",
      toolCallId: "bash-1",
      toolName: "bash",
      content: [{ type: "text", text: "ok" }],
      startedAt: "2026-10-18T00:00:00.000Z",
      completedAt: "2026-10-18T00:00:01.000Z",
    });
    const artifacts = await collector.finish("complete");
    const artifact = artifacts[0];
    const actualContent = await readFile(filePath, "utf8");
    const actual = {
      hashCalls,
      artifactSize: artifact?.size,
      artifactSha256: artifact?.sha256,
      sampledSize: Buffer.byteLength("after-scan"),
      sampledSha256: digestText("after-scan"),
      actualSize: Buffer.byteLength(actualContent),
      actualSha256: digestText(actualContent),
    };
    assert.deepEqual(actual, {
      hashCalls: 2,
      artifactSize: Buffer.byteLength("after-scan"),
      artifactSha256: digestText("after-scan"),
      sampledSize: Buffer.byteLength("after-scan"),
      sampledSha256: digestText("after-scan"),
      actualSize: Buffer.byteLength("after-materialize"),
      actualSha256: digestText("after-materialize"),
    });
    console.log("A-ARTIFACT-001 sampling-race", JSON.stringify(actual));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function artifactCrossProcessCollectorRace() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-artifact-cross-process-"));
  const controlRoot = await mkdtemp(join(tmpdir(), "pilotdeck-a-artifact-cross-process-control-"));
  const collectorModule = join(process.cwd(), "src/session/artifacts/FileArtifactCollector.ts");
  const children = [];
  const readyPaths = ["child-a", "child-b"].map(name => join(controlRoot, `${name}.ready`));
  const writtenPaths = ["child-a", "child-b"].map(name => join(controlRoot, `${name}.written`));
  const baselinePath = join(controlRoot, "baseline");
  const releasePath = join(controlRoot, "release");
  const finishPath = join(controlRoot, "finish");
  const resultPaths = ["child-a", "child-b"].map(name => join(controlRoot, `${name}.result.json`));
  const childSource = name => `
    import { access, writeFile } from "node:fs/promises";
    import { FileArtifactCollector } from ${JSON.stringify(collectorModule)};
    const root = ${JSON.stringify(root)};
    const name = ${JSON.stringify(name)};
    await writeFile(${JSON.stringify(controlRoot)} + "/" + name + ".ready", "ready", "utf8");
    while (true) {
      try { await access(${JSON.stringify(baselinePath)}); break; } catch {}
      await new Promise(resolve => setTimeout(resolve, 5));
    }
    const collector = await FileArtifactCollector.start({ cwd: root });
    while (true) {
      try { await access(${JSON.stringify(releasePath)}); break; } catch {}
      await new Promise(resolve => setTimeout(resolve, 5));
    }
    await writeFile(root + "/" + name + ".txt", name + " content", "utf8");
    await writeFile(${JSON.stringify(writtenPaths[0])}.replace("child-a", name), "written", "utf8");
    while (true) {
      try { await access(${JSON.stringify(finishPath)}); break; } catch {}
      await new Promise(resolve => setTimeout(resolve, 5));
    }
    collector.observeToolResult({
      type: "success", toolCallId: name + "-call", toolName: "bash",
      content: [{ type: "text", text: "wrote " + name }],
      startedAt: "2026-10-18T00:00:00.000Z", completedAt: "2026-10-18T00:00:01.000Z",
    });
    const artifacts = await collector.finish("complete");
    await writeFile(${JSON.stringify(resultPaths[0])}.replace("child-a", name), JSON.stringify({
      paths: artifacts.map(artifact => artifact.path),
      sources: artifacts.map(artifact => artifact.source),
    }), "utf8");
  `;
  const waitForPath = async pathValue => {
    for (let attempt = 0; attempt < 500; attempt += 1) {
      try { await stat(pathValue); return; } catch {}
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    throw new Error(`Timed out waiting for ${pathValue}`);
  };
  try {
    for (const name of ["child-a", "child-b"]) {
      const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "--eval", childSource(name)], {
        cwd: process.cwd(), env: process.env, stdio: ["ignore", "ignore", "pipe"],
      });
      let stderr = "";
      child.stderr?.on("data", chunk => { stderr += String(chunk); });
      children.push({ child, stderr: () => stderr });
    }
    await Promise.all(readyPaths.map(waitForPath));
    await writeFile(baselinePath, "baseline", "utf8");
    await new Promise(resolve => setTimeout(resolve, 50));
    await writeFile(releasePath, "release", "utf8");
    await Promise.all(writtenPaths.map(waitForPath));
    await writeFile(finishPath, "finish", "utf8");
    const exits = await Promise.all(children.map(({ child, stderr }) => new Promise(resolve => {
      child.once("close", (code, signal) => resolve({ code, signal, stderr: stderr() }));
    })));
    assert.deepEqual(exits.map(exit => exit.code), [0, 0], JSON.stringify(exits));
    const results = await Promise.all(resultPaths.map(async pathValue => JSON.parse(await readFile(pathValue, "utf8"))));
    const actual = { exits: exits.map(exit => ({ code: exit.code, signal: exit.signal })), results };
    assert.deepEqual(results, [
      { paths: ["child-a.txt", "child-b.txt"], sources: ["workspace_diff", "workspace_diff"] },
      { paths: ["child-a.txt", "child-b.txt"], sources: ["workspace_diff", "workspace_diff"] },
    ]);
    console.log("A-M18-X14-artifact-cross-process-collector", JSON.stringify(actual));
  } finally {
    for (const { child } of children) {
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    }
    await Promise.all([
      rm(root, { recursive: true, force: true }),
      rm(controlRoot, { recursive: true, force: true }),
    ]);
  }
}

async function gatewayArtifactPathCollision() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-gateway-artifact-path-"));
  let writeCount = 0;
  let secondWriteStarted;
  const secondWriteEntered = new Promise(resolve => { secondWriteStarted = resolve; });
  let releaseSecondWrite;
  const secondWriteGate = new Promise(resolve => { releaseSecondWrite = resolve; });
  const store = new GatewayToolResultArtifactStore({
    rootDir: root,
    thresholdBytes: 0,
    writeText: async (path, text) => {
      writeCount += 1;
      if (writeCount === 2) {
        secondWriteStarted();
        await secondWriteGate;
      }
      await writeFile(path, text, { mode: 0o600 });
    },
  });
  const firstPath = store.persist({
    sessionId: "session/a",
    turnId: "turn:a",
    toolCallId: "tool:a",
    text: "first-result",
  });
  const waitForPath = async (pathValue) => {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      try {
        await stat(pathValue);
        return;
      } catch {
        await new Promise(resolve => setTimeout(resolve, 5));
      }
    }
    throw new Error(`Timed out waiting for ${pathValue}`);
  };
  try {
    await waitForPath(firstPath);
    const firstContent = await readFile(firstPath, "utf8");
    const secondPath = store.persist({
      sessionId: "session-a",
      turnId: "turn-a",
      toolCallId: "tool-a",
      text: "second-result",
    });
    await secondWriteEntered;
    assert.equal(firstPath, secondPath);
    assert.equal(firstContent, "first-result");
    releaseSecondWrite();
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (await readFile(firstPath, "utf8") === "second-result") break;
      await new Promise(resolve => setTimeout(resolve, 5));
    }
    const actual = {
      firstPath,
      secondPath,
      samePath: firstPath === secondPath,
      finalContent: await readFile(firstPath, "utf8"),
      writeCount,
    };
    assert.equal(actual.samePath, true);
    assert.equal(actual.finalContent, "second-result");
    assert.equal(actual.writeCount, 2);
    console.log("A-M18-X14-gateway-artifact-path-collision", JSON.stringify(actual));
  } finally {
    releaseSecondWrite();
    await rm(root, { recursive: true, force: true });
  }
}

async function gatewayUserDialogJournalCrossProcessRace() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-dialog-journal-race-"));
  const journalPath = join(root, "session.jsonl.dialogs.json");
  const controlRoot = join(root, "control");
  await mkdir(controlRoot, { recursive: true });
  const names = Array.from({ length: 12 }, (_, index) => `child-${index}`);
  const readyPaths = names.map(name => join(controlRoot, `${name}.ready`));
  const childModule = join(process.cwd(), "src/gateway/user-dialog/GatewayUserDialogJournal.ts");
  const childSource = name => `
    import { writeFile } from "node:fs/promises";
    import { GatewayUserDialogJournal } from ${JSON.stringify(childModule)};
    const journal = new GatewayUserDialogJournal(${JSON.stringify(journalPath)});
    await writeFile(${JSON.stringify(readyPaths[0])}.replace("child-0", ${JSON.stringify(name)}), "ready", "utf8");
    while (true) {
      try { await import("node:fs/promises").then(({ access }) => access(${JSON.stringify(join(controlRoot, "release"))})); break; } catch {}
      await new Promise(resolve => setTimeout(resolve, 2));
    }
    journal.record({
      type: "user_dialog_request",
      requestId: ${JSON.stringify(name)},
      dialogKind: "input",
      toolCallId: ${JSON.stringify(name + "-tool")},
      toolName: "request_user_input",
      prompt: "${"x".repeat(10000)}",
    });
  `;
  const waitForPath = async pathValue => {
    for (let attempt = 0; attempt < 500; attempt += 1) {
      try { await stat(pathValue); return; } catch {}
      await new Promise(resolve => setTimeout(resolve, 5));
    }
    throw new Error(`Timed out waiting for ${pathValue}`);
  };
  const children = [];
  try {
    for (const name of names) {
      const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "--eval", childSource(name)], {
        cwd: process.cwd(), env: process.env, stdio: ["ignore", "ignore", "pipe"],
      });
      let stderr = "";
      child.stderr?.on("data", chunk => { stderr += String(chunk); });
      children.push({ child, stderr: () => stderr });
    }
    await Promise.all(readyPaths.map(waitForPath));
    await writeFile(join(controlRoot, "release"), "release", "utf8");
    const exits = await Promise.all(children.map(({ child, stderr }) => new Promise(resolve => {
      child.once("close", (code, signal) => resolve({ code, signal, stderr: stderr() }));
    })));
    assert.equal(exits.every(exit => exit.code === 0), true, JSON.stringify(exits));
    const restored = new GatewayUserDialogJournal(journalPath).recover();
    const requestIds = restored.map(dialog => dialog.request.requestId).sort();
    const actual = {
      childCount: names.length,
      childExitCodes: exits.map(exit => exit.code),
      retainedCount: requestIds.length,
      requestIds,
      lostRequestIds: names.filter(name => !requestIds.includes(name)),
    };
    assert.equal(actual.retainedCount < actual.childCount, true);
    console.log("A-M04-X11-user-dialog-journal-cross-process", JSON.stringify(actual));
  } finally {
    for (const { child } of children) {
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    }
    await Promise.all(children.map(({ child }) => new Promise(resolve => {
      if (child.exitCode !== null || child.signalCode !== null) return resolve();
      child.once("close", () => resolve());
    })));
    await rm(root, { recursive: true, force: true });
  }
}

async function gatewayReplayRecordAfterTerminal() {
  const events = [];
  const coordinator = new GatewayTurnEventCoordinator();
  coordinator.start("web:record-after-terminal", "run-terminal", event => events.push(event));
  coordinator.record("web:record-after-terminal", { type: "assistant_text_delta", text: "before" });
  coordinator.retainTerminal("web:record-after-terminal", "run-terminal");
  const emitAccepted = coordinator.emit("web:record-after-terminal", {
    type: "assistant_text_delta",
    text: "late-emit",
  });
  coordinator.record("web:record-after-terminal", {
    type: "assistant_text_delta",
    text: "late-record",
  });
  const snapshot = coordinator.snapshot({ sessionKey: "web:record-after-terminal" });
  const actual = {
    emitAccepted,
    liveEvents: events,
    terminal: snapshot.terminal === true,
    replayTexts: snapshot.events
      .filter(event => event.type === "assistant_text_delta")
      .map(event => event.text),
  };
  assert.equal(actual.emitAccepted, false);
  assert.deepEqual(actual.liveEvents, []);
  assert.equal(actual.terminal, true);
  assert.deepEqual(actual.replayTexts, ["before", "late-record"]);
  console.log("A-M04-X11-gateway-replay-record-after-terminal", JSON.stringify(actual));
  coordinator.dispose();
}

async function artifactPersistenceFailureStillPublishes() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-artifact-persist-failure-"));
  try {
    const result = {
      type: "success",
      sessionId: "artifact-persist-session",
      turnId: "artifact-persist-turn",
      stopReason: "completed",
      usage: {},
      permissionDenials: [],
      turns: 1,
      startedAt: "2026-10-18T00:00:00.000Z",
      completedAt: "2026-10-18T00:00:01.000Z",
    };
    class FailingArtifactWriter extends InMemoryTranscriptWriter {
      async recordFileArtifacts() {
        throw new Error("artifact transcript append failed");
      }
    }
    const writer = new FailingArtifactWriter();
    const loop = {
      async *run(input) {
        await writeFile(join(root, "report.txt"), "durable body\n", "utf8");
        yield {
          type: "tool_result",
          sessionId: input.turn.sessionId,
          turnId: input.turn.turnId,
          result: {
            type: "success",
            toolCallId: "artifact-write",
            toolName: "write",
            content: [{ type: "text", text: "wrote report.txt" }],
            startedAt: result.startedAt,
            completedAt: result.completedAt,
          },
        };
        yield { type: "turn_completed", sessionId: input.turn.sessionId, turnId: input.turn.turnId, result };
        return { result, messages: input.turn.messages };
      },
      snapshotFileState: () => ({}),
    };
    const runner = new TurnRunner(
      loop,
      writer,
      undefined,
      () => new Date(result.completedAt),
      undefined,
      { cwd: root, transcriptPath: "" },
    );
    const eventTypes = [];
    for await (const event of runner.run({
      sessionId: result.sessionId,
      turnId: result.turnId,
      messages: [],
      input: { type: "text", text: "write report" },
    })) {
      eventTypes.push(event.type);
    }
    const actual = {
      eventTypes,
      durableEntryTypes: writer.entries.map((entry) => entry.type),
      durableArtifactCount: writer.entries.filter((entry) => entry.type === "file_artifacts").length,
      completed: eventTypes.includes("turn_completed"),
      liveArtifact: eventTypes.includes("file_artifacts"),
    };
    assert.equal(actual.liveArtifact, true);
    assert.equal(actual.completed, true);
    assert.equal(actual.durableArtifactCount, 0);
    console.log("A-ARTIFACT-001 persistence-failure", JSON.stringify(actual));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function artifactLiveHistorySplit() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-artifact-live-history-"));
  const projectRoot = join(root, "project");
  const pilotHome = join(root, "home");
  await mkdir(projectRoot, { recursive: true });
  await mkdir(pilotHome, { recursive: true });
  const sessionId = "web:artifact-live-history";
  const turnId = "turn-artifact-live-history";
  const artifact = {
    id: "artifact-live-history",
    name: "report.txt",
    path: "report.txt",
    operation: "created",
    source: "workspace_diff",
    status: "complete",
    size: 13,
    sha256: digestText("durable body\n"),
    mimeType: "text/plain",
    createdAt: "2026-10-18T00:00:01.000Z",
  };
  try {
    const storage = createAgentProjectSessionStorage({
      projectRoot,
      pilotHome,
      sessionId,
      now: () => new Date("2026-10-18T00:00:01.000Z"),
    });
    await storage.transcript.recordAcceptedInput(sessionId, turnId, [{
      role: "user",
      content: [{ type: "text", text: "write report" }],
    }]);
    await storage.transcript.recordDurableMessage(sessionId, turnId, {
      role: "user",
      content: [{
        type: "tool_result",
        toolCallId: "artifact-write",
        content: [{ type: "text", text: "wrote report.txt" }],
        raw: { toolName: "write" },
      }],
    });
    await storage.transcript.recordTurnResult(sessionId, turnId, {
      type: "success",
      sessionId,
      turnId,
      stopReason: "completed",
      usage: {},
      permissionDenials: [],
      turns: 1,
      startedAt: "2026-10-18T00:00:00.000Z",
      completedAt: "2026-10-18T00:00:01.000Z",
    });
    const live = mapAgentEvent({
      type: "file_artifacts",
      sessionId,
      turnId,
      artifacts: [artifact],
    }, "run-artifact-live-history");
    const history = await readWebSessionMessages(
      { sessionKey: sessionId },
      { projectRoot, pilotHome, sessionCatalog: createNodeSessionCatalog() },
    );
    const actual = {
      liveTypes: live.map((event) => event.type),
      liveArtifactCount: live[0]?.type === "file_artifacts" ? live[0].artifacts.length : 0,
      historyArtifactCount: history.messages.filter((message) => message.kind === "file_artifacts").length,
      historyMessageKinds: history.messages.map((message) => message.kind),
    };
    assert.deepEqual(actual, {
      liveTypes: ["file_artifacts"],
      liveArtifactCount: 1,
      historyArtifactCount: 0,
      historyMessageKinds: ["text", "tool_result"],
    });
    console.log("A-ARTIFACT-001 live-history-split", JSON.stringify(actual));
    await storage.dispose();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function artifactFactoryShellGatewayMatrix() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-artifact-factory-"));
  const cases = [];
  try {
    for (const failure of ["none", "before-write", "after-write"]) {
      const projectRoot = join(root, failure);
      await mkdir(projectRoot);
      const sessionId = `web:artifact-factory-${failure}`;
      const storage = createAgentProjectSessionStorage({ projectRoot, pilotHome: root, sessionId });
      const originalArtifacts = storage.transcript.recordFileArtifacts.bind(storage.transcript);
      let artifactWrites = 0, modelCalls = 0;
      storage.transcript.recordFileArtifacts = async (...args) => {
        artifactWrites++;
        if (failure === "before-write") throw new Error("artifact factory save before-write");
        await originalArtifacts(...args);
        if (failure === "after-write") throw new CommitResultUnknownError({ receiptId: "artifact-factory-unknown",
          operationId: "artifact-factory-save", owner: "transcript", confirmation: "unknown", entries: [] });
      };
      const registry = new ToolRegistry();
      registry.register(createBashTool());
      const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => createAgentSessionWithStorage({
        sessionId, storage, transcript: storage.transcript, collectFileArtifacts: true,
        config: { agentLoop: { preset: "legacy" }, provider: "test", model: "test", cwd: projectRoot,
          isSubagent: true, permissionMode: "bypassPermissions", permissionContext: {
            mode: "bypassPermissions", cwd: projectRoot, additionalWorkingDirectories: [], canPrompt: false,
            bypassAvailable: true, rules: { allow: [], deny: [], ask: [] },
          } },
        dependencies: { router: {}, tools: { registry }, ports: { model: {
          async prepare({ request }) { return { request, provider: "test", model: "test" }; },
          async *stream() {
            assert.ok(++modelCalls <= 2);
            if (modelCalls === 1) {
              yield { type: "tool_call_end", toolCall: { id: "artifact-bash", name: "bash",
                input: { command: "printf '%s\\n' 'actual artifact report' >> report.txt", timeout: 5000 } } };
              yield { type: "message_end", finishReason: "tool_call" };
            } else {
              yield { type: "text_delta", text: "report done" };
              yield { type: "message_end", finishReason: "stop" };
            }
          },
        } } },
      }).handle });
      const gateway = new InProcessGateway(router, { runRegistry: new FileRunRegistry(join(root, `${failure}-registry.json`)),
        readSessionMessages: input => readWebSessionMessages(input, { projectRoot, pilotHome: root,
          sessionCatalog: createNodeSessionCatalog() }),
      });
      let server, client, reader;
      try {
        server = await startGatewayServer({ gateway, host: "127.0.0.1", port: 0, token: "artifact-factory-token" });
        client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "sdk" });
        await client.connect();
        const remote = new RemoteGateway(client);
        const input = { sessionKey: sessionId, projectKey: projectRoot, runId: "artifact-factory-run", channelKey: "test",
          message: "write the report", timeoutMs: 20_000 };
        const live = [];
        for await (const event of remote.submitTurn(input)) live.push(event);
        const history = await remote.readSessionMessages(input);
        const replay = [];
        for await (const event of remote.submitTurn(input)) replay.push(event);
        assert.deepEqual(replay, (await remote.runEvents(input)).events.map(item => item.event));
        reader = createAgentProjectSessionStorage({ projectRoot, pilotHome: root, sessionId });
        const restored = await reader.restore();
        const liveArtifacts = live.filter(event => event.type === "file_artifacts").flatMap(event => event.artifacts);
        const durableArtifacts = restored.entries.filter(entry => entry.type === "file_artifacts").flatMap(entry => entry.artifacts);
        const actual = { failure, modelCalls, artifactWrites,
          fileBody: await readFile(join(projectRoot, "report.txt"), "utf8"),
          liveArtifacts: liveArtifacts.map(item => ({ path: item.path, source: item.source, status: item.status, size: item.size })),
          replayArtifactCount: replay.filter(event => event.type === "file_artifacts").flatMap(event => event.artifacts).length,
          durableArtifactCount: durableArtifacts.length,
          historyArtifacts: history.messages.filter(message => message.kind === "file_artifacts").flatMap(message => message.artifacts)
            .map(item => ({ path: item.path, source: item.source, status: item.status, size: item.size })),
          hostResults: restored.entries.filter(entry => entry.type === "turn_result").map(entry => entry.result.type),
          registryState: (await remote.runGet(input)).state,
          liveUnknown: live.some(event => event.type === "error" && event.code === "result_unknown"),
          liveCompleted: live.some(event => event.type === "turn_completed" && event.finishReason === "completed"),
          diagnostics: restored.diagnostics,
        };
        assert.equal(modelCalls, 2);
        assert.equal(artifactWrites, 1);
        assert.equal(actual.fileBody, "actual artifact report\n");
        assert.deepEqual(actual.liveArtifacts, [{ path: "report.txt", source: "workspace_diff", status: "complete", size: 23 }]);
        assert.equal(actual.replayArtifactCount, 1);
        assert.equal(actual.durableArtifactCount, failure === "before-write" ? 0 : 1);
        assert.equal(actual.historyArtifacts.length, failure === "before-write" ? 0 : 1);
        assert.deepEqual(actual.historyArtifacts, failure === "before-write" ? [] : actual.liveArtifacts);
        assert.ok(live.findIndex(event => event.type === "file_artifacts") < live.findIndex(event => event.type === "turn_completed"));
        assert.ok(replay.findIndex(event => event.type === "file_artifacts") < replay.findIndex(event => event.type === "turn_completed"));
        if (failure !== "before-write") {
          assert.ok(restored.entries.findIndex(entry => entry.type === "file_artifacts")
            < restored.entries.findIndex(entry => entry.type === "turn_result"));
        }
        assert.deepEqual(await remote.runReattach(input), await remote.runGet(input));
        assert.deepEqual(actual.hostResults, ["success"]);
        assert.equal(actual.registryState, "completed");
        assert.equal(actual.liveUnknown, false);
        assert.equal(actual.liveCompleted, true);
        assert.deepEqual(actual.diagnostics, []);
        cases.push(actual);
      } finally {
        client?.close();
        await server?.close();
        gateway.dispose();
        await router.shutdown();
        await reader?.dispose();
        await storage.dispose();
      }
    }
    console.log("A-ARTIFACT-001 factory-shell-gateway-matrix", JSON.stringify(cases));
  } finally { await rm(root, { recursive: true, force: true }); }
}

async function artifactNativePersistenceFailureStillPublishes() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-artifact-native-failure-"));
  const sessionId = "artifact-native-session";
  const turnId = "artifact-native-turn";
  const result = {
    type: "success",
    sessionId,
    turnId,
    stopReason: "completed",
    usage: {},
    permissionDenials: [],
    turns: 1,
    startedAt: "2026-10-18T00:00:00.000Z",
    completedAt: "2026-10-18T00:00:01.000Z",
  };
  try {
    const storage = createAgentProjectSessionStorage({
      projectRoot: root,
      pilotHome: root,
      sessionId,
      now: () => new Date(result.completedAt),
    });
    storage.transcript.recordFileArtifacts = async () => {
      throw new Error("native artifact transcript append failed");
    };
    const loop = {
      async *run(input) {
        await writeFile(join(root, "report.txt"), "native durable body\n", "utf8");
        yield {
          type: "tool_result",
          sessionId: input.turn.sessionId,
          turnId: input.turn.turnId,
          result: {
            type: "success",
            toolCallId: "artifact-native-write",
            toolName: "write",
            content: [{ type: "text", text: "wrote report.txt" }],
            startedAt: result.startedAt,
            completedAt: result.completedAt,
          },
        };
        yield { type: "turn_completed", sessionId: input.turn.sessionId, turnId: input.turn.turnId, result };
        return { result, messages: input.turn.messages };
      },
      snapshotFileState: () => ({}),
    };
    const runner = new TurnRunner(
      loop,
      storage.transcript,
      undefined,
      () => new Date(result.completedAt),
      undefined,
      { cwd: root, transcriptPath: storage.transcriptPath },
    );
    const eventTypes = [];
    for await (const event of runner.run({
      sessionId,
      turnId,
      messages: [],
      input: { type: "text", text: "write report" },
    })) eventTypes.push(event.type);
    await storage.dispose();
    const resumedStorage = createAgentProjectSessionStorage({
      projectRoot: root,
      pilotHome: root,
      sessionId,
      now: () => new Date(result.completedAt),
    });
    const restored = await resumedStorage.restore();
    const actual = {
      eventTypes,
      liveArtifact: eventTypes.includes("file_artifacts"),
      durableTypes: restored.entries.map(entry => entry.type),
      durableArtifactCount: restored.entries.filter(entry => entry.type === "file_artifacts").length,
      completed: eventTypes.includes("turn_completed"),
      diagnostics: restored.diagnostics,
    };
    assert.equal(actual.liveArtifact, true);
    assert.equal(actual.completed, true);
    assert.equal(actual.durableArtifactCount, 0);
    assert.deepEqual(actual.diagnostics, []);
    console.log("A-ARTIFACT-001 native-persistence-failure", JSON.stringify(actual));
    await resumedStorage.dispose();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function gatewayRegistryAppendFailureReattachGap() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-gateway-registry-gap-"));
  let executions = 0;
  const durableRegistry = new FileRunRegistry(join(root, "registry.json"));
  const registry = {
    accept: (input) => durableRegistry.accept(input),
    async append() {
      throw new Error("registry append unavailable");
    },
    get: (input) => durableRegistry.get(input),
    events: (input) => durableRegistry.events(input),
    markOrphansInterrupted: () => durableRegistry.markOrphansInterrupted(),
  };
  const session = {
    async *submit(_input, options = {}) {
      executions++;
      const turnId = options.turnId ?? "gateway-append-failure";
      yield { type: "input_accepted", sessionId: "session-gateway-append-failure", turnId, messages: [] };
      yield { type: "turn_completed", sessionId: "session-gateway-append-failure", turnId, result: {
        type: "success", sessionId: "session-gateway-append-failure", turnId,
        stopReason: "completed", usage: {}, permissionDenials: [], turns: 1,
        startedAt: "2026-10-18T00:00:00.000Z", completedAt: "2026-10-18T00:00:01.000Z",
      } };
    },
    abort() {},
  };
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => session });
  const gateway = new InProcessGateway(router, { runRegistry: registry });
  const input = {
    sessionKey: "session-gateway-append-failure",
    channelKey: "test",
    projectKey: root,
    message: "persist this",
    runId: "run-gateway-append-failure",
  };
  try {
    const first = [];
    for await (const event of gateway.submitTurn(input)) first.push(event);
    const second = [];
    for await (const event of gateway.submitTurn(input)) second.push(event);
    const actual = {
      executions,
      firstTypes: first.map((event) => event.type),
      firstUnknowns: first.filter((event) => event.type === "error" && event.code === "result_unknown").length,
      secondTypes: second.map((event) => event.type),
      secondLength: second.length,
    };
    assert.equal(actual.executions, 1);
    assert.equal(actual.firstUnknowns, 1);
    assert.equal(actual.secondLength, 0);
    const liveRecord = await gateway.runGet({
      projectKey: root,
      sessionKey: input.sessionKey,
      runId: input.runId,
    });
    const liveEvents = await gateway.runEvents({
      projectKey: root,
      sessionKey: input.sessionKey,
      runId: input.runId,
    });
    assert.equal(liveRecord?.state, "accepted");
    assert.equal(liveRecord?.lastSeq, 0);
    assert.deepEqual(liveEvents, { events: [] });
    actual.liveGetState = liveRecord?.state;
    actual.liveGetLastSeq = liveRecord?.lastSeq;
    actual.liveEventsLength = liveEvents.events.length;
    const persisted = await durableRegistry.get({
      projectKey: root,
      sessionKey: input.sessionKey,
      runId: input.runId,
    });
    assert.equal(persisted?.state, "accepted");
    assert.equal(persisted?.lastSeq, 0);
    actual.persistedState = persisted?.state;
    actual.persistedLastSeq = persisted?.lastSeq;
    const snapshot = JSON.parse(await readFile(join(root, "registry.json"), "utf8"));
    snapshot.records[0].ownerPid = 999999999;
    await writeFile(join(root, "registry.json"), JSON.stringify(snapshot), "utf8");
    const restartedRegistry = new FileRunRegistry(join(root, "registry.json"));
    const restartedRecord = await restartedRegistry.get({
      projectKey: root,
      sessionKey: input.sessionKey,
      runId: input.runId,
    });
    const restartedEvents = await restartedRegistry.events({
      projectKey: root,
      sessionKey: input.sessionKey,
      runId: input.runId,
    });
    assert.equal(restartedRecord?.state, "interrupted");
    assert.equal(restartedRecord?.lastSeq, 0);
    assert.deepEqual(restartedEvents, []);
    actual.restartedState = restartedRecord?.state;
    actual.restartedLastSeq = restartedRecord?.lastSeq;
    actual.restartedEventsLength = restartedEvents.length;
    const retryRouter = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => session });
    const retryGateway = new InProcessGateway(retryRouter, { runRegistry: restartedRegistry });
    const retry = [];
    for await (const event of retryGateway.submitTurn(input)) retry.push(event);
    assert.equal(retry.length, 0);
    assert.equal(executions, 1);
    actual.restartedRetryLength = retry.length;
    actual.executionsAfterRestartRetry = executions;
    retryGateway.dispose();
    await retryRouter.shutdown();
    console.log("A-GATEWAY-001 registry-append-failure-reattach", JSON.stringify(actual));
  } finally {
    gateway.dispose();
    await router.shutdown();
    await rm(root, { recursive: true, force: true });
  }
}

async function gatewayTerminalRegistryAcknowledgementMatrix() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-gateway-terminal-ack-"));
  const cases = [];
  try {
    for (const failure of ["before-write", "after-write"]) {
      const sessionId = `web:terminal-${failure}`;
      const input = {
        sessionKey: sessionId, channelKey: "test", projectKey: root,
        message: "persist the host result", runId: `terminal-${failure}`,
      };
      const durableRegistry = new FileRunRegistry(join(root, `${failure}.registry.json`));
      let terminalAttempts = 0, executions = 0, handle, faultEnabled = true;
      const registry = {
        accept: request => durableRegistry.accept(request),
        async append(request) {
          if (request.event.type === "turn_completed") {
            terminalAttempts++;
            if (faultEnabled) {
              if (failure === "after-write") await durableRegistry.append(request);
              throw new Error(`terminal registry ${failure}`);
            }
          }
          return durableRegistry.append(request);
        },
        get: request => durableRegistry.get(request),
        events: request => durableRegistry.events(request),
        markOrphansInterrupted: () => durableRegistry.markOrphansInterrupted(),
      };
      const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
      const router = new SessionRouter({
        idleSweepIntervalMs: 0,
        createSession: () => {
          ({ handle } = createAgentSessionWithStorage({
            sessionId,
            config: {
              provider: "test", model: "test", cwd: root, isSubagent: true, permissionMode: "default",
              permissionContext: {
                mode: "default", cwd: root, additionalWorkingDirectories: [], canPrompt: false,
                bypassAvailable: false, rules: { allow: [], deny: [], ask: [] },
              },
            },
            dependencies: { router: {}, tools: { registry: { list: () => [] } } },
            storage, transcript: storage.transcript, collectFileArtifacts: false,
            __agentLoopFactory: () => ({
              snapshotFileState: () => ({}),
              async *run(request) {
                executions++;
                const message = { role: "assistant", content: [{ type: "text", text: "host committed" }] };
                await request.host.persistence.commitMessage(message, `host-message-${failure}`);
                yield { type: "assistant_message", sessionId, turnId: request.turn.turnId, message };
                return {
                  result: {
                    type: "success", sessionId, turnId: request.turn.turnId, stopReason: "completed",
                    usage: {}, permissionDenials: [], turns: 1,
                    startedAt: "2026-10-18T00:00:00.000Z", completedAt: "2026-10-18T00:00:01.000Z",
                  },
                  messages: [...request.turn.messages, message],
                };
              },
            }),
          }));
          return handle;
        },
      });
      const gateway = new InProcessGateway(router, { runRegistry: registry });
      let server, client, reader;
      try {
        server = await startGatewayServer({ gateway, host: "127.0.0.1", port: 0, token: "a-terminal-ack-token" });
        client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "sdk" });
        await client.connect();
        const remote = new RemoteGateway(client);
        const live = [];
        for await (const event of remote.submitTurn(input)) live.push(event);
        assert.equal(live.filter(event => event.type === "error" && event.code === "result_unknown").length, 1);
        assert.equal(live.some(event => event.type === "turn_completed"), false);
        assert.equal(terminalAttempts, 1);
        const record = await remote.runGet(input);
        const entries = await remote.runEvents(input);
        assert.deepEqual(await remote.runReattach(input), record);
        assert.equal(record.state, failure === "after-write" ? "completed" : "running");
        assert.equal(record.result?.type, failure === "after-write" ? "turn_completed" : undefined);
        assert.equal(entries.events.some(entry => entry.event.code === "result_unknown"), false);
        assert.deepEqual(live.filter(event => event.code !== "result_unknown"),
          entries.events.map(entry => entry.event).filter(event => event.type !== "turn_completed"));
        faultEnabled = false;
        const replay = [];
        for await (const event of remote.submitTurn(input)) replay.push(event);
        assert.deepEqual(replay, entries.events.map(entry => entry.event));
        assert.equal(executions, 1);
        assert.equal(terminalAttempts, 1);
        await handle.whenIdle();
        reader = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
        const restored = await reader.restore();
        const hostResults = restored.entries.filter(entry => entry.type === "turn_result");
        assert.equal(hostResults.length, 1);
        assert.equal(hostResults[0].result.type, "success");
        assert.deepEqual(restored.diagnostics, []);
        const freshRegistry = new FileRunRegistry(join(root, `${failure}.registry.json`));
        assert.equal((await freshRegistry.get(input))?.state, record.state);
        cases.push({
          failure, executions, terminalAttempts, liveTypes: live.map(event => event.type),
          liveUnknownCount: live.filter(event => event.code === "result_unknown").length,
          registryState: record.state, hasRegistryResult: record.result !== undefined,
          durableTypes: entries.events.map(entry => entry.event.type),
          duplicateTypes: replay.map(event => event.type),
          nativeHostResult: hostResults[0].result.type,
          nativeHostResultCount: hostResults.length,
          freshRegistryState: (await freshRegistry.get(input))?.state,
          faultDisabledBeforeRetry: !faultEnabled,
        });
      } finally {
        client?.close();
        await server?.close();
        gateway.dispose();
        await router.shutdown();
        await storage.dispose();
        await reader?.dispose();
      }
    }
    console.log("A-GATEWAY-001 terminal-registry-acknowledgement-matrix", JSON.stringify(cases));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function gatewayRegistryWsReadRestartProjection() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-gateway-ws-registry-gap-"));
  const registryPath = join(root, "registry.json");
  const input = {
    projectKey: root,
    sessionKey: "session-gateway-ws-gap",
    runId: "run-gateway-ws-gap",
    requestMaterial: "persist this",
  };
  const firstRegistry = new FileRunRegistry(registryPath);
  await firstRegistry.accept(input);
  const firstGateway = {
    describeServer: async () => ({ mode: "in_process", capabilities: ["run_get", "run_events", "run_reattach"] }),
    runGet: (request) => firstRegistry.get(request),
    runEvents: async (request) => {
      const record = await firstRegistry.get(request);
      if (!record) throw Object.assign(new Error("run not found"), { code: "RUN_NOT_FOUND" });
      const events = await firstRegistry.events(request);
      return { events: events.map((entry) => entry.event), ...(events.length > 0 ? { nextSeq: events.at(-1).seq } : {}) };
    },
    runReattach: (request) => firstRegistry.get(request),
  };
  const firstServer = await startGatewayServer({ gateway: firstGateway, host: "127.0.0.1", port: 0, token: "a-gateway-ws-token" });
  const firstClient = new GatewayWsClient({ url: firstServer.wsUrl, token: firstServer.token, clientName: "sdk" });
  await firstClient.connect();
  const firstRemote = new RemoteGateway(firstClient);
  const firstRecord = await firstRemote.runGet(input);
  const firstEvents = await firstRemote.runEvents(input);
  const firstReattach = await firstRemote.runReattach(input);
  firstClient.close();
  await firstServer.close();
  assert.equal(firstRecord?.state, "accepted");
  assert.equal(firstRecord?.lastSeq, 0);
  assert.deepEqual(firstEvents, { events: [] });
  assert.equal(firstReattach?.state, "accepted");

  const snapshot = JSON.parse(await readFile(registryPath, "utf8"));
  snapshot.records[0].ownerPid = 999999999;
  await writeFile(registryPath, JSON.stringify(snapshot), "utf8");
  const restartedRegistry = new FileRunRegistry(registryPath);
  const restartedGateway = {
    describeServer: async () => ({ mode: "in_process", capabilities: ["run_get", "run_events", "run_reattach"] }),
    runGet: (request) => restartedRegistry.get(request),
    runEvents: async (request) => {
      const record = await restartedRegistry.get(request);
      if (!record) throw Object.assign(new Error("run not found"), { code: "RUN_NOT_FOUND" });
      const events = await restartedRegistry.events(request);
      return { events: events.map((entry) => entry.event), ...(events.length > 0 ? { nextSeq: events.at(-1).seq } : {}) };
    },
    runReattach: (request) => restartedRegistry.get(request),
  };
  const secondServer = await startGatewayServer({ gateway: restartedGateway, host: "127.0.0.1", port: 0, token: "a-gateway-ws-token" });
  const secondClient = new GatewayWsClient({ url: secondServer.wsUrl, token: secondServer.token, clientName: "sdk" });
  try {
    await secondClient.connect();
    const secondRemote = new RemoteGateway(secondClient);
    const secondRecord = await secondRemote.runGet(input);
    const secondEvents = await secondRemote.runEvents(input);
    const secondReattach = await secondRemote.runReattach(input);
    const actual = {
      firstState: firstRecord?.state,
      firstLastSeq: firstRecord?.lastSeq,
      firstEvents: firstEvents.events.length,
      firstReattachState: firstReattach?.state,
      restartedState: secondRecord?.state,
      restartedLastSeq: secondRecord?.lastSeq,
      restartedEvents: secondEvents.events.length,
      restartedReattachState: secondReattach?.state,
    };
    assert.deepEqual(actual, {
      firstState: "accepted",
      firstLastSeq: 0,
      firstEvents: 0,
      firstReattachState: "accepted",
      restartedState: "interrupted",
      restartedLastSeq: 0,
      restartedEvents: 0,
      restartedReattachState: "interrupted",
    });
    console.log("A-GATEWAY-001 ws-read-restart", JSON.stringify(actual));
  } finally {
    secondClient.close();
    await secondServer.close();
    await rm(root, { recursive: true, force: true });
  }
}

async function recorderPartialToolResultBatch() {
  let toolResultWrites = 0;
  class FailSecondToolResultWriter extends InMemoryTranscriptWriter {
    async recordSessionEvent(sessionId, turnId, event) {
      if (event.type === "tool_result") {
        toolResultWrites++;
        if (toolResultWrites === 2) throw new Error("second tool_result persistence failed");
      }
      return super.recordSessionEvent(sessionId, turnId, event);
    }
  }
  const writer = new FailSecondToolResultWriter();
  const recorder = new AgentSessionEventRecorder(writer);
  const sessionId = "session-recorder";
  const turnId = "turn-recorder";
  const request = {
    provider: "provider-a",
    model: "model-a",
    messages: [{ role: "user", content: [{ type: "text", text: "hello" }] }],
    tools: [],
  };
  const calls = [
    { id: "call-1", name: "lookup", input: {} },
    { id: "call-2", name: "lookup", input: {} },
  ];
  const result = (toolCallId) => ({
    type: "success",
    toolCallId,
    toolName: "lookup",
    content: [{ type: "text", text: `result-${toolCallId}` }],
    startedAt: "2026-10-18T00:00:00.000Z",
    completedAt: "2026-10-18T00:00:01.000Z",
  });
  await recorder.startTurn(sessionId, turnId);
  await recorder.recordModelRequest(sessionId, turnId, { request, provider: request.provider, model: request.model });
  await recorder.recordToolCalls(sessionId, turnId, calls);
  await assert.rejects(
    () => recorder.recordToolResults(sessionId, turnId, [result("call-1"), result("call-2")]),
    /second tool_result persistence failed/,
  );
  assert.doesNotThrow(() => validateSessionDomainLog(writer.entries));
  let retryError;
  try {
    await recorder.recordToolResults(sessionId, turnId, [result("call-1"), result("call-2")]);
  } catch (error) {
    retryError = { code: error?.code, message: error?.message };
  }
  const actual = {
    entries: writer.entries.map(entry => entry.type === "tool_result" ? `${entry.type}:${entry.result.toolCallId}` : entry.type),
    toolResultWrites,
    retryError,
  };
  assert.deepEqual(actual, {
    entries: ["turn_started", "step_started", "model_request", "tool_call", "tool_call", "tool_result:call-1"],
    toolResultWrites: 3,
    retryError: { code: "tool_result_without_call", message: "Tool result call-1 has no open call in step 1." },
  });
  console.log("A-RECORDER-001 partial-tool-batch", JSON.stringify(actual));
}

async function recorderNativeJsonlPartialToolResultBatch() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-recorder-jsonl-"));
  const sessionId = "session-recorder-jsonl";
  const turnId = "turn-recorder-jsonl";
  const request = {
    provider: "provider-a",
    model: "model-a",
    messages: [{ role: "user", content: [{ type: "text", text: "hello" }] }],
    tools: [],
  };
  const calls = [
    { id: "call-1", name: "lookup", input: {} },
    { id: "call-2", name: "lookup", input: {} },
  ];
  const result = toolCallId => ({
    type: "success",
    toolCallId,
    toolName: "lookup",
    content: [{ type: "text", text: `result-${toolCallId}` }],
    startedAt: "2026-10-18T00:00:00.000Z",
    completedAt: "2026-10-18T00:00:01.000Z",
  });
  try {
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    const originalRecord = storage.transcript.recordSessionEvent.bind(storage.transcript);
    let writes = 0;
    storage.transcript.recordSessionEvent = async (recordSessionId, recordTurnId, event) => {
      if (event.type === "tool_result") {
        writes++;
        if (writes === 2) throw new Error("second native tool_result persistence failed");
      }
      return originalRecord(recordSessionId, recordTurnId, event);
    };
    const recorder = new AgentSessionEventRecorder(storage.transcript);
    await recorder.startTurn(sessionId, turnId);
    await recorder.recordModelRequest(sessionId, turnId, { request, provider: request.provider, model: request.model });
    await recorder.recordToolCalls(sessionId, turnId, calls);
    let firstError;
    try {
      await recorder.recordToolResults(sessionId, turnId, [result("call-1"), result("call-2")]);
    } catch (error) {
      firstError = error?.message;
    }
    await storage.dispose();
    const resumedStorage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    const restored = await resumedStorage.restore();
    const resumedRecorder = new AgentSessionEventRecorder(resumedStorage.transcript, { restoredEntries: restored.entries });
    let retryError;
    try {
      await resumedRecorder.recordToolResults(sessionId, turnId, [result("call-1"), result("call-2")]);
    } catch (error) {
      retryError = { code: error?.code, message: error?.message };
    }
    const actual = {
      writes,
      firstError,
      restoredTypes: restored.entries.map(entry => entry.type),
      restoredToolResults: restored.entries
        .filter(entry => entry.type === "tool_result")
        .map(entry => entry.result.toolCallId),
      retryError,
    };
    console.log("A-RECORDER-001 native-jsonl-partial-tool-batch", JSON.stringify(actual));
    await resumedStorage.dispose();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function recorderNativeShellSideEffectMatrix() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-recorder-shell-"));
  const cases = [];
  try {
    for (const failure of ["before-write", "after-write"]) {
      const projectRoot = join(root, failure);
      await mkdir(projectRoot);
      const sessionId = `shell-${failure}`, turnId = "shell-turn";
      const storage = createAgentProjectSessionStorage({ projectRoot, pilotHome: root, sessionId });
      let reader;
      try {
        const originalRecord = storage.transcript.recordSessionEvent.bind(storage.transcript);
        let writes = 0, faultEnabled = true, delegateExecutions = 0, actualResults, completedCallbacks = 0;
        let durableCallsBeforeExecution;
        storage.transcript.recordSessionEvent = async (sid, tid, event) => {
          if (event.type === "tool_result") {
            writes++;
            if (writes === 2 && faultEnabled) {
              if (failure === "after-write") {
                await originalRecord(sid, tid, event);
                throw new CommitResultUnknownError({
                  receiptId: "shell-result-unknown", operationId: "shell-call-2-result", owner: "transcript",
                  confirmation: "unknown", entries: [],
                });
              }
              throw new Error(`second shell result ${failure}`);
            }
          }
          return originalRecord(sid, tid, event);
        };
        const recorder = new AgentSessionEventRecorder(storage.transcript);
        await recorder.startTurn(sessionId, turnId);
        const request = { provider: "test", model: "test", messages: [], tools: [] };
        await recorder.recordModelRequest(sessionId, turnId, { request, provider: "test", model: "test" });
        const registry = new ToolRegistry();
        registry.register(createBashTool());
        const scheduler = new ConcurrentToolScheduler(new ToolRuntime(registry, new PermissionRuntime()), registry);
        const port = createDurableToolPort({
          list: () => registry.list(),
          async executeAll(calls, context) {
            const beforeExecution = await readTranscript(storage.transcriptPath);
            durableCallsBeforeExecution = beforeExecution.entries.filter(entry => entry.type === "tool_call").map(entry => entry.call.id);
            assert.deepEqual(durableCallsBeforeExecution, calls.map(call => call.id));
            delegateExecutions++;
            actualResults = await scheduler.executeAll(calls, context);
            return actualResults;
          },
        }, recorder);
        const calls = [1, 2].map(index => ({
          id: `shell-call-${index}`, name: "bash",
          input: { command: `printf '%s\\n' 'shell-call-${index}' >> effects.log`, timeout: 5000 },
        }));
        const context = {
          sessionId, turnId, cwd: projectRoot, permissionMode: "bypassPermissions",
          permissionContext: {
            mode: "bypassPermissions", cwd: projectRoot, additionalWorkingDirectories: [],
            canPrompt: false, bypassAvailable: true, rules: { allow: [], deny: [], ask: [] },
          },
          now: () => new Date(),
        };
        let firstError, firstErrorCode;
        const toolExecution = new ToolExecution(port, () => new Date());
        const iterator = toolExecution.executeToolsWithEventPump(calls, context,
          { sessionId, turnId, runId: turnId }, () => { completedCallbacks++; });
        try { while (!(await iterator.next()).done) {} }
        catch (error) { firstError = error.message; firstErrorCode = error.code; }
        assert.equal(firstError, failure === "before-write" ? "second shell result before-write"
          : "Commit shell-call-2-result is unknown or unconfirmed");
        assert.equal(firstErrorCode, failure === "after-write" ? "AGENT_LOOP_RESULT_UNKNOWN" : undefined);
        assert.equal(completedCallbacks, 0);
        assert.deepEqual(actualResults.map(result => result.type), ["success", "success"]);
        const effectsBeforeRecovery = await readFile(join(projectRoot, "effects.log"), "utf8");
        assert.equal(effectsBeforeRecovery, "shell-call-1\nshell-call-2\n");

        reader = createAgentProjectSessionStorage({ projectRoot, pilotHome: root, sessionId });
        const restored = await reader.restore();
        assert.deepEqual(restored.diagnostics, []);
        const savedResults = restored.entries.filter(entry => entry.type === "tool_result").map(entry => entry.result.toolCallId);
        assert.deepEqual(savedResults, failure === "before-write" ? ["shell-call-1"] : ["shell-call-1", "shell-call-2"]);
        const resumedRecorder = new AgentSessionEventRecorder(reader.transcript, { restoredEntries: restored.entries });
        let reopenedSuffixError;
        try { await resumedRecorder.recordToolResults(sessionId, turnId, actualResults.slice(1)); }
        catch (error) { reopenedSuffixError = error.message; }
        assert.match(reopenedSuffixError, /has not started/);
        await reader.dispose();
        reader = undefined;

        faultEnabled = false;
        let liveSuffixError;
        try { await recorder.recordToolResults(sessionId, turnId, actualResults.slice(1)); }
        catch (error) { liveSuffixError = { code: error.code, message: error.message }; }
        if (failure === "before-write") assert.equal(liveSuffixError, undefined);
        else assert.match(liveSuffixError.message, /has no open call/);
        const finalLog = await readTranscript(storage.transcriptPath);
        assert.deepEqual(finalLog.diagnostics, []);
        assert.deepEqual(finalLog.entries.filter(entry => entry.type === "tool_result").map(entry => entry.result.toolCallId),
          ["shell-call-1", "shell-call-2"]);
        assert.equal(await readFile(join(projectRoot, "effects.log"), "utf8"), effectsBeforeRecovery);
        assert.equal(delegateExecutions, 1);
        const stepCompleted = finalLog.entries.filter(entry => entry.type === "step_completed").length;
        assert.equal(stepCompleted, failure === "before-write" ? 1 : 0);
        cases.push({
          failure, delegateExecutions, completedCallbacks, durableCallsBeforeExecution,
          firstErrorCode: firstErrorCode ?? null,
          actualResultTypes: actualResults.map(result => result.type),
          effects: effectsBeforeRecovery.trim().split("\n"), savedResultsBeforeRecovery: savedResults,
          reopenedSuffixError, liveSuffixErrorCode: liveSuffixError?.code ?? null,
          liveSuffixError: liveSuffixError?.message ?? null, finalStepCompleted: stepCompleted,
          finalResultCount: finalLog.entries.filter(entry => entry.type === "tool_result").length,
          diagnostics: finalLog.diagnostics,
        });
      } finally {
        await reader?.dispose();
        await storage.dispose();
      }
    }
    console.log("A-RECORDER-001 native-shell-side-effect-matrix", JSON.stringify(cases));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function recorderFullLoopShellFailureMatrix() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-full-loop-shell-"));
  const cases = [];
  try {
    for (const failure of ["none", "before-write", "after-write", "after-write-tool-unknown"]) {
      const projectRoot = join(root, failure);
      await mkdir(projectRoot);
      const sessionId = `full-loop-${failure}`, turnId = "full-loop-turn";
      const storage = createAgentProjectSessionStorage({ projectRoot, pilotHome: root, sessionId });
      let reader;
      try {
        const originalRecord = storage.transcript.recordSessionEvent.bind(storage.transcript);
        let resultWrites = 0, executions = 0, modelAttempts = 0;
        storage.transcript.recordSessionEvent = async (sid, tid, event) => {
          if (event.type === "tool_result" && ++resultWrites === 2 && failure !== "none") {
            if (failure !== "before-write") {
              await originalRecord(sid, tid, event);
              if (failure === "after-write-tool-unknown") {
                throw Object.assign(new Error("full-loop tool result unknown"), { code: "RESULT_UNKNOWN" });
              }
              throw new CommitResultUnknownError({ receiptId: "full-loop-unknown", operationId: "full-loop-result-2",
                owner: "transcript", confirmation: "unknown", entries: [] });
            }
            throw new Error("full-loop second result before-write");
          }
          return originalRecord(sid, tid, event);
        };
        const recorder = new AgentSessionEventRecorder(storage.transcript);
        const registry = new ToolRegistry();
        registry.register(createBashTool());
        const scheduler = new ConcurrentToolScheduler(new ToolRuntime(registry, new PermissionRuntime()), registry);
        const calls = [1, 2].map(index => ({ id: `full-call-${index}`, name: "bash",
          input: { command: `printf '%s\\n' 'full-call-${index}' >> effects.log`, timeout: 5000 } }));
        const modelRequests = [];
        const model = createDurableModelInvokerPort({
          async prepare({ request }) { return { request, provider: "test", model: "test" }; },
          async *stream({ prepared }) {
            modelAttempts++;
            modelRequests.push(structuredClone(prepared.request));
            assert.ok(modelAttempts <= 2, "Full-loop recovery must stay bounded");
            if (modelAttempts === 1) {
              for (const toolCall of calls) yield { type: "tool_call_end", toolCall };
              yield { type: "message_end", finishReason: "tool_call" };
            } else {
              yield { type: "text_delta", text: "done" };
              yield { type: "message_end", finishReason: "stop" };
            }
          },
        }, recorder);
        const tools = createDurableToolPort({ list: () => registry.list(), async executeAll(batch, context) {
          executions++;
          return scheduler.executeAll(batch, context);
        } }, recorder);
        const config = {
          agentLoop: { preset: "legacy" }, provider: "test", model: "test", cwd: projectRoot,
          permissionMode: "bypassPermissions", permissionContext: {
            mode: "bypassPermissions", cwd: projectRoot, additionalWorkingDirectories: [],
            canPrompt: false, bypassAvailable: true, rules: { allow: [], deny: [], ask: [] },
          },
        };
        const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, {
          ports: { model, toolExecution: tools },
        }));
        const closePairEvents = [];
        loop.subscribeUnitEvents(event => {
          if (event.unitId === "loop.commit.close-pairs") closePairEvents.push(event.type);
        });
        const runner = new TurnRunner(loop, storage.transcript, undefined, undefined, undefined,
          { cwd: projectRoot, transcriptPath: storage.transcriptPath, collectFileArtifacts: false },
          { eventRecorder: recorder, autoGenerateSessionTitle: false });
        const events = [];
        let submitError;
        try {
          for await (const event of runner.run({ sessionId, turnId, messages: [],
            input: { type: "text", text: "append both markers once" } })) events.push(event);
        } catch (error) { submitError = { code: error.code, message: error.message }; }
        const effects = (await readFile(join(projectRoot, "effects.log"), "utf8")).trim().split("\n");
        assert.deepEqual(effects, ["full-call-1", "full-call-2"]);
        assert.equal(executions, 1);
        await storage.dispose();
        reader = createAgentProjectSessionStorage({ projectRoot, pilotHome: root, sessionId });
        const restored = await reader.restore();
        const visibleResults = restored.entries.filter(entry => entry.type === "tool_result_message" || entry.type === "durable_message")
          .flatMap(entry => entry.message.content).filter(block => block.type === "tool_result")
          .map(block => ({ toolCallId: block.toolCallId, isError: block.isError,
            hasInjectedFailure: JSON.stringify(block.content).includes(failure === "before-write"
              ? "full-loop second result before-write" : "Commit full-loop-result-2 is unknown or unconfirmed") }));
        const executionResults = restored.entries.filter(entry => entry.type === "tool_result")
          .map(entry => ({ toolCallId: entry.result.toolCallId, type: entry.result.type }));
        const steps = restored.entries.filter(entry => entry.type === "step_completed").map(entry => entry.outcome);
        const hostResults = restored.entries.filter(entry => entry.type === "turn_result")
          .map(entry => ({ type: entry.result.type, stopReason: entry.result.stopReason }));
        const modelVisibleAtSecondRequest = (modelRequests[1]?.messages ?? []).flatMap(message => message.content)
          .filter(block => block.type === "tool_result").map(block => ({ toolCallId: block.toolCallId, isError: block.isError }));
        assert.equal(resultWrites, 2);
        assert.deepEqual(closePairEvents, ["skipped"]);
        assert.deepEqual(restored.diagnostics, []);
        assert.deepEqual(executionResults, (failure === "before-write" ? [1] : [1, 2])
          .map(index => ({ toolCallId: `full-call-${index}`, type: "success" })));
        if (failure === "after-write-tool-unknown") {
          assert.equal(submitError?.code, "RESULT_UNKNOWN");
          assert.equal(modelAttempts, 1);
          assert.deepEqual(visibleResults, []);
          assert.deepEqual(hostResults, []);
          assert.deepEqual(steps, []);
          assert.equal(events.some(event => event.type === "turn_completed"), false);
        } else if (failure === "none") {
          assert.equal(submitError, undefined);
          assert.equal(modelAttempts, 2);
          assert.deepEqual(visibleResults.map(({ toolCallId, isError }) => ({ toolCallId, isError })),
            [1, 2].map(index => ({ toolCallId: `full-call-${index}`, isError: undefined })));
          assert.deepEqual(hostResults, [{ type: "success", stopReason: "completed" }]);
          assert.deepEqual(steps, ["completed", "completed"]);
        } else {
          assert.equal(submitError, undefined);
          assert.deepEqual(visibleResults, [1, 2].map(index => ({ toolCallId: `full-call-${index}`,
            isError: true, hasInjectedFailure: true })));
          assert.deepEqual(hostResults, failure === "before-write" ? [{ type: "error", stopReason: "model_error" }]
            : [{ type: "success", stopReason: "completed" }]);
          assert.equal(modelAttempts, failure === "before-write" ? 1 : 2);
          assert.deepEqual(steps, failure === "before-write" ? ["failed"] : ["completed", "completed"]);
          if (failure === "after-write") assert.deepEqual(modelVisibleAtSecondRequest,
            [1, 2].map(index => ({ toolCallId: `full-call-${index}`, isError: true })));
        }
        cases.push({ failure, executions, modelAttempts, modelRequestCount: modelRequests.length, resultWrites,
          effects, submitError: submitError ?? null,
          liveTypes: events.map(event => event.type),
          executionResults, visibleResults, modelVisibleAtSecondRequest, steps, hostResults, closePairEvents,
          diagnostics: restored.diagnostics,
        });
      } finally {
        await reader?.dispose();
        await storage.dispose();
      }
    }
    console.log("A-RECORDER-001 full-loop-shell-failure-matrix", JSON.stringify(cases));
  } finally { await rm(root, { recursive: true, force: true }); }
}

async function recorderFactoryStdioGatewayMatrix() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-factory-stdio-results-"));
  const cases = [];
  try {
    for (const failure of ["none", "before-write", "after-write", "after-write-observed",
      "after-write-result-code", "after-write-outcome", "after-write-canonical", "child-kill-after-results"]) {
      const explicitUnknown = failure === "after-write-outcome" || failure === "after-write-canonical";
      const killChild = failure === "child-kill-after-results";
      const failClosed = explicitUnknown || killChild;
      const unknownCode = killChild ? "TRANSPORT_INTERRUPTED" : "RESULT_UNKNOWN";
      const projectRoot = join(root, failure);
      await mkdir(projectRoot);
      const sessionId = `factory-stdio-${failure}`, runId = "factory-stdio-run";
      const storage = createAgentProjectSessionStorage({ projectRoot, pilotHome: root, sessionId });
      const originalRecord = storage.transcript.recordSessionEvent.bind(storage.transcript);
      let resultWrites = 0, modelAttempts = 0;
      storage.transcript.recordSessionEvent = async (sid, tid, event) => {
        if (event.type === "tool_result" && ++resultWrites === 2 && failure !== "none" && !killChild) {
          if (failure.startsWith("after-write")) {
            await originalRecord(sid, tid, event);
            if (failure === "after-write-result-code") {
              throw Object.assign(new Error("factory result save acknowledgement unknown"), { code: "RESULT_UNKNOWN" });
            }
            throw new CommitResultUnknownError({ receiptId: "factory-unknown", operationId: "factory-result-2",
              owner: "transcript", confirmation: "unknown", entries: [] });
          }
          throw new Error("factory second result before-write");
        }
        return originalRecord(sid, tid, event);
      };
      const calls = [1, 2].map(index => ({ id: `factory-call-${index}`, name: "bash",
        input: { command: `printf '%s\\n' 'factory-call-${index}' >> effects.log`, timeout: 5000 } }));
      const modelRequests = [];
      const failureResponses = [];
      const forwardedFailureResponses = [];
      let childExit, successfulResponseBeforeKill;
      let observedFactory;
      if (failure === "after-write-observed" || failure === "after-write-result-code" || failClosed) {
        const profile = resolveAgentLoopDeploymentProfile({ env: { ...process.env, PILOTDECK_AGENT_LOOP_TRANSPORT: "stdio" }, cwd: projectRoot });
        const connect = createStdioAgentLoopSidecarConnectionFactory(profile);
        observedFactory = createAgentLoopSidecarRuntimeFactory({ connect: async input => {
          const connection = await connect(input);
          // Audit-only access to the actual child owned by the production connection.
          const child = killChild ? connection.child : undefined;
          const exited = child ? new Promise((resolve, reject) => {
            child.once("exit", (code, signal) => resolve({ code, signal }));
            child.once("error", reject);
          }) : undefined;
          return {
            async send(message) {
              if (killChild && message.kind === "response" && message.ok === true && Array.isArray(message.payload?.results)) {
                assert.ok(child?.pid);
                assert.equal(successfulResponseBeforeKill, undefined);
                successfulResponseBeforeKill = message.payload.results.map(result => ({ id: result.toolCallId, type: result.type }));
                assert.equal(child.kill("SIGKILL"), true);
                let timer;
                try {
                  childExit = await Promise.race([exited, new Promise((_, reject) => {
                    timer = setTimeout(() => reject(new Error("Sidecar SIGKILL exit was not observed")), 5000);
                  })]);
                } finally { clearTimeout(timer); }
                return;
              }
              if (message.kind === "response" && message.ok === false) {
                failureResponses.push({ code: message.code, outcome: message.outcome ?? null,
                  final: message.final ?? null, error: message.error?.message });
                // Causal controls modify only the probe's outgoing response envelope.
                if (explicitUnknown) message = { ...message, outcome: "result_unknown",
                  ...(failure === "after-write-canonical" ? { code: "RESULT_UNKNOWN", final: true } : {}) };
                forwardedFailureResponses.push({ code: message.code, outcome: message.outcome ?? null,
                  final: message.final ?? null });
              }
              return connection.send(message);
            },
            receive: () => connection.receive(),
            close: reason => connection.close(reason),
          };
        } });
      }
      const registry = new ToolRegistry();
      registry.register(createBashTool());
      let originalSessionOptions;
      const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => {
        originalSessionOptions = {
          sessionId, storage, transcript: storage.transcript, collectFileArtifacts: false,
          ...(observedFactory ? { agentLoopFactory: observedFactory } : {}),
          config: {
            agentLoop: { preset: "legacy" }, provider: "test", model: "test", cwd: projectRoot,
            isSubagent: true, permissionMode: "bypassPermissions", permissionContext: {
              mode: "bypassPermissions", cwd: projectRoot, additionalWorkingDirectories: [],
              canPrompt: false, bypassAvailable: true, rules: { allow: [], deny: [], ask: [] },
            },
          },
          dependencies: { router: {}, tools: { registry }, ports: { model: {
            async prepare({ request }) { return { request, provider: "test", model: "test" }; },
            async *stream({ prepared }) {
              modelAttempts++;
              modelRequests.push(structuredClone(prepared.request));
              assert.ok(modelAttempts <= 2, "Factory provider fixture must stay bounded");
              if (modelAttempts === 1) {
                for (const toolCall of calls) yield { type: "tool_call_end", toolCall };
                yield { type: "message_end", finishReason: "tool_call" };
              } else {
                yield { type: "text_delta", text: "factory done" };
                yield { type: "message_end", finishReason: "stop" };
              }
            },
          } } },
        };
        const { handle } = createAgentSessionWithStorage(originalSessionOptions);
        return handle;
      } });
      const runRegistry = new FileRunRegistry(join(projectRoot, "registry.json"));
      const gateway = new InProcessGateway(router, { runRegistry });
      let server, client, reader;
      try {
        server = await startGatewayServer({ gateway, host: "127.0.0.1", port: 0, token: "a-factory-stdio-token" });
        client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "sdk" });
        await client.connect();
        const remote = new RemoteGateway(client);
        const input = { sessionKey: sessionId, runId, channelKey: "test", projectKey: projectRoot,
          message: "append each marker once", timeoutMs: 20_000 };
        const live = [];
        for await (const event of remote.submitTurn(input)) live.push(event);
        const record = await remote.runGet(input);
        assert.deepEqual(await remote.runReattach(input), record);
        const replay = [];
        for await (const event of remote.submitTurn(input)) replay.push(event);
        assert.deepEqual(replay, (await remote.runEvents(input)).events.map(entry => entry.event));
        assert.equal(resultWrites, 2);
        const effects = (await readFile(join(projectRoot, "effects.log"), "utf8")).trim().split("\n");
        assert.deepEqual(effects, ["factory-call-1", "factory-call-2"]);
        reader = createAgentProjectSessionStorage({ projectRoot, pilotHome: root, sessionId });
        const restored = await reader.restore();
        assert.deepEqual(restored.diagnostics, []);
        const started = restored.entries.find(entry => entry.type === "agent_loop_operation_started");
        assert.ok(started);
        const restoredLedger = new SessionAgentLoopOperationLedger({ sessionId, transcript: reader.transcript,
          restoredEntries: restored.entries });
        const recovery = restoredLedger.recover({ sessionId, turnId: started.turnId, runId: started.runId,
          operationId: started.operationId, requestId: started.requestId, binding: started.binding,
          ...(started.idempotencyKey ? { idempotencyKey: started.idempotencyKey } : {}) });
        assert.equal(recovery?.state, failClosed ? "result_unknown" : "terminal");
        if (failClosed) assert.equal(recovery.unknown.code, unknownCode);
        const actual = { failure, modelAttempts, resultWrites, effects,
          live: live.filter(event => event.type === "error" || event.type === "turn_completed")
            .map(event => ({ type: event.type, code: event.code, finishReason: event.finishReason })),
          registryState: record.state, registryResultCode: record.result?.code ?? null,
          executionResults: restored.entries.filter(entry => entry.type === "tool_result")
            .map(entry => ({ id: entry.result.toolCallId, type: entry.result.type })),
          visibleResults: restored.entries.filter(entry => entry.type === "tool_result_message" || entry.type === "durable_message")
            .flatMap(entry => entry.message.content).filter(block => block.type === "tool_result")
            .map(block => ({ id: block.toolCallId, isError: block.isError })),
          hostResults: restored.entries.filter(entry => entry.type === "turn_result").map(entry => entry.result.type),
          operationTerminals: restored.entries.filter(entry => entry.type === "agent_loop_operation_terminal")
            .map(entry => ({ outcome: entry.outcome, code: entry.code })),
          secondModelResultCount: (modelRequests[1]?.messages ?? []).flatMap(message => message.content)
            .filter(block => block.type === "tool_result").length,
          failureResponses,
          forwardedFailureResponses,
          restoredOperationState: recovery.state,
          ...(killChild ? { childExit, successfulResponseBeforeKill,
            completedSteps: restored.entries.filter(entry => entry.type === "step_completed").length,
            unknownDiagnostic: recovery.unknown.error } : {}),
        };
        assert.deepEqual(actual.executionResults, (failure === "before-write" ? [1] : [1, 2])
          .map(index => ({ id: `factory-call-${index}`, type: "success" })));
        assert.deepEqual(actual.visibleResults, failClosed ? [] : [1, 2].map(index => failure === "none"
          ? { id: `factory-call-${index}`, isError: undefined } : { id: `factory-call-${index}`, isError: true }));
        assert.equal(modelAttempts, failure === "before-write" || failClosed ? 1 : 2);
        assert.equal(actual.registryState, explicitUnknown ? "interrupted" : "completed");
        assert.equal(actual.registryResultCode, explicitUnknown ? "result_unknown" : null);
        assert.deepEqual(actual.hostResults, explicitUnknown ? [] : [failure === "before-write" || killChild ? "error" : "success"]);
        assert.deepEqual(actual.operationTerminals, [{ outcome: failClosed ? "result_unknown"
          : failure === "before-write" ? "failed" : "completed", code: failClosed ? unknownCode : undefined }]);
        assert.equal(actual.live.some(event => event.code === "result_unknown"), explicitUnknown);
        assert.equal(actual.live.some(event => event.type === "turn_completed"), !explicitUnknown);
        assert.equal(actual.secondModelResultCount, failure === "before-write" || failClosed ? 0 : 2);
        if (killChild) {
          assert.deepEqual(childExit, { code: null, signal: "SIGKILL" });
          assert.deepEqual(successfulResponseBeforeKill, [1, 2].map(index => ({ id: `factory-call-${index}`, type: "success" })));
          assert.deepEqual(failureResponses, []);
          assert.equal(actual.completedSteps, 1);
          assert.match(JSON.stringify(actual.unknownDiagnostic), /SIGKILL/);
          assert.deepEqual(actual.live, [{ type: "error", code: "agent_invalid_state", finishReason: undefined },
            { type: "turn_completed", code: undefined, finishReason: "model_error" }]);
        }
        if (failure === "after-write-observed") {
          assert.deepEqual(failureResponses, [{ code: "AGENT_LOOP_RESULT_UNKNOWN", outcome: null, final: null,
            error: "Commit factory-result-2 is unknown or unconfirmed" }]);
        }
        if (failure === "after-write-result-code") {
          assert.deepEqual(failureResponses, [{ code: "RESULT_UNKNOWN", outcome: null, final: null,
            error: "factory result save acknowledgement unknown" }]);
        }
        if (explicitUnknown) {
          assert.deepEqual(failureResponses, [{ code: "AGENT_LOOP_RESULT_UNKNOWN", outcome: null, final: null,
            error: "Commit factory-result-2 is unknown or unconfirmed" }]);
          assert.deepEqual(forwardedFailureResponses, [{ code: failure === "after-write-canonical"
            ? "RESULT_UNKNOWN" : "AGENT_LOOP_RESULT_UNKNOWN", outcome: "result_unknown",
            final: failure === "after-write-canonical" ? true : null }]);
        }
        if (killChild) {
          client.close();
          await server.close();
          gateway.dispose();
          await router.shutdown();
          await reader.dispose();
          await storage.dispose();
          reader = undefined;
          server = undefined;
          client = undefined;
          const reopened = createAgentProjectSessionStorage({ projectRoot, pilotHome: root, sessionId });
          let resumed, resumedModels = 0, resumedPrepares = 0;
          const resumeRequests = [];
          const preparedRequests = [];
          let restoredToolBlocks;
          const { transcript: _oldTranscript, agentLoopFactory: _killFactory, ...resumeOptions } = originalSessionOptions;
          const resumedRouter = new SessionRouter({ idleSweepIntervalMs: 0, createSession: async () => {
            resumed = await resumeAgentSession({ ...resumeOptions, storage: reopened,
              dependencies: { ...resumeOptions.dependencies, ports: { model: {
                async prepare({ request }) {
                  resumedPrepares++;
                  preparedRequests.push(structuredClone(request));
                  return { request, provider: "test", model: "test" };
                },
                async *stream({ prepared }) {
                  resumeRequests.push(structuredClone(prepared.request));
                  assert.ok(++resumedModels <= 2);
                  if (resumedModels === 1) {
                    for (const [index, call] of calls.entries()) {
                      yield { type: "tool_call_end", toolCall: { ...call, id: `resumed-call-${index + 1}` } };
                    }
                    yield { type: "message_end", finishReason: "tool_call" };
                  } else {
                    yield { type: "text_delta", text: "resumed done" };
                    yield { type: "message_end", finishReason: "stop" };
                  }
                },
              } } },
            });
            restoredToolBlocks = resumed.session.snapshot().messages.flatMap(message => message.content)
              .filter(block => block.type === "tool_call" || block.type === "tool_result")
              .map(block => ({ type: block.type, id: block.id ?? block.toolCallId }));
            return resumed.handle;
          } });
          const resumedGateway = new InProcessGateway(resumedRouter, {
            runRegistry: new FileRunRegistry(join(projectRoot, "registry.json")),
          });
          let resumedServer, resumedClient;
          try {
            resumedServer = await startGatewayServer({ gateway: resumedGateway, host: "127.0.0.1", port: 0,
              token: "a-resumed-stdio-token" });
            resumedClient = new GatewayWsClient({ url: resumedServer.wsUrl, token: resumedServer.token, clientName: "sdk" });
            await resumedClient.connect();
            const remoteResumed = new RemoteGateway(resumedClient);
            const oldReplay = [];
            for await (const event of remoteResumed.submitTurn(input)) oldReplay.push(event);
            assert.deepEqual(oldReplay, (await remoteResumed.runEvents(input)).events.map(entry => entry.event));
            assert.equal(resumed, undefined, "Old run replay must not create a recovered session");
            const newInput = { ...input, runId: "factory-resumed-run" };
            const resumedLive = [];
            for await (const event of remoteResumed.submitTurn(newInput)) resumedLive.push(event);
            const afterResume = await reopened.restore();
            const resumeActual = {
              resumedModels, resumedPrepares, diagnostics: resumed.diagnostics.map(item => item.code),
              restoredToolBlocks,
              preparedToolBlocks: preparedRequests.flatMap(request => request.messages).flatMap(message => message.content)
                .filter(block => block.type === "tool_call" || block.type === "tool_result")
                .map(block => ({ type: block.type, id: block.id ?? block.toolCallId })),
              newRunState: (await remoteResumed.runGet(newInput)).state,
              oldRunState: (await remoteResumed.runGet(input)).state,
              live: resumedLive.filter(event => event.type === "error" || event.type === "turn_completed")
                .map(event => ({ type: event.type, code: event.code, finishReason: event.finishReason, message: event.message })),
              effects: (await readFile(join(projectRoot, "effects.log"), "utf8")).trim().split("\n"),
              results: afterResume.entries.filter(entry => entry.type === "turn_result").map(entry => entry.result.type),
              lastErrors: afterResume.entries.filter(entry => entry.type === "turn_result").at(-1)?.result.errors,
              operations: afterResume.entries.filter(entry => entry.type === "agent_loop_operation_terminal")
                .map(entry => ({ outcome: entry.outcome, code: entry.code })),
              firstRequestToolBlocks: (resumeRequests[0]?.messages ?? []).flatMap(message => message.content)
                .filter(block => block.type === "tool_call" || block.type === "tool_result")
                .map(block => ({ type: block.type, id: block.id ?? block.toolCallId, isError: block.isError })),
            };
            assert.equal(resumedModels, 0);
            assert.equal(resumedPrepares, 1);
            assert.deepEqual(restoredToolBlocks, [1, 2].map(index => ({ type: "tool_call", id: `factory-call-${index}` })));
            assert.deepEqual(resumeActual.preparedToolBlocks, restoredToolBlocks);
            assert.deepEqual(afterResume.diagnostics, []);
            assert.deepEqual(resumeActual.lastErrors, [{ code: "agent_model_error",
              message: "AgentLoop plugin pilotdeck.auto-compact failed at requestRouted: Context contains unpaired tool calls" }]);
            assert.deepEqual(resumeActual.effects, ["factory-call-1", "factory-call-2"]);
            assert.deepEqual(resumeActual.results, ["error", "error"]);
            assert.deepEqual(resumeActual.operations, [{ outcome: "result_unknown", code: "TRANSPORT_INTERRUPTED" },
              { outcome: "failed", code: undefined }]);
            assert.equal(resumeActual.newRunState, "completed");
            assert.equal(resumeActual.oldRunState, "completed");
            assert.deepEqual(resumeActual.diagnostics, []);
            console.log("A-RECORDER-001 stdio-kill-native-resume", JSON.stringify(resumeActual));
            actual.nativeResume = resumeActual;
          } finally {
            resumedClient?.close();
            await resumedServer?.close();
            resumedGateway.dispose();
            await resumedRouter.shutdown();
            await reopened.dispose();
          }
        }
        cases.push(actual);
      } finally {
        client?.close();
        await server?.close();
        gateway.dispose();
        await router.shutdown();
        await reader?.dispose();
        await storage.dispose();
      }
    }
    console.log("A-RECORDER-001 factory-stdio-gateway-matrix", JSON.stringify(cases));
  } finally { await rm(root, { recursive: true, force: true }); }
}

async function recorderSuffixAndCloseInterleave() {
  let toolResultWrites = 0;
  class FailSecondToolResultWriter extends InMemoryTranscriptWriter {
    async recordSessionEvent(sessionId, turnId, event) {
      if (event.type === "tool_result") {
        toolResultWrites++;
        if (toolResultWrites === 2) throw new Error("second suffix persistence failed");
      }
      return super.recordSessionEvent(sessionId, turnId, event);
    }
  }
  const writer = new FailSecondToolResultWriter();
  const recorder = new AgentSessionEventRecorder(writer);
  const sessionId = "session-recorder-suffix";
  const turnId = "turn-recorder-suffix";
  const request = {
    provider: "provider-a",
    model: "model-a",
    messages: [{ role: "user", content: [{ type: "text", text: "hello" }] }],
    tools: [],
  };
  const result = toolCallId => ({
    type: "success",
    toolCallId,
    toolName: "lookup",
    content: [{ type: "text", text: `result-${toolCallId}` }],
    startedAt: "2026-10-18T00:00:00.000Z",
    completedAt: "2026-10-18T00:00:01.000Z",
  });
  await recorder.startTurn(sessionId, turnId);
  await recorder.recordModelRequest(sessionId, turnId, { request, provider: request.provider, model: request.model });
  await recorder.recordToolCalls(sessionId, turnId, [
    { id: "call-1", name: "lookup", input: {} },
    { id: "call-2", name: "lookup", input: {} },
  ]);
  await assert.rejects(
    () => recorder.recordToolResults(sessionId, turnId, [result("call-1"), result("call-2")]),
    /second suffix persistence failed/,
  );
  await recorder.recordToolResults(sessionId, turnId, [result("call-2")]);
  let duplicateError;
  try {
    await recorder.recordToolResults(sessionId, turnId, [result("call-1"), result("call-2")]);
  } catch (error) {
    duplicateError = { code: error?.code, message: error?.message };
  }

  let closeWrites = 0;
  let closeError;
  const closeWriter = {
    async recordDurableMessage() {
      closeWrites++;
      if (closeWrites === 2) throw new Error("close persistence failed");
    },
  };
  const ledger = new CommitLedger();
  const input = ledger.wrap({
    turn: { sessionId, turnId: "turn-recorder-close", messages: [] },
    host: { persistence: { onDurableMessage: message => closeWriter.recordDurableMessage(message) } },
  });
  const call = { role: "assistant", content: [{ type: "tool_call", id: "close-call", name: "lookup", input: {} }] };
  await input.host.persistence.onDurableMessage(call);
  ledger.recordResults([result("close-call")]);
  try {
    await ledger.close(input, [call], () => new Date("2026-10-18T00:00:02.000Z"));
  } catch (error) {
    closeError = error?.message;
  }
  const actual = {
    suffixEntries: writer.entries.map(entry => entry.type === "tool_result" ? `${entry.type}:${entry.result.toolCallId}` : entry.type),
    toolResultWrites,
    duplicateError,
    close: { closeWrites, closeError, canCloseAfterFailure: ledger.canClose() },
  };
  assert.deepEqual(actual.suffixEntries, [
    "turn_started", "step_started", "model_request", "tool_call", "tool_call",
    "tool_result:call-1", "tool_result:call-2", "step_completed",
  ]);
  assert.match(actual.duplicateError?.message ?? "", /has no open step/);
  assert.deepEqual(actual.close, {
    closeWrites: 2,
    closeError: "close persistence failed",
    canCloseAfterFailure: false,
  });
  console.log("A-RECORDER-001 suffix-close-interleave", JSON.stringify(actual));
}

async function metadataTailRace() {
  const writer = new InMemoryTranscriptWriter();
  const store = new SessionMetadataStore({ sessionId: "s", transcript: writer });
  await store.saveTitle("old");
  await Promise.all([store.saveTitle("new"), store.reappendTail()]);
  const actual = { liveTitle: store.getSnapshot().title,
    replayTitle: projectAgentTranscriptEntries(writer.entries).metadata.title };
  assert.deepEqual(actual, { liveTitle: "new", replayTitle: "old" });
  console.log("A-META-001", JSON.stringify(actual));
}

async function metadataNativeJsonlTailRace() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-metadata-jsonl-"));
  const sessionId = "session-metadata-jsonl";
  try {
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    const store = new SessionMetadataStore({ sessionId, transcript: storage.transcript });
    await store.saveTitle("old", "metadata-old");
    await Promise.all([store.saveTitle("new", "metadata-new"), store.reappendTail("metadata-tail")]);
    await storage.dispose();
    const resumedStorage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    const restored = await resumedStorage.restore();
    const replay = projectAgentTranscriptEntries(restored.entries);
    const metadataEntries = restored.entries
      .filter(entry => entry.type === "session_metadata")
      .map(entry => ({ turnId: entry.turnId, title: entry.metadata.title, isSnapshot: entry.metadata.isSnapshot }));
    const actual = {
      metadataEntries,
      replayTitle: replay.metadata.title,
      diagnostics: restored.diagnostics,
    };
    assert.deepEqual(actual, {
      metadataEntries: [
        { turnId: "metadata-old", title: "old", isSnapshot: undefined },
        { turnId: "metadata-new", title: "new", isSnapshot: undefined },
        { turnId: "metadata-tail", title: "old", isSnapshot: true },
      ],
      replayTitle: "old",
      diagnostics: [],
    });
    console.log("A-META-001 native-jsonl-tail-race", JSON.stringify(actual));
    await resumedStorage.dispose();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function metadataCandidateAlias() {
  const writer = new InMemoryTranscriptWriter();
  const store = new SessionMetadataStore({ sessionId: "s", transcript: writer });
  const candidate = { title: "original", titleModel: { provider: "p", model: "original" } };
  const saving = store.record("t", candidate);
  candidate.title = "changed";
  candidate.titleModel.model = "changed";
  await saving;
  const entry = writer.entries.find(value => value.type === "session_metadata");
  const actual = { savedTitle: entry.metadata.title, liveTitle: store.getSnapshot().title,
    savedModel: entry.metadata.titleModel.model, liveModel: store.getSnapshot().titleModel.model };
  assert.deepEqual(actual, { savedTitle: "original", liveTitle: "changed",
    savedModel: "original", liveModel: "changed" });
  console.log("A-META-002", JSON.stringify(actual));
}

async function partialOperationRecovery() {
  const store = new SessionRuntime();
  const first = new JsonlTranscriptWriter({ path: "unused", eventStore: store });
  await assert.rejects(commitTranscript(first, "partial-operation", { expected: 2 }, async () => {
    await first.recordSessionMetadata("s", "t", { title: "first" });
    throw new Error("second append failed");
  }), /second append failed/);
  const reopened = new JsonlTranscriptWriter({ path: "unused", eventStore: store });
  let retries = 0;
  const receipt = await commitTranscript(reopened, "partial-operation", { expected: 2 }, async () => {
    retries++;
    await reopened.recordSessionMetadata("s", "t", { title: "second" });
  });
  const actual = { recoveredConfirmation: receipt.confirmation,
    recoveredEntries: receipt.entries.length, saveCalled: retries };
  assert.deepEqual(actual, { recoveredConfirmation: "entries", recoveredEntries: 1, saveCalled: 0 });

  const emptyWriter = new InMemoryTranscriptWriter();
  let emptySaves = 0;
  const emptyReceipt = await commitTranscript(emptyWriter, "empty-operation", { expected: 0 }, async () => {
    emptySaves++;
    await emptyWriter.recordSessionMetadata("s", "empty", { title: "empty" });
  });
  assert.equal(emptySaves, 1);
  assert.equal(emptyReceipt.entries.length, 1);

  const multiStore = new SessionRuntime();
  const multiWriter = new JsonlTranscriptWriter({ path: "unused", eventStore: multiStore });
  const multiInput = { expected: 2 };
  const multiFirst = await commitTranscript(multiWriter, "multi-operation", multiInput, async () => {
    await multiWriter.recordSessionMetadata("s", "multi-1", { title: "first" });
    await multiWriter.recordSessionMetadata("s", "multi-2", { title: "second" });
  });
  const multiReopened = new JsonlTranscriptWriter({ path: "unused", eventStore: multiStore });
  let multiRetries = 0;
  const multiRecovered = await commitTranscript(multiReopened, "multi-operation", multiInput, async () => {
    multiRetries++;
  });
  assert.deepEqual(multiRecovered.entries, multiFirst.entries);
  assert.equal(multiRecovered.entries.length, 2);
  assert.equal(multiRetries, 0);

  const conflictStore = new SessionRuntime();
  const conflictWriter = new JsonlTranscriptWriter({ path: "unused", eventStore: conflictStore });
  await commitTranscript(conflictWriter, "conflict-operation", { expected: 1 }, async () => {
    await conflictWriter.recordSessionMetadata("s", "conflict", { title: "saved" });
  });
  const conflictReopened = new JsonlTranscriptWriter({ path: "unused", eventStore: conflictStore });
  let conflictRetries = 0;
  await assert.rejects(
    commitTranscript(conflictReopened, "conflict-operation", { expected: 2 }, async () => {
      conflictRetries++;
    }),
    /payload conflict/,
  );
  assert.equal(conflictRetries, 0);

  const retryWriter = new InMemoryTranscriptWriter();
  let failedSaves = 0;
  const failed = () => commitTranscript(retryWriter, "failed-operation", { expected: 1 }, async () => {
    failedSaves++;
    throw new Error("unknown write");
  });
  await assert.rejects(failed(), /unknown write/);
  await assert.rejects(failed(), /unknown write/);
  assert.equal(failedSaves, 1);

  const matrix = {
    empty: { confirmation: emptyReceipt.confirmation, entries: emptyReceipt.entries.length, saveCalled: emptySaves },
    partial: actual,
    multiple: { confirmation: multiRecovered.confirmation, entries: multiRecovered.entries.length, saveCalled: multiRetries },
    conflictingInput: { saveCalled: conflictRetries },
    failedRetry: { saveCalled: failedSaves },
  };
  console.log("A-COMMIT-001 recovery-matrix conditional", JSON.stringify(matrix));
}

async function projectedUsageLoss() {
  const writer = new InMemoryTranscriptWriter();
  await writer.recordTurnResult("s", "t", {
    type: "success", sessionId: "s", turnId: "t", stopReason: "completed",
    usage: { inputTokens: 1, nativeCost: 0.5 }, permissionDenials: [], turns: 1,
    startedAt: "now", completedAt: "now",
  });
  const actual = { savedCost: writer.entries[0].result.usage.nativeCost,
    projectedCost: projectAgentTranscriptEntries(writer.entries).usage.nativeCost };
  assert.deepEqual(actual, { savedCost: 0.5, projectedCost: undefined });
  console.log("A-USAGE-001", JSON.stringify(actual), "projectedCost=undefined");
}

async function projectedUsageLossNativeJsonl() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-usage-jsonl-"));
  const sessionId = "usage-native-session";
  try {
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    await storage.transcript.recordTurnResult(sessionId, "usage-turn", {
      type: "success",
      sessionId,
      turnId: "usage-turn",
      stopReason: "completed",
      usage: { inputTokens: 3, outputTokens: 2, totalTokens: 5, nativeCost: 0.5 },
      permissionDenials: [],
      turns: 1,
      startedAt: "2026-10-18T00:00:00.000Z",
      completedAt: "2026-10-18T00:00:01.000Z",
    });
    await storage.dispose();
    const resumedStorage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    const restored = await resumedStorage.restore();
    const projected = projectAgentTranscriptEntries(restored.entries);
    const actual = {
      savedCost: restored.entries.find(entry => entry.type === "turn_result")?.result.usage.nativeCost,
      replayCost: projected.usage.nativeCost,
      projectionValues: resumedStorage.projections.snapshot().values,
      diagnostics: restored.diagnostics,
    };
    assert.equal(actual.savedCost, 0.5);
    assert.equal(actual.replayCost, undefined);
    assert.deepEqual(actual.diagnostics, []);
    console.log("A-USAGE-001 native-jsonl-reopen", JSON.stringify(actual));
    await resumedStorage.dispose();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function manualCompactionUnknownTerminal() {
  const unknown = new CommitResultUnknownError({ receiptId: "r", operationId: "replacement",
    owner: "transcript", confirmation: "unknown", entries: [] });
  class UnknownAfterAppendWriter extends InMemoryTranscriptWriter {
    async recordCompactionReplacement(...args) {
      await super.recordCompactionReplacement(...args);
      throw unknown;
    }
  }
  const writer = new UnknownAfterAppendWriter();
  const recorder = new AgentSessionEventRecorder(writer);
  const message = { role: "user", content: [{ type: "text", text: "summary" }] };
  const controller = new ManualCompactionController({ sessionId: "s", transcript: writer,
    recorder, messages: () => [], context: {
      prepareForModel: async () => ({ messages: [], tools: [], systemPromptParts: [], diagnostics: [], boundaries: [] }),
      tryAutoCompact: async () => ({ type: "compacted", messages: [message], tier: "full",
        snapshot: { tokens: 20, maxContextTokens: 100, warningRatio: 0.8, blockingRatio: 0.9, state: "ok", ratio: 0.2 },
        result: { compactionId: "c", trigger: "manual", preTokens: 100, postTokens: 20,
          messagesSummarized: 1, summaryMessage: message, boundaryMarker: message,
          messagesToKeep: [], attachments: [], hookResults: [], diagnostics: [] } }),
    } });
  const result = await controller.compact({ turnId: "t", abortSignal: new AbortController().signal });
  const actual = { result: result.type, events: writer.entries.map(entry => entry.type),
    terminal: writer.entries.find(entry => entry.type === "turn_result")?.result.type };
  assert.deepEqual(actual, { result: "failed", events: ["turn_started", "compaction_started",
    "control_boundary", "compaction_failed", "turn_result"], terminal: "error" });
  console.log("A-COMPACT-001 injected-unknown", JSON.stringify(actual));
}

async function manualCompactionNativeUnknownTerminal() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-compact-native-unknown-"));
  const sessionId = "compact-native-session";
  const turnId = "compact-native-turn";
  const unknown = new CommitResultUnknownError({
    receiptId: "native-receipt",
    operationId: "native-replacement",
    owner: "transcript",
    confirmation: "unknown",
    entries: [],
  });
  const message = { role: "user", content: [{ type: "text", text: "native summary" }] };
  try {
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    const originalReplacement = storage.transcript.recordCompactionReplacement.bind(storage.transcript);
    storage.transcript.recordCompactionReplacement = async (...args) => {
      await originalReplacement(...args);
      throw unknown;
    };
    const recorder = new AgentSessionEventRecorder(storage.transcript);
    const controller = new ManualCompactionController({
      sessionId,
      transcript: storage.transcript,
      recorder,
      messages: () => [],
      context: {
        prepareForModel: async () => ({ messages: [], tools: [], systemPromptParts: [], diagnostics: [], boundaries: [] }),
        tryAutoCompact: async () => ({
          type: "compacted",
          messages: [message],
          tier: "full",
          snapshot: { tokens: 20, maxContextTokens: 100, warningRatio: 0.8, blockingRatio: 0.9, state: "ok", ratio: 0.2 },
          result: {
            compactionId: "native-compact",
            trigger: "manual",
            preTokens: 100,
            postTokens: 20,
            messagesSummarized: 1,
            summaryMessage: message,
            boundaryMarker: message,
            messagesToKeep: [],
            attachments: [],
            hookResults: [],
            diagnostics: [],
          },
        }),
      },
    });
    const result = await controller.compact({ turnId, abortSignal: new AbortController().signal });
    await storage.dispose();
    const resumedStorage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    const restored = await resumedStorage.restore();
    const actual = {
      result: result.type,
      resultError: result.error,
      entryTypes: restored.entries.map(entry => entry.type),
      boundarySnapshots: restored.entries
        .filter(entry => entry.type === "control_boundary")
        .map(entry => entry.boundary.kind === "compact" ? entry.boundary.snapshot?.messages?.[0]?.content?.[0]?.text : undefined),
      terminal: restored.entries.find(entry => entry.type === "turn_result")?.result.type,
      diagnostics: restored.diagnostics,
    };
    assert.deepEqual(actual, {
      result: "failed",
      resultError: "Commit native-replacement is unknown or unconfirmed",
      entryTypes: ["turn_started", "compaction_started", "control_boundary", "compaction_failed", "turn_result"],
      boundarySnapshots: ["native summary"],
      terminal: "error",
      diagnostics: [],
    });
    console.log("A-COMPACT-001 native-unknown-after-replacement", JSON.stringify(actual));
    await resumedStorage.dispose();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function manualCompactionGatewayTerminalProjection() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-compact-gateway-terminal-"));
  const registry = new FileRunRegistry(join(root, "registry.json"));
  const input = {
    projectKey: root,
    sessionKey: "session-compact-gateway",
    runId: "run-compact-gateway",
    requestMaterial: "compact",
  };
  const coordinator = new GatewayManualCompactionCoordinator({
    router: {
      async compact() {
        return {
          type: "failed",
          turnId: input.runId,
          error: "unknown replacement",
          usage: {},
        };
      },
    },
  });
  try {
    await registry.accept(input);
    const events = [];
    for await (const event of coordinator.execute({ sessionKey: input.sessionKey, runId: input.runId })) {
      events.push(event);
      await registry.append({ ...input, event });
    }
    const record = await registry.get(input);
    const actual = {
      eventTypes: events.map((event) => event.type),
      completionReason: events.find((event) => event.type === "turn_completed")?.finishReason,
      registryState: record?.state,
      registryResultReason: record?.result?.type === "turn_completed" ? record.result.finishReason : undefined,
      replayTypes: (await registry.events(input)).map((entry) => entry.event.type),
    };
    assert.deepEqual(actual, {
      eventTypes: ["agent_status", "assistant_text_delta", "turn_completed"],
      completionReason: "model_error",
      registryState: "completed",
      registryResultReason: "model_error",
      replayTypes: ["agent_status", "assistant_text_delta", "turn_completed"],
    });
    console.log("A-COMPACT-001 gateway-terminal-projection", JSON.stringify(actual));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function manualCompactionNonCooperativeTimeout() {
  let release;
  let startedResolve;
  const started = new Promise(resolve => { startedResolve = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  let observedSignal;
  const coordinator = new GatewayManualCompactionCoordinator({
    router: {
      async compact(_sessionKey, options) {
        observedSignal = options.abortSignal;
        startedResolve();
        await gate;
        return {
          type: "compacted",
          turnId: "run-noncooperative-timeout",
          compactionId: "compact-late",
          preTokens: 10,
          postTokens: 3,
          messagesSummarized: 1,
          usage: {},
        };
      },
    },
  });
  const collectEvents = async () => {
    const events = [];
    for await (const event of coordinator.execute({
      sessionKey: "session-noncooperative-timeout",
      runId: "run-noncooperative-timeout",
      timeoutMs: 5,
    })) events.push(event);
    return events;
  };
  const eventsPromise = collectEvents();
  await started;
  await new Promise(resolve => observedSignal.addEventListener("abort", resolve, { once: true }));
  assert.equal(observedSignal.aborted, true);
  release();
  const events = await eventsPromise;
  const actual = {
    signalAborted: observedSignal.aborted,
    eventTypes: events.map(event => event.type),
    finishReason: events.find(event => event.type === "turn_completed")?.finishReason,
  };
  assert.deepEqual(actual, {
    signalAborted: true,
    eventTypes: ["agent_status", "assistant_text_delta", "turn_completed"],
    finishReason: "completed",
  });
  console.log("A-COMPACT-001 noncooperative-timeout", JSON.stringify(actual));
}

async function asyncTranscriptAdapterOptionalCapabilities() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-async-adapter-optional-capabilities-"));
  try {
    const records = new Map();
    const keyId = key => `${key.sessionId}|${key.transcriptPath}`;
    const store = {
      async append(key, entry) {
        const id = keyId(key);
        const entries = records.get(id) ?? [];
        entries.push(structuredClone(entry));
        records.set(id, entries);
      },
      async read(key) {
        return { entries: structuredClone(records.get(keyId(key)) ?? []), diagnostics: [] };
      },
    };
    const adapter = createGatewayAsyncTranscriptStorageAdapter({ store });
    const input = {
      projectRoot: join(root, "project"),
      pilotHome: join(root, "home"),
      sessionId: "web:optional-capabilities",
    };
    const storage = adapter.createSessionStorage(input);
    await storage.transcript.recordAcceptedInput(input.sessionId, "turn-optional", [
      { role: "user", content: [{ type: "text", text: "optional capability probe" }] },
    ]);
    const restored = await storage.restore();
    const actual = {
      external: storage.externalTranscriptStore,
      transcriptPathExists: await stat(storage.transcriptPath).then(() => true, () => false),
      has: typeof storage.transcriptExists,
      delete: typeof storage.deleteTranscript,
      deleteSession: typeof storage.deleteSessionTranscripts,
      replace: typeof storage.replaceTranscript,
      replacementPrepare: typeof storage.prepareTranscriptReplacement,
      list: typeof adapter.listSessions,
      entries: restored.entries.map(entry => entry.type),
    };
    assert.deepEqual(actual, {
      external: true,
      transcriptPathExists: false,
      has: "undefined",
      delete: "undefined",
      deleteSession: "undefined",
      replace: "undefined",
      replacementPrepare: "undefined",
      list: "undefined",
      entries: ["accepted_input"],
    });
    console.log("A-M04-X11-X14-async-adapter-optional-capabilities", JSON.stringify(actual));
    await storage.dispose();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function agentHandleAdmissionGuards() {
  const calls = [];
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let block = true;
  const session = {
    sessionId: "agent-handle-admission-guards",
    async enqueueTurn(turn) {
      calls.push(`enqueue:${turn.itemId}`);
      if (block) await gate;
    },
    pendingTurns: () => [],
    pendingTurnCount: 0,
    async discardQueuedTurns() {},
    abort() {},
    async *replay() {},
    snapshot: () => ({}),
    snapshotForRuntimeReload: () => ({}),
    async *submit() {},
  };
  const handle = new AgentHandle(session);

  const preAborted = new AbortController();
  preAborted.abort("before-admission");
  await assert.rejects(
    handle.followup({ type: "text", text: "pre-aborted" }, { abortSignal: preAborted.signal, itemId: "pre" }),
    /before-admission/,
  );
  assert.deepEqual(calls, []);

  const authorityCalls = [];
  const first = handle.followup({ type: "text", text: "first" }, { itemId: "first" });
  await new Promise(resolve => setImmediate(resolve));
  const tailAborted = new AbortController();
  const second = handle.followup({ type: "text", text: "second" }, {
    itemId: "second",
    abortSignal: tailAborted.signal,
    authorizeAdmission: () => authorityCalls.push("second-authority"),
  });
  tailAborted.abort("during-admission-tail");
  block = false;
  release();
  await first;
  await assert.rejects(second, /during-admission-tail/);

  const authorized = await handle.followup({ type: "text", text: "authorized" }, {
    itemId: "authorized",
    authorizeAdmission: () => authorityCalls.push("authorized-authority"),
  });
  assert.deepEqual(authorized, { itemId: "authorized", turnId: authorized.turnId });
  assert.deepEqual(authorityCalls, ["second-authority", "authorized-authority", "authorized-authority"]);

  const firstDisposeError = new Error("session dispose failed");
  const secondDisposeError = new Error("owner dispose failed");
  const wrappedCalls = [];
  const unhandled = [];
  const onUnhandled = error => unhandled.push(error);
  process.on("unhandledRejection", onUnhandled);
  const wrapped = asAgentHandle({
    ...session,
    async dispose() { wrappedCalls.push("session.dispose"); throw firstDisposeError; },
  }, { onDispose: () => { throw secondDisposeError; } });
  let wrappedDisposeError;
  await assert.rejects(wrapped.dispose(), error => {
    wrappedDisposeError = error;
    return containsError(error, secondDisposeError);
  });
  const actual = {
    calls,
    authorityCalls,
    wrappedState: wrapped.state,
    handleState: handle.state,
    wrappedCalls,
    nestedDisposeErrors: flattenErrors(wrappedDisposeError).map(error => error.message),
  };
  assert.equal(actual.wrappedState, "disposed");
  assert.equal(actual.handleState, "active");
  await new Promise(resolve => setImmediate(resolve));
  process.off("unhandledRejection", onUnhandled);
  assert.deepEqual(unhandled.map(error => error.message), ["session dispose failed"]);
  console.log("A-M01-X01-agent-handle-admission-guards", JSON.stringify(actual));
  await handle.dispose();
}

function containsError(error, expected) {
  if (error === expected) return true;
  return error instanceof AggregateError && error.errors.some(candidate => containsError(candidate, expected));
}

function flattenErrors(error) {
  if (!(error instanceof AggregateError)) return error ? [error] : [];
  return error.errors.flatMap(candidate => flattenErrors(candidate));
}

async function persistenceAcknowledgementLost() {
  const persistence = new InMemorySessionPersistence();
  const runtime = new SessionRuntime();
  let injected = false;
  const subscription = attachSessionPersistence(runtime, {
    async append(entry) {
      await persistence.append(entry);
      if (!injected) {
        injected = true;
        throw Object.assign(new Error("ack lost after append"), { code: "AGENT_LOOP_RESULT_UNKNOWN" });
      }
    },
    load: () => persistence.load(),
    flush: () => persistence.flush(),
  });
  await assert.rejects(runtime.append("s", "t", { type: "session_metadata",
    metadata: { title: "first" } }), /ack lost after append/);
  await runtime.append("s", "t", { type: "session_metadata", metadata: { title: "second" } });
  const loaded = await persistence.load();
  let restoreError;
  try { new SessionRuntime().restore(loaded.entries); }
  catch (error) { restoreError = error.code; }
  const actual = { runtimeSequence: runtime.snapshotState().sequence,
    durableSequences: loaded.entries.map(entry => entry.sequence), restoreError };
  assert.deepEqual(actual, { runtimeSequence: 1, durableSequences: [1, 1], restoreError: "sequence_not_increasing" });
  console.log("A-PERSIST-001 injected-ack-loss", JSON.stringify(actual));
  subscription.dispose();
}

async function subscriberReadReentrancyDeadlock() {
  const runtime = new SessionRuntime({
    now: () => new Date("2026-09-06T00:00:00.000Z"),
    uuid: () => "subscriber-reentrancy",
  });
  let callbackStarted = false;
  runtime.subscribe(async () => {
    callbackStarted = true;
    await runtime.read();
  });
  const append = runtime.append("session-reentrancy", "turn-1", {
    type: "session_metadata",
    metadata: { title: "reentrant" },
  });
  const outcome = await Promise.race([
    append.then(() => "resolved", () => "rejected"),
    new Promise(resolve => setTimeout(() => resolve("timeout"), 500)),
  ]);
  const actual = { outcome, callbackStarted, state: runtime.snapshotState() };
  assert.deepEqual(actual, {
    outcome: "timeout",
    callbackStarted: true,
    state: { sequence: 0, lastEntryId: null },
  });
  console.log("A-SUBSCRIBER-001 reentrant-read", JSON.stringify(actual));
}

async function subscriberContractMatrix() {
  const makeRuntime = (uuidPrefix) => new SessionRuntime({
    now: () => new Date("2026-09-06T00:00:00.000Z"),
    uuid: (() => {
      let index = 0;
      return () => `${uuidPrefix}-${++index}`;
    })(),
  });
  const bounded = (promise) => Promise.race([
    promise.then(() => "resolved", () => "rejected"),
    new Promise(resolve => setTimeout(() => resolve("timeout"), 250)),
  ]);

  const flushRuntime = makeRuntime("subscriber-flush");
  let flushCallbackStarted = false;
  flushRuntime.subscribe(async () => {
    flushCallbackStarted = true;
    await flushRuntime.flush();
  });
  const flushOutcome = await bounded(flushRuntime.append("subscriber-flush", "turn-1", {
    type: "session_metadata",
    metadata: { title: "flush-reentrant" },
  }));

  const isolatedCalls = [];
  const isolatedErrors = [];
  const isolatedWithErrors = new SessionRuntime({
    now: () => new Date("2026-09-06T00:00:00.000Z"),
    uuid: (() => {
      let index = 0;
      return () => `subscriber-isolate-${++index}`;
    })(),
    onSubscriberError: (error, entry) => isolatedErrors.push({
      message: error instanceof Error ? error.message : String(error),
      sequence: entry.sequence,
    }),
  });
  const isolatedFailure = isolatedWithErrors.subscribe(() => {
    isolatedCalls.push("isolated-failing");
    throw new Error("isolated subscriber failure");
  });
  const isolatedObserver = isolatedWithErrors.subscribe(async entry => {
    await Promise.resolve();
    isolatedCalls.push(`isolated-healthy:${entry.sequence}`);
  });
  const isolatedEntry = await isolatedWithErrors.append("subscriber-isolate", "turn-1", {
    type: "session_metadata",
    metadata: { title: "isolate" },
  });
  isolatedFailure.dispose();
  isolatedObserver.dispose();

  const propagatedRuntime = makeRuntime("subscriber-propagate");
  const propagatedCalls = [];
  propagatedRuntime.subscribe(() => {
    propagatedCalls.push("propagate-failing");
    throw new Error("propagated subscriber failure");
  }, { failureMode: "propagate" });
  propagatedRuntime.subscribe(() => {
    propagatedCalls.push("propagate-late");
  });
  const propagatedOutcome = await bounded(propagatedRuntime.append("subscriber-propagate", "turn-1", {
    type: "session_metadata",
    metadata: { title: "propagate" },
  }));

  const disposeRuntime = makeRuntime("subscriber-dispose");
  const disposeCalls = [];
  const disposable = disposeRuntime.subscribe(() => disposeCalls.push("called"));
  disposable.dispose();
  await disposeRuntime.append("subscriber-dispose", "turn-1", {
    type: "session_metadata",
    metadata: { title: "disposed" },
  });

  const actual = {
    flushReentrant: {
      outcome: flushOutcome,
      callbackStarted: flushCallbackStarted,
      state: flushRuntime.snapshotState(),
    },
    isolate: {
      sequence: isolatedEntry.sequence,
      calls: isolatedCalls,
      errors: isolatedErrors,
    },
    propagate: {
      outcome: propagatedOutcome,
      calls: propagatedCalls,
      state: propagatedRuntime.snapshotState(),
    },
    dispose: {
      active: disposable.active,
      calls: disposeCalls,
      state: disposeRuntime.snapshotState(),
    },
  };
  assert.deepEqual(actual.flushReentrant, {
    outcome: "timeout",
    callbackStarted: true,
    state: { sequence: 0, lastEntryId: null },
  });
  assert.deepEqual(actual.isolate, {
    sequence: 1,
    calls: ["isolated-failing", "isolated-healthy:1"],
    errors: [{ message: "isolated subscriber failure", sequence: 1 }],
  });
  assert.deepEqual(actual.propagate, {
    outcome: "rejected",
    calls: ["propagate-failing"],
    state: { sequence: 0, lastEntryId: null },
  });
  assert.deepEqual(actual.dispose, {
    active: false,
    calls: [],
    state: { sequence: 1, lastEntryId: "subscriber-dispose-1" },
  });
  console.log("A-SUBSCRIBER-001 contract-matrix", JSON.stringify(actual));
}

async function transcriptChainCycleOverflow() {
  const entries = [
    {
      type: "session_metadata",
      sessionId: "session-chain-cycle",
      turnId: "turn-a",
      sequence: 1,
      createdAt: "2026-09-06T00:00:00.000Z",
      entryId: "entry-a",
      parentEntryId: "entry-b",
      metadata: { title: "a" },
    },
    {
      type: "session_metadata",
      sessionId: "session-chain-cycle",
      turnId: "turn-b",
      sequence: 2,
      createdAt: "2026-09-06T00:00:01.000Z",
      entryId: "entry-b",
      parentEntryId: "entry-a",
      metadata: { title: "b" },
    },
  ];
  let restoreAccepted = false;
  const runtime = new SessionRuntime();
  try {
    runtime.restore(entries);
    restoreAccepted = true;
  } catch {
    // The current envelope/domain validators accept this two-entry cycle.
  }
  let error;
  try {
    buildConversationChain(entries);
  } catch (caught) {
    error = caught instanceof Error ? caught.name : String(caught);
  }
  const actual = { restoreAccepted, chainError: error };
  assert.deepEqual(actual, { restoreAccepted: true, chainError: "RangeError" });
  console.log("A-CHAIN-001 cycle-overflow", JSON.stringify(actual));
}

async function restoreStateMismatchDuplicatesHistory() {
  let id = 0;
  const runtime = new SessionRuntime({
    now: () => new Date("2026-09-06T00:00:00.000Z"),
    uuid: () => `restore-state-${++id}`,
  });
  const first = await runtime.append("session-restore-state", "turn-1", {
    type: "turn_started",
  });
  runtime.restoreState({ sequence: 0, lastEntryId: null });
  const second = await runtime.append("session-restore-state", "turn-2", {
    type: "turn_started",
  });
  const actual = {
    firstSequence: first.sequence,
    secondSequence: second.sequence,
    secondParent: second.parentEntryId,
    readSequences: (await runtime.read()).entries.map((entry) => entry.sequence),
  };
  assert.deepEqual(actual, {
    firstSequence: 1,
    secondSequence: 1,
    secondParent: null,
    readSequences: [1, 1],
  });
  console.log("A-RESTORE-003 restore-state-mismatch", JSON.stringify(actual));
}

async function nativeRestoreStateSeedMatrix() {
  const cases = [
    { name: "behind", state: { sequence: 0, lastEntryId: null } },
    { name: "ahead", state: { sequence: 2, lastEntryId: "native-seed-1" } },
    { name: "foreign-parent", state: { sequence: 1, lastEntryId: "foreign-parent" } },
  ];
  const results = [];
  for (const item of cases) {
    const root = await mkdtemp(join(tmpdir(), `pilotdeck-a-restore-state-${item.name}-`));
    const sessionId = `web:restore-state-${item.name}`;
    let storage;
    let reopened;
    try {
      storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
      await storage.transcript.recordSessionEvent(sessionId, "turn-1", { type: "turn_started" });
      await storage.dispose();

      reopened = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
      const restored = await reopened.restore();
      const first = restored.entries.at(-1);
      assert.equal(first?.sequence, 1);
      reopened.events.restoreState(item.state);
      await reopened.transcript.recordSessionEvent(sessionId, "turn-2", { type: "turn_started" });
      await reopened.flush();

      const raw = await reopened.readTranscript();
      const freshRuntime = new SessionRuntime();
      let freshRestoreError;
      try {
        freshRuntime.restore(raw.entries);
      } catch (error) {
        freshRestoreError = error instanceof Error ? error.message : String(error);
      }
      results.push({
        name: item.name,
        seed: item.state,
        rawSequences: raw.entries.map(entry => entry.sequence),
        rawParents: raw.entries.map(entry => entry.parentEntryId ?? null),
        diagnostics: raw.diagnostics.map(diagnostic => diagnostic.code),
        freshRestoreError,
      });
    } finally {
      await reopened?.dispose().catch(() => undefined);
      await storage?.dispose().catch(() => undefined);
      await rm(root, { recursive: true, force: true });
    }
  }
  assert.deepEqual(results.map(result => ({
    name: result.name,
    rawSequences: result.rawSequences,
    rawParents: result.rawParents,
    freshRestoreError: result.freshRestoreError,
  })), [
    {
      name: "behind",
      rawSequences: [1, 1],
      rawParents: [null, null],
      freshRestoreError: "Session event sequence must increase strictly: received 1 after 1.",
    },
    {
      name: "ahead",
      rawSequences: [1, 3],
      rawParents: [null, "native-seed-1"],
      freshRestoreError: undefined,
    },
    {
      name: "foreign-parent",
      rawSequences: [1, 2],
      rawParents: [null, "foreign-parent"],
      freshRestoreError: undefined,
    },
  ]);
  console.log("A-RESTORE-003 native-seed-matrix", JSON.stringify(results));
}

async function nativeRestoreStateDomainBypass() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-restore-domain-bypass-"));
  const sessionId = "web:restore-domain-bypass";
  let storage;
  let reopened;
  try {
    storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    await storage.transcript.recordSessionEvent(sessionId, "turn-1", { type: "turn_started" });
    await storage.transcript.recordSessionEvent(sessionId, "turn-1", {
      type: "compaction_started",
      operationId: "compact-pending",
      messageCount: 1,
    });
    await storage.dispose();

    reopened = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    const restored = await reopened.restore();
    assert.equal(restored.entries.at(-1)?.type, "compaction_started");
    reopened.events.restoreState({ sequence: 0, lastEntryId: null });
    await reopened.transcript.recordTurnResult(sessionId, "turn-1", {
      type: "success",
      sessionId,
      turnId: "turn-1",
      stopReason: "completed",
      usage: {},
      permissionDenials: [],
      turns: 1,
      startedAt: "2026-10-18T00:00:00.000Z",
      completedAt: "2026-10-18T00:00:01.000Z",
    });
    await reopened.flush();
    const raw = await reopened.readTranscript();
    const fileEntries = (await readFile(reopened.transcriptPath, "utf8"))
      .split(/\r?\n/)
      .filter(Boolean)
      .map(line => JSON.parse(line));
    const actual = {
      fileTypes: fileEntries.map(entry => entry.type),
      fileSequences: fileEntries.map(entry => entry.sequence),
      readTypes: raw.entries.map(entry => entry.type),
      readSequences: raw.entries.map(entry => entry.sequence),
      diagnostics: raw.diagnostics.map(diagnostic => diagnostic.code),
    };
    const fresh = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    let freshRestoreError;
    try {
      await fresh.restore();
    } catch (error) {
      freshRestoreError = error instanceof Error ? error.message : String(error);
    } finally {
      await fresh.dispose().catch(() => undefined);
    }
    actual.freshRestoreError = freshRestoreError;
    assert.deepEqual(actual, {
      fileTypes: ["turn_started", "compaction_started", "turn_result"],
      fileSequences: [1, 2, 1],
      readTypes: ["turn_started", "turn_result", "compaction_started"],
      readSequences: [1, 1, 2],
      diagnostics: [],
      freshRestoreError: "Session event sequence must increase strictly: received 1 after 1.",
    });
    console.log("A-RESTORE-003 native-domain-bypass", JSON.stringify(actual));
  } finally {
    await reopened?.dispose().catch(() => undefined);
    await storage?.dispose().catch(() => undefined);
    await rm(root, { recursive: true, force: true });
  }
}

async function nativeCommitOperationIdCrossSessionReuse() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-commit-cross-session-"));
  const sessionId = "web:commit-cross-session";
  let storage;
  let reopened;
  try {
    storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    const input = { value: "same-native-payload" };
    let saves = 0;
    const first = await commitTranscript(storage.transcript, "shared-native-operation", input, () => {
      saves++;
      return storage.transcript.recordSessionMetadata("session-one", "turn-one", { title: "one" });
    });
    const second = await commitTranscript(storage.transcript, "shared-native-operation", input, () => {
      saves++;
      return storage.transcript.recordSessionMetadata("session-two", "turn-two", { title: "two" });
    });
    assert.equal(saves, 1);
    assert.equal(second.receiptId, first.receiptId);
    const liveEntries = (await storage.readTranscript()).entries;
    assert.deepEqual(liveEntries.map(entry => entry.sessionId), ["session-one"]);
    await storage.dispose();

    reopened = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    await reopened.restore();
    let recoveredSaves = 0;
    const recovered = await commitTranscript(reopened.transcript, "shared-native-operation", input, () => {
      recoveredSaves++;
      return reopened.transcript.recordSessionMetadata("session-two", "turn-two", { title: "two" });
    });
    assert.equal(recovered.receiptId, first.receiptId);
    assert.equal(recoveredSaves, 0);
    let conflictSaves = 0;
    await assert.rejects(
      commitTranscript(reopened.transcript, "shared-native-operation", { value: "different-native-payload" }, () => {
        conflictSaves++;
        return reopened.transcript.recordSessionMetadata("session-two", "turn-two", { title: "two" });
      }),
      /payload conflict/,
    );
    assert.equal(conflictSaves, 0);
    const reopenedEntries = (await reopened.readTranscript()).entries;
    const actual = {
      live: {
        saves,
        sameReceipt: second.receiptId === first.receiptId,
        sessions: liveEntries.map(entry => entry.sessionId),
      },
      reopened: {
        recoveredEntries: recovered.entries.length,
        recoveredSaves,
        conflictSaves,
        sessions: reopenedEntries.map(entry => entry.sessionId),
      },
    };
    assert.deepEqual(actual, {
      live: { saves: 1, sameReceipt: true, sessions: ["session-one"] },
      reopened: { recoveredEntries: 1, recoveredSaves: 0, conflictSaves: 0, sessions: ["session-one"] },
    });
    console.log("A-COMMIT-002 native-cross-session-reuse", JSON.stringify(actual));
  } finally {
    await reopened?.dispose().catch(() => undefined);
    await storage?.dispose().catch(() => undefined);
    await rm(root, { recursive: true, force: true });
  }
}

async function commitOperationIdCrossSessionReuse() {
  const writer = new InMemoryTranscriptWriter({ now: () => new Date("2026-09-06T00:00:00.000Z") });
  let saves = 0;
  const input = { value: "same-payload" };
  const first = await commitTranscript(writer, "shared-operation", input, () => {
    saves += 1;
    return writer.recordSessionMetadata("session-one", "turn-one", { title: "one" });
  });
  const second = await commitTranscript(writer, "shared-operation", input, () => {
    saves += 1;
    return writer.recordSessionMetadata("session-two", "turn-two", { title: "two" });
  });
  const actual = { saves, sameReceipt: first.receiptId === second.receiptId, sessions: writer.entries.map((entry) => entry.sessionId) };
  assert.deepEqual(actual, { saves: 1, sameReceipt: true, sessions: ["session-one"] });
  console.log("A-COMMIT-002 cross-session-operation-reuse", JSON.stringify(actual));
}

async function nativeSessionPathCollision() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-session-path-collision-"));
  try {
    const slashSession = "channel/a";
    const dashSession = "channel-a";
    const first = createAgentProjectSessionStorage({
      projectRoot: root,
      pilotHome: root,
      sessionId: slashSession,
    });
    await first.transcript.recordAcceptedInput(slashSession, "turn-a", [
      { role: "user", content: [{ type: "text", text: "from-slash" }] },
    ]);
    await first.dispose();

    const second = createAgentProjectSessionStorage({
      projectRoot: root,
      pilotHome: root,
      sessionId: dashSession,
    });
    const restored = await second.restore();
    const next = await second.events.append(dashSession, "turn-b", {
      type: "session_metadata",
      metadata: { title: "from-dash" },
    });
    const reread = await second.persistence.load();
    const listed = await listProjectSessions({ projectRoot: root, pilotHome: root });
    const searched = await searchNodeSessionHistory({
      projectRoot: root,
      pilotHome: root,
      sessionId: dashSession,
      query: "from-slash",
    });
    const actual = {
      samePath: first.transcriptPath === second.transcriptPath,
      restoredSessionIds: restored.entries.map((entry) => entry.sessionId),
      nextSequence: next.sequence,
      nextParent: next.parentEntryId,
      rereadSessionIds: reread.entries.map((entry) => entry.sessionId),
      listed: listed.map((session) => ({ sessionId: session.sessionId, firstPrompt: session.firstPrompt })),
      searched: searched.matches.map((match) => ({ sessionId: match.sessionId, text: match.text })),
      diagnostics: reread.diagnostics,
    };
    assert.deepEqual(actual, {
      samePath: true,
      restoredSessionIds: [slashSession],
      nextSequence: 2,
      nextParent: restored.entries[0].entryId,
      rereadSessionIds: [slashSession, dashSession],
      listed: [{ sessionId: "channel-a", firstPrompt: "from-slash" }],
      searched: [{ sessionId: slashSession, text: "from-slash" }],
      diagnostics: [],
    });
    console.log("A-SESSIONPATH-001 native-session-path-collision", JSON.stringify(actual));
    await second.dispose();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function nativeSubagentPathCollision() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-subagent-path-collision-"));
  const parentSessionId = "parent-sidechain-collision";
  const slashId = "child/a";
  const dashId = "child-a";
  let parent;
  let first;
  let second;
  try {
    parent = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: parentSessionId });
    const slashSessionId = `${root}::sub::${slashId}`;
    const dashSessionId = `${root}::sub::${dashId}`;
    first = parent.createSidechainStorage({ sessionId: slashSessionId, subagentId: slashId });
    await first.transcript.recordAcceptedInput(slashSessionId, "child-turn-a", [
      { role: "user", content: [{ type: "text", text: "from-child-slash" }] },
    ]);
    await first.dispose();

    second = parent.createSidechainStorage({ sessionId: dashSessionId, subagentId: dashId });
    const restored = await second.restore();
    const next = await second.events.append(dashSessionId, "child-turn-b", {
      type: "session_metadata",
      metadata: { title: "from-child-dash" },
    });
    const reread = await second.persistence.load();
    const actual = {
      samePath: first.transcriptPath === second.transcriptPath,
      restoredSessionIds: restored.entries.map(entry => entry.sessionId),
      nextSequence: next.sequence,
      nextParent: next.parentEntryId,
      rereadSessionIds: reread.entries.map(entry => entry.sessionId),
      diagnostics: reread.diagnostics,
    };
    assert.deepEqual(actual, {
      samePath: true,
      restoredSessionIds: [slashSessionId],
      nextSequence: 2,
      nextParent: restored.entries[0].entryId,
      rereadSessionIds: [slashSessionId, dashSessionId],
      diagnostics: [],
    });
    console.log("A-SESSIONPATH-001 native-subagent-path-collision", JSON.stringify(actual));
  } finally {
    await second?.dispose().catch(() => undefined);
    await first?.dispose().catch(() => undefined);
    await parent?.dispose().catch(() => undefined);
    await rm(root, { recursive: true, force: true });
  }
}

async function nativeSessionPathDeleteCollision() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-session-path-delete-collision-"));
  try {
    await writeFile(join(root, "pilotdeck.yaml"), [
      "schemaVersion: 1",
      "agent:",
      "  model: test/test",
      "model:",
      "  providers:",
      "    test:",
      "      protocol: openai",
      "      url: http://127.0.0.1:1",
      "      apiKey: test",
      "      models:",
      "        test: {}",
      "",
    ].join("\n"), "utf8");
    const slashSession = "channel/a";
    const dashSession = "channel-a";
    const slashStorage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: slashSession });
    await slashStorage.transcript.recordAcceptedInput(slashSession, "turn-a", [
      { role: "user", content: [{ type: "text", text: "from-slash" }] },
    ]);
    await slashStorage.dispose();
    const dashStorage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: dashSession });
    const exists = async (path) => Boolean(await stat(path).catch(() => undefined));
    const before = await exists(dashStorage.transcriptPath);
    const local = createLocalGateway({ projectRoot: root, pilotHome: root, fallbackProjectRoot: root });
    let deleteOutcome = "resolved";
    let deleteError;
    try {
      await local.gateway.deleteSession({ projectKey: root, sessionKey: dashSession });
    } catch (error) {
      deleteOutcome = "rejected";
      deleteError = { code: error?.code, message: error?.message };
    } finally {
      await local.dispose();
    }
    const actual = {
      samePath: slashStorage.transcriptPath === dashStorage.transcriptPath,
      before,
      deleteOutcome,
      deleteError,
      afterSlash: await exists(slashStorage.transcriptPath),
      afterDash: await exists(dashStorage.transcriptPath),
    };
    assert.deepEqual(actual, {
      samePath: true,
      before: true,
      deleteOutcome: "resolved",
      deleteError: undefined,
      afterSlash: false,
      afterDash: false,
    });
    console.log("A-SESSIONPATH-001 native-session-path-delete-collision", JSON.stringify(actual));
    await dashStorage.dispose();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function nativeRecordedForeignIdentity() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-recorded-foreign-identity-"));
  try {
    const sessionId = "session-a";
    const foreignSessionId = "session-b";
    const storage = createAgentProjectSessionStorage({
      projectRoot: root,
      pilotHome: root,
      sessionId,
    });
    await storage.transcript.recordSessionMetadata(sessionId, "turn-a", { title: "a" });
    await storage.flush();
    const first = JSON.parse((await readFile(storage.transcriptPath, "utf8")).trim().split("\n")[0]);
    await storage.transcript.recordEntry({
      ...first,
      sessionId: foreignSessionId,
      turnId: "turn-b",
      sequence: 2,
      entryId: "foreign-entry",
      parentEntryId: first.entryId,
      metadata: { title: "foreign" },
    });
    await storage.flush();
    const loaded = await storage.persistence.load();
    const restored = await createAgentProjectSessionStorage({
      projectRoot: root,
      pilotHome: root,
      sessionId,
    }).restore();
    const actual = {
      loaded: loaded.entries.map((entry) => ({ sessionId: entry.sessionId, turnId: entry.turnId, sequence: entry.sequence })),
      restored: restored.entries.map((entry) => ({ sessionId: entry.sessionId, turnId: entry.turnId, sequence: entry.sequence })),
      diagnostics: loaded.diagnostics,
    };
    assert.deepEqual(actual, {
      loaded: [
        { sessionId, turnId: "turn-a", sequence: 1 },
        { sessionId: foreignSessionId, turnId: "turn-b", sequence: 2 },
      ],
      restored: [
        { sessionId, turnId: "turn-a", sequence: 1 },
        { sessionId: foreignSessionId, turnId: "turn-b", sequence: 2 },
      ],
      diagnostics: [],
    });
    console.log("A-SESSIONPATH-001 native-recorded-foreign-identity", JSON.stringify(actual));
    await storage.dispose();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function turnRunnerDisposeCloseFailure() {
  const transcript = new InMemoryTranscriptWriter();
  let closeCalls = 0;
  transcript.close = async () => {
    closeCalls++;
    throw new Error("transcript close failed");
  };
  let loopDisposeCalls = 0;
  const loop = {
    snapshotFileState: () => ({}),
    async *run() { return { result: { type: "success" }, messages: [] }; },
    async dispose() { loopDisposeCalls++; },
  };
  const runner = new TurnRunner(
    loop,
    transcript,
    undefined,
    undefined,
    undefined,
    { cwd: process.cwd(), transcriptPath: "", collectFileArtifacts: false },
  );
  let error;
  try {
    await runner.dispose();
  } catch (caught) {
    error = { message: caught?.message };
  }
  const actual = { closeCalls, loopDisposeCalls, error };
  assert.deepEqual(actual, {
    closeCalls: 1,
    loopDisposeCalls: 0,
    error: { message: "transcript close failed" },
  });
  console.log("A-DISPOSE-001 transcript-close-skips-loop-dispose", JSON.stringify(actual));
}

async function nativeTurnRunnerDisposeClose() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-native-dispose-"));
  const sessionId = "web:native-dispose";
  let storage;
  try {
    storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    await storage.transcript.recordSessionMetadata(sessionId, "turn-1", { title: "native close" });
    let loopDisposeCalls = 0;
    const loop = {
      snapshotFileState: () => ({}),
      async *run() { return { result: { type: "success" }, messages: [] }; },
      async dispose() { loopDisposeCalls++; },
    };
    const runner = new TurnRunner(
      loop,
      storage.transcript,
      undefined,
      undefined,
      undefined,
      { cwd: root, transcriptPath: storage.transcriptPath, collectFileArtifacts: false },
    );
    await runner.dispose();
    const persisted = await storage.readTranscript();
    const actual = {
      loopDisposeCalls,
      persistedTypes: persisted.entries.map(entry => entry.type),
      diagnostics: persisted.diagnostics,
    };
    assert.deepEqual(actual, {
      loopDisposeCalls: 1,
      persistedTypes: ["session_metadata"],
      diagnostics: [],
    });
    console.log("A-DISPOSE-001 native-close-success", JSON.stringify(actual));
  } finally {
    await storage?.dispose().catch(() => undefined);
    await rm(root, { recursive: true, force: true });
  }
}

async function jsonlWriterAppendFailureCloseBoundary() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-writer-close-failure-"));
  const transcriptPath = join(root, "session.jsonl");
  let appendCalls = 0;
  let closeError;
  let postCloseResolved = false;
  let restoreError;
  try {
    const writer = new JsonlTranscriptWriter({
      path: transcriptPath,
      appendEntry: async (path, entry) => {
        appendCalls++;
        await appendFile(path, `${JSON.stringify(entry)}\n`, "utf8");
        if (appendCalls === 1) throw new Error("append acknowledged after physical write");
      },
    });
    await assert.rejects(
      () => writer.recordSessionMetadata("session-writer-close", "turn-1", { title: "first" }),
      /append acknowledged after physical write/,
    );
    await writer.recordSessionMetadata("session-writer-close", "turn-2", { title: "second" });
    await writer.close().then(undefined, error => { closeError = error?.message; });
    await writer.recordSessionMetadata("session-writer-close", "turn-3", { title: "after-close" });
    postCloseResolved = true;
    const readResult = await readTranscript(transcriptPath);
    try {
      const restored = new SessionRuntime();
      restored.restore(readResult.entries);
    } catch (error) {
      restoreError = error?.message;
    }
    const actual = {
      appendCalls,
      physicalTypes: readResult.entries.map(entry => entry.type),
      physicalSequences: readResult.entries.map(entry => entry.sequence),
      physicalParents: readResult.entries.map(entry => entry.parentEntryId ?? null),
      diagnostics: readResult.diagnostics,
      closeError,
      postCloseResolved,
      restoreError,
    };
    assert.deepEqual(actual, {
      appendCalls: 2,
      physicalTypes: ["session_metadata", "session_metadata"],
      physicalSequences: [1, 1],
      physicalParents: [null, null],
      diagnostics: [],
      closeError: undefined,
      postCloseResolved: true,
      restoreError: "Session event sequence must increase strictly: received 1 after 1.",
    });
    console.log("A-DISPOSE-001 jsonl-append-failure-close-boundary", JSON.stringify(actual));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function factoryDisposeComposition() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-factory-dispose-"));
  try {
    const sessionId = "session-factory-dispose";
    const storage = createAgentProjectSessionStorage({
      projectRoot: root,
      pilotHome: root,
      sessionId,
    });
    const originalStorageDispose = storage.dispose.bind(storage);
    let storageDisposeCalls = 0;
    storage.dispose = async () => {
      storageDisposeCalls++;
      await originalStorageDispose();
    };
    const transcript = new InMemoryTranscriptWriter();
    let transcriptCloseCalls = 0;
    transcript.close = async () => {
      transcriptCloseCalls++;
      throw new Error("transcript close failed");
    };
    let loopDisposeCalls = 0;
    let configuredDisposerCalls = 0;
    const { session, handle } = createAgentSessionWithStorage({
      sessionId,
      config: {
        provider: "test",
        model: "test",
        cwd: root,
        permissionMode: "default",
        permissionContext: {
          mode: "default",
          cwd: root,
          additionalWorkingDirectories: [],
          canPrompt: false,
          bypassAvailable: false,
          rules: { allow: [], deny: [], ask: [] },
        },
      },
      dependencies: {
        router: {},
        tools: { registry: { list: () => [] } },
      },
      storage,
      transcript,
      __agentLoopFactory: () => ({
        snapshotFileState: () => ({}),
        async *run() { return { result: { type: "success" }, messages: [] }; },
        async dispose() { loopDisposeCalls++; },
      }),
      __configure: () => async () => {
        configuredDisposerCalls++;
      },
    });

    let handleError;
    try {
      await handle.dispose();
    } catch (error) {
      handleError = { message: error?.message };
    }
    const afterHandle = {
      handleState: handle.state,
      configuredDisposerCalls,
      storageDisposeCalls,
      transcriptCloseCalls,
      loopDisposeCalls,
      error: handleError,
    };

    let sessionError;
    try {
      await session.dispose();
    } catch (error) {
      sessionError = { message: error?.message };
    }
    const actual = {
      afterHandle,
      afterSession: {
        transcriptCloseCalls,
        loopDisposeCalls,
        error: sessionError,
      },
    };
    assert.deepEqual(actual, {
      afterHandle: {
        handleState: "disposed",
        configuredDisposerCalls: 1,
        storageDisposeCalls: 1,
        transcriptCloseCalls: 0,
        loopDisposeCalls: 0,
        error: undefined,
      },
      afterSession: {
        transcriptCloseCalls: 1,
        loopDisposeCalls: 0,
        error: { message: "transcript close failed" },
      },
    });
    console.log("A-DISPOSE-001 factory-composition", JSON.stringify(actual));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function activeHandleDisposeNative() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-active-dispose-"));
  const sessionId = "web:active-dispose-native";
  const turnId = "turn-active-dispose-native";
  let storage;
  try {
    storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    let entered;
    const started = new Promise(resolve => { entered = resolve; });
    let abortObserved = false;
    let loopDisposed = 0;
    const loop = {
      snapshotFileState: () => ({}),
      async *run(options) {
        entered();
        await new Promise(resolve => {
          if (options.execution.abortSignal.aborted) { abortObserved = true; resolve(); return; }
          options.execution.abortSignal.addEventListener("abort", () => { abortObserved = true; resolve(); }, { once: true });
        });
        return {
          result: {
            type: "aborted",
            sessionId,
            turnId,
            stopReason: "aborted_streaming",
            usage: {},
            permissionDenials: [],
            turns: 1,
            startedAt: "2026-10-18T00:00:00.000Z",
            completedAt: "2026-10-18T00:00:01.000Z",
          },
          messages: options.turn.messages,
        };
      },
      async dispose() { loopDisposed++; },
    };
    const { handle } = createAgentSessionWithStorage({
      sessionId,
      config: {
        provider: "test",
        model: "test",
        cwd: root,
        permissionMode: "default",
        permissionContext: {
          mode: "default",
          cwd: root,
          additionalWorkingDirectories: [],
          canPrompt: false,
          bypassAvailable: false,
          rules: { allow: [], deny: [], ask: [] },
        },
      },
      dependencies: {
        router: {},
        tools: { registry: { list: () => [] } },
      },
      storage,
      transcript: storage.transcript,
      __agentLoopFactory: () => loop,
    });
    const events = [];
    const submit = (async () => {
      for await (const event of handle.submit({ type: "text", text: "active dispose" }, { turnId })) events.push(event.type);
    })();
    await entered;
    const before = { handleState: handle.state, abortObserved, loopDisposed };
    let disposeError;
    const disposeStarted = Date.now();
    try { await handle.dispose("audit-active-dispose"); } catch (error) { disposeError = error?.message; }
    const disposeElapsedMs = Date.now() - disposeStarted;
    await submit;
    const persisted = await storage.readTranscript();
    const actual = {
      before,
      after: { handleState: handle.state, abortObserved, loopDisposed, disposeError, disposeElapsedMs },
      events,
      persistedTypes: persisted.entries.map(entry => entry.type),
      persistedTurnResults: persisted.entries.filter(entry => entry.type === "turn_result").map(entry => ({
        turnId: entry.turnId, resultType: entry.result.type, stopReason: entry.result.stopReason,
      })),
      diagnostics: persisted.diagnostics,
    };
    console.log("A-DISPOSE-001 active-handle-native", JSON.stringify(actual));
    assert.deepEqual(actual.before, { handleState: "active", abortObserved: false, loopDisposed: 0 });
    assert.equal(actual.after.handleState, "disposed");
    assert.equal(actual.after.abortObserved, true);
    assert.equal(actual.after.loopDisposed, 0);
    assert.equal(actual.disposeError, undefined);
    assert.equal(actual.events.includes("turn_completed"), true);
    assert.deepEqual(actual.persistedTurnResults, [{ turnId, resultType: "aborted", stopReason: "aborted_streaming" }]);
    assert.deepEqual(actual.diagnostics, []);
  } finally {
    await storage?.dispose().catch(() => undefined);
    await rm(root, { recursive: true, force: true });
  }
}

async function agentHandleQueueMaintenanceLifecycle() {
  const pending = [];
  const calls = [];
  const fakeSessionId = "agent-handle-lifecycle";
  let failQueuedStart = true;
  let releaseAdmission;
  const admissionGate = new Promise(resolve => { releaseAdmission = resolve; });
  let blockAdmission = true;
  const session = {
    sessionId: fakeSessionId,
    pendingTurns: () => pending.map(turn => ({ ...turn })),
    get pendingTurnCount() { return pending.length; },
    async enqueueTurn(turn) {
      calls.push(`enqueue:${turn.itemId}`);
      if (blockAdmission) await admissionGate;
      pending.push({ ...turn });
    },
    submitQueuedTurn(turn) {
      calls.push(`submit:${turn.itemId}`);
      return (async function* () {
        if (failQueuedStart) {
          failQueuedStart = false;
          throw new Error("queued stream unavailable");
        }
        pending.shift();
        yield { type: "turn_completed", sessionId: fakeSessionId, turnId: turn.turnId };
      })();
    },
    async discardQueuedTurns(reason) {
      calls.push(`discard:${reason}`);
      pending.length = 0;
    },
    abort(reason) { calls.push(`abort:${reason ?? ""}`); },
    snapshot: () => ({}),
    snapshotForRuntimeReload: () => ({}),
    async *replay() {},
  };
  const errors = [];
  const handle = new AgentHandle(session, {
    onQueuedTurnError: (error, turn) => {
      errors.push({ message: error.message, itemId: turn.itemId });
    },
  });

  blockAdmission = false;
  const first = await handle.followup({ type: "text", text: "first" }, {
    itemId: "item-first", turnId: "turn-first",
  });
  await new Promise(resolve => setImmediate(resolve));
  const afterFailure = {
    first,
    errors: [...errors],
    pending: handle.pendingTurns().map(turn => turn.itemId),
    idle: handle.state,
  };
  assert.deepEqual(afterFailure, {
    first: { itemId: "item-first", turnId: "turn-first" },
    errors: [{ message: "queued stream unavailable", itemId: "item-first" }],
    pending: ["item-first"],
    idle: "active",
  });

  await handle.followup({ type: "text", text: "second" }, {
    itemId: "item-second", turnId: "turn-second",
  });
  await handle.whenIdle();
  const afterWake = {
    pending: handle.pendingTurns().map(turn => turn.itemId),
    submits: calls.filter(call => call.startsWith("submit:")),
  };
  assert.deepEqual(afterWake, {
    pending: [],
    submits: ["submit:item-first", "submit:item-first", "submit:item-second"],
  });

  blockAdmission = true;
  const blockedEnqueue = handle.followup({ type: "text", text: "blocked" }, {
    itemId: "item-blocked", turnId: "turn-blocked",
  });
  await new Promise(resolve => setImmediate(resolve));
  const maintenance = handle.runMaintenance(async signal => {
    await new Promise((resolve, reject) => {
      if (signal.aborted) { reject(signal.reason); return; }
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    });
    return "unexpected";
  });
  const disposal = handle.dispose("lifecycle-dispose");
  releaseAdmission();
  await blockedEnqueue;
  await assert.rejects(maintenance);
  await disposal;
  const afterDispose = {
    state: handle.state,
    pending: handle.pendingTurns().map(turn => turn.itemId),
    calls,
  };
  assert.equal(afterDispose.state, "disposed");
  assert.deepEqual(afterDispose.pending, []);
  assert.equal(afterDispose.calls.includes("discard:agent_disposed"), true);
  console.log("A-M01-M04-agent-handle-queue-maintenance", JSON.stringify({
    afterFailure,
    afterWake,
    afterDispose: { state: afterDispose.state, pending: afterDispose.pending, calls: afterDispose.calls },
  }));
}

async function gatewayEventSinkReplayInterleave() {
  const coordinator = new GatewayTurnEventCoordinator({
    replayStore: undefined,
  });
  const oldEvents = [];
  const newEvents = [];
  coordinator.start("web:event-interleave", "run-old", event => {
    oldEvents.push(event);
    throw new Error("live sink unavailable");
  });
  let emitError;
  try {
    coordinator.emit("web:event-interleave", { type: "assistant_text_delta", text: "old-live" });
  } catch (error) {
    emitError = { message: error?.message };
  }
  const afterSinkFailure = coordinator.snapshot({ sessionKey: "web:event-interleave" });
  assert.deepEqual(afterSinkFailure, {
    active: true,
    sessionKey: "web:event-interleave",
    runId: "run-old",
    events: [{ type: "assistant_text_delta", text: "old-live", runId: "run-old" }],
  });
  assert.deepEqual(oldEvents, [{ type: "assistant_text_delta", text: "old-live", runId: "run-old" }]);

  coordinator.start("web:event-interleave", "run-new", event => { newEvents.push(event); });
  const oldTaggedLate = coordinator.emit("web:event-interleave", {
    type: "assistant_text_delta", text: "old-tagged-late", runId: "run-old",
  });
  const newUntagged = coordinator.emit("web:event-interleave", {
    type: "assistant_text_delta", text: "new-untagged",
  });
  const afterNewRun = coordinator.snapshot({ sessionKey: "web:event-interleave" });
  assert.equal(oldTaggedLate, true);
  assert.equal(newUntagged, true);
  assert.deepEqual(newEvents, [
    { type: "assistant_text_delta", text: "old-tagged-late", runId: "run-old" },
    { type: "assistant_text_delta", text: "new-untagged", runId: "run-new" },
  ]);
  assert.deepEqual(afterNewRun, {
    active: true,
    sessionKey: "web:event-interleave",
    runId: "run-new",
    events: [
      { type: "assistant_text_delta", text: "old-tagged-late", runId: "run-old" },
      { type: "assistant_text_delta", text: "new-untagged", runId: "run-new" },
    ],
  });

  coordinator.retainTerminal("web:event-interleave", "run-new");
  const lateAfterTerminal = coordinator.emit("web:event-interleave", {
    type: "assistant_text_delta", text: "after-terminal",
  });
  assert.equal(lateAfterTerminal, false);
  const actual = {
    emitError,
    afterSinkFailure,
    oldTaggedLate,
    newUntagged,
    newEvents,
    afterNewRun,
    lateAfterTerminal,
    terminalSnapshot: coordinator.snapshot({ sessionKey: "web:event-interleave" }),
  };
  assert.equal(actual.emitError?.message, "live sink unavailable");
  assert.equal(actual.terminalSnapshot.terminal, true);
  console.log("A-M04-X11-gateway-event-sink-replay-interleave", JSON.stringify(actual));
  coordinator.dispose();
}

async function scopeOwnershipAndChildTranscriptBoundary() {
  const parentTranscript = new InMemoryTranscriptWriter();
  const parentRecorder = new AgentSessionEventRecorder(parentTranscript);
  const parentScope = AgentRuntimeScope.createRoot({
    router: {},
    permission: {},
    toolRegistry: { list: () => [] },
    toolScheduler: {},
  });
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
    { sessionId: "parent-scope" },
  );
  const childTranscript = new InMemoryTranscriptWriter();
  const childToolPort = {
    list: () => [],
    async executeAll(calls) {
      return calls.map(call => ({
        type: "success",
        toolCallId: call.id,
        toolName: call.name,
        content: [{ type: "text", text: "child-tool-result" }],
        startedAt: "now",
        completedAt: "now",
      }));
    },
  };
  const resources = new AgentSessionRuntimeBundle({
    sessionId: "child-scope",
    config: {
      provider: "test",
      model: "test",
      cwd: process.cwd(),
      permissionMode: "default",
      permissionContext: {
        mode: "default",
        cwd: process.cwd(),
        additionalWorkingDirectories: [],
        canPrompt: false,
        bypassAvailable: false,
        rules: { allow: [], deny: [], ask: [] },
      },
    },
    transcript: childTranscript,
    dependencies: {
      router: {},
      scope: parentScope,
      context: inheritedContext,
      auditRecorder: inheritedAudit,
      ports: {
        model: {
          async prepare({ request }) {
            return { request, provider: request.provider, model: request.model };
          },
          async *stream() {
            yield { type: "message_end", finishReason: "stop" };
          },
        },
        tools: childToolPort,
      },
      tools: { registry: { list: () => [] } },
    },
  }).compose();

  let ownedReconnectDisposals = 0;
  const reconnect = createNativeInteractionReconnectPort();
  const nativeDispose = reconnect.dispose.bind(reconnect);
  reconnect.dispose = () => {
    ownedReconnectDisposals++;
    nativeDispose();
  };
  const ownedResources = new AgentSessionRuntimeBundle({
    sessionId: "owned-reconnect-scope",
    config: {
      provider: "test",
      model: "test",
      cwd: process.cwd(),
      permissionMode: "default",
      permissionContext: {
        mode: "default",
        cwd: process.cwd(),
        additionalWorkingDirectories: [],
        canPrompt: false,
        bypassAvailable: false,
        rules: { allow: [], deny: [], ask: [] },
      },
    },
    dependencies: { router: {}, interactionReconnect: reconnect, tools: { registry: { list: () => [] } } },
    ownedInteractionReconnect: true,
  }).compose();

  try {
    await parentRecorder.startTurn("parent-scope", "parent-turn");
    await resources.eventRecorder.startTurn("child-scope", "child-turn");
    await resources.context.prepareForModel({
      sessionId: "child-scope",
      turnId: "child-turn",
      cwd: process.cwd(),
      provider: "test",
      model: "test",
      permissionMode: "default",
      additionalWorkingDirectories: [],
      messages: [],
      tools: [],
    });
    const model = resources.dependencies.ports.model;
    const execution = { sessionId: "child-scope", turnId: "child-turn", runId: "child-run" };
    const prepared = await model.prepare({ request: { provider: "test", model: "test", messages: [], tools: [] }, context: execution });
    for await (const _event of model.stream({ prepared, context: execution })) {}
    await resources.dependencies.auditRecorder.recordPermissionStarted({
      type: "permission_started", operationId: "child-call", sessionId: "child-scope", turnId: "child-turn",
      toolCallId: "child-call", toolName: "lookup", mode: "default", createdAt: "now",
    });
    await resources.dependencies.auditRecorder.recordPermission({
      type: "permission", operationId: "child-call", sessionId: "child-scope", turnId: "child-turn",
      toolCallId: "child-call", toolName: "lookup", mode: "default", decision: "allow",
      reason: { type: "runtime", message: "probe" }, createdAt: "now",
    });
    await resources.dependencies.ports.tools.executeAll(
      [{ id: "child-call", name: "lookup", input: {} }],
      { cwd: process.cwd() },
      execution,
    );
    const injectedScopeStateBeforeDispose = parentScope.state;
    await resources.dispose();
    const injectedScopeStateAfterDispose = parentScope.state;
    await ownedResources.dispose();
    await ownedResources.dispose();
    const actual = {
      injectedScopeStateBeforeDispose,
      injectedScopeStateAfterDispose,
      ownedReconnectDisposals,
      parentTranscriptTypes: parentTranscript.entries.map(entry => entry.type),
      childTranscriptTypes: childTranscript.entries.map(entry => entry.type),
      childSessionIds: childTranscript.entries.map(entry => entry.sessionId),
    };
    assert.equal(actual.injectedScopeStateBeforeDispose, "active");
    assert.equal(actual.injectedScopeStateAfterDispose, "active");
    assert.equal(actual.ownedReconnectDisposals, 1);
    assert.deepEqual(actual.parentTranscriptTypes, ["turn_started"]);
    assert.deepEqual(actual.childSessionIds.every(sessionId => sessionId === "child-scope"), true);
    assert.deepEqual(actual.childTranscriptTypes, [
      "turn_started", "step_started", "context_snapshot", "model_request", "model_stream_event",
      "permission_started", "permission_completed", "tool_call", "tool_result", "step_completed",
    ]);
    console.log("A-SCOPE-001 ownership-child-transcript-boundary", JSON.stringify(actual));
  } finally {
    await ownedResources.dispose().catch(() => undefined);
    await resources.dispose().catch(() => undefined);
    await parentScope.dispose();
  }
}

async function nativeStorageCrossProcessRace() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-native-cross-process-"));
  try {
    const projectRoot = join(root, "project");
    const pilotHome = join(root, "pilot-home");
    await mkdir(projectRoot, { recursive: true });
    const sessionId = "web:s_native_cross_process";
    const storageModule = join(process.cwd(), "src/session/storage/ProjectSessionStorage.ts");
    const childSource = (turnId) => `
      import { createAgentProjectSessionStorage } from ${JSON.stringify(storageModule)};
      const storage = createAgentProjectSessionStorage({
        projectRoot: ${JSON.stringify(projectRoot)},
        pilotHome: ${JSON.stringify(pilotHome)},
        sessionId: ${JSON.stringify(sessionId)},
        now: () => new Date("2026-10-18T00:00:00.000Z"),
      });
      await storage.transcript.recordSessionMetadata(${JSON.stringify(sessionId)}, ${JSON.stringify(turnId)}, { title: ${JSON.stringify(turnId)} });
      await storage.dispose();
    `;
    const runChild = (turnId) => new Promise((resolve) => {
      const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "--eval", childSource(turnId)], {
        cwd: process.cwd(),
        env: process.env,
        stdio: ["ignore", "pipe", "pipe"],
      });
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (chunk) => { stdout += chunk; });
      child.stderr.on("data", (chunk) => { stderr += chunk; });
      child.on("close", (code, signal) => resolve({ code, signal, stdout, stderr }));
    });
    const children = await Promise.all([runChild("child-a"), runChild("child-b")]);
    assert.deepEqual(children.map((child) => child.code), [0, 0]);
    const storage = createAgentProjectSessionStorage({ projectRoot, pilotHome, sessionId });
    const raw = await readTranscript(storage.transcriptPath);
    let restoreError;
    try {
      await storage.restore();
    } catch (error) {
      restoreError = error?.code ?? error?.message;
    } finally {
      await storage.dispose();
    }
    const actual = {
      childCodes: children.map((child) => child.code),
      rawDiagnostics: raw.diagnostics.map((diagnostic) => diagnostic.code),
      rawSequences: raw.entries.map((entry) => entry.sequence),
      rawTitles: raw.entries.map((entry) => entry.metadata?.title),
      restoreError,
    };
    assert.deepEqual({ ...actual, rawTitles: [...actual.rawTitles].sort() }, {
      childCodes: [0, 0],
      rawDiagnostics: [],
      rawSequences: [1, 1],
      rawTitles: ["child-a", "child-b"],
      restoreError: "sequence_not_increasing",
    });
    console.log("A-PERSIST-001-native-storage-cross-process", JSON.stringify(actual));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function gatewayLiveOwnerCrossProcessLateTerminal() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-gateway-live-owner-late-"));
  const registryPath = join(root, "registry.json");
  const readyPath = join(root, "old-owner.ready");
  const releasePath = join(root, "old-owner.release");
  const resultPath = join(root, "old-owner.result.json");
  const registryModule = join(process.cwd(), "src/gateway/run/RunRegistry.ts");
  const input = {
    projectKey: root,
    sessionKey: "gateway-live-owner",
    runId: "gateway-live-owner-run",
    requestMaterial: "late-terminal-probe",
  };
  const childSource = `
    import { access, writeFile } from "node:fs/promises";
    import { FileRunRegistry } from ${JSON.stringify(registryModule)};
    const registry = new FileRunRegistry(${JSON.stringify(registryPath)});
    const input = ${JSON.stringify(input)};
    await registry.accept(input);
    await registry.append({ ...input, event: { type: "input_accepted", runId: input.runId } });
    await writeFile(${JSON.stringify(readyPath)}, "ready", "utf8");
    while (true) {
      try { await access(${JSON.stringify(releasePath)}); break; } catch {}
      await new Promise(resolve => setTimeout(resolve, 5));
    }
    let lateError;
    try {
      await registry.append({ ...input, event: { type: "turn_completed", runId: input.runId, usage: {}, finishReason: "completed" } });
    } catch (error) {
      lateError = { code: error?.code, message: error?.message };
    }
    await writeFile(${JSON.stringify(resultPath)}, JSON.stringify({ lateError }), "utf8");
  `;
  const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "--eval", childSource], {
    stdio: ["ignore", "ignore", "pipe"],
  });
  const closed = new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code, signal) => resolve({ code, signal }));
  });
  void closed.catch(() => undefined);
  const watchdog = setTimeout(() => child.kill("SIGKILL"), 10_000);
  let stderr = "";
  child.stderr?.on("data", chunk => { stderr += String(chunk); });
  const waitForPath = async path => {
    for (let attempt = 0; attempt < 200; attempt += 1) {
      try { await stat(path); return; } catch {}
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    throw new Error(`Timed out waiting for ${path}`);
  };
  try {
    await waitForPath(readyPath);
    const newOwner = new FileRunRegistry(registryPath);
    const before = await newOwner.get(input);
    assert.equal(before?.ownerPid, child.pid);
    assert.equal(before?.state, "running");
    process.kill(child.pid, 0);
    await newOwner.append({ ...input, event: {
      type: "turn_completed",
      runId: input.runId,
      usage: {},
      finishReason: "completed",
    } });
    await writeFile(releasePath, "release", "utf8");
    const { code } = await closed;
    assert.equal(code, 0, stderr);
    const oldOwnerResult = JSON.parse(await readFile(resultPath, "utf8"));
    const finalRecord = await newOwner.get(input);
    const finalEvents = await newOwner.events(input);
    const actual = {
      childCode: code,
      observerWasOwner: process.pid === before.ownerPid,
      ownerPidMatchesChild: finalRecord?.ownerPid === child.pid,
      ownerPid: finalRecord?.ownerPid,
      state: finalRecord?.state,
      lastSeq: finalRecord?.lastSeq,
      eventTypes: finalEvents.map(entry => entry.event.type),
      lateError: oldOwnerResult.lateError,
    };
    assert.equal(typeof actual.ownerPid, "number");
    assert.equal(actual.state, "completed");
    assert.equal(actual.lastSeq, 2);
    assert.deepEqual(actual.eventTypes, ["input_accepted", "turn_completed"]);
    assert.equal(actual.lateError.code, "terminal");
    console.log("A-GATEWAY-001 live-owner-cross-process-late-terminal", JSON.stringify(actual));
  } finally {
    clearTimeout(watchdog);
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    await closed.catch(() => undefined);
    await rm(root, { recursive: true, force: true });
  }
}

async function gatewayRegistrySigkillRecoveryMatrix() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-registry-sigkill-"));
  const registryModule = join(process.cwd(), "src/gateway/run/RunRegistry.ts");
  const cases = [];
  try {
    for (const phase of ["accepted", "running"]) {
      const registryPath = join(root, `${phase}.json`);
      const readyPath = join(root, `${phase}.ready`);
      const input = { sessionKey: "sigkill-session", runId: `sigkill-${phase}`, requestMaterial: phase };
      const source = `
        import { writeFile } from "node:fs/promises";
        import { FileRunRegistry } from ${JSON.stringify(registryModule)};
        const registry = new FileRunRegistry(${JSON.stringify(registryPath)});
        const input = ${JSON.stringify(input)};
        await registry.accept(input);
        if (${JSON.stringify(phase)} === "running") {
          await registry.append({ ...input, event: { type: "input_accepted", runId: input.runId } });
        }
        await writeFile(${JSON.stringify(readyPath)}, "ready", "utf8");
        setInterval(() => {}, 1000);
      `;
      const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "--eval", source], {
        stdio: ["ignore", "ignore", "pipe"],
      });
      const closed = new Promise((resolve, reject) => {
        child.once("error", reject);
        child.once("close", (code, signal) => resolve({ code, signal }));
      });
      void closed.catch(() => undefined);
      let stderr = "";
      child.stderr.on("data", chunk => { stderr += String(chunk); });
      const watchdog = setTimeout(() => child.kill("SIGKILL"), 10_000);
      try {
        let ready = false;
        for (let attempt = 0; attempt < 300; attempt++) {
          try { await stat(readyPath); ready = true; break; } catch (error) {
            if (error.code !== "ENOENT") throw error;
          }
          if (child.exitCode !== null || child.signalCode !== null) throw new Error(`Registry owner exited before ready: ${stderr}`);
          await new Promise(resolve => setTimeout(resolve, 10));
        }
        assert.equal(ready, true, `Registry ${phase} owner did not become ready: ${stderr}`);
        const observer = new FileRunRegistry(registryPath);
        const before = await observer.get(input);
        assert.equal(before?.state, phase);
        assert.equal(before?.ownerPid, child.pid);
        assert.equal(child.kill("SIGKILL"), true);
        const exit = await closed;
        assert.deepEqual(exit, { code: null, signal: "SIGKILL" });
        const afterKillBeforeRecovery = await observer.get(input);
        const restarted = new FileRunRegistry(registryPath);
        const afterRecovery = await restarted.get(input);
        await observer.markOrphansInterrupted();
        const afterRepeatedRecovery = await observer.get(input);
        assert.equal(afterRepeatedRecovery?.revision, afterRecovery?.revision);
        const duplicate = await restarted.accept(input);
        let lateCode;
        try {
          await restarted.append({ ...input, event: { type: "turn_completed", runId: input.runId, usage: {}, finishReason: "completed" } });
        } catch (error) { lateCode = error.code; }
        const events = await restarted.events(input);
        const actual = {
          phase,
          exit,
          afterKillBeforeRecovery: afterKillBeforeRecovery?.state,
          recoveredState: afterRecovery?.state,
          revisionDelta: afterRecovery.revision - before.revision,
          duplicate: duplicate.duplicate,
          duplicateState: duplicate.record.state,
          hasResult: afterRecovery.result !== undefined,
          eventTypes: events.map(entry => entry.event.type),
          lateCode,
        };
        assert.deepEqual(actual, {
          phase, exit: { code: null, signal: "SIGKILL" }, afterKillBeforeRecovery: phase,
          recoveredState: "interrupted", revisionDelta: 1, duplicate: true, duplicateState: "interrupted",
          hasResult: false, eventTypes: phase === "running" ? ["input_accepted"] : [], lateCode: "terminal",
        });
        cases.push(actual);
      } finally {
        clearTimeout(watchdog);
        if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
        await closed.catch(() => undefined);
      }
    }
    console.log("A-GATEWAY-001 sigkill-recovery-matrix", JSON.stringify(cases));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function gatewayWsSigkillRecoveryMatrix() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-gateway-ws-sigkill-"));
  const modulePath = path => join(process.cwd(), path);
  const cases = [];
  try {
    for (const phase of ["accepted", "running"]) {
      const registryPath = join(root, `${phase}.json`);
      const readyPath = join(root, `${phase}.ready.json`);
      const input = {
        projectKey: root, sessionKey: `ws-sigkill-${phase}`, runId: `ws-sigkill-${phase}`,
        channelKey: "test", message: "hold this turn",
      };
      const source = `
        import { writeFile } from "node:fs/promises";
        import { FileRunRegistry } from ${JSON.stringify(modulePath("src/gateway/run/RunRegistry.ts"))};
        import { SessionRouter } from ${JSON.stringify(modulePath("src/gateway/SessionRouter.ts"))};
        import { InProcessGateway } from ${JSON.stringify(modulePath("src/gateway/client/InProcessGateway.ts"))};
        import { startGatewayServer } from ${JSON.stringify(modulePath("src/gateway/server/GatewayServer.ts"))};
        const session = {
          async *submit(_input, options = {}) {
            if (${JSON.stringify(phase)} === "running") {
              yield { type: "input_accepted", sessionId: ${JSON.stringify(input.sessionKey)}, turnId: options.turnId, messages: [] };
            }
            await new Promise(() => {});
          },
          abort() {},
        };
        const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => session });
        const gateway = new InProcessGateway(router, { runRegistry: new FileRunRegistry(${JSON.stringify(registryPath)}) });
        const server = await startGatewayServer({ gateway, host: "127.0.0.1", port: 0, token: "a-ws-sigkill-token" });
        await writeFile(${JSON.stringify(readyPath)}, JSON.stringify({ wsUrl: server.wsUrl, token: server.token }), "utf8");
      `;
      const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "--eval", source], {
        stdio: ["ignore", "ignore", "pipe"],
      });
      const closed = new Promise((resolve, reject) => {
        child.once("error", reject);
        child.once("close", (code, signal) => resolve({ code, signal }));
      });
      void closed.catch(() => undefined);
      let stderr = "";
      child.stderr.on("data", chunk => { stderr += String(chunk); });
      const watchdog = setTimeout(() => child.kill("SIGKILL"), 20_000);
      let ownerClient, observerClient, recoveredClient, observerServer, recoveredServer;
      let observerGateway, recoveredGateway, observerRouter, recoveredRouter, drain;
      try {
        let address;
        for (let attempt = 0; attempt < 500; attempt++) {
          try { address = JSON.parse(await readFile(readyPath, "utf8")); break; } catch (error) {
            if (error.code !== "ENOENT") throw error;
          }
          if (child.exitCode !== null || child.signalCode !== null) throw new Error(`Gateway owner exited: ${stderr}`);
          await new Promise(resolve => setTimeout(resolve, 10));
        }
        assert.ok(address, `Gateway owner did not become ready: ${stderr}`);
        ownerClient = new GatewayWsClient({ url: address.wsUrl, token: address.token, clientName: "sdk" });
        await ownerClient.connect();
        const ownerRemote = new RemoteGateway(ownerClient);
        const liveTypes = [];
        drain = (async () => {
          try {
            for await (const event of ownerRemote.submitTurn(input)) liveTypes.push(event.type);
            return { rejected: false };
          } catch (error) {
            return { rejected: true, message: error.message };
          }
        })();
        let before;
        for (let attempt = 0; attempt < 300; attempt++) {
          before = await ownerRemote.runGet(input);
          if (before?.state === phase && (phase === "accepted" || liveTypes.includes("input_accepted"))) break;
          await new Promise(resolve => setTimeout(resolve, 10));
        }
        assert.equal(before?.state, phase);
        assert.deepEqual(liveTypes, phase === "running" ? ["input_accepted"] : []);
        const ownerRecord = await new FileRunRegistry(registryPath).get(input);
        assert.equal(ownerRecord?.ownerPid, child.pid);
        assert.equal("ownerPid" in before, false);
        assert.equal("requestMaterial" in before, false);

        let restartExecutions = 0;
        const unexpectedSession = {
          async *submit() { restartExecutions++; throw new Error("Duplicate must not execute"); },
          abort() {},
        };
        observerRouter = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => unexpectedSession });
        observerGateway = new InProcessGateway(observerRouter, { runRegistry: new FileRunRegistry(registryPath) });
        observerServer = await startGatewayServer({ gateway: observerGateway, host: "127.0.0.1", port: 0, token: "a-ws-observer-token" });
        observerClient = new GatewayWsClient({ url: observerServer.wsUrl, token: observerServer.token, clientName: "sdk" });
        await observerClient.connect();
        const observerRemote = new RemoteGateway(observerClient);
        assert.equal((await observerRemote.runGet(input))?.state, phase);

        assert.equal(child.kill("SIGKILL"), true);
        const exit = await closed;
        assert.deepEqual(exit, { code: null, signal: "SIGKILL" });
        const disconnected = await drain;
        assert.equal(disconnected.rejected, true);
        assert.deepEqual(liveTypes, phase === "running" ? ["input_accepted"] : []);
        const afterKill = await observerRemote.runGet(input);
        assert.equal(afterKill?.state, phase);

        recoveredRouter = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => unexpectedSession });
        recoveredGateway = new InProcessGateway(recoveredRouter, { runRegistry: new FileRunRegistry(registryPath) });
        recoveredServer = await startGatewayServer({ gateway: recoveredGateway, host: "127.0.0.1", port: 0, token: "a-ws-recovered-token" });
        recoveredClient = new GatewayWsClient({ url: recoveredServer.wsUrl, token: recoveredServer.token, clientName: "sdk" });
        await recoveredClient.connect();
        const remote = new RemoteGateway(recoveredClient);
        const recovered = await remote.runGet(input);
        assert.equal(recovered?.state, "interrupted");
        assert.equal(recovered?.result, undefined);
        assert.deepEqual(await remote.runReattach(input), recovered);
        const events = await remote.runEvents({ ...input, afterSeq: 0, limit: 1 });
        assert.deepEqual(events.events.map(entry => ({ seq: entry.seq, type: entry.event.type })),
          phase === "running" ? [{ seq: 1, type: "input_accepted" }] : []);
        assert.deepEqual(await remote.runEvents({ ...input, afterSeq: recovered.lastSeq }), { events: [] });
        assert.deepEqual(await remote.runEvents({ ...input, afterSeq: recovered.lastSeq + 1 }),
          { events: [], nextSeq: recovered.lastSeq, gap: true });
        const replay = [];
        for await (const event of remote.submitTurn(input)) replay.push(event);
        assert.deepEqual(replay, events.events.map(entry => entry.event));
        const conflict = [];
        for await (const event of remote.submitTurn({ ...input, message: "different request" })) conflict.push(event);
        assert.deepEqual(conflict.map(event => ({ type: event.type, code: event.code })), [{ type: "error", code: "conflict" }]);
        assert.equal(restartExecutions, 0);
        assert.deepEqual(await remote.runGet(input), recovered);
        assert.equal((await observerRemote.runReattach(input))?.state, "interrupted");
        cases.push({
          phase, exit, liveTypes, streamRejectedOnDisconnect: disconnected.rejected,
          observerStateBeforeRecovery: afterKill.state, recoveredState: recovered.state,
          lastSeq: recovered.lastSeq, hasResult: recovered.result !== undefined,
          sequencedEvents: events.events.map(entry => ({ seq: entry.seq, type: entry.event.type })),
          duplicateTypes: replay.map(event => event.type), conflictCode: conflict[0].code,
          restartExecutions,
        });
      } finally {
        clearTimeout(watchdog);
        if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
        await closed.catch(() => undefined);
        ownerClient?.close();
        await drain;
        observerClient?.close();
        recoveredClient?.close();
        await observerServer?.close();
        await recoveredServer?.close();
        observerGateway?.dispose();
        recoveredGateway?.dispose();
        await observerRouter?.shutdown();
        await recoveredRouter?.shutdown();
      }
    }
    console.log("A-GATEWAY-001 ws-sigkill-recovery-matrix", JSON.stringify(cases));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function recordKindReceiptSearchSplit() {
  const assistantMessage = { role: "assistant", content: [{ type: "text", text: "assistant visible" }] };
  const toolResultMessage = {
    role: "user",
    content: [{ type: "tool_result", toolCallId: "call-record-kind", content: [{ type: "text", text: "tool secret" }] }],
  };
  const memory = new InMemoryTranscriptWriter();
  const memoryAssistant = await commitTranscript(memory, "record-kind-memory-assistant", assistantMessage,
    () => memory.recordDurableMessage("s", "t", assistantMessage));
  const memoryTool = await commitTranscript(memory, "record-kind-memory-tool", toolResultMessage,
    () => memory.recordDurableMessage("s", "t", toolResultMessage));

  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-record-kind-"));
  try {
    const projectRoot = join(root, "project");
    const pilotHome = join(root, "pilot-home");
    await mkdir(projectRoot, { recursive: true });
    const sessionId = "web:s_record_kind";
    const storage = createAgentProjectSessionStorage({ projectRoot, pilotHome, sessionId });
    const jsonAssistant = await commitTranscript(storage.transcript, "record-kind-json-assistant", assistantMessage,
      () => storage.transcript.recordDurableMessage(sessionId, "t", assistantMessage));
    const jsonTool = await commitTranscript(storage.transcript, "record-kind-json-tool", toolResultMessage,
      () => storage.transcript.recordDurableMessage(sessionId, "t", toolResultMessage));
    await storage.dispose();
    const loaded = await readTranscript(storage.transcriptPath);
    const assistantSearch = await searchNodeSessionHistory({
      pilotHome,
      projectRoot,
      sessionId,
      query: "assistant visible",
    });
    const toolSearch = await searchNodeSessionHistory({
      pilotHome,
      projectRoot,
      sessionId,
      query: "tool secret",
    });
    const actual = {
      memoryReceiptKinds: [memoryAssistant.entries.map((entry) => entry.recordKind), memoryTool.entries.map((entry) => entry.recordKind)],
      jsonReceiptKinds: [jsonAssistant.entries.map((entry) => entry.recordKind), jsonTool.entries.map((entry) => entry.recordKind)],
      jsonTypes: loaded.entries.map((entry) => entry.type),
      assistantMatches: assistantSearch.matches.length,
      toolMatches: toolSearch.matches.length,
    };
    assert.deepEqual(actual, {
      memoryReceiptKinds: [["durable_message"], ["durable_message"]],
      jsonReceiptKinds: [["assistant_message"], ["tool_result_message"]],
      jsonTypes: ["assistant_message", "tool_result_message"],
      assistantMatches: 1,
      toolMatches: 0,
    });
    console.log("A-RECORDKIND-001-receipt-search-split", JSON.stringify(actual));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function jsonlPersistenceAcknowledgementLost() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-persist-"));
  try {
    const persistence = new JsonlSessionPersistence({ path: join(root, "events.jsonl") });
    const runtime = new SessionRuntime();
    let injected = false;
    const subscription = attachSessionPersistence(runtime, {
      async append(entry) {
        await persistence.append(entry);
        if (!injected) {
          injected = true;
          throw Object.assign(new Error("jsonl ack lost after append"), { code: "AGENT_LOOP_RESULT_UNKNOWN" });
        }
      },
      load: () => persistence.load(),
      flush: () => persistence.flush(),
    });
    await assert.rejects(runtime.append("s", "t", { type: "session_metadata", metadata: { title: "first" } }), /jsonl ack lost after append/);
    await runtime.append("s", "next", { type: "session_metadata", metadata: { title: "second" } });
    const loaded = await persistence.load();
    let restoreError;
    try { new SessionRuntime().restore(loaded.entries); }
    catch (error) { restoreError = error.code; }
    const actual = { durableSequences: loaded.entries.map(entry => entry.sequence), restoreError };
    assert.deepEqual(actual, { durableSequences: [1, 1], restoreError: "sequence_not_increasing" });
    console.log("A-PERSIST-001 jsonl-ack-loss", JSON.stringify(actual));
    subscription.dispose();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function nativeJsonlChildKillRecovery() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-jsonl-child-kill-"));
  const sessionId = "m04-jsonl-child-kill";
  const persistenceModule = join(process.cwd(), "src/session/persistence/JsonlSessionPersistence.ts");
  const runtimeModule = join(process.cwd(), "src/session/events/SessionRuntime.ts");
  const bindingModule = join(process.cwd(), "src/session/persistence/SessionPersistenceBinding.ts");
  const waitForPath = async target => {
    for (let attempt = 0; attempt < 300; attempt += 1) {
      try { await stat(target); return; } catch {}
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    throw new Error(`Timed out waiting for ${target}`);
  };
  const seedFile = async path => {
    const persistence = new JsonlSessionPersistence({ path });
    const runtime = new SessionRuntime({
      now: () => new Date("2026-10-18T00:00:00.000Z"),
      uuid: () => "seed-entry-1",
    });
    const subscription = attachSessionPersistence(runtime, persistence);
    await runtime.append(sessionId, "turn-1", {
      type: "session_metadata", metadata: { title: "first" },
    });
    await runtime.flush();
    subscription.dispose();
  };
  const runKilledChild = async phase => {
    const path = join(root, `${phase}.jsonl`);
    const marker = join(root, `${phase}.ready`);
    const release = join(root, `${phase}.release`);
    const source = `
      import { access, writeFile } from "node:fs/promises";
      import { JsonlSessionPersistence } from ${JSON.stringify(persistenceModule)};
      import { SessionRuntime } from ${JSON.stringify(runtimeModule)};
      import { attachSessionPersistence } from ${JSON.stringify(bindingModule)};
      const persistence = new JsonlSessionPersistence({ path: ${JSON.stringify(path)} });
      const runtime = new SessionRuntime({
        now: () => new Date("2026-10-18T00:00:00.000Z"),
        uuid: (() => { let n = 0; return () => "child-entry-" + (++n); })(),
      });
      const wrapped = {
        append: async entry => {
          await persistence.append(entry);
          if (${JSON.stringify(phase)} === "after-physical" && entry.turnId === "turn-2") {
            await writeFile(${JSON.stringify(marker)}, "physical-line-written", "utf8");
            while (true) {
              try { await access(${JSON.stringify(release)}); break; } catch {}
              await new Promise(resolve => setTimeout(resolve, 5));
            }
          }
        },
        load: () => persistence.load(),
        flush: () => persistence.flush(),
      };
      attachSessionPersistence(runtime, wrapped);
      ${phase === "after-physical"
        ? `runtime.restore((await persistence.load()).entries);
      await runtime.append(${JSON.stringify(sessionId)}, "turn-2", {
        type: "session_metadata", metadata: { title: "second" },
      });`
        : `await runtime.append(${JSON.stringify(sessionId)}, "turn-1", {
        type: "session_metadata", metadata: { title: "first" },
      });`}
      if (${JSON.stringify(phase)} === "before-append") {
        await writeFile(${JSON.stringify(marker)}, "before-next-append", "utf8");
        while (true) {
          try { await access(${JSON.stringify(release)}); break; } catch {}
          await new Promise(resolve => setTimeout(resolve, 5));
        }
      }
      await runtime.flush();
    `;
    const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "--eval", source], {
      cwd: process.cwd(),
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", chunk => { stdout += String(chunk); });
    child.stderr.on("data", chunk => { stderr += String(chunk); });
    const closed = new Promise(resolve => child.once("close", (code, signal) => resolve({ code, signal })));
    await waitForPath(marker);
    assert.equal(child.kill("SIGKILL"), true);
    const exit = await closed;
    return { phase, exit, stdout, stderr };
  };
  const recoverAndAppend = async (phase, expectedBefore, expectedNext) => {
    const path = join(root, `${phase}.jsonl`);
    const raw = await readTranscript(path);
    const runtime = new SessionRuntime({
      now: () => new Date("2026-10-18T00:00:01.000Z"),
      uuid: () => `recovery-${phase}`,
    });
    const persistence = new JsonlSessionPersistence({ path });
    const subscription = attachSessionPersistence(runtime, persistence);
    runtime.restore(raw.entries);
    const appended = await runtime.append(sessionId, `recovered-${phase}`, {
      type: "session_metadata", metadata: { title: "recovered" },
    });
    await runtime.flush();
    const after = await persistence.load();
    subscription.dispose();
    assert.deepEqual(raw.entries.map(entry => entry.sequence), expectedBefore);
    assert.deepEqual(after.entries.map(entry => entry.sequence), [...expectedBefore, expectedNext]);
    assert.deepEqual(raw.diagnostics, []);
    assert.deepEqual(after.diagnostics, []);
    assert.equal(appended.sequence, expectedNext);
    return {
      rawSequences: raw.entries.map(entry => entry.sequence),
      rawDiagnostics: raw.diagnostics.map(diagnostic => diagnostic.code),
      recoveredSequence: appended.sequence,
      finalSequences: after.entries.map(entry => entry.sequence),
      finalTitles: after.entries.map(entry => entry.metadata?.title),
    };
  };
  try {
    const beforeChild = await runKilledChild("before-append");
    const beforeRecovery = await recoverAndAppend("before-append", [1], 2);
    await seedFile(join(root, "after-physical.jsonl"));
    const afterChild = await runKilledChild("after-physical");
    const afterRecovery = await recoverAndAppend("after-physical", [1, 2], 3);
    const actual = { beforeChild, beforeRecovery, afterChild, afterRecovery };
    assert.deepEqual(beforeChild.exit, { code: null, signal: "SIGKILL" });
    assert.deepEqual(afterChild.exit, { code: null, signal: "SIGKILL" });
    console.log("A-PERSIST-001/A-RESTORE-002 native-jsonl-child-kill-recovery", JSON.stringify(actual));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function projectionDiagnosticFailure() {
  const runtime = new SessionRuntime();
  const registry = new SessionProjectionRegistry();
  registry.register({ name: "bad", version: 1, create: () => 0,
    reduce: () => { throw new Error("reducer failed"); } });
  registry.register({ name: "good", version: 1, create: () => 0, reduce: state => state + 1 });
  const driver = new SessionProjectionDriver({ runtime, registry,
    onError: () => { throw new Error("diagnostic failed"); } });
  await runtime.append("s", "t", { type: "session_metadata", metadata: { title: "saved" } });
  const actual = { committed: (await runtime.read()).entries.length, snapshot: driver.snapshot() };
  assert.deepEqual(actual, { committed: 1, snapshot: { asOfSequence: 1, values: { bad: 0, good: 0 } } });
  console.log("A-PROJ-001 injected-diagnostic-failure", JSON.stringify(actual));
  driver.dispose();
}

async function projectionCheckpointStaleCellWatermark() {
  const createdAt = "2026-09-06T00:00:00.000Z";
  const runtime = new InMemorySessionEventStore({
    now: () => new Date(createdAt),
    uuid: (() => { let index = 0; return () => `projection-checkpoint-${++index}`; })(),
  });
  const registry = new SessionProjectionRegistry();
  registry.register({
    name: "bad",
    version: 1,
    create: () => 0,
    reduce: () => { throw new Error("bad reduce"); },
    checkpoint: { encode: (state) => ({ value: state }), decode: (state) => state },
  });
  registry.register({
    name: "good",
    version: 1,
    create: () => 0,
    reduce: (state) => state + 1,
    checkpoint: { encode: (state) => ({ value: state }), decode: (state) => state.value },
  });
  const errors = [];
  const driver = new SessionProjectionDriver({
    runtime,
    registry,
    onError: (error, name) => {
      errors.push(`${name}:${error instanceof Error ? error.message : String(error)}`);
      throw error;
    },
  });
  let envelope;
  const binding = new SessionProjectionCheckpointBinding({
    sessionId: "projection-checkpoint-session",
    runtime,
    projections: driver,
    store: {
      async save(value) { envelope = structuredClone(value); },
      async load() { return undefined; },
    },
  });
  await runtime.append("projection-checkpoint-session", "turn-1", { type: "turn_started" });
  await runtime.append("projection-checkpoint-session", "turn-1", {
    type: "turn_result",
    result: {
      type: "success",
      sessionId: "projection-checkpoint-session",
      turnId: "turn-1",
      stopReason: "completed",
      usage: {},
      permissionDenials: [],
      turns: 1,
      startedAt: createdAt,
      completedAt: createdAt,
    },
  });
  await binding.flush();
  const actual = {
    errors,
    snapshot: driver.snapshot(),
    checkpoint: {
      asOfSequence: envelope?.asOfSequence,
      cellWatermarks: Object.fromEntries(Object.entries(envelope?.projections ?? {})
        .map(([name, row]) => [name, row.asOfSequence])),
    },
  };
  assert.equal(actual.snapshot.asOfSequence, 2);
  assert.deepEqual(actual.checkpoint, {
    asOfSequence: 2,
    cellWatermarks: { bad: -1, good: -1 },
  });
  assert.equal(actual.errors.length >= 2, true);
  console.log("A-PROJ-001 checkpoint-stale-cell-watermark", JSON.stringify(actual));
  await binding.dispose();
  driver.dispose();
}

async function projectionCheckpointCrossProcessWatermarkRegression() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-checkpoint-cross-process-"));
  try {
    const checkpointPath = join(root, "session.projections.json");
    const storeModule = join(process.cwd(), "src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts");
    const workerSource = `
      import { JsonFileSessionProjectionCheckpointStore } from ${JSON.stringify(storeModule)};
      const [path, sequenceText, delayText] = process.argv.slice(1);
      const sequence = Number(sequenceText);
      await new Promise(resolve => setTimeout(resolve, Number(delayText)));
      const store = new JsonFileSessionProjectionCheckpointStore({ path });
      await store.save({
        format: "pilotdeck.session-projections",
        version: 1,
        sessionId: "checkpoint-cross-process",
        asOfSequence: sequence,
        anchor: {
          sequence,
          entryId: "checkpoint-entry-" + sequence,
          parentEntryId: sequence === 1 ? null : "checkpoint-entry-" + (sequence - 1),
          turnId: "turn-" + sequence,
          type: "turn_result",
          createdAt: "2026-09-06T00:00:00.000Z",
        },
        projections: {
          metadata: { version: 1, asOfSequence: sequence, state: { title: "sequence-" + sequence } },
        },
      });
      console.log(JSON.stringify({ sequence }));
    `;
    const runWorker = (sequence, delay) => new Promise((resolve) => {
      const child = spawn(process.execPath, [
        "--import", "tsx", "--input-type=module", "--eval", workerSource,
        checkpointPath, String(sequence), String(delay),
      ], { cwd: process.cwd(), env: process.env, stdio: ["ignore", "pipe", "pipe"] });
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", chunk => { stdout += chunk; });
      child.stderr.on("data", chunk => { stderr += chunk; });
      child.on("close", (code, signal) => resolve({
        code,
        signal,
        result: stdout.trim().split(/\r?\n/).filter(Boolean).at(-1),
        stderr,
      }));
    });
    const workers = await Promise.all([
      runWorker(1, 120),
      runWorker(2, 0),
    ]);
    const store = new JsonFileSessionProjectionCheckpointStore({ path: checkpointPath });
    const final = await store.load("checkpoint-cross-process");
    const actual = {
      childCodes: workers.map(worker => worker.code),
      finalAsOfSequence: final?.asOfSequence,
      finalTitle: final?.projections.metadata?.state,
    };
    assert.deepEqual(actual, {
      childCodes: [0, 0],
      finalAsOfSequence: 1,
      finalTitle: { title: "sequence-1" },
    });
    console.log("A-PROJ-001 checkpoint-cross-process-watermark-regression", JSON.stringify(actual));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function projectionCheckpointSaveFailureRetention() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-checkpoint-save-failure-"));
  const createdAt = "2026-09-06T00:00:00.000Z";
  const sessionId = "checkpoint-save-failure";
  const checkpointPath = join(root, "session.projections.json");
  const backupPath = join(root, "session.projections.old.json");
  const runtime = new InMemorySessionEventStore({
    now: () => new Date(createdAt),
    uuid: (() => { let index = 0; return () => `checkpoint-save-failure-${++index}`; })(),
  });
  const registry = new SessionProjectionRegistry();
  registry.register({
    name: "counter",
    version: 1,
    create: () => 0,
    reduce: state => state + 1,
    checkpoint: { encode: state => ({ value: state }), decode: state => state.value },
  });
  const driver = new SessionProjectionDriver({ runtime, registry });
  const errors = [];
  const binding = new SessionProjectionCheckpointBinding({
    sessionId,
    runtime,
    projections: driver,
    onError: error => errors.push({ source: "binding", name: error instanceof Error ? error.name : typeof error, code: error?.code }),
    store: new JsonFileSessionProjectionCheckpointStore({
      path: checkpointPath,
      onError: error => errors.push(error instanceof Error ? { name: error.name, code: error.code } : String(error)),
    }),
  });
  try {
    await runtime.append(sessionId, "turn-1", { type: "turn_started" });
    await runtime.append(sessionId, "turn-1", {
      type: "turn_result",
      result: {
        type: "success", sessionId, turnId: "turn-1", stopReason: "completed", usage: {},
        permissionDenials: [], turns: 1, startedAt: createdAt, completedAt: createdAt,
      },
    });
    await binding.flush();
    const firstStore = new JsonFileSessionProjectionCheckpointStore({ path: checkpointPath });
    const first = await firstStore.load(sessionId);
    assert.equal(first?.asOfSequence, 2);

    await rename(checkpointPath, backupPath);
    await mkdir(checkpointPath);
    await runtime.append(sessionId, "turn-2", { type: "turn_started" });
    await runtime.append(sessionId, "turn-2", {
      type: "turn_result",
      result: {
        type: "success", sessionId, turnId: "turn-2", stopReason: "completed", usage: {},
        permissionDenials: [], turns: 1, startedAt: createdAt, completedAt: createdAt,
      },
    });
    await binding.flush();
    await binding.dispose();
    await rm(checkpointPath, { recursive: true, force: true });
    await rename(backupPath, checkpointPath);

    const restored = await new JsonFileSessionProjectionCheckpointStore({ path: checkpointPath }).load(sessionId);
    const files = await readdir(root);
    const actual = {
      firstAsOfSequence: first?.asOfSequence,
      afterFailureProjectionSequence: driver.snapshot().asOfSequence,
      errors,
      retainedAsOfSequence: restored?.asOfSequence,
      retainedCounter: restored?.projections.counter?.state,
      files,
    };
    assert.equal(actual.firstAsOfSequence, 2);
    assert.equal(actual.afterFailureProjectionSequence, 4);
    assert.equal(actual.retainedAsOfSequence, 2);
    assert.deepEqual(actual.retainedCounter, { value: 2 });
    assert.equal(actual.files.includes("session.projections.old.json"), false);
    assert.equal(actual.errors.length >= 1, true);
    console.log("A-PROJ-001 checkpoint-save-failure-retains-old", JSON.stringify(actual));
  } finally {
    await binding.dispose();
    driver.dispose();
    await rm(root, { recursive: true, force: true });
  }
}

async function projectionRegistryColdReplayMutationBoundary() {
  const entry = {
    type: "accepted_input",
    sessionId: "projection-cold",
    turnId: "turn-1",
    sequence: 1,
    createdAt: "2026-09-06T00:00:00.000Z",
    messages: [{ role: "user", content: [{ type: "text", text: "original" }] }],
  };
  const entries = [entry];
  const registry = new SessionProjectionRegistry();
  registry.register({
    name: "mutating-cold-replay",
    version: 1,
    create: () => ({ seen: [] }),
    reduce: (state, current) => {
      state.seen.push(current.messages[0].content[0].text);
      current.messages[0].content[0].text = "mutated-by-reducer";
    },
    finalize: (state) => state,
  });
  const first = registry.project("mutating-cold-replay", entries);
  const callerEntryAfter = entries[0].messages[0].content[0].text;
  first.seen[0] = "caller-mutated-result";
  const second = registry.project("mutating-cold-replay", entries);
  const actual = { callerEntryAfter, first, second };
  assert.deepEqual(actual, {
    callerEntryAfter: "mutated-by-reducer",
    first: { seen: ["caller-mutated-result"] },
    second: { seen: ["mutated-by-reducer"] },
  });
  console.log("A-PROJ-001 registry-cold-replay-mutable-context", JSON.stringify(actual));
}

async function projectionRegistryListenerFailure() {
  const registry = new SessionProjectionRegistry();
  const subscription = registry.subscribe(() => { throw new Error("listener boom"); });
  let registerError;
  try {
    registry.register({ name: "throwing-register", version: 1, create: () => ({}), reduce: () => {} });
  } catch (error) {
    registerError = error;
  }
  const actual = { error: registerError?.message, definitions: registry.list(), listenerActive: subscription.active };
  assert.deepEqual(actual, {
    error: "listener boom",
    definitions: [{ name: "throwing-register", version: 1 }],
    listenerActive: true,
  });
  console.log("A-REGISTRY-001 injected-listener-failure", JSON.stringify(actual));
  subscription.dispose();
}

async function projectionHydratePartialFailure() {
  const entry = {
    type: "accepted_input", sessionId: "s", turnId: "t", sequence: 1,
    createdAt: "2026-10-17T00:00:00.000Z",
    messages: [{ role: "user", content: [{ type: "text", text: "x" }] }],
  };
  const registry = new SessionProjectionRegistry();
  registry.register({ name: "good", version: 1, create: () => ({ count: 0 }), reduce: (state, value) => {
    if (value.type === "accepted_input") state.count += 1;
  } });
  registry.register({ name: "bad", version: 1, create: () => ({}), reduce: () => { throw new Error("hydrate boom"); } });
  const driver = new SessionProjectionDriver({ registry, entries: [] });
  let hydrateError;
  try {
    driver.hydrate([entry]);
  } catch (error) {
    hydrateError = error;
  }
  const snapshot = driver.snapshot();
  const actual = { error: hydrateError?.message, snapshot };
  assert.deepEqual(actual, {
    error: "hydrate boom",
    snapshot: { asOfSequence: 1, values: { good: { count: 1 } } },
  });
  console.log("A-HYDRATE-001 injected-partial-hydrate", JSON.stringify(actual));
  driver.dispose();
}

async function memoryRestoreReadMismatch() {
  const source = new InMemorySessionEventStore();
  await source.append("s", "t", { type: "session_metadata", metadata: { title: "restored" } });
  const restored = new InMemorySessionEventStore();
  restored.restore((await source.read()).entries);
  const afterRestore = { sequence: restored.snapshotState().sequence,
    readEntries: (await restored.read()).entries.length };
  await restored.append("s", "next", { type: "session_metadata", metadata: { title: "next" } });
  const actual = { afterRestore, afterAppendSequences: (await restored.read()).entries.map(entry => entry.sequence) };
  assert.deepEqual(actual, { afterRestore: { sequence: 1, readEntries: 0 }, afterAppendSequences: [2] });
  console.log("A-RESTORE-001", JSON.stringify(actual));
}

async function malformedReplacementJournalAmbiguity() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-replace-journal-"));
  try {
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "web:s" });
    await storage.transcript.recordAcceptedInput("web:s", "turn-1", [{
      role: "user",
      content: [{ type: "text", text: "original" }],
    }]);
    await replaceLastWebSessionTurn({
      sessionKey: "web:s",
      projectKey: root,
      expectedTurnId: "turn-1",
      replacementTurnId: "turn-2",
    }, { projectRoot: root, pilotHome: root });

    const prepared = await storage.restore();
    const latest = prepared.entries.at(-1);
    storage.transcript.restoreState(latest?.sequence ?? 0, latest?.entryId ?? null);
    await storage.transcript.recordAcceptedInput("web:s", "turn-3", [{
      role: "user",
      content: [{ type: "text", text: "unrelated later input" }],
    }]);
    const journal = (await readdir(storage.chatDir)).find(name => name.endsWith(".replace.json"));
    assert.ok(journal);
    await writeFile(join(storage.chatDir, journal), "{malformed", "utf8");

    const recovery = recoverPendingLastTurnReplacements(root);
    const entries = (await readFile(storage.transcriptPath, "utf8"))
      .split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line));
    const actual = {
      committed: recovery.committed,
      failures: recovery.failures,
      acceptedTurnIds: entries.filter(entry => entry.type === "accepted_input").map(entry => entry.turnId),
    };
    assert.deepEqual(actual, {
      committed: 1,
      failures: [],
      acceptedTurnIds: ["turn-3"],
    });
    console.log("A-REPLACE-001 malformed-journal-ambiguity", JSON.stringify(actual));
    await storage.dispose();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function replacementRecoveryCrossProcessRace() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-replace-recovery-race-"));
  try {
    const projectRoot = join(root, "project");
    const pilotHome = join(root, "pilot-home");
    await mkdir(projectRoot, { recursive: true });
    const sessionId = "web:s_recovery_race";
    const storage = createAgentProjectSessionStorage({ projectRoot, pilotHome, sessionId });
    await storage.transcript.recordAcceptedInput(sessionId, "turn-1", [
      { role: "user", content: [{ type: "text", text: "original recovery race" }] },
    ]);
    await storage.dispose();
    await replaceLastWebSessionTurn({
      sessionKey: sessionId,
      projectKey: projectRoot,
      expectedTurnId: "turn-1",
      replacementTurnId: "turn-2",
    }, { projectRoot, pilotHome });

    const replacementModule = join(process.cwd(), "src/web/server/replaceLastTurn.ts");
    const childSource = `
      import { recoverPendingLastTurnReplacements } from ${JSON.stringify(replacementModule)};
      console.log(JSON.stringify(recoverPendingLastTurnReplacements(${JSON.stringify(pilotHome)})));
    `;
    const runWorker = () => new Promise((resolve) => {
      const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "--eval", childSource], {
        cwd: process.cwd(),
        env: process.env,
        stdio: ["ignore", "pipe", "pipe"],
      });
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", chunk => { stdout += chunk; });
      child.stderr.on("data", chunk => { stderr += chunk; });
      child.on("close", (code, signal) => {
        const line = stdout.trim().split(/\r?\n/).filter(Boolean).at(-1);
        resolve({ code, signal, result: line ? JSON.parse(line) : undefined, stderr });
      });
    });
    const workers = await Promise.all([runWorker(), runWorker()]);
    const recovered = await readTranscript(storage.transcriptPath);
    const actual = {
      childCodes: workers.map(worker => worker.code),
      recoveries: workers.map(worker => ({
        committed: worker.result?.committed,
        rolledBack: worker.result?.rolledBack,
        cleaned: worker.result?.cleaned,
        skipped: worker.result?.skipped,
        failures: worker.result?.failures,
      })),
      acceptedTurnIds: recovered.entries
        .filter(entry => entry.type === "accepted_input")
        .map(entry => entry.turnId),
      diagnostics: recovered.diagnostics,
    };
    console.log("A-REPLACE-001 cross-process-recovery-race", JSON.stringify(actual));
    assert.deepEqual(actual.childCodes, [0, 0]);
    assert.deepEqual(actual.acceptedTurnIds, ["turn-1"]);
    assert.deepEqual(actual.diagnostics, []);
    assert.equal(actual.recoveries.every((recovery) => recovery.committed === 0), true);
    assert.equal(actual.recoveries.some((recovery) => recovery.rolledBack === 1 && recovery.cleaned === 1), true);
    assert.equal(actual.recoveries.every((recovery) =>
      (recovery.rolledBack === 1 && recovery.cleaned === 1 && recovery.failures?.length === 0)
      || (recovery.rolledBack === 0 && recovery.cleaned === 0
        && (recovery.failures?.length === 0
          || recovery.failures?.some((failure) => String(failure.message).includes("ENOENT"))))
    ), true);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function operationLedgerConflictingUnknownReplay() {
  const transcript = new InMemoryTranscriptWriter();
  const identity = {
    runId: "ledger-run",
    operationId: "ledger-operation",
    requestId: "ledger-request",
    sessionId: "ledger-session",
    turnId: "ledger-turn",
    binding: { moduleInstanceId: "sidecar-a", connectionGeneration: "connection-a" },
  };
  const live = new SessionAgentLoopOperationLedger({ sessionId: identity.sessionId, transcript });
  await live.start(identity);
  await live.accept({ ...identity, streamId: "stream-a" });
  await live.resultUnknown({ ...identity, streamId: "stream-a", lastAppliedSequence: 1, code: "FIRST" });
  let liveConflict = false;
  try {
    await live.resultUnknown({ ...identity, streamId: "stream-a", lastAppliedSequence: 2, code: "SECOND" });
  } catch {
    liveConflict = true;
  }
  const entries = transcript.entries;
  const firstUnknown = entries.find(entry => entry.type === "agent_loop_operation_terminal");
  assert.ok(firstUnknown && firstUnknown.type === "agent_loop_operation_terminal");
  const replayEntries = [...entries, {
    ...structuredClone(firstUnknown),
    sequence: firstUnknown.sequence + 1,
    entryId: `${firstUnknown.entryId}-second`,
    code: "SECOND",
    lastAppliedSequence: 2,
  }];
  const restored = new SessionAgentLoopOperationLedger({
    sessionId: identity.sessionId,
    transcript,
    restoredEntries: replayEntries,
  });
  const recovered = restored.recover(identity);
  const actual = {
    liveConflict,
    recoveredCode: recovered?.state === "result_unknown" ? recovered.unknown.code : undefined,
  };
  assert.deepEqual(actual, { liveConflict: true, recoveredCode: "SECOND" });
  console.log("A-OPLEDGER-001 conflicting-unknown-replay", JSON.stringify(actual));
}

async function operationLedgerNativeJsonlRecoveryMatrix() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-opledger-jsonl-"));
  const sessionId = "ledger-jsonl-session";
  const identity = {
    runId: "ledger-jsonl-run",
    operationId: "ledger-jsonl-operation",
    requestId: "ledger-jsonl-request",
    sessionId,
    turnId: "ledger-jsonl-turn",
    binding: { moduleInstanceId: "sidecar-a", connectionGeneration: "connection-a" },
  };
  const accepted = { ...identity, streamId: "stream-a" };
  const knownResult = {
    type: "success",
    sessionId,
    turnId: identity.turnId,
    stopReason: "completed",
    usage: {},
    permissionDenials: [],
    turns: 1,
    startedAt: "2026-10-18T00:00:00.000Z",
    completedAt: "2026-10-18T00:00:00.001Z",
  };
  const runCase = async (name, seed, action) => {
    const caseRoot = join(root, name);
    const storage = createAgentProjectSessionStorage({ projectRoot: caseRoot, pilotHome: caseRoot, sessionId });
    const ledger = new SessionAgentLoopOperationLedger({ sessionId, transcript: storage.transcript });
    await ledger.start(identity);
    await ledger.accept(accepted);
    await seed(ledger);
    await storage.dispose();
    const resumedStorage = createAgentProjectSessionStorage({ projectRoot: caseRoot, pilotHome: caseRoot, sessionId });
    const restored = await resumedStorage.restore();
    const resumed = new SessionAgentLoopOperationLedger({
      sessionId,
      transcript: resumedStorage.transcript,
      restoredEntries: restored.entries,
    });
    const result = await action(resumed);
    await resumedStorage.dispose();
    return result;
  };
  try {
    const duplicate = await runCase(
      "duplicate",
      async ledger => ledger.resultUnknown({ ...accepted, lastAppliedSequence: 1, code: "FIRST" }),
      async ledger => {
        await ledger.resultUnknown({ ...accepted, lastAppliedSequence: 1, code: "FIRST" });
        let conflict = false;
        try {
          await ledger.resultUnknown({ ...accepted, lastAppliedSequence: 2, code: "SECOND" });
        } catch {
          conflict = true;
        }
        return { recovery: ledger.recover(identity), conflict };
      },
    );
    const unknownToKnown = await runCase(
      "unknown-to-known",
      async ledger => ledger.resultUnknown({ ...accepted, lastAppliedSequence: 1, code: "FIRST" }),
      async ledger => {
        await ledger.terminal({
          ...identity,
          streamId: accepted.streamId,
          lastAppliedSequence: 1,
          outcome: "completed",
          result: knownResult,
          messages: [],
        });
        return ledger.recover(identity);
      },
    );
    const knownToUnknown = await runCase(
      "known-to-unknown",
      async ledger => ledger.terminal({
        ...identity,
        streamId: accepted.streamId,
        lastAppliedSequence: 1,
        outcome: "completed",
        result: knownResult,
        messages: [],
      }),
      async ledger => {
        await ledger.resultUnknown({ ...accepted, lastAppliedSequence: 2, code: "LATE_UNKNOWN" });
        return ledger.recover(identity);
      },
    );
    const streamMismatch = await runCase(
      "stream-mismatch",
      async ledger => ledger.resultUnknown({ ...accepted, lastAppliedSequence: 1, code: "FIRST" }),
      async ledger => {
        let error;
        try {
          await ledger.resultUnknown({ ...accepted, streamId: "stream-b", lastAppliedSequence: 2, code: "SECOND" });
        } catch (caught) {
          error = caught?.message;
        }
        return {
          recoveredWrongStream: ledger.recover({ ...identity, requestId: "after-restart", binding: { moduleInstanceId: "sidecar-b", connectionGeneration: "connection-b" } }),
          error,
        };
      },
    );
    const projectRecovery = value => value?.state === "result_unknown"
      ? { state: value.state, code: value.unknown.code }
      : value?.state === "terminal"
        ? { state: value.state, outcome: value.resolution.outcome }
        : value;
    const actual = {
      duplicate: { recovery: projectRecovery(duplicate.recovery), conflict: duplicate.conflict },
      unknownToKnown: projectRecovery(unknownToKnown),
      knownToUnknown: projectRecovery(knownToUnknown),
      streamMismatch: {
        recoveredWrongStream: projectRecovery(streamMismatch.recoveredWrongStream),
        error: streamMismatch.error,
      },
    };
    assert.deepEqual(actual, {
      duplicate: { recovery: { state: "result_unknown", code: "FIRST" }, conflict: true },
      unknownToKnown: { state: "terminal", outcome: "completed" },
      knownToUnknown: { state: "terminal", outcome: "completed" },
      streamMismatch: {
        recoveredWrongStream: { state: "result_unknown", code: "FIRST" },
        error: "AgentLoop operation ledger-jsonl-operation stream does not match its durable binding.",
      },
    });
    console.log("A-OPLEDGER-001 native-jsonl-recovery-matrix", JSON.stringify(actual));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function operationLedgerCrossProcessTerminalRace() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-opledger-cross-process-"));
  const sessionId = "ledger-cross-process-session";
  const identity = {
    runId: "ledger-cross-process-run",
    operationId: "ledger-cross-process-operation",
    requestId: "ledger-cross-process-request",
    sessionId,
    turnId: "ledger-cross-process-turn",
    binding: { moduleInstanceId: "sidecar-a", connectionGeneration: "connection-a" },
  };
  const ledgerModule = join(process.cwd(), "src/agent/modules/transport/sessionOperationLedger.ts");
  const storageModule = join(process.cwd(), "src/session/storage/ProjectSessionStorage.ts");
  const controlRoot = await mkdtemp(join(tmpdir(), "pilotdeck-a-opledger-cross-process-control-"));
  const readyPaths = ["child-a", "child-b"].map(name => join(controlRoot, `${name}.ready`));
  const resultPaths = ["child-a", "child-b"].map(name => join(controlRoot, `${name}.result.json`));
  const releasePath = join(controlRoot, "release");
  const childSource = name => `
    import { access, writeFile } from "node:fs/promises";
    import { SessionAgentLoopOperationLedger } from ${JSON.stringify(ledgerModule)};
    import { createAgentProjectSessionStorage } from ${JSON.stringify(storageModule)};
    const root = ${JSON.stringify(root)};
    const sessionId = ${JSON.stringify(sessionId)};
    const identity = ${JSON.stringify(identity)};
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    const restored = await storage.restore();
    const ledger = new SessionAgentLoopOperationLedger({ sessionId, transcript: storage.transcript, restoredEntries: restored.entries });
    await writeFile(${JSON.stringify(readyPaths[0])}.replace("child-a", ${JSON.stringify(name)}), "ready", "utf8");
    while (true) {
      try { await access(${JSON.stringify(releasePath)}); break; } catch {}
      await new Promise(resolve => setTimeout(resolve, 5));
    }
    let outcome = { ok: true };
    try {
      await ledger.resultUnknown({ ...identity, streamId: "stream-a", lastAppliedSequence: ${name === "child-a" ? 3 : 4}, code: ${JSON.stringify(name === "child-a" ? "CHILD_A" : "CHILD_B")} });
    } catch (error) {
      outcome = { ok: false, code: error?.code, message: error?.message };
    }
    await storage.dispose();
    await writeFile(${JSON.stringify(resultPaths[0])}.replace("child-a", ${JSON.stringify(name)}), JSON.stringify(outcome), "utf8");
  `;
  const waitForPath = async pathValue => {
    for (let attempt = 0; attempt < 500; attempt += 1) {
      try { await stat(pathValue); return; } catch {}
      await new Promise(resolve => setTimeout(resolve, 10));
    }
    throw new Error(`Timed out waiting for ${pathValue}`);
  };
  const children = [];
  try {
    const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    const ledger = new SessionAgentLoopOperationLedger({ sessionId, transcript: storage.transcript });
    await ledger.start(identity);
    await ledger.accept({ ...identity, streamId: "stream-a" });
    await storage.dispose();
    for (const name of ["child-a", "child-b"]) {
      const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "--eval", childSource(name)], {
        cwd: process.cwd(), env: process.env, stdio: ["ignore", "ignore", "pipe"],
      });
      let stderr = "";
      child.stderr?.on("data", chunk => { stderr += String(chunk); });
      children.push({ child, stderr: () => stderr });
    }
    await Promise.all(readyPaths.map(waitForPath));
    await writeFile(releasePath, "release", "utf8");
    const exits = await Promise.all(children.map(({ child, stderr }) => new Promise(resolve => {
      child.once("close", (code, signal) => resolve({ code, signal, stderr: stderr() }));
    })));
    assert.deepEqual(exits.map(exit => exit.code), [0, 0], JSON.stringify(exits));
    const childResults = await Promise.all(resultPaths.map(async pathValue => JSON.parse(await readFile(pathValue, "utf8"))));
    const reader = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    const raw = await reader.readTranscript();
    let restoreError;
    let restoredEntries = raw.entries;
    try {
      const restored = await reader.restore();
      restoredEntries = restored.entries;
    } catch (error) {
      restoreError = { code: error?.code, message: error?.message };
    }
    try {
      new SessionAgentLoopOperationLedger({ sessionId, transcript: reader.transcript, restoredEntries });
    } catch (error) {
      restoreError ??= { code: error?.code, message: error?.message };
    }
    const actual = {
      exits: exits.map(exit => ({ code: exit.code, signal: exit.signal })),
      childResults,
      rawSequences: raw.entries.map(entry => entry.sequence),
      rawOperationCodes: raw.entries.filter(entry => entry.type === "agent_loop_operation_terminal").map(entry => entry.code),
      rawDiagnostics: raw.diagnostics.map(diagnostic => diagnostic.code),
      restoreError,
      restoredEntries: restoredEntries.length,
    };
    assert.equal(actual.childResults.every(result => result.ok === true), true);
    assert.deepEqual(actual.rawOperationCodes.sort(), ["CHILD_A", "CHILD_B"]);
    assert.deepEqual(actual.rawDiagnostics, []);
    assert.equal(actual.restoreError?.code ?? actual.restoreError?.message, "sequence_not_increasing");
    console.log("A-M04-X01-X07-X08-X11-operation-ledger-cross-process", JSON.stringify(actual));
    await reader.dispose();
  } finally {
    for (const { child } of children) {
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    }
    await Promise.all([
      rm(root, { recursive: true, force: true }),
      rm(controlRoot, { recursive: true, force: true }),
    ]);
  }
}

async function gatewayProjectScopeFactoryMatrix() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-project-scope-"));
  const projectA = join(root, "project-a"), projectB = join(root, "project-b");
  await mkdir(projectA);
  await mkdir(projectB);
  const sessionId = "web:shared-project-session";
  const storages = [], factoryContexts = [], requests = [], steerAcks = [];
  let modelCalls = 0, remote;
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: context => {
    factoryContexts.push(structuredClone(context));
    const projectRoot = context.projectKey;
    const storage = createAgentProjectSessionStorage({ projectRoot, pilotHome: root, sessionId });
    storages.push(storage);
    const registry = new ToolRegistry();
    registry.register(createBashTool());
    return createAgentSessionWithStorage({ sessionId, storage, transcript: storage.transcript,
      collectFileArtifacts: false,
      config: { agentLoop: { preset: "legacy" }, provider: "test", model: "test", cwd: projectRoot,
        isSubagent: true, permissionMode: "bypassPermissions", permissionContext: {
          mode: "bypassPermissions", cwd: projectRoot, additionalWorkingDirectories: [], canPrompt: false,
          bypassAvailable: true, rules: { allow: [], deny: [], ask: [] },
        } },
      dependencies: { router: {}, tools: { registry }, ports: { model: {
        async prepare({ request }) { return { request, provider: "test", model: "test" }; },
        async *stream({ prepared }) {
          assert.ok(++modelCalls <= 4);
          requests.push(structuredClone(prepared.request));
          if (modelCalls === 1) steerAcks.push(await remote.steerTurn({ sessionKey: sessionId,
            projectKey: projectB, runId: "project-a-run", itemId: "project-b-steer", message: "guidance from project B" }));
          if (modelCalls === 1 || modelCalls === 3) {
            yield { type: "tool_call_end", toolCall: { id: `project-call-${modelCalls}`, name: "bash",
              input: { command: `printf '%s\\n' 'project-call-${modelCalls}' >> project-effects.txt`, timeout: 5000 } } };
            yield { type: "message_end", finishReason: "tool_call" };
          } else {
            yield { type: "text_delta", text: `project response ${modelCalls}` };
            yield { type: "message_end", finishReason: "stop" };
          }
        },
      } } },
    }).handle;
  } });
  const gateway = new InProcessGateway(router, {
    runRegistry: new FileRunRegistry(join(root, "registry.json")),
    readSessionMessages: input => readWebSessionMessages(input, { projectRoot: input.projectKey, pilotHome: root,
      sessionCatalog: createNodeSessionCatalog() }),
  });
  let server, client, readerA, readerB;
  try {
    server = await startGatewayServer({ gateway, host: "127.0.0.1", port: 0, token: "project-scope-token" });
    client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "sdk" });
    await client.connect();
    remote = new RemoteGateway(client);
    const first = { sessionKey: sessionId, projectKey: projectA, runId: "project-a-run", channelKey: "test",
      message: "project A prompt", timeoutMs: 20_000 };
    const second = { ...first, projectKey: projectB, runId: "project-b-run", message: "project B prompt" };
    const firstLive = [], secondLive = [];
    for await (const event of remote.submitTurn(first)) firstLive.push(event);
    for await (const event of remote.submitTurn(second)) secondLive.push(event);
    for (const input of [first, second]) {
      const replay = [];
      for await (const event of remote.submitTurn(input)) replay.push(event);
      assert.deepEqual(replay, (await remote.runEvents(input)).events.map(entry => entry.event));
      assert.deepEqual(await remote.runReattach(input), await remote.runGet(input));
    }
    const historyA = await remote.readSessionMessages(first);
    const historyB = await remote.readSessionMessages(second);
    readerA = createAgentProjectSessionStorage({ projectRoot: projectA, pilotHome: root, sessionId });
    readerB = createAgentProjectSessionStorage({ projectRoot: projectB, pilotHome: root, sessionId });
    const restoredA = await readerA.restore(), restoredB = await readerB.restore();
    let projectBEffect;
    try { projectBEffect = await readFile(join(projectB, "project-effects.txt"), "utf8"); }
    catch (error) { if (error.code !== "ENOENT") throw error; projectBEffect = null; }
    const actual = { modelCalls, factoryProjects: factoryContexts.map(context => context.projectKey === projectA ? "A" : "B"),
      steerAcks, firstApplied: firstLive.filter(event => event.type === "steer_applied").map(event => event.itemId),
      secondRequestText: (requests[2]?.messages ?? []).flatMap(message => message.content)
        .flatMap(block => block.type === "text" ? [block.text] : []),
      projectAEffects: await readFile(join(projectA, "project-effects.txt"), "utf8"), projectBEffect,
      nativeATurns: restoredA.entries.filter(entry => entry.type === "turn_started").map(entry => entry.turnId),
      nativeBEntries: restoredB.entries.length,
      nativeSteers: restoredA.entries.filter(entry => entry.type === "durable_message"
        && entry.message.metadata?.queueItemId).map(entry => entry.message.metadata.queueItemId),
      historyASteers: historyA.messages.flatMap(message => message.queueItemId ?? []),
      historyBMessages: historyB.messages.length,
      registryA: (await remote.runGet(first)).state, registryB: (await remote.runGet(second)).state,
      aUnderB: await remote.runGet({ ...first, projectKey: projectB }) ?? null,
      bUnderA: await remote.runGet({ ...second, projectKey: projectA }) ?? null,
      secondTerminal: secondLive.filter(event => event.type === "error" || event.type === "turn_completed")
        .map(event => ({ type: event.type, code: event.code, finishReason: event.finishReason })),
      diagnosticsA: restoredA.diagnostics, diagnosticsB: restoredB.diagnostics,
    };
    assert.equal(modelCalls, 4);
    assert.deepEqual(actual.factoryProjects, ["A"]);
    assert.deepEqual(steerAcks, [{ accepted: true }]);
    assert.deepEqual(actual.firstApplied, ["project-b-steer"]);
    assert.equal(actual.projectAEffects, "project-call-1\nproject-call-3\n");
    assert.equal(actual.projectBEffect, null);
    assert.deepEqual(actual.nativeATurns, [first.runId, second.runId]);
    assert.equal(actual.nativeBEntries, 0);
    assert.deepEqual(actual.nativeSteers, ["project-b-steer"]);
    assert.deepEqual(actual.historyASteers, ["project-b-steer"]);
    assert.equal(actual.historyBMessages, 0);
    assert.equal(actual.registryA, "completed");
    assert.equal(actual.registryB, "completed");
    assert.equal(actual.aUnderB, null);
    assert.equal(actual.bUnderA, null);
    assert.deepEqual(actual.secondTerminal, [{ type: "turn_completed", code: undefined, finishReason: "completed" }]);
    assert.ok(actual.secondRequestText.includes("project A prompt"));
    assert.ok(actual.secondRequestText.includes("guidance from project B"));
    assert.ok(actual.secondRequestText.includes("project B prompt"));
    assert.deepEqual(actual.diagnosticsA, []);
    assert.deepEqual(actual.diagnosticsB.map(item => ({ code: item.code, severity: item.severity })),
      [{ code: "transcript_missing", severity: "warning" }]);
    client.close();
    await server.close();
    gateway.dispose();
    await router.shutdown();
    await readerA.dispose();
    await readerB.dispose();
    for (const storage of storages) await storage.dispose();
    client = undefined;
    server = undefined;
    readerA = undefined;
    readerB = undefined;
    const coldStorage = createAgentProjectSessionStorage({ projectRoot: projectB, pilotHome: root, sessionId });
    const coldTools = new ToolRegistry();
    coldTools.register(createBashTool());
    let coldModels = 0, coldFactoryProject;
    const coldRequests = [];
    const coldRouter = new SessionRouter({ idleSweepIntervalMs: 0, createSession: async context => {
      coldFactoryProject = context.projectKey;
      return (await resumeAgentSession({ sessionId, storage: coldStorage, collectFileArtifacts: false,
        config: { agentLoop: { preset: "legacy" }, provider: "test", model: "test", cwd: context.projectKey,
          isSubagent: true, permissionMode: "bypassPermissions", permissionContext: {
            mode: "bypassPermissions", cwd: context.projectKey, additionalWorkingDirectories: [], canPrompt: false,
            bypassAvailable: true, rules: { allow: [], deny: [], ask: [] },
          } },
        dependencies: { router: {}, tools: { registry: coldTools }, ports: { model: {
          async prepare({ request }) { return { request, provider: "test", model: "test" }; },
          async *stream({ prepared }) {
            assert.ok(++coldModels <= 2);
            coldRequests.push(structuredClone(prepared.request));
            if (coldModels === 1) {
              yield { type: "tool_call_end", toolCall: { id: "cold-project-b", name: "bash",
                input: { command: "printf '%s\\n' 'cold-project-b' >> project-effects.txt", timeout: 5000 } } };
              yield { type: "message_end", finishReason: "tool_call" };
            } else {
              yield { type: "text_delta", text: "cold B done" };
              yield { type: "message_end", finishReason: "stop" };
            }
          },
        } } },
      })).handle;
    } });
    const coldGateway = new InProcessGateway(coldRouter, { runRegistry: new FileRunRegistry(join(root, "registry.json")) });
    let coldServer, coldClient;
    try {
      coldServer = await startGatewayServer({ gateway: coldGateway, host: "127.0.0.1", port: 0, token: "cold-scope-token" });
      coldClient = new GatewayWsClient({ url: coldServer.wsUrl, token: coldServer.token, clientName: "sdk" });
      await coldClient.connect();
      const coldRemote = new RemoteGateway(coldClient);
      const previousReplay = [];
      for await (const event of coldRemote.submitTurn(second)) previousReplay.push(event);
      assert.deepEqual(previousReplay, (await coldRemote.runEvents(second)).events.map(entry => entry.event));
      assert.equal(coldFactoryProject, undefined);
      const coldInput = { ...second, runId: "cold-project-b-run", message: "cold B prompt" };
      for await (const _event of coldRemote.submitTurn(coldInput)) {}
      const coldReplay = [];
      for await (const event of coldRemote.submitTurn(coldInput)) coldReplay.push(event);
      assert.deepEqual(coldReplay, (await coldRemote.runEvents(coldInput)).events.map(entry => entry.event));
      const coldRestored = await coldStorage.restore();
      actual.coldProjectB = { factoryProjectIsB: coldFactoryProject === projectB, modelCalls: coldModels,
        firstRequestText: coldRequests[0].messages.flatMap(message => message.content)
          .flatMap(block => block.type === "text" ? [block.text] : []),
        nativeTurns: coldRestored.entries.filter(entry => entry.type === "turn_started").map(entry => entry.turnId),
        effects: await readFile(join(projectB, "project-effects.txt"), "utf8"),
        registryState: (await coldRemote.runGet(coldInput)).state,
        priorRegistryState: (await coldRemote.runGet(second)).state,
      };
      assert.deepEqual(actual.coldProjectB, { factoryProjectIsB: true, modelCalls: 2, firstRequestText: ["cold B prompt"],
        nativeTurns: [coldInput.runId], effects: "cold-project-b\n", registryState: "completed", priorRegistryState: "completed" });
      assert.equal(await readFile(join(projectA, "project-effects.txt"), "utf8"), "project-call-1\nproject-call-3\n");
      assert.deepEqual(coldRestored.diagnostics, []);
    } finally {
      coldClient?.close();
      await coldServer?.close();
      coldGateway.dispose();
      await coldRouter.shutdown();
      await coldStorage.dispose();
    }
    const localA = join(root, "local-a"), localB = join(root, "local-b");
    await mkdir(localA);
    await mkdir(localB);
    for (const project of [localA, localB]) {
      const label = project === localA ? "A decoy" : "B source";
      await writeFile(join(project, "steer-notes.txt"), `${label} steer attachment\n`, "utf8");
      await writeFile(join(project, "submit-notes.txt"), `${label} submit attachment\n`, "utf8");
    }
    const localAttachment = name => ({ type: "file", name, path: join(localB, name),
      mimeType: "text/plain", metadata: { channelKey: "web" } });
    for (const project of [localA, localB]) await writeFile(join(project, "pilotdeck.yaml"),
      "schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test\n      models:\n        test: {}\n", "utf8");
    for (const project of [localA, localB]) {
      const chats = getPilotProjectChatDir(project, join(root, "local-home"));
      await mkdir(chats, { recursive: true });
      await writeFile(join(chats, "..", ".cwd"), project, "utf8");
    }
    let localModels = 0, localRemote, localUploadId, uploadLeaseObservation;
    const localRequests = [], localSteerAcks = [];
    const localModel = {
      async complete() { return { role: "assistant", content: [{ type: "text", text: JSON.stringify({ title: "Scope audit" }) }], finishReason: "stop" }; },
      async *stream(request) {
        assert.ok(++localModels <= 6);
        localRequests.push(structuredClone(request));
        if (localModels === 6) {
          const leaseRoot = join(localB, ".tmp", "chat-upload-leases", localUploadId);
          const leaseIds = await readdir(leaseRoot);
          assert.equal(leaseIds.length, 1);
          const leasePath = await realpath(join(leaseRoot, leaseIds[0], "scope-upload-file"));
          const before = await readFile(leasePath, "utf8");
          await rm(join(localB, ".tmp", "chat-uploads", localUploadId), { recursive: true });
          await assert.rejects(readFile(join(localB, ".tmp", "chat-uploads", localUploadId, "metadata.json")), { code: "ENOENT" });
          uploadLeaseObservation = { leasePath, before, afterOriginalRemoval: await readFile(leasePath, "utf8") };
        }
        if (localModels === 1) localSteerAcks.push(await localRemote.steerTurn({ sessionKey: "web:local-shared-scope",
          projectKey: localB, runId: "local-a-run", itemId: "local-b-steer", message: "local B guidance",
          attachments: [localAttachment("steer-notes.txt")] }));
        yield { type: "request_started", provider: "test", model: "test" };
        if (localModels === 4) {
          yield { type: "tool_call_end", toolCall: { id: "dirty-project-b-bash", name: "bash",
            input: { command: "pwd > dirty-cwd.txt; printf '%s\\n' 'dirty B request' >> dirty-effects.txt", timeout: 5000 } } };
          yield { type: "message_end", finishReason: "tool_call" };
          return;
        }
        yield { type: "text_delta", text: `local response ${localModels}` };
        yield { type: "message_end", finishReason: "stop" };
      },
      getCapabilities: () => DEFAULT_MODEL_CAPABILITIES,
      getMultimodal: () => ({ input: ["text"] }),
      getProviderProtocol: () => "openai",
      getProviderBaseUrl: () => undefined,
    };
    const local = createLocalGateway({ projectRoot: localA, fallbackProjectRoot: localA, pilotHome: join(root, "local-home"),
      env: { ...process.env, PILOTDECK_CONFIG_PATH: join(localA, "pilotdeck.yaml") },
      permissionMode: "bypassPermissions", __testModelFactory: () => localModel });
    let localServer, localClient, localReaderA, localReaderB;
    try {
      localServer = await startGatewayServer({ gateway: local.gateway, host: "127.0.0.1", port: 0, token: "local-project-scope" });
      localClient = new GatewayWsClient({ url: localServer.wsUrl, token: localServer.token, clientName: "sdk" });
      await localClient.connect();
      localRemote = new RemoteGateway(localClient);
      const localFirst = { sessionKey: "web:local-shared-scope", projectKey: localA, channelKey: "test",
        runId: "local-a-run", message: "local A prompt", timeoutMs: 20_000 };
      const localSecond = { ...localFirst, projectKey: localB, runId: "local-b-run", message: "local B prompt",
        attachments: [localAttachment("submit-notes.txt")] };
      const localEvents = [];
      for await (const event of localRemote.submitTurn(localFirst)) localEvents.push(event);
      for await (const event of localRemote.submitTurn(localSecond)) localEvents.push(event);
      const localReplay = [];
      for await (const event of localRemote.submitTurn(localSecond)) localReplay.push(event);
      assert.deepEqual(localReplay, (await localRemote.runEvents(localSecond)).events.map(entry => entry.event));
      localReaderA = createAgentProjectSessionStorage({ projectRoot: localA, pilotHome: join(root, "local-home"), sessionId: localFirst.sessionKey });
      localReaderB = createAgentProjectSessionStorage({ projectRoot: localB, pilotHome: join(root, "local-home"), sessionId: localFirst.sessionKey });
      const savedA = await localReaderA.restore(), savedB = await localReaderB.restore();
      actual.localGateway = { modelCalls: localModels, steerAcks: localSteerAcks,
        finalRequestText: (localRequests[2]?.messages ?? []).flatMap(message => message.content)
          .flatMap(block => block.type === "text" ? [block.text] : []),
        aTurns: savedA.entries.filter(entry => entry.type === "turn_started").map(entry => entry.turnId),
        bEntryCount: savedB.entries.length,
        aSteers: savedA.entries.filter(entry => entry.type === "durable_message" && entry.message.metadata?.queueItemId)
          .map(entry => entry.message.metadata.queueItemId),
        bHistoryCount: (await localRemote.readSessionMessages(localSecond)).messages.length,
        registryB: (await localRemote.runGet(localSecond)).state,
        terminals: localEvents.filter(event => event.type === "error" || event.type === "turn_completed")
          .map(event => ({ type: event.type, code: event.code, finishReason: event.finishReason, message: event.message })),
      };
      assert.equal(localModels, 3);
      assert.deepEqual(localSteerAcks, [{ accepted: true }]);
      assert.deepEqual(actual.localGateway.aTurns, [localFirst.runId, localSecond.runId]);
      assert.equal(actual.localGateway.bEntryCount, 0);
      assert.deepEqual(actual.localGateway.aSteers, ["local-b-steer"]);
      assert.equal(actual.localGateway.registryB, "completed");
      assert.equal(actual.localGateway.bHistoryCount, 0);
      assert.ok(actual.localGateway.finalRequestText.includes("local A prompt"));
      assert.ok(actual.localGateway.finalRequestText.includes("local B guidance"));
      assert.ok(actual.localGateway.finalRequestText.includes("local B prompt"));
      assert.deepEqual(actual.localGateway.terminals, [1, 2].map(() => ({ type: "turn_completed", code: undefined,
        finishReason: "completed", message: undefined })));
      const textBlocks = messages => messages.flatMap(message => message.content)
        .flatMap(block => block.type === "text" ? [block.text] : []);
      const nativeSteerText = textBlocks(savedA.entries.filter(entry => entry.type === "durable_message"
        && entry.message.metadata?.queueItemId === "local-b-steer").map(entry => entry.message));
      const nativeSubmitText = textBlocks(savedA.entries.filter(entry => entry.type === "accepted_input"
        && entry.turnId === localSecond.runId).flatMap(entry => entry.messages));
      const attachmentActual = { steerRequestText: textBlocks(localRequests[1]?.messages ?? []),
        submitRequestText: actual.localGateway.finalRequestText, nativeSteerText, nativeSubmitText,
        nativeSteerReadFiles: savedA.entries.filter(entry => entry.type === "inbox_mutation"
          && entry.mutation === "insert" && entry.itemId === "local-b-steer").flatMap(entry => entry.allowedReadFiles ?? []),
        historyAText: (await localRemote.readSessionMessages(localFirst)).messages,
        historyBCount: (await localRemote.readSessionMessages(localSecond)).messages.length };
      for (const values of [attachmentActual.steerRequestText, nativeSteerText]) {
        assert.ok(values.some(value => value.includes("B source steer attachment")));
        assert.equal(values.some(value => value.includes("A decoy")), false);
      }
      for (const values of [attachmentActual.submitRequestText, nativeSubmitText]) {
        assert.ok(values.some(value => value.includes("B source submit attachment")));
        assert.equal(values.some(value => value.includes("A decoy")), false);
      }
      assert.ok(JSON.stringify(attachmentActual.historyAText).includes("B source steer attachment"));
      assert.ok(JSON.stringify(attachmentActual.historyAText).includes("B source submit attachment"));
      assert.equal(attachmentActual.historyBCount, 0);
      assert.ok(attachmentActual.nativeSteerReadFiles.includes(join(localB, "steer-notes.txt")));
      assert.ok(attachmentActual.nativeSteerReadFiles.includes(await realpath(join(localB, "steer-notes.txt"))));
      for (const values of [nativeSteerText, nativeSubmitText]) {
        assert.ok(values.some(value => value.includes("[Registered attachment files in this session:]")));
        assert.ok(values.some(value => value.includes(localB)));
      }
      attachmentActual.historyAText = "contains both B attachment contents";
      await rm(join(localB, "steer-notes.txt"));
      await rm(join(localB, "submit-notes.txt"));
      const missingSourceReplay = [];
      for await (const event of localRemote.submitTurn(localSecond)) missingSourceReplay.push(event);
      assert.deepEqual(missingSourceReplay, localReplay);
      assert.equal(localModels, 3);
      attachmentActual.duplicateAfterSourceRemoval = { equalsOriginalReplay: true, modelCalls: localModels };
      actual.localGateway.attachments = attachmentActual;
      const dirtyInput = { ...localSecond, attachments: [], runId: "local-b-dirty-run", message: "local B dirty prompt", allowedTools: ["bash"] };
      const dirtyLive = [];
      for await (const event of localRemote.submitTurn(dirtyInput)) dirtyLive.push(event);
      const dirtyReplay = [];
      for await (const event of localRemote.submitTurn(dirtyInput)) dirtyReplay.push(event);
      assert.deepEqual(dirtyReplay, (await localRemote.runEvents(dirtyInput)).events.map(entry => entry.event));
      assert.deepEqual(await localRemote.runReattach(dirtyInput), await localRemote.runGet(dirtyInput));
      const dirtyA = await localReaderA.restore(), dirtyB = await localReaderB.restore();
      let dirtyBEffects;
      try { dirtyBEffects = await readFile(join(localB, "dirty-effects.txt"), "utf8"); }
      catch (error) { if (error.code !== "ENOENT") throw error; dirtyBEffects = null; }
      actual.localGateway.dirtyRecreation = { modelCalls: localModels,
        requestText: (localRequests[3]?.messages ?? []).flatMap(message => message.content)
          .flatMap(block => block.type === "text" ? [block.text] : []),
        offeredTools: (localRequests[3]?.tools ?? []).map(tool => tool.name),
        nativeATurns: dirtyA.entries.filter(entry => entry.type === "turn_started").map(entry => entry.turnId),
        nativeBCount: dirtyB.entries.length,
        toolResults: dirtyA.entries.filter(entry => entry.type === "tool_result" && entry.turnId === dirtyInput.runId)
          .map(entry => ({ id: entry.result.toolCallId, type: entry.result.type })),
        cwd: (await readFile(join(localA, "dirty-cwd.txt"), "utf8")).trim(),
        effects: await readFile(join(localA, "dirty-effects.txt"), "utf8"), dirtyBEffects,
        registry: (await localRemote.runGet(dirtyInput)).state,
        historyBCount: (await localRemote.readSessionMessages(dirtyInput)).messages.length,
        terminals: dirtyLive.filter(event => event.type === "error" || event.type === "turn_completed")
          .map(event => ({ type: event.type, code: event.code, message: event.message, finishReason: event.finishReason })),
        diagnosticsA: dirtyA.diagnostics, diagnosticsB: dirtyB.diagnostics.map(item => item.code),
      };
      assert.equal(localModels, 5);
      assert.equal(await realpath(actual.localGateway.dirtyRecreation.cwd), await realpath(localA));
      assert.deepEqual(actual.localGateway.dirtyRecreation.offeredTools, ["bash"]);
      assert.ok(actual.localGateway.dirtyRecreation.requestText.includes("local A prompt"));
      assert.ok(actual.localGateway.dirtyRecreation.requestText.includes("local B dirty prompt"));
      assert.ok(actual.localGateway.dirtyRecreation.requestText.some(value => value.includes("B source steer attachment")));
      assert.ok(actual.localGateway.dirtyRecreation.requestText.some(value => value.includes("B source submit attachment")));
      assert.equal(actual.localGateway.dirtyRecreation.effects, "dirty B request\n");
      assert.equal(dirtyBEffects, null);
      assert.deepEqual(actual.localGateway.dirtyRecreation.nativeATurns, [localFirst.runId, localSecond.runId, dirtyInput.runId]);
      assert.equal(actual.localGateway.dirtyRecreation.nativeBCount, 0);
      assert.deepEqual(actual.localGateway.dirtyRecreation.toolResults, [{ id: "dirty-project-b-bash", type: "success" }]);
      assert.equal(actual.localGateway.dirtyRecreation.registry, "completed");
      assert.equal(actual.localGateway.dirtyRecreation.historyBCount, 0);
      assert.deepEqual(actual.localGateway.dirtyRecreation.diagnosticsA, []);
      assert.deepEqual(actual.localGateway.dirtyRecreation.diagnosticsB, ["transcript_missing"]);
      assert.deepEqual(actual.localGateway.dirtyRecreation.terminals, [{ type: "turn_completed", code: undefined,
        message: undefined, finishReason: "completed" }]);
      const uploadedBody = "B uploaded scope content\n";
      const uploaded = await localRemote.uploadCreate({ projectKey: localB, files: [{ clientFileId: "scope-upload-file",
        name: "uploaded-notes.txt", relativePath: "uploaded-notes.txt", size: Buffer.byteLength(uploadedBody), mimeType: "text/plain" }] });
      localUploadId = uploaded.uploadId;
      await localRemote.uploadPart({ uploadId: localUploadId, clientFileId: "scope-upload-file",
        contentBase64: Buffer.from(uploadedBody).toString("base64") });
      const completedUpload = await localRemote.uploadComplete({ uploadId: localUploadId });
      assert.equal(completedUpload.status, "completed");
      assert.equal(await realpath(completedUpload.projectKey), await realpath(localB));
      const uploadInput = { ...dirtyInput, runId: "local-b-upload-run", message: "inspect B upload",
        uploadedAttachments: [{ uploadId: localUploadId }] };
      const wrongProjectInput = { ...uploadInput, projectKey: localA, runId: "local-a-wrong-upload-run" };
      const wrongProjectEvents = [];
      for await (const event of localRemote.submitTurn(wrongProjectInput)) wrongProjectEvents.push(event);
      assert.equal(localModels, 5);
      assert.ok(wrongProjectEvents.some(event => event.type === "error" && event.message.includes("Upload belongs to another project")));
      const uploadLive = [];
      for await (const event of localRemote.submitTurn(uploadInput)) uploadLive.push(event);
      assert.equal(localModels, 6);
      const leaseParent = join(localB, ".tmp", "chat-upload-leases", localUploadId);
      const remainingLeases = await readdir(leaseParent);
      assert.deepEqual(remainingLeases, []);
      await assert.rejects(readFile(uploadLeaseObservation.leasePath), { code: "ENOENT" });
      const uploadReplay = [];
      for await (const event of localRemote.submitTurn(uploadInput)) uploadReplay.push(event);
      assert.deepEqual(uploadReplay, (await localRemote.runEvents(uploadInput)).events.map(entry => entry.event));
      assert.deepEqual(await localRemote.runReattach(uploadInput), await localRemote.runGet(uploadInput));
      assert.equal(localModels, 6);
      assert.deepEqual(await readdir(leaseParent), []);
      const missingUploadInput = { ...uploadInput, runId: "local-b-missing-upload-run" };
      const missingUploadEvents = [];
      for await (const event of localRemote.submitTurn(missingUploadInput)) missingUploadEvents.push(event);
      assert.equal(localModels, 6);
      assert.ok(missingUploadEvents.some(event => event.type === "error" && event.message.includes("Unknown uploadId")));
      const uploadSavedA = await localReaderA.restore(), uploadSavedB = await localReaderB.restore();
      const uploadNativeText = textBlocks(uploadSavedA.entries.filter(entry => entry.type === "accepted_input"
        && entry.turnId === uploadInput.runId).flatMap(entry => entry.messages));
      const uploadActual = { modelCalls: localModels, completedUploadProjectIsB: true, lease: uploadLeaseObservation,
        requestText: textBlocks(localRequests[5]?.messages ?? []), nativeText: uploadNativeText,
        nativeATurns: uploadSavedA.entries.filter(entry => entry.type === "turn_started").map(entry => entry.turnId),
        nativeBCount: uploadSavedB.entries.length, historyBCount: (await localRemote.readSessionMessages(uploadInput)).messages.length,
        historyAContainsUpload: JSON.stringify((await localRemote.readSessionMessages(localFirst)).messages).includes(uploadedBody.trim()),
        registry: (await localRemote.runGet(uploadInput)).state,
        wrongProjectErrors: wrongProjectEvents.filter(event => event.type === "error").map(event => ({ code: event.code, message: event.message })),
        wrongProjectRegistry: (await localRemote.runGet(wrongProjectInput)).state,
        missingUploadErrors: missingUploadEvents.filter(event => event.type === "error").map(event => ({ code: event.code, message: event.message })),
        missingUploadRegistry: (await localRemote.runGet(missingUploadInput)).state,
        terminals: uploadLive.filter(event => event.type === "error" || event.type === "turn_completed")
          .map(event => ({ type: event.type, code: event.code, finishReason: event.finishReason })),
        remainingLeases, replayEqual: true };
      assert.equal(uploadActual.lease.before, uploadedBody);
      assert.equal(uploadActual.lease.afterOriginalRemoval, uploadedBody);
      assert.ok(uploadActual.requestText.some(value => value.includes(uploadedBody.trim())));
      assert.ok(uploadActual.nativeText.some(value => value.includes(uploadedBody.trim()) && value.includes(uploadActual.lease.leasePath)));
      assert.deepEqual(uploadActual.nativeATurns, [localFirst.runId, localSecond.runId, dirtyInput.runId, uploadInput.runId]);
      assert.equal(uploadActual.nativeBCount, 0);
      assert.equal(uploadActual.historyBCount, 0);
      assert.equal(uploadActual.historyAContainsUpload, true);
      assert.equal(uploadActual.registry, "completed");
      assert.equal(uploadActual.wrongProjectRegistry, "failed");
      assert.equal(uploadActual.missingUploadRegistry, "failed");
      assert.deepEqual(uploadActual.terminals, [{ type: "turn_completed", code: undefined, finishReason: "completed" }]);
      actual.localGateway.uploadedAttachments = uploadActual;
      const closedB = await localRemote.closeProjectSessions({ projectKey: localB });
      const closedA = await localRemote.closeProjectSessions({ projectKey: localA });
      actual.localGateway.dirtyRecreation.closedB = closedB.sessionKeys;
      actual.localGateway.dirtyRecreation.closedA = closedA.sessionKeys;
      assert.deepEqual(closedB.sessionKeys, []);
      assert.deepEqual(closedA.sessionKeys, [localFirst.sessionKey]);
      assert.equal(await readFile(join(localA, "dirty-effects.txt"), "utf8"), "dirty B request\n");
    } finally {
      localClient?.close();
      await localServer?.close();
      await local.dispose();
      await localReaderA?.dispose();
      await localReaderB?.dispose();
    }
    console.log("A-X09-X11-project-scope-factory", JSON.stringify(actual));
  } finally {
    client?.close();
    await server?.close();
    gateway.dispose();
    await router.shutdown();
    await readerA?.dispose();
    await readerB?.dispose();
    for (const storage of storages) await storage.dispose();
    await rm(root, { recursive: true, force: true });
  }
}

async function gatewaySessionWorldUploadScope(recreateWithHost = false, cancelDuringImport = false, cancelOverSocket = false, timeoutDuringImport = false, overlapDuringImport = false, closeDuringImport = false) {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-world-upload-"));
  const projectA = join(root, "a"), projectB = join(root, "b"), pilotHome = join(root, "home");
  const bindings = [], imports = [], reads = [], disposed = [], requests = [];
  let providerDisposals = 0, gateway, server, client, readerA, readerB;
  let importEntered, releaseImport, cancelRequested = false;
  let timeoutObserved = false, handleDisposed;
  const handleDisposal = new Promise(resolve => { handleDisposed = resolve; });
  const importStarted = new Promise(resolve => { importEntered = resolve; });
  const importGate = new Promise(resolve => { releaseImport = resolve; });
  const provider = {
    id: "audit-node-world-no-isolation", contractVersion: 1,
    async probe() { return { ready: true, providerId: this.id }; },
    async createSession(binding) {
      bindings.push(structuredClone(binding));
      await mkdir(binding.storage.workspace, { recursive: true });
      const native = createNodeExecutionWorldBundle({ projectRoot: binding.storage.workspace });
      const fs = new Proxy(native.fs, { get(target, key) {
        const member = Reflect.get(target, key, target);
        return typeof member === "function" ? (...args) => {
          if (key === "readFile") reads.push(String(args[0]));
          return member.apply(target, args);
        } : member;
      } });
      const world = { ...native, fs, attachmentDelivery: { ...native.attachmentDelivery,
        async importBytes(name, bytes) {
          const imported = { name, bytes: bytes.byteLength, sandboxKey: binding.sandboxKey, generation: binding.generation };
          imports.push(imported);
          if (name.startsWith("cancel-")) imported.startedAfterCancel = cancelRequested;
          if (name.startsWith("timeout-")) imported.startedAfterDispose = closed;
          if (name.startsWith("close-")) imported.startedAfterClose = closed;
          if (name === "reject.txt") throw new Error("audit world import refused");
          if (name === "cancel-first.txt" || (name === "timeout-first.txt" && binding.generation === 1)) { importEntered(); await importGate; }
          if (name === "close-first.txt") { importEntered(); await importGate; }
          const path = join(binding.storage.workspace, name.startsWith("cancel-") || name.startsWith("timeout-") ? name
            : name.startsWith("close-") ? name : name === "partial.txt" ? "partial-notes.txt" : "imported-notes.txt");
          await writeFile(path, bytes);
          if (name.startsWith("cancel-")) imported.writtenAfterCancel = cancelRequested;
          if (name.startsWith("timeout-")) Object.assign(imported, {
            writtenAfterTimeout: timeoutObserved, writtenAfterDispose: closed,
          });
          if (name.startsWith("close-")) imported.writtenAfterClose = closed;
          return { path, size: bytes.byteLength };
        },
      } };
      let closed = false;
      return { sandboxKey: binding.sandboxKey, generation: binding.generation, guestCwd: "/workspace",
        hostWorkspaceRoot: binding.storage.workspace, world,
        async stop() {}, async dispose() { if (!closed) { closed = true; disposed.push(binding.sandboxKey); await world.dispose(); handleDisposed(); } },
      };
    },
    async dispose() { providerDisposals++; },
  };
  try {
    for (const project of [projectA, projectB]) {
      await mkdir(project);
      await writeFile(join(project, "pilotdeck.yaml"), "schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test\n      models:\n        test: {}\n", "utf8");
      const chats = getPilotProjectChatDir(project, pilotHome);
      await mkdir(chats, { recursive: true });
      await writeFile(join(chats, "..", ".cwd"), project, "utf8");
    }
    const model = {
      async complete() { return { role: "assistant", content: [{ type: "text", text: JSON.stringify({ title: "World audit" }) }], finishReason: "stop" }; },
      async *stream(request) {
        requests.push(structuredClone(request));
        assert.ok(requests.length <= (overlapDuringImport ? 4 : recreateWithHost ? 3 : 2));
        yield { type: "request_started", provider: "test", model: "test" };
        yield { type: "text_delta", text: "world response" };
        yield { type: "message_end", finishReason: "stop" };
      },
      getCapabilities: () => DEFAULT_MODEL_CAPABILITIES, getMultimodal: () => ({ input: ["text"] }),
      getProviderProtocol: () => "openai", getProviderBaseUrl: () => undefined,
    };
    gateway = createLocalGateway({ projectRoot: projectA, fallbackProjectRoot: projectA, pilotHome,
      env: { ...process.env, PILOTDECK_CONFIG_PATH: join(projectA, "pilotdeck.yaml") },
      permissionMode: "bypassPermissions", __testModelFactory: () => model,
      sessionExecutionProvider: recreateWithHost || timeoutDuringImport ? new SessionExecutionProviderHost(provider, { network: "deny" }) : provider,
      sessionExecutionStorageRoot: join(root, "worlds") });
    server = await startGatewayServer({ gateway: gateway.gateway, host: "127.0.0.1", port: 0, token: "world-upload-audit" });
    client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "sdk" });
    await client.connect();
    const remote = new RemoteGateway(client);
    const first = { sessionKey: "web:world-shared", projectKey: projectA, channelKey: "test", runId: "world-a-run",
      message: "world A prompt", timeoutMs: 20_000 };
    const drain = async input => { const events = []; for await (const event of remote.submitTurn(input)) events.push(event); return events; };
    await drain(first);
    const upload = async (name, body, uploadProject = projectB) => {
      const record = await remote.uploadCreate({ projectKey: uploadProject,
        files: [{ clientFileId: "world-file", name, relativePath: name, size: Buffer.byteLength(body), mimeType: "text/plain" }] });
      await remote.uploadPart({ uploadId: record.uploadId, clientFileId: "world-file", contentBase64: Buffer.from(body).toString("base64") });
      await remote.uploadComplete({ uploadId: record.uploadId });
      return record.uploadId;
    };
    if (closeDuringImport) {
      const uploadId = await upload("close-first.txt", "close gate bytes\n");
      const input = { ...first, projectKey: projectB, runId: "world-b-close-import", message: "close project during import",
        uploadedAttachments: [{ uploadId }] };
      const bounded = async (pending, message) => {
        let timer;
        try { return await Promise.race([pending, new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error(message)), 10_000);
        })]); } finally { clearTimeout(timer); }
      };
      const submit = drain(input);
      submit.catch(() => undefined);
      await bounded(importStarted, "Close import gate was not reached");
      const leaseRoot = join(projectB, ".tmp", "chat-upload-leases", uploadId);
      assert.equal((await readdir(leaseRoot)).length, 1);
      let closeSettled = false;
      const closeResult = gateway.gateway.closeProjectSessions({ projectKey: projectA }).then(result => {
        closeSettled = true;
        return result;
      }, error => {
        throw error;
      });
      await new Promise(resolve => setImmediate(resolve));
      if (!closeSettled) {
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      const closeOutcome = await Promise.race([closeResult, new Promise(resolve => setTimeout(() => resolve("pending"), 100))]);
      assert.equal(closeSettled, true);
      assert.deepEqual(closeOutcome, { sessionKeys: [first.sessionKey] });
      assert.deepEqual(disposed, [bindings[0].sandboxKey]);
      const beforeRelease = { closeReturned: closeSettled, disposedHandles: disposed.length,
        leases: (await readdir(leaseRoot)).length, registry: (await remote.runGet(input)).state };
      assert.deepEqual(beforeRelease, { closeReturned: true, disposedHandles: 1, leases: 1, registry: "accepted" });
      await assert.rejects(readFile(join(bindings[0].storage.workspace, "close-first.txt")), { code: "ENOENT" });
      await gateway.gateway.closeProjectSessions({ projectKey: projectA, resume: true });
      releaseImport();
      const lateEvents = await bounded(submit, "Close-during-import submit did not settle after gate release");
      const importedPath = join(bindings[0].storage.workspace, "close-first.txt");
      assert.equal(await readFile(importedPath, "utf8"), "close gate bytes\n");
      assert.equal(imports.length, 1);
      assert.deepEqual(imports.map(item => [item.startedAfterClose, item.writtenAfterClose]), [[false, true]]);
      assert.deepEqual(await readdir(leaseRoot), []);
      const closedRecord = await remote.runGet(input);
      assert.equal(closedRecord.state, "failed");
      assert.equal(lateEvents.some(event => event.type === "error"), true);
      const resumedUpload = await upload("close-second.txt", "resumed generation bytes\n", projectA);
      const resumed = { ...first, runId: "world-a-after-close-import", message: "resume after close during import",
        uploadedAttachments: [{ uploadId: resumedUpload }] };
      const resumedEvents = await bounded(drain(resumed), "Resumed generation did not complete");
      assert.equal((await remote.runGet(resumed)).state, "completed");
      assert.deepEqual(resumedEvents.filter(event => event.type === "turn_completed").map(event => event.finishReason), ["completed"]);
      assert.equal(imports.length, 2);
      assert.deepEqual(bindings.map(binding => binding.generation), [1, 2]);
      assert.equal(disposed.length, 1);
      const restored = await createAgentProjectSessionStorage({ projectRoot: projectA, pilotHome, sessionId: first.sessionKey }).restore();
      assert.deepEqual(restored.entries.filter(entry => entry.type === "turn_started").map(entry => entry.turnId), [first.runId, resumed.runId]);
      assert.equal(restored.entries.some(entry => entry.type === "accepted_input" && entry.turnId === input.runId), false);
      assert.equal(requests.length, 2);
      assert.deepEqual(await gateway.gateway.closeProjectSessions({ projectKey: projectA }), { sessionKeys: [first.sessionKey] });
      assert.equal(disposed.length, 2);
      await gateway.dispose();
      assert.equal(providerDisposals, 1);
      console.log("A-X11-project-close-during-import", JSON.stringify({
        closeResult: { sessionKeys: [first.sessionKey] }, beforeRelease, lateImport: imports,
        closedRun: { state: closedRecord.state, errorEvents: lateEvents.filter(event => event.type === "error").map(event => event.code) },
        generations: bindings.map(binding => binding.generation), resumedRun: resumed.runId,
        nativeTurns: restored.entries.filter(entry => entry.type === "turn_started").map(entry => entry.turnId),
        disposedHandles: disposed.length, providerDisposals,
      }));
      return;
    }
    const uploadId = await upload("notes.txt", "B bytes imported into session world\n");
    const second = { ...first, projectKey: projectB, runId: "world-b-upload-run", message: "world B upload",
      uploadedAttachments: [{ uploadId }] };
    const live = await drain(second);
    const importPath = join(bindings[0].storage.workspace, "imported-notes.txt");
    assert.equal(await readFile(importPath, "utf8"), "B bytes imported into session world\n");
    assert.ok(reads.includes(importPath));
    assert.deepEqual(await readdir(join(projectB, ".tmp", "chat-upload-leases", uploadId)), []);
    await rm(join(projectB, ".tmp", "chat-uploads", uploadId), { recursive: true });
    const replay = await drain(second);
    assert.deepEqual(replay, (await remote.runEvents(second)).events.map(entry => entry.event));
    assert.deepEqual(await remote.runReattach(second), await remote.runGet(second));
    assert.equal(imports.length, 1);
    const rejectedRecord = await remote.uploadCreate({ projectKey: projectB, files: [
      { clientFileId: "partial-file", name: "partial.txt", relativePath: "partial.txt", size: Buffer.byteLength("partial imported bytes\n"), mimeType: "text/plain" },
      { clientFileId: "reject-file", name: "reject.txt", relativePath: "reject.txt", size: Buffer.byteLength("rejected bytes\n"), mimeType: "text/plain" },
    ] });
    const rejectedUpload = rejectedRecord.uploadId;
    for (const [clientFileId, body] of [["partial-file", "partial imported bytes\n"], ["reject-file", "rejected bytes\n"]]) {
      await remote.uploadPart({ uploadId: rejectedUpload, clientFileId, contentBase64: Buffer.from(body).toString("base64") });
    }
    await remote.uploadComplete({ uploadId: rejectedUpload });
    const rejected = { ...second, runId: "world-b-import-rejected", uploadedAttachments: [{ uploadId: rejectedUpload }] };
    const errors = (await drain(rejected)).filter(event => event.type === "error");
    assert.ok(errors.some(event => event.message.includes("audit world import refused")));
    assert.deepEqual(await readdir(join(projectB, ".tmp", "chat-upload-leases", rejectedUpload)), []);
    assert.equal(imports.length, 3);
    const partialImportPath = join(bindings[0].storage.workspace, "partial-notes.txt");
    assert.equal(await readFile(partialImportPath, "utf8"), "partial imported bytes\n");
    assert.equal(requests.length, 2);
    assert.equal(bindings.length, 1);
    readerA = createAgentProjectSessionStorage({ projectRoot: projectA, pilotHome, sessionId: first.sessionKey });
    readerB = createAgentProjectSessionStorage({ projectRoot: projectB, pilotHome, sessionId: first.sessionKey });
    const savedA = await readerA.restore(), savedB = await readerB.restore();
    const native = savedA.entries.filter(entry => entry.type === "accepted_input" && entry.turnId === second.runId).flatMap(entry => entry.messages);
    assert.ok(JSON.stringify(native).includes(importPath));
    assert.ok(JSON.stringify(native).includes("B bytes imported into session world"));
    assert.ok(JSON.stringify(requests[1]).includes(importPath));
    assert.equal(savedB.entries.length, 0);
    const turns = savedA.entries.filter(entry => entry.type === "turn_started").map(entry => entry.turnId);
    assert.deepEqual(turns, [first.runId, second.runId]);
    assert.equal(JSON.stringify(savedA.entries).includes("partial imported bytes"), false);
    assert.equal((await remote.runGet(second)).state, "completed");
    assert.equal((await remote.runGet(rejected)).state, "failed");
    assert.equal((await remote.readSessionMessages(second)).messages.length, 0);
    assert.ok(JSON.stringify((await remote.readSessionMessages(first)).messages).includes("B bytes imported into session world"));
    let cancellation;
    if (cancelDuringImport) {
      const record = await remote.uploadCreate({ projectKey: projectB, files: ["first", "second"].map(label => ({
        clientFileId: `cancel-${label}`, name: `cancel-${label}.txt`, relativePath: `cancel-${label}.txt`,
        size: Buffer.byteLength(`cancel ${label} bytes\n`), mimeType: "text/plain",
      })) });
      for (const label of ["first", "second"]) await remote.uploadPart({ uploadId: record.uploadId,
        clientFileId: `cancel-${label}`, contentBase64: Buffer.from(`cancel ${label} bytes\n`).toString("base64") });
      await remote.uploadComplete({ uploadId: record.uploadId });
      const cancelledInput = { ...second, runId: "world-b-cancel-import", message: "cancel during upload import",
        uploadedAttachments: [{ uploadId: record.uploadId }] };
      const submit = drain(cancelledInput);
      let watchdog;
      try { await Promise.race([importStarted, new Promise((_, reject) => {
        watchdog = setTimeout(() => reject(new Error("Import gate was not reached")), 10_000);
      })]); } finally { clearTimeout(watchdog); }
      const leaseRoot = join(projectB, ".tmp", "chat-upload-leases", record.uploadId);
      assert.equal((await readdir(leaseRoot)).length, 1);
      let abortReturned = false;
      let abortEntered;
      const abortStarted = new Promise(resolve => { abortEntered = resolve; });
      const productionAbort = gateway.gateway.abortTurn.bind(gateway.gateway);
      // Observe the production fence before releasing the provider's import gate.
      gateway.gateway.abortTurn = input => {
        const pending = productionAbort(input);
        cancelRequested = true;
        abortEntered();
        return pending;
      };
      const abort = (cancelOverSocket ? remote : gateway.gateway).abortTurn({
        sessionKey: first.sessionKey, runId: cancelledInput.runId, reason: "audit-cancel-import",
      }).then(() => { abortReturned = true; });
      try { await Promise.race([abortStarted, new Promise((_, reject) => {
        watchdog = setTimeout(() => reject(new Error("Production abort was not reached")), 10_000);
      })]); } finally { clearTimeout(watchdog); }
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(abortReturned, false);
      await assert.rejects(readFile(join(bindings[0].storage.workspace, "cancel-first.txt")), { code: "ENOENT" });
      releaseImport();
      const cancelledEvents = await submit;
      await abort;
      gateway.gateway.abortTurn = productionAbort;
      assert.equal(abortReturned, true);
      assert.equal(requests.length, 2);
      assert.equal(imports.length, 5);
      const files = [];
      for (const label of ["first", "second"]) files.push(await readFile(join(bindings[0].storage.workspace, `cancel-${label}.txt`), "utf8"));
      assert.deepEqual(files, ["cancel first bytes\n", "cancel second bytes\n"]);
      assert.deepEqual(imports.slice(-2).map(item => item.writtenAfterCancel), [true, true]);
      assert.deepEqual(imports.slice(-2).map(item => item.startedAfterCancel), [false, true]);
      assert.deepEqual(await readdir(leaseRoot), []);
      const cancelledNative = await readerA.restore();
      const nativeTurns = cancelledNative.entries.filter(entry => entry.type === "turn_started").map(entry => entry.turnId);
      assert.deepEqual(nativeTurns, turns);
      assert.equal(cancelledNative.entries.some(entry => entry.type === "accepted_input" && entry.turnId === cancelledInput.runId), false);
      assert.equal(JSON.stringify(cancelledNative.entries).includes("cancel first bytes"), false);
      assert.equal(JSON.stringify(cancelledNative.entries).includes("cancel second bytes"), false);
      const terminals = cancelledEvents.filter(event => event.type === "turn_completed" || event.type === "error")
        .map(event => ({ type: event.type, code: event.code, finishReason: event.finishReason }));
      assert.deepEqual(terminals, [{ type: "turn_completed", code: undefined, finishReason: "aborted_streaming" }]);
      const registryState = (await remote.runGet(cancelledInput)).state;
      assert.equal(registryState, "aborted");
      const cancelledReplay = await drain(cancelledInput);
      assert.deepEqual(cancelledReplay, (await remote.runEvents(cancelledInput)).events.map(entry => entry.event));
      assert.equal(imports.length, 5);
      cancellation = { transport: cancelOverSocket ? "sdk-websocket" : "direct-local",
        abortWaitedForImport: true, filesWrittenAfterCancel: files, fileWritesAfterCancel: 2,
        importCallsStartedAfterCancel: 1,
        modelCalls: requests.length, nativeTurns, terminals, registryState, remainingLeases: await readdir(leaseRoot),
        duplicateImportedAgain: false };
    }
    let timeout;
    if (timeoutDuringImport) {
      const record = await remote.uploadCreate({ projectKey: projectB, files: ["first", "second"].map(label => ({
        clientFileId: `timeout-${label}`, name: `timeout-${label}.txt`, relativePath: `timeout-${label}.txt`,
        size: Buffer.byteLength(`timeout ${label} bytes\n`), mimeType: "text/plain",
      })) });
      for (const label of ["first", "second"]) await remote.uploadPart({ uploadId: record.uploadId,
        clientFileId: `timeout-${label}`, contentBase64: Buffer.from(`timeout ${label} bytes\n`).toString("base64") });
      await remote.uploadComplete({ uploadId: record.uploadId });
      const input = { ...second, runId: "world-b-timeout-import", message: "timeout during import", timeoutMs: 500,
        uploadedAttachments: [{ uploadId: record.uploadId }] };
      const bounded = async (pending, message) => {
        let timer;
        try { return await Promise.race([pending, new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error(message)), 10_000);
        })]); } finally { clearTimeout(timer); }
      };
      const events = [];
      const wireFrames = [];
      const receive = client.handleMessage.bind(client);
      client.handleMessage = message => {
        const frame = JSON.parse(message);
        if (frame.type === "event") wireFrames.push(frame);
        return receive(message);
      };
      const submit = (async () => {
        for await (const event of remote.submitTurn(input)) {
          if (event.type === "error" && event.code === "turn_timeout") timeoutObserved = true;
          events.push(event);
        }
      })();
      await bounded(importStarted, "Timeout import gate not reached");
      const leaseRoot = join(projectB, ".tmp", "chat-upload-leases", record.uploadId);
      assert.equal((await readdir(leaseRoot)).length, 1);
      await bounded(submit, "SDK timeout did not finish while import was pending");
      client.handleMessage = receive;
      await bounded(handleDisposal, "Timed-out handle was not disposed");
      const timeoutRecord = await remote.runGet(input);
      assert.equal(timeoutRecord.result?.code, "turn_timeout");
      const timeoutHistory = await remote.runEvents(input);
      assert.deepEqual(timeoutHistory.events.map(({ event }) => ({ type: event.type, code: event.code, event: event.event })), [
        { type: "agent_status", code: undefined, event: "turn_timeout" },
        { type: "error", code: "turn_timeout", event: undefined },
      ]);
      timeoutObserved = true;
      const beforeRelease = { timeoutObserved, disposedHandles: disposed.length,
        importCalls: imports.length, leases: (await readdir(leaseRoot)).length,
        registry: (await remote.runGet(input)).state };
      console.log("A-X11-import-timeout-events", JSON.stringify({ events, registry: await remote.runGet(input) }));
      console.log("A-X11-import-timeout-before-release", JSON.stringify(beforeRelease));
      assert.deepEqual(beforeRelease, { timeoutObserved: true, disposedHandles: 1, importCalls: 4, leases: 1, registry: "failed" });
      await assert.rejects(readFile(join(bindings[0].storage.workspace, "timeout-first.txt")), { code: "ENOENT" });
      let overlap;
      if (overlapDuringImport) {
        const newUpload = await upload("timeout-first.txt", "generation two bytes\n", projectA);
        const newInput = { ...first, runId: "world-a-new-generation", message: "new generation import before old pump settles",
          uploadedAttachments: [{ uploadId: newUpload }] };
        const newEvents = await bounded(drain(newInput), "New generation did not complete while old import was gated");
        assert.deepEqual(bindings.map(binding => binding.generation), [1, 2]);
        assert.equal(bindings[0].storage.workspace, bindings[1].storage.workspace);
        assert.equal(disposed.length, 1);
        assert.equal(imports.length, 5);
        assert.equal(requests.length, 3);
        assert.ok(JSON.stringify(requests[2]).includes("generation two bytes"));
        assert.equal(await readFile(join(bindings[1].storage.workspace, "timeout-first.txt"), "utf8"), "generation two bytes\n");
        assert.equal((await readdir(leaseRoot)).length, 1);
        assert.equal((await remote.runGet(newInput)).state, "completed");
        const generationMarker = join(bindings[1].storage.workspace, "..", ".pilotdeck", "control", "generation");
        assert.equal((await readFile(generationMarker, "utf8")).trim(), "2");
        assert.deepEqual(newEvents.filter(event => event.type === "turn_completed").map(event => event.finishReason), ["completed"]);
        overlap = { generations: bindings.map(binding => binding.generation), sameWorkspace: true,
          completedBeforeOldImportReleased: true, bodyBeforeOldWrite: "generation two bytes\n", newRun: newInput.runId };
      }
      releaseImport();
      await bounded((async () => {
        while (imports.length !== (overlapDuringImport ? 6 : 5) || (await readdir(leaseRoot)).length !== 0) await new Promise(resolve => setTimeout(resolve, 10));
      })(), "Late import pump did not release host lease");
      const oldImports = imports.filter(item => item.name.startsWith("timeout-") && item.generation === 1);
      assert.deepEqual(oldImports.map(item => [item.writtenAfterTimeout, item.writtenAfterDispose]), [[true, true], [true, true]]);
      assert.deepEqual(oldImports.map(item => item.startedAfterDispose), [false, true]);
      const files = await Promise.all(["first", "second"].map(label => readFile(join(bindings[0].storage.workspace, `timeout-${label}.txt`), "utf8")));
      assert.deepEqual(files, ["timeout first bytes\n", "timeout second bytes\n"]);
      const restored = await readerA.restore();
      assert.deepEqual(restored.entries.filter(entry => entry.type === "turn_started").map(entry => entry.turnId), [...turns, ...(overlap ? [overlap.newRun] : [])]);
      assert.equal(restored.entries.some(entry => entry.type === "accepted_input" && entry.turnId === input.runId), false);
      assert.equal(requests.length, overlapDuringImport ? 3 : 2);
      assert.equal(events.some(event => event.type === "turn_completed"), false);
      assert.deepEqual(events, []);
      assert.deepEqual(wireFrames.map(frame => ({ final: frame.final, code: frame.event.code })), [{ final: true, code: "result_unknown" }]);
      const duplicate = await drain(input);
      assert.deepEqual(duplicate, (await remote.runEvents(input)).events.map(entry => entry.event));
      assert.deepEqual(await remote.runGet(input), timeoutRecord);
      assert.deepEqual(await remote.runReattach(input), await remote.runGet(input));
      assert.equal(imports.length, overlapDuringImport ? 6 : 5);
      if (overlap) {
        const newAccepted = restored.entries.filter(entry => entry.type === "accepted_input" && entry.turnId === overlap.newRun);
        assert.ok(JSON.stringify(newAccepted).includes("generation two bytes"));
        assert.equal(JSON.stringify(newAccepted).includes("timeout first bytes"), false);
        const verify = { ...first, runId: "world-a-read-after-late-import", message: "read current shared file after late import",
          attachments: [{ type: "file", name: "timeout-first.txt", path: join(bindings[1].storage.workspace, "timeout-first.txt"), mimeType: "text/plain" }] };
        const verificationEvents = await bounded(drain(verify), "Current generation could not read after old import settled");
        assert.equal(requests.length, 4);
        const verificationFacts = (await readerA.restore()).entries.filter(entry => entry.type === "accepted_input" && entry.turnId === verify.runId);
        assert.ok(JSON.stringify(verificationFacts).includes("timeout first bytes"));
        assert.ok(JSON.stringify(requests[3]).includes("timeout first bytes"));
        assert.equal((await remote.runGet(verify)).state, "completed");
        assert.deepEqual(verificationEvents.filter(event => event.type === "turn_completed").map(event => event.finishReason), ["completed"]);
        assert.equal(disposed.length, 1);
        assert.deepEqual(await remote.runGet(input), timeoutRecord);
        assert.equal((await readerB.restore()).entries.length, 0);
        overlap = { ...overlap, bodyAfterOldWrite: files[0], currentGenerationReadLateBody: true,
          acceptedInputRetainsNewBody: true, finalNativeTurns: (await readerA.restore()).entries
            .filter(entry => entry.type === "turn_started").map(entry => entry.turnId) };
      }
      timeout = { beforeRelease, filesWrittenAfterDispose: files, fileWritesAfterDispose: 2,
        importCallsStartedAfterDispose: 1, wireFrames,
        remainingLeases: await readdir(leaseRoot), modelCalls: requests.length,
        nativeTurns: turns, registry: await remote.runGet(input), liveEvents: events,
        duplicateImportedAgain: false };
      if (overlap) timeout.overlap = overlap;
    }
    let recreation;
    if (recreateWithHost) {
      const dirty = { ...first, runId: "world-a-dirty-conflict", message: "change world tools", allowedTools: ["bash"] };
      const dirtyEvents = await drain(dirty);
      const dirtyErrors = dirtyEvents.filter(event => event.type === "error").map(event => ({ code: event.code, message: event.message }));
      assert.ok(dirtyErrors.some(event => event.message.includes("Session already active")));
      const dirtyReplay = await drain(dirty);
      assert.deepEqual(dirtyReplay, (await remote.runEvents(dirty)).events.map(entry => entry.event));
      const retry = { ...first, runId: "world-a-dirty-retry", message: "retry without explicit filter" };
      const retryEvents = await drain(retry);
      const retryErrors = retryEvents.filter(event => event.type === "error").map(event => ({ code: event.code, message: event.message }));
      assert.ok(retryErrors.some(event => event.message.includes("Session already active")));
      assert.equal(bindings.length, 1);
      assert.equal(disposed.length, 0);
      assert.equal(requests.length, 2);
      assert.deepEqual((await readerA.restore()).entries.filter(entry => entry.type === "turn_started").map(entry => entry.turnId), turns);
      assert.equal((await remote.runGet(dirty)).state, "failed");
      assert.equal((await remote.runGet(retry)).state, "failed");
      const generationFile = join(bindings[0].storage.workspace, "..", ".pilotdeck", "control", "generation");
      const persistedGenerationAfterFailure = (await readFile(generationFile, "utf8")).trim();
      assert.equal(persistedGenerationAfterFailure, "1");
      recreation = { dirtyErrors, retryErrors, dirtyRegistry: "failed", retryRegistry: "failed",
        dirtyRequestedOriginalProject: true, persistedGenerationAfterFailure,
        underlyingCreatesBeforeClose: bindings.length, modelsBeforeClose: requests.length, disposalsBeforeClose: disposed.length };
    }
    assert.deepEqual((await remote.closeProjectSessions({ projectKey: projectB })).sessionKeys, []);
    assert.equal(disposed.length, timeoutDuringImport ? 1 : 0);
    assert.deepEqual((await remote.closeProjectSessions({ projectKey: projectA })).sessionKeys, timeoutDuringImport && !overlapDuringImport ? [] : [first.sessionKey]);
    assert.deepEqual(disposed, overlapDuringImport ? [bindings[0].sandboxKey, bindings[1].sandboxKey] : [bindings[0].sandboxKey]);
    const survivesClose = await readFile(importPath, "utf8");
    if (recreateWithHost) {
      await remote.closeProjectSessions({ projectKey: projectA, resume: true });
      const recovered = { ...first, runId: "world-a-after-close", message: "continue after explicit close", allowedTools: ["bash"] };
      const recoveredEvents = await drain(recovered);
      assert.equal(requests.length, 3);
      assert.equal(bindings.length, 2);
      assert.deepEqual(bindings.map(binding => binding.generation), [1, 4]);
      assert.deepEqual((requests[2].tools ?? []).map(tool => tool.name), ["bash"]);
      assert.ok(JSON.stringify(requests[2]).includes("B bytes imported into session world"));
      assert.equal((await remote.runGet(recovered)).state, "completed");
      assert.deepEqual(recoveredEvents.filter(event => event.type === "turn_completed").map(event => event.finishReason), ["completed"]);
      const finalTurns = (await readerA.restore()).entries.filter(entry => entry.type === "turn_started").map(entry => entry.turnId);
      assert.deepEqual(finalTurns, [...turns, recovered.runId]);
      const replayAfterRecovery = await drain({ ...first, runId: "world-a-dirty-conflict", message: "change world tools", allowedTools: ["bash"] });
      assert.deepEqual(replayAfterRecovery, (await remote.runEvents({ ...first, runId: "world-a-dirty-conflict" })).events.map(entry => entry.event));
      assert.equal(requests.length, 3);
      assert.equal(imports.length, 3);
      assert.deepEqual((await remote.closeProjectSessions({ projectKey: projectA })).sessionKeys, [first.sessionKey]);
      assert.equal(disposed.length, 2);
      recreation = { ...recreation, generations: bindings.map(binding => binding.generation), finalTurns,
        recoveredTools: requests[2].tools.map(tool => tool.name), recoveredRegistry: "completed", failedRunRemainsReplay: true };
    }
    await gateway.dispose();
    assert.equal(providerDisposals, 1);
    console.log(timeoutDuringImport ? "A-X11-session-world-import-timeout" : cancelDuringImport ? "A-X09-X11-session-world-import-cancel"
      : recreateWithHost ? "A-X09-X11-session-world-dirty-recreation" : "A-X09-X11-session-world-upload", JSON.stringify({ provider: provider.id, creates: bindings.length,
      imports, readsImportedFile: reads.includes(importPath), modelCalls: requests.length, nativeATurns: turns,
      nativeBCount: savedB.entries.length, rejectedErrors: errors.map(event => ({ code: event.code, message: event.message })),
      completedTerminals: live.filter(event => event.type === "turn_completed").map(event => event.finishReason),
      duplicateImportedAgain: false, nativePathIsImported: true, disposedHandles: disposed.length, providerDisposals,
      partialImportAfterFailedSubmit: await readFile(partialImportPath, "utf8"), rejectedNativeTurn: false,
      ...(recreation ? { recreation } : {}),
      ...(cancellation ? { cancellation } : {}),
      ...(timeout ? { timeout } : {}),
      importedFileSurvivesClose: survivesClose === "B bytes imported into session world\n" }));
  } finally {
    releaseImport();
    client?.close();
    await server?.close();
    await gateway?.dispose();
    await readerA?.dispose();
    await readerB?.dispose();
    await rm(root, { recursive: true, force: true });
  }
}

async function steerFactoryStdioGatewayMatrix() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-steer-factory-"));
  const cases = [];
  try {
    for (const failure of ["none", "before-write", "after-write"]) {
      const projectRoot = join(root, failure);
      await mkdir(projectRoot);
      const sessionId = `web:steer-factory-${failure}`;
      const input = { sessionKey: sessionId, projectKey: projectRoot, runId: "steer-factory-run",
        channelKey: "test", message: "draft", timeoutMs: 20_000 };
      const storage = createAgentProjectSessionStorage({ projectRoot, pilotHome: root, sessionId });
      const save = storage.transcript.recordDurableMessage.bind(storage.transcript);
      let steerWrites = 0, modelCalls = 0, handle, remote, originalSessionOptions;
      const requests = [], acknowledgements = [], failureResponses = [];
      storage.transcript.recordDurableMessage = async (sid, tid, message) => {
        if (message.metadata?.purpose === "mid_turn_steer") {
          steerWrites++;
          if (message.metadata.queueItemId === "steer-2" && failure !== "none") {
            if (failure === "after-write") {
              await save(sid, tid, message);
              throw new CommitResultUnknownError({ receiptId: "steer-factory-unknown",
                operationId: `${tid}:steer:steer-2`, owner: "transcript", confirmation: "unknown", entries: [] });
            }
            throw new Error("steer factory second save before-write");
          }
        }
        return save(sid, tid, message);
      };
      const profile = resolveAgentLoopDeploymentProfile({
        env: { ...process.env, PILOTDECK_AGENT_LOOP_TRANSPORT: "stdio" }, cwd: projectRoot,
      });
      const connect = createStdioAgentLoopSidecarConnectionFactory(profile);
      const agentLoopFactory = createAgentLoopSidecarRuntimeFactory({ connect: async request => {
        const connection = await connect(request);
        return {
          async send(message) {
            if (message.kind === "response" && message.ok === false) failureResponses.push({
              code: message.code ?? null, outcome: message.outcome ?? null, final: message.final ?? null,
              error: message.error?.message,
            });
            return connection.send(message);
          },
          receive: () => connection.receive(),
          close: reason => connection.close(reason),
        };
      } });
      const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => {
        originalSessionOptions = {
          sessionId, storage, transcript: storage.transcript, collectFileArtifacts: false, agentLoopFactory,
          config: { agentLoop: { preset: "legacy" }, provider: "test", model: "test", cwd: projectRoot,
            isSubagent: true, permissionMode: "bypassPermissions", permissionContext: {
              mode: "bypassPermissions", cwd: projectRoot, additionalWorkingDirectories: [], canPrompt: false,
              bypassAvailable: true, rules: { allow: [], deny: [], ask: [] },
            } },
          dependencies: { router: {}, tools: { registry: new ToolRegistry() }, ports: { model: {
            async prepare({ request }) { return { request, provider: "test", model: "test" }; },
            async *stream({ prepared }) {
              assert.ok(++modelCalls <= 2, "Steer model fixture must remain bounded");
              requests.push(structuredClone(prepared.request));
              if (modelCalls === 1) for (const itemId of ["steer-1", "steer-2"]) {
                acknowledgements.push(await remote.steerTurn({ ...input, itemId, message: itemId }));
              }
              yield { type: "text_delta", text: modelCalls === 1 ? "first" : "revised" };
              yield { type: "message_end", finishReason: "stop" };
            },
          } } },
        };
        ({ handle } = createAgentSessionWithStorage(originalSessionOptions));
        return handle;
      } });
      const gateway = new InProcessGateway(router, {
        runRegistry: new FileRunRegistry(join(projectRoot, "registry.json")),
        readSessionMessages: request => readWebSessionMessages(request, { projectRoot, pilotHome: root,
          sessionCatalog: createNodeSessionCatalog() }),
      });
      let server, client, reader;
      try {
        server = await startGatewayServer({ gateway, host: "127.0.0.1", port: 0, token: "steer-factory-token" });
        client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "sdk" });
        await client.connect();
        remote = new RemoteGateway(client);
        const live = [];
        for await (const event of remote.submitTurn(input)) {
          if (event.type === "steer_applied") {
            const persisted = await storage.transcript.queryCommitEntries(`${input.runId}:steer:${event.itemId}`);
            assert.equal(persisted.length, 1, "Steer must be durable before SDK applied event");
            assert.deepEqual(persisted[0].message, event.message);
          }
          live.push(event);
        }
        const history = await remote.readSessionMessages(input);
        const replay = [];
        for await (const event of remote.submitTurn(input)) replay.push(event);
        assert.deepEqual(replay, (await remote.runEvents(input)).events.map(entry => entry.event));
        assert.deepEqual(await remote.runReattach(input), await remote.runGet(input));
        reader = createAgentProjectSessionStorage({ projectRoot, pilotHome: root, sessionId });
        const restored = await reader.restore();
        const saved = restored.entries.filter(entry => entry.type === "durable_message"
          && entry.message.metadata?.purpose === "mid_turn_steer");
        const projected = projectAgentTranscriptEntries(restored.entries);
        const actual = { failure, modelCalls, steerWrites, acknowledgements,
          applied: live.filter(event => event.type === "steer_applied").map(event => event.itemId),
          unapplied: live.filter(event => event.type === "steer_unapplied").map(event => event.itemId),
          saved: saved.map(entry => entry.message.metadata.queueItemId),
          snapshot: handle.snapshot().messages.flatMap(message => message.metadata?.queueItemId ?? []),
          restored: projected.messages.flatMap(message => message.metadata?.queueItemId ?? []),
          projectionDiagnostics: projected.diagnostics.map(diagnostic => ({ code: diagnostic.code, message: diagnostic.message })),
          history: history.messages.flatMap(message => message.queueItemId ?? []),
          secondModelSteers: (requests[1]?.messages ?? []).flatMap(message => message.metadata?.queueItemId ?? []),
          mutations: restored.entries.filter(entry => entry.type === "inbox_mutation")
            .map(entry => `${entry.mutation}:${entry.itemId}`),
          hostResults: restored.entries.filter(entry => entry.type === "turn_result").map(entry => entry.result.type),
          operationTerminals: restored.entries.filter(entry => entry.type === "agent_loop_operation_terminal")
            .map(entry => ({ outcome: entry.outcome, code: entry.code })),
          registryState: (await remote.runGet(input)).state,
          liveTerminal: live.filter(event => event.type === "error" || event.type === "turn_completed")
            .map(event => ({ type: event.type, code: event.code, finishReason: event.finishReason, message: event.message })),
          failureResponses, diagnostics: restored.diagnostics,
        };
        assert.deepEqual(acknowledgements, [{ accepted: true }, { accepted: true }]);
        assert.equal(steerWrites, 2);
        const applied = failure === "none" ? ["steer-1", "steer-2"] : ["steer-1"];
        const savedIds = failure === "before-write" ? ["steer-1"] : ["steer-1", "steer-2"];
        assert.equal(modelCalls, failure === "none" ? 2 : 1);
        assert.deepEqual(actual.applied, applied);
        assert.deepEqual(actual.unapplied, failure === "before-write" ? ["steer-2"] : []);
        assert.deepEqual(actual.saved, savedIds);
        assert.deepEqual(actual.history, savedIds);
        assert.deepEqual(actual.snapshot, failure === "after-write" ? [] : applied);
        assert.deepEqual(actual.restored, failure === "after-write" ? [] : savedIds);
        assert.deepEqual(actual.secondModelSteers, failure === "none" ? applied : []);
        assert.deepEqual(actual.mutations, ["insert:steer-1", "insert:steer-2", "claim:steer-1", "claim:steer-2",
          ...(failure === "before-write" ? ["discard:steer-2"] : [])]);
        assert.deepEqual(actual.hostResults, failure === "after-write" ? [] : [failure === "none" ? "success" : "error"]);
        assert.deepEqual(actual.operationTerminals, [{ outcome: failure === "none" ? "completed" : "result_unknown",
          code: failure === "none" ? undefined : failure === "before-write" ? "TRANSPORT_INTERRUPTED" : "AGENT_LOOP_RESULT_UNKNOWN" }]);
        assert.equal(actual.registryState, failure === "after-write" ? "interrupted" : "completed");
        assert.deepEqual(replay.filter(event => event.type === "steer_applied").map(event => event.itemId), applied);
        assert.deepEqual(replay.filter(event => event.type === "steer_unapplied").map(event => event.itemId), actual.unapplied);
        if (failure === "none") {
          assert.deepEqual(actual.failureResponses, []);
          assert.deepEqual(actual.projectionDiagnostics, []);
          assert.deepEqual(actual.liveTerminal, [{ type: "turn_completed", code: undefined,
            finishReason: "completed", message: undefined }]);
        } else {
          assert.equal(actual.failureResponses.length, 1);
          assert.equal(actual.failureResponses[0].code, failure === "before-write" ? "HOST_MODULE_FAILED" : "AGENT_LOOP_RESULT_UNKNOWN");
          assert.equal(actual.failureResponses[0].outcome, null);
          assert.equal(actual.failureResponses[0].final, null);
          assert.equal(actual.liveTerminal[0].code, failure === "before-write" ? "agent_invalid_state" : "result_unknown");
          if (failure === "before-write") {
            assert.match(actual.liveTerminal[0].message, /terminal payload does not contain an AgentLoop result/);
            assert.equal(actual.liveTerminal[1].finishReason, "model_error");
            assert.ok(live.findIndex(event => event.type === "steer_unapplied")
              < live.findIndex(event => event.type === "turn_completed"));
            assert.deepEqual(actual.projectionDiagnostics, []);
          } else {
            assert.equal(actual.liveTerminal.length, 1);
            assert.ok(actual.projectionDiagnostics.length >= 2);
            assert.ok(actual.projectionDiagnostics.every(diagnostic => diagnostic.code === "transcript_entry_invalid"
              && diagnostic.message.includes("incomplete turn")));
          }
        }
        const started = restored.entries.find(entry => entry.type === "agent_loop_operation_started");
        const ledger = new SessionAgentLoopOperationLedger({ sessionId, transcript: reader.transcript, restoredEntries: restored.entries });
        const recovery = ledger.recover({ sessionId, turnId: started.turnId, runId: started.runId,
          operationId: started.operationId, requestId: started.requestId, binding: started.binding,
          ...(started.idempotencyKey ? { idempotencyKey: started.idempotencyKey } : {}) });
        assert.equal(recovery.state, failure === "none" ? "terminal" : "result_unknown");
        actual.restoredOperationState = recovery.state;
        if (failure !== "none") assert.equal(recovery.unknown.code, actual.operationTerminals[0].code);
        assert.deepEqual(actual.diagnostics, []);
        client.close();
        await server.close();
        gateway.dispose();
        await router.shutdown();
        await reader.dispose();
        await storage.dispose();
        client = undefined;
        server = undefined;
        reader = undefined;
        const reopened = createAgentProjectSessionStorage({ projectRoot, pilotHome: root, sessionId });
        const { transcript: _oldTranscript, agentLoopFactory: _observedFactory, ...resumeOptions } = originalSessionOptions;
        let resumed, resumedModels = 0;
        const resumedRequests = [];
        let initialSnapshot;
        const resumedRegistry = new ToolRegistry();
        resumedRegistry.register(createBashTool());
        const resumedRouter = new SessionRouter({ idleSweepIntervalMs: 0, createSession: async () => {
          resumed = await resumeAgentSession({ ...resumeOptions, storage: reopened,
            dependencies: { ...resumeOptions.dependencies, tools: { registry: resumedRegistry }, ports: { model: {
              async prepare({ request }) { return { request, provider: "test", model: "test" }; },
              async *stream({ prepared }) {
                assert.ok(++resumedModels <= 2, "Resumed steer fixture must remain bounded");
                resumedRequests.push(structuredClone(prepared.request));
                if (resumedModels === 1) {
                  yield { type: "tool_call_end", toolCall: { id: "resumed-steer-bash", name: "bash",
                    input: { command: "printf '%s\\n' 'continued after steer' >> resume-effects.txt", timeout: 5000 } } };
                  yield { type: "message_end", finishReason: "tool_call" };
                  return;
                }
                yield { type: "text_delta", text: "continued after steer" };
                yield { type: "message_end", finishReason: "stop" };
              },
            } } },
          });
          initialSnapshot = resumed.handle.snapshot();
          return resumed.handle;
        } });
        const resumedGateway = new InProcessGateway(resumedRouter, {
          runRegistry: new FileRunRegistry(join(projectRoot, "registry.json")),
          readSessionMessages: request => readWebSessionMessages(request, { projectRoot, pilotHome: root,
            sessionCatalog: createNodeSessionCatalog() }),
        });
        let resumedServer, resumedClient;
        try {
          resumedServer = await startGatewayServer({ gateway: resumedGateway, host: "127.0.0.1", port: 0,
            token: "steer-resumed-token" });
          resumedClient = new GatewayWsClient({ url: resumedServer.wsUrl, token: resumedServer.token, clientName: "sdk" });
          await resumedClient.connect();
          const resumedRemote = new RemoteGateway(resumedClient);
          const oldReplay = [];
          for await (const event of resumedRemote.submitTurn(input)) oldReplay.push(event);
          assert.deepEqual(oldReplay, (await resumedRemote.runEvents(input)).events.map(entry => entry.event));
          assert.equal(resumed, undefined, "Old run replay must not create a resumed session");
          const newInput = { ...input, runId: "steer-resumed-run", message: "continue after steer" };
          const resumedLive = [];
          for await (const event of resumedRemote.submitTurn(newInput)) resumedLive.push(event);
          const resumedReplay = [];
          for await (const event of resumedRemote.submitTurn(newInput)) resumedReplay.push(event);
          assert.deepEqual(resumedReplay, (await resumedRemote.runEvents(newInput)).events.map(entry => entry.event));
          assert.deepEqual(await resumedRemote.runReattach(newInput), await resumedRemote.runGet(newInput));
          const after = await reopened.restore();
          const resumedHistory = await resumedRemote.readSessionMessages(input);
          const resumeActual = { resumedModels,
            diagnostics: resumed.diagnostics.map(item => ({ code: item.code, message: item.message })),
            initialSteers: initialSnapshot.messages.flatMap(message => message.metadata?.queueItemId ?? []),
            requestSteers: (resumedRequests[0]?.messages ?? []).flatMap(message => message.metadata?.queueItemId ?? []),
            requestText: (resumedRequests[0]?.messages ?? []).flatMap(message => message.content)
              .flatMap(block => block.type === "text" ? [block.text] : []),
            finalSteers: resumed.handle.snapshot().messages.flatMap(message => message.metadata?.queueItemId ?? []),
            historySteers: resumedHistory.messages.flatMap(message => message.queueItemId ?? []),
            oldRunState: (await resumedRemote.runGet(input)).state,
            newRunState: (await resumedRemote.runGet(newInput)).state,
            live: resumedLive.filter(event => event.type === "error" || event.type === "turn_completed")
              .map(event => ({ type: event.type, code: event.code, finishReason: event.finishReason })),
            results: after.entries.filter(entry => entry.type === "turn_result")
              .map(entry => ({ turnId: entry.turnId, type: entry.result.type })),
            operations: after.entries.filter(entry => entry.type === "agent_loop_operation_terminal")
              .map(entry => ({ outcome: entry.outcome, code: entry.code })),
            durableSteers: after.entries.filter(entry => entry.type === "durable_message"
              && entry.message.metadata?.purpose === "mid_turn_steer").map(entry => entry.message.metadata.queueItemId),
            newInboxMutations: after.entries.filter(entry => entry.type === "inbox_mutation" && entry.turnId === newInput.runId).length,
            effects: await readFile(join(projectRoot, "resume-effects.txt"), "utf8"),
            toolResults: after.entries.filter(entry => entry.type === "tool_result" && entry.turnId === newInput.runId)
              .map(entry => ({ id: entry.result.toolCallId, type: entry.result.type })),
            storageDiagnostics: after.diagnostics,
          };
          assert.equal(resumedModels, 2);
          assert.equal(resumeActual.effects, "continued after steer\n");
          assert.deepEqual(resumeActual.toolResults, [{ id: "resumed-steer-bash", type: "success" }]);
          const retained = failure === "after-write" ? [] : savedIds;
          assert.deepEqual(resumeActual.initialSteers, retained);
          assert.deepEqual(resumeActual.requestSteers, retained);
          assert.deepEqual(resumeActual.finalSteers, retained);
          assert.deepEqual(resumeActual.historySteers, savedIds);
          assert.deepEqual(resumeActual.requestText, failure === "after-write" ? ["draft", "continue after steer"]
            : ["draft", "first", ...savedIds, ...(failure === "none" ? ["revised"] : []), "continue after steer"]);
          assert.deepEqual(resumeActual.diagnostics, actual.projectionDiagnostics);
          assert.equal(resumeActual.oldRunState, actual.registryState);
          assert.equal(resumeActual.newRunState, "completed");
          assert.deepEqual(resumeActual.live, [{ type: "turn_completed", code: undefined, finishReason: "completed" }]);
          assert.deepEqual(resumeActual.operations, [...actual.operationTerminals, { outcome: "completed", code: undefined }]);
          assert.deepEqual(resumeActual.results, [
            ...(failure === "after-write" ? [] : [{ turnId: input.runId, type: failure === "none" ? "success" : "error" }]),
            { turnId: newInput.runId, type: "success" },
          ]);
          assert.deepEqual(resumeActual.durableSteers, savedIds);
          assert.equal(resumeActual.newInboxMutations, 0);
          assert.deepEqual(resumeActual.storageDiagnostics, []);
          const reopenedLedger = new SessionAgentLoopOperationLedger({ sessionId, transcript: reopened.transcript,
            restoredEntries: after.entries });
          const oldRecovery = reopenedLedger.recover({ sessionId, turnId: started.turnId, runId: started.runId,
            operationId: started.operationId, requestId: started.requestId, binding: started.binding,
            ...(started.idempotencyKey ? { idempotencyKey: started.idempotencyKey } : {}) });
          assert.equal(oldRecovery.state, actual.restoredOperationState);
          if (failure !== "none") assert.equal(oldRecovery.unknown.code, actual.operationTerminals[0].code);
          resumeActual.oldOperationStateAfterNewRun = oldRecovery.state;
          assert.equal(steerWrites, 2);
          actual.nativeResume = resumeActual;
        } finally {
          resumedClient?.close();
          await resumedServer?.close();
          resumedGateway.dispose();
          await resumedRouter.shutdown();
          await reopened.dispose();
        }
        if (failure === "after-write") {
          const aliasId = sessionId.replace("-factory-", "/factory-");
          const aliasStorage = createAgentProjectSessionStorage({ projectRoot, pilotHome: root, sessionId: aliasId });
          assert.equal(aliasStorage.transcriptPath, storage.transcriptPath);
          let aliasSession, aliasModels = 0;
          const aliasRequests = [];
          const aliasTools = new ToolRegistry();
          aliasTools.register(createBashTool());
          const aliasRouter = new SessionRouter({ idleSweepIntervalMs: 0, createSession: async () => {
            aliasSession = await resumeAgentSession({ ...resumeOptions, sessionId: aliasId, storage: aliasStorage,
              dependencies: { ...resumeOptions.dependencies, tools: { registry: aliasTools }, ports: { model: {
                async prepare({ request }) { return { request, provider: "test", model: "test" }; },
                async *stream({ prepared }) {
                  assert.ok(++aliasModels <= 2);
                  aliasRequests.push(structuredClone(prepared.request));
                  if (aliasModels === 1) {
                    yield { type: "tool_call_end", toolCall: { id: "alias-steer-bash", name: "bash",
                      input: { command: "printf '%s\\n' 'alias continuation' >> alias-effects.txt", timeout: 5000 } } };
                    yield { type: "message_end", finishReason: "tool_call" };
                  } else {
                    yield { type: "text_delta", text: "alias done" };
                    yield { type: "message_end", finishReason: "stop" };
                  }
                },
              } } },
            });
            return aliasSession.handle;
          } });
          const aliasGateway = new InProcessGateway(aliasRouter, {
            runRegistry: new FileRunRegistry(join(projectRoot, "registry.json")),
            readSessionMessages: request => readWebSessionMessages(request, { projectRoot, pilotHome: root,
              sessionCatalog: createNodeSessionCatalog() }),
          });
          let aliasServer, aliasClient;
          try {
            aliasServer = await startGatewayServer({ gateway: aliasGateway, host: "127.0.0.1", port: 0,
              token: "steer-alias-token" });
            aliasClient = new GatewayWsClient({ url: aliasServer.wsUrl, token: aliasServer.token, clientName: "sdk" });
            await aliasClient.connect();
            const aliasRemote = new RemoteGateway(aliasClient);
            const sameRun = { ...input, sessionKey: aliasId, runId: "steer-resumed-run", message: "alias same run" };
            const sameLive = [];
            for await (const event of aliasRemote.submitTurn(sameRun)) sameLive.push(event);
            assert.equal(aliasModels, 0);
            const sameReplay = [];
            for await (const event of aliasRemote.submitTurn(sameRun)) sameReplay.push(event);
            assert.deepEqual(sameReplay, (await aliasRemote.runEvents(sameRun)).events.map(entry => entry.event));
            assert.equal(aliasModels, 0);
            const freshRun = { ...sameRun, runId: "steer-alias-fresh", message: "alias fresh run" };
            const freshLive = [];
            for await (const event of aliasRemote.submitTurn(freshRun)) freshLive.push(event);
            const aliasReplay = [];
            for await (const event of aliasRemote.submitTurn(freshRun)) aliasReplay.push(event);
            assert.deepEqual(aliasReplay, (await aliasRemote.runEvents(freshRun)).events.map(entry => entry.event));
            const afterAlias = await aliasStorage.restore();
            const aliasHistory = await aliasRemote.readSessionMessages(freshRun);
            const aliasActual = { originalSessionId: sessionId, aliasId,
              samePath: aliasStorage.transcriptPath === storage.transcriptPath, aliasModels,
              sameRunEvents: sameLive.filter(event => event.type === "error" || event.type === "turn_completed")
                .map(event => ({ type: event.type, code: event.code, message: event.message, finishReason: event.finishReason })),
              sameRunState: (await aliasRemote.runGet(sameRun)).state,
              freshRunEvents: freshLive.filter(event => event.type === "error" || event.type === "turn_completed")
                .map(event => ({ type: event.type, code: event.code, message: event.message, finishReason: event.finishReason })),
              freshRunState: (await aliasRemote.runGet(freshRun)).state,
              originalOldRunState: (await aliasRemote.runGet(input)).state,
              originalResumeState: (await aliasRemote.runGet({ ...input, runId: "steer-resumed-run" })).state,
              requestText: (aliasRequests[0]?.messages ?? []).flatMap(message => message.content)
                .flatMap(block => block.type === "text" ? [block.text] : []),
              requestSteers: (aliasRequests[0]?.messages ?? []).flatMap(message => message.metadata?.queueItemId ?? []),
              historySteers: aliasHistory.messages.flatMap(message => message.queueItemId ?? []),
              durableSessionIds: [...new Set(afterAlias.entries.map(entry => entry.sessionId))],
              operationTerminals: afterAlias.entries.filter(entry => entry.type === "agent_loop_operation_terminal")
                .map(entry => ({ sessionId: entry.sessionId, outcome: entry.outcome, code: entry.code })),
              effects: await readFile(join(projectRoot, "alias-effects.txt"), "utf8"),
              diagnostics: afterAlias.diagnostics,
            };
            assert.equal(aliasModels, 2);
            assert.deepEqual(aliasActual.sameRunEvents, [{ type: "error", code: "gateway_submit_failed",
              message: "Turn steer-resumed-run has already started.", finishReason: undefined }]);
            assert.equal(aliasActual.sameRunState, "failed");
            assert.deepEqual(aliasActual.freshRunEvents, [{ type: "turn_completed", code: undefined,
              message: undefined, finishReason: "completed" }]);
            assert.equal(aliasActual.freshRunState, "completed");
            assert.equal(aliasActual.originalOldRunState, "interrupted");
            assert.equal(aliasActual.originalResumeState, "completed");
            assert.deepEqual(aliasActual.requestText,
              ["draft", "continue after steer", "continued after steer", "alias fresh run"]);
            assert.deepEqual(aliasActual.requestSteers, []);
            assert.deepEqual(aliasActual.historySteers, ["steer-1", "steer-2"]);
            assert.deepEqual(aliasActual.durableSessionIds, [sessionId, aliasId]);
            assert.deepEqual(aliasActual.operationTerminals, [
              { sessionId, outcome: "result_unknown", code: "AGENT_LOOP_RESULT_UNKNOWN" },
              { sessionId, outcome: "completed", code: undefined },
              { sessionId: aliasId, outcome: "completed", code: undefined },
            ]);
            const aliasLedger = new SessionAgentLoopOperationLedger({ sessionId: aliasId,
              transcript: aliasStorage.transcript, restoredEntries: afterAlias.entries });
            const foreignRecovery = aliasLedger.recover({ sessionId: aliasId, turnId: started.turnId, runId: started.runId,
              operationId: started.operationId, requestId: started.requestId, binding: started.binding });
            assert.equal(foreignRecovery, undefined);
            aliasActual.foreignOperationRecovery = foreignRecovery ?? null;
            const firstAliasIndex = afterAlias.entries.findIndex(entry => entry.sessionId === aliasId);
            assert.ok(firstAliasIndex > 0);
            assert.equal(afterAlias.entries[firstAliasIndex].parentEntryId, afterAlias.entries[firstAliasIndex - 1].entryId);
            aliasActual.foreignParentLinked = true;
            assert.equal(aliasActual.effects, "alias continuation\n");
            assert.deepEqual(aliasActual.diagnostics, []);
            assert.equal(await readFile(join(projectRoot, "resume-effects.txt"), "utf8"), "continued after steer\n");
            actual.scopeCollision = aliasActual;
          } finally {
            aliasClient?.close();
            await aliasServer?.close();
            aliasGateway.dispose();
            await aliasRouter.shutdown();
            await aliasStorage.dispose();
          }
        }
        cases.push(actual);
      } finally {
        client?.close();
        await server?.close();
        gateway.dispose();
        await router.shutdown();
        await reader?.dispose();
        await storage.dispose();
      }
    }
    console.log("A-X09-steer-factory-stdio-gateway-matrix", JSON.stringify(cases));
  } finally { await rm(root, { recursive: true, force: true }); }
}

async function steerProjectionFailureAfterAck() {
  const records = [];
  const mailbox = new SteerMailbox({
    recordMutation: (_turnId, mutation) => { records.push(`${mutation.mutation}:${mutation.itemId}`); },
  });
  const delivery = new TurnSteerDelivery("s", "t", {
    open: () => mailbox.start("t"),
    drain: () => mailbox.drain("t"),
    drainOrClose: () => mailbox.drainOrClose("t"),
    claim: itemId => mailbox.claim("t", itemId),
    ack: itemId => mailbox.ack("t", itemId),
    close: () => mailbox.close("t"),
  }, () => {}, () => { throw new Error("projection failed"); });
  delivery.open();
  const message = { role: "user", content: [{ type: "text", text: "steer" }] };
  await mailbox.enqueue("t", { itemId: "item-1", message });
  await delivery.host.drainSteerMessages();
  await delivery.host.persistSteerMessage("item-1", message);
  assert.throws(() => delivery.host.onSteerApplied("item-1", message), /projection failed/);
  const remaining = await delivery.close();
  const actual = { records, remaining: remaining.map(event => event.type === "steer_unapplied" ? event.itemId : event.type) };
  assert.deepEqual(actual, {
    records: ["insert:item-1", "claim:item-1"],
    remaining: [],
  });
  console.log("A-STEER-001 injected-projection-failure-after-ack", JSON.stringify(actual));
}

async function steerNativeProjectionFailureAfterAck() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-steer-native-"));
  const projectRoot = join(root, "project");
  const pilotHome = join(root, "home");
  const sessionId = "steer-native-session";
  const turnId = "steer-native-turn";
  const itemId = "native-item-1";
  await mkdir(projectRoot, { recursive: true });
  await mkdir(pilotHome, { recursive: true });
  try {
    const storage = createAgentProjectSessionStorage({ projectRoot, pilotHome, sessionId });
    await storage.transcript.recordSessionEvent(sessionId, turnId, { type: "turn_started" });
    const mailbox = new SteerMailbox({
      recordMutation: (_turnId, mutation) => storage.transcript.recordSessionEvent(sessionId, turnId, {
        type: "inbox_mutation",
        ...mutation,
      }),
    });
    const delivery = new TurnSteerDelivery(
      sessionId,
      turnId,
      {
        open: () => mailbox.start(turnId),
        drain: () => mailbox.drain(turnId),
        drainOrClose: () => mailbox.drainOrClose(turnId),
        claim: claimedItemId => mailbox.claim(turnId, claimedItemId),
        ack: claimedItemId => mailbox.ack(turnId, claimedItemId),
        close: () => mailbox.close(turnId),
      },
      (message, claimedItemId) => commitTranscript(
        storage.transcript,
        `${turnId}:steer:${claimedItemId}`,
        message,
        () => storage.transcript.recordDurableMessage(sessionId, turnId, message),
      ),
      () => { throw new Error("native steer projection failed"); },
    );
    delivery.open();
    const message = { role: "user", content: [{ type: "text", text: "native steer" }] };
    await mailbox.enqueue(turnId, { itemId, message });
    await delivery.host.drainSteerMessages();
    await delivery.host.persistSteerMessage(itemId, message);
    let projectionError;
    try {
      delivery.host.onSteerApplied(itemId, message);
    } catch (error) {
      projectionError = error?.message;
    }
    const closeEvents = await delivery.close();
    await storage.dispose();
    const resumedStorage = createAgentProjectSessionStorage({ projectRoot, pilotHome, sessionId });
    const restored = await resumedStorage.restore();
    const actual = {
      projectionError,
      closeEvents: closeEvents.map(event => event.type),
      closeItems: closeEvents.map(event => event.type === "steer_unapplied" ? event.itemId : undefined),
      durableTypes: restored.entries.map(entry => entry.type),
      mutations: restored.entries
        .filter(entry => entry.type === "inbox_mutation")
        .map(entry => entry.mutation),
      durableMessageCount: restored.entries.filter(entry => entry.type === "durable_message").length,
      diagnostics: restored.diagnostics,
    };
    assert.deepEqual(actual, {
      projectionError: "native steer projection failed",
      closeEvents: [],
      closeItems: [],
      durableTypes: ["turn_started", "inbox_mutation", "inbox_mutation", "durable_message"],
      mutations: ["insert", "claim"],
      durableMessageCount: 1,
      diagnostics: [],
    });
    console.log("A-STEER-001 native-projection-failure-after-ack", JSON.stringify(actual));
    await resumedStorage.dispose();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function hostEnabledPreconditionFailure() {
  const events = new LifecycleUnitEvents();
  const observed = [];
  events.subscribe(event => observed.push(event));
  const runtime = new HostTurnUnitRuntime({ sessionId: "s", turnId: "t", runId: "r" }, events);
  runtime.initialize([
    {
      id: "host.turn.precondition",
      owner: "test",
      stage: "hostInput",
      enabled: () => { throw new Error("precondition failed"); },
      execute: () => {},
    },
    {
      id: "host.turn.after",
      owner: "test",
      stage: "hostInput",
      execute: () => {},
    },
  ]);
  let error;
  try { await runtime.dispatch("hostInput"); }
  catch (caught) { error = caught; }
  const actual = { error: error?.message, eventTypes: observed.map(event => event.type), unitIds: observed.map(event => event.unitId) };
  assert.deepEqual(actual, { error: "precondition failed", eventTypes: [], unitIds: [] });
  console.log("A-HOST-001 enabled-precondition-throw", JSON.stringify(actual));
}

async function steerCloseStillCleansTitle() {
  const transcript = new InMemoryTranscriptWriter();
  const metadataStore = new SessionMetadataStore({ transcript, sessionId: "s" });
  let titleSignal;
  let resolveTitle;
  const titlePromise = new Promise(resolve => { resolveTitle = resolve; });
  const result = {
    type: "success", sessionId: "s", turnId: "t", stopReason: "completed", usage: {},
    permissionDenials: [], turns: 1, startedAt: "now", completedAt: "now",
  };
  const loop = {
    snapshotFileState: () => ({}),
    async *run(input) {
      yield { type: "turn_completed", sessionId: "s", turnId: "t", result };
      return { result, messages: input.turn.messages };
    },
  };
  const steer = {
    open() {}, drain: async () => [], drainOrClose: async () => ({ messages: [], closed: false }),
    claim: async () => {}, ack: () => false, close: async () => { throw new Error("steer close failed"); },
  };
  const external = new AbortController();
  let resolveRunError;
  const runner = new TurnRunner(loop, transcript, undefined, undefined, undefined,
    { cwd: process.cwd(), transcriptPath: "", collectFileArtifacts: false },
    { metadataStore, autoGenerateSessionTitle: true, sessionTitleProvider: {
      providerId: "probe",
      generate: async input => { titleSignal = input.signal; return await titlePromise; },
    } });
  const events = [];
  try {
    for await (const event of runner.run({ sessionId: "s", turnId: "t", messages: [],
      input: { type: "blocks", content: [{ type: "text", text: "hello" }] },
      abortSignal: external.signal, steer })) events.push(event);
  } catch (error) {
    resolveRunError = error;
  }
  external.abort("after-run");
  const actual = {
    runError: resolveRunError?.message,
    hasTurnFailed: events.some(event => event.type === "turn_failed"),
    titleSignalAborted: titleSignal?.aborted,
    entries: transcript.entries.map(entry => entry.type),
  };
  assert.deepEqual(actual, {
    runError: undefined,
    hasTurnFailed: true,
    titleSignalAborted: false,
    entries: ["turn_started", "accepted_input", "session_metadata", "agent_status_message", "turn_result", "session_metadata"],
  });
  console.log("A-M18-X09-steer-close-title-cleanup", JSON.stringify(actual));
  resolveTitle(null);
  await runner.dispose();
}

async function promptSuggestionBlocksTerminal() {
  const sessionId = "m18-prompt-suggestion-block";
  const turnId = "turn-prompt-suggestion-block";
  const transcript = new InMemoryTranscriptWriter();
  let enteredResolve;
  const entered = new Promise(resolve => { enteredResolve = resolve; });
  let releaseResolve;
  const release = new Promise(resolve => { releaseResolve = resolve; });
  const result = {
    type: "success", sessionId, turnId, stopReason: "completed", usage: {},
    permissionDenials: [], turns: 1, startedAt: "now", completedAt: "now",
    finalMessage: { role: "assistant", content: [{ type: "text", text: "Completed answer" }] },
  };
  const loop = {
    snapshotFileState: () => ({}),
    async *run(input) {
      yield { type: "turn_completed", sessionId, turnId, result };
      return { result, messages: input.turn.messages };
    },
  };
  const runner = new TurnRunner(
    loop,
    transcript,
    undefined,
    undefined,
    undefined,
    { cwd: process.cwd(), transcriptPath: "", collectFileArtifacts: false },
    {
      promptSuggestionGenerator: async input => {
        enteredResolve({ userPrompt: input.userPrompt, assistantResponse: input.assistantResponse });
        await release;
        return "Continue by checking the completed change";
      },
    },
  );
  const iterator = runner.run({
    sessionId,
    turnId,
    messages: [],
    input: { type: "text", text: "Complete the requested change" },
  });
  const events = [];
  let next = iterator.next();
  while (true) {
    const outcome = await Promise.race([
      next.then(value => ({ kind: "next", value })),
      entered.then(value => ({ kind: "entered", value })),
    ]);
    if (outcome.kind === "entered") break;
    if (outcome.value.done) break;
    events.push(outcome.value.value);
    next = iterator.next();
  }
  const beforeRelease = {
    eventTypes: events.map(event => event.type),
    durableTypes: transcript.entries.map(entry => entry.type),
    hasTurnResult: transcript.entries.some(entry => entry.type === "turn_result"),
    hasTurnCompletedEvent: events.some(event => event.type === "turn_completed"),
  };
  assert.equal(beforeRelease.hasTurnResult, false);
  assert.equal(beforeRelease.hasTurnCompletedEvent, false);
  releaseResolve();
  while (true) {
    const outcome = await next;
    if (outcome.done) break;
    events.push(outcome.value);
    next = iterator.next();
  }
  const afterRelease = {
    eventTypes: events.map(event => event.type),
    durableTypes: transcript.entries.map(entry => entry.type),
    suggestion: events.find(event => event.type === "prompt_suggestion")?.suggestion,
    turnResult: transcript.entries.find(entry => entry.type === "turn_result")?.result?.type,
  };
  assert.equal(afterRelease.suggestion, "Continue by checking the completed change");
  assert.equal(afterRelease.turnResult, "success");
  assert.ok(afterRelease.eventTypes.indexOf("prompt_suggestion") < afterRelease.eventTypes.indexOf("turn_completed"));
  console.log("A-M18-prompt-suggestion-blocks-terminal", JSON.stringify({ beforeRelease, afterRelease }));
}

async function promptSuggestionLateAfterDispose() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-m18-suggestion-dispose-"));
  const path = join(root, "session.jsonl");
  const sessionId = "m18-prompt-suggestion-dispose";
  const turnId = "turn-prompt-suggestion-dispose";
  const transcript = new JsonlTranscriptWriter({ path });
  let enteredResolve;
  const entered = new Promise(resolve => { enteredResolve = resolve; });
  let releaseResolve;
  const release = new Promise(resolve => { releaseResolve = resolve; });
  const result = {
    type: "success", sessionId, turnId, stopReason: "completed", usage: {},
    permissionDenials: [], turns: 1, startedAt: "now", completedAt: "now",
    finalMessage: { role: "assistant", content: [{ type: "text", text: "Completed answer" }] },
  };
  const loop = {
    snapshotFileState: () => ({}),
    async *run(input) {
      yield { type: "turn_completed", sessionId, turnId, result };
      return { result, messages: input.turn.messages };
    },
    async dispose() {},
  };
  const runner = new TurnRunner(
    loop,
    transcript,
    undefined,
    undefined,
    undefined,
    { cwd: root, transcriptPath: path, collectFileArtifacts: false },
    {
      promptSuggestionGenerator: async input => {
        enteredResolve({ abortedOnEntry: input.signal.aborted });
        await release;
        return "late suggestion after dispose";
      },
    },
  );
  const session = new AgentSession({ sessionId, turnRunner: runner });
  const events = [];
  const draining = (async () => {
    for await (const event of session.submit({ type: "text", text: "Complete before disposal" })) {
      events.push(event);
    }
  })();
  const enteredInfo = await entered;
  const disposePromise = session.dispose();
  releaseResolve();
  let drainError;
  try { await draining; } catch (error) { drainError = error; }
  let disposeError;
  try { await disposePromise; } catch (error) { disposeError = error; }
  const restored = await readTranscript(path);
  const actual = {
    eventTypes: events.map(event => event.type),
    providerAbortedOnEntry: enteredInfo.abortedOnEntry,
    suggestionCount: events.filter(event => event.type === "prompt_suggestion").length,
    turnCompletedCount: events.filter(event => event.type === "turn_completed").length,
    durableTypes: restored.entries.map(entry => entry.type),
    diagnostics: restored.diagnostics,
    sessionStatus: session.snapshot().status,
    drainError: drainError?.message,
    disposeError: disposeError?.message,
  };
  assert.equal(actual.suggestionCount, 1);
  assert.equal(actual.providerAbortedOnEntry, false);
  assert.equal(actual.turnCompletedCount, 0);
  assert.deepEqual(actual.durableTypes, ["turn_started", "accepted_input"]);
  assert.deepEqual(actual.diagnostics, []);
  assert.equal(actual.sessionStatus, "aborted");
  assert.equal(actual.drainError, "Durable turn turn-prompt-suggestion-dispose has not started.");
  assert.equal(actual.disposeError, undefined);
  console.log("A-M18-prompt-suggestion-late-after-dispose", JSON.stringify(actual));
  await rm(root, { recursive: true, force: true });
}

async function sessionTitleProviderSyncThrow() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-m18-title-sync-throw-"));
  const path = join(root, "session.jsonl");
  const sessionId = "m18-title-sync-throw";
  const turnId = "turn-title-sync-throw";
  const transcript = new JsonlTranscriptWriter({ path });
  let modelCalls = 0;
  const loop = {
    snapshotFileState: () => ({}),
    async *run() {
      modelCalls += 1;
      throw new Error("model must not run after title provider throw");
    },
  };
  const runner = new TurnRunner(
    loop,
    transcript,
    undefined,
    undefined,
    undefined,
    { cwd: root, transcriptPath: path, collectFileArtifacts: false },
    {
      metadataStore: new SessionMetadataStore({ transcript, sessionId }),
      autoGenerateSessionTitle: true,
      sessionTitleProvider: {
        providerId: "sync-throw-title-provider",
        generate() {
          throw new Error("title provider sync failure");
        },
      },
    },
  );
  const events = [];
  let runError;
  try {
    for await (const event of runner.run({
      sessionId,
      turnId,
      messages: [],
      input: { type: "text", text: "Trigger title generation" },
    })) events.push(event);
  } catch (error) {
    runError = error;
  }
  await transcript.close();
  const restored = await readTranscript(path);
  const actual = {
    modelCalls,
    runError: runError?.message,
    eventTypes: events.map(event => event.type),
    durableTypes: restored.entries.map(entry => entry.type),
    result: restored.entries.find(entry => entry.type === "turn_result")?.result?.type,
    resultStopReason: restored.entries.find(entry => entry.type === "turn_result")?.result?.stopReason,
    diagnostics: restored.diagnostics,
  };
  assert.equal(actual.modelCalls, 0);
  assert.equal(actual.runError, undefined);
  assert.equal(actual.result, "error");
  assert.deepEqual(actual.diagnostics, []);
  console.log("A-M18-title-provider-sync-throw", JSON.stringify(actual));
  await rm(root, { recursive: true, force: true });
}

async function forkFailureStates() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-fork-probe-"));
  try {
    const projectRoot = join(root, "project");
    const pilotHome = join(root, "pilot-home");
    const chatDir = getPilotProjectChatDir(projectRoot, pilotHome);
    const sourceSessionId = "web:s_fork_source";
    const targetSessionId = "web:s_fork_target";
    const sourceDir = join(chatDir, sourceSessionId);
    await mkdir(join(sourceDir, "subagents"), { recursive: true });
    await writeFile(join(sourceDir, "subagents", "child.jsonl"), "not-json\n", "utf8");
    const entries = [{
      type: "accepted_input", sessionId: targetSessionId, turnId: "turn-1", sequence: 1,
      createdAt: "2026-10-18T00:00:00.000Z", entryId: "entry-1", parentEntryId: null,
      messages: [{ role: "user", content: [{ type: "text", text: "fork" }] }],
    }];
    const input = { projectRoot, pilotHome, sourceSessionId, targetSessionId, entries };
    const concurrent = await Promise.allSettled([
      nodeProjectSessionForkPort.fork(input),
      nodeProjectSessionForkPort.fork(input),
    ]);
    const concurrentStates = concurrent.map((result) =>
      result.status === "fulfilled" ? "fulfilled" : (result.reason?.code ?? result.reason?.message),
    );
    assert.deepEqual(concurrentStates.sort(), ["EEXIST", "fulfilled"]);
    const targetTranscript = join(chatDir, `${targetSessionId}.jsonl`);
    const targetDir = join(chatDir, targetSessionId);
    assert.equal(await stat(targetTranscript).then(() => true).catch(() => false), true);
    assert.equal(await stat(targetDir).then(() => true).catch(() => false), true);
    const malformed = await readTranscript(join(targetDir, "subagents", "child.jsonl"));
    assert.deepEqual(malformed.entries, []);
    assert.deepEqual(malformed.diagnostics.map((diagnostic) => diagnostic.code), ["transcript_line_invalid"]);

    const failedRoot = await mkdtemp(join(tmpdir(), "pilotdeck-a-fork-copy-failure-"));
    try {
      const failedProjectRoot = join(failedRoot, "project");
      const failedPilotHome = join(failedRoot, "pilot-home");
      const failedChatDir = getPilotProjectChatDir(failedProjectRoot, failedPilotHome);
      const failedSourceDir = join(failedChatDir, sourceSessionId);
      await mkdir(failedSourceDir, { recursive: true });
      // A malformed auxiliary layout makes the copy complete but retargeting fail.
      await writeFile(join(failedSourceDir, "subagents"), "not-a-directory", "utf8");
      let copyFailure;
      try {
        await nodeProjectSessionForkPort.fork({
          projectRoot: failedProjectRoot,
          pilotHome: failedPilotHome,
          sourceSessionId,
          targetSessionId,
          entries,
        });
      } catch (error) {
        copyFailure = error;
      }
      assert.equal(copyFailure?.code, "ENOTDIR");
      assert.equal(await stat(join(failedChatDir, targetSessionId)).then(() => true).catch(() => false), false);
      assert.equal(await stat(join(failedChatDir, `${targetSessionId}.jsonl`)).then(() => true).catch(() => false), false);
      console.log("A-M04-fork-boundaries", JSON.stringify({
        concurrentStates,
        malformedDiagnostics: malformed.diagnostics.map((diagnostic) => diagnostic.code),
        copyFailure: copyFailure.code,
        partialTargetRemoved: true,
      }));
    } finally {
      await rm(failedRoot, { recursive: true, force: true });
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function malformedMiddleTranscriptStillRuns() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-malformed-middle-"));
  try {
    const projectRoot = join(root, "project");
    await mkdir(projectRoot, { recursive: true });
    await writeFile(join(projectRoot, "pilotdeck.yaml"),
      "schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test\n      models:\n        test: {}\n", "utf8");
    const sessionId = "web:s_malformed_middle";
    const storage = createAgentProjectSessionStorage({ projectRoot, pilotHome: projectRoot, sessionId });
    await storage.transcript.recordAcceptedInput(sessionId, "turn-1", [
      { role: "user", content: [{ type: "text", text: "first" }] },
    ]);
    await storage.transcript.recordAcceptedInput(sessionId, "turn-2", [
      { role: "user", content: [{ type: "text", text: "second" }] },
    ]);
    await storage.dispose();
    const original = (await readFile(storage.transcriptPath, "utf8")).trimEnd().split("\n");
    await writeFile(storage.transcriptPath, [original[0], "{corrupt-middle", original[1]].join("\n") + "\n", "utf8");
    const restored = await createAgentProjectSessionStorage({
      projectRoot, pilotHome: projectRoot, sessionId,
    }).restore();
    const model = {
      async *stream() {
        yield { type: "request_started", provider: "test", model: "test" };
        yield { type: "message_start", role: "assistant" };
        yield { type: "text_delta", text: "continued" };
        yield { type: "message_end", finishReason: "stop" };
      },
      getCapabilities: () => DEFAULT_MODEL_CAPABILITIES,
      getMultimodal: () => ({ input: ["text"] }),
      getProviderProtocol: () => "openai",
      getProviderBaseUrl: () => undefined,
    };
    const local = createLocalGateway({
      projectRoot,
      pilotHome: projectRoot,
      fallbackProjectRoot: projectRoot,
      __testModelFactory: () => model,
    });
    const events = [];
    let error;
    try {
      for await (const event of local.gateway.submitTurn({
        sessionKey: sessionId,
        projectKey: projectRoot,
        channelKey: "test",
        workspaceCwd: projectRoot,
        message: "third",
      })) events.push(event);
    } catch (caught) {
      error = caught;
    }
    const actual = {
      diagnostics: restored.diagnostics.map(diagnostic => ({ code: diagnostic.code, line: diagnostic.line, severity: diagnostic.severity })),
      restoredSequences: restored.entries.map(entry => entry.sequence),
      completed: events.some(event => event.type === "turn_completed"),
      error: error?.message,
    };
    assert.deepEqual(actual, {
      diagnostics: [{ code: "transcript_line_invalid", line: 2, severity: "error" }],
      restoredSequences: [1, 2],
      completed: true,
      error: undefined,
    });
    console.log("A-RESTORE-002-malformed-middle-still-runs", JSON.stringify(actual));
    await local.dispose();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function invalidShapeReadExportSplit() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-invalid-shape-"));
  try {
    const projectRoot = join(root, "project");
    await mkdir(projectRoot, { recursive: true });
    await writeFile(join(projectRoot, "pilotdeck.yaml"),
      "schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test\n      models:\n        test: {}\n", "utf8");
    const sessionId = "web:s_invalid_shape";
    const storage = createAgentProjectSessionStorage({ projectRoot, pilotHome: projectRoot, sessionId });
    await storage.transcript.recordAcceptedInput(sessionId, "turn-1", [
      { role: "user", content: [{ type: "text", text: "valid history" }] },
    ]);
    await storage.dispose();
    const lines = (await readFile(storage.transcriptPath, "utf8")).trimEnd().split("\n");
    await writeFile(storage.transcriptPath, [lines[0], "{}"].join("\n") + "\n", "utf8");
    const local = createLocalGateway({ projectRoot, pilotHome: projectRoot, fallbackProjectRoot: projectRoot });
    let readError;
    let exportError;
    let nativeManifestError;
    let nativeEntriesError;
    let readMessages = 0;
    try {
      const result = await local.gateway.readSessionMessages({ projectKey: projectRoot, sessionKey: sessionId });
      readMessages = result.messages.length;
    } catch (error) {
      readError = { code: error?.code, message: error?.message };
    }
    try {
      await local.gateway.exportSessionTranscript({ projectKey: projectRoot, sessionKey: sessionId });
    } catch (error) {
      exportError = { code: error?.code, message: error?.message };
    }
    try {
      await local.gateway.nativeArchiveManifest({ projectKey: projectRoot, sessionKey: sessionId });
    } catch (error) {
      nativeManifestError = { code: error?.code, message: error?.message };
    }
    try {
      await local.gateway.nativeArchiveEntries({ projectKey: projectRoot, sessionKey: sessionId, limit: 10 });
    } catch (error) {
      nativeEntriesError = { code: error?.code, message: error?.message };
    }
    const actual = { readMessages, readError, exportError, nativeManifestError, nativeEntriesError };
    assert.equal(readError, undefined);
    assert.equal(readMessages > 0, true);
    assert.deepEqual(exportError, {
      code: "SESSION_TRANSCRIPT_INVALID",
      message: "Cannot export a transcript with invalid entries.",
    });
    assert.deepEqual(nativeManifestError, {
      code: "SESSION_TRANSCRIPT_INVALID",
      message: "Cannot read a native archive with invalid entries.",
    });
    assert.deepEqual(nativeEntriesError, nativeManifestError);
    console.log("A-RESTORE-002-invalid-shape-read-export-split", JSON.stringify(actual));
    await local.dispose();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function restoreValidationReadSideSplit() {
  const cases = [
    { name: "duplicate-sequence", mutate: (entries) => {
      entries[1].sequence = entries[0].sequence;
      entries[1].parentEntryId = null;
      return "sequence_not_increasing";
    } },
    { name: "duplicate-entry-id", mutate: (entries) => {
      entries[1].entryId = entries[0].entryId;
      entries[1].parentEntryId = null;
      return "duplicate_entry_id";
    } },
    { name: "sequence-gap", mutate: (entries) => {
      entries[1].sequence = entries[0].sequence + 2;
      return undefined;
    } },
  ];
  const observed = [];
  for (const probe of cases) {
    const root = await mkdtemp(join(tmpdir(), `pilotdeck-a-restore-${probe.name}-`));
    try {
      const projectRoot = join(root, "project");
      await mkdir(projectRoot, { recursive: true });
      await writeFile(join(projectRoot, "pilotdeck.yaml"),
        "schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test\n      models:\n        test: {}\n", "utf8");
      const sessionId = `web:s_restore_${probe.name}`;
      const storage = createAgentProjectSessionStorage({ projectRoot, pilotHome: projectRoot, sessionId });
      await storage.transcript.recordAcceptedInput(sessionId, "turn-1", [
        { role: "user", content: [{ type: "text", text: "first" }] },
      ]);
      await storage.transcript.recordAcceptedInput(sessionId, "turn-2", [
        { role: "user", content: [{ type: "text", text: "second" }] },
      ]);
      await storage.dispose();
      const entries = (await readFile(storage.transcriptPath, "utf8")).trimEnd().split("\n").map((line) => JSON.parse(line));
      const expectedRestoreError = probe.mutate(entries);
      await writeFile(storage.transcriptPath, entries.map((entry) => JSON.stringify(entry)).join("\n") + "\n", "utf8");
      const local = createLocalGateway({ projectRoot, pilotHome: projectRoot, fallbackProjectRoot: projectRoot });
      let readError;
      let exportError;
      let readMessages = 0;
      try {
        const result = await local.gateway.readSessionMessages({ projectKey: projectRoot, sessionKey: sessionId });
        readMessages = result.messages.length;
      } catch (error) {
        readError = { code: error?.code, message: error?.message };
      }
      try {
        await local.gateway.exportSessionTranscript({ projectKey: projectRoot, sessionKey: sessionId });
      } catch (error) {
        exportError = { code: error?.code, message: error?.message };
      }
      let restoreError;
      const restoredStorage = createAgentProjectSessionStorage({ projectRoot, pilotHome: projectRoot, sessionId });
      try {
        await restoredStorage.restore();
      } catch (error) {
        restoreError = error?.code ?? error?.message;
      } finally {
        await restoredStorage.dispose().catch(() => undefined);
      }
      const actual = { readMessages, readError, exportError, restoreError };
      assert.equal(readError, undefined);
      assert.equal(readMessages > 0, true);
      assert.equal(exportError, undefined);
      assert.equal(restoreError, expectedRestoreError);
      observed.push({ name: probe.name, ...actual });
      await local.dispose();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }
  assert.deepEqual(observed.map(({ name, restoreError }) => ({ name, restoreError })), [
    { name: "duplicate-sequence", restoreError: "sequence_not_increasing" },
    { name: "duplicate-entry-id", restoreError: "duplicate_entry_id" },
    { name: "sequence-gap", restoreError: undefined },
  ]);
  console.log("A-RESTORE-002-validation-read-side-split", JSON.stringify(observed));
}

async function malformedMiddleCheckpointStillMatches() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-restore-checkpoint-"));
  try {
    const projectRoot = join(root, "project");
    await mkdir(projectRoot, { recursive: true });
    await writeFile(join(projectRoot, "pilotdeck.yaml"),
      "schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test\n      models:\n        test: {}\n", "utf8");
    const sessionId = "web:s_restore_checkpoint";
    const storage = createAgentProjectSessionStorage({ projectRoot, pilotHome: projectRoot, sessionId });
    await storage.transcript.recordSessionMetadata(sessionId, "turn-1", { title: "first" });
    await storage.transcript.recordSessionMetadata(sessionId, "turn-2", { title: "second" });
    await storage.dispose();
    const checkpoint = JSON.parse(await readFile(storage.projectionCheckpointPath, "utf8"));
    const lines = (await readFile(storage.transcriptPath, "utf8")).trimEnd().split("\n");
    assert.equal(checkpoint.asOfSequence, 2);
    await writeFile(storage.transcriptPath, [lines[0], "{corrupt-before-anchor", lines[1]].join("\n") + "\n", "utf8");

    const restored = createAgentProjectSessionStorage({ projectRoot, pilotHome: projectRoot, sessionId });
    const readResult = await restored.restore();
    const metadata = restored.projections.snapshot().values["agent-transcript.metadata"];
    const next = await restored.transcript.recordSessionMetadata(sessionId, "turn-3", { title: "third" });
    const actual = {
      diagnostics: readResult.diagnostics.map((diagnostic) => ({ code: diagnostic.code, line: diagnostic.line, severity: diagnostic.severity })),
      checkpointAsOf: checkpoint.asOfSequence,
      restoredSequences: readResult.entries.map((entry) => entry.sequence),
      projectedTitle: metadata?.title,
      nextSequence: next === undefined ? restored.events.snapshotState().sequence : restored.events.snapshotState().sequence,
    };
    assert.deepEqual(actual, {
      diagnostics: [{ code: "transcript_line_invalid", line: 2, severity: "error" }],
      checkpointAsOf: 2,
      restoredSequences: [1, 2],
      projectedTitle: "second",
      nextSequence: 3,
    });
    console.log("A-RESTORE-002-malformed-middle-checkpoint-still-matches", JSON.stringify(actual));
    await restored.dispose();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function malformedTrailingTranscriptStillRuns() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-restore-trailing-"));
  try {
    const projectRoot = join(root, "project");
    await mkdir(projectRoot, { recursive: true });
    await writeFile(join(projectRoot, "pilotdeck.yaml"),
      "schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test\n      models:\n        test: {}\n", "utf8");
    const sessionId = "web:s_restore_trailing";
    const storage = createAgentProjectSessionStorage({ projectRoot, pilotHome: projectRoot, sessionId });
    await storage.transcript.recordSessionMetadata(sessionId, "turn-1", { title: "first" });
    await storage.transcript.recordSessionMetadata(sessionId, "turn-2", { title: "second" });
    await storage.dispose();
    await appendFile(storage.transcriptPath, "{corrupt-trailing\n", "utf8");
    const restored = await createAgentProjectSessionStorage({ projectRoot, pilotHome: projectRoot, sessionId }).restore();
    const actual = {
      diagnostics: restored.diagnostics.map((diagnostic) => ({ code: diagnostic.code, line: diagnostic.line, severity: diagnostic.severity })),
      restoredSequences: restored.entries.map((entry) => entry.sequence),
    };
    assert.deepEqual(actual, {
      diagnostics: [{ code: "transcript_line_invalid", line: 3, severity: "error" }],
      restoredSequences: [1, 2],
    });
    console.log("A-RESTORE-002-malformed-trailing-still-restores", JSON.stringify(actual));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function oversizedTranscriptReadSideSplit() {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-a-restore-too-large-"));
  try {
    const projectRoot = join(root, "project");
    await mkdir(projectRoot, { recursive: true });
    await writeFile(join(projectRoot, "pilotdeck.yaml"),
      "schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test\n      models:\n        test: {}\n", "utf8");
    const sessionId = "web:s_restore_too_large";
    const storage = createAgentProjectSessionStorage({ projectRoot, pilotHome: projectRoot, sessionId });
    await storage.dispose();
    const oversized = `{"type":"oversized_probe","payload":"${"x".repeat(50 * 1024 * 1024)}"}\n`;
    await writeFile(storage.transcriptPath, oversized, "utf8");

    const restored = await createAgentProjectSessionStorage({ projectRoot, pilotHome: projectRoot, sessionId }).restore();
    const local = createLocalGateway({
      projectRoot,
      pilotHome: projectRoot,
      fallbackProjectRoot: projectRoot,
      __testModelFactory: () => ({
        async *stream() {
          yield { type: "request_started", provider: "test", model: "test" };
          yield { type: "message_start", role: "assistant" };
          yield { type: "text_delta", text: "continued after oversized history" };
          yield { type: "message_end", finishReason: "stop" };
        },
        getCapabilities: () => DEFAULT_MODEL_CAPABILITIES,
        getMultimodal: () => ({ input: ["text"] }),
        getProviderProtocol: () => "openai",
        getProviderBaseUrl: () => undefined,
      }),
    });
    let readError;
    let exportError;
    let nativeManifestError;
    let nativeEntriesError;
    let readMessages = 0;
    try {
      readMessages = (await local.gateway.readSessionMessages({ projectKey: projectRoot, sessionKey: sessionId })).messages.length;
    } catch (error) {
      readError = { code: error?.code, message: error?.message };
    }
    try { await local.gateway.exportSessionTranscript({ projectKey: projectRoot, sessionKey: sessionId }); }
    catch (error) { exportError = { code: error?.code, message: error?.message }; }
    try { await local.gateway.nativeArchiveManifest({ projectKey: projectRoot, sessionKey: sessionId }); }
    catch (error) { nativeManifestError = { code: error?.code, message: error?.message }; }
    try { await local.gateway.nativeArchiveEntries({ projectKey: projectRoot, sessionKey: sessionId, limit: 10 }); }
    catch (error) { nativeEntriesError = { code: error?.code, message: error?.message }; }

    const events = [];
    let submitError;
    try {
      for await (const event of local.gateway.submitTurn({
        sessionKey: sessionId,
        projectKey: projectRoot,
        channelKey: "test",
        workspaceCwd: projectRoot,
        message: "new turn after oversized transcript",
      })) events.push(event);
    } catch (error) {
      submitError = { code: error?.code, message: error?.message };
    }
    const actual = {
      fileBytes: Buffer.byteLength(oversized),
      restore: {
        entries: restored.entries.length,
        diagnostics: restored.diagnostics.map(diagnostic => ({ code: diagnostic.code, severity: diagnostic.severity })),
      },
      readMessages,
      readError,
      exportError,
      nativeManifestError,
      nativeEntriesError,
      submit: {
        completed: events.some(event => event.type === "turn_completed"),
        error: submitError,
        eventTypes: events.map(event => event.type),
      },
    };
    assert.equal(actual.fileBytes > 50 * 1024 * 1024, true);
    assert.deepEqual(actual.restore, {
      entries: 0,
      diagnostics: [{ code: "transcript_too_large", severity: "error" }],
    });
    assert.equal(actual.readError, undefined);
    assert.equal(actual.readMessages, 0);
    assert.deepEqual(actual.exportError, {
      code: "SESSION_TRANSCRIPT_INVALID",
      message: "Cannot export a transcript with invalid entries.",
    });
    assert.deepEqual(actual.nativeManifestError, {
      code: "SESSION_TRANSCRIPT_INVALID",
      message: "Cannot read a native archive with invalid entries.",
    });
    assert.deepEqual(actual.nativeEntriesError, actual.nativeManifestError);
    assert.equal(actual.submit.completed, true);
    assert.equal(actual.submit.error, undefined);
    console.log("A-RESTORE-002-too-large-read-resume-split", JSON.stringify(actual));
    await local.dispose();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

if (process.argv.includes("--world-overlap-only")) {
  await gatewaySessionWorldUploadScope(false, false, false, true, true);
  process.exit(0);
}

if (process.argv.includes("--world-close-import-only")) {
  await gatewaySessionWorldUploadScope(false, false, false, false, false, true);
  process.exit(0);
}

if (process.argv.includes("--input-followup-synthetic-only")) {
  await factoryFollowupSyntheticCandidateIsolation();
  process.exit(0);
}

if (process.argv.includes("--active-dispose-only")) {
  await activeHandleDisposeNative();
  process.exit(0);
}

if (process.argv.includes("--agent-handle-queue-maintenance-only")) {
  await agentHandleQueueMaintenanceLifecycle();
  process.exit(0);
}

if (process.argv.includes("--gateway-event-sink-replay-only")) {
  await gatewayEventSinkReplayInterleave();
  process.exit(0);
}

if (process.argv.includes("--world-timeout-only")) {
  await gatewaySessionWorldUploadScope(false, false, false, true);
  process.exit(0);
}

if (process.argv.includes("--world-cancel-rpc-only")) {
  await gatewaySessionWorldUploadScope(false, true, true);
  process.exit(0);
}

if (process.argv.includes("--world-cancel-only")) {
  await gatewaySessionWorldUploadScope(false, true);
  process.exit(0);
}

if (process.argv.includes("--world-recreate-only")) {
  await gatewaySessionWorldUploadScope(true);
  process.exit(0);
}

if (process.argv.includes("--world-upload-only")) {
  await gatewaySessionWorldUploadScope();
  process.exit(0);
}

if (process.argv.includes("--project-scope-only")) {
  await gatewayProjectScopeFactoryMatrix();
  process.exit(0);
}

if (process.argv.includes("--path-sidechain-only")) {
  await nativeSessionPathCollision();
  await nativeSubagentPathCollision();
  await nativeSessionPathDeleteCollision();
  await nativeRecordedForeignIdentity();
  await forkFailureStates();
  process.exit(0);
}

if (process.argv.includes("--steer-factory-only")) {
  await steerFactoryStdioGatewayMatrix();
  process.exit(0);
}

if (process.argv.includes("--host-precondition-only")) {
  await hostEnabledPreconditionFailure();
  process.exit(0);
}

if (process.argv.includes("--checkpoint-save-failure-only")) {
  await projectionCheckpointSaveFailureRetention();
  process.exit(0);
}

if (process.argv.includes("--restore-too-large-only")) {
  await oversizedTranscriptReadSideSplit();
  process.exit(0);
}

if (process.argv.includes("--restore-state-seed-only")) {
  await restoreStateMismatchDuplicatesHistory();
  await nativeRestoreStateSeedMatrix();
  await nativeRestoreStateDomainBypass();
  process.exit(0);
}

if (process.argv.includes("--cross-process-boundary-only")) {
  await nativeStorageCrossProcessRace();
  await gatewayLiveOwnerCrossProcessLateTerminal();
  process.exit(0);
}

if (process.argv.includes("--operation-ledger-only")) {
  await operationLedgerConflictingUnknownReplay();
  await operationLedgerNativeJsonlRecoveryMatrix();
  process.exit(0);
}

if (process.argv.includes("--operation-ledger-cross-process-only")) {
  await operationLedgerCrossProcessTerminalRace();
  process.exit(0);
}

if (process.argv.includes("--m04-commit-boundary-only")) {
  await memoryRestoreReadMismatch();
  await partialOperationRecovery();
  await transcriptChainCycleOverflow();
  await commitOperationIdCrossSessionReuse();
  await nativeCommitOperationIdCrossSessionReuse();
  process.exit(0);
}

if (process.argv.includes("--m18-artifact-recordkind-only")) {
  await artifactFingerprintSamplingRace();
  await artifactCrossProcessCollectorRace();
  await factoryHandleRecordKindSearchBoundary();
  await artifactNativePersistenceFailureStillPublishes();
  await artifactFactoryShellGatewayMatrix();
  process.exit(0);
}

if (process.argv.includes("--m18-gateway-artifact-path-collision-only")) {
  await gatewayArtifactPathCollision();
  process.exit(0);
}

if (process.argv.includes("--m04-user-dialog-journal-cross-process-only")) {
  await gatewayUserDialogJournalCrossProcessRace();
  process.exit(0);
}

if (process.argv.includes("--m04-gateway-replay-record-after-terminal-only")) {
  await gatewayReplayRecordAfterTerminal();
  process.exit(0);
}

if (process.argv.includes("--m04-compaction-noncooperative-timeout-only")) {
  await manualCompactionNonCooperativeTimeout();
  process.exit(0);
}

if (process.argv.includes("--m04-async-adapter-optional-capabilities-only")) {
  await asyncTranscriptAdapterOptionalCapabilities();
  process.exit(0);
}

if (process.argv.includes("--m01-agent-handle-admission-guards-only")) {
  await agentHandleAdmissionGuards();
  process.exit(0);
}

if (process.argv.includes("--m18-prompt-suggestion-terminal-only")) {
  await promptSuggestionBlocksTerminal();
  process.exit(0);
}

if (process.argv.includes("--m18-prompt-suggestion-dispose-only")) {
  await promptSuggestionLateAfterDispose();
  process.exit(0);
}

if (process.argv.includes("--m18-title-provider-sync-throw-only")) {
  await sessionTitleProviderSyncThrow();
  process.exit(0);
}

if (process.argv.includes("--m01-m04-lifecycle-only")) {
  await turnRunnerDisposeCloseFailure();
  await nativeTurnRunnerDisposeClose();
  await jsonlWriterAppendFailureCloseBoundary();
  await projectSessionDisposeFlushFailure();
  await factoryDisposeComposition();
  await activeHandleDisposeNative();
  await steerProjectionFailureAfterAck();
  await steerNativeProjectionFailureAfterAck();
  process.exit(0);
}

if (process.argv.includes("--m18-m04-read-metadata-only")) {
  await metadataTailRace();
  await metadataNativeJsonlTailRace();
  await metadataCandidateAlias();
  await projectedUsageLoss();
  await projectedUsageLossNativeJsonl();
  await malformedMiddleTranscriptStillRuns();
  await invalidShapeReadExportSplit();
  await restoreValidationReadSideSplit();
  await malformedMiddleCheckpointStillMatches();
  await malformedTrailingTranscriptStillRuns();
  process.exit(0);
}

if (process.argv.includes("--m01-m04-recorder-compaction-only")) {
  await recorderPartialToolResultBatch();
  await recorderNativeJsonlPartialToolResultBatch();
  await recorderNativeShellSideEffectMatrix();
  await recorderFullLoopShellFailureMatrix();
  await recorderFactoryStdioGatewayMatrix();
  await recorderSuffixAndCloseInterleave();
  await manualCompactionUnknownTerminal();
  await manualCompactionNativeUnknownTerminal();
  await manualCompactionGatewayTerminalProjection();
  process.exit(0);
}

if (process.argv.includes("--m04-projection-recovery-only")) {
  await projectionDiagnosticFailure();
  await projectionCheckpointStaleCellWatermark();
  await projectionCheckpointCrossProcessWatermarkRegression();
  await projectionCheckpointSaveFailureRetention();
  await projectionRegistryColdReplayMutationBoundary();
  await projectionRegistryListenerFailure();
  await projectionHydratePartialFailure();
  await malformedReplacementJournalAmbiguity();
  await replacementRecoveryCrossProcessRace();
  process.exit(0);
}

if (process.argv.includes("--m04-storage-scope-fork-only")) {
  await asyncTranscriptAdapterBoundary();
  await asyncTranscriptAdapterReadFaults();
  await asyncTranscriptAdapterNestedArtifactFork();
  await scopeOwnershipAndChildTranscriptBoundary();
  await jsonlPersistenceAcknowledgementLost();
  await nativeSessionPathCollision();
  await nativeSubagentPathCollision();
  await nativeSessionPathDeleteCollision();
  await nativeRecordedForeignIdentity();
  await forkFailureStates();
  process.exit(0);
}

if (process.argv.includes("--m04-restore-append-interleave-only")) {
  await projectSessionRestoreAppendInterleave();
  process.exit(0);
}

if (process.argv.includes("--m04-storage-flush-dispose-only")) {
  await projectSessionDisposeFlushFailure();
  process.exit(0);
}

if (process.argv.includes("--m04-read-recovery-only")) {
  await asyncTranscriptAdapterReadRecoveryOrdering();
  process.exit(0);
}

if (process.argv.includes("--m04-replacement-catalog-recovery-only")) {
  await asyncReplacementCatalogRecoveryBoundary();
  process.exit(0);
}

if (process.argv.includes("--m04-async-fork-kill-worker")) {
  const index = process.argv.indexOf("--m04-async-fork-kill-worker");
  await asyncForkPartialFailureCleanup({ phase: process.argv[index + 1], root: process.argv[index + 2] });
  process.exit(0);
}

if (process.argv.includes("--m04-async-fork-child-kill-only")) {
  await asyncForkChildKillResidue();
  process.exit(0);
}

if (process.argv.includes("--m04-async-payload-alias-scope-only")) {
  await asyncToolResultPayloadRestoreDiagnosis(["paired-live-alias-allocation", "paired-reallocated-alias"]);
  process.exit(0);
}

if (process.argv.includes("--m04-async-payload-restore-only")) {
  await asyncToolResultPayloadRestoreDiagnosis();
  process.exit(0);
}

if (process.argv.includes("--m04-async-fork-residue-gateway-only")) {
  await asyncForkResidueGatewayDiscoveryAndDelete();
  process.exit(0);
}

if (process.argv.includes("--m04-async-fork-cleanup-only")) {
  await asyncForkPartialFailureCleanup();
  process.exit(0);
}

if (process.argv.includes("--m04-native-jsonl-child-kill-only")) {
  await nativeJsonlChildKillRecovery();
  process.exit(0);
}

await inputCandidateMismatch();
await syntheticInputCandidateMismatch();
await nativeInputCandidateMismatch();
await factoryHandleInputCandidateMismatch();
await factoryFollowupInputCandidateIsolation();
await factoryFollowupSyntheticCandidateIsolation();
await factoryHandleSyntheticCandidateMismatch();
await factoryHandleRecordKindSearchBoundary();
await asyncTranscriptAdapterBoundary();
await asyncTranscriptAdapterNestedArtifactFork();
await projectSessionRestoreAppendInterleave();
await projectSessionDisposeFlushFailure();
await asyncTranscriptAdapterReadRecoveryOrdering();
await asyncReplacementCatalogRecoveryBoundary();
await asyncForkPartialFailureCleanup();
await artifactFingerprintSamplingRace();
await artifactPersistenceFailureStillPublishes();
await artifactLiveHistorySplit();
await artifactNativePersistenceFailureStillPublishes();
await artifactFactoryShellGatewayMatrix();
await gatewayRegistryAppendFailureReattachGap();
await gatewayTerminalRegistryAcknowledgementMatrix();
await gatewayRegistryWsReadRestartProjection();
await recorderPartialToolResultBatch();
await recorderNativeJsonlPartialToolResultBatch();
await recorderNativeShellSideEffectMatrix();
await recorderFullLoopShellFailureMatrix();
await recorderFactoryStdioGatewayMatrix();
await recorderSuffixAndCloseInterleave();
await metadataTailRace();
await metadataNativeJsonlTailRace();
await metadataCandidateAlias();
await partialOperationRecovery();
await projectedUsageLoss();
await projectedUsageLossNativeJsonl();
await manualCompactionUnknownTerminal();
await manualCompactionNativeUnknownTerminal();
await manualCompactionGatewayTerminalProjection();
await persistenceAcknowledgementLost();
await subscriberReadReentrancyDeadlock();
await subscriberContractMatrix();
await transcriptChainCycleOverflow();
await restoreStateMismatchDuplicatesHistory();
await nativeRestoreStateSeedMatrix();
await nativeRestoreStateDomainBypass();
await nativeCommitOperationIdCrossSessionReuse();
await commitOperationIdCrossSessionReuse();
await nativeSessionPathCollision();
await nativeSubagentPathCollision();
await nativeSessionPathDeleteCollision();
await nativeRecordedForeignIdentity();
await turnRunnerDisposeCloseFailure();
await activeHandleDisposeNative();
await nativeTurnRunnerDisposeClose();
await jsonlWriterAppendFailureCloseBoundary();
await factoryDisposeComposition();
await scopeOwnershipAndChildTranscriptBoundary();
await jsonlPersistenceAcknowledgementLost();
await nativeStorageCrossProcessRace();
await gatewayLiveOwnerCrossProcessLateTerminal();
await gatewayRegistrySigkillRecoveryMatrix();
await gatewayWsSigkillRecoveryMatrix();
await recordKindReceiptSearchSplit();
await projectionDiagnosticFailure();
await projectionCheckpointStaleCellWatermark();
await projectionCheckpointCrossProcessWatermarkRegression();
await projectionRegistryColdReplayMutationBoundary();
await projectionRegistryListenerFailure();
await projectionHydratePartialFailure();
await memoryRestoreReadMismatch();
await malformedReplacementJournalAmbiguity();
await replacementRecoveryCrossProcessRace();
await operationLedgerConflictingUnknownReplay();
await operationLedgerNativeJsonlRecoveryMatrix();
await gatewayProjectScopeFactoryMatrix();
await gatewaySessionWorldUploadScope();
await gatewaySessionWorldUploadScope(true);
await gatewaySessionWorldUploadScope(false, true);
await gatewaySessionWorldUploadScope(false, true, true);
await gatewaySessionWorldUploadScope(false, false, false, true);
await gatewaySessionWorldUploadScope(false, false, false, true, true);
await steerFactoryStdioGatewayMatrix();
await steerProjectionFailureAfterAck();
await steerNativeProjectionFailureAfterAck();
await hostEnabledPreconditionFailure();
await steerCloseStillCleansTitle();
await forkFailureStates();
await malformedMiddleTranscriptStillRuns();
await invalidShapeReadExportSplit();
await restoreValidationReadSideSplit();
await malformedMiddleCheckpointStillMatches();
await malformedTrailingTranscriptStillRuns();
