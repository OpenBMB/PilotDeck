import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { CommitLedger } from "../../src/agent/loop/CommitLedger.js";
import { applyToolResultMessages } from "../../src/agent/loop/tools/applyToolResultMessages.js";
import { commitToolBatch, executeToolBatch } from "../../src/agent/loop/tools/toolBatchStages.js";
import { LoopPluginRuntime } from "../../src/agent/loop/plugins/LoopPluginRuntime.js";
import { createRecoveryPolicies } from "../../src/agent/loop/plugins/builtin/recoveryPolicies.js";
import { AgentLoopModelState } from "../../src/agent/loop/model/AgentLoopModelState.js";
import { ToolExecution } from "../../src/agent/loop/tools/toolExecution.js";
import type { AgentEvent } from "../../src/agent/protocol/events.js";
import { commitTranscript, CommitResultUnknownError, type CommitReceipt } from "../../src/agent/runtime/context/CommitReceipt.js";
import { ContextStore } from "../../src/agent/runtime/context/ContextStore.js";
import { appendLoopContext, bindLoopContext, persistLoopMessage, recoverCommittedProjection } from "../../src/agent/runtime/context/loopContext.js";
import { AgentSessionEventRecorder } from "../../src/agent/session/AgentSessionEventRecorder.js";
import { HookRuntime } from "../../src/extension/hooks/execution/HookRuntime.js";
import { GatewayPermissionBus } from "../../src/gateway/permission/GatewayPermissionBus.js";
import { createGatewayPermissionHook } from "../../src/gateway/permission/createGatewayPermissionHook.js";
import { LifecycleRuntime } from "../../src/lifecycle/runtime/LifecycleRuntime.js";
import type { CanonicalMessage } from "../../src/model/index.js";
import { createDefaultPermissionContext, PermissionRuntime } from "../../src/permission/index.js";
import { JsonlSessionEventStore } from "../../src/session/events/JsonlSessionEventStore.js";
import { FileHistoryStore } from "../../src/session/filesystem/FileHistoryStore.js";
import { JsonlTranscriptWriter } from "../../src/session/transcript/JsonlTranscriptWriter.js";
import { classifyDurableMessageEntry } from "../../src/session/transcript/TranscriptEntry.js";
import { readTranscript } from "../../src/session/transcript/TranscriptReader.js";
import { createWriteFileTool } from "../../src/tool/builtin/writeFile.js";
import { createExecutionWorldBundleWithOwner, createNodeExecutionWorldBundle, type ExecutionWorldBundle } from "../../src/tool/execution-world/ExecutionWorldBundle.js";
import { ToolRuntime } from "../../src/tool/execution/ToolRuntime.js";
import type { PilotDeckToolRuntimeContext } from "../../src/tool/protocol/types.js";
import type { CanonicalToolCall } from "../../src/model/index.js";
import { ToolRegistry } from "../../src/tool/registry/ToolRegistry.js";
import { NsjailSessionExecutionProvider } from "../../src/sandbox/nsjail/NsjailProvider.js";
import { nextSessionExecutionBinding } from "../../src/sandbox/SessionExecutionStorage.js";
import { GatewayInteractionCoordinator } from "../../src/gateway/client/GatewayInteractionCoordinator.js";
import { InProcessGateway } from "../../src/gateway/client/InProcessGateway.js";
import { RemoteGateway } from "../../src/gateway/client/RemoteGateway.js";
import { GatewayWsClient } from "../../src/gateway/client/GatewayWsClient.js";
import { startGatewayServer } from "../../src/gateway/server/GatewayServer.js";
import type { SessionRouter } from "../../src/gateway/SessionRouter.js";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

async function drain<T>(iterator: AsyncGenerator<AgentEvent, T, unknown>): Promise<T> {
  for (;;) {
    const next = await iterator.next();
    if (next.done) return next.value;
  }
}

