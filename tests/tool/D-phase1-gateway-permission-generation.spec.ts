import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import type { AgentLoopInput, AgentLoopRunResult } from "../../src/agent/loop/AgentLoop.js";
import type { AgentEvent } from "../../src/agent/protocol/events.js";
import type { AgentRuntimeConfig } from "../../src/agent/runtime/AgentRuntimeConfig.js";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import type { GatewayEvent } from "../../src/gateway/protocol/types.js";
import type { SessionExecutionProvider, TrustedSessionBinding } from "../../src/sandbox/SessionExecutionProvider.js";
import { SessionExecutionProviderHost } from "../../src/sandbox/SessionExecutionProviderHost.js";
import { createExecutionWorldBundleWithOwner, createNodeExecutionWorldBundle, type ExecutionWorldBundle } from "../../src/tool/execution-world/ExecutionWorldBundle.js";
import type { PilotDeckToolResult } from "../../src/tool/protocol/result.js";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

for (const closeKind of ["session", "project", "dirty-recreate-facts", "active-runtime-replace"] as const) {
test(closeKind === "active-runtime-replace"
  ? "production runtime replacement retires an active permission ask and drains the original owner before the new generation"
  : closeKind === "dirty-recreate-facts"
  ? "production dirty recreation drains the old execution lease before admitting the new generation"
  : `production Gateway ${closeKind} close retires pending permission before a new execution generation writes`, { timeout: 15_000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-D-permission-generation-"));
  const readEntered = deferred(), releaseRead = deferred(), disposeEntered = deferred();
  const runnerDraining = deferred(), releaseRunner = deferred();
  const trace: string[] = [];
  let local: ReturnType<typeof createLocalGateway> | undefined;
  t.after(async () => {
    releaseRead.resolve();
    releaseRunner.resolve();
    await local?.dispose();
    await rm(root, { recursive: true, force: true });
  });
  await writeFile(join(root, "pilotdeck.yaml"), `
schemaVersion: 1
agent:
  model: test/test
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: test-only
      models:
        test:
          capabilities:
            supportsToolUse: true
`);
  const handles: Array<{
    binding: TrustedSessionBinding;
    world: ExecutionWorldBundle;
    writes: number;
    stops: string[];
    disposals: number;
  }> = [];
  const provider: SessionExecutionProvider = {
    id: "D-native-lifecycle-fixture", contractVersion: 1,
    async probe() { return { ready: true, providerId: this.id }; },
    async createSession(binding) {
      trace.push(`created:${binding.generation}`);
      await mkdir(binding.storage.workspace, { recursive: true });
      const native = createNodeExecutionWorldBundle({ projectRoot: binding.storage.workspace, sandboxMode: "danger-full-access" });
      const record = { binding, world: native, writes: 0, stops: [] as string[], disposals: 0 };
      const world = createExecutionWorldBundleWithOwner({ ...native, fs: {
        ...native.fs,
        async readFile(...args) {
          const text = await native.fs.readFile(...args);
          if (closeKind === "dirty-recreate-facts" && binding.generation === 1 && args[0].endsWith("drain-probe.txt")) {
            readEntered.resolve();
            await releaseRead.promise;
          }
          return text;
        },
        async writeText(...args) {
          record.writes++;
          return native.fs.writeText(...args);
        },
      } }, () => native.dispose());
      record.world = world;
      handles.push(record);
      return {
        sandboxKey: binding.sandboxKey, generation: binding.generation,
        guestCwd: "/workspace", hostWorkspaceRoot: binding.storage.workspace, world,
        async stop(reason) { record.stops.push(reason); await world.dispose(); },
        async dispose() {
          record.disposals++;
          trace.push(`dispose-start:${binding.generation}`);
          const draining = world.dispose();
          disposeEntered.resolve();
          await draining;
          if (closeKind === "active-runtime-replace" && binding.generation === 1) await releaseRead.promise;
          trace.push(`disposed:${binding.generation}`);
        },
      };
    },
    async dispose() {},
  };
  const runs: Array<{ config: AgentRuntimeConfig; signal: AbortSignal | undefined; results: PilotDeckToolResult[] }> = [];
  const selectedProvider = closeKind === "dirty-recreate-facts" || closeKind === "active-runtime-replace"
    ? new SessionExecutionProviderHost(provider, { network: "deny" }) : provider;
  local = createLocalGateway({
    projectRoot: root, pilotHome: root, permissionTimeoutMs: 5_000,
    sessionExecutionProvider: selectedProvider, sessionExecutionStorageRoot: join(root, "execution"),
    sessionTitleProviderFactory: () => ({ providerId: "fixture-null", async generate() { return null; } }),
    __testAgentLoopFactory: ({ config, dependencies }) => ({
      snapshotFileState: () => ({}),
      async *run(input: AgentLoopInput): AsyncGenerator<AgentEvent, AgentLoopRunResult, unknown> {
        const record = { config, signal: input.execution?.abortSignal, results: [] as PilotDeckToolResult[] };
        runs.push(record);
        record.results = await dependencies.tools.scheduler.executeAll([
          { id: "write", name: "write_file", input: { file_path: "effect.txt", content: input.turn.turnId } },
        ], {
          sessionId: input.turn.sessionId, turnId: input.turn.turnId, cwd: config.cwd,
          permissionMode: config.permissionMode,
          permissionContext: { ...config.permissionContext, canPrompt: input.policy?.canPrompt === true },
          abortSignal: input.execution?.abortSignal,
        });
        if (closeKind === "active-runtime-replace" && runs.length === 1) {
          trace.push("old-tool-returned");
          runnerDraining.resolve();
          await releaseRunner.promise;
          trace.push("old-runner-drained");
        }
        const finalMessage = { role: "assistant" as const, content: [{ type: "text" as const, text: "fixture complete" }] };
        const result: AgentLoopRunResult = {
          result: {
            type: "success", sessionId: input.turn.sessionId, turnId: input.turn.turnId,
            finalMessage, stopReason: "completed", usage: {}, permissionDenials: [], turns: 1,
            startedAt: new Date().toISOString(), completedAt: new Date().toISOString(),
          },
          messages: [...input.turn.messages, finalMessage],
        };
        yield { type: "turn_completed", sessionId: input.turn.sessionId, turnId: input.turn.turnId, result: result.result };
        return result;
      },
    }),
  });
  const submit = (runId: string) => local!.gateway.submitTurn({
    sessionKey: "same-session", channelKey: "test", projectKey: root,
    runId, message: "write once", canPrompt: true,
  })[Symbol.asyncIterator]();
  const closeProjectSessions = local.gateway.closeProjectSessions?.bind(local.gateway);
  assert.ok(closeProjectSessions);
  const first = submit("first");
  const oldRequest = await nextPermission(first);
  assert.equal(handles.length, 1);
  assert.equal(handles[0]!.writes, 0);
  assert.equal(runs[0]!.signal?.aborted, false);
  let second: AsyncIterator<GatewayEvent>;
  let newRequest: Awaited<ReturnType<typeof nextPermission>>;
  if (closeKind === "active-runtime-replace") {
    const oldRuntime = local.registry.resolve(root);
    assert.equal(oldRuntime.runtimeState, "active");
    assert.equal(oldRuntime.sessionLeases, 1);
    assert.equal(runs[0]!.results.length, 0, "old permission is still pending before runtime retirement");
    const reloadExtensions = local.gateway.reloadExtensions?.bind(local.gateway);
    assert.ok(reloadExtensions);
    await reloadExtensions({ projectKey: root, changedPaths: [] });
    assert.equal(oldRuntime.runtimeState, "retired");
    assert.equal(oldRuntime.sessionLeases, 1);
    assert.equal(oldRuntime.publicModelAbort.signal.aborted, true);
    trace.push("runtime-retired-with-pending-ask");
    const oldDrain = drain(first);
    let abortFinished = false;
    const aborting = local.gateway.abortTurn({ sessionKey: "same-session", runId: "first", reason: "runtime_replacement" })
      .then(() => { abortFinished = true; });
    await runnerDraining.promise;
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(abortFinished, false);
    assert.equal(runs[0]!.signal?.aborted, true);
    assert.equal(runs[0]!.results.length, 1);
    assert.equal(runs[0]!.results[0]!.type, "error");
    assert.equal(runs[0]!.results[0]!.toolCallId, "write");
    assert.equal(handles[0]!.writes, 0);
    assert.equal(existsSync(join(handles[0]!.binding.storage.workspace, "effect.txt")), false);
    assert.deepEqual(await local.gateway.permissionDecide({ sessionKey: "same-session", requestId: oldRequest.requestId,
      decision: "allow", remember: true }), { delivered: false });
    const busy = await drain(submit("during-old-drain"));
    assert.ok(busy.some(event => event.type === "error" && event.code === "session_busy"), JSON.stringify(busy));
    assert.equal(handles.length, 1);
    assert.equal(runs.length, 1);
    assert.equal(handles[0]!.disposals, 0);
    releaseRunner.resolve();
    await Promise.all([oldDrain, aborting]);
    assert.equal(abortFinished, true);
    second = submit("replacement");
    let replacementReady = false;
    const permission = nextPermission(second).then(request => { replacementReady = true; return request; });
    await disposeEntered.promise;
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(replacementReady, false);
    assert.equal(handles.length, 1);
    assert.equal(runs.length, 1);
    assert.equal(trace.includes("disposed:1"), false);
    assert.equal(oldRuntime.runtimeState, "retired");
    assert.deepEqual(await local.gateway.permissionDecide({ sessionKey: "same-session", requestId: oldRequest.requestId,
      decision: "allow", remember: true }), { delivered: false });
    await assert.rejects(() => handles[0]!.world.fs.writeText(join(root, "stale-during.txt"), "stale"));
    assert.equal(existsSync(join(root, "stale-during.txt")), false);
    releaseRead.resolve();
    newRequest = await permission;
    assert.equal(oldRuntime.sessionLeases, 0);
    assert.equal(oldRuntime.runtimeState, "disposed");
    const newRuntime = local.registry.resolve(root);
    assert.notEqual(newRuntime, oldRuntime);
    assert.equal(newRuntime.runtimeState, "active");
    assert.equal(newRuntime.sessionLeases, 1);
    trace.push("new-runtime-active-old-disposed");
    assert.ok(trace.indexOf("old-runner-drained") < trace.indexOf("dispose-start:1"), JSON.stringify(trace));
    assert.ok(trace.indexOf("disposed:1") < trace.indexOf("created:2"), JSON.stringify(trace));
  } else if (closeKind === "dirty-recreate-facts") {
    assert.deepEqual(await local.gateway.permissionDecide({ sessionKey: "same-session", requestId: oldRequest.requestId,
      decision: "deny" }), { delivered: true });
    await drain(first);
    assert.equal(handles[0]!.disposals, 0);
    assert.equal(handles[0]!.writes, 0);
    assert.equal(runs[0]!.results.length, 1);
    assert.equal(runs[0]!.results[0]!.type, "error");
    assert.equal(runs[0]!.results[0]!.toolCallId, "write");
    const probePath = join(handles[0]!.binding.storage.workspace, "drain-probe.txt");
    await writeFile(probePath, "original file read");
    const pendingRead = handles[0]!.world.fs.readFile(probePath, { encoding: "utf8" });
    await readEntered.promise;
    const reloadExtensions = local.gateway.reloadExtensions?.bind(local.gateway);
    assert.ok(reloadExtensions);
    await reloadExtensions({ projectKey: root, changedPaths: [] });
    second = submit("replacement");
    let replacementReady = false;
    const permission = nextPermission(second).then(request => { replacementReady = true; return request; });
    await disposeEntered.promise;
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(replacementReady, false);
    assert.equal(handles.length, 1, "new provider create waits for the old world file operation");
    assert.equal(handles[0]!.disposals, 1);
    assert.equal(trace.includes("disposed:1"), false);
    assert.equal(runs.length, 1);
    assert.equal(handles[0]!.writes, 0);
    await assert.rejects(() => handles[0]!.world.fs.writeText(join(root, "stale-during.txt"), "stale"));
    assert.equal(existsSync(join(root, "stale-during.txt")), false);
    releaseRead.resolve();
    assert.equal(await pendingRead, "original file read");
    newRequest = await permission;
    assert.ok(trace.indexOf("disposed:1") < trace.indexOf("created:2"), JSON.stringify(trace));
  } else {
    if (closeKind === "project") {
      assert.deepEqual(await closeProjectSessions({ projectKey: root }), { sessionKeys: ["same-session"] });
    } else {
      await local.gateway.closeSession({ sessionKey: "same-session", reason: "test_owner_close" });
    }
    await drain(first);
    assert.equal(runs[0]!.signal?.aborted, true);
    assert.equal(runs[0]!.results.length, 1);
    assert.equal(runs[0]!.results[0]!.type, "error");
    assert.equal(runs[0]!.results[0]!.toolCallId, "write");
    assert.equal(handles[0]!.disposals, 1);
    assert.equal(handles[0]!.writes, 0);
    assert.equal(existsSync(join(handles[0]!.binding.storage.workspace, "effect.txt")), false);
    assert.equal(runs[0]!.config.permissionContext.rules.allow.some(rule => rule.toolName === "write_file"), false);
    assert.deepEqual(await local.gateway.permissionDecide({ sessionKey: "same-session", requestId: oldRequest.requestId,
      decision: "allow", remember: true }), { delivered: false });
    await assert.rejects(async () => handles[0]!.world.fs.writeText(join(root, "stale.txt"), "stale"));
    assert.equal(existsSync(join(root, "stale.txt")), false);

    if (closeKind === "project") {
      assert.deepEqual(await closeProjectSessions({ projectKey: root, resume: true }), { sessionKeys: [] });
    }
    second = submit("second");
    newRequest = await nextPermission(second);
  }
  assert.equal(handles.length, 2);
  assert.equal(handles[1]!.binding.generation, handles[0]!.binding.generation + 1);
  assert.notEqual(newRequest.requestId, oldRequest.requestId);
  assert.equal(oldRequest.toolName, "write_file");
  assert.equal(newRequest.toolName, "write_file");
  assert.equal(runs[1]!.signal?.aborted, false);
  await assert.rejects(() => handles[0]!.world.fs.writeText(join(root, "stale-after.txt"), "stale"));
  assert.equal(existsSync(join(root, "stale-after.txt")), false);
  assert.equal(handles[1]!.writes, 0);
  assert.deepEqual(await local.gateway.permissionDecide({ sessionKey: "same-session", requestId: oldRequest.requestId,
    decision: "allow", remember: true }), { delivered: false });
  assert.equal(runs[1]!.config.permissionContext.rules.allow.some(rule => rule.toolName === "write_file"), false);
  assert.deepEqual(await local.gateway.permissionDecide({ sessionKey: "same-session", requestId: newRequest.requestId,
    decision: "allow", remember: true }), { delivered: true });
  const completionEvents = await drain(second);
  if (closeKind === "dirty-recreate-facts" || closeKind === "active-runtime-replace") {
    assert.equal(completionEvents.some(event => event.type === "error"), false, JSON.stringify(completionEvents));
    assert.equal(completionEvents.filter(event => event.type === "turn_completed").length, 1);
  }
  assert.equal(handles[0]!.writes, 0);
  assert.equal(handles[1]!.writes, 1);
  assert.equal(runs[1]!.results.length, 1);
  assert.equal(runs[1]!.results[0]!.type, "success");
  assert.equal(runs[1]!.results[0]!.toolCallId, "write");
  assert.equal(await readFile(join(handles[1]!.binding.storage.workspace, "effect.txt"), "utf8"),
    closeKind === "dirty-recreate-facts" || closeKind === "active-runtime-replace" ? "replacement" : "second");
  assert.equal(runs[1]!.config.permissionContext.rules.allow.filter(rule => rule.toolName === "write_file").length, 1);
  assert.deepEqual(await local.gateway.permissionDecide({ sessionKey: "same-session", requestId: newRequest.requestId,
    decision: "allow", remember: true }), { delivered: false });
  await local.gateway.closeSession({ sessionKey: "same-session" });
  assert.equal(handles[1]!.disposals, 1);
  if (closeKind === "dirty-recreate-facts" || closeKind === "active-runtime-replace") {
    const facts = { trace, generations: handles.map(handle => handle.binding.generation),
      writes: handles.map(handle => handle.writes), disposals: handles.map(handle => handle.disposals),
      runs: runs.length, oldRequestId: oldRequest.requestId, newRequestId: newRequest.requestId };
    const artifactDir = closeKind === "active-runtime-replace"
      ? process.env.PILOTDECK_D_ACTIVE_ASK_ARTIFACT_DIR : process.env.PILOTDECK_D_RECREATE_ARTIFACT_DIR;
    if (artifactDir) {
      await mkdir(artifactDir, { recursive: true });
      await writeFile(join(artifactDir, closeKind === "active-runtime-replace" ? "active-ask-facts.json" : "dirty-facts.json"), JSON.stringify(facts, null, 2));
    }
    t.diagnostic(JSON.stringify(facts));
  }
});
}

async function nextPermission(iterator: AsyncIterator<GatewayEvent>) {
  for (;;) {
    const next = await iterator.next();
    if (next.done) assert.fail("turn ended before permission request");
    if (next.value.type === "error") assert.fail(JSON.stringify(next.value));
    if (next.value.type === "permission_request") return next.value;
  }
}

async function drain(iterator: AsyncIterator<GatewayEvent>) {
  const events: GatewayEvent[] = [];
  for (;;) {
    const next = await iterator.next();
    if (next.done) return events;
    events.push(next.value);
  }
}
