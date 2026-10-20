import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { appendFile, mkdir, mkdtemp, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createAgentProjectSessionStorage } from "../../../../src/session/storage/ProjectSessionStorage.ts";
import { readTranscript } from "../../../../src/session/transcript/TranscriptReader.ts";
import { createLocalGateway } from "../../../../src/cli/createLocalGateway.ts";
import { DEFAULT_MODEL_CAPABILITIES } from "../../../../src/model/protocol/capabilities.ts";
import { startGatewayServer } from "../../../../src/gateway/server/GatewayServer.ts";
import { GatewayWsClient } from "../../../../src/gateway/client/GatewayWsClient.ts";
import { RemoteGateway } from "../../../../src/gateway/client/RemoteGateway.ts";

const repo = fileURLToPath(new URL("../../../../", import.meta.url));
const self = fileURLToPath(import.meta.url);
const sessionId = "web:jsonl-tail-process";
const peerId = "web:jsonl-tail-independent-peer";
const save = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + "\n");
const load = async path => JSON.parse(await readFile(path, "utf8"));
const config = "schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: test\n      models:\n        test: {}\n";

async function seed(projectRoot, targetId = sessionId) {
  await mkdir(projectRoot, { recursive: true });
  await writeFile(join(projectRoot, "pilotdeck.yaml"), config);
  const storage = createAgentProjectSessionStorage({ projectRoot, pilotHome: projectRoot, sessionId: targetId });
  try {
    await storage.transcript.recordSessionEvent(targetId, "seed-turn", { type: "turn_started" });
    await storage.transcript.recordAcceptedInput(targetId, "seed-turn", [
      { role: "user", content: [{ type: "text", text: targetId === sessionId ? "seed prompt survives partial tail" : "independent peer prompt remains isolated" }] },
    ]);
    await storage.transcript.recordDurableMessage(targetId, "seed-turn", {
      role: "assistant", content: [{ type: "text", text: "seed completed reply" }],
    });
    await storage.transcript.recordTurnResult(targetId, "seed-turn", {
      type: "success", sessionId: targetId, turnId: "seed-turn", stopReason: "completed", usage: {},
      permissionDenials: [], turns: 1, startedAt: "2026-10-18T00:00:00.000Z", completedAt: "2026-10-18T00:00:01.000Z",
    });
    await storage.flush();
    return storage.transcriptPath;
  } finally { await storage.dispose(); }
}

async function owner(root, phase) {
  const projectRoot = join(root, "project"), path = await seed(projectRoot);
  const peerPath = await seed(projectRoot, peerId), peerBody = await readFile(peerPath, "utf8");
  await save(join(root, "peer-seed.json"), { peerPath, peerBody });
  const storage = createAgentProjectSessionStorage({ projectRoot, pilotHome: projectRoot, sessionId });
  const restored = await storage.restore(), beforeBody = await readFile(path, "utf8");
  await save(join(root, "seed.json"), { path, beforeBody, restored });
  const delegate = storage.persistence.append.bind(storage.persistence);
  let intercepted = false;
  // Deliberately split a provider write at a known byte boundary, then let the parent kill this process.
  storage.persistence.append = async entry => {
    if (entry.type !== "session_metadata" || entry.metadata.title !== "child-tail-title") return delegate(entry);
    intercepted = true;
    const serialized = JSON.stringify(entry);
    const bytes = phase === "partial-json" ? serialized.slice(0, Math.floor(serialized.length / 2)) : serialized;
    await appendFile(path, bytes, "utf8");
    const keepAlive = setInterval(() => {}, 1000);
    await save(join(root, "owner.ready.json"), { pid: process.pid, phase, path, entry, bytes,
      interruptedAt: phase === "partial-json" ? "partial JSON without newline" : "complete JSON without newline" });
    try { await new Promise(() => {}); } finally { clearInterval(keepAlive); }
  };
  await storage.transcript.recordSessionMetadata(sessionId, "tail-metadata", { title: "child-tail-title" });
  throw new Error(`Expected persistence gate; intercepted=${intercepted}`);
}

