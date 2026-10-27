import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { FileMemoryStore } from "../../src/context/memory/edgeclaw-memory-core/src/core/file-memory.js";

test("W2-MEMORY-03 memory record lookup cannot read a sibling outside its root", async () => {
  const parent = await mkdtemp(join(tmpdir(), "W2-memory-root-"));
  const root = join(parent, "memory");
  const sibling = join(parent, "outside.md");
  try {
    await mkdir(root);
    await writeFile(sibling, "---\nname: sibling\ndescription: outside root\ntype: project\nscope: project\nupdated_at: 2026-10-22T00:00:00Z\n---\nSIBLING_FIXTURE\n");
    const store = new FileMemoryStore(root, { enableManifest: false });
    assert.deepEqual(store.getMemoryRecordsByIds(["../outside.md"]), []);
    assert.match(await readFile(sibling, "utf8"), /SIBLING_FIXTURE/);
  } finally {
    await rm(parent, { recursive: true, force: true });
  }
});
