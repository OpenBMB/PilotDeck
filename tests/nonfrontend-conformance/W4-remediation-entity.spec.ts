import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { RuntimeObservation, type RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { RuntimeEntityStore, type EntityChange } from "../../src/agent/runtime/observation/EntityTracking.js";
import { FileHistoryStore } from "../../src/session/filesystem/FileHistoryStore.js";
import { SubagentProviderRegistry } from "../../src/agent/sub/SubagentProviderRegistry.js";
import { AgentHandle } from "../../src/agent/scope/AgentHandle.js";
import { AgentSession } from "../../src/agent/session/AgentSession.js";
import { TurnRunner } from "../../src/agent/turn/TurnRunner.js";
import { InMemoryTranscriptWriter } from "../../src/session/transcript/InMemoryTranscriptWriter.js";
import { KernelTestLoop } from "../helpers/agentLoopFixture.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";

for (const downstreamFailure of [false, true]) {
  test(`W4 file snapshots and provider lifecycle share original entity sink and release (downstreamFailure=${downstreamFailure})`, async () => {
    const root = await mkdtemp(join(tmpdir(), "W4-entity-"));
    const envelopes: RuntimeRecord[] = [];
    const sink = new RuntimeEntityStore(128, { emit() { if (downstreamFailure) throw new Error("downstream unavailable"); } });
    const observation = new RuntimeObservation({ projectId: "p", sessionId: "s", operationId: "parent" }, {
      emit(record) { envelopes.push(record); sink.emit(record); },
    });
    const release = observation.retainProducer();
    let writes = 0;
    const history = new FileHistoryStore({ backupDir: join(root, "backups"), sessionId: "s", observation,
      onSnapshotRecorded: () => { writes++; },
    });
    const registry = new SubagentProviderRegistry(observation);
    const provider = { name: "provider", capabilities: { continuation: false, depthLimit: true, toolFilter: true }, async run() { return {} as never; } };
    try {
      const file = join(root, "file.txt");
      await writeFile(file, "before");
      await history.trackEdit(file, "snapshot-1");
      await writeFile(file, "after");
      registry.register("provider", provider, { dispose() {} });
      const replacement = registry.replace("provider", provider, { dispose() {} });
      await replacement.previousDisposed;
      assert.equal(registry.get("provider"), provider);
      await history.rewind("snapshot-1");
      assert.equal(await readFile(file, "utf8"), "before");
      await registry.dispose();
      release();
      const before = sink.query({ projectId: "p", sessionId: "s" });
      const changes = before.records.map(record => (record.data.entityChange as unknown as EntityChange).entity.type);
      assert.ok(changes.includes("session.file.snapshot"));
      assert.ok(changes.includes("subagent.provider"));
      const count = before.records.length;
      for (const record of [...envelopes]) observation.accept(record);
      const after = sink.query({ projectId: "p", sessionId: "s" });
      assert.equal(after.records.length, count);
      assert.equal(new Set(after.records.map(record => record.eventId)).size, count);
      assert.deepEqual(after.records, before.records);
      assert.equal(writes, 1, "query and forwarded duplicate observations never commit snapshots");
      assert.equal(after.completeness, downstreamFailure ? "incomplete" : "process_local");
      assert.equal(after.reasons.includes("downstream_failed"), downstreamFailure);
      assert.equal(new Set(envelopes.filter(record => record.name === "producer.ended").map(record => record.eventId)).size, 1);
      const source = sink.source({ projectId: "p", sessionId: "s" });
      const first = await source.read({ scope: source.scope, limit: 1 });
      assert.equal(first.records.length, 1);
      assert.ok(first.nextCursor);
      const next = await source.read({ scope: source.scope, limit: 1, cursor: first.nextCursor });
      assert.notEqual(next.records[0].eventId, first.records[0].eventId);
      assert.deepEqual(sink.query({ projectId: "foreign", sessionId: "s" }).records, []);
    } finally { release(); await registry.dispose(); await rm(root, { recursive: true, force: true }); }
  });
}

for (const downstreamFailure of [false, true]) {
  test(`W4 real Handle TurnRunner and Loop share the provider sink without query effects (downstreamFailure=${downstreamFailure})`, async () => {
    const sink = new RuntimeEntityStore(1024, { emit() { if (downstreamFailure) throw new Error("downstream unavailable"); } });
    const envelopes: RuntimeRecord[] = [];
    const observation = new RuntimeObservation({ projectId: "p", sessionId: "s" }, {
      emit(record) { envelopes.push(record); sink.emit(record); },
    });
    const release = observation.retainProducer();
    let sends = 0;
    const config = { provider: "test", model: "test", cwd: "/tmp", permissionMode: "default" as const,
      permissionContext: createDefaultPermissionContext({ cwd: "/tmp", canPrompt: false }) };
    const loop = new KernelTestLoop(config, { ports: {
      model: { async prepare({ request }) { return { request, provider: "test", model: "test" }; },
        async *stream() { sends++; yield { type: "text_delta", text: "done" }; yield { type: "message_end", finishReason: "stop" }; } },
      tools: { list: () => [], executeAll: async () => assert.fail("no tools expected") },
    } });
    const transcript = new InMemoryTranscriptWriter();
    const handle = new AgentHandle(new AgentSession({ sessionId: "s", turnRunner: new TurnRunner(loop, transcript) }), { observation });
    const registry = new SubagentProviderRegistry(observation);
    try {
      registry.register("peer", { name: "peer", capabilities: { continuation: false, depthLimit: true, toolFilter: true },
        async run() { return {} as never; } }, { dispose() {} });
      for await (const _event of handle.submit({ type: "text", text: "hello" }, { turnId: "t", observation })) {}
      assert.equal(sends, 1);
      assert.equal(transcript.entries.filter(entry => entry.type === "turn_result").length, 1);
      await handle.dispose();
      await registry.dispose();
      release();
      const before = sink.query({ projectId: "p", sessionId: "s" });
      const types = before.records.map(record => (record.data.entityChange as unknown as EntityChange).entity.type);
      assert.ok(types.includes("agent.handle"));
      assert.ok(types.includes("host.unit.invocation"));
      assert.ok(before.records.some(record => record.correlation.unitId?.startsWith("host.turn.")));
      assert.ok(before.records.some(record => record.correlation.unitId?.startsWith("loop.commit.")));
      assert.ok(types.includes("subagent.provider"));
      for (const record of [...envelopes]) observation.accept(record);
      const after = sink.query({ projectId: "p", sessionId: "s" });
      assert.deepEqual(after.records, before.records);
      assert.equal(new Set(after.records.map(record => record.eventId)).size, after.records.length);
      assert.equal(sends, 1);
      assert.equal(transcript.entries.filter(entry => entry.type === "turn_result").length, 1);
      assert.equal(after.completeness, downstreamFailure ? "incomplete" : "process_local");
      assert.equal(after.reasons.includes("downstream_failed"), downstreamFailure);
      assert.equal(new Set(envelopes.filter(record => record.name === "producer.ended").map(record => record.eventId)).size, 1);
      assert.deepEqual(sink.query({ projectId: "foreign", sessionId: "s" }).records, []);
    } finally { release(); await handle.dispose(); await registry.dispose(); }
  });
}
