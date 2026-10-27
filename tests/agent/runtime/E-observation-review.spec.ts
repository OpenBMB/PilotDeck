import assert from "node:assert/strict";
import { appendFile, mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { ContextStore } from "../../../src/agent/runtime/context/ContextStore.js";
import { ObservationBuffer } from "../../../src/agent/runtime/observation/ObservationBuffer.js";
import { RuntimeObservation, observeGenerator, type RuntimeRecord } from "../../../src/agent/runtime/observation/RuntimeObservation.js";
import type { RuntimeObservationSink } from "../../../src/agent/runtime/observation/RuntimeObservation.js";
import { JsonlRuntimeTraceSink, queryRuntimeTrace } from "../../../src/agent/runtime/observation/TraceStore.js";
import { ContentAddressedWorkspaceSnapshotRecorder, invocationLogPath, JsonlInvocationLogSink, type InvocationLogRecord } from "../../../src/storage/invocationStorage.js";
import { runTraceCli } from "../../../src/cli/traceCli.js";

const scope = { workspaceId: "w", sessionId: "s", turnId: "t" };

function invocation(): InvocationLogRecord {
  return { ...scope, runId: "run", caller: "agent", logicalCallId: "call", requestLogId: "log", requestId: "request",
    attempt: 1, provider: "test", protocol: "openai", model: "test", stream: false,
    requestBody: '{"messages":[]}', requestBytes: 15, outcome: "success", responseComplete: true,
    startedAt: new Date(0).toISOString(), completedAt: new Date(0).toISOString() };
}

test("E generator closure drains all cleanup yields in scope before releasing", async () => {
  const observation = new RuntimeObservation();
  let finish!: () => void;
  const barrier = new Promise<void>(resolve => { finish = resolve; });
  const steps: string[] = [];
  async function* generate() {
    try { yield "progress"; } finally {
      assert.equal(RuntimeObservation.current(), observation);
      steps.push("entered");
      yield "cleanup-progress";
      await barrier;
      steps.push("drained");
      yield "cleanup-complete";
      steps.push("closed");
    }
  }
  const stream = observeGenerator(observation, generate());
  await stream.next();
  let closed = false;
  const closing = stream.return(undefined as never).then(() => { closed = true; });
  await new Promise(resolve => setImmediate(resolve));
  try { assert.equal(closed, false); } finally { finish(); await closing; }
  assert.deepEqual(steps, ["entered", "drained", "closed"]);
  assert.equal(RuntimeObservation.current(), undefined);
});

test("E generator cleanup errors after a cleanup yield remain observable", async () => {
  const failure = new Error("cleanup failed");
  async function* generate() {
    try { yield 1; } finally { yield 2; throw failure; }
  }
  const stream = observeGenerator(new RuntimeObservation(), generate());
  await stream.next();
  await assert.rejects(stream.return(undefined as never), error => error === failure);
});

test("E producer end includes losses from child and remote scopes", () => {
  const records: RuntimeRecord[] = [];
  const observation = new RuntimeObservation({}, { emit(record) {
    if (record.name === "lost") throw new Error("sink failed");
    records.push(record);
  } });
  const release = observation.retainProducer();
  observation.child().record("diagnostic", "lost");
  observation.remote(observation.correlation).record("diagnostic", "lost");
  release();
  assert.equal(records.at(-1)?.data.droppedRecords, 2);
  assert.equal(observation.droppedRecords, 2);
});

test("E invocation append fixes its input before waiting in the write queue", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-invocation-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const sink = new JsonlInvocationLogSink({ root });
  const record = invocation();
  sink.stage(record);
  const writing = sink.append(record);
  record.requestBody = '{"changed":true}';
  record.sessionId = "other";
  await writing;
  const saved = JSON.parse(await readFile(invocationLogPath({ root }, scope.workspaceId, scope.sessionId), "utf8"));
  assert.equal(saved.requestBody, '{"messages":[]}');
  assert.equal(saved.sessionId, scope.sessionId);
});

