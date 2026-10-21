import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm, appendFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { JsonlRuntimeTraceSink, queryRuntimeTrace } from "../../../src/agent/runtime/observation/TraceStore.js";
import { RuntimeObservation } from "../../../src/agent/runtime/observation/RuntimeObservation.js";
import { ContextStore } from "../../../src/agent/runtime/context/ContextStore.js";
import { JsonlInvocationLogSink } from "../../../src/storage/invocationStorage.js";
import { ObservationBuffer } from "../../../src/agent/runtime/observation/ObservationBuffer.js";

test("legacy traces join Context and provider logs without claiming missing provenance, and absent targets stay unavailable", async t => {
  const root = await mkdtemp(join(tmpdir(), "runtime-trace-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const scope = { workspaceId: "workspace space", sessionId: "session space", turnId: "turn" };
  const sink = new JsonlRuntimeTraceSink({ root }, scope, "snapshot");
  const observation = new RuntimeObservation(scope, sink);
  let messageId = "";
  await observation.run(async () => {
    observation.record("lifecycle", "producer.started");
    const context = new ContextStore([{ role: "user", content: [{ type: "text", text: "hello" }] }]);
    messageId = context.snapshot().messages[0].messageId;
    const call = observation.child({ logicalCallId: "call", modelInvocationId: "model", contextId: context.snapshot().contextId, contextRevision: 0 });
    call.record("request", "request.canonical", { request: { messages: context.messages() }, contextId: context.snapshot().contextId, revision: 0 });
    call.record("request", "provider.attempt.started", { requestLogId: "log", logicalCallId: "call" },
      { ...call.correlation, requestId: "request", requestDomain: "provider", attempt: 1 });
    await new JsonlInvocationLogSink({ root }).append({ ...scope, runId: "run", caller: "agent", logicalCallId: "call",
      requestLogId: "log", requestId: "request", attempt: 1, provider: "test", protocol: "openai", model: "test", stream: false,
      requestBody: '{"messages":[{"role":"user","content":"hello"}]}', requestBytes: 0,
      outcome: "success", responseComplete: true, startedAt: new Date().toISOString(), completedAt: new Date().toISOString() });
    observation.record("lifecycle", "producer.ended");
  });
  await observation.flush();
  const unrelated = new JsonlRuntimeTraceSink({ root }, { ...scope, turnId: "unrelated" }, "correlation");
  new RuntimeObservation({ ...scope, turnId: "unrelated" }, unrelated).record("diagnostic", "unfinished");
  await unrelated.flush();
  for (const filter of [{ turnId: "turn" }, { modelCall: "model" }, { messageId }]) {
    const query = await queryRuntimeTrace({ root }, { ...scope, turnId: undefined, ...filter });
    assert.equal(query.completeness, "incomplete", JSON.stringify(query.reasons));
    assert.equal(query.reconstructable, false, JSON.stringify(query.reasons));
    assert.ok(query.reasons.includes("canonical_source_mapping_unavailable"));
    assert.ok(query.reasons.includes("request_transform_missing:normalize-assistant"));
    assert.ok(query.reasons.includes("provider_encoding_snapshot_missing"));
    assert.equal(query.providerLogs?.length, 1);
  }
  const absent = await queryRuntimeTrace({ root }, { ...scope, turnId: undefined, modelCall: "missing" });
  assert.equal(absent.completeness, "unavailable");
  assert.equal(absent.reconstructable, false);
  await new JsonlInvocationLogSink({ root }).append({ ...scope, runId: "run", caller: "agent", logicalCallId: "call",
    requestLogId: "unobserved", requestId: "second", attempt: 2, provider: "test", protocol: "openai", model: "test", stream: false,
    requestBody: '{}', requestBytes: 0, outcome: "success", responseComplete: true,
    startedAt: new Date().toISOString(), completedAt: new Date().toISOString() });
  const missingAttempt = await queryRuntimeTrace({ root }, scope);
  assert.equal(missingAttempt.completeness, "incomplete");
  assert.ok(missingAttempt.reasons.includes("provider_attempt_unobserved"));
  await appendFile(sink.path, '{"type":"record","record":{}}\n');
  const broken = await queryRuntimeTrace({ root }, scope);
  assert.equal(broken.completeness, "incomplete");
  assert.equal(broken.reconstructable, false);
});

test("correlation mode exposes references and cannot claim request reconstruction", async t => {
  const root = await mkdtemp(join(tmpdir(), "runtime-correlation-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const scope = { workspaceId: "w", sessionId: "s", turnId: "t" };
  const observation = new RuntimeObservation(scope, new JsonlRuntimeTraceSink({ root }, scope));
  observation.run(() => {
    new ContextStore([{ role: "user", content: [{ type: "text", text: "content" }] }]);
    observation.record("request", "request.canonical", { request: { secret: "content" } });
    observation.record("lifecycle", "producer.ended");
  });
  await observation.flush();
  const query = await queryRuntimeTrace({ root }, scope);
  assert.equal(query.reconstructable, false);
  assert.ok(query.reasons.includes("snapshots_disabled"));
  assert.ok(!JSON.stringify(query.records).includes('"text":"content"'));
  assert.equal(query.records.find(record => record.name === "request.canonical")?.data.request, undefined);
});

test("disabled trace storage reports unavailable without fabricating history", async () => {
  const query = await queryRuntimeTrace(undefined, { sessionId: "s", turnId: "t" });
  assert.equal(query.completeness, "unavailable");
  assert.equal(query.reconstructable, false);
  assert.deepEqual(query.reasons, ["storage_disabled"]);
});

test("malformed Context snapshots report incomplete evidence without aborting trace queries", async t => {
  const root = await mkdtemp(join(tmpdir(), "runtime-malformed-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const scope = { workspaceId: "w", sessionId: "s", turnId: "t" };
  const sink = new JsonlRuntimeTraceSink({ root }, scope, "snapshot");
  const observation = new RuntimeObservation(scope, sink);
  observation.record("mutation", "context.initialized", { snapshot: { contextId: "context", revision: 0, messages: {} } });
  observation.record("lifecycle", "producer.ended");
  await sink.flush();
  const query = await queryRuntimeTrace({ root }, scope);
  assert.equal(query.completeness, "incomplete");
  assert.equal(query.reconstructable, false);
  assert.ok(query.reasons.includes("context_snapshot_missing:context"));
});

test("replayed and reordered observations deduplicate while real loss stays explicit", async t => {
  const root = await mkdtemp(join(tmpdir(), "runtime-replay-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const scope = { workspaceId: "w", sessionId: "s", turnId: "t" };
  const buffer = new ObservationBuffer(2);
  const records: import("../../../src/agent/runtime/observation/RuntimeObservation.js").RuntimeRecord[] = [];
  const producer = new RuntimeObservation(scope, { emit: record => { records.push(record); buffer.emit(record); } });
  producer.record("lifecycle", "producer.started");
  producer.record("diagnostic", "middle");
  producer.record("lifecycle", "producer.ended");
  const sink = new JsonlRuntimeTraceSink({ root }, scope, "snapshot");
  for (const record of [...records].reverse()) { sink.emit(record); sink.emit(record); }
  const host = new RuntimeObservation(scope, sink);
  host.record("diagnostic", "observation.batch", { ...buffer.snapshot(), producers: [records[0].producerId], ended: true });
  host.record("lifecycle", "producer.ended");
  await sink.flush();
  const complete = await queryRuntimeTrace({ root }, scope);
  assert.equal(complete.records.filter(record => record.producerId === records[0].producerId).length, 3);
  assert.ok(!complete.reasons.includes("producer_overflow"), "a replay gap already collected by the host is not data loss");
  const lostScope = { ...scope, turnId: "lost" };
  const lostSink = new JsonlRuntimeTraceSink({ root }, lostScope, "snapshot");
  for (const record of buffer.snapshot().records) lostSink.emit(record);
  await lostSink.flush();
  const lost = await queryRuntimeTrace({ root }, lostScope);
  assert.equal(lost.completeness, "incomplete");
  assert.ok(lost.reasons.some(reason => reason.startsWith("sequence_gap:")));
  const overflowScope = { ...scope, turnId: "overflow" };
  const overflow = new JsonlRuntimeTraceSink({ root }, overflowScope, "snapshot", 1);
  for (const record of records) overflow.emit(record);
  await overflow.flush();
  const dropped = await queryRuntimeTrace({ root }, overflowScope);
  assert.ok(dropped.reasons.includes("collector_loss"));
  assert.equal(dropped.reconstructable, false);
});
