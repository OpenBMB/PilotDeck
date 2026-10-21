import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createStoredRuntimeObservation, JsonlRuntimeTraceSink, queryRuntimeTrace } from "../../../src/agent/runtime/observation/TraceStore.js";
import type { RuntimeRecord } from "../../../src/agent/runtime/observation/RuntimeObservation.js";
import { RuntimeObservation } from "../../../src/agent/runtime/observation/RuntimeObservation.js";
import { ContextStore } from "../../../src/agent/runtime/context/ContextStore.js";
import { JsonlInvocationLogSink } from "../../../src/storage/invocationStorage.js";

function record(sequence: number, producerId = "producer", name = "event"): RuntimeRecord {
  return { schemaVersion: 1, eventId: `${producerId}-${sequence}`, producerId, producerSequence: sequence,
    timestamp: new Date().toISOString(), kind: "lifecycle", name,
    correlation: { traceId: "trace", spanId: "span", sessionId: "s", turnId: "t" }, data: {} };
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

test("stored observations copy host scope into the existing record envelope", async t => {
  const root = await fs.mkdtemp(join(tmpdir(), "E-phase2-root-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const scope = { workspaceId: "w", sessionId: "s", turnId: "t" };
  const observation = createStoredRuntimeObservation({ root }, scope, { projectId: "project", actorId: "actor", operationId: "operation" });
  observation.child({ runId: "run" }).record("diagnostic", "root.scope");
  await observation.flush();
  const query = await queryRuntimeTrace({ root }, scope);
  assert.equal(query.records.length, 1);
  assert.deepEqual(Object.fromEntries(["workspaceId", "projectId", "actorId", "sessionId", "turnId", "operationId"]
    .map(key => [key, query.records[0].correlation[key as keyof RuntimeRecord["correlation"]]])),
  { workspaceId: "w", projectId: "project", actorId: "actor", sessionId: "s", turnId: "t", operationId: "operation" });
});

test("flush retains new and entirely dropped producers while concurrent flushes serialize", async t => {
  const root = await fs.mkdtemp(join(tmpdir(), "E-phase2-trace-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const scope = { workspaceId: "w", sessionId: "s", turnId: "t" };
  const sink = new JsonlRuntimeTraceSink({ root }, scope, "snapshot", 1);
  const entered = deferred();
  const release = deferred();
  const append = fs.appendFile;
  let blocked = false;
  t.mock.method(fs, "appendFile", async (...args: Parameters<typeof fs.appendFile>) => {
    if (!blocked && String(args[1]).includes('"type":"integrity"')) {
      blocked = true;
      entered.resolve();
      await release.promise;
    }
    return append(...args);
  });
  syncBuiltinESMExports();
  t.after(() => { t.mock.restoreAll(); syncBuiltinESMExports(); });
  sink.emit(record(1));
  sink.emit(record(2));
  const first = sink.flush();
  await entered.promise;
  sink.emit(record(3));
  sink.emit(record(4, "producer", "producer.ended"));
  sink.emit(record(1, "fully-dropped", "producer.started"));
  sink.emit(record(2, "fully-dropped", "producer.ended"));
  const second = sink.flush();
  const third = sink.flush();
  release.resolve();
  await Promise.all([first, second, third]);
  const rows = (await fs.readFile(sink.path, "utf8")).trim().split("\n").map(line => JSON.parse(line));
  assert.deepEqual(rows.map(row => row.type), ["record", "integrity", "record", "integrity"]);
  assert.deepEqual(rows.filter(row => row.type === "integrity").flatMap(row => row.gaps), [
    { producerId: "producer", from: 2, through: 2, reason: "collector_overflow" },
    { producerId: "producer", from: 4, through: 4, reason: "collector_overflow" },
    { producerId: "fully-dropped", from: 1, through: 2, reason: "collector_overflow" },
  ]);
  const query = await queryRuntimeTrace({ root }, scope);
  assert.equal(query.completeness, "incomplete");
  assert.equal(query.reconstructable, false);
  assert.ok(query.reasons.includes("collector_loss"));
  assert.ok(query.reasons.includes("collector_loss:fully-dropped"));
});

test("failed integrity append preserves original error and retries loss with new overflow", async t => {
  const root = await fs.mkdtemp(join(tmpdir(), "E-phase2-trace-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const sink = new JsonlRuntimeTraceSink({ root }, { workspaceId: "w", sessionId: "s", turnId: "t" }, "snapshot", 1);
  const entered = deferred();
  const release = deferred();
  const original = new Error("integrity append unavailable");
  const append = fs.appendFile;
  let failed = false;
  t.mock.method(fs, "appendFile", async (...args: Parameters<typeof fs.appendFile>) => {
    if (!failed && String(args[1]).includes('"type":"integrity"')) {
      failed = true;
      entered.resolve();
      await release.promise;
      throw original;
    }
    return append(...args);
  });
  syncBuiltinESMExports();
  t.after(() => { t.mock.restoreAll(); syncBuiltinESMExports(); });
  sink.emit(record(1));
  sink.emit(record(2));
  const first = sink.flush();
  const rejected = assert.rejects(first, error => error === original);
  await entered.promise;
  sink.emit(record(3));
  sink.emit(record(4));
  sink.emit(record(1, "fully-dropped"));
  release.resolve();
  await rejected;
  await sink.flush();
  await sink.flush();
  const rows = (await fs.readFile(sink.path, "utf8")).trim().split("\n").map(line => JSON.parse(line));
  const integrity = rows.filter(row => row.type === "integrity");
  assert.equal(integrity.length, 1);
  assert.equal(integrity[0].storageFailed, true);
  assert.deepEqual(integrity[0].gaps, [
    { producerId: "producer", from: 2, through: 4, reason: "collector_overflow" },
    { producerId: "fully-dropped", from: 1, through: 1, reason: "collector_overflow" },
  ]);
});

test("same trace selectors never combine different workspaces or their provider logs", async t => {
  const root = await fs.mkdtemp(join(tmpdir(), "E-phase2-scope-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  let messageId: string | undefined;
  for (const workspaceId of ["workspace-a", "workspace-b"]) {
    const scope = { workspaceId, sessionId: "same-session", turnId: "same-turn" };
    const sink = new JsonlRuntimeTraceSink({ root }, scope, "snapshot");
    const observation = new RuntimeObservation(scope, sink);
    await observation.run(async () => {
      observation.record("lifecycle", "producer.started");
      const context = new ContextStore([{ role: "user", content: [{ type: "text", text: workspaceId }] }], observation,
        { contextId: "same-context" });
      const snapshot = context.snapshot();
      messageId ??= snapshot.messages[0].messageId;
      const call = observation.child({ logicalCallId: "same-call", modelInvocationId: "same-model",
        contextId: snapshot.contextId, contextRevision: 0 });
      call.record("request", "request.canonical", { request: { messages: context.messages() }, contextId: snapshot.contextId, revision: 0 });
      call.record("request", "provider.attempt.started", { requestLogId: "same-log", logicalCallId: "same-call" },
        { ...call.correlation, requestId: "same-request", requestDomain: "provider", attempt: 1 });
      await new JsonlInvocationLogSink({ root }).append({ ...scope, runId: "run", caller: "agent", logicalCallId: "same-call",
        requestLogId: "same-log", requestId: "same-request", attempt: 1, provider: "test", protocol: "openai", model: "test", stream: false,
        requestBody: JSON.stringify({ messages: [{ role: "user", content: workspaceId }] }), requestBytes: 0,
        outcome: "success", responseComplete: true, startedAt: new Date().toISOString(), completedAt: new Date().toISOString() });
      observation.record("lifecycle", "producer.ended");
    });
    await sink.flush();
  }
  for (const selector of [{ turnId: "same-turn" }, { modelCall: "same-model" }, { messageId }]) {
    for (let repeat = 0; repeat < 2; repeat++) {
      const omitted = await queryRuntimeTrace({ root }, { sessionId: "same-session", ...selector });
      assert.equal(omitted.completeness, "unavailable");
      assert.equal(omitted.reconstructable, false);
      assert.deepEqual(omitted.records, []);
      assert.deepEqual(omitted.reasons, ["workspace_required"]);
      for (const workspaceId of ["workspace-a", "workspace-b"]) {
        const explicit = await queryRuntimeTrace({ root }, { workspaceId, sessionId: "same-session", ...selector });
        assert.equal(explicit.completeness, "incomplete", JSON.stringify(explicit.reasons));
        assert.equal(explicit.reconstructable, false, JSON.stringify(explicit.reasons));
        assert.ok(explicit.reasons.includes("canonical_source_mapping_unavailable"));
        assert.equal(explicit.providerLogs?.length, 1);
        assert.ok(explicit.providerLogs?.every(log => "workspaceId" in log && log.workspaceId === workspaceId));
        assert.ok(!JSON.stringify(explicit.records).includes(workspaceId === "workspace-a" ? "workspace-b" : "workspace-a"));
      }
    }
  }
});
