import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createLocalGateway } from "../../../../src/cli/createLocalGateway.ts";
import { createAgentProjectSessionStorage } from "../../../../src/session/storage/ProjectSessionStorage.ts";
import { getPilotProjectChatDir } from "../../../../src/pilot/index.ts";
import { readTranscript } from "../../../../src/session/transcript/TranscriptReader.ts";
import { DEFAULT_MODEL_CAPABILITIES } from "../../../../src/model/protocol/capabilities.ts";
import { startGatewayServer } from "../../../../src/gateway/server/GatewayServer.ts";
import { GatewayWsClient } from "../../../../src/gateway/client/GatewayWsClient.ts";
import { RemoteGateway } from "../../../../src/gateway/client/RemoteGateway.ts";

const base = dirname(fileURLToPath(import.meta.url)), repo = resolve(base, "../../../..");
const projectReload = process.argv.includes("--project-reload");
const artifactName = projectReload ? "title-project-reload" : "title-application-recreate";
const sessionId = "web:title-application-recreate";
const config = "schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test\n      models:\n        test: {}\n";
const save = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + "\n");
const load = async path => JSON.parse(await readFile(path, "utf8"));
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
const tick = () => new Promise(done => setImmediate(done));
const sourceStatus = () => execFileSync("git", ["status", "--short", "--", "src", "tests"], { cwd: repo, encoding: "utf8" });
function sidecars() {
  return execFileSync("ps", ["-axo", "pid=,ppid=,command="], { encoding: "utf8" }).trim().split("\n")
    .map(line => /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line))
    .filter(row => Number(row[2]) === process.pid && row[3].includes("pilotdeck-agent-loop-sidecar.ts"))
    .map(row => ({ pid: Number(row[1]), argv: row[3] }));
}
function gone(pid) { try { process.kill(pid, 0); return false; } catch (error) { if (error.code === "ESRCH") return true; throw error; } }
async function endpoint(local) {
  const server = await startGatewayServer({ gateway: local.gateway, host: "127.0.0.1", port: 0, token: "audit-title-recreate" });
  const client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "sdk" }); await client.connect();
  return { remote: new RemoteGateway(client), async close() { client.close(); await server.close(); } };
}
const drain = async stream => { const events = []; for await (const event of stream) events.push(event); return events; };
const input = (root, runId) => ({ sessionKey: sessionId, projectKey: root, channelKey: "test", runId, message: `${runId} user input`, timeoutMs: 15000 });
function check(report) {
  assert.equal(report.requests.length, 2); assert.equal(report.providerFactories, report.projectReload ? 2 : 1);
  if (report.projectReload) assert.deepEqual(report.requests[1].tools.map(tool => tool.name), report.requests[0].tools.map(tool => tool.name));
  else assert.deepEqual(report.requests[1].tools.map(tool => tool.name), ["bash"]);
  assert.deepEqual(report.titleCalls.map(call => call.turnId), ["old-run", "new-run"]);
  assert.equal(report.oldSignalAborted, false);
  assert.equal(report.before.diagnostics.length, 0); assert.equal(report.final.diagnostics.length, 0);
  assert.equal(report.oldRecord.state, "completed"); assert.equal(report.newRecord.state, "completed");
  assert.deepEqual(report.oldRecordAfter, report.oldRecord);
  assert.deepEqual(report.oldReplay, report.oldSaved.events.map(item => item.event));
  assert.deepEqual(report.newReplay, report.newSaved.events.map(item => item.event));
  assert.equal(report.newEvents.some(event => event.type === "turn_completed" && event.finishReason === "completed"), true);
  assert.deepEqual(report.oldMemory.entries.slice(0, report.before.entries.length), report.before.entries);
  assert.equal(report.late.length, 1); assert.equal(report.oldMemory.entries.length, report.before.entries.length + 1);
  assert.equal(report.late[0].sequence, report.before.entries.at(-1).sequence + 1);
  assert.equal(report.late[0].parentEntryId, report.before.entries.at(-1).entryId);
  assert.equal(report.diskBeforeOldRelease, report.diskAfterOldRelease);
  assert.deepEqual(report.newMemoryBefore.entries, report.newMemoryAfter.entries);
  assert.equal(report.newMemoryAfter.entries.some(entry => entry.metadata?.aiTitle === "obsolete replacement title"), false);
  assert.deepEqual(report.final.entries.slice(0, report.before.entries.length), report.before.entries);
  assert.equal(report.final.entries.filter(entry => entry.type === "turn_result" && entry.result.type === "success").length, 2);
  assert.equal(report.final.entries.some(entry => entry.metadata?.aiTitle === "obsolete replacement title"), false);
  const current = report.final.entries.filter(entry => entry.metadata?.aiTitle === "current replacement title");
  assert.equal(current.length, 1); assert.equal(current[0].turnId, "new-run");
  assert.equal(current[0].metadata.titleSourceTurnId, "new-run");
  assert.equal(current[0].metadata.titleProviderId, "audit-title-recreate");
  assert.deepEqual(current[0].metadata.titleMessageSequences, report.titleCalls[1].messageSequences);
  const sameSequence = report.final.entries.find(entry => entry.sequence === report.late[0].sequence);
  assert.ok(sameSequence); assert.notEqual(sameSequence.entryId, report.late[0].entryId);
  assert.equal(sameSequence.type, "turn_started"); assert.equal(sameSequence.turnId, "new-run");
  assert.equal(sameSequence.parentEntryId, report.late[0].parentEntryId);
  assert.equal(JSON.stringify(report.requests[1]).includes("old-run user input"), true);
  assert.equal(JSON.stringify(report.requests[1]).includes("obsolete replacement title"), false);
  assert.equal(JSON.stringify(report.history).includes("old-run user input"), true);
  assert.equal(JSON.stringify(report.history).includes("new-run user input"), true);
  assert.equal(JSON.stringify(report.list).includes("current replacement title"), true);
  assert.equal(JSON.stringify(report.list).includes("obsolete replacement title"), false);
  assert.equal(report.allSidecars.length, 2); assert.equal(report.sidecarsGone, true);
  if (report.projectReload) {
    assert.equal(report.reloadResult.reloaded, true);
    assert.deepEqual(report.retiredSnapshot, { state: "retired", leases: 1, providerDisposals: [] });
    assert.deepEqual(report.replacedSnapshot, { oldState: "disposed", oldLeases: 0, newState: "active", newLeases: 1, sameRuntime: false, providerDisposals: [1] });
    assert.deepEqual(report.titleCalls.map(call => call.generation), [1, 2]);
    assert.deepEqual(report.providerDisposals, [1]);
  }
}
async function runCase(root, kind) {
  await mkdir(root, { recursive: true }); await writeFile(join(root, "pilotdeck.yaml"), config);
  const oldTitle = deferred(), newTitle = deferred(), oldSaveEntered = deferred(), oldSaveRelease = deferred();
  const oldSaveDone = deferred(), newSaveDone = deferred(), newModelEntered = deferred(), newModelRelease = deferred();
  const storages = [], requests = [], observed = [], titleCalls = [], providerDisposals = [];
  let oldSignal, providerFactories = 0, api, pendingTurn;
  const adapter = { getProjectChatDir: input => getPilotProjectChatDir(input.projectRoot, input.pilotHome), createSessionStorage(input) {
    const storage = createAgentProjectSessionStorage(input); storages.push(storage);
    const record = storage.transcript.recordSessionMetadata.bind(storage.transcript);
    storage.transcript.recordSessionMetadata = async (...args) => {
      if (args[2].aiTitle === "obsolete replacement title") {
        oldSaveEntered.resolve(); if (kind === "save-entry") await oldSaveRelease.promise;
        try { return await record(...args); } finally { oldSaveDone.resolve(); }
      }
      if (args[2].aiTitle === "current replacement title") {
        try { return await record(...args); } finally { newSaveDone.resolve(); }
      }
      return record(...args);
    };
    return storage;
  } };
  const model = { async *stream(request) {
    requests.push(structuredClone(request)); observed.push(...sidecars());
    if (requests.length === 2) { newModelEntered.resolve(); await newModelRelease.promise; }
    yield { type: "text_delta", text: "replacement answer" }; yield { type: "message_end", finishReason: "stop" };
  }, async complete() { throw new Error("Unexpected auxiliary model call"); },
  getCapabilities: () => DEFAULT_MODEL_CAPABILITIES, getMultimodal: () => ({ input: ["text"] }),
  getProviderProtocol: () => "openai", getProviderBaseUrl: () => undefined };
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, fallbackProjectRoot: root,
    permissionMode: "bypassPermissions", nativeSessionStorage: adapter, __testModelFactory: () => model,
    sessionTitleProviderFactory: () => { const generation = ++providerFactories; return { providerId: "audit-title-recreate", async generate(input) {
      titleCalls.push({ generation, turnId: input.turnId, messageSequences: input.messageSequences, text: input.text });
      if (input.turnId === "old-run") { oldSignal = input.signal; return await oldTitle.promise; }
      assert.equal(input.turnId, "new-run"); return await newTitle.promise;
    }, async dispose() { providerDisposals.push(generation); } }; } });
  try {
    api = await endpoint(local); const original = input(root, "old-run");
    await drain(api.remote.submitTurn(original));
    const oldStorage = storages.find(storage => storage.events.snapshotState().sequence > 0); assert.ok(oldStorage);
    const path = oldStorage.transcriptPath, before = await readTranscript(path);
    const oldRecord = await api.remote.runGet(original), oldSaved = await api.remote.runEvents(original);
    if (kind === "save-entry") { oldTitle.resolve("obsolete replacement title"); await oldSaveEntered.promise; }
    let reloadResult, retiredSnapshot, replacedSnapshot, oldRuntime;
    if (projectReload) {
      oldRuntime = local.registry.resolve(root);
      reloadResult = await api.remote.reloadExtensions({ projectKey: root, changedPaths: ["audit-explicit-reload"] });
      retiredSnapshot = { state: oldRuntime.runtimeState, leases: oldRuntime.sessionLeases, providerDisposals: [...providerDisposals] };
    }
    const next = { ...input(root, "new-run"), ...(projectReload ? {} : { allowedTools: ["bash"] }) };
    pendingTurn = drain(api.remote.submitTurn(next));
    await newModelEntered.promise;
    if (projectReload) {
      const current = local.registry.resolve(root);
      replacedSnapshot = { oldState: oldRuntime.runtimeState, oldLeases: oldRuntime.sessionLeases,
        newState: current.runtimeState, newLeases: current.sessionLeases, sameRuntime: current === oldRuntime, providerDisposals: [...providerDisposals] };
    }
    const newStorage = storages.find(storage => storage !== oldStorage && storage.events.snapshotState().sequence > before.entries.at(-1).sequence);
    assert.ok(newStorage); assert.equal(newStorage.transcriptPath, path);
    const oldSignalAborted = oldSignal.aborted, newMemoryBefore = await newStorage.events.read();
    const diskBeforeOldRelease = await readFile(path, "utf8");
    oldTitle.resolve("obsolete replacement title"); oldSaveRelease.resolve(); await oldSaveDone.promise;
    for (let i = 0; i < 3; i++) await tick();
    const diskAfterOldRelease = await readFile(path, "utf8"), newMemoryAfter = await newStorage.events.read();
    const oldMemory = await oldStorage.events.read(), late = oldMemory.entries.filter(entry => entry.metadata?.aiTitle === "obsolete replacement title");
    newModelRelease.resolve(); const newEvents = await pendingTurn; pendingTurn = undefined;
    newTitle.resolve("current replacement title"); await newSaveDone.promise;
    for (let i = 0; i < 3; i++) await tick();
    const final = await readTranscript(path), newRecord = await api.remote.runGet(next), newSaved = await api.remote.runEvents(next);
    const oldRecordAfter = await api.remote.runGet(original), oldReplay = await drain(api.remote.submitTurn(original));
    const newReplay = await drain(api.remote.submitTurn(next)), history = await api.remote.readSessionMessages({ sessionKey: sessionId, projectKey: root });
    const list = await api.remote.listSessions({ projectKey: root });
    const report = { kind, path, projectReload, reloadResult, retiredSnapshot, replacedSnapshot, providerDisposals: [...providerDisposals],
      requests, providerFactories, titleCalls, oldSignalAborted, before, oldRecord, oldSaved,
      diskBeforeOldRelease, diskAfterOldRelease, newMemoryBefore, newMemoryAfter, oldMemory, late, final,
      newRecord, newSaved, newEvents, oldRecordAfter, oldReplay, newReplay, history, list, allSidecars: observed,
      sidecarsGone: observed.every(row => gone(row.pid)) };
    await save(join(root, "report.json"), report); check(report);
    return { kind, oldLateMemory: late.length, physicalOldTitle: false, finalEntries: final.entries.length, newRecord: newRecord.state };
  } finally {
    oldTitle.resolve(null); newTitle.resolve(null); oldSaveRelease.resolve(); newModelRelease.resolve();
    await pendingTurn?.catch(() => undefined); await api?.close(); await local.dispose();
    for (const storage of storages) await storage.dispose();
  }
}
async function verify(root) {
  assert.equal(sourceStatus(), (await load(join(root, "provenance.json"))).sourceStatus);
  for (const kind of ["provider-pending", "save-entry"]) {
    const report = await load(join(root, kind, "report.json")); check(report);
    assert.deepEqual((await readTranscript(report.path)).entries, report.final.entries);
    const cold = createAgentProjectSessionStorage({ projectRoot: join(root, kind), pilotHome: join(root, kind), sessionId });
    try { const restored = await cold.restore(); assert.deepEqual(restored.entries, report.final.entries); assert.equal(restored.diagnostics.length, 0); }
    finally { await cold.dispose(); }
    for (const row of report.allSidecars) assert.equal(gone(row.pid), true);
  }
  const rows = (await readFile(join(base, "issues.md"), "utf8")).split("\n").filter(line => /^\| A-[A-Z0-9-]+ \|/.test(line));
  assert.equal(rows.length, 26); assert.equal(rows.filter(line => line.includes("reproduced-open")).length, 17); assert.equal(rows.filter(line => line.includes("conditional-contract-gap")).length, 9);
  return { pass: true, cases: 2, ledger: "26/17/9", sourceTestsStatus: "unchanged" };
}
const verifyIndex = process.argv.indexOf("--verify");
if (verifyIndex !== -1) console.log(JSON.stringify(await verify(resolve(process.argv[verifyIndex + 1]))));
else {
  const dir = join(base, `artifacts/${artifactName}`); await mkdir(dir, { recursive: true });
  const root = await mkdtemp(join(dir, "run-"));
  await save(join(root, "provenance.json"), { node: process.version, sourceStatus: sourceStatus(), head: execFileSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" }).trim() });
  const timer = setTimeout(() => { console.error("audit watchdog"); process.exit(2); }, 60000); timer.unref();
  try {
    const summary = []; for (const kind of ["provider-pending", "save-entry"]) summary.push(await runCase(join(root, kind), kind));
    await save(join(root, "verification.json"), await verify(root)); console.log(JSON.stringify({ root, summary, pass: true }));
  } catch (error) { await save(join(root, "failure.json"), { message: error.message, stack: error.stack }); throw error; }
  finally { clearTimeout(timer); }
}