test("E malformed event data degrades trace queries without crashing", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-malformed-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const gaps of [[null], [{ producerId: "p", from: 2, through: 1 }], "wrong"]) {
    const turnId = `gap-${typeof gaps}-${JSON.stringify(gaps)}`;
    const sink = new JsonlRuntimeTraceSink({ root }, { ...scope, turnId }, "snapshot");
    const observation = new RuntimeObservation(scope, sink);
    observation.record("diagnostic", "observation.batch", { gaps });
    observation.record("lifecycle", "producer.ended");
    await sink.flush();
    const query = await queryRuntimeTrace({ root }, { ...scope, turnId });
    assert.equal(query.completeness, "incomplete");
    assert.ok(query.reasons.includes("invalid_observation_batch"), JSON.stringify(query.reasons));
  }
});

test("E correlation collector strips nested batch copies and tolerates malformed snapshots", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-project-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const buffer = new ObservationBuffer();
  const producer = new RuntimeObservation(scope, buffer);
  producer.record("request", "request.canonical", { request: { messages: [{ content: "body" }] } });
  const sink = new JsonlRuntimeTraceSink({ root }, scope);
  const host = new RuntimeObservation(scope, sink);
  host.record("diagnostic", "observation.batch", { ...buffer.snapshot(), ended: true });
  host.record("mutation", "context.initialized", { snapshot: { contextId: "c", messages: {} } });
  host.record("lifecycle", "producer.ended");
  await host.flush();
  const text = await readFile(sink.path, "utf8");
  assert.ok(!text.includes('"body"'));
  const query = await queryRuntimeTrace({ root }, scope);
  assert.ok(query.reasons.some(reason => reason.startsWith("context_snapshot_missing:")));
});

test("E reconstruction rejects a canonical request without its exact Context revision", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-context-reconstruction-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const variant of ["missing-id", "negative-revision", "invalid-request", "invalid-message", "wrong-append", "wrong-source"]) {
    const sink = new JsonlRuntimeTraceSink({ root }, { ...scope, turnId: variant }, "snapshot");
    const observation = new RuntimeObservation(scope, sink);
    observation.run(() => {
      const context = new ContextStore([{ role: "user", content: [{ type: "text", text: "original" }] }]);
      const snapshot = context.snapshot();
      if (variant === "invalid-message") observation.record("mutation", "context.initialized", {
        snapshot: { contextId: snapshot.contextId, revision: 0, messages: [{ messageId: "bad", version: 1, value: [] }] },
      });
      if (variant === "wrong-append") observation.record("mutation", "operation.applied", {
        receipt: { contextId: snapshot.contextId, beforeRevision: 0, afterRevision: 1 },
        operation: { type: "append", messages: [{ role: "user", content: [{ type: "text", text: "new" }] }] },
        snapshot: { ...snapshot, revision: 1, messages: snapshot.messages },
      });
      observation.record("request", "request.canonical", {
        request: variant === "invalid-request" ? true : { messages: context.messages() },
        contextId: variant === "missing-id" ? undefined : snapshot.contextId,
        revision: variant === "negative-revision" ? -1 : variant === "wrong-append" ? 1 : 0,
        logicalCallId: "call",
        sources: variant === "wrong-source" ? [{ messageId: "absent", version: 1 }] : snapshot.messages.map(({ messageId, version }) => ({ messageId, version })),
      });
      observation.record("request", "provider.attempt.started", { requestLogId: "log", logicalCallId: "call" },
        { ...observation.correlation, logicalCallId: "call", requestId: "request", attempt: 1 });
      observation.record("lifecycle", "producer.ended");
    });
    await new JsonlInvocationLogSink({ root }).append(invocation());
    await sink.flush();
    const query = await queryRuntimeTrace({ root }, { ...scope, turnId: variant });
    assert.equal(query.reconstructable, false, `${variant}: ${JSON.stringify(query.reasons)}`);
  }
});

