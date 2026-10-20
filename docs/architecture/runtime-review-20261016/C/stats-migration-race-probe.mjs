import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

const [mode, directory] = process.argv.slice(2);
const script = fileURLToPath(import.meta.url);
const sessionId = "c-synthetic-migration-race";
const record = (id, tokens) => ({
  sessionId, invocationId: id, attemptId: id, status: "completed", usageSource: "estimated",
  scenarioType: "explicit", resolvedFrom: "explicit", provider: "synthetic", model: "fixture",
  role: "main", usage: { inputTokens: tokens, outputTokens: 0, totalTokens: tokens },
  startedAt: "2026-10-19T00:00:00.000Z", endedAt: "2026-10-19T00:00:01.000Z",
});
const readRecords = dir => fs.readFileSync(join(dir, "stats.jsonl"), "utf8")
  .split("\n").filter(Boolean).map(JSON.parse);
const ids = records => records.map(value => value.attemptId);

function syncGate(file) {
  const limit = Date.now() + Number(process.env.C_MIGRATION_GATE_MS ?? 15000);
  const waiter = new Int32Array(new SharedArrayBuffer(4));
  while (!fs.existsSync(file)) {
    if (Date.now() > limit) throw Error(`Gate timeout: ${file}`);
    Atomics.wait(waiter, 0, 0, 2);
  }
}

async function gate(file) {
  const limit = Date.now() + 15000;
  while (!fs.existsSync(file)) {
    if (Date.now() > limit) throw Error(`Gate timeout: ${file}`);
    await delay(2);
  }
}

