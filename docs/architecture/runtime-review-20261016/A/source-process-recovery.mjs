import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createAgentProjectSessionStorage } from "../../../../src/session/storage/ProjectSessionStorage.ts";
import { readTranscript } from "../../../../src/session/transcript/TranscriptReader.ts";
import { readCompactSnapshot } from "../../../../src/session/transcript/CompactSnapshot.ts";
import { FileRunRegistry } from "../../../../src/gateway/run/RunRegistry.ts";

const repo = fileURLToPath(new URL("../../../../", import.meta.url));
const artifactRoot = fileURLToPath(new URL("./artifacts/source-process-recovery/", import.meta.url));
await mkdir(artifactRoot, { recursive: true });
const root = await mkdtemp(join(artifactRoot, "run-"));
const children = [];
const results = [];

function launch(label, worker, args, env = {}) {
  const argv = ["--import", "tsx", join(repo, worker), ...args];
  const child = spawn(process.execPath, argv, {
    cwd: repo, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"],
  });
  const item = { label, pid: child.pid, argv, child, stdout: "", stderr: "", terminal: false };
  item.closed = new Promise(resolve => {
    child.once("error", error => { item.error = error.message; });
    child.once("close", (code, signal) => {
      item.terminal = true;
      item.exit = { code, signal };
      resolve(item.exit);
    });
  });
  child.stdout.on("data", chunk => { item.stdout += String(chunk); });
  child.stderr.on("data", chunk => { item.stderr += String(chunk); });
  item.watchdog = setTimeout(() => { item.timedOut = true; child.kill("SIGKILL"); }, 25000);
  item.closed.then(() => clearTimeout(item.watchdog));
  children.push(item);
  return item;
}