test("E trace identity and producer conflicts remain incomplete", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-conflicts-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const records: RuntimeRecord[] = [];
  const observation = new RuntimeObservation(scope, { emit: record => { records.push(record); } });
  observation.record("diagnostic", "first");
  observation.record("lifecycle", "producer.ended");
  const sink = new JsonlRuntimeTraceSink({ root }, scope, "snapshot");
  for (const record of records) sink.emit(record);
  sink.emit({ ...records[0], name: "conflicting" });
  sink.emit({ ...records[0], eventId: "another" });
  await sink.flush();
  await appendFile(sink.path, "{broken\n");
  const query = await queryRuntimeTrace({ root }, scope);
  assert.equal(query.completeness, "incomplete");
  assert.ok(query.reasons.includes("event_identity_conflict"));
  assert.ok(query.reasons.includes("producer_sequence_conflict"));
  assert.ok(query.reasons.includes("invalid_trace_entry"));
});

test("E observation sink implementations preserve the same caller contract", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-sink-contract-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const buffer = new ObservationBuffer(4);
  const jsonl = new JsonlRuntimeTraceSink({ root }, scope, "snapshot", 4);
  const implementations: Array<{ sink: RuntimeObservationSink; read(): Promise<RuntimeRecord[]> }> = [
    { sink: buffer, read: async () => buffer.snapshot().records },
    { sink: jsonl, read: async () => (await queryRuntimeTrace({ root }, scope)).records },
  ];
  for (const implementation of implementations) {
    const observation = new RuntimeObservation(scope, implementation.sink);
    const fields = { before: { revision: 1 }, after: { revision: 2 }, reason: "contract-test" };
    observation.record("diagnostic", "contract-event", fields);
    fields.before.revision = 9;
    observation.record("lifecycle", "producer.ended");
    await observation.flush();
    const records = await implementation.read();
    assert.deepEqual(records.map(record => record.producerSequence), [1, 2]);
    assert.equal(records[0].name, "contract-event");
    assert.deepEqual(records[0].data, { before: { revision: 1 }, after: { revision: 2 }, reason: "contract-test" });
    assert.equal(records[0].correlation.sessionId, scope.sessionId);
  }
});

test("E records following a producer end do not falsely prove the final tail", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-tail-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const sink = new JsonlRuntimeTraceSink({ root }, scope, "snapshot");
  const observation = new RuntimeObservation(scope, sink);
  observation.record("lifecycle", "producer.ended");
  observation.record("diagnostic", "late");
  await sink.flush();
  const query = await queryRuntimeTrace({ root }, scope);
  assert.equal(query.completeness, "incomplete");
  assert.ok(query.reasons.some(reason => reason.startsWith("producer_end_missing:")));
});

test("E valid append and replacement history retains reconstruction for all query selectors", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-chain-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const sink = new JsonlRuntimeTraceSink({ root }, scope, "snapshot");
  const observation = new RuntimeObservation(scope, sink);
  let messageId = "";
  observation.run(() => {
    const context = new ContextStore([{ role: "user", content: [{ type: "text", text: "first" }] }]);
    context.apply({ type: "append", messages: [{ role: "assistant", content: [{ type: "text", text: "second" }] }] },
      { operationId: "append", actor: "E", reason: "append" }, 0);
    const prior = context.snapshot();
    context.apply({ type: "replace", messages: context.messages(), sources: prior.messages.map((message, outputIndex) => ({
      outputIndex, sources: [{ messageId: message.messageId, version: message.version }],
    })) }, { operationId: "replace", actor: "E", reason: "replace" }, 1);
    const snapshot = context.snapshot();
    messageId = snapshot.messages[0].messageId;
    observation.record("request", "request.canonical", { request: { messages: context.messages() },
      contextId: snapshot.contextId, revision: snapshot.revision, logicalCallId: "call",
      sources: snapshot.messages.map(({ messageId, version }) => ({ messageId, version })) },
      { ...observation.correlation, logicalCallId: "call", contextId: snapshot.contextId, contextRevision: snapshot.revision });
    observation.record("request", "provider.attempt.started", { requestLogId: "log", logicalCallId: "call" },
      { ...observation.correlation, logicalCallId: "call", requestId: "request", attempt: 1 });
    observation.record("lifecycle", "producer.ended");
  });
  await new JsonlInvocationLogSink({ root }).append(invocation());
  await sink.flush();
  for (const selector of [{ turnId: scope.turnId }, { modelCall: "call" }, { messageId }]) {
    const query = await queryRuntimeTrace({ root }, { sessionId: scope.sessionId, workspaceId: scope.workspaceId, ...selector });
    assert.equal(query.reconstructable, true, JSON.stringify(query.reasons));
  }
});

