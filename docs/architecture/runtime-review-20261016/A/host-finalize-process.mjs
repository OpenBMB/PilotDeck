import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { createAgentSessionWithStorage } from "../../../../src/agent/session/createAgentSession.ts";
import { resumeAgentSession } from "../../../../src/session/resume/resumeAgentSession.ts";
import { createAgentProjectSessionStorage } from "../../../../src/session/storage/ProjectSessionStorage.ts";
import { projectAgentTranscriptEntries } from "../../../../src/session/projection/AgentTranscriptProjections.ts";
import { SessionAgentLoopOperationLedger } from "../../../../src/agent/modules/transport/sessionOperationLedger.ts";
import { LifecycleRuntime } from "../../../../src/lifecycle/runtime/LifecycleRuntime.ts";
import { HookRuntime } from "../../../../src/extension/hooks/execution/HookRuntime.ts";
import { ToolRegistry } from "../../../../src/tool/registry/ToolRegistry.ts";
import { createBashTool } from "../../../../src/tool/builtin/bash.ts";
import { SessionRouter } from "../../../../src/gateway/SessionRouter.ts";
import { InProcessGateway } from "../../../../src/gateway/client/InProcessGateway.ts";
import { FileRunRegistry } from "../../../../src/gateway/run/RunRegistry.ts";
import { startGatewayServer } from "../../../../src/gateway/server/GatewayServer.ts";
import { GatewayWsClient } from "../../../../src/gateway/client/GatewayWsClient.ts";
import { RemoteGateway } from "../../../../src/gateway/client/RemoteGateway.ts";
import { readWebSessionMessages } from "../../../../src/web/server/readSessionMessages.ts";
import { createNodeSessionCatalog } from "../../../../src/session/catalog/NodeSessionCatalog.ts";