async function waitForMarker(item, path) {
  for (let attempt = 0; attempt < 1600; attempt += 1) {
    try { await stat(path); return; } catch (error) { if (error.code !== "ENOENT") throw error; }
    assert.equal(item.terminal, false, `${item.label} exited before ready: ${item.stderr}`);
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  throw new Error(`${item.label} ready timeout: ${item.stderr}`);
}

async function expectSuccess(item) {
  assert.deepEqual(await item.closed, { code: 0, signal: null }, `${item.label}: ${item.stderr}`);
  assert.equal(item.timedOut, undefined, `${item.label} exceeded watchdog`);
}

const compactWorker = "tests/agent/session/native-compaction-process-recovery-worker.ts";
const continuation = { role: "user", content: [{ type: "text", text: "Continue after the child process restart." }] };
function seedHistory() {
  const messages = [
    "Original request must survive an uncommitted compaction.",
    "Original response must survive an uncommitted compaction.",
    "Earlier durable planning detail for native summary generation.",
    "Earlier durable planning response for native summary generation.",
  ];
  for (let index = 0; index < 6; index += 1) messages.push(`Durable history user turn ${index}.`, `Durable history assistant turn ${index}.`);
  return messages.map((text, index) => ({ role: index % 2 ? "assistant" : "user", content: [{ type: "text", text }] }));
}

async function compactionCases() {
  const projectRoot = join(root, "compaction");
  await mkdir(projectRoot);
  for (const [scenario, phase] of [["before", "before-commit"], ["failure", "summary-failure"],
    ["cancel", "summary-cancel"], ["after", "after-commit"]]) {
    const env = { PILOTDECK_COMPACTION_RECOVERY_SCENARIO: scenario };
    const worker = launch(`compact-${scenario}`, compactWorker, [phase, projectRoot], env);
    if (scenario === "before" || scenario === "after") {
      await waitForMarker(worker, join(projectRoot, `${scenario}.${phase}.ready.json`));
      assert.equal(worker.child.kill("SIGKILL"), true);
      assert.deepEqual(await worker.closed, { code: null, signal: "SIGKILL" });
    } else await expectSuccess(worker);
    const storage = createAgentProjectSessionStorage({ projectRoot, pilotHome: projectRoot,
      sessionId: `native-compaction-process-${scenario}` });
    let raw;
    try { raw = await readTranscript(storage.transcriptPath); } finally { await storage.dispose(); }
    assert.deepEqual(raw.diagnostics, []);
    const boundaries = raw.entries.filter(entry => entry.type === "control_boundary" &&
      entry.boundary.kind === "compact" && entry.boundary.subtype === "compact_boundary");
    assert.equal(boundaries.length, scenario === "after" ? 1 : 0);
    assert.equal(raw.entries.filter(entry => entry.type === "compaction_started").length, 1);
    let report;
    if (scenario === "failure" || scenario === "cancel") {
      report = JSON.parse(await readFile(join(projectRoot, `${scenario}.${phase}.report.json`), "utf8"));
      assert.equal(report.outcome, scenario === "failure" ? "failed" : "aborted");
      assert.equal(report.compactionFailures, 1);
      assert.equal(report.compactBoundaries, 0);
    }
    const recovery = launch(`recover-${scenario}`, compactWorker, ["recover", projectRoot], env);
    await expectSuccess(recovery);
    const recovered = JSON.parse(await readFile(join(projectRoot, `${scenario}.recover.report.json`), "utf8"));
    assert.deepEqual(recovered.diagnostics, []);
    assert.equal(recovered.compactBoundaries, scenario === "after" ? 1 : 0);
    assert.equal(recovered.requests.length, 1);
    const expected = scenario === "after" ? readCompactSnapshot(boundaries[0]) ?? boundaries[0].boundary.replacementMessages
      : seedHistory();
    assert.ok(expected);
    assert.deepEqual(recovered.requests[0], [...expected, continuation]);
    const result = { case: `compaction-${scenario}`, workerExit: worker.exit, recoveryExit: recovery.exit,
      boundaryCount: boundaries.length, originalHistoryMessages: seedHistory().length,
      recoveredRequestMessages: recovered.requests[0].length, diagnostics: recovered.diagnostics, report };
    results.push(result);
    console.log(JSON.stringify(result));
  }
}

async function registryCases() {
  const concurrentRoot = join(root, "registry-concurrent");
  await mkdir(concurrentRoot);
  const path = join(concurrentRoot, "registry.json"), barrier = join(concurrentRoot, "barrier");
  const concurrent = ["run-process-a", "run-process-b"].map(runId => launch(runId,
    "tests/gateway/run-registry-process-worker.ts", [path, runId, barrier]));
  for (const worker of concurrent) await waitForMarker(worker, join(barrier, `${worker.label}.ready`));
  for (const worker of concurrent) await expectSuccess(worker);
  const registry = new FileRunRegistry(path);
  const records = [];
  for (const worker of concurrent) {
    const input = { projectKey: path, sessionKey: "session", runId: worker.label };
    const record = await registry.get(input), events = await registry.events(input);
    assert.equal(record.state, "completed");
    assert.deepEqual(events.map(entry => entry.seq), [1, 2]);
    assert.equal(worker.stdout.trim(), worker.label);
    records.push({ runId: worker.label, state: record.state, sequences: events.map(entry => entry.seq) });
  }
  results.push({ case: "registry-concurrent", records });

  const restartPath = join(root, "registry-restart.json");
  await expectSuccess(launch("registry-restart", "tests/gateway/run-registry-restart-worker.ts", [restartPath]));
  const restarted = new FileRunRegistry(restartPath);
  const input = { projectKey: "project", sessionKey: "session", runId: "run-1" };
  const dead = await restarted.get(input);
  assert.equal(dead.state, "interrupted");
  results.push({ case: "registry-dead-owner", state: dead.state, sequences: (await restarted.events(input)).map(entry => entry.seq) });

  const ownerPath = join(root, "registry-owner.json"), ready = join(root, "owner.ready"), release = join(root, "owner.release");
  const observedPath = join(root, "observer.json");
  const owner = launch("registry-live-owner", "tests/gateway/run-registry-owner-worker.ts", ["hold", ownerPath, ready, release]);
  await waitForMarker(owner, ready);
  await expectSuccess(launch("registry-observer", "tests/gateway/run-registry-owner-worker.ts", ["observe", ownerPath, observedPath, release]));
  const observed = JSON.parse(await readFile(observedPath, "utf8"));
  assert.deepEqual(observed, { state: "running" });
  await writeFile(release, "release", "utf8");
  await expectSuccess(owner);
  const after = await new FileRunRegistry(ownerPath).get({ projectKey: "project", sessionKey: "session", runId: "run-owner" });
  assert.equal(after.state, "interrupted");
  results.push({ case: "registry-live-owner-handoff", observed: observed.state, afterOwnerExit: after.state });

  const killedPath = join(root, "registry-killed-owner.json"), killedReady = join(root, "killed-owner.ready");
  const killedOwner = launch("registry-killed-owner", "tests/gateway/run-registry-owner-worker.ts",
    ["hold", killedPath, killedReady, join(root, "never-release")]);
  await waitForMarker(killedOwner, killedReady);
  const watched = new FileRunRegistry(killedPath);
  const killedInput = { projectKey: "project", sessionKey: "session", runId: "run-owner" };
  assert.equal((await watched.get(killedInput)).state, "running");
  assert.equal(killedOwner.child.kill("SIGKILL"), true);
  assert.deepEqual(await killedOwner.closed, { code: null, signal: "SIGKILL" });
  const existingAfterKill = await watched.get(killedInput);
  assert.equal(existingAfterKill.state, "running");
  await watched.markOrphansInterrupted();
  const fenced = await watched.get(killedInput);
  const retainedEvents = await watched.events(killedInput);
  assert.equal(fenced.state, "interrupted");
  assert.equal(fenced.result, undefined);
  assert.equal(fenced.lastSeq, 1);
  assert.deepEqual(retainedEvents.map(entry => entry.event.type), ["input_accepted"]);
  const duplicate = await watched.accept({ ...killedInput, requestMaterial: "request-owner" });
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.record.state, "interrupted");
  await assert.rejects(watched.append({ ...killedInput,
    event: { type: "turn_completed", runId: killedInput.runId, usage: {}, finishReason: "completed" } }),
  error => error.code === "terminal");
  const fresh = await new FileRunRegistry(killedPath).get(killedInput);
  assert.equal(fresh.state, "interrupted");
  results.push({ case: "registry-owner-sigkill", ownerExit: killedOwner.exit,
    existingReaderAfterKill: existingAfterKill.state, afterExplicitRecovery: fenced.state,
    freshReaderState: fresh.state, lastSeq: fenced.lastSeq,
    eventTypes: retainedEvents.map(entry => entry.event.type), hasTerminalResult: Boolean(fenced.result),
    duplicate: duplicate.duplicate, lateTerminalRejected: true });
}