async function fixture(t: { after(callback: () => Promise<void>): void }, bus = new GatewayPermissionBus(),
  options: { calls?: CanonicalToolCall[]; fileHistory?: boolean } = {}) {
  const runRoot = await mkdtemp(join(tmpdir(), "pd-d-joint-"));
  const path = join(runRoot, "session.jsonl");
  let root = runRoot;
  let closeExecution: () => Promise<void>;
  let native: ExecutionWorldBundle;
  if (process.env.PILOTDECK_D_NSJAIL_JOINT === "1") {
    assert.equal(process.platform, "linux");
    assert.ok(process.env.PILOTDECK_NSJAIL_ROOTFS);
    const provider = new NsjailSessionExecutionProvider({
      rootfs: process.env.PILOTDECK_NSJAIL_ROOTFS,
      executable: process.env.PILOTDECK_NSJAIL_BIN,
      sessionsRoot: runRoot,
    });
    t.after(() => provider.dispose());
    const readiness = await provider.probe();
    assert.equal(readiness.ready, true, readiness.reason);
    const binding = await nextSessionExecutionBinding(runRoot, "s", { network: "deny" });
    const handle = await provider.createSession(binding);
    root = binding.storage.workspace;
    native = handle.world;
    closeExecution = () => handle.dispose();
  } else {
    native = createNodeExecutionWorldBundle({ sandboxMode: "danger-full-access" });
    closeExecution = () => native.dispose();
  }
  let writes = 0;
  let afterWrite: (() => Promise<void>) | undefined;
  const world = createExecutionWorldBundleWithOwner({ ...native, fs: {
    ...native.fs, async writeText(...args) {
      writes++;
      const written = await native.fs.writeText(...args);
      await afterWrite?.();
      return written;
    },
  } }, closeExecution);
  let writer = new JsonlTranscriptWriter({ path });
  const hooks = new HookRuntime({ PermissionRequest: [{ hooks: [{ type: "callback", name: "gateway" }] }] });
  const lifecycle = new LifecycleRuntime(hooks);
  t.after(async () => {
    bus.denySession("s", "test cleanup");
    await lifecycle.dispose();
    await world.dispose();
    await writer.close();
    await rm(runRoot, { recursive: true, force: true });
  });
  const controller = new AbortController();
  const permissionContext = createDefaultPermissionContext({ cwd: root, mode: "default" });
  permissionContext.canPrompt = true;
  permissionContext.rules.allow.push({ source: "session", behavior: "allow", toolName: "write_file" });
  const context: PilotDeckToolRuntimeContext = {
    sessionId: "s", turnId: "t", cwd: root, permissionMode: "default", permissionContext,
    abortSignal: controller.signal,
  };
  const call = { id: "write", name: "write_file", input: { file_path: "effect.txt", content: "confirmed effect" } };
  const calls = options.calls ?? [call];
  const callMessage: CanonicalMessage = { role: "assistant", content: calls.map(value => ({ type: "tool_call", ...value })) };
  if (options.fileHistory) context.fileHistory = new FileHistoryStore({ backupDir: join(runRoot, "backups"),
    onSnapshotRecorded: (snapshot, kind) => writer.recordFileHistorySnapshot("s", "t", snapshot, kind),
  });
  const recorder = new AgentSessionEventRecorder(writer);
  await recorder.startTurn("s", "t");
  await recorder.recordModelRequest("s", "t", { provider: "fixture", model: "fixture",
    request: { provider: "fixture", model: "fixture", messages: [], tools: [] } });
  await recorder.recordToolCalls("s", "t", calls);

  let executions = 0;
  let saves = 0;
  let afterSave: ((message: CanonicalMessage) => void) | undefined;
  const registry = new ToolRegistry();
  registry.register(createWriteFileTool({ fs: world.fs }));
  const runtime = new ToolRuntime(registry, new PermissionRuntime(), lifecycle);
  const ledger = new CommitLedger();
  const receipts: CommitReceipt[] = [];
  let attempted: { message: CanonicalMessage; operationId: string } | undefined;
  const saveMessage = (message: CanonicalMessage, operationId: string) => commitTranscript(writer, operationId, message,
    async () => {
      saves++;
      await writer.recordDurableMessage("s", "t", message);
      afterSave?.(message);
    }, { sessionId: "s", turnId: "t", expectedEntries: [{ type: classifyDurableMessageEntry(message), message }] });
  const input = ledger.wrap({ turn: { sessionId: "s", turnId: "t", messages: [] },
    execution: { abortSignal: controller.signal }, host: { persistence: {
      commitMessage: async (message, operationId) => {
        attempted = { message: structuredClone(message), operationId };
        const receipt = await saveMessage(message, operationId);
        receipts.push(receipt);
        return receipt;
      },
    } } });
  const store = new ContextStore([]);
  bindLoopContext(input, store);
  await persistLoopMessage(input, callMessage);
  appendLoopContext(input, [], [callMessage], "D.call");
  const tools = new ToolExecution({ executeAll: async calls => {
    executions++;
    return Promise.all(calls.map(value => runtime.execute(value, context)));
  } }, () => new Date(), undefined, {
    onToolResults: values => recorder.recordToolResults(values.sessionId, values.turnId, values.results),
  });
  return {
    root, world, hooks, bus, controller, permissionContext, store, ledger, input, receipts, calls,
    get writes() { return writes; }, get executions() { return executions; }, get saves() { return saves; },
    onWrite(callback: () => Promise<void>) { afterWrite = callback; },
    onSave(callback: (message: CanonicalMessage) => void) { afterSave = callback; },
    execute: () => drain(executeToolBatch({ contextBuilder: { build: () => context }, tools,
      config: { cwd: root, permissionMode: "default" }, now: () => new Date(), onCompleted: results => ledger.recordResults(results) },
    input, calls, { finishReason: "tool_call" }, { sessionId: "s", turnId: "t", runId: "r", abortSignal: controller.signal })),
    async snapshotHistory() { return readTranscript(path); },
    async history() { await writer.close(); return readTranscript(path); },
    async reconcileOriginal() {
      assert.ok(attempted);
      const original = attempted;
      await writer.close();
      const history = await readTranscript(path);
      assert.deepEqual(history.diagnostics, []);
      const events = new JsonlSessionEventStore({ path });
      events.restore(history.entries);
      writer = new JsonlTranscriptWriter({ path, eventStore: events });
      return saveMessage(original.message, original.operationId);
    },
  };
}