async function recover(root, phase) {
  const projectRoot = join(root, "project"), ready = await load(join(root, "owner.ready.json"));
  assert.throws(() => process.kill(ready.pid, 0), error => error.code === "ESRCH");
  const partial = phase === "partial-json";
  const rawBeforeBody = await readFile(ready.path, "utf8"), rawBefore = await readTranscript(ready.path);
  assert.equal(rawBeforeBody.endsWith("\n"), false);
  assert.equal(rawBefore.entries.some(entry => entry.entryId === ready.entry.entryId), !partial);
  assert.deepEqual(rawBefore.diagnostics.map(item => item.code), partial ? ["transcript_line_invalid"] : []);
  const readStorage = createAgentProjectSessionStorage({ projectRoot, pilotHome: projectRoot, sessionId });
  let restored;
  try { restored = await readStorage.restore(); } finally { await readStorage.dispose(); }
  assert.deepEqual(restored, rawBefore);
  const requests = [];
  const model = {
    async *stream(request) {
      requests.push(structuredClone(request));
      assert.equal(requests.length, 1);
      yield { type: "request_started", provider: "test", model: "test" };
      yield { type: "message_start", role: "assistant" };
      yield { type: "text_delta", text: "continued after process tail" };
      yield { type: "message_end", finishReason: "stop" };
    },
    async complete() { return { role: "assistant", content: [{ type: "text", text: '{"title":"Tail recovery"}' }], finishReason: "stop" }; },
    getCapabilities: () => DEFAULT_MODEL_CAPABILITIES, getMultimodal: () => ({ input: ["text"] }),
    getProviderProtocol: () => "openai", getProviderBaseUrl: () => undefined,
  };
  const local = createLocalGateway({ projectRoot, pilotHome: projectRoot, fallbackProjectRoot: projectRoot,
    __testModelFactory: () => model });
  let server, client;
  try {
    server = await startGatewayServer({ gateway: local.gateway, host: "127.0.0.1", port: 0, token: "audit-tail-process" });
    client = new GatewayWsClient({ url: server.wsUrl, token: server.token, clientName: "sdk" });
    await client.connect();
    const remote = new RemoteGateway(client), input = { sessionKey: sessionId, projectKey: projectRoot,
      channelKey: "test", runId: "continued-tail-run", message: "continue after killed tail", timeoutMs: 25000 };
    const historyBefore = await remote.readSessionMessages(input);
    assert.ok(historyBefore.messages.some(message => message.text === "seed prompt survives partial tail"));
    const peerSeed = await load(join(root, "peer-seed.json"));
    const peerInput = { projectKey: projectRoot, sessionKey: peerId };
    const peerHistoryBefore = await remote.readSessionMessages(peerInput);
    assert.ok(peerHistoryBefore.messages.some(message => message.text === "independent peer prompt remains isolated"));
    assert.equal(peerHistoryBefore.messages.some(message => message.text === "seed prompt survives partial tail"), false);
    await remote.exportSessionTranscript(peerInput);
    const exportOutcome = async () => {
      try { await remote.exportSessionTranscript(input); return { state: "exported" }; }
      catch (error) { return { state: "rejected", code: error.code, message: error.message }; }
    };
    const exportBefore = await exportOutcome();
    assert.equal(exportBefore.state, partial ? "rejected" : "exported");
    if (partial) assert.equal(exportBefore.code, "SESSION_TRANSCRIPT_INVALID");
    const events = [];
    for await (const event of remote.submitTurn(input)) events.push(event);
    assert.equal(requests.length, 1);
    assert.ok(JSON.stringify(requests[0].messages).includes("seed prompt survives partial tail"));
    assert.equal(JSON.stringify(requests[0].messages).includes("independent peer prompt remains isolated"), false);
    assert.ok(events.some(event => event.type === "turn_completed" && event.finishReason === "completed"));
    assert.equal(events.some(event => event.type === "error"), false);
    const replay = [];
    for await (const event of remote.submitTurn(input)) replay.push(event);
    const savedEvents = await remote.runEvents(input), record = await remote.runGet(input);
    assert.deepEqual(replay, savedEvents.events.map(item => item.event));
    assert.equal(record.state, "completed");
    assert.equal(requests.length, 1);
    const historyAfter = await remote.readSessionMessages(input), exportAfter = await exportOutcome();
    const peerHistoryAfter = await remote.readSessionMessages(peerInput);
    assert.deepEqual(peerHistoryAfter.messages, peerHistoryBefore.messages);
    await remote.exportSessionTranscript(peerInput);
    assert.equal(await readFile(peerSeed.peerPath, "utf8"), peerSeed.peerBody);
    assert.deepEqual((await readTranscript(peerSeed.peerPath)).diagnostics, []);
    assert.ok(historyAfter.messages.some(message => message.text === "continued after process tail"));
    assert.equal(exportAfter.state, partial ? "rejected" : "exported");
    if (partial) assert.equal(exportAfter.code, "SESSION_TRANSCRIPT_INVALID");
    const rawAfterBody = await readFile(ready.path, "utf8"), rawAfter = await readTranscript(ready.path);
    assert.equal(rawAfterBody.startsWith(rawBeforeBody + "\n"), true);
    assert.equal(rawAfterBody.endsWith("\n"), true);
    assert.deepEqual(rawAfter.diagnostics.map(item => item.code), partial ? ["transcript_line_invalid"] : []);
    const firstNew = rawAfter.entries.find(entry => entry.turnId === input.runId);
    assert.ok(firstNew);
    assert.equal(firstNew.sequence, rawBefore.entries.at(-1).sequence + 1);
    assert.equal(rawAfter.entries.filter(entry => entry.type === "turn_result" && entry.turnId === input.runId).length, 1);
    const fresh = createAgentProjectSessionStorage({ projectRoot, pilotHome: projectRoot, sessionId });
    let freshResult;
    try { freshResult = await fresh.restore(); } finally { await fresh.dispose(); }
    assert.deepEqual(freshResult.entries, rawAfter.entries);
    assert.deepEqual(freshResult.diagnostics, rawAfter.diagnostics);
    const result = { phase, ownerPid: ready.pid, observerPid: process.pid, modelCalls: requests.length,
      diagnosticsBefore: rawBefore.diagnostics.map(item => item.code), diagnosticsAfter: rawAfter.diagnostics.map(item => item.code),
      childEntryRecovered: rawBefore.entries.some(entry => entry.entryId === ready.entry.entryId),
      sequencesBefore: rawBefore.entries.map(entry => entry.sequence), firstContinuedSequence: firstNew.sequence,
      exportBefore, exportAfter, registryState: record.state, completed: true, debrisPreservedAndSeparated: true,
      peerHistoryAndBytesUnchanged: true, peerExportSucceeded: true, peerAbsentFromModelRequest: true };
    await save(join(root, "report.json"), { result, rawBefore, rawAfter, rawBeforeBody, rawAfterBody, restored,
      freshResult, requests, events, replay, savedEvents, record, historyBefore, historyAfter, peerHistoryBefore, peerHistoryAfter });
    console.log(JSON.stringify(result));
  } finally {
    client?.close();
    await server?.close();
    await local.dispose();
  }
}

