import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { TokenStatsCollector, type RouterStatsRecord } from "../../src/router/stats/TokenStatsCollector.js";
import { createRouterRuntime } from "../../src/router/RouterRuntime.js";
import { createModelRuntime } from "../../src/model/ModelRuntime.js";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";
import { createRouterModelInvokerPort } from "../../src/agent/modules/llm/routerModelInvokerAdapter.js";

function statsWorker(source: string, directory: string) {
  const environment = { ...process.env };
  delete environment.NODE_OPTIONS;
  const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "--eval", `
    import fs from "node:fs";
    import path from "node:path";
    import { syncBuiltinESMExports } from "node:module";
    import { TokenStatsCollector } from ${JSON.stringify(new URL("../../src/router/stats/TokenStatsCollector.ts", import.meta.url).href)};
    const directory = ${JSON.stringify(directory)};
    const config = { enabled: true, filePath: path.join(directory, "stats.json") };
    ${source}
  `], { env: environment, stdio: ["pipe", "pipe", "pipe"] });
  let output = "";
  let errors = "";
  let signalReady!: (ready: boolean) => void;
  const ready = new Promise<boolean>(resolve => { signalReady = resolve; });
  const exited = new Promise<{ code: number | null; output: string; errors: string }>(resolve => {
    child.once("error", error => { errors += String(error); signalReady(false); resolve({ code: null, output, errors }); });
    child.once("exit", code => { signalReady(false); resolve({ code, output, errors }); });
  });
  child.stdout.on("data", data => { output += String(data); if (output.includes("READY\n")) signalReady(true); });
  child.stderr.on("data", data => { errors += String(data); });
  child.stdin.on("error", () => {});
  return { child, ready, exited };
}

test("independent migration cannot overwrite another process's published append", { timeout: 10_000 }, async t => {
  const directory = fs.mkdtempSync(path.join(tmpdir(), "pilotdeck-C-process-migration-"));
  const config = { enabled: true, filePath: path.join(directory, "stats.json") };
  fs.writeFileSync(config.filePath, JSON.stringify({ sessions: { old: { requestLog: [record("legacy")] } } }));
  const migration = statsWorker(`
    const originalLink = fs.linkSync;
    fs.linkSync = (...args) => {
      process.stdout.write("READY\\n");
      fs.readSync(0, Buffer.alloc(1), 0, 1, null);
      return originalLink(...args);
    };
    syncBuiltinESMExports();
    const collector = new TokenStatsCollector(config);
    collector.dispose();
  `, directory);
  t.after(async () => {
    migration.child.stdin.end("x");
    migration.child.kill();
    await migration.exited;
    fs.rmSync(directory, { recursive: true, force: true });
  });
  assert.equal(await migration.ready, true);
  const writer = statsWorker(`
    const collector = new TokenStatsCollector(config);
    collector.observe(${JSON.stringify(record("appended"))});
    collector.dispose();
  `, directory);
  t.after(async () => { writer.child.kill(); await writer.exited; });
  const written = await writer.exited;
  assert.equal(written.code, 0, written.errors);
  migration.child.stdin.end("x");
  const migrated = await migration.exited;
  assert.equal(migrated.code, 0, migrated.errors);
  const cold = new TokenStatsCollector(config);
  try {
    assert.equal(cold.snapshot().totalRequests, 2);
    assert.deepEqual(cold.recent().map(item => item.sessionId), ["legacy", "appended"]);
    assert.deepEqual(fs.readdirSync(directory).sort(), ["stats.json.bak", "stats.jsonl"]);
  } finally { cold.dispose(); }
});

