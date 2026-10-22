import assert from "node:assert/strict";
import test from "node:test";
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { NsjailSessionExecutionProvider } from "../../src/sandbox/nsjail/NsjailProvider.js";
import { createAlwaysOnRuntime } from "../../src/always-on/runtime/AlwaysOnRuntime.js";
import { defaultAlwaysOnConfig } from "../../src/always-on/config/parseAlwaysOnConfig.js";
import { createNativeAlwaysOnProjectStorageProvider } from "../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js";
import { SessionConfigOverrides } from "../../src/always-on/runtime/SessionConfigOverrides.js";
import { DiscoveryFire } from "../../src/always-on/runtime/DiscoveryFire.js";
import type { AlwaysOnAgentGatewayPort } from "../../src/always-on/runtime/AlwaysOnAgentGatewayPort.js";
import { DEFAULT_MODEL_CAPABILITIES } from "../../src/model/protocol/capabilities.js";
import type { ModelRuntime } from "../../src/model/ModelRuntime.js";
import type { CanonicalModelEvent, CanonicalModelRequest } from "../../src/model/protocol/canonical.js";
import type { GatewayEvent } from "../../src/gateway/protocol/types.js";
import { classifyGatewayTurn } from "../../src/agent/runtime/GatewayTurnOutcome.js";
import { readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";
import { getPilotProjectChatDir } from "../../src/pilot/index.js";
import { saveNativeTranscriptEvidence } from "../tool/D-native-transcript-evidence.js";

class CancellationModel implements ModelRuntime {
  private readonly stages = new Map<string, number>();

  async *stream(request: CanonicalModelRequest): AsyncIterable<CanonicalModelEvent> {
    const independent = JSON.stringify(request.messages).includes("E_RESOURCE_B");
    const key = independent ? "B" : "A";
    const stage = this.stages.get(key) ?? 0;
    this.stages.set(key, stage + 1);
    yield { type: "request_started", provider: "test", model: "test" };
    yield { type: "message_start", role: "assistant" };
    if (stage === 0) {
      yield { type: "tool_call_start", id: "command", name: "bash" };
      yield { type: "tool_call_end", toolCall: { id: "command", name: "bash", input: {
        command: independent
          ? "printf B_STARTED > started; while ! test -f release; do sleep 0.05; done; printf B_UNAFFECTED > result; cat result"
          : "n=$(cat counter 2>/dev/null || printf 0); printf '%s' $((n+1)) > counter; sleep 120 & wait",
      } } };
      yield { type: "message_end", finishReason: "tool_call" };
    } else {
      yield { type: "text_delta", text: "done" };
      yield { type: "message_end", finishReason: "stop" };
    }
  }

  async complete() {
    return { role: "assistant" as const, content: [{ type: "text" as const, text: "done" }], finishReason: "stop" as const };
  }
  getCapabilities() { return DEFAULT_MODEL_CAPABILITIES; }
  getMultimodal() { return { input: ["text" as const] }; }
  getProviderProtocol() { return "openai" as const; }
  getProviderBaseUrl() { return undefined; }
}

type HostProcess = { pid: number; ppid: number; starttime: string; state: string; argv: string[] };

async function readHostProcess(pid: number, skipInaccessible = false): Promise<HostProcess | undefined> {
  try {
    const stat = await readFile(`/proc/${pid}/stat`, "utf8");
    // comm may contain spaces or parentheses; fields after its final ')' start at field 3.
    const fields = stat.slice(stat.lastIndexOf(")") + 2).trim().split(/\s+/);
    const argv = (await readFile(`/proc/${pid}/cmdline`, "utf8")).split("\0").filter(Boolean);
    const after = await readFile(`/proc/${pid}/stat`, "utf8");
    const afterFields = after.slice(after.lastIndexOf(")") + 2).trim().split(/\s+/);
    if (fields[19] !== afterFields[19]) return undefined;
    return { pid, ppid: Number(fields[1]), starttime: fields[19], state: fields[0], argv };
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT" || code === "ESRCH" || (skipInaccessible && code === "EACCES")) return undefined;
    throw error;
  }
}

async function captureProcessTree(workspace: string): Promise<HostProcess[]> {
  const processes: HostProcess[] = [];
  for (const entry of await readdir("/proc")) {
    if (!/^\d+$/.test(entry)) continue;
    const value = await readHostProcess(Number(entry), true);
    if (value) processes.push(value);
  }
  const roots = processes.filter(value => basename(value.argv[0] ?? "") === "nsjail"
    && value.argv.some(arg => arg === `${workspace}:/workspace`));
  const selected = new Set(roots.map(value => value.pid));
  let changed = true;
  while (changed) {
    changed = false;
    for (const value of processes) {
      if (selected.has(value.ppid) && !selected.has(value.pid)) {
        selected.add(value.pid);
        changed = true;
      }
    }
  }
  return processes.filter(value => selected.has(value.pid));
}

async function until<T>(read: () => Promise<T>, accept: (value: T) => boolean, label: string, timeout = 15000): Promise<T> {
  const deadline = Date.now() + timeout;
  while (true) {
    const value = await read();
    if (accept(value)) return value;
    assert.ok(Date.now() < deadline, label);
    await new Promise(resolve => setTimeout(resolve, 40));
  }
}

async function bounded<T>(promise: Promise<T>, label: string, timeout = 10000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([promise, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(label)), timeout);
    })]);
  } finally { clearTimeout(timer); }
}