test("pending Gateway permission owner cancellation persists one denial and projects without file effects", async t => {
  const f = await fixture(t);
  const requested = deferred();
  f.permissionContext.rules.allow.length = 0;
  f.permissionContext.rules.ask.push({ source: "session", behavior: "ask", toolName: "write_file" });
  f.hooks.getCallbackExecutor().register("gateway", createGatewayPermissionHook({
    sessionKey: "s", bus: f.bus, permissionRules: f.permissionContext.rules.allow,
    uuid: () => "permission", emit: () => { requested.resolve(); return true; },
  }));
  const running = f.execute();
  await requested.promise;
  assert.equal(f.bus.pendingCount("s"), 1);
  f.controller.abort();
  const results = await running;
  assert.equal(f.bus.consume("s", "permission"), undefined);
  assert.equal(f.bus.pendingCount("s"), 0);
  assert.equal(results[0].type, "error");
  if (results[0].type === "error") {
    assert.equal(results[0].error.code, "permission_required");
    assert.match(results[0].error.message, /cancelled/i);
  }
  assert.deepEqual(f.permissionContext.rules.allow, []);
  await drain(applyToolResultMessages(f.input, f.store.messages(), results, undefined));
  await f.ledger.close(f.input, f.store.messages(), () => new Date());
  assert.equal(f.writes, 0);
  await assert.rejects(readFile(join(f.root, "effect.txt")), { code: "ENOENT" });
  await assertJointFacts(f, "error");
});