test("E legacy snapshot cache keeps workspace identity distinct", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-legacy-scope-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const workspaceDir = join(root, "empty-workspace");
  await mkdir(workspaceDir);
  const recorder = new ContentAddressedWorkspaceSnapshotRecorder({ root: join(root, "storage") });
  const first = await recorder.capturePreUser({ ...scope, workspaceDir, runId: "r" });
  const second = await recorder.capturePreUser({ ...scope, workspaceId: "other", workspaceDir, runId: "r" });
  assert.equal(first.state, "committed");
  assert.equal(second.state, "committed");
  assert.notEqual(first.snapshotId, second.snapshotId);
  assert.ok(second.manifestPath?.includes("/workspaces/other/"));
});

test("E CLI rejects ambiguous selectors and supports disabled storage text and JSON", async () => {
  for (const argv of [[], ["wrong"], ["query"], ["query", "--session", "s", "--turn", "t", "--message", "m"],
    ["query", "--session", "s", "--turn", "t", "--turn", "u"], ["query", "--session", "s", "--turn"],
    ["query", "--session", "s", "--turn", "t", "--format", "yaml"], ["query", "--unknown", "x"]]) {
    await assert.rejects(runTraceCli(argv));
  }
  const originalRoot = process.env.PILOTDECK_STORAGE_ROOT;
  const originalWrite = process.stdout.write;
  let output = "";
  try {
    delete process.env.PILOTDECK_STORAGE_ROOT;
    process.stdout.write = ((chunk: string | Uint8Array) => { output += chunk.toString(); return true; }) as typeof process.stdout.write;
    await runTraceCli(["query", "--session", "s", "--turn", "t", "--format", "json"]);
    assert.equal(JSON.parse(output).completeness, "unavailable");
    output = "";
    await runTraceCli(["query", "--session", "s", "--model-call", "call"]);
    assert.match(output, /storage_disabled/);
  } finally {
    process.stdout.write = originalWrite;
    if (originalRoot === undefined) delete process.env.PILOTDECK_STORAGE_ROOT;
    else process.env.PILOTDECK_STORAGE_ROOT = originalRoot;
  }
});

test("E alternating producers keep buffer records and loss metadata bounded and isolated", () => {
  assert.throws(() => new ObservationBuffer(0));
  const buffer = new ObservationBuffer(2);
  const producers = [new RuntimeObservation({}, buffer), new RuntimeObservation({}, buffer)];
  for (let i = 0; i < 10; i++) producers[i % 2].record("diagnostic", "event", { i });
  const snapshot = buffer.snapshot();
  assert.equal(snapshot.records.length, 2);
  assert.equal(snapshot.gaps.length, 2);
  assert.equal(snapshot.historyLost, true);
  (snapshot.records[0].data as Record<string, unknown>).changed = true;
  snapshot.gaps.pop();
  assert.equal(buffer.snapshot().records[0].data.changed, undefined);
  assert.equal(buffer.snapshot().gaps.length, 2);
});