test("a live independent lock owner excludes append and clear until release", { timeout: 10_000 }, async t => {
  const directory = fs.mkdtempSync(path.join(tmpdir(), "pilotdeck-C-process-lock-"));
  const config = { enabled: true, filePath: path.join(directory, "stats.json") };
  const collector = new TokenStatsCollector(config);
  collector.observe(record("seed"));
  const before = fs.readFileSync(path.join(directory, "stats.jsonl"), "utf8");
  const owner = statsWorker(`
    const lockPath = path.join(directory, "stats.jsonl.retention.lock");
    const lock = fs.openSync(lockPath, "wx");
    process.stdout.write("READY\\n");
    fs.readSync(0, Buffer.alloc(1), 0, 1, null);
    fs.closeSync(lock);
    fs.unlinkSync(lockPath);
  `, directory);
  t.after(async () => {
    owner.child.stdin.end("x");
    owner.child.kill();
    await owner.exited;
    collector.dispose();
    fs.rmSync(directory, { recursive: true, force: true });
  });
  assert.equal(await owner.ready, true);
  const contender = statsWorker(`
    const collector = new TokenStatsCollector(config);
    for (const action of [() => collector.observe(${JSON.stringify(record("blocked"))}), () => collector.clear()]) {
      try { action(); throw new Error("lock admission unexpectedly succeeded"); }
      catch (error) { if (error.code !== "ROUTER_STATS_BUSY") throw error; }
    }
    collector.dispose();
  `, directory);
  t.after(async () => { contender.child.kill(); await contender.exited; });
  const contended = await contender.exited;
  assert.equal(contended.code, 0, contended.errors);
  assert.equal(fs.readFileSync(path.join(directory, "stats.jsonl"), "utf8"), before);
  assert.equal(collector.snapshot().totalRequests, 1);
  owner.child.stdin.end("x");
  const released = await owner.exited;
  assert.equal(released.code, 0, released.errors);
  collector.observe(record("after-release"));
  const cold = new TokenStatsCollector(config);
  try { assert.equal(cold.snapshot().totalRequests, 2); } finally { cold.dispose(); }
});

