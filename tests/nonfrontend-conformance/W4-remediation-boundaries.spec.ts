import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile, utimes } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import test from "node:test";
import { FileHistoryStore, type FileHistorySnapshotRecordedEntry } from "../../src/session/filesystem/FileHistoryStore.js";
import { SubagentProviderRegistry } from "../../src/agent/sub/SubagentProviderRegistry.js";
import { SUBAGENT_DEFINITIONS } from "../../src/agent/sub/builtinSubagentTypes.js";
import { AgentLoopSidecarServer } from "../../src/agent/modules/transport/agentLoopSidecarServer.js";
import { InProcessModuleAdapter } from "../../src/agent/modules/transport/moduleRuntime.js";
import type { ModuleOutcome, ModuleResponse, ModuleExecuteRequest } from "../../src/agent/modules/protocol.js";
import { AgentLoopExtensionRegistry, type AgentLoopExtension } from "../../src/agent/modules/transport/agentLoopExtensions.js";
import { AgentHandle } from "../../src/agent/scope/AgentHandle.js";
import { AgentSession } from "../../src/agent/session/AgentSession.js";
import { TurnRunner } from "../../src/agent/turn/TurnRunner.js";
import { InMemoryTranscriptWriter } from "../../src/session/transcript/InMemoryTranscriptWriter.js";
import { RuntimeObservation, type RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";

for (const structural of [false, true]) {
  test(`W4 F01 replay and older snapshot update preserve retained backup bytes (structural=${structural})`, async () => {
    const root = await mkdtemp(join(tmpdir(), "W4-replay-"));
    const blobs = new Map<string, Uint8Array>();
    const records: FileHistorySnapshotRecordedEntry[] = [];
    const options = {
      backupDir: join(root, "backups"),
      ...(structural ? { backupStorage: {
        write: (key: string, bytes: Uint8Array) => { blobs.set(key, Uint8Array.from(bytes)); },
        read: async (key: string) => blobs.get(key),
        delete: (key: string) => { blobs.delete(key); },
      } } : {}),
      onSnapshotRecorded: (entry: FileHistorySnapshotRecordedEntry) => { records.push(structuredClone(entry)); },
    };
    try {
      const file = join(root, "file.txt");
      const store = new FileHistoryStore(options);
      await writeFile(file, "zero");
      await store.trackEdit(file, "m1");
      await writeFile(file, "one");
      await store.trackEdit(file, "m1");
      await store.trackEdit(file, "m2");
      const resumed = new FileHistoryStore(options);
      resumed.replayFromTranscript([...records]);
      await writeFile(file, "two");
      await resumed.trackEdit(file, "m3");
      await writeFile(file, "three");
      await utimes(file, new Date(2_000_000_000_000), new Date(2_000_000_000_000));
      await resumed.makeSnapshot("m1");
      const versions = resumed.getState().snapshots.map(snapshot => snapshot.trackedFileBackups[file].version);
      assert.deepEqual(versions, [4, 2, 3]);
      await resumed.rewind("m2");
      assert.equal(await readFile(file, "utf8"), "one");
      await resumed.rewind("m3");
      assert.equal(await readFile(file, "utf8"), "two");
      await resumed.rewind("m1");
      assert.equal(await readFile(file, "utf8"), "three");
    } finally { await rm(root, { recursive: true, force: true }); }
  });
}

test("W4 F02 same-object replacement refuses before publishing or disposing", async () => {
  const registry = new SubagentProviderRegistry();
  const cleaned: string[] = [];
  const provider = { name: "shared", capabilities: { continuation: false, depthLimit: true, toolFilter: true }, async run() { return {} as never; } };
  const original = registry.register("shared", provider, { dispose: () => { cleaned.push("old"); } });
  try {
    assert.throws(() => registry.replace("shared", provider, { dispose: () => { cleaned.push("new"); } }), /same object/);
    assert.equal(registry.get("shared"), provider);
    assert.equal(original.active, true);
    assert.equal(original.generation, 1);
    assert.deepEqual(cleaned, []);
  } finally { await registry.dispose(); }
  assert.deepEqual(cleaned, ["old"]);
});

test("W4 F02 distinct-object replacement remains generation-safe and drains the old lease", async () => {
  const registry = new SubagentProviderRegistry();
  const cleaned: string[] = [];
  const oldProvider = { name: "shared", capabilities: { continuation: false, depthLimit: true, toolFilter: true }, async run() { return {} as never; } };
  const newProvider = { name: "shared", capabilities: { continuation: false, depthLimit: true, toolFilter: true }, async run() { return {} as never; } };
  registry.register("shared", oldProvider, { dispose: () => { cleaned.push("old"); } });
  const run = await registry.start("shared", {
    definition: SUBAGENT_DEFINITIONS.explore, directive: "inspect", parentConfig: {} as never,
    parentDependencies: {} as never, parentSessionId: "p", parentTurnId: "t", subagentSessionId: "s", subagentId: "c",
  });
  const replacement = registry.replace("shared", newProvider, { dispose: () => { cleaned.push("new"); } });
  try {
    assert.equal(registry.get("shared"), newProvider);
    assert.deepEqual(cleaned, []);
    await run.dispose();
    await replacement.previousDisposed;
    assert.deepEqual(cleaned, ["old"]);
    assert.equal(replacement.registration.active, true);
  } finally { await run.dispose(); await registry.dispose(); }
  assert.deepEqual(cleaned, ["old", "new"]);
});

test("W4 F03 handshake admission is connection-local and permits execution after negotiation", async () => {
  let calls = 0;
  const server = new AgentLoopSidecarServer(() => { calls++; throw new Error("factory sentinel"); });
  async function exchange(methods: string[]) {
    const input = new PassThrough();
    const output = new PassThrough();
    let data = "";
    output.on("data", chunk => { data += chunk; });
    const serving = server.serve(input, output);
    input.end(methods.map((method, index) => JSON.stringify({ kind: "request", method,
      messageId: `${method}-${index}`, payload: {}, ...(method === "execute" ? {
        runId: `r-${calls}`, operationId: `o-${calls}`, requestId: `q-${calls}`,
      } : {}),
    })).join("\n") + "\n");
    try { await serving; return data.trim().split("\n").map(line => JSON.parse(line)); }
    finally { input.destroy(); output.destroy(); }
  }
  try {
    const first = await exchange(["hello", "capabilities", "execute"]);
    assert.equal(calls, 1);
    assert.equal(first.find(message => message.inReplyTo === "execute-2")?.code === "HANDSHAKE_REQUIRED", false);
    const second = await exchange(["execute"]);
    assert.equal(calls, 1);
    assert.equal(second.find(message => message.inReplyTo === "execute-0")?.code, "HANDSHAKE_REQUIRED");
    const reordered = await exchange(["capabilities", "hello", "execute"]);
    assert.equal(calls, 1);
    assert.equal(reordered.find(message => message.inReplyTo === "execute-2")?.code, "HANDSHAKE_REQUIRED");
  } finally { await server.close(); }
});

const request: ModuleExecuteRequest = { kind: "request", messageId: "execute", method: "execute",
  runId: "r", operationId: "o", requestId: "q", payload: {} };
async function collect<T>(iterable: AsyncIterable<T>): Promise<T[]> { const result: T[] = []; for await (const item of iterable) result.push(item); return result; }

for (const profile of ["unary", "streaming"] as const) {
  for (const outcome of ["completed", "failed", "cancelled", "result_unknown"] as ModuleOutcome[]) {
    test(`W4 F05 ${profile} ${outcome} duplicates preserve original status and dispatch once`, async () => {
      let effects = 0;
      const adapter = new InProcessModuleAdapter({
        capabilities: { capabilitiesVersion: "2.0", methods: [{ name: "execute", enabled: true, profiles: [profile] }] },
        async *execute() { effects++; yield { eventType: "done", payload: {}, final: true, outcome }; },
      }, { moduleId: "w4" });
      await collect(adapter.execute(request));
      const status = () => adapter.status({ kind: "request", messageId: "status", method: "status", requestId: "q" }).payload;
      const before = status();
      for (const duplicate of [request, { ...request, requestId: "q2" }]) {
        const rejected = await collect(adapter.execute(duplicate));
        assert.equal((rejected[0] as ModuleResponse).code, "OPERATION_ALREADY_EXISTS");
      }
      const collision = await collect(adapter.execute({ ...request, operationId: "other" }));
      assert.equal((collision[0] as ModuleResponse).code, "OPERATION_IDENTITY_MISMATCH");
      const wrongRun = await collect(adapter.execute({ ...request, runId: "foreign" }));
      assert.equal((wrongRun[0] as ModuleResponse).code, "OPERATION_IDENTITY_MISMATCH");
      assert.equal(effects, 1);
      assert.deepEqual(status(), before);
    });
  }
}

test("W4 F05 an active streaming operation rejects reentry before invoking the handler", async () => {
  let effects = 0;
  const adapter = new InProcessModuleAdapter({
    capabilities: { capabilitiesVersion: "2.0", methods: [{ name: "execute", enabled: true, profiles: ["streaming"] }] },
    async *execute() { effects++; yield { eventType: "done", payload: {}, final: true, outcome: "completed" }; },
  }, { moduleId: "w4" });
  const first = adapter.execute(request);
  await first.next();
  assert.equal(effects, 0);
  const rejected = await collect(adapter.execute({ ...request, requestId: "q2" }));
  assert.equal((rejected[0] as ModuleResponse).code, "OPERATION_ALREADY_EXISTS");
  await collect(first);
  assert.equal(effects, 1);
});

test("W4 F06 all disposal callers observe the same reverse-order cleanup failure", async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const order: string[] = [];
  const failure = new Error("cleanup failed");
  const registry = new AgentLoopExtensionRegistry(["a", "b"].map((key): AgentLoopExtension => ({ key, parseInput: value => value,
    bindTurn: (_value, context) => ({ modules: context.modules, async dispose() {
      order.push(key); if (key === "b") { await gate; throw failure; }
    } }),
  })));
  const binding = await registry.bindTurn({ turn: { sessionId: "s", turnId: "t", messages: [] }, extensions: { a: {}, b: {} } }, {
    turn: { sessionId: "s", turnId: "t", runId: "r", operationId: "o" }, modules: {} as never,
  });
  const first = binding.dispose!() as Promise<void>;
  const second = binding.dispose!() as Promise<void>;
  assert.equal(first, second);
  const settled = Promise.allSettled([first, second]);
  await Promise.resolve();
  assert.deepEqual(order, ["b"]);
  release();
  const results = await settled;
  assert.deepEqual(order, ["b", "a"]);
  assert.equal(results[0].status, "rejected");
  assert.equal(results[1].status, "rejected");
  if (results[0].status === "rejected" && results[1].status === "rejected") {
    assert.equal(results[0].reason, results[1].reason);
    assert.deepEqual(results[0].reason.errors, [failure]);
  }
  await assert.rejects(binding.dispose!() as Promise<void>, AggregateError);
  assert.deepEqual(order, ["b", "a"]);
});

for (const outcome of ["success", "failure", "preaborted", "disposed"] as const) {
  test(`W4 F04 compaction observation releases once (${outcome})`, async () => {
    const records: RuntimeRecord[] = [];
    const session = new AgentSession({ sessionId: "s", turnRunner: new TurnRunner({
      snapshotFileState: () => ({}), async *run() { throw new Error("unused"); },
    }, new InMemoryTranscriptWriter()) });
    session.compact = async ({ abortSignal }) => {
      if (outcome === "failure") throw new Error("summary failed");
      abortSignal?.throwIfAborted();
      return {} as never;
    };
    const handle = new AgentHandle(session);
    if (outcome === "disposed") await handle.dispose();
    const invoke = async () => await handle.compact({ observation: new RuntimeObservation({}, { emit: record => records.push(record) }),
      ...(outcome === "preaborted" ? { abortSignal: AbortSignal.abort() } : {}),
    });
    try {
      if (outcome === "success") await invoke();
      else await assert.rejects(invoke);
      assert.equal(records.filter(record => record.name === "producer.started").length, 1);
      assert.equal(records.filter(record => record.name === "producer.ended").length, 1);
    } finally { await handle.dispose(); }
  });
}