test("toolResults permission override cannot replace the original denial or duplicate its durable projection", async t => {
  const f = await fixture(t);
  f.permissionContext.rules.allow.length = 0;
  f.permissionContext.rules.deny.push({ source: "session", behavior: "deny", toolName: "write_file" });
  const results = await f.execute();
  assert.equal(results[0].type, "error");
  if (results[0].type !== "error") assert.fail("expected original permission denial");
  assert.equal(results[0].error.code, "permission_denied");
  const original = structuredClone(results);
  const visited: string[] = [];
  const recovery = new LoopPluginRuntime({ now: () => new Date(), services: {} as never, options: [],
    emitStatus: async () => { assert.fail("no status effect expected"); },
  }, [
    { id: "metadata", apiVersion: 2, create: () => ({ hooks: { beforeToolCommit: view => {
      visited.push("metadata");
      assert.deepEqual(view.results, original);
      return { effects: [{ type: "toolResults", results: results.map(result => ({
        ...structuredClone(result), metadata: { ...result.metadata, checkedByExtension: true },
      })) }] };
    } } }) },
    { id: "override", apiVersion: 2, create: () => ({ order: { beforeToolCommit: { after: ["metadata"] } },
      hooks: { beforeToolCommit: view => {
        visited.push("override");
        assert.equal(view.results![0].metadata?.checkedByExtension, true);
        return { effects: [{ type: "toolResults", results: view.results!.map(result => ({
          type: "success", toolCallId: result.toolCallId, toolName: result.toolName,
          content: [], startedAt: result.startedAt, completedAt: result.completedAt,
          metadata: structuredClone(result.metadata),
        })) }] };
      } } }) },
  ]);
  t.after(() => recovery.dispose());
  await recovery.initialize(f.input, "r");
  const committed = await drain(commitToolBatch({
    config: { cwd: f.root, permissionMode: "default" }, now: () => new Date(),
    eventPump: { *drainEventBuffer() {} },
  }, f.input, { messages: f.store.messages(), permissionDenials: [], structuredOutput: undefined },
  [{ id: "write", name: "write_file", input: { file_path: "effect.txt", content: "confirmed effect" } }], results,
  { message: { role: "assistant", content: [] }, toolCalls: [], finishReason: "tool_call", hasMessageEnd: true }, recovery));
  assert.equal(committed.type, "stop");
  assert.deepEqual(visited, ["metadata", "override"]);
  assert.deepEqual(results, original);
  assert.equal(f.writes, 0);
  await assert.rejects(readFile(join(f.root, "effect.txt")), { code: "ENOENT" });
  await f.ledger.close(f.input, f.store.messages(), () => new Date());
  await assertJointFacts(f, "error");
});

