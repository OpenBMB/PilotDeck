import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createAgentSessionWithStorage } from "../../../../src/agent/session/createAgentSession.ts";
import { resumeAgentSession } from "../../../../src/session/resume/resumeAgentSession.ts";
import { createAgentProjectSessionStorage } from "../../../../src/session/storage/ProjectSessionStorage.ts";

const repo = fileURLToPath(new URL("../../../../", import.meta.url));
const self = fileURLToPath(import.meta.url);
const sessionId = "web:queue-process-recovery", peerId = "web:queue-process-peer";
const phases = ["enqueue-before-ack", "enqueue-ack-before-start", "started-before-ack", "discard-before-ack"];
const load = async path => JSON.parse(await readFile(path, "utf8"));
const save = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + "\n");
const queued = { itemId: "original-item", turnId: "original-turn", input: { type: "text", text: "original queued input" }, submitOptions: {} };
const turnIds = entries => entries.filter(entry => entry.type === "turn_result").map(entry => entry.turnId);
const storageFor = (root, id = sessionId) => createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: id });

function options(root, storage, executions) {
  return { sessionId, storage, transcript: storage.transcript,
    config: { provider: "test", model: "test", cwd: root, isSubagent: true, permissionMode: "default",
      permissionContext: { mode: "default", cwd: root, additionalWorkingDirectories: [], canPrompt: false,
        bypassAvailable: false, rules: { allow: [], deny: [], ask: [] } } },
    dependencies: { router: {}, tools: { registry: { list: () => [] } } },
    __agentLoopFactory: () => ({ snapshotFileState: () => ({}), async *run(input) {
      const turnId = input.turn.turnId;
      executions.push({ turnId, messages: structuredClone(input.turn.messages) });
      const result = { type: "success", sessionId, turnId, stopReason: "completed", usage: {}, permissionDenials: [], turns: 1,
        startedAt: "2026-10-18T00:00:00.000Z", completedAt: "2026-10-18T00:00:01.000Z" };
      yield { type: "turn_completed", sessionId, turnId, result };
      return { result, messages: input.turn.messages };
    } }) };
}

async function owner(root, phase) {
  const keepAlive = setInterval(() => {}, 1000);
  const peer = storageFor(root, peerId);
  await peer.transcript.recordSessionMetadata(peerId, "peer-seed", { title: "peer queue sentinel" });
  await save(join(root, "peer.json"), { path: peer.transcriptPath, body: await readFile(peer.transcriptPath, "utf8") });
  await peer.dispose();
  const storage = storageFor(root), executions = [];
  const { handle, session } = createAgentSessionWithStorage(options(root, storage, executions));
  let admissionAcknowledged = false;
  const gate = async stage => {
    assert.deepEqual(executions, []);
    await save(join(root, "owner.ready.json"), { pid: process.pid, phase, stage, admissionAcknowledged,
      pending: handle.pendingTurns(), executions, path: storage.transcriptPath,
      body: await readFile(storage.transcriptPath, "utf8") });
    await new Promise(() => {});
  };
  const original = storage.transcript.recordSessionEvent.bind(storage.transcript);
  let startReached;
  const startEntered = new Promise(resolve => { startReached = resolve; });
  storage.transcript.recordSessionEvent = async (...args) => {
    const event = args[2];
    if (phase === "enqueue-ack-before-start" && event.type === "turn_started") {
      startReached();
      await new Promise(() => {});
    }
    await original(...args);
    if ((phase === "enqueue-before-ack" && event.type === "agent_turn_enqueued") ||
        (phase === "started-before-ack" && event.type === "turn_started") ||
        (phase === "discard-before-ack" && event.type === "agent_turn_discarded")) await gate(event.type);
  };
  if (phase === "discard-before-ack") {
    // Seed via the production session API without waking the handle's pump.
    await session.enqueueTurn(queued);
    await handle.discardQueuedTurn(queued.itemId);
  } else {
    await handle.followup(queued.input, { itemId: queued.itemId, turnId: queued.turnId });
    admissionAcknowledged = true;
    if (phase === "enqueue-ack-before-start") {
      await startEntered;
      await gate("before-turn-started");
    }
    if (phase === "started-before-ack") await new Promise(() => {});
  }
  clearInterval(keepAlive);
  throw new Error(`Owner escaped ${phase} gate`);
}

