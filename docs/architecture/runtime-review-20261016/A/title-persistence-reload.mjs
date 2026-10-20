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
const sessionId = "web:title-persistence-reload";
const config = "schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test\n      models:\n        test: {}\n";
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
const save = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + "\n");
const load = async path => JSON.parse(await readFile(path, "utf8"));
const tick = () => new Promise(done => setImmediate(done));
const sourceStatus = () => execFileSync("git", ["status", "--short", "--", "src", "tests"], { cwd: repo, encoding: "utf8" });
const drain = async stream => { const out = []; for await (const event of stream) out.push(event); return out; };
function sidecars() {
  return execFileSync("ps", ["-axo", "pid=,ppid=,command="], { encoding: "utf8" }).trim().split("\n")
    .map(line => /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line))
    .filter(row => Number(row[2]) === process.pid && row[3].includes("pilotdeck-agent-loop-sidecar.ts"))
    .map(row => ({ pid: Number(row[1]), argv: row[3] }));
}
function gone(pid) { try { process.kill(pid, 0); return false; } catch (error) { if (error.code === "ESRCH") return true; throw error; } }
async function endpoint(local) {
  const server = await startGatewayServer({ gateway: local.gateway, host: "127.0.0.1", port: 0, token: "audit-title-persist" });
  const client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "sdk" }); await client.connect();
  return { remote: new RemoteGateway(client), async close() { client.close(); await server.close(); } };
}
const input = (root, runId) => ({ sessionKey: sessionId, projectKey: root, channelKey: "test", runId, message: `${runId} user input`, timeoutMs: 15000 });
async function coldRestore(root) {
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
  try { const read = await storage.restore(); return { entries: read.entries, diagnostics: read.diagnostics }; }
  catch (error) { return { error: { name: error.name, code: error.code, message: error.message } }; }
  finally { await storage.dispose(); }
}
function check(report) {
  assert.equal(report.before.entries.length, 16); assert.equal(report.physicalGate.entries.length, 17);
  assert.deepEqual(report.physicalGate.entries.slice(0, 16), report.before.entries);
  assert.equal(report.physicalGate.entries.at(-1).metadata.aiTitle, "persisted old title");
  assert.equal(report.oldCursorAtGate.sequence, 16); assert.equal(report.oldRecord.state, "completed");
  assert.equal(report.newRecord.state, "completed"); assert.equal(report.requests.length, 2);
  assert.equal(report.requests[1].tools.length, report.requests[0].tools.length);
  assert.equal(report.oldSignalAborted, false); assert.deepEqual(report.providerDisposals, [1]);
  assert.equal(report.providerFactories, 2); assert.deepEqual(report.oldRecordAfter, report.oldRecord);
  assert.equal(report.reloadResult.reloaded, true); assert.equal(report.final.diagnostics.length, 0);
  assert.deepEqual(report.newMemory.entries, report.final.entries);
  assert.equal(JSON.stringify(report.requests[1]).includes("old-run user input"), true);
  assert.deepEqual(report.oldReplay, report.oldSaved.events.map(item => item.event));
  assert.deepEqual(report.newReplay, report.newSaved.events.map(item => item.event));
  assert.equal(report.newEvents.some(event => event.type === "turn_completed" && event.finishReason === "completed"), true);
  assert.deepEqual(report.final.entries.slice(0, 17), report.physicalGate.entries);
  assert.equal(report.final.entries.filter(entry => entry.type === "turn_result" && entry.result.type === "success").length, 2);
  assert.equal(report.cursorHandoff.before.sequence, 17);
  assert.equal(report.oldMemory.entries.length, 17); assert.equal(report.allSidecars.length, 2); assert.equal(report.sidecarsGone, true);
  if (report.kind === "ack-before-reload") {
    assert.equal(report.cursorHandoff.supplied.sequence, 17); assert.equal(report.cursorHandoff.after.sequence, 17);
    assert.equal(report.final.entries.filter(entry => entry.sequence === 17).length, 1);
    assert.deepEqual(report.cold.entries, report.final.entries); assert.equal(report.cold.diagnostics.length, 0);
  } else {
    assert.equal(report.cursorHandoff.supplied.sequence, 16); assert.equal(report.cursorHandoff.after.sequence, 16);
    const duplicates = report.final.entries.filter(entry => entry.sequence === 17);
    assert.equal(duplicates.length, 2); assert.deepEqual(duplicates.map(entry => entry.type), ["session_metadata", "turn_started"]);
    assert.notEqual(duplicates[0].entryId, duplicates[1].entryId);
    assert.equal(duplicates[0].parentEntryId, duplicates[1].parentEntryId);
    assert.equal(report.cold.error.code, "sequence_not_increasing");
    assert.equal(report.restart.record.state, "failed"); assert.equal(report.restart.modelCalls, 0);
    assert.equal(report.restart.events.some(event => event.type === "error" && event.code === "gateway_submit_failed"
      && event.message.includes("received 17 after 17")), true);
    assert.deepEqual(report.restart.oldRecord, report.oldRecord); assert.deepEqual(report.restart.newRecord, report.newRecord);
    assert.deepEqual(report.restart.oldReplay, report.oldReplay); assert.deepEqual(report.restart.newReplay, report.newReplay);
    assert.deepEqual(report.restart.native.entries, report.final.entries);
  }
}
async function runCase(root, kind) {
  await mkdir(root, { recursive: true }); await writeFile(join(root, "pilotdeck.yaml"), config);
  const titleGate = deferred(), physicalWritten = deferred(), releaseAck = deferred(), titleDone = deferred(), cursorRestored = deferred();
  const storages = [], requests = [], observed = [], providerDisposals = [], titleCalls = [];
  let oldStorage, cursorHandoff, providerFactories = 0, oldSignal, api, pending, restarted, restartApi;
  const adapter = { getProjectChatDir: input => getPilotProjectChatDir(input.projectRoot, input.pilotHome), createSessionStorage(input) {
    const storage = createAgentProjectSessionStorage(input); storages.push(storage);
    const append = storage.persistence.append.bind(storage.persistence);
    storage.persistence.append = async entry => {
      await append(entry);
      if (entry.metadata?.aiTitle === "persisted old title") { physicalWritten.resolve(); await releaseAck.promise; }
    };
    const record = storage.transcript.recordSessionMetadata.bind(storage.transcript);
    storage.transcript.recordSessionMetadata = async (...args) => {
      try { return await record(...args); } finally { if (args[2].aiTitle === "persisted old title") titleDone.resolve(); }
    };
    const restoreState = storage.events.restoreState.bind(storage.events);
    storage.events.restoreState = state => {
      const before = storage.events.snapshotState(); restoreState(state);
      cursorHandoff = { before, supplied: state, after: storage.events.snapshotState() }; cursorRestored.resolve();
    };
    return storage;
  } };
  const model = { async *stream(request) { requests.push(structuredClone(request)); observed.push(...sidecars());
    yield { type: "text_delta", text: "persistence reload answer" }; yield { type: "message_end", finishReason: "stop" };
  }, async complete() { throw new Error("Unexpected auxiliary model call"); },
  getCapabilities: () => DEFAULT_MODEL_CAPABILITIES, getMultimodal: () => ({ input: ["text"] }),
  getProviderProtocol: () => "openai", getProviderBaseUrl: () => undefined };
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, fallbackProjectRoot: root,
    permissionMode: "bypassPermissions", nativeSessionStorage: adapter, __testModelFactory: () => model,
    sessionTitleProviderFactory: () => { const generation = ++providerFactories; return { providerId: "audit-title-persist", async generate(input) {
      titleCalls.push({ generation, turnId: input.turnId });
      if (input.turnId === "old-run") { oldSignal = input.signal; return await titleGate.promise; } return null;
    }, async dispose() { providerDisposals.push(generation); } }; } });
  try {
    api = await endpoint(local); const original = input(root, "old-run"); await drain(api.remote.submitTurn(original));
    oldStorage = storages.find(storage => storage.events.snapshotState().sequence > 0); assert.ok(oldStorage);
    const path = oldStorage.transcriptPath, before = await readTranscript(path);
    const oldRecord = await api.remote.runGet(original), oldSaved = await api.remote.runEvents(original);
    titleGate.resolve("persisted old title"); await physicalWritten.promise;
    const physicalGate = await readTranscript(path), oldCursorAtGate = oldStorage.events.snapshotState();
    if (kind === "ack-before-reload") { releaseAck.resolve(); await titleDone.promise; for (let i = 0; i < 3; i++) await tick(); }
    const reloadResult = await api.remote.reloadExtensions({ projectKey: root, changedPaths: ["audit-persist-window"] });
    const next = input(root, "new-run"); pending = drain(api.remote.submitTurn(next));
    await cursorRestored.promise;
    releaseAck.resolve(); await titleDone.promise;
    const newEvents = await pending; pending = undefined;
    const final = await readTranscript(path), oldMemory = await oldStorage.events.read();
    const newStorage = storages.find(storage => storage !== oldStorage && storage.events.snapshotState().sequence > 0); assert.ok(newStorage);
    const newMemory = await newStorage.events.read(), newRecord = await api.remote.runGet(next), newSaved = await api.remote.runEvents(next);
    const oldRecordAfter = await api.remote.runGet(original), oldReplay = await drain(api.remote.submitTurn(original));
    const newReplay = await drain(api.remote.submitTurn(next)), history = await api.remote.readSessionMessages({ sessionKey: sessionId, projectKey: root });
    const report = { kind, path, before, physicalGate, oldCursorAtGate, cursorHandoff, oldRecord, oldSaved,
      reloadResult, newEvents, final, oldMemory, newMemory, newRecord, newSaved, oldRecordAfter, oldReplay, newReplay, history,
      requests, titleCalls, providerFactories, providerDisposals: [...providerDisposals], oldSignalAborted: oldSignal.aborted,
      allSidecars: observed, sidecarsGone: observed.every(row => gone(row.pid)), cold: await coldRestore(root) };
    if (kind === "ack-during-reload") {
      await api.close(); api = undefined; await local.dispose();
      const requestsBefore = requests.length;
      restarted = createLocalGateway({ projectRoot: root, pilotHome: root, fallbackProjectRoot: root,
        permissionMode: "bypassPermissions", __testModelFactory: () => model,
        sessionTitleProviderFactory: () => ({ providerId: "restart-no-title", async generate() { return null; } }) });
      restartApi = await endpoint(restarted);
      const restartOldRecord = await restartApi.remote.runGet(original), restartNewRecord = await restartApi.remote.runGet(next);
      const restartOldReplay = await drain(restartApi.remote.submitTurn(original)), restartNewReplay = await drain(restartApi.remote.submitTurn(next));
      const third = input(root, "continued-run"), events = await drain(restartApi.remote.submitTurn(third));
      report.restart = { oldRecord: restartOldRecord, newRecord: restartNewRecord, oldReplay: restartOldReplay, newReplay: restartNewReplay,
        events, record: await restartApi.remote.runGet(third), modelCalls: requests.length - requestsBefore, native: await readTranscript(path) };
    }
    await save(join(root, "report.json"), report); check(report);
    return { kind, newRun: newRecord.state, coldError: report.cold.error?.code ?? null, cursor: cursorHandoff };
  } finally {
    titleGate.resolve(null); releaseAck.resolve(); await pending?.catch(() => undefined); await api?.close(); await restartApi?.close(); await local.dispose(); await restarted?.dispose();
    for (const storage of storages) await storage.dispose();
  }
}
async function verify(root) {
  assert.equal(sourceStatus(), (await load(join(root, "provenance.json"))).sourceStatus);
  for (const kind of ["ack-before-reload", "ack-during-reload"]) {
    const report = await load(join(root, kind, "report.json")); check(report);
    assert.deepEqual((await readTranscript(report.path)).entries, report.final.entries);
    assert.deepEqual(await coldRestore(join(root, kind)), report.cold);
    for (const row of report.allSidecars) assert.equal(gone(row.pid), true);
  }
  const rows = (await readFile(join(base, "issues.md"), "utf8")).split("\n").filter(line => /^\| A-[A-Z0-9-]+ \|/.test(line));
  assert.equal(rows.length, 26); assert.equal(rows.filter(line => line.includes("reproduced-open")).length, 17); assert.equal(rows.filter(line => line.includes("conditional-contract-gap")).length, 9);
  return { pass: true, cases: 2, ledger: "26/17/9", sourceTestsStatus: "unchanged" };
}
if (process.argv[2] === "--verify") console.log(JSON.stringify(await verify(resolve(process.argv[3]))));
else {
  const dir = join(base, "artifacts/title-persistence-reload"); await mkdir(dir, { recursive: true }); const root = await mkdtemp(join(dir, "run-"));
  await save(join(root, "provenance.json"), { node: process.version, sourceStatus: sourceStatus(), head: execFileSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" }).trim() });
  const timer = setTimeout(() => { console.error("audit watchdog"); process.exit(2); }, 60000); timer.unref();
  try { const summary = []; for (const kind of ["ack-before-reload", "ack-during-reload"]) summary.push(await runCase(join(root, kind), kind));
    await save(join(root, "verification.json"), await verify(root)); console.log(JSON.stringify({ root, summary, pass: true }));
  } catch (error) { await save(join(root, "failure.json"), { message: error.message, stack: error.stack }); throw error; }
  finally { clearTimeout(timer); }
}