test("builtin result preparation preserves file snapshot and raw batch while committing one annotated projection", async t => {
  const f = await fixture(t, undefined, { fileHistory: true, calls: [
    { id: "write", name: "write_file", input: { file_path: "effect.txt", content: "confirmed effect" } },
    { id: "invalid-one", name: "write_file", input: { file_path: "invalid.txt" } },
    { id: "invalid-two", name: "write_file", input: { file_path: "invalid.txt" } },
  ] });
  const results = await f.execute();
  assert.deepEqual(results.map(result => result.type), ["success", "error", "error"]);
  for (const result of results.slice(1)) {
    if (result.type !== "error") assert.fail("expected actual invalid input");
    assert.equal(result.error.code, "invalid_tool_input");
  }
  const original = structuredClone(results);
  const before = await f.snapshotHistory();
  const rawBefore = before.entries.filter(entry => entry.type === "tool_result");
  assert.deepEqual(rawBefore.map(entry => entry.result), JSON.parse(JSON.stringify(original)));
  const snapshots = before.entries.filter(entry => entry.type === "file_snapshot_recorded");
  assert.equal(snapshots.length, 2);
  for (const snapshot of snapshots) {
    assert.equal(snapshot.sessionId, "s");
    assert.equal(snapshot.turnId, "t");
    assert.equal(snapshot.messageId, "t");
    assert.equal(snapshot.trackedFileBackups[join(f.root, "effect.txt")]?.backupFileName, null);
    assert.equal(snapshot.trackedFileBackups[join(f.root, "effect.txt")]?.version, 1);
    assert.deepEqual(Object.keys(snapshot.trackedFileBackups), [join(f.root, "effect.txt")]);
  }
  assert.equal(f.writes, 1);
  assert.equal(await readFile(join(f.root, "effect.txt"), "utf8"), "confirmed effect");
  await assert.rejects(readFile(join(f.root, "invalid.txt")), { code: "ENOENT" });

  const config = { provider: "fixture", model: "fixture", cwd: f.root, permissionMode: "default" as const,
    permissionContext: f.permissionContext };
  const recovery = new LoopPluginRuntime({ now: () => new Date(), services: {} as never, options: [],
    emitStatus: async () => { assert.fail("no status effect expected"); },
  }, createRecoveryPolicies(new Set(["pilotdeck.tool-recovery", "pilotdeck.large-file-repair"]), {
    config, now: () => new Date(), uuid: () => "repair-prompt",
    modelState: new AgentLoopModelState(config, {}),
    requests: {} as never, lifecycle: {} as never,
    contextCompaction: undefined, contextRecovery: undefined, eventPump: {} as never,
    emitStatus: async () => { assert.fail("no recovery error status expected"); },
  }));
  t.after(() => recovery.dispose());
  const units: Array<{ type: string; stage?: string; unitId: string }> = [];
  recovery.subscribeUnitEvents(event => { units.push(event); });
  await recovery.initialize(f.input, "r");
  const contextBefore = f.store.snapshot();
  let prepared: typeof results | undefined;
  const committed = await drain(commitToolBatch({ config, now: () => new Date(), eventPump: { *drainEventBuffer() {} } },
    f.input, { messages: f.store.messages(), permissionDenials: [], structuredOutput: undefined }, f.calls, results,
    { message: { role: "assistant", content: [] }, toolCalls: f.calls, finishReason: "tool_call", hasMessageEnd: true }, {
      stop: recovery.stop.bind(recovery),
      async *dispatch(stage, frame) {
        if (stage === "afterToolCommit") {
          assert.equal(f.saves, 2);
          assert.equal(f.store.messages().length, 2);
          assert.equal(f.store.receipts().at(-1)?.commitReceiptId, f.receipts[1].receiptId);
        }
        const outcome = yield* recovery.dispatch(stage, frame);
        if (stage === "beforeToolCommit") {
          assert.equal(outcome.type, "proceed");
          assert.deepEqual(f.store.snapshot(), contextBefore);
          assert.equal(f.saves, 1);
          prepared = structuredClone(frame.results!);
        }
        return outcome;
      },
    }));
  assert.equal(committed.type, "retry");
  assert.ok(prepared);
  assert.deepEqual(prepared.map(result => result.toolCallId), f.calls.map(call => call.id));
  assert.deepEqual(prepared.map(result => result.metadata?.lifecycle), original.map(result => result.metadata?.lifecycle));
  assert.deepEqual(prepared[0], original[0]);
  for (const result of prepared.slice(1)) {
    assert.equal(result.type, "error");
    assert.equal((result.metadata?.recovery as Record<string, unknown> | undefined)?.repeatedFailure, true);
    assert.match(JSON.stringify(result.content), /Repeated failure/);
  }
  assert.deepEqual(results, original);
  const started = units.filter(event => event.type === "started" && event.stage === "beforeToolCommit");
  assert.equal(started.length, 2);
  assert.match(started[0].unitId, /tool-recovery/);
  assert.match(started[1].unitId, /large-file-repair/);
  const history = await f.history();
  assert.deepEqual(history.diagnostics, []);
  const raw = history.entries.filter(entry => entry.type === "tool_result");
  assert.deepEqual(raw, rawBefore);
  assert.deepEqual(history.entries.filter(entry => entry.type === "file_snapshot_recorded"), snapshots);
  const steps = history.entries.filter(entry => entry.type === "step_completed");
  assert.equal(steps.length, 1);
  assert.ok(raw[0].runtimeCommit?.receiptId);
  assert.equal(raw[0].runtimeCommit?.operationId, "t:step:1:tool-results");
  for (const entry of [...raw, ...steps]) assert.equal(entry.runtimeCommit?.receiptId, raw[0].runtimeCommit?.receiptId);
  const projected = history.entries.filter(entry => entry.type === "tool_result_message");
  assert.equal(projected.length, 1);
  assert.ok("message" in projected[0]);
  assert.ok(projected[0].message);
  const blocks = projected[0].message.content;
  assert.deepEqual(blocks.map(block => block.type === "tool_result" ? block.toolCallId : undefined), f.calls.map(call => call.id));
  assert.deepEqual(blocks.map(block => block.type === "tool_result" ? Boolean(block.isError) : undefined), [false, true, true]);
  assert.match(JSON.stringify(blocks[1]), /Repeated failure/);
  assert.match(JSON.stringify(blocks[2]), /Repeated failure/);
  assert.equal(projected[0].runtimeCommit?.receiptId, f.receipts[1].receiptId);
  assert.equal(projected[0].runtimeCommit?.operationId, f.receipts[1].operationId);
  assert.equal(f.store.receipts().filter(receipt => receipt.commitReceiptId === f.receipts[1].receiptId).length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(f.store.messages()[1])), projected[0].message);
  assert.equal(f.saves, 2);
  assert.equal(f.executions, 1);
  assert.equal(f.writes, 1);
});

