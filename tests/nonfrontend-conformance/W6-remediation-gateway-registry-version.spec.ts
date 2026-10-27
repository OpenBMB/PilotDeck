import assert from "node:assert/strict";
import { access, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { FileRunRegistry } from "../../src/gateway/run/RunRegistry.js";

test("W6 Registry v1 cold reads preserve original event payload sequence and snapshot bytes", async t => {
  const root = await mkdtemp(join(tmpdir(), "w6-registry-v1-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const path = join(root, "registry.json");
  const input = { projectKey: "original-project", sessionKey: "original-session", runId: "original-run" };
  const writer = new FileRunRegistry(path);
  await writer.accept({ ...input, requestMaterial: "original request" });
  const event = { type: "turn_completed", runId: input.runId, usage: {}, finishReason: "completed" } as const;
  await writer.append({ ...input, event });
  const before = await readFile(path, "utf8");
  const reader = new FileRunRegistry(path);
  assert.equal((await reader.get(input))?.state, "completed");
  assert.deepEqual(await reader.events(input), [{ seq: 1, event }]);
  assert.deepEqual(await reader.events({ ...input, afterSeq: 1 }), []);
  assert.equal((JSON.parse(before) as { schemaVersion: number }).schemaVersion, 1);
  assert.equal(await readFile(path, "utf8"), before);
  assert.deepEqual(await readdir(root), ["registry.json"]);
});

test("W6 Registry unsupported snapshot versions reject without migration or replacement", async t => {
  const root = await mkdtemp(join(tmpdir(), "w6-registry-version-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const input = { sessionKey: "original-session", runId: "original-run" };
  for (const schemaVersion of [0, 2]) {
    const path = join(root, `registry-v${schemaVersion}.json`);
    const original = JSON.stringify({ schemaVersion, records: [], events: {}, retained: "original unsupported payload" });
    await writeFile(path, original);
    const registry = new FileRunRegistry(path);
    await assert.rejects(registry.get(input), /invalid run registry snapshot/);
    await assert.rejects(registry.events(input), /invalid run registry snapshot/);
    await assert.rejects(registry.accept({ ...input, requestMaterial: "must not replace" }), /invalid run registry snapshot/);
    assert.equal(await readFile(path, "utf8"), original);
  }
  assert.deepEqual((await readdir(root)).sort(), ["registry-v0.json", "registry-v2.json"]);
});

test("W6 Registry absent snapshot stays absent during readiness queries and orphan observation", async t => {
  const root = await mkdtemp(join(tmpdir(), "w6-registry-absent-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const directory = join(root, "absent-home");
  const registry = new FileRunRegistry(join(directory, "registry.json"));
  const input = { sessionKey: "missing-session", runId: "missing-run" };
  assert.equal(await registry.get(input), undefined);
  assert.deepEqual(await registry.events(input), []);
  await registry.markOrphansInterrupted();
  await assert.rejects(access(directory), (error: unknown) => (error as NodeJS.ErrnoException).code === "ENOENT");
  assert.deepEqual(await readdir(root), []);
});
