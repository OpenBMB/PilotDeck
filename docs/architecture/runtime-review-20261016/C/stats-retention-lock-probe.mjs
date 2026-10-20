import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

const retentionMs = 86400000;
const clearCompetition = process.argv.includes("--clear-competition");
const [mode, directory] = process.argv.slice(2).filter(arg => !arg.startsWith("--"));
assert.ok(process.argv.slice(2).filter(arg => arg.startsWith("--")).every(arg => arg === "--clear-competition"));
const script = fileURLToPath(import.meta.url);
const config = dir => ({ enabled: true, filePath: join(dir, "stats.json"), retentionMs });
const recordsAt = dir => fs.readFileSync(join(dir, "stats.jsonl"), "utf8").trim().split("\n").filter(Boolean).map(JSON.parse);
const ids = records => records.map(record => record.attemptId);
const makeRecord = (attemptId, inputTokens, outputTokens) => ({
  invocationId: attemptId, attemptId, sessionId: "c-retention-lock-synthetic",
  status: "completed", usageSource: "estimated", scenarioType: "explicit", resolvedFrom: "explicit",
  provider: "audit", model: "synthetic-lock-fixture", role: "main",
  usage: { inputTokens, outputTokens, totalTokens: inputTokens + outputTokens },
  startedAt: new Date().toISOString(), endedAt: new Date().toISOString(),
});

function syncGate(file) {
  const deadline = Date.now() + 15000;
  const waiter = new Int32Array(new SharedArrayBuffer(4));
  while (!fs.existsSync(file)) {
    if (Date.now() > deadline) throw new Error(`Gate timed out: ${file}`);
    Atomics.wait(waiter, 0, 0, 1);
  }
}

async function asyncGate(file) {
  const deadline = Date.now() + 15000;
  while (!fs.existsSync(file)) {
    if (Date.now() > deadline) throw new Error(`Gate timed out: ${file}`);
    await delay(2);
  }
}