async function main() {
  const artifacts = fileURLToPath(new URL("./artifacts/jsonl-tail-process-gateway/", import.meta.url));
  await mkdir(artifacts, { recursive: true });
  const root = await mkdtemp(join(artifacts, "run-")), workers = [], results = [];
  const launch = (role, caseRoot, phase) => {
    const argv = ["--import", "tsx", self, "--worker", role, caseRoot, phase];
    const child = spawn(process.execPath, argv, { cwd: repo, env: process.env, detached: true, stdio: ["ignore", "pipe", "pipe"] });
    const item = { role, phase, pid: child.pid, argv, child, terminal: false, stdout: "", stderr: "" };
    item.closed = new Promise(resolve => {
      child.once("error", error => { item.error = error.message; });
      child.once("close", (code, signal) => { item.terminal = true; item.exit = { code, signal }; resolve(item.exit); });
    });
    child.stdout.on("data", bytes => { item.stdout += String(bytes); });
    child.stderr.on("data", bytes => { item.stderr += String(bytes); });
    item.watchdog = setTimeout(() => { item.timedOut = true; try { process.kill(-item.pid, "SIGKILL"); } catch {} }, 35000);
    item.closed.then(() => clearTimeout(item.watchdog));
    workers.push(item);
    return item;
  };
  let failure;
  try {
    await save(join(root, "provenance.json"), { node: process.version, platform: process.platform,
      head: execFileSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" }).trim(),
      sourceStatus: execFileSync("git", ["status", "--short", "--", "src", "tests"], { cwd: repo, encoding: "utf8" }),
      limits: "Injected partial persistence bytes then real SIGKILL; production read/restore/tail separation/Gateway, deterministic model; no natural disk short write or power-loss claim." });
    for (const phase of ["partial-json", "complete-no-newline"]) {
      const caseRoot = join(root, phase);
      await mkdir(caseRoot);
      const child = launch("owner", caseRoot, phase);
      let ready = false;
      for (let attempt = 0; attempt < 1800; attempt++) {
        try { await stat(join(caseRoot, "owner.ready.json")); ready = true; break; }
        catch (error) { if (error.code !== "ENOENT") throw error; }
        assert.equal(child.terminal, false, child.stderr);
        await new Promise(resolve => setTimeout(resolve, 10));
      }
      assert.equal(ready, true);
      assert.equal(child.child.kill("SIGKILL"), true);
      assert.deepEqual(await child.closed, { code: null, signal: "SIGKILL" });
      const observer = launch("recover", caseRoot, phase);
      assert.deepEqual(await observer.closed, { code: 0, signal: null }, observer.stderr);
      results.push((await load(join(caseRoot, "report.json"))).result);
    }
    assert.equal(workers.every(item => !item.timedOut && !item.error), true);
    for (const item of workers) assert.throws(() => process.kill(-item.pid, 0), error => error.code === "ESRCH");
  } catch (error) { failure = error; }
  finally {
    for (const item of workers) if (!item.terminal) try { process.kill(-item.pid, "SIGKILL"); } catch {}
    await Promise.all(workers.map(item => item.closed));
    await save(join(root, "workers.json"), workers.map(({ child, closed, watchdog, ...item }) => item));
    await save(join(root, "result.json"), { status: failure ? "FAIL" : "PASS", results, error: failure?.stack });
    console.log(JSON.stringify({ artifactRoot: root, status: failure ? "FAIL" : "PASS", workers: workers.length,
      allTerminal: workers.every(item => item.terminal), results }));
  }
  if (failure) throw failure;
}

if (process.argv[2] === "--worker") {
  const [, , , role, root, phase] = process.argv;
  if (role === "owner") await owner(root, phase);
  else await recover(root, phase);
} else await main();