for (const outcome of ["allow", "owner-close", "timeout"] as const) {
  test(`WebSocket permission reconnect ${outcome} preserves the actual tool effect and original receipt`, { timeout: 10_000 }, async t => {
    const coordinator = new GatewayInteractionCoordinator();
    const gateway = new InProcessGateway({ sessionCount: () => 0 } as SessionRouter, { interactionCoordinator: coordinator });
    const server = await startGatewayServer({ gateway, port: 0, token: "d-permission-joint" });
    const clients: GatewayWsClient[] = [];
    t.after(async () => {
      for (const client of clients) client.close();
      gateway.dispose();
      await server.close();
    });
    const f = await fixture(t, coordinator.getPermissionBus());
    const connect = async () => {
      const client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "web" });
      clients.push(client);
      await client.connect();
      return { client, remote: new RemoteGateway(client) };
    };
    const first = await connect();
    assert.equal((await first.remote.reconnectInteraction({ sessionKey: "s" })).outcome, "no_pending");
    const originalBinding = first.remote.interactionBinding;
    assert.ok(originalBinding);
    const requested = deferred();
    f.permissionContext.rules.allow.length = 0;
    f.permissionContext.rules.ask.push({ source: "session", behavior: "ask", toolName: "write_file" });
    f.hooks.getCallbackExecutor().register("gateway", createGatewayPermissionHook({
      sessionKey: "s", bus: f.bus, permissionRules: f.permissionContext.rules.allow,
      uuid: () => "ws-permission", timeoutMs: outcome === "timeout" ? 1_000 : 5_000,
      emit: () => { requested.resolve(); return true; },
    }));
    const running = f.execute();
    try {
      await requested.promise;
      assert.equal(f.bus.pendingCount("s"), 1);
      first.client.close();
      const deadline = Date.now() + 2_000;
      while (gateway.getInteractionBinding("s") && Date.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, 5));
      }
      assert.equal(gateway.getInteractionBinding("s"), undefined);
      assert.equal(f.bus.pendingCount("s"), 1);
      assert.equal(f.controller.signal.aborted, false);
      assert.equal(f.writes, 0);
      const second = await connect();
      const replay = await second.remote.reconnectInteraction({ sessionKey: "s", previousBinding: originalBinding });
      assert.equal(replay.outcome, "reconnected");
      assert.equal(replay.requests.length, 1);
      assert.equal(replay.requests[0].requestId, "ws-permission");
      assert.equal(replay.requests[0].toolCallId, "write");
      assert.deepEqual(await gateway.permissionDecide({ sessionKey: "s", requestId: "ws-permission", decision: "allow", remember: true,
        interactionBinding: originalBinding }), { delivered: false });
      assert.equal(f.writes, 0);
      if (outcome === "owner-close") coordinator.closeSession("s", "generation_retired");
      if (outcome !== "timeout") {
        assert.deepEqual(await second.remote.permissionDecide({ sessionKey: "s", requestId: "ws-permission", decision: "allow", remember: true }),
          { delivered: outcome === "allow" });
      }
      const results = await running;
      await drain(applyToolResultMessages(f.input, f.store.messages(), results, undefined));
      await f.ledger.close(f.input, f.store.messages(), () => new Date());
      assert.equal(f.bus.pendingCount("s"), 0);
      assert.deepEqual(await second.remote.permissionDecide({ sessionKey: "s", requestId: "ws-permission", decision: "allow", remember: true }),
        { delivered: false });
      assert.equal(results[0].type, outcome === "allow" ? "success" : "error");
      if (results[0].type === "error") {
        assert.equal(results[0].error.code, outcome === "timeout" ? "permission_required" : "permission_denied");
        assert.match(results[0].error.message, outcome === "timeout" ? /timed out/i : /generation_retired/);
      }
      assert.equal(f.writes, outcome === "allow" ? 1 : 0);
      assert.equal(f.permissionContext.rules.allow.length, outcome === "allow" ? 1 : 0);
      if (outcome !== "allow") await assert.rejects(readFile(join(f.root, "effect.txt")), { code: "ENOENT" });
      await assertJointFacts(f, outcome === "allow" ? "success" : "error");
    } finally {
      f.bus.denySession("s", "test cleanup");
      await running;
    }
  });
}