if (mode) {
  let paused = false;
  if (mode === "compact") {
    const write = fs.writeFileSync;
    // Pause only this child's real compaction between reading the journal and rename.
    fs.writeFileSync = function (file, ...args) {
      if (String(file).startsWith(join(directory, "stats.jsonl.")) && String(file).endsWith(".tmp")) {
        assert.equal(fs.existsSync(join(directory, "stats.jsonl.retention.lock")), true);
        paused = true;
        write(join(directory, "compaction-paused"), "");
        syncGate(join(directory, "release-compaction"));
      }
      return write.call(fs, file, ...args);
    };
    syncBuiltinESMExports();
  }
  const { TokenStatsCollector } = await import("../../../../src/router/stats/TokenStatsCollector.ts");
  const collector = new TokenStatsCollector(config(directory));
  try {
    if (mode === "writer") {
      fs.writeFileSync(join(directory, "writer-ready"), "");
      syncGate(join(directory, "writer-go"));
      const start = performance.now();
      if (clearCompetition) collector.clear();
      else collector.observe(makeRecord("concurrent-append", 7, 4));
      console.log(JSON.stringify({ pid: process.pid, elapsedMs: performance.now() - start,
        lockStillHeld: fs.existsSync(join(directory, "stats.jsonl.retention.lock")),
        diskIds: ids(recordsAt(directory)), global: collector.snapshot(),
        models: collector.modelUsageSnapshot(), session: collector.sessionSnapshot("c-retention-lock-synthetic") }));
    } else {
      console.log(JSON.stringify({ pid: process.pid, paused, diskIds: ids(recordsAt(directory)),
        global: collector.snapshot(), models: collector.modelUsageSnapshot(),
        session: collector.sessionSnapshot("c-retention-lock-synthetic") }));
    }
  } finally { collector.dispose(); }
} else {
  const root = fs.mkdtempSync(join(tmpdir(), "c-retention-lock-"));
  const children = [];
  function launch(childMode, dir) {
    const child = spawn(process.execPath, ["--import", "tsx", script, childMode, dir,
      ...(clearCompetition ? ["--clear-competition"] : [])],
      { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] });
    children.push(child);
    let output = "", error = "";
    const result = new Promise((resolve, reject) => {
      child.once("error", reject);
      child.once("close", (code, signal) => {
        clearTimeout(timeout);
        if (code !== 0) reject(new Error(`${childMode}: code=${code} signal=${signal}: ${error}`));
        else { try { resolve(JSON.parse(output)); } catch (failure) { reject(failure); } }
      });
    });
    // Install a rejection handler immediately while the parent waits on filesystem gates.
    result.catch(() => {});
    child.stdout.on("data", chunk => { output += chunk; });
    child.stderr.on("data", chunk => { error += chunk; });
    const timeout = setTimeout(() => child.kill("SIGKILL"), 20000);
    return result;
  }
  try {
    const results = [];
    for (const overlap of [false, true]) {
      const operation = clearCompetition ? "clear" : "append";
      const dir = join(root, overlap ? `held-through-${operation}` : `released-before-${operation}`);
      fs.mkdirSync(dir);
      const seed = makeRecord("retained-seed", 10, 2);
      fs.writeFileSync(join(dir, "stats.jsonl"), JSON.stringify(seed) + "\n");
      const writerPromise = launch("writer", dir);
      await asyncGate(join(dir, "writer-ready"));
      const expired = { ...makeRecord("expired-sentinel", 1, 1),
        startedAt: "2000-01-01T00:00:00.000Z", endedAt: "2000-01-01T00:00:01.000Z" };
      fs.appendFileSync(join(dir, "stats.jsonl"), JSON.stringify(expired) + "\n");
      const compactPromise = launch("compact", dir);
      await asyncGate(join(dir, "compaction-paused"));
      let compact;
      if (!overlap) {
        fs.writeFileSync(join(dir, "release-compaction"), "");
        compact = await compactPromise;
      }
      fs.writeFileSync(join(dir, "writer-go"), "");
      const writer = await writerPromise;
      assert.equal(writer.lockStillHeld, overlap);
      assert.equal(writer.global.totalRequests, clearCompetition ? 0 : 2);
      if (clearCompetition) {
        assert.deepEqual(writer.models, []);
        assert.deepEqual(writer.diskIds, []);
        assert.equal(writer.session, undefined);
      } else {
        assert.equal(writer.models[0].totalTokens, 23);
        assert.ok(writer.diskIds.includes("concurrent-append"));
      }
      if (overlap) {
        fs.writeFileSync(join(dir, "release-compaction"), "");
        compact = await compactPromise;
      }
      assert.equal(compact.paused, true);
      const before = fs.readFileSync(join(dir, "stats.jsonl"), "utf8");
      const cold = await launch("cold", dir);
      assert.equal(fs.readFileSync(join(dir, "stats.jsonl"), "utf8"), before);
      const expectedIds = overlap ? ["retained-seed"] : clearCompetition ? [] : ["retained-seed", "concurrent-append"];
      assert.deepEqual(cold.diskIds, expectedIds);
      assert.equal(cold.global.totalRequests, expectedIds.length);
      assert.equal(cold.models[0]?.totalTokens ?? 0, overlap ? 12 : clearCompetition ? 0 : 23);
      assert.deepEqual(ids(cold.session?.requestLog ?? []), cold.diskIds);
      if (!overlap) {
        assert.deepEqual(cold.global, writer.global);
        assert.deepEqual(cold.models, writer.models);
        assert.deepEqual(cold.session, writer.session);
      } else {
        assert.deepEqual(cold.global, compact.global);
        assert.deepEqual(cold.models, compact.models);
        assert.deepEqual(cold.session.requestLog, [seed]);
      }
      assert.equal(fs.existsSync(join(dir, "stats.jsonl.retention.lock")), false);
      assert.equal(fs.readdirSync(dir).some(file => file.endsWith(".tmp")), false);
      const summarize = value => ({ pid: value.pid, elapsedMs: value.elapsedMs,
        lockStillHeld: value.lockStillHeld, paused: value.paused, diskIds: value.diskIds,
        requests: value.global.totalRequests, inputTokens: value.global.totalInputTokens,
        outputTokens: value.global.totalOutputTokens, totalTokens: value.models[0]?.totalTokens ?? 0,
        estimatedCost: value.global.totalCost, costSources: value.global.costSources,
        sessionIds: ids(value.session?.requestLog ?? []) });
      results.push({ overlap, writer: summarize(writer), compact: summarize(compact),
        cold: summarize(cold), coldReadFileUnchanged: true, projectionAssertionsPassed: true });
    }
    console.log(JSON.stringify({ pid: process.pid, root, retentionMs, operation: clearCompetition ? "clear" : "append", results,
      scope: "synthetic records; actual collector in independent processes; controlled fs pause only in compactor; no provider/Gateway/ACP/crash/settlement" }, null, 2));
  } finally {
    for (const child of children) if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    await Promise.all(children.map(child => child.exitCode !== null || child.signalCode !== null
      ? Promise.resolve() : new Promise(resolve => child.once("close", resolve))));
    fs.rmSync(root, { recursive: true, force: true });
  }
}