let failure;
try {
  await writeFile(join(root, "provenance.json"), JSON.stringify({ node: process.version, platform: process.platform, repo,
    head: execFileSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" }).trim(),
    status: execFileSync("git", ["status", "--short", "--", "src", "tests"], { cwd: repo, encoding: "utf8" }),
    boundary: "Current working-tree source workers, explicit tsx loader, native local files, deterministic model. No built worker or remote-provider acceptance.",
  }, null, 2) + "\n");
  await compactionCases();
  await registryCases();
} catch (error) { failure = { message: error.message, stack: error.stack }; }
finally {
  for (const item of children) if (!item.terminal) item.child.kill("SIGKILL");
  for (const item of children) await item.closed;
  const workerReports = children.map(({ label, pid, argv, exit, stdout, stderr, timedOut, error }) =>
    ({ label, pid, argv, exit, stdout, stderr, timedOut, error }));
  await writeFile(join(root, "workers.json"), JSON.stringify(workerReports, null, 2) + "\n");
  await writeFile(join(root, "result.json"), JSON.stringify({ status: failure ? "FAIL" : "PASS", results, failure }, null, 2) + "\n");
  console.log(JSON.stringify({ root, status: failure ? "FAIL" : "PASS", cases: results.length, failure }));
}
if (failure) process.exitCode = 1;
