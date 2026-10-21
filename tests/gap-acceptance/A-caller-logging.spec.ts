import assert from "node:assert/strict";
import fs from "node:fs/promises";
import nativeFs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test, { type TestContext } from "node:test";
import { JsonlSessionPersistence } from "../../src/session/persistence/JsonlSessionPersistence.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { commitTranscript } from "../../src/agent/runtime/context/CommitReceipt.js";
import { commitLoopPluginStateHistory, readLoopPluginStateHistory } from "../../src/session/plugins/LoopPluginStateHistory.js";
import { TurnRunner, type AgentLoopRunner } from "../../src/agent/turn/TurnRunner.js";
import { RuntimeObservation, type RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import type { AgentTurnResult } from "../../src/agent/protocol/result.js";

type Log = { operation: string; level: string; error: { name?: string; code?: string }; sessionId?: string; turnId?: string; entryId?: string };
const timestamp = "2026-10-21T00:00:00.000Z";
function capture(t: TestContext, broken = false) {
  const logs: Log[] = []; let writes = 0; let fallback = 0;
  t.mock.method(process.stderr, "write", ((value: unknown) => {
    writes++;
    if (broken) throw new Error("stderr unavailable");
    for (const line of String(value).split("\n").filter(Boolean)) {
      try { const log = JSON.parse(line); if (log.operation) logs.push(log); } catch { /* Ignore unrelated diagnostics. */ }
    }
    return true;
  }) as typeof process.stderr.write);
  const terminal = t.mock.method(nativeFs, "writeSync", ((fd: number, value: unknown) => {
    assert.equal(fd, 2); assert.equal(value, "[catch-log] diagnostic output failed\n"); fallback++;
    if (broken) throw new Error("terminal unavailable");
    return String(value).length;
  }) as typeof nativeFs.writeSync);
  syncBuiltinESMExports();
  t.after(() => { terminal.mock.restore(); syncBuiltinESMExports(); });
  return { logs, writes: () => writes, fallback: () => fallback };
}
async function directory(t: TestContext) {
  const root = await fs.mkdtemp(join(tmpdir(), "A-caller-log-"));
  t.after(() => fs.rm(root, { recursive: true, force: true })); return root;
}
function turn(): AgentTurnResult {
  return { type: "success", sessionId: "session", turnId: "turn", stopReason: "completed", usage: {},
    permissionDenials: [], turns: 1, startedAt: timestamp, completedAt: timestamp };
}

for (const cleanup of ["success", "ENOENT", "EACCES"] as const) {
  test(`upgrade caller logs publication cleanup and tail accurately, cleanup=${cleanup}`, async t => {
    const root = await directory(t); const path = join(root, "history.jsonl");
    const bytes = JSON.stringify({ type: "session_metadata", sessionId: "session", turnId: "turn", sequence: 1,
      entryId: "original", createdAt: timestamp, metadata: { title: "private" } }) + "\n";
    await fs.writeFile(path, bytes);
    const output = capture(t); const failure = Object.assign(new Error("private publication message"), { code: "PUBLISH_FAILED" });
    const rename = t.mock.method(fs, "rename", async () => { throw failure; });
    const unlinkOriginal = fs.unlink;
    const unlink = t.mock.method(fs, "unlink", async (path: Parameters<typeof fs.unlink>[0]) => {
      if (cleanup === "success") return unlinkOriginal(path);
      throw Object.assign(new Error("private cleanup"), { code: cleanup });
    });
    syncBuiltinESMExports();
    const persistence = new JsonlSessionPersistence({ path });
    try {
      await assert.rejects(persistence.upgradeFormat(), error => error === failure);
      await persistence.flush();
      const relevant = output.logs.filter(log => log.operation.startsWith("session.persistence.upgradeFormat"));
      assert.deepEqual(relevant.map(log => [log.operation, log.level, log.error.code]), [
        ["session.persistence.upgradeFormat", "warn", "PUBLISH_FAILED"],
        ...(cleanup === "success" ? [] : [["session.persistence.upgradeFormat.cleanup", cleanup === "ENOENT" ? "debug" : "warn", cleanup]]),
        ["session.persistence.upgradeFormat.tail", "warn", "PUBLISH_FAILED"],
      ]);
      for (const log of relevant) { assert.equal(log.sessionId, undefined); assert.equal(log.turnId, undefined); }
      assert.equal(JSON.stringify(relevant).includes("private"), false);
      assert.equal(await fs.readFile(path, "utf8"), bytes);
      const backup = (await fs.readdir(root)).find(name => name.endsWith(".backup")); assert.ok(backup);
      assert.equal(await fs.readFile(join(root, backup), "utf8"), bytes);
    } finally {
      rename.mock.restore(); unlink.mock.restore(); syncBuiltinESMExports(); await persistence.close();
    }
  });
}

test("upgrade publication cleanup and tail preserve original failure when stderr and terminal fallback both fail", async t => {
  const root = await directory(t); const path = join(root, "history.jsonl");
  const bytes = JSON.stringify({ type: "session_metadata", sessionId: "session", turnId: "turn", sequence: 1,
    entryId: "original", createdAt: timestamp, metadata: {} }) + "\n";
  await fs.writeFile(path, bytes);
  const output = capture(t, true); const failure = new Error("original publication");
  const rename = t.mock.method(fs, "rename", async () => { throw failure; });
  const unlink = t.mock.method(fs, "unlink", async () => { throw Object.assign(new Error("cleanup"), { code: "EACCES" }); });
  syncBuiltinESMExports();
  const persistence = new JsonlSessionPersistence({ path });
  try {
    await assert.rejects(persistence.upgradeFormat(), error => error === failure); await persistence.flush();
    assert.equal(output.writes(), 3); assert.equal(output.fallback(), 3);
    assert.equal(await fs.readFile(path, "utf8"), bytes);
  } finally { rename.mock.restore(); unlink.mock.restore(); syncBuiltinESMExports(); await persistence.close(); }
});

for (const broken of [false, true]) {
  test(`plugin history read caller reports exact snapshot identity without fallback state, broken=${broken}`, async t => {
    const root = await directory(t); const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "session" });
    try {
      await storage.restore(); const value = turn();
      await storage.transcript.recordSessionEvent("session", "turn", { type: "turn_started" });
      const anchor = await commitTranscript(storage.transcript, "turn:result", value,
        () => storage.transcript.recordTurnResult("session", "turn", value),
        { sessionId: "session", turnId: "turn", expectedEntries: [{ type: "turn_result", result: value }] });
      const receipt = await commitLoopPluginStateHistory({ writer: storage.transcript, readHistory: () => storage.events.read(),
        sessionId: "session", turnId: "turn", operationId: "turn:state", anchor: anchor.entries[0], state: { plugin: { version: 1, value: "valid" } } });
      const entries = structuredClone((await storage.events.read()).entries);
      const entry = entries.find(item => item.entryId === receipt.entries[0].entryId)!;
      assert.equal(entry.type, "session_metadata");
      if (entry.type !== "session_metadata") throw new Error("Expected snapshot");
      const snapshot = { ...entry.metadata.loopPluginStateHistory!, state: { plugin: { version: 0, value: "invalid" } } };
      entry.metadata.loopPluginStateHistory = snapshot; entry.runtimeCommit!.input = snapshot;
      const output = capture(t, broken);
      assert.deepEqual(readLoopPluginStateHistory(entries, "session", receipt.entries[0]), { status: "unavailable", reason: "plugin_state_invalid" });
      if (broken) { assert.equal(output.writes(), 1); assert.equal(output.fallback(), 1); }
      else assert.deepEqual(output.logs.map(log => [log.operation, log.level, log.sessionId, log.entryId]),
        [["session.plugins.readLoopPluginStateHistory", "warn", "session", entry.entryId]]);
    } finally { await storage.dispose(); }
  });
}

