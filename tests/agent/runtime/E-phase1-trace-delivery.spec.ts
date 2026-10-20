import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { JsonlRuntimeTraceSink } from "../../../src/agent/runtime/observation/TraceStore.js";
import type { RuntimeRecord } from "../../../src/agent/runtime/observation/RuntimeObservation.js";

function record(sequence: number): RuntimeRecord {
  return {
    schemaVersion: 1, eventId: `event-${sequence}`, producerId: "producer", producerSequence: sequence,
    timestamp: new Date().toISOString(), kind: "request", name: "model.auxiliary.completed",
    correlation: { traceId: "trace", spanId: "span", operationId: "operation" },
    data: { request: { secret: "request content" }, accounting: { invocationId: `invocation-${sequence}` } },
  };
}

for (const mode of ["correlation", "snapshot"] as const) {
  test(`strict trace ${mode} delivery waits for its append on the original ordered tail`, async t => {
    const root = await mkdtemp(join(tmpdir(), "E-trace-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    const sink = new JsonlRuntimeTraceSink({ root }, { workspaceId: "w", sessionId: "s", turnId: "t" }, mode);
    const input = record(2);
    sink.emit(record(1));
    const delivering = sink.deliver(input);
    (input.data.accounting as { invocationId: string }).invocationId = "mutated";
    await delivering;
    const lines = (await readFile(sink.path, "utf8")).trim().split("\n").map(line => JSON.parse(line));
    assert.deepEqual(lines.map(line => line.record.producerSequence), [1, 2]);
    assert.equal(lines[1].record.data.accounting.invocationId, "invocation-2");
    assert.equal(Boolean(lines[1].record.data.request), mode === "snapshot");
    assert.equal(lines[1].record.correlation.operationId, "operation");
  });
}

test("strict trace overflow rejects instead of acknowledging a dropped record and retains gap evidence", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-trace-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const sink = new JsonlRuntimeTraceSink({ root }, { workspaceId: "w", sessionId: "s", turnId: "t" }, "correlation", 1);
  const first = sink.deliver(record(1));
  await assert.rejects(sink.deliver(record(2)), { code: "RUNTIME_TRACE_CAPACITY_EXCEEDED" });
  await first;
  await sink.flush();
  const lines = (await readFile(sink.path, "utf8")).trim().split("\n").map(line => JSON.parse(line));
  assert.equal(lines.filter(line => line.type === "record").length, 1);
  assert.deepEqual(lines[1].gaps, [{ producerId: "producer", from: 2, through: 2, reason: "collector_overflow" }]);
});

test("strict trace propagates filesystem failure and recovers the same tail for later delivery", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-trace-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const obstruction = join(root, "blocked");
  await writeFile(obstruction, "file blocks mkdir");
  const sink = new JsonlRuntimeTraceSink({ root: obstruction }, { workspaceId: "w", sessionId: "s", turnId: "t" });
  await assert.rejects(sink.deliver(record(1)), (error: NodeJS.ErrnoException) => {
    assert.ok(["ENOTDIR", "EEXIST"].includes(error.code!));
    assert.equal(error.syscall, "mkdir");
    return true;
  });
  await rm(obstruction);
  await sink.deliver(record(2));
  const stored = JSON.parse((await readFile(sink.path, "utf8")).trim());
  assert.equal(stored.record.producerSequence, 2);
});

test("strict trace preserves original projection error even when failure reporting throws", async t => {
  const root = await mkdtemp(join(tmpdir(), "E-trace-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const sink = new JsonlRuntimeTraceSink({ root }, { workspaceId: "w", sessionId: "s", turnId: "t" });
  const original = new Error("original data getter");
  const input = { ...record(1), data: { get accounting() { throw original; } } };
  t.mock.method(process.stderr, "write", () => { throw new Error("logger unavailable"); });
  await assert.rejects(sink.deliver(input), error => error === original);
});
