import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { MemoryRepository } from "../../src/context/memory/edgeclaw-memory-core/src/core/storage/sqlite.js";

test("W2-MEMORY-02 legacy state_value table migrates without losing its state", async () => {
  const root = await mkdtemp(join(tmpdir(), "W2-memory-migration-"));
  const file = join(root, "control.sqlite");
  const legacy = new DatabaseSync(file);
  legacy.exec("CREATE TABLE pipeline_state (state_key TEXT PRIMARY KEY, state_value TEXT NOT NULL, updated_at TEXT NOT NULL)");
  legacy.prepare("INSERT INTO pipeline_state VALUES (?, ?, ?)").run("fixture", '{"retained":true}', "2026-10-22T00:00:00Z");
  legacy.close();
  let repository: MemoryRepository | undefined;
  try {
    repository = new MemoryRepository(file, { memoryDir: join(root, "memory"), globalRootDir: join(root, "global"), workspaceDir: root });
    assert.deepEqual(repository.getPipelineState("fixture"), { retained: true });
  } finally {
    repository?.close();
    await rm(root, { recursive: true, force: true });
  }
});
