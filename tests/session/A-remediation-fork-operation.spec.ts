import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { nodeProjectSessionForkPort as port } from "../../src/session/fork/NodeProjectSessionForkPort.js";

test("fork operations retain the original plan and result across lost acknowledgement and cold read", async t => {
  const root = await mkdtemp(join(tmpdir(), "A-fork-operation-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const scope = { projectRoot: root, pilotHome: root, sourceSessionId: "source", operationId: "request" };
  const storage = createAgentProjectSessionStorage({ ...scope, sessionId: "source" });
  await storage.restore();
  await storage.transcript.recordSessionMetadata("source", "initial", { title: "source" });
  const entries = (await storage.events.read()).entries;
  const cut = { entryId: entries[0].entryId!, sequence: entries[0].sequence };
  const payload = { fromEntryId: cut.entryId, resumeAt: false, restoreFiles: false };
  const plan = { sourcePosition: cut, targetSessionId: "target", result: { newSessionKey: "target", prefillText: "", carriedMessageCount: 0 } };
  const input = { ...scope, payload, plan, sourceStorage: storage };
  const prepared = await Promise.all([port.prepareOperation!(input), port.prepareOperation!(input)]);
  assert.equal(prepared.filter(value => value.created).length, 1);
  assert.equal((await port.prepareOperation!({ ...input, plan: { ...plan, targetSessionId: "other",
    result: { ...plan.result, newSessionKey: "other" } } })).created, false);
  await assert.rejects(port.prepareOperation!({ ...input, payload: { ...payload, restoreFiles: true } }), /conflict/);
  await port.fork({ ...scope, targetSessionId: "target", sourcePosition: cut,
    entries: entries.map(entry => ({ ...entry, sessionId: "target" })) });
  const result = { ...plan.result, auxiliary: { completeness: "complete", scopes: [] } };
  const original = storage.transcript.recordSessionEvent.bind(storage.transcript);
  storage.transcript.recordSessionEvent = async (...args) => {
    await original(...args);
    if (args[2].type === "session_metadata" && args[2].metadata.forkOperation?.phase === "completed") {
      throw new Error("ack lost after original append");
    }
  };
  await assert.rejects(port.completeOperation!({ ...scope, result, sourceStorage: storage }));
  const path = storage.transcriptPath;
  await storage.dispose();
  const before = await readFile(path, "utf8");
  const restored = await port.queryOperation!(scope);
  assert.equal(restored.status, "completed");
  assert.deepEqual(restored.result, result);
  assert.deepEqual(restored.plan, plan);
  assert.equal(await readFile(path, "utf8"), before);
  assert.equal((await port.queryOperation!({ ...scope, operationId: "missing" })).status, "not_found");
  assert.equal((await port.prepareOperation!({ ...scope, payload, plan })).created, false);
  assert.equal(await readFile(path, "utf8"), before);
});
