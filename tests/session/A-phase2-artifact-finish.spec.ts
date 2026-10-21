import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FileArtifactCollector } from "../../src/session/artifacts/FileArtifactCollector.js";

test("concurrent and repeated finish share one result and the first terminal status", async () => {
  const root = await mkdtemp(join(tmpdir(), "a-artifact-finish-"));
  let reads = 0;
  const collector = await FileArtifactCollector.start({ cwd: root, hashFile: async () => { reads++; return "fixture-fingerprint"; } });
  try {
    await writeFile(join(root, "owned.txt"), "owned");
    collector.observeToolResult({ type: "success", toolCallId: "call", toolName: "write_file", startedAt: "now", completedAt: "now",
      content: [{ type: "text", text: "written" }], data: { filePath: "owned.txt" } });
    const first = collector.finish("incomplete");
    const concurrent = collector.finish("complete");
    assert.equal(concurrent, first);
    const artifacts = await first;
    assert.equal(reads, 1);
    assert.deepEqual(artifacts.map(artifact => [artifact.path, artifact.status]), [["owned.txt", "incomplete"]]);
    await writeFile(join(root, "late.txt"), "late");
    collector.observeToolResult({ type: "success", toolCallId: "late", toolName: "write_file", startedAt: "now", completedAt: "now",
      content: [{ type: "text", text: "written" }], data: { filePath: "late.txt" } });
    assert.equal(collector.finish("complete"), first);
    assert.equal(await collector.finish("complete"), artifacts);
    assert.equal(reads, 1);
  } finally { collector.dispose(); await rm(root, { recursive: true, force: true }); }
});

test("failed finish preserves the original error and never retries auxiliary collection", async () => {
  const root = await mkdtemp(join(tmpdir(), "a-artifact-finish-error-"));
  const failure = new Error("auxiliary timestamp failed");
  let attempts = 0;
  const collector = await FileArtifactCollector.start({ cwd: root, hashFile: async () => "fixture-fingerprint",
    now: () => { attempts++; throw failure; } });
  try {
    await writeFile(join(root, "owned.txt"), "owned");
    collector.observeToolResult({ type: "success", toolCallId: "call", toolName: "write_file", startedAt: "now", completedAt: "now",
      content: [{ type: "text", text: "written" }], data: { filePath: "owned.txt" } });
    const first = collector.finish("complete");
    await assert.rejects(first, error => error === failure);
    assert.equal(collector.finish("incomplete"), first);
    await assert.rejects(collector.finish("complete"), error => error === failure);
    assert.equal(attempts, 1);
    const next = await FileArtifactCollector.start({ cwd: root, hashFile: async () => "fixture-fingerprint" });
    try {
      await writeFile(join(root, "next.txt"), "next");
      next.observeToolResult({ type: "success", toolCallId: "next", toolName: "bash", content: [], startedAt: "now", completedAt: "now" });
      assert.deepEqual((await next.finish("complete")).map(artifact => artifact.path), ["next.txt"]);
    } finally { next.dispose(); }
  } finally { collector.dispose(); await rm(root, { recursive: true, force: true }); }
});