test("E B16 original AlwaysOn abort drains actual Gateway stdio nsjail processes and preserves B", {
  skip: process.platform !== "linux" || !process.env.PILOTDECK_NSJAIL_ROOTFS,
  timeout: 90000,
}, async () => {
  const root = await mkdtemp(join(tmpdir(), "E-always-resources-"));
  const project = join(root, "project"), sessions = join(root, "sessions");
  const artifacts = process.env.PILOTDECK_ACCEPTANCE_ARTIFACT_DIR ?? `${root}-evidence`;
  await mkdir(project); await mkdir(sessions); await mkdir(artifacts, { recursive: true });
  await writeFile(join(project, "pilotdeck.yaml"), "schemaVersion: 1\nagent: { model: test/test, maxContextTokens: 32768, maxOutputTokens: 4096 }\ntelemetry: { enabled: false }\nrouter: { enabled: false }\nextension:\n  builtinPluginsEnabled: { funasr: false }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test\n      models:\n        test:\n          capabilities: { supportsToolUse: true, maxContextTokens: 32768, maxOutputTokens: 4096 }\n");
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: project, projectKey: project });
  const workspace = join(storage.paths.snapshotsDir, "existing");
  await mkdir(workspace, { recursive: true });
  const now = new Date();
  await storage.cycleStore.create({ runId: "initial", projectKey: project, strategy: "snapshot-copy", cwd: workspace, metadata: {} }, "initial", "cycle", now);
  await storage.stateStore.setActiveWorkCycleId("cycle", now);
  const planFilePath = await storage.planStore.writePlanMarkdown("plan", "# original resource plan\nPerform the workspace action once.");
  await storage.planStore.upsert({ id: "plan", title: "plan", createdAt: now.toISOString(), status: "ready", summary: "plan", rationale: "fixture", dedupeKey: "plan", sourceRunId: "initial", planFilePath });
  const sessionOverrides = new SessionConfigOverrides();
  let runNumber = 0;
  const runId = "resource-rerun", executeRunId = `${runId}.execute`;
  const sessionKey = DiscoveryFire.deriveExecutionSessionKey(project, runId);
  const bSession = "resource-independent-b";
  const aWorkspace = join(sessions, Buffer.from(sessionKey).toString("base64url"), "workspace");
  const bWorkspace = join(sessions, Buffer.from(bSession).toString("base64url"), "workspace");
  const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: project, projectKey: project,
    uuid: () => runNumber++ === 0 ? runId : "resource-repeat", sessionOverrides, skipToolCreation: true });
  const provider = new NsjailSessionExecutionProvider({ sessionsRoot: sessions,
    rootfs: process.env.PILOTDECK_NSJAIL_ROOTFS!, executable: process.env.PILOTDECK_NSJAIL_BIN,
    cgroupV2Root: process.env.PILOTDECK_NSJAIL_CGROUP_ROOT });
  const local = createLocalGateway({ projectRoot: project, pilotHome: project, fallbackProjectRoot: project,
    env: { PILOT_HOME: project }, permissionMode: "bypassPermissions", sessionOverrides,
    sessionExecutionProvider: provider, sessionExecutionStorageRoot: sessions,
    sessionTitleProviderFactory: () => ({ providerId: "fixture-null", generate: async () => null }),
    __testModelFactory: () => new CancellationModel() });
  const submits: Array<Parameters<AlwaysOnAgentGatewayPort["submitTurn"]>[0]> = [];
  const aborts: Array<Parameters<AlwaysOnAgentGatewayPort["abortTurn"]>[0]> = [];
  const closes: Array<Parameters<AlwaysOnAgentGatewayPort["closeSession"]>[0]> = [];
  const events: GatewayEvent[] = [], bEvents: GatewayEvent[] = [];
  const ordering: Array<{ stage: string; at: string }> = [];
  const mark = (stage: string) => ordering.push({ stage, at: new Date().toISOString() });
  const gateway: AlwaysOnAgentGatewayPort = {
    async *submitTurn(input) {
      submits.push(structuredClone(input));
      for await (const event of local.gateway.submitTurn(input)) { events.push(event); yield event; }
      mark("original-gateway-receiver-drained");
    },
    async abortTurn(input) { aborts.push({ ...input }); await local.gateway.abortTurn(input); mark("original-gateway-abort-returned"); },
    async closeSession(input) { closes.push({ ...input }); await local.gateway.closeSession(input); mark("original-gateway-close-returned"); },
  };
  let running: ReturnType<typeof runtime.rerunPlan> | undefined, bRunning: Promise<void> | undefined;
  let rerunSettled = false, bSettled = false, failure: unknown;
  let captured: HostProcess[] = [];
  let afterCancel: Array<{ original: HostProcess; current?: HostProcess; exited: boolean }> = [];
  const cleanupErrors: string[] = [];
  const evidence: Record<string, unknown> = { root, project, sessions, workspace, aWorkspace, bWorkspace,
    runId, executeRunId, sessionKey, planId: "plan", cycleId: "cycle", startedAt: new Date().toISOString() };
  try {
    await local.ready;
    runtime.bindAgentGateway(gateway);
    local.updateSubsystems({ extraTools: runtime.getTools(), sessionOverrides, alwaysOnControl: runtime });
    running = runtime.rerunPlan({ projectKey: project, planId: "plan" }).then(result => {
      rerunSettled = true; mark("original-rerun-settled"); return result;
    });
    void running.catch(() => undefined);
    await until(() => readFile(join(aWorkspace, "counter"), "utf8").catch(() => ""), value => value === "1", "actual A side effect was not observed");
    captured = await until(() => captureProcessTree(aWorkspace), value => value.some(p => basename(p.argv[0] ?? "") === "sleep" && p.argv[1] === "120"), "host nsjail child sleep was not observed");
    assert.ok(captured.some(p => basename(p.argv[0] ?? "") === "nsjail"));
    mark("host-nsjail-and-descendants-captured");
    bRunning = (async () => {
      for await (const event of local.gateway.submitTurn({ sessionKey: bSession, projectKey: project,
        channelKey: "test", workspaceCwd: project, message: "E_RESOURCE_B", mode: "bypassPermissions" })) bEvents.push(event);
      bSettled = true; mark("independent-b-settled");
    })();
    void bRunning.catch(() => undefined);
    await until(() => readFile(join(bWorkspace, "started"), "utf8").catch(() => ""), value => value === "B_STARTED", "independent B tool did not start");
    assert.equal(rerunSettled, false); assert.equal(bSettled, false);
    assert.equal(sessionOverrides.get(sessionKey)?.cwd, workspace);
    assert.equal((await storage.planStore.getRecord("plan"))?.status, "executing");
    evidence.activeContext = runtime.getRunContexts().get(sessionKey);
    const aborted = await bounded(runtime.abortRun({ projectKey: project, sessionKey, reason: "operator resource cancellation" }), "public AlwaysOn abort did not return");
    evidence.aborted = aborted;
    assert.equal(aborted.aborted, true);
    assert.equal(aborts.length, 1); assert.equal(aborts[0].sessionKey, sessionKey);
    assert.equal(aborts[0].runId, executeRunId, "public abort must target the actual execution phase");
    const result = await bounded(running, "public AlwaysOn abort did not settle original rerun");
    evidence.result = result;
    assert.equal(result.runId, runId); assert.ok(result.error);
    afterCancel = await until(async () => {
      const values: typeof afterCancel = [];
      for (const original of captured) {
        const current = await readHostProcess(original.pid);
        values.push({ original, current, exited: !current || current.starttime !== original.starttime });
      }
      afterCancel = values;
      return values;
    }, values => values.every(value => value.exited), "original host nsjail/descendant identities survived cancellation", 5000);
    mark("all-original-host-process-identities-exited");
    assert.equal((await captureProcessTree(aWorkspace)).length, 0, "new matching A nsjail remained after settlement");
    assert.equal(bSettled, false, "B must remain active while A is cancelled");
    await writeFile(join(bWorkspace, "release"), "release after A cancellation");
    await bounded(bRunning, "independent B did not complete after A cancellation");
    assert.equal(classifyGatewayTurn(bEvents).outcome, "completed");
    assert.equal(bEvents.filter(event => event.type === "turn_completed").length, 1);
    assert.equal(await readFile(join(bWorkspace, "result"), "utf8"), "B_UNAFFECTED");
    assert.equal(await readFile(join(aWorkspace, "counter"), "utf8"), "1");
    assert.equal(submits.length, 1); assert.equal(submits[0].runId, executeRunId);
    assert.equal(submits[0].sessionKey, sessionKey); assert.equal(submits[0].channelKey, "always-on/execute");
    const terminal = events.filter(event => event.type === "turn_completed");
    assert.equal(terminal.length, 1); assert.equal(terminal[0].runId, executeRunId);
    const outcome = classifyGatewayTurn(events);
    assert.ok(outcome.outcome === "aborted" || outcome.outcome === "result_unknown", JSON.stringify(outcome));
    assert.equal(closes.filter(input => input.sessionKey === sessionKey).length, 1);
    assert.equal(sessionOverrides.get(sessionKey), undefined);
    assert.equal(runtime.getRunContexts().get(sessionKey), undefined);
    const plan = await storage.planStore.getRecord("plan"), cycle = await storage.cycleStore.getRecord("cycle");
    const state = await storage.stateStore.read(new Date());
    const history = (await readFile(storage.paths.runHistoryFile, "utf8")).trim().split("\n")
      .map(line => JSON.parse(line) as { runId: string; outcome: string; planId: string; workCycleId: string });
    const originalHistory = history.filter(value => value.runId === runId);
    assert.equal(originalHistory.length, 1);
    assert.equal(originalHistory[0].planId, "plan"); assert.equal(originalHistory[0].workCycleId, "cycle");
    const expectedOutcome = outcome.outcome === "result_unknown" ? "result_unknown" : "failed";
    assert.equal(originalHistory[0].outcome, expectedOutcome); assert.equal(plan?.status, expectedOutcome);
    assert.equal(state.lastRunId, runId); assert.equal(state.lastPlanId, "plan");
    assert.equal(state.lastFireOutcome, expectedOutcome); assert.equal(state.activeWorkCycleId, "cycle");
    assert.equal(plan?.workCycleId, "cycle"); assert.ok(cycle?.planIds.includes("plan"));
    const persistence = await readAgentProjectSessionPersistence({ projectRoot: project, pilotHome: project, sessionId: sessionKey });
    const entries = persistence.entries.filter(entry => entry.turnId === executeRunId);
    const accepted = entries.filter(entry => entry.type === "accepted_input");
    assert.equal(accepted.length, 1); assert.equal(accepted[0].runtimeCommit?.operationId, `${executeRunId}:accepted-input`);
    assert.ok(accepted[0].runtimeCommit?.receiptId);
    assert.equal(entries.filter(entry => entry.type === "turn_result").length, 1);
    assert.equal(entries.filter(entry => entry.type === "model_invocation_settled").length, 1);
    const toolMessages = entries.filter(entry => entry.type === "assistant_message"
      && entry.message.content.some(block => block.type === "tool_call" && block.id === "command"));
    assert.equal(toolMessages.length, 1); assert.ok(toolMessages[0].runtimeCommit?.receiptId);
    evidence.originalRecords = { plan, cycle, state, history: originalHistory, entries };
    if (outcome.outcome === "result_unknown") {
      const repeat = await runtime.rerunPlan({ projectKey: project, planId: "plan" });
      assert.equal(repeat.error?.code, "result_unknown"); assert.equal(submits.length, 1);
      evidence.unknownRetryFence = repeat;
    }
    assert.equal((await runtime.abortRun({ projectKey: project, sessionKey })).aborted, false);
    evidence.counterAfterSettlement = await readFile(join(aWorkspace, "counter"), "utf8");
    mark("public-assertions-complete");
  } catch (error) { failure = error; throw error; }
  finally {
    const cleanup = async (label: string, action: () => Promise<unknown>) => {
      try { await bounded(action(), `cleanup timeout: ${label}`); }
      catch (error) { cleanupErrors.push(`${label}: ${String(error)}`); }
    };
    if (failure) {
      // This exact-phase fallback is cleanup only, after the public assertions have failed.
      mark("failure-only-exact-phase-cleanup");
      await cleanup("A exact phase", () => local.gateway.abortTurn({ sessionKey, runId: executeRunId, reason: "test-failure-cleanup" }));
      await cleanup("B abort", () => local.gateway.abortTurn({ sessionKey: bSession, reason: "test-failure-cleanup" }));
    }
    await cleanup("original rerun", async () => running && await running);
    await cleanup("B receiver", async () => bRunning && await bRunning);
    await cleanup("runtime.stop", () => runtime.stop());
    await cleanup("local.dispose", async () => { await local.dispose(); });
    await cleanup("native transcript evidence", () => saveNativeTranscriptEvidence({ chatDir: getPilotProjectChatDir(project, project), artifactDir: artifacts, stage: "after-dispose", temporaryRoot: root }));
    await cleanup("original AlwaysOn files", () => cp(storage.paths.projectDir, join(artifacts, "original-always-on"), { recursive: true, errorOnExist: true, force: false }));
    await writeFile(join(artifacts, "always-on-resources.json"), JSON.stringify({ ...evidence,
      status: failure || cleanupErrors.length ? "FAIL" : "PASS", failure: failure ? String(failure) : null,
      submits, aborts, closes, events, bEvents, captured, afterCancel, ordering, cleanupErrors,
      finishedAt: new Date().toISOString(), cgroupConfigured: Boolean(process.env.PILOTDECK_NSJAIL_CGROUP_ROOT),
      processProof: "Host /proc PID plus starttime; matching nsjail bindmount and recursively observed descendants. Absence or changed starttime proves the original identity exited.",
      receiptScope: "Original transcript persistence receipts confirm the saved input/message, not atomic external shell effects. An observed side effect alone does not imply result_unknown.",
    }, null, 2));
    console.log(JSON.stringify({ artifactDir: artifacts, status: failure || cleanupErrors.length ? "FAIL" : "PASS", capturedPids: captured.map(value => value.pid), exitedIdentities: afterCancel.filter(value => value.exited).length, cleanupErrors }));
    if (!failure && cleanupErrors.length === 0) await rm(root, { recursive: true, force: true });
    if (!failure) assert.deepEqual(cleanupErrors, []);
  }
});