for (const broken of [false, true]) {
  test(`TurnRunner plugin save caller waits for failure and preserves committed success, broken=${broken}`, async t => {
    const root = await directory(t); const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "session" });
    try {
      await storage.restore(); const output = capture(t, broken);
      let enter!: () => void, release!: () => void;
      const entered = new Promise<void>(resolve => { enter = resolve; }); const barrier = new Promise<void>(resolve => { release = resolve; });
      const original = storage.transcript.recordSessionEvent.bind(storage.transcript);
      const failure = Object.assign(new Error("private snapshot failure"), { code: "STATE_SAVE_FAILED" });
      let saves = 0, sends = 0;
      storage.transcript.recordSessionEvent = async (...args) => {
        if (args[2].type === "session_metadata" && args[2].metadata.loopPluginStateHistory) {
          saves++; enter(); await barrier; throw failure;
        }
        await original(...args);
      };
      const value = turn();
      const loop: AgentLoopRunner = { snapshotFileState: () => ({}), async *run(input) {
        sends++; return { result: value, messages: input.turn.messages, pluginStateCandidate: { plugin: { version: 1, value: "fresh" } } };
      } };
      const records: RuntimeRecord[] = [];
      const observation = new RuntimeObservation({}, { emit(record) { records.push(record); } });
      const runner = new TurnRunner(loop, storage.transcript, undefined, undefined, undefined,
        { cwd: root, transcriptPath: storage.transcriptPath, collectFileArtifacts: false }, { autoGenerateSessionTitle: false });
      let settled = false;
      const running = observation.run(async () => {
        const iterator = runner.run({ sessionId: "session", turnId: "turn", observation, messages: [], input: { type: "text", text: "task" } });
        while (true) { const next = await iterator.next(); if (next.done) { settled = true; return next.value; } }
      });
      await entered; assert.equal(settled, false);
      assert.equal((await storage.events.read()).entries.filter(entry => entry.type === "turn_result").length, 1);
      release(); const result = await running;
      assert.equal(result.result, value); assert.equal(sends, 1); assert.equal(saves, 1);
      const history = (await storage.events.read()).entries;
      assert.equal(history.filter(entry => entry.type === "turn_result").length, 1);
      assert.equal(history.filter(entry => entry.type === "session_metadata" && entry.metadata.loopPluginStateHistory).length, 0);
      assert.ok(records.some(record => record.name === "plugin_state_save_failed" && record.data.completeness === "incomplete"));
      if (broken) { assert.ok(output.writes() > 0); assert.equal(output.fallback(), output.writes()); }
      else {
        const log = output.logs.filter(item => item.operation === "TurnRunner.plugin-state-save");
        assert.equal(log.length, 1); assert.equal(log[0].level, "warn");
        assert.equal(log[0].sessionId, "session"); assert.equal(log[0].turnId, "turn");
        assert.equal(JSON.stringify(log).includes("private"), false);
      }
    } finally { await storage.dispose(); }
  });
}
