import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { FileHistoryStore } from "../../src/session/filesystem/FileHistoryStore.js";
import { SubagentProviderRegistry } from "../../src/agent/sub/SubagentProviderRegistry.js";

test("W4 a second edit snapshot preserves the first snapshot backup", async () => {
  const root = await mkdtemp(join(tmpdir(), "W4-backup-"));
  try {
    const file = join(root, "document.txt");
    const store = new FileHistoryStore({ backupDir: join(root, "backups") });
    await writeFile(file, "original");
    await store.trackEdit(file, "message-1");
    await writeFile(file, "first edit");
    await store.trackEdit(file, "message-2");
    await writeFile(file, "second edit");
    const result = await store.rewind("message-1");
    assert.deepEqual(result.missing, []);
    assert.equal(await readFile(file, "utf8"), "original");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("W4 same-object provider replacement refuses before retirement", async () => {
  const registry = new SubagentProviderRegistry();
  const provider = { name: "w4-provider", capabilities: { continuation: false, depthLimit: true, toolFilter: true }, async run() { return {} as never; } };
  try {
    const original = registry.register("w4-provider", provider, { dispose: () => {} });
    assert.throws(() => registry.replace("w4-provider", provider, { dispose: () => {} }), /same object/);
    assert.equal(original.active, true);
    assert.equal(registry.get("w4-provider"), provider);
  } finally {
    await registry.dispose();
  }
});