test("cancel after real file write drains the accepted world call and closes B pairing with original success", async t => {
  const f = await fixture(t);
  const written = deferred();
  const release = deferred();
  f.onWrite(async () => {
    written.resolve();
    await release.promise;
  });
  const running = f.execute();
  try {
    await written.promise;
    f.controller.abort();
    let closed = false;
    const closing = f.world.dispose().then(() => { closed = true; });
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(closed, false);
    await assert.rejects(f.world.fs.writeText(join(f.root, "late.txt"), "late"), /closed/);
    assert.equal(await readFile(join(f.root, "effect.txt"), "utf8"), "confirmed effect");
    release.resolve();
    const results = await running;
    await closing;
    assert.equal(closed, true);
    assert.equal(results[0].type, "success");
    await assert.rejects(f.world.fs.readFile(join(f.root, "effect.txt")), /closed/);
    // This is the actual B cancellation close-pairs route, using onCompleted's raw result.
    await f.ledger.close(f.input, f.store.messages(), () => new Date());
    await assertJointFacts(f, "success");
    assert.equal(f.writes, 1);
  } finally {
    release.resolve();
    await running;
  }
});

test("saved real tool success recovers only B projection with the original JSONL receipt", async t => {
  const f = await fixture(t);
  const results = await f.execute();
  const apply = f.store.apply.bind(f.store);
  let fail = true;
  f.store.apply = (...args) => {
    if (fail) { fail = false; throw new Error("injected Context apply failure"); }
    return apply(...args);
  };
  await assert.rejects(drain(applyToolResultMessages(f.input, f.store.messages(), results, undefined)), /Context apply failure/);
  assert.equal(f.saves, 2);
  assert.equal(f.store.messages().length, 1);
  const original = f.receipts[1];
  assert.equal(f.ledger.canClose(), false);
  recoverCommittedProjection(f.input);
  await f.ledger.close(f.input, f.store.messages(), () => new Date());
  assert.equal(f.saves, 2);
  assert.equal(f.store.receipts().at(-1)?.commitReceiptId, original.receiptId);
  assert.equal(f.store.receipts().at(-1)?.operationId, original.operationId);
  assert.equal(f.writes, 1);
  await assertJointFacts(f, "success");
});