if (mode) {
  assert.ok(["before-write", "after-write", "writer", "cold"].includes(mode));
  let paused = false;
  let fetches = 0;
  globalThis.fetch = async () => { fetches++; throw Error("Unexpected provider fetch"); };
  if (mode.endsWith("write")) {
    const write = fs.writeFileSync;
    // Gate only the production migration write, preserving its actual bytes and flags.
    fs.writeFileSync = function (file, ...args) {
      if (String(file) !== join(directory, "stats.jsonl")) return write.call(fs, file, ...args);
      paused = true;
      if (mode === "after-write") write.call(fs, file, ...args);
      write(join(directory, "paused"), mode);
      syncGate(join(directory, "release"));
      if (mode === "before-write") return write.call(fs, file, ...args);
    };
    syncBuiltinESMExports();
  }
  const { TokenStatsCollector } = await import("../../../../src/router/stats/TokenStatsCollector.ts");
  const collector = new TokenStatsCollector({ enabled: true, filePath: join(directory, "stats.json") });
  try {
    if (mode === "writer") collector.observe(record("concurrent-append", 11));
    console.log(JSON.stringify({ pid: process.pid, mode, paused, fetches,
      global: collector.snapshot(), models: collector.modelUsageSnapshot(),
      session: collector.sessionSnapshot(sessionId), diskRecords: readRecords(directory) }));
  } finally { collector.dispose(); }
} else {
  const root = fs.mkdtempSync(join(tmpdir(), "c-stats-migration-race-"));
  const children = [];
  function launch(childMode, dir) {
    const child = spawn(process.execPath, ["--import", "tsx", script, childMode, dir],
      { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] });
    children.push(child);
    let stdout = "", stderr = "";
    const done = new Promise((resolve, reject) => {
      child.once("error", reject);
      child.once("close", (code, signal) => resolve({ code, signal, stdout, stderr, pid: child.pid }));
    });
    done.catch(() => {});
    child.stdout.on("data", chunk => { stdout += chunk; });
    child.stderr.on("data", chunk => { stderr += chunk; });
    const timer = setTimeout(() => child.kill("SIGKILL"), 20000);
    done.finally(() => clearTimeout(timer)).catch(() => {});
    return { child, done };
  }
  async function success(task) {
    const result = await task.done;
    assert.equal(result.code, 0, result.stderr);
    assert.equal(result.signal, null);
    const parsed = JSON.parse(result.stdout);
    assert.equal(parsed.fetches, 0);
    return parsed;
  }
  const summarize = value => ({ pid: value.pid, paused: value.paused, fetches: value.fetches,
    requests: value.global.totalRequests, tokens: value.global.totalInputTokens + value.global.totalOutputTokens,
    diskIds: ids(value.diskRecords), sessionIds: ids(value.session.requestLog) });
  try {
    const results = [];
    for (const scenario of ["sequential-control", "overlapping-migration", "kill-after-write-before-backup"]) {
      const dir = join(root, scenario);
      fs.mkdirSync(dir);
      const source = JSON.stringify({ sessions: { fixture: { requestLog: [record("legacy-seed", 8)] } } });
      fs.writeFileSync(join(dir, "stats.json"), source);
      const pausedTask = launch(scenario === "kill-after-write-before-backup" ? "after-write" : "before-write", dir);
      await gate(join(dir, "paused"));
      let migration, writer, killed;
      if (scenario === "kill-after-write-before-backup") {
        assert.deepEqual(ids(readRecords(dir)), ["legacy-seed"]);
        assert.equal(fs.readFileSync(join(dir, "stats.json"), "utf8"), source);
        assert.equal(fs.existsSync(join(dir, "stats.json.bak")), false);
        pausedTask.child.kill("SIGKILL");
        killed = await pausedTask.done;
        assert.equal(killed.signal, "SIGKILL");
        assert.equal(killed.code, null);
      } else {
        if (scenario === "sequential-control") {
          fs.writeFileSync(join(dir, "release"), "");
          migration = await success(pausedTask);
        }
        writer = await success(launch("writer", dir));
        assert.deepEqual(ids(writer.diskRecords), ["legacy-seed", "concurrent-append"]);
        assert.equal(writer.global.totalRequests, 2);
        assert.equal(writer.global.totalInputTokens + writer.global.totalOutputTokens, 19);
        assert.equal(fs.readFileSync(join(dir, "stats.json.bak"), "utf8"), source);
        if (scenario === "overlapping-migration") {
          fs.writeFileSync(join(dir, "release"), "");
          migration = await success(pausedTask);
        }
      }
      const before = fs.readFileSync(join(dir, "stats.jsonl"), "utf8");
      const filesBefore = fs.readdirSync(dir).sort();
      const cold = await success(launch("cold", dir));
      const expectedIds = scenario === "sequential-control" ? ["legacy-seed", "concurrent-append"] : ["legacy-seed"];
      assert.deepEqual(ids(cold.diskRecords), expectedIds);
      assert.deepEqual(ids(cold.session.requestLog), expectedIds);
      assert.equal(cold.global.totalRequests, expectedIds.length);
      assert.equal(cold.models.reduce((sum, value) => sum + value.totalTokens, 0), expectedIds.length === 2 ? 19 : 8);
      assert.equal(fs.readFileSync(join(dir, "stats.jsonl"), "utf8"), before);
      assert.deepEqual(fs.readdirSync(dir).sort(), filesBefore);
      const sourcePath = join(dir, scenario === "kill-after-write-before-backup" ? "stats.json" : "stats.json.bak");
      assert.equal(fs.readFileSync(sourcePath, "utf8"), source);
      if (scenario === "overlapping-migration") {
        assert.deepEqual(cold.global, migration.global);
        assert.deepEqual(cold.models, migration.models);
        assert.deepEqual(cold.session, migration.session);
        assert.deepEqual(cold.diskRecords, migration.diskRecords);
      } else if (scenario === "sequential-control") {
        assert.deepEqual(cold.global, writer.global);
        assert.deepEqual(cold.models, writer.models);
        assert.deepEqual(cold.session, writer.session);
      }
      results.push({ scenario, migration: migration && summarize(migration), writer: writer && summarize(writer),
        killed: killed && { pid: killed.pid, signal: killed.signal, code: killed.code }, cold: summarize(cold),
        sourceUnchanged: true, coldFilesUnchanged: true, files: filesBefore });
    }
    console.log(JSON.stringify({ pid: process.pid, root, results,
      scope: "synthetic legacy statistics; independent production collectors; controlled write gates; one owned child SIGKILL after full write; no provider/Gateway/ACP/settlement or partial-write/power-loss proof" }, null, 2));
  } finally {
    for (const child of children) if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    await Promise.all(children.map(child => child.exitCode !== null || child.signalCode !== null
      ? Promise.resolve() : new Promise(resolve => child.once("close", resolve))));
    fs.rmSync(root, { recursive: true, force: true });
  }
}
