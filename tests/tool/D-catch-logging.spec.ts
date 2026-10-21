import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RuntimeObservation, type RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { logCatch } from "../../src/tool/catchLogging.js";
import { createNodeFsPort } from "../../src/tool/execution-world/NodeFsPort.js";
import { NetworkFetchError, networkFetch, networkFetchJson } from "../../src/network/fetch.js";
import { SessionExecutionTracking } from "../../src/sandbox/SessionExecutionTracking.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";

test("network rejection logs original correlation and preserves the original normalized error", async () => {
  const records: RuntimeRecord[] = [];
  const observation = new RuntimeObservation({ sessionId: "s", runId: "r", operationId: "op" }, { emit: r => records.push(r) });
  const original = new NetworkFetchError("network_connection_reset", "password=not-for-logs");
  await observation.run(async () => {
    await assert.rejects(networkFetch("https://example.test/?token=private", { method: "POST" }, {
      fetchImpl: async () => { throw original; },
    }), error => error === original);
  });
  assert.equal(records.length, 1);
  assert.equal(records[0].name, "network.fetch.failed");
  assert.equal(records[0].correlation.operationId, "op");
  assert.equal(records[0].correlation.sessionId, "s");
  assert.equal(records[0].correlation.runId, "r");
  assert.equal(records[0].data.level, "warn");
  assert.equal((records[0].data.fields as Record<string, unknown>).method, "POST");
  assert.doesNotMatch(JSON.stringify(records), /not-for-logs|private|password/);
});

test("network cancellation logs debug while malformed JSON logs warn and preserves cause", async () => {
  const records: RuntimeRecord[] = [];
  const observation = new RuntimeObservation({}, { emit: r => records.push(r) });
  const original = new NetworkFetchError("network_abort", "cancelled");
  await observation.run(async () => {
    await assert.rejects(networkFetch("https://example.test", {}, { fetchImpl: async () => { throw original; } }), e => e === original);
    await assert.rejects(networkFetchJson("https://example.test", {}, { fetchImpl: async () => new Response("not json") }),
      (e: unknown) => e instanceof NetworkFetchError && e.code === "network_fetch_failed" && e.cause instanceof SyntaxError);
  });
  assert.deepEqual(records.map(r => r.data.level), ["debug", "warn"]);
});

test("missing-file probe logs debug and real write still creates exactly the requested content", async t => {
  const root = await mkdtemp(join(tmpdir(), "D-catch-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const records: RuntimeRecord[] = [];
  const observation = new RuntimeObservation({}, { emit: r => records.push(r) });
  const file = join(root, "new.txt");
  const result = await observation.run(() => createNodeFsPort().writeText(file, "content"));
  assert.equal(result.action, "created");
  assert.equal(await readFile(file, "utf8"), "content");
  assert.equal(records.length, 1);
  assert.equal(records[0].data.level, "debug");
});

test("no-scope and malformed-error logging only writes bounded diagnostics to stderr", () => {
  const result = spawnSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", `
    import { logCatch } from './src/tool/catchLogging.ts';
    const original = new Error('password=secret-input');
    try { throw original; } catch (error) { logCatch('warn', 'test.rethrow', error); if(error !== original) process.exit(4); }
    logCatch('warn', 'test.primitive', 'secret-input');
    logCatch('warn', 'test.getter', { get code() { throw new Error('secret-input'); } });
  `], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /test.rethrow/);
  assert.match(result.stderr, /test.primitive/);
  assert.match(result.stderr, /logging unavailable/);
  assert.doesNotMatch(result.stderr, /secret-input|password/);
});

test("a throwing observation sink cannot replace the business error", () => {
  const original = new Error("original");
  const observation = new RuntimeObservation({}, { emit: () => { throw new Error("sink down"); } });
  assert.throws(() => observation.run(() => {
    try { throw original; } catch (error) { logCatch("warn", "test.sink", error); throw error; }
  }), e => e === original);
  assert.equal(observation.droppedRecords, 1);
});

test("provider logging retains its operation and does not put diagnostics in the entity-only store", async () => {
  const records: RuntimeRecord[] = [];
  const observation = new RuntimeObservation({ sessionId: "s", runId: "r" }, { emit: r => records.push(r) });
  const original = new Error("provider failure");
  const tracking = new SessionExecutionTracking(new RuntimeEntityStore());
  const wrapped = tracking.wrap({ id: "fixture", contractVersion: 1,
    async probe() { return { ready: true, providerId: "fixture" }; },
    async createSession() { throw original; }, async dispose() {},
  });
  await observation.run(() => assert.rejects(wrapped.createSession({
    sessionKey: "s", sandboxKey: "sandbox-s", generation: 2,
    storage: { workspace: "/unused", home: "/unused", temp: "/unused" }, policy: { network: "deny" },
  }), e => e === original));
  const history = tracking.query("s");
  assert.equal(history.completeness, "process_local");
  assert.deepEqual(history.records.map(r => r.phase), ["started", "result_unknown"]);
  assert.equal(records.length, 1);
  const fields = records[0].data.fields as Record<string, unknown>;
  assert.equal(fields.operationId, history.records[0].operationId);
  assert.equal(fields.providerId, "fixture");
  assert.equal(fields.generation, 2);
});

test("embedded filesystem worker logs errors on stderr and preserves stdout JSON protocol", async () => {
  const source = await readFile(new URL("../../src/sandbox/nsjail/NsjailFsPort.ts", import.meta.url), "utf8");
  const worker = /const WORKER = String.raw`([\s\S]*?)`;/u.exec(source)?.[1];
  assert.ok(worker);
  const result = spawnSync(process.execPath, ["-e", worker], { input: JSON.stringify({ op: "stat", path: "/missing-D-catch-worker" }), encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).error.code, "ENOENT");
  assert.match(result.stderr, /sandbox.fs.worker.request/);
  assert.doesNotMatch(result.stderr, /missing-D-catch-worker/);
});
