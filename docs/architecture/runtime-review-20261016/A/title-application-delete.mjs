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
const sessionId = "web:title-application-delete";
const config = "schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test\n      models:\n        test: {}\n";
const save = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + "\n");
const load = async path => JSON.parse(await readFile(path, "utf8"));
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
const tick = () => new Promise(done => setImmediate(done));
const sourceStatus = () => execFileSync("git", ["status", "--short", "--", "src", "tests"], { cwd: repo, encoding: "utf8" });
async function body(path) { try { return await readFile(path, "utf8"); } catch (error) { if (error.code === "ENOENT") return null; throw error; } }
function sidecars() {
  return execFileSync("ps", ["-axo", "pid=,ppid=,command="], { encoding: "utf8" }).trim().split("\n")
    .map(line => /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line))
    .filter(row => Number(row[2]) === process.pid && row[3].includes("pilotdeck-agent-loop-sidecar.ts"))
    .map(row => ({ pid: Number(row[1]), argv: row[3] }));
}
function model(requests, observed) {
  return { async *stream(request) { requests.push(structuredClone(request)); observed.push(...sidecars());
    yield { type: "text_delta", text: "application answer" }; yield { type: "message_end", finishReason: "stop" }; },
    async complete() { throw new Error("Unexpected auxiliary model call"); },
    getCapabilities: () => DEFAULT_MODEL_CAPABILITIES, getMultimodal: () => ({ input: ["text"] }),
    getProviderProtocol: () => "openai", getProviderBaseUrl: () => undefined };
}
async function endpoint(local) {
  const server = await startGatewayServer({ gateway: local.gateway, host: "127.0.0.1", port: 0, token: "audit-title-delete" });
  const client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "sdk" }); await client.connect();
  return { remote: new RemoteGateway(client), async close() { client.close(); await server.close(); } };
}
const drain = async stream => { const events = []; for await (const event of stream) events.push(event); return events; };
const input = (root, runId) => ({ sessionKey: sessionId, projectKey: root, channelKey: "test", runId, message: `${runId} user input`, timeoutMs: 15000 });
function check(report) {
  assert.equal(report.originalRequests.length, 1); assert.equal(report.originalRecord.state, "completed");
  assert.equal(report.titleCalls, 1); assert.equal(report.titleSignalAborted, false);
  assert.equal(report.before.diagnostics.length, 0);
  assert.equal(report.before.entries.filter(entry => entry.type === "turn_result" && entry.result.type === "success").length, 1);
  assert.equal(report.afterDeleteBody, null); assert.equal(report.afterReleaseBody, null);
  assert.equal(report.afterDeleteList.sessions.length, 0); assert.equal(report.afterReleaseList.sessions.length, 0);
  assert.equal(report.afterDeleteHistory.messages.length, 0); assert.equal(report.afterReleaseHistory.messages.length, 0);
  assert.equal(report.late.length, 1); assert.equal(report.late[0].metadata.aiTitle, "obsolete application title");
  assert.equal(report.late[0].sequence, report.before.entries.at(-1).sequence + 1);
  assert.deepEqual(report.oldRecordAfter, report.originalRecord);
  assert.deepEqual(report.oldReplay, report.originalSaved.events.map(item => item.event));
  assert.deepEqual(report.restartOldRecord, report.originalRecord); assert.deepEqual(report.restartOldReplay, report.oldReplay);
  assert.deepEqual(report.oldRecordAfterNew, report.originalRecord); assert.deepEqual(report.oldReplayAfterNew, report.oldReplay);
  assert.equal(report.restartList.sessions.length, 0); assert.equal(report.restartHistory.messages.length, 0);
  assert.equal(report.restartModelCallsBeforeNew, 0); assert.equal(report.restartRequests.length, 1);
  assert.equal(JSON.stringify(report.restartRequests).includes("original-run user input"), false);
  assert.equal(JSON.stringify(report.restartRequests).includes("obsolete application title"), false);
  assert.equal(report.newRecord.state, "completed"); assert.deepEqual(report.newReplay, report.newSaved.events.map(item => item.event));
  assert.equal(report.final.entries[0].sequence, 1); assert.equal(report.final.diagnostics.length, 0);
  assert.equal(report.final.entries.filter(entry => entry.type === "turn_result" && entry.result.type === "success").length, 1);
  assert.equal(report.final.entries.some(entry => entry.turnId === "original-run" || entry.metadata?.aiTitle === "obsolete application title"), false);
  assert.equal(report.restartTitleCalls, 1); assert.equal(report.allSidecars.length, 2);
  assert.equal(report.allSidecars.every(row => row.argv.includes("pilotdeck-agent-loop-sidecar.ts")), true);
  assert.equal(report.sidecarsGone, true);
}
async function runCase(root, kind) {
  await mkdir(root, { recursive: true }); await writeFile(join(root, "pilotdeck.yaml"), config);
  const gate = deferred(), saveEntered = deferred(), releaseSave = deferred(), saveDone = deferred();
  const storages = [], originalRequests = [], observed = [];
  let titleSignal, titleCalls = 0, originalStorage;
  const adapter = { getProjectChatDir: input => getPilotProjectChatDir(input.projectRoot, input.pilotHome), createSessionStorage(input) {
    const storage = createAgentProjectSessionStorage(input); storages.push(storage);
    const record = storage.transcript.recordSessionMetadata.bind(storage.transcript);
    storage.transcript.recordSessionMetadata = async (...args) => {
      if (args[2].aiTitle === "obsolete application title") {
        saveEntered.resolve(); if (kind === "save-entry") await releaseSave.promise;
        try { return await record(...args); } finally { saveDone.resolve(); }
      }
      return record(...args);
    };
    return storage;
  } };
  let local = createLocalGateway({ projectRoot: root, pilotHome: root, fallbackProjectRoot: root,
    permissionMode: "bypassPermissions", nativeSessionStorage: adapter, __testModelFactory: () => model(originalRequests, observed),
    sessionTitleProviderFactory: () => ({ providerId: "audit-title-delete", async generate(input) {
      titleCalls++; titleSignal = input.signal; return await gate.promise;
    } }) });
  let api, restart, restartApi;
  try {
    api = await endpoint(local);
    const request = input(root, "original-run"), events = await drain(api.remote.submitTurn(request));
    originalStorage = storages.find(storage => storage.events.snapshotState().sequence > 0);
    assert.ok(originalStorage); const path = originalStorage.transcriptPath;
    const before = await readTranscript(path), originalRecord = await api.remote.runGet(request), originalSaved = await api.remote.runEvents(request);
    assert.ok(events.some(event => event.type === "turn_completed" && event.finishReason === "completed"));
    if (kind === "save-entry") { gate.resolve("obsolete application title"); await saveEntered.promise; }
    await api.remote.deleteSession({ sessionKey: sessionId, projectKey: root });
    const afterDeleteBody = await body(path), afterDeleteList = await api.remote.listSessions({ projectKey: root });
    const afterDeleteHistory = await api.remote.readSessionMessages({ sessionKey: sessionId, projectKey: root });
    const titleSignalAborted = titleSignal.aborted;
    gate.resolve("obsolete application title"); releaseSave.resolve(); await saveDone.promise;
    for (let i = 0; i < 3; i++) await tick();
    const afterReleaseBody = await body(path), afterReleaseList = await api.remote.listSessions({ projectKey: root });
    const afterReleaseHistory = await api.remote.readSessionMessages({ sessionKey: sessionId, projectKey: root });
    const oldMemory = await originalStorage.events.read(), late = oldMemory.entries.filter(entry => entry.metadata?.aiTitle === "obsolete application title");
    const oldRecordAfter = await api.remote.runGet(request), oldReplay = await drain(api.remote.submitTurn(request));
    await api.close(); api = undefined; await local.dispose(); local = undefined;
    let restartTitleCalls = 0; const restartRequests = [];
    restart = createLocalGateway({ projectRoot: root, pilotHome: root, fallbackProjectRoot: root, permissionMode: "bypassPermissions",
      __testModelFactory: () => model(restartRequests, observed), sessionTitleProviderFactory: () => ({ providerId: "audit-no-title", async generate() { restartTitleCalls++; return null; } }) });
    restartApi = await endpoint(restart);
    const restartList = await restartApi.remote.listSessions({ projectKey: root });
    const restartHistory = await restartApi.remote.readSessionMessages({ sessionKey: sessionId, projectKey: root });
    const restartOldRecord = await restartApi.remote.runGet(request), restartOldReplay = await drain(restartApi.remote.submitTurn(request));
    assert.deepEqual(restartOldRecord, originalRecord); assert.deepEqual(restartOldReplay, oldReplay);
    const restartModelCallsBeforeNew = restartRequests.length, next = input(root, "new-run");
    const newEvents = await drain(restartApi.remote.submitTurn(next));
    const newRecord = await restartApi.remote.runGet(next), newSaved = await restartApi.remote.runEvents(next);
    const newReplay = await drain(restartApi.remote.submitTurn(next)), final = await readTranscript(path);
    const oldRecordAfterNew = await restartApi.remote.runGet(request), oldReplayAfterNew = await drain(restartApi.remote.submitTurn(request));
    const report = { kind, path, originalRequests, titleCalls, titleSignalAborted, before, originalRecord, originalSaved,
      afterDeleteBody, afterDeleteList, afterDeleteHistory, afterReleaseBody, afterReleaseList, afterReleaseHistory, oldMemory, late,
      oldRecordAfter, oldReplay, restartList, restartHistory, restartOldRecord, restartOldReplay, restartModelCallsBeforeNew,
      restartRequests, restartTitleCalls, newRecord, newSaved, newReplay, newEvents, final, oldRecordAfterNew, oldReplayAfterNew, allSidecars: observed,
      sidecarsGone: observed.every(row => { try { process.kill(row.pid, 0); return false; } catch (error) { if (error.code === "ESRCH") return true; throw error; } }) };
    await save(join(root, "report.json"), report); check(report);
    return { kind, deletedDiskStaysAbsent: true, lateMemoryEntries: late.length, restartNewRun: newRecord.state };
  } finally {
    gate.resolve(null); releaseSave.resolve(); await api?.close(); await restartApi?.close(); await local?.dispose(); await restart?.dispose();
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
    for (const row of report.allSidecars) {
      let alive = false; try { process.kill(row.pid, 0); alive = true; } catch (error) { assert.equal(error.code, "ESRCH"); }
      assert.equal(alive, false);
    }
  }
  const rows = (await readFile(join(base, "issues.md"), "utf8")).split("\n").filter(line => /^\| A-[A-Z0-9-]+ \|/.test(line));
  assert.equal(rows.length, 26); assert.equal(rows.filter(line => line.includes("reproduced-open")).length, 17); assert.equal(rows.filter(line => line.includes("conditional-contract-gap")).length, 9);
  return { pass: true, cases: 2, ledger: "26/17/9", sourceTestsStatus: "unchanged" };
}
if (process.argv[2] === "--verify") console.log(JSON.stringify(await verify(resolve(process.argv[3]))));
else {
  const dir = join(base, "artifacts/title-application-delete"); await mkdir(dir, { recursive: true });
  const root = await mkdtemp(join(dir, "run-"));
  await save(join(root, "provenance.json"), { node: process.version, sourceStatus: sourceStatus(), head: execFileSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" }).trim() });
  const timer = setTimeout(() => { console.error("audit watchdog"); process.exit(2); }, 60000); timer.unref();
  try {
    const summary = []; for (const kind of ["provider-pending", "save-entry"]) summary.push(await runCase(join(root, kind), kind));
    await save(join(root, "verification.json"), await verify(root)); console.log(JSON.stringify({ root, summary, pass: true }));
  } catch (error) { await save(join(root, "failure.json"), { message: error.message, stack: error.stack }); throw error; }
  finally { clearTimeout(timer); }
}
