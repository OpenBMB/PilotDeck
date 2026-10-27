import assert from "node:assert/strict";
import { access, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import type { ProjectSessionStorageProvider } from "../../src/session/storage/ProjectSessionStorageProvider.js";
import { JsonlSessionPersistence } from "../../src/session/persistence/JsonlSessionPersistence.js";
import type { SessionProjectionCheckpointStore } from "../../src/session/projection/checkpoint/SessionProjectionCheckpointStore.js";
import { createDefaultSessionProjectionRegistry } from "../../src/session/projection/BuiltinSessionProjections.js";
import { SessionProjectionDriver } from "../../src/session/projection/SessionProjectionDriver.js";
import { JsonFileSessionProjectionCheckpointStore } from "../../src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.js";

const createdAt = "2026-10-27T00:00:00.000Z";

test("34ae selected checkpoint refusal preserves durable log and fresh storage rebuilds the same projection", async () => {
  const root = await mkdtemp(join(tmpdir(), "w1-checkpoint-refusal-cold-log-"));
  const projectRoot = join(root, "project");
  const pilotHome = join(root, "pilot-home");
  const sessionId = "checkpoint-refusal-session";
  let checkpointSaveAttempts = 0;
  let checkpointRefusals = 0;
  let durableAppendCalls = 0;
  const refusal = new Error("selected checkpoint save refused");
  const provider: ProjectSessionStorageProvider = {
    create(input) {
      const persistence = new JsonlSessionPersistence({ path: input.transcriptPath });
      const append = persistence.append.bind(persistence);
      persistence.append = async entry => { durableAppendCalls++; await append(entry); };
      const checkpointStore: SessionProjectionCheckpointStore = {
        async load() { return undefined; },
        async save() {
          checkpointSaveAttempts++;
          checkpointRefusals++;
          throw refusal;
        },
      };
      return { persistence, projectionCheckpointStore: checkpointStore };
    },
  };
  const options = { projectRoot, pilotHome, sessionId, now: () => new Date(createdAt), storageProvider: provider };
  const storage = createAgentProjectSessionStorage(options);
  try {
    await storage.restore();
    await storage.events.append(sessionId, "turn-1", { type: "session_metadata", metadata: { title: "Durable title" } });
    await storage.events.append(sessionId, "turn-1", { type: "turn_started" });
    await storage.events.append(sessionId, "turn-1", { type: "turn_result", result: {
      type: "success", sessionId, turnId: "turn-1", stopReason: "completed", usage: {},
      permissionDenials: [], turns: 1, startedAt: createdAt, completedAt: createdAt,
    } });
    await storage.flush();
    assert.ok(checkpointSaveAttempts >= 1, "selected checkpoint owner is invoked");
    assert.equal(checkpointRefusals, checkpointSaveAttempts, "every selected checkpoint save is refused by the injected owner");
    assert.equal(durableAppendCalls, 3, "durable owner writes each original log entry once");
    const warmProjection = storage.projections.snapshot();
    await assert.rejects(access(storage.projectionCheckpointPath), /ENOENT/);
    const durableBytes = await readFile(storage.transcriptPath);
    const durableEntries = (await storage.persistence.load()).entries;
    assert.equal(durableEntries.length, 3);
    await storage.dispose();
    const cold = createAgentProjectSessionStorage({ projectRoot, pilotHome, sessionId, now: () => new Date(createdAt) });
    try {
      const restored = await cold.restore();
      assert.equal(restored.entries.length, 3);
      assert.deepEqual(cold.projections.snapshot(), warmProjection);
      assert.deepEqual(await readFile(cold.transcriptPath), durableBytes);
      assert.equal(await cold.projectionCheckpointStore.load(sessionId), undefined);
      console.log(JSON.stringify({
        scenario: "checkpoint-refusal-cold-log",
        checkpointSaveAttempts, checkpointRefusals, durableAppendCalls,
        durableEntries: restored.entries.length, checkpointPathExists: false,
        sameProjection: true, fallbackPersistence: false, coldLogBytesUnchanged: true,
        originalRefusal: refusal.message,
      }));
    } finally {
      await cold.dispose();
    }
  } finally {
    await storage.dispose().catch(() => undefined);
    await rm(root, { recursive: true, force: true });
  }
});