for (const operation of ["writeFileSync", "renameSync"] as const) {
  test(`retention preserves ${operation} and temporary cleanup failures together`, t => {
    const directory = fs.mkdtempSync(path.join(tmpdir(), "pilotdeck-C-retention-cleanup-"));
    const journalPath = path.join(directory, "stats.jsonl");
    const config = { enabled: true, filePath: path.join(directory, "stats.json"), retentionMs: 1000 };
    const now = Date.parse("2026-10-19T00:00:00.000Z");
    t.mock.timers.enable({ apis: ["Date"], now });
    const collector = new TokenStatsCollector(config);
    collector.observe(record("expired", new Date().toISOString()));
    t.mock.timers.setTime(now + 900);
    collector.observe(record("retained", new Date().toISOString()));
    const before = fs.readFileSync(journalPath, "utf8");
    const originalOperation = fs[operation];
    const originalUnlink = fs.unlinkSync;
    const primaryFailure = new Error(`${operation} unavailable`);
    const cleanupFailure = new Error("temporary cleanup unavailable");
    const primaryMock = t.mock.method(fs, operation, (...args: unknown[]) => {
      if (String(args[0]).startsWith(`${journalPath}.`) && String(args[0]).endsWith(".tmp")) throw primaryFailure;
      return Reflect.apply(originalOperation, fs, args);
    });
    const cleanupMock = t.mock.method(fs, "unlinkSync", (...args: Parameters<typeof fs.unlinkSync>) => {
      if (String(args[0]).endsWith(".tmp")) throw cleanupFailure;
      return Reflect.apply(originalUnlink, fs, args);
    });
    syncBuiltinESMExports();
    try {
      t.mock.timers.setTime(now + 1100);
      assert.throws(() => collector.snapshot(), error => {
        assert.ok(error instanceof AggregateError);
        assert.deepEqual(error.errors, [primaryFailure, cleanupFailure]);
        return true;
      });
      assert.equal(fs.readFileSync(journalPath, "utf8"), before);
      t.mock.timers.setTime(now + 900);
      assert.equal(collector.snapshot().totalRequests, 2);
      primaryMock.mock.restore();
      cleanupMock.mock.restore();
      syncBuiltinESMExports();
      t.mock.timers.setTime(now + 1100);
      assert.equal(collector.snapshot().totalRequests, 1);
      const cold = new TokenStatsCollector({ ...config, retentionMs: undefined });
      try { assert.deepEqual(cold.recent().map(item => item.sessionId), ["retained"]); }
      finally { cold.dispose(); }
    } finally {
      primaryMock.mock.restore();
      cleanupMock.mock.restore();
      syncBuiltinESMExports();
      collector.dispose();
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });
}

for (const operation of ["readFileSync", "writeFileSync", "renameSync"] as const) {
  test(`retention ${operation} failure preserves the journal and allows a later retry`, t => {
    const directory = fs.mkdtempSync(path.join(tmpdir(), "pilotdeck-C-retention-failure-"));
    const journalPath = path.join(directory, "stats.jsonl");
    const config = { enabled: true, filePath: path.join(directory, "stats.json"), retentionMs: 1000 };
    const now = Date.parse("2026-10-19T00:00:00.000Z");
    t.mock.timers.enable({ apis: ["Date"], now });
    const collector = new TokenStatsCollector(config);
    collector.observe(record("expired", new Date().toISOString()));
    t.mock.timers.setTime(now + 900);
    collector.observe(record("retained", new Date().toISOString()));
    const before = fs.readFileSync(journalPath, "utf8");
    const original = fs[operation];
    const failure = Object.assign(new Error(`${operation} unavailable`), { code: "EIO" });
    const mock = t.mock.method(fs, operation, (...args: unknown[]) => {
      const target = String(args[0]);
      if (target === journalPath || target.startsWith(`${journalPath}.`)) throw failure;
      return Reflect.apply(original, fs, args);
    });
    syncBuiltinESMExports();
    try {
      t.mock.timers.setTime(now + 1100);
      assert.throws(() => collector.snapshot(), error => error === failure);
      mock.mock.restore();
      syncBuiltinESMExports();
      assert.equal(fs.readFileSync(journalPath, "utf8"), before);
      assert.deepEqual(fs.readdirSync(directory), ["stats.jsonl"]);
      t.mock.timers.setTime(now + 900);
      assert.equal(collector.snapshot().totalRequests, 2, "failed publication does not prune the live aggregate");
      t.mock.timers.setTime(now + 1100);
      assert.equal(collector.snapshot().totalRequests, 1, "expired rows still trigger a successful retry");
      const cold = new TokenStatsCollector({ ...config, retentionMs: undefined });
      try { assert.deepEqual(cold.recent().map(item => item.sessionId), ["retained"]); }
      finally { cold.dispose(); }
    } finally {
      mock.mock.restore();
      syncBuiltinESMExports();
      collector.dispose();
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });
}

test("cold stats IO failure is observable and leaves the original journal intact", t => {
  const directory = fs.mkdtempSync(path.join(tmpdir(), "pilotdeck-C-cold-read-failure-"));
  const journalPath = path.join(directory, "stats.jsonl");
  const before = `${JSON.stringify(record("seed"))}\n`;
  fs.writeFileSync(journalPath, before);
  const original = fs.readFileSync;
  const mock = t.mock.method(fs, "readFileSync", (...args: Parameters<typeof fs.readFileSync>) => {
    if (args[0] === journalPath) throw Object.assign(new Error("journal unavailable"), { code: "EACCES" });
    return Reflect.apply(original, fs, args);
  });
  syncBuiltinESMExports();
  try {
    assert.throws(() => new TokenStatsCollector({ enabled: true, filePath: path.join(directory, "stats.json") }),
      { code: "EACCES" });
    mock.mock.restore();
    syncBuiltinESMExports();
    assert.equal(fs.readFileSync(journalPath, "utf8"), before);
    const retry = new TokenStatsCollector({ enabled: true, filePath: path.join(directory, "stats.json") });
    try { assert.equal(retry.snapshot().totalRequests, 1); } finally { retry.dispose(); }
  } finally {
    mock.mock.restore();
    syncBuiltinESMExports();
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

function record(sessionId: string, startedAt = "2026-10-19T01:00:00.000Z"): RouterStatsRecord {
  return {
    sessionId, startedAt, endedAt: startedAt, provider: "test", model: "model",
    scenarioType: "default", resolvedFrom: "scenario", usage: { inputTokens: 3, outputTokens: 2 },
  };
}

test("legacy migration publishes sorted records and survives append plus cold rebuild", () => {
  const directory = fs.mkdtempSync(path.join(tmpdir(), "pilotdeck-C-migration-"));
  const config = { enabled: true, filePath: path.join(directory, "stats.json") };
  const legacyPath = config.filePath;
  fs.writeFileSync(legacyPath, JSON.stringify({ sessions: {
    old: { requestLog: [record("later", "2026-10-19T02:00:00.000Z"), record("earlier")] },
  } }));
  try {
    const collector = new TokenStatsCollector(config);
    try {
      assert.deepEqual(collector.recent().map(item => item.sessionId), ["earlier", "later"]);
      collector.observe(record("appended"));
    } finally { collector.dispose(); }
    assert.equal(fs.existsSync(`${legacyPath}.bak`), true);
    const cold = new TokenStatsCollector(config);
    try {
      assert.equal(cold.snapshot().totalRequests, 3);
      assert.equal(cold.sessionSnapshot("appended")?.aggregate.totalInputTokens, 3);
    } finally { cold.dispose(); }
    assert.deepEqual(fs.readdirSync(directory).sort(), ["stats.json.bak", "stats.jsonl"]);
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
});

test("a journal created while migration reads legacy data wins without losing its append", t => {
  const directory = fs.mkdtempSync(path.join(tmpdir(), "pilotdeck-C-migration-race-"));
  const legacyPath = path.join(directory, "stats.json");
  const journalPath = path.join(directory, "stats.jsonl");
  const config = { enabled: true, filePath: legacyPath };
  const legacy = JSON.stringify({ sessions: { old: { requestLog: [record("legacy")] } } });
  fs.writeFileSync(legacyPath, legacy);
  const readFile = fs.readFileSync;
  let raced = false;
  const mock = t.mock.method(fs, "readFileSync", function (...args: Parameters<typeof fs.readFileSync>) {
    const result = Reflect.apply(readFile, fs, args);
    if (args[0] === legacyPath && !raced) {
      raced = true;
      fs.writeFileSync(journalPath, `${JSON.stringify(record("concurrent"))}\n`, { flag: "wx" });
    }
    return result;
  });
  syncBuiltinESMExports();
  try {
    const collector = new TokenStatsCollector(config);
    try {
      assert.equal(raced, true);
      assert.deepEqual(collector.recent().map(item => item.sessionId), ["concurrent"]);
      collector.observe(record("after-race"));
    } finally { collector.dispose(); }
    assert.equal(fs.readFileSync(legacyPath, "utf8"), legacy);
    assert.equal(fs.existsSync(`${legacyPath}.bak`), false);
    const cold = new TokenStatsCollector(config);
    try { assert.equal(cold.snapshot().totalRequests, 2); } finally { cold.dispose(); }
    assert.deepEqual(fs.readdirSync(directory).sort(), ["stats.json", "stats.jsonl"]);
  } finally {
    mock.mock.restore();
    syncBuiltinESMExports();
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("failed exclusive migration publication retains legacy data and removes temporary files", t => {
  const directory = fs.mkdtempSync(path.join(tmpdir(), "pilotdeck-C-migration-failure-"));
  const legacyPath = path.join(directory, "stats.json");
  fs.writeFileSync(legacyPath, JSON.stringify({ sessions: { old: { requestLog: [record("legacy")] } } }));
  const mock = t.mock.method(fs, "linkSync", () => {
    throw Object.assign(new Error("publish failed"), { code: "EACCES" });
  });
  syncBuiltinESMExports();
  try {
    assert.throws(() => new TokenStatsCollector({ enabled: true, filePath: legacyPath }), { code: "EACCES" });
    assert.equal(fs.existsSync(legacyPath), true);
    assert.equal(fs.existsSync(`${legacyPath}.bak`), false);
    assert.deepEqual(fs.readdirSync(directory), ["stats.json"]);
    mock.mock.restore();
    syncBuiltinESMExports();
    const retry = new TokenStatsCollector({ enabled: true, filePath: legacyPath });
    try { assert.equal(retry.snapshot().totalRequests, 1); } finally { retry.dispose(); }
  } finally {
    mock.mock.restore();
    syncBuiltinESMExports();
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("retention lock contention rejects append and clear without changing live or cold totals", () => {
  const directory = fs.mkdtempSync(path.join(tmpdir(), "pilotdeck-C-retention-lock-"));
  const config = { enabled: true, filePath: path.join(directory, "stats.json"), retentionMs: 60_000 };
  const collector = new TokenStatsCollector(config);
  const journalPath = path.join(directory, "stats.jsonl");
  const lockPath = `${journalPath}.retention.lock`;
  try {
    collector.observe(record("seed", new Date().toISOString()));
    const before = fs.readFileSync(journalPath, "utf8");
    fs.writeFileSync(lockPath, "compactor", { flag: "wx" });
    assert.throws(() => collector.observe(record("blocked", new Date().toISOString())), { code: "ROUTER_STATS_BUSY" });
    assert.throws(() => collector.clear(), { code: "ROUTER_STATS_BUSY" });
    assert.equal(collector.snapshot().totalRequests, 1);
    assert.equal(fs.readFileSync(journalPath, "utf8"), before);
    fs.unlinkSync(lockPath);
    const cold = new TokenStatsCollector(config);
    try { assert.equal(cold.snapshot().totalRequests, 1); } finally { cold.dispose(); }
    collector.observe(record("after-lock", new Date().toISOString()));
    assert.equal(collector.snapshot().totalRequests, 2);
    collector.clear();
    assert.equal(collector.snapshot().totalRequests, 0);
    const cleared = new TokenStatsCollector(config);
    try { assert.equal(cleared.snapshot().totalRequests, 0); } finally { cleared.dispose(); }
  } finally {
    collector.dispose();
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("failed append is observable and does not enter in-memory statistics", t => {
  const directory = fs.mkdtempSync(path.join(tmpdir(), "pilotdeck-C-append-failure-"));
  const config = { enabled: true, filePath: path.join(directory, "stats.json") };
  const collector = new TokenStatsCollector(config);
  const mock = t.mock.method(fs, "appendFileSync", () => {
    throw Object.assign(new Error("disk unavailable"), { code: "EIO" });
  });
  syncBuiltinESMExports();
  try {
    assert.throws(() => collector.observe(record("failed")), { code: "EIO" });
    assert.equal(collector.snapshot().totalRequests, 0);
    assert.deepEqual(collector.recent(), []);
  } finally {
    mock.mock.restore();
    syncBuiltinESMExports();
    collector.dispose();
    const cold = new TokenStatsCollector(config);
    try { assert.equal(cold.snapshot().totalRequests, 0); } finally { cold.dispose(); }
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("Router stats failure preserves the provider attempt in explicit settlement", async () => {
  const failure = new Error("stats persistence failed");
  const model = createModelRuntime(parseModelConfig({ providers: { test: {
    protocol: "openai", url: "https://example.test/v1", apiKey: "test-key", models: { model: {} },
    retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
  } } }), { fetch: async () => new Response(
    'data: {"choices":[{"delta":{"content":"done"}}]}\n\n' +
    'data: {"usage":{"prompt_tokens":3,"completion_tokens":2,"total_tokens":5,"cost":0.04},"choices":[{"delta":{},"finish_reason":"stop"}]}\n\n' +
    'data: [DONE]\n\n', { headers: { "content-type": "text/event-stream" } },
  ) });
  const router = createRouterRuntime({
    enabled: true, scenarios: { default: { id: "test/model", provider: "test", model: "model" } },
    fallback: { default: [], maxFallbacks: 0 },
    transientRetry: { enabled: false, maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 },
    zeroUsageRetry: { enabled: false, maxAttempts: 1 }, stats: { enabled: false },
  }, { modelRuntime: model, usageObserver: {
    stats: new TokenStatsCollector({ enabled: false }),
    getSessionUsage() { return undefined; }, observeSessionUsage() {},
    observeRequest() { throw failure; }, async dispose() {},
  } });
  try {
    const port = createRouterModelInvokerPort(router);
    const context = { sessionId: "session", turnId: "turn", runId: "run", invocationId: "call" };
    const prepared = await port.prepare({ request: { provider: "test", model: "model", messages: [] }, context });
    await assert.rejects(async () => {
      for await (const _event of port.stream({ prepared, context })) {}
    }, error => error === failure);
    const settled = await port.settleInvocation!({ prepared, context });
    assert.equal(settled?.coverage, "attempts");
    assert.equal(settled?.attempts.length, 1);
    assert.equal(settled?.attempts[0]?.usageSource, "provider");
    assert.equal(settled?.attempts[0]?.usage?.totalTokens, 5);
    assert.equal(settled?.knownCostUsd, 0.04);
  } finally { await router.shutdown(); }
});

test("non-retention collectors append to the current journal after another collector compacts", () => {
  const directory = fs.mkdtempSync(path.join(tmpdir(), "pilotdeck-C-mixed-retention-"));
  const config = { enabled: true, filePath: path.join(directory, "stats.json") };
  const first = new TokenStatsCollector(config);
  try {
    first.observe(record("expired", "2000-01-01T00:00:00.000Z"));
    first.observe(record("seed", new Date().toISOString()));
    const compactor = new TokenStatsCollector({ ...config, retentionMs: 60_000 });
    try { assert.equal(compactor.snapshot().totalRequests, 1); } finally { compactor.dispose(); }
    first.observe(record("new", new Date().toISOString()));
    const cold = new TokenStatsCollector(config);
    try {
      assert.equal(cold.snapshot().totalRequests, 2);
      assert.deepEqual(cold.recent().map(item => item.sessionId), ["seed", "new"]);
    } finally { cold.dispose(); }
    const lockPath = path.join(directory, "stats.jsonl.retention.lock");
    fs.writeFileSync(lockPath, "compactor", { flag: "wx" });
    assert.throws(() => first.observe(record("blocked")), { code: "ROUTER_STATS_BUSY" });
    assert.throws(() => first.clear(), { code: "ROUTER_STATS_BUSY" });
    fs.unlinkSync(lockPath);
  } finally {
    first.dispose();
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