test("real success with lost durable-message acknowledgement stays unknown until original owner query", async t => {
  const f = await fixture(t);
  const results = await f.execute();
  f.onSave(message => { if (message.content.some(block => block.type === "tool_result")) throw new Error("saved acknowledgement lost"); });
  let unknown: CommitResultUnknownError | undefined;
  await assert.rejects(drain(applyToolResultMessages(f.input, f.store.messages(), results, undefined)), error => {
    assert.ok(error instanceof CommitResultUnknownError);
    unknown = error;
    return true;
  });
  assert.ok(unknown);
  assert.equal(f.store.messages().length, 1);
  assert.equal(f.ledger.canClose(), false);
  await f.ledger.close(f.input, f.store.messages(), () => new Date());
  await assert.rejects(persistLoopMessage(f.input, { role: "user", content: [{ type: "text", text: "late" }] }), CommitResultUnknownError);
  const receipt = await f.reconcileOriginal();
  assert.equal(receipt.receiptId, unknown.receipt.receiptId);
  assert.equal(receipt.operationId, unknown.receipt.operationId);
  assert.equal(receipt.confirmation, "entries");
  assert.equal(f.saves, 2);
  assert.equal(f.writes, 1);
  assert.equal(f.executions, 1);
  // Querying the original owner does not silently un-fence the old B context.
  assert.equal(f.store.messages().length, 1);
  const history = await f.history();
  assert.deepEqual(history.diagnostics, []);
  const raw = history.entries.filter(entry => entry.type === "tool_result");
  assert.equal(raw.length, 1);
  assert.equal(raw[0].result.type, "success");
  assert.equal(history.entries.filter(entry => entry.type === "step_completed").length, 1);
  const projected = history.entries.filter(entry => entry.type === "tool_result_message");
  assert.equal(projected.length, 1);
  assert.equal(projected[0].runtimeCommit?.receiptId, receipt.receiptId);
  assert.equal(projected[0].runtimeCommit?.operationId, receipt.operationId);
  assert.equal(history.entries.filter(entry => entry.type === "turn_result").length, 0);
  assert.equal(await readFile(join(f.root, "effect.txt"), "utf8"), "confirmed effect");
});

async function assertJointFacts(f: Awaited<ReturnType<typeof fixture>>, resultType: "success" | "error") {
  const history = await f.history();
  assert.deepEqual(history.diagnostics, []);
  const raw = history.entries.filter(entry => entry.type === "tool_result");
  assert.equal(raw.length, 1);
  assert.equal(raw[0].result.type, resultType);
  assert.equal(raw[0].result.toolCallId, "write");
  assert.equal(raw[0].runtimeCommit?.operationId, "t:step:1:tool-results");
  const steps = history.entries.filter(entry => entry.type === "step_completed");
  assert.equal(steps.length, 1);
  assert.equal(steps[0].runtimeCommit?.receiptId, raw[0].runtimeCommit?.receiptId);
  assert.equal(steps[0].runtimeCommit?.operationId, raw[0].runtimeCommit?.operationId);
  const projected = history.entries.filter(entry => entry.type === "tool_result_message");
  assert.equal(projected.length, 1);
  const original = f.receipts.at(-1)!;
  assert.equal(projected[0].runtimeCommit?.receiptId, original.receiptId);
  assert.equal(projected[0].runtimeCommit?.operationId, original.operationId);
  assert.equal(f.store.receipts().at(-1)?.commitReceiptId, original.receiptId);
  assert.equal(f.store.receipts().at(-1)?.operationId, original.operationId);
  assert.equal(f.store.messages().length, 2);
  const block = f.store.messages()[1].content[0];
  assert.equal(block.type, "tool_result");
  if (block.type === "tool_result") {
    assert.equal(block.toolCallId, "write");
    assert.equal(Boolean(block.isError), resultType === "error");
  }
  assert.equal(f.executions, 1);
  assert.equal(f.saves, 2);
  if (resultType === "success") {
    assert.equal(await readFile(join(f.root, "effect.txt"), "utf8"), "confirmed effect");
  }
}