async function recover(root, phase) {
  const ready = await load(join(root, "owner.ready.json"));
  assert.throws(() => process.kill(ready.pid, 0), error => error.code === "ESRCH");
  const storage = storageFor(root), executions = [];
  const before = await storage.restore();
  assert.deepEqual(before.diagnostics, []);
  assert.deepEqual(before.entries.map(entry => entry.type), ["agent_turn_enqueued",
    ...(phase === "started-before-ack" ? ["turn_started"] : phase === "discard-before-ack" ? ["agent_turn_discarded"] : [])]);
  assert.equal(await readFile(storage.transcriptPath, "utf8"), ready.body);
  const resumed = await resumeAgentSession(options(root, storage, executions));
  assert.deepEqual(resumed.diagnostics, []);
  const pendingExpected = phase.startsWith("enqueue-") ? [queued] : [];
  assert.deepEqual(resumed.handle.pendingTurns(), pendingExpected);
  let idleSettled = false;
  const idle = resumed.handle.whenIdle().then(() => { idleSettled = true; });
  for (let i = 0; i < 3; i++) await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(executions, []);
  assert.equal(idleSettled, pendingExpected.length === 0);
  assert.equal(await readFile(storage.transcriptPath, "utf8"), ready.body);
  let directSubmitError;
  if (pendingExpected.length) {
    await assert.rejects(async () => {
      for await (const event of resumed.handle.submit({ type: "text", text: "blocked direct submit" })) void event;
    }, error => { directSubmitError = error.message; return /active turn/.test(error.message); });
  }
  await assert.rejects(resumed.session.enqueueTurn(queued), /already been used/);
  const dormant = { pending: resumed.handle.pendingTurns(), inFlight: resumed.handle.inFlight,
    executions: structuredClone(executions), idleSettled, unchangedBytes: true, eventLoopSentinels: 3, directSubmitError };
  await resumed.handle.followup({ type: "text", text: "wake queued input" }, { itemId: "wake-item", turnId: "wake-turn" });
  let timeout;
  try {
    await Promise.race([resumed.handle.whenIdle(), new Promise((_, reject) => {
      timeout = setTimeout(() => reject(new Error("Queue did not drain")), 5000);
    })]);
  } finally { clearTimeout(timeout); }
  await idle;
  const expectedExecutions = pendingExpected.length ? [queued.turnId, "wake-turn"] : ["wake-turn"];
  assert.deepEqual(executions.map(item => item.turnId), expectedExecutions);
  for (const execution of executions) {
    assert.equal(execution.messages.some(message => message.role === "user" && message.content.some(block =>
      block.type === "text" && block.text === (execution.turnId === queued.turnId ? queued.input.text : "wake queued input"))), true);
  }
  assert.deepEqual(resumed.handle.pendingTurns(), []);
  const after = await storage.restore();
  assert.deepEqual(after.diagnostics, []);
  assert.deepEqual(turnIds(after.entries), expectedExecutions);
  assert.equal(after.entries.filter(entry => entry.type === "turn_started" && entry.turnId === queued.turnId).length,
    phase === "discard-before-ack" ? 0 : 1);
  assert.equal(after.entries.filter(entry => entry.type === "accepted_input" && entry.turnId === queued.turnId).length,
    pendingExpected.length ? 1 : 0);
  if (phase === "started-before-ack") {
    assert.equal(before.entries.some(entry => entry.type === "turn_started" && entry.inboxItemId === queued.itemId), true);
    assert.equal(after.entries.some(entry => entry.type === "turn_result" && entry.turnId === queued.turnId), false);
  }
  const bodyAfter = await readFile(storage.transcriptPath, "utf8");
  await resumed.handle.dispose("audit_recovery_done");
  await resumed.session.dispose();
  const reopenedStorage = storageFor(root), reopenExecutions = [];
  const reopened = await resumeAgentSession(options(root, reopenedStorage, reopenExecutions));
  assert.deepEqual(reopened.diagnostics, []);
  assert.deepEqual(reopened.handle.pendingTurns(), []);
  await reopened.handle.whenIdle();
  assert.deepEqual(reopenExecutions, []);
  assert.equal(await readFile(reopenedStorage.transcriptPath, "utf8"), bodyAfter);
  await reopened.handle.dispose("audit_second_reopen_done");
  await reopened.session.dispose();
  const peerSeed = await load(join(root, "peer.json")), peer = storageFor(root, peerId);
  assert.equal(peer.transcriptPath, peerSeed.path);
  assert.equal(await readFile(peer.transcriptPath, "utf8"), peerSeed.body);
  const peerRead = await peer.restore();
  assert.deepEqual(peerRead.diagnostics, []);
  assert.equal(peerRead.entries.length, 1);
  await peer.dispose();
  const result = { phase, ownerPid: ready.pid, recoveryPid: process.pid, admissionAcknowledged: ready.admissionAcknowledged,
    dormant, executions: executions.map(item => item.turnId), resultTurns: turnIds(after.entries),
    originalClaimUnresolved: phase === "started-before-ack", secondReopenNoReplay: true, peerBytesUnchanged: true };
  await save(join(root, "report.json"), { result, before, after, executions, ready });
  console.log(JSON.stringify(result));
}

async function main() {
  const artifacts = fileURLToPath(new URL("./artifacts/queue-process-recovery/", import.meta.url));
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
    item.watchdog = setTimeout(() => { item.timedOut = true; try { process.kill(-item.pid, "SIGKILL"); } catch {} }, 30000);
    item.closed.then(() => clearTimeout(item.watchdog));
    workers.push(item);
    return item;
  };
  let failure;
  try {
    await save(join(root, "provenance.json"), { node: process.version, platform: process.platform,
      head: execFileSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" }).trim(),
      sourceStatus: execFileSync("git", ["status", "--short", "--", "src", "tests"], { cwd: repo, encoding: "utf8" }),
      limits: "Real SIGKILL after production native writer returns at audit gates; real session/handle/resume with synthetic loop. No fsync, power-loss, Gateway, sidecar, provider or exactly-once result claim." });
    for (const phase of phases) {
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
      // Read the complete marker before killing its writer.
      await load(join(caseRoot, "owner.ready.json"));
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