const self = fileURLToPath(import.meta.url), base = dirname(self), repo = resolve(base, "../../../..");
const sessionId = "web:host-finalize-process";
const load = async path => JSON.parse(await readFile(path, "utf8"));
const save = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + "\n");
const drain = async stream => { const events = []; for await (const event of stream) events.push(event); return events; };
const ref = (root, runId = "original-run") => ({ sessionKey: sessionId, projectKey: root, runId });
const input = (root, runId = "original-run") => ({ ...ref(root, runId), channelKey: "test", message: runId === "original-run" ? "original task before host finalize" : "continue after host finalize", timeoutMs: 25000 });
async function waitPath(path, check = () => {}) {
  for (let i = 0; i < 1200; i++) {
    try { await stat(path); return; } catch (error) { if (error.code !== "ENOENT") throw error; }
    check(); await delay(25);
  }
  throw new Error(`Timed out waiting for ${path}`);
}
function processRows() {
  return execFileSync("ps", ["-axo", "pid=,ppid=,pgid=,command="], { encoding: "utf8" }).trim().split("\n").map(line => {
    const match = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/.exec(line);
    return { pid: Number(match[1]), ppid: Number(match[2]), pgid: Number(match[3]), command: match[4] };
  });
}
function modelPort(root, phase, requests, sidecars) {
  let calls = 0;
  return {
    count: () => calls,
    async prepare({ request }) { return { request, provider: "test", model: "test" }; },
    async *stream({ prepared }) {
      requests.push(structuredClone(prepared.request)); assert.ok(++calls <= 2);
      if (calls === 1) {
        const rows = processRows().filter(row => row.ppid === process.pid && row.command.includes("pilotdeck-agent-loop-sidecar.ts"));
        assert.equal(rows.length, 1); sidecars.push(...rows);
        yield { type: "tool_call_end", toolCall: { id: `bash-${phase}`, name: "bash",
          input: { command: `printf '%s\\n' '${phase}' >> ${phase}-effects.txt`, timeout: 5000 } } };
        yield { type: "message_end", finishReason: "tool_call" };
      } else {
        assert.equal(await readFile(join(root, `${phase}-effects.txt`), "utf8"), `${phase}\n`);
        yield { type: "text_delta", text: `${phase} final answer` };
        yield { type: "message_end", finishReason: "stop" };
      }
    },
  };
}
function options(root, storage, model, lifecycle) {
  const tools = new ToolRegistry(); tools.register(createBashTool());
  return { sessionId, storage, collectFileArtifacts: false,
    config: { agentLoop: { preset: "legacy" }, provider: "test", model: "test", cwd: root,
      isSubagent: true, permissionMode: "bypassPermissions", permissionContext: { mode: "bypassPermissions", cwd: root,
        additionalWorkingDirectories: [], canPrompt: false, bypassAvailable: true, rules: { allow: [], deny: [], ask: [] } } },
    dependencies: { router: {}, tools: { registry: tools }, ports: { model }, ...(lifecycle ? { lifecycle } : {}) } };
}
async function endpoint(root, router, registry) {
  const gateway = new InProcessGateway(router, { runRegistry: registry,
    readSessionMessages: request => readWebSessionMessages(request, { projectRoot: root, pilotHome: root, sessionCatalog: createNodeSessionCatalog() }) });
  const server = await startGatewayServer({ gateway, host: "127.0.0.1", port: 0, token: "audit-host-finalize" });
  const client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "sdk" });
  await client.connect();
  return { remote: new RemoteGateway(client), async close() {
    client.close(); await server.close(); gateway.dispose(); await router.shutdown();
  } };
}
async function owner(root) {
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
  const requests = [], sidecars = [], hookEvents = [], live = [];
  const model = modelPort(root, "original", requests, sidecars);
  const registry = new FileRunRegistry(join(root, "registry.json"));
  const hooks = new HookRuntime({ SessionEnd: [{ hooks: [{ type: "callback", name: "audit-finalize-gate" }] }] });
  hooks.subscribeExecutionEvents(event => { hookEvents.push(structuredClone(event)); });
  const lifecycle = new LifecycleRuntime(hooks);
  let created;
  hooks.getCallbackExecutor().register("audit-finalize-gate", async () => {
    const native = await storage.events.read();
    await save(join(root, "finalize.ready.json"), { pid: process.pid, path: storage.transcriptPath,
      native, record: await registry.get(ref(root)), saved: await registry.events(ref(root)), live: structuredClone(live), requests,
      hookEvents, modelCalls: model.count(), sidecars, processesAtGate: processRows(),
      snapshot: created.handle.snapshot(), effect: await readFile(join(root, "original-effects.txt"), "utf8") });
    await waitPath(join(root, "release-hook"));
    return {};
  });
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: () => {
    created = createAgentSessionWithStorage(options(root, storage, model, lifecycle)); return created.handle;
  } });
  const api = await endpoint(root, router, registry);
  try {
    for await (const event of api.remote.submitTurn(input(root))) live.push(event);
    const record = await api.remote.runGet(ref(root)), saved = await api.remote.runEvents(ref(root));
    await save(join(root, "owner.completed.json"), { pid: process.pid, live, record, saved,
      native: await storage.events.read(), snapshot: created.handle.snapshot(), requests, sidecars, hookEvents });
  } finally { await api.close(); await created?.session.dispose(); await lifecycle.dispose(); await storage.dispose(); }
}
async function restart(root) {
  const ready = await load(join(root, "finalize.ready.json"));
  assert.throws(() => process.kill(ready.pid, 0), error => error.code === "ESRCH");
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
  const beforeBody = await readFile(storage.transcriptPath, "utf8");
  const requests = [], sidecars = [], model = modelPort(root, "continued", requests, sidecars);
  let resumed, creations = 0;
  const router = new SessionRouter({ idleSweepIntervalMs: 0, createSession: async () => {
    creations++; resumed = await resumeAgentSession(options(root, storage, model)); return resumed.handle;
  } });
  const registry = new FileRunRegistry(join(root, "registry.json"));
  const api = await endpoint(root, router, registry);
  try {
    const oldReplay = await drain(api.remote.submitTurn(input(root))), oldRecord = await api.remote.runGet(ref(root));
    const oldSaved = await api.remote.runEvents(ref(root)), oldReattach = await api.remote.runReattach(ref(root));
    assert.equal(creations, 0); assert.equal(model.count(), 0);
    assert.equal(await readFile(storage.transcriptPath, "utf8"), beforeBody);
    const initialNative = await storage.restore(), projection = projectAgentTranscriptEntries(initialNative.entries);
    const operation = initialNative.entries.find(entry => entry.type === "agent_loop_operation_started");
    const ledger = new SessionAgentLoopOperationLedger({ sessionId, transcript: storage.transcript, restoredEntries: initialNative.entries });
    const recovered = ledger.recover({ sessionId, turnId: operation.turnId, runId: operation.runId,
      operationId: operation.operationId, requestId: operation.requestId, binding: operation.binding });
    const historyBefore = await api.remote.readSessionMessages(ref(root));
    const newInput = input(root, "continued-run"), events = await drain(api.remote.submitTurn(newInput));
    const record = await api.remote.runGet(newInput), saved = await api.remote.runEvents(newInput);
    const beforeDuplicate = { calls: model.count(), effect: await readFile(join(root, "continued-effects.txt"), "utf8"), native: await readFile(storage.transcriptPath, "utf8") };
    const replay = await drain(api.remote.submitTurn(newInput));
    assert.deepEqual(replay, saved.events.map(item => item.event));
    assert.deepEqual({ calls: model.count(), effect: await readFile(join(root, "continued-effects.txt"), "utf8"), native: await readFile(storage.transcriptPath, "utf8") }, beforeDuplicate);
    const cold = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
    let finalNative;
    try { finalNative = await cold.restore(); } finally { await cold.dispose(); }
    const finalProjection = projectAgentTranscriptEntries(finalNative.entries);
    const oldAfterContinuation = await api.remote.runGet(ref(root));
    const oldReplayAfterContinuation = await drain(api.remote.submitTurn(input(root)));
    assert.deepEqual(oldAfterContinuation, oldRecord); assert.deepEqual(oldReplayAfterContinuation, oldReplay);
    await save(join(root, "restart.json"), { pid: process.pid, oldReplay, oldRecord, oldSaved, oldReattach,
      oldDuplicateNoNativeChange: true, oldDuplicateCreations: 0, initialNative, projection, recovered,
      historyBefore, events, record, saved, replay, requests, sidecars, finalNative, finalProjection,
      oldAfterContinuation, oldReplayAfterContinuation,
      modelCalls: model.count(), creations, snapshot: resumed?.handle.snapshot(), diagnostics: resumed?.diagnostics });
  } finally { await api.close(); await resumed?.session.dispose(); await storage.dispose(); }
}
function spawnWorker(root, phase) {
  const child = spawn(process.execPath, ["--import", "tsx", self, "--worker", root, phase], { cwd: repo, detached: true, stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "", stderr = "", ended = false, timedOut = false;
  child.stdout.on("data", data => { stdout += data; }); child.stderr.on("data", data => { stderr += data; });
  const done = new Promise(resolveDone => {
    child.once("error", error => resolveDone({ error: error.message }));
    child.once("close", (code, signal) => { ended = true; resolveDone({ code, signal }); });
  });
  const timer = setTimeout(() => { timedOut = true; process.kill(-child.pid, "SIGKILL"); }, 40000);
  return { pid: child.pid, child, check() { if (ended) throw new Error(`worker exited early: ${stderr}`); }, async finish() {
    const exit = await done; clearTimeout(timer);
    await writeFile(join(root, `${phase}.stdout.log`), stdout); await writeFile(join(root, `${phase}.stderr.log`), stderr);
    const result = { phase, pid: child.pid, exit, timedOut };
    await save(join(root, `${phase}.exit.json`), result); return result;
  } };
}
async function verify(root) {
  assert.ok(root.startsWith(join(base, "artifacts/host-finalize-process/")));
  const results = [];
  for (const name of ["release", "kill"]) {
    const folder = join(root, name), ready = await load(join(folder, "finalize.ready.json"));
    const report = await load(join(folder, "restart.json"));
    const ownerExit = await load(join(folder, "owner.exit.json")), restartExit = await load(join(folder, "restart.exit.json"));
    assert.deepEqual(ownerExit.exit, name === "kill" ? { code: null, signal: "SIGKILL" } : { code: 0, signal: null });
    assert.deepEqual(restartExit.exit, { code: 0, signal: null });
    for (const worker of [ownerExit, restartExit]) {
      assert.equal(worker.timedOut, false); assert.throws(() => process.kill(-worker.pid, 0), error => error.code === "ESRCH");
    }
    for (const sidecar of [...ready.sidecars, ...report.sidecars]) assert.throws(() => process.kill(sidecar.pid, 0), error => error.code === "ESRCH");
    assert.equal(ready.modelCalls, 2); assert.equal(ready.effect, "original\n");
    assert.equal(ready.native.entries.some(entry => entry.type === "turn_result"), false);
    assert.equal(ready.native.entries.find(entry => entry.type === "agent_loop_operation_terminal").outcome, "completed");
    assert.equal(ready.native.entries.filter(entry => entry.type === "tool_result" && entry.result.type === "success").length, 1);
    assert.equal(ready.record.state, "running");
    assert.equal(ready.live.some(event => event.type === "turn_completed"), false);
    assert.equal(ready.saved.some(item => item.event.type === "turn_completed"), false);
    assert.ok(ready.hookEvents.some(event => event.hookEvent === "SessionEnd" || event.event === "SessionEnd"));
    assert.equal(ready.snapshot.status, "running");
    assert.equal(ready.processesAtGate.some(row => row.ppid === ready.pid && row.command.includes("pilotdeck-agent-loop-sidecar.ts")), false);
    assert.equal(report.oldRecord.state, name === "kill" ? "interrupted" : "completed");
    if (name === "kill") assert.deepEqual(report.oldReplay, ready.saved.map(item => item.event));
    assert.deepEqual(report.oldReplay, report.oldSaved.events.map(item => item.event)); assert.deepEqual(report.oldReattach, report.oldRecord);
    assert.equal(report.oldDuplicateCreations, 0); assert.equal(report.oldDuplicateNoNativeChange, true);
    assert.equal(report.recovered.state, "terminal"); assert.equal(report.recovered.resolution.result.type, "success");
    assert.equal(report.initialNative.entries.filter(entry => entry.type === "turn_result").length, name === "kill" ? 0 : 1);
    assert.equal(report.projection.messages.some(message => JSON.stringify(message).includes("original final answer")), name !== "kill");
    assert.equal(report.finalProjection.messages.some(message => JSON.stringify(message).includes("original final answer")), name !== "kill");
    assert.equal(report.finalProjection.messages.some(message => JSON.stringify(message).includes("continued final answer")), true);
    assert.deepEqual(report.oldAfterContinuation, report.oldRecord);
    assert.deepEqual(report.oldReplayAfterContinuation, report.oldReplay);
    assert.equal(JSON.stringify(report.requests[0].messages).includes("original final answer"), name !== "kill");
    const initialBlocks = report.requests[0].messages.flatMap(message => message.content);
    assert.equal(initialBlocks.some(block => block.type === "tool_call"), name !== "kill");
    assert.equal(initialBlocks.some(block => block.type === "tool_result"), name !== "kill");
    assert.equal(report.diagnostics.length, name === "kill" ? 3 : 0);
    assert.equal(report.finalProjection.diagnostics.length, name === "kill" ? 3 : 0);
    assert.equal(report.historyBefore.messages.some(message => message.text === "original final answer"), true);
    assert.equal(report.record.state, "completed"); assert.equal(report.modelCalls, 2); assert.equal(report.creations, 1);
    assert.deepEqual(report.replay, report.saved.events.map(item => item.event));
    assert.deepEqual(report.finalNative.entries.filter(entry => entry.type === "turn_result").map(entry => [entry.turnId, entry.result.type]),
      [...(name === "kill" ? [] : [["original-run", "success"]]), ["continued-run", "success"]]);
    assert.equal(await readFile(join(folder, "original-effects.txt"), "utf8"), "original\n");
    assert.equal(await readFile(join(folder, "continued-effects.txt"), "utf8"), "continued\n");
    assert.deepEqual(report.initialNative.diagnostics, []); assert.deepEqual(report.finalNative.diagnostics, []);
    assert.equal(report.events.some(event => event.type === "error"), false);
    assert.equal(report.events.filter(event => event.type === "tool_call_finished" && event.ok === true).length, 1);
    assert.equal(report.events.filter(event => event.type === "turn_completed" && event.finishReason === "completed").length, 1);
    assert.deepEqual(report.finalNative.entries.filter(entry => entry.type === "tool_result" && entry.result.type === "success")
      .map(entry => entry.turnId), ["original-run", "continued-run"]);
    const physical = (await readFile(ready.path, "utf8")).trim().split("\n").map(line => JSON.parse(line));
    assert.deepEqual(physical, report.finalNative.entries);
    assert.deepEqual(report.initialNative.entries.slice(0, ready.native.entries.length), ready.native.entries);
    for (const entry of report.finalNative.entries.filter(item => item.type === "accepted_input")) {
      assert.deepEqual(entry.messages, entry.runtimeCommit.input);
    }
    assert.ok(JSON.stringify(report.requests[0].messages).includes("original task before host finalize"));
    results.push({ name, hostKilled: name === "kill", oldRegistry: report.oldRecord.state,
      oldOperationSuccess: true, originalHostResult: name !== "kill", oldAnswerInNewModel: name !== "kill",
      actualEffects: ["original", "continued"], ownerPid: ready.pid, restartPid: report.pid });
  }
  const provenance = await load(join(root, "provenance.json"));
  assert.equal(execFileSync("git", ["status", "--short", "--", "src", "tests"], { cwd: repo, encoding: "utf8" }), provenance.sourceStatus);
  const rows = (await readFile(join(base, "issues.md"), "utf8")).split("\n").filter(line => line.startsWith("| A-"));
  assert.deepEqual([rows.length, rows.filter(line => line.includes("reproduced-open")).length,
    rows.filter(line => line.includes("conditional-contract-gap")).length], [26, 17, 9]);
  for (const name of ["host-finalize-process.mjs", "README.md", "coverage.md", "behavior-review.md", "m04-review.md", "issues.md", "evidence.md"]) {
    assert.equal(/[^\S\r\n]+$/m.test(await readFile(join(base, name), "utf8")), false, name);
  }
  const result = { status: "PASS", results, sourceTestsUnchanged: true, ledger: [26, 17, 9] };
  await save(join(root, "verification.json"), result); console.log(JSON.stringify({ root, ...result }));
}
if (process.argv[2] === "--worker") await ({ owner, restart })[process.argv[4]](resolve(process.argv[3]));
else if (process.argv[2] === "--verify") await verify(resolve(process.argv[3]));
else {
  const parent = join(base, "artifacts/host-finalize-process"); await mkdir(parent, { recursive: true });
  const root = await mkdtemp(join(parent, "run-")); console.log(JSON.stringify({ root }));
  await save(join(root, "provenance.json"), { node: process.version, cwd: repo,
    head: execFileSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" }).trim(),
    sourceStatus: execFileSync("git", ["status", "--short", "--", "src", "tests"], { cwd: repo, encoding: "utf8" }) });
  for (const name of ["release", "kill"]) {
    const folder = join(root, name); await mkdir(folder);
    const worker = spawnWorker(folder, "owner");
    await waitPath(join(folder, "finalize.ready.json"), worker.check);
    if (name === "kill") worker.child.kill("SIGKILL");
    else await writeFile(join(folder, "release-hook"), "release\n");
    await worker.finish();
    const resumed = spawnWorker(folder, "restart"); await resumed.finish();
  }
  await verify(root);
}
