import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { saveNativeTranscriptEvidence } from "./D-native-transcript-evidence.js";

test("native evidence retains exact original bytes and survives source cleanup", async () => {
  const root = await mkdtemp(join(tmpdir(), "pd-D-evidence-"));
  try {
    const chatDir = join(root, "source");
    const artifactDir = join(root, "artifacts");
    await mkdir(join(chatDir, "a", "subagents"), { recursive: true });
    const original = '{"kind":"tool_call","sequence":11}\n{"partial":';
    await writeFile(join(chatDir, "a.jsonl"), original);
    await writeFile(join(chatDir, "a", "subagents", "child.jsonl"), "child bytes\n");
    await saveNativeTranscriptEvidence({ chatDir, artifactDir, stage: "before-abort", temporaryRoot: root });
    await writeFile(join(chatDir, "a.jsonl"), original + "true}\n");
    await saveNativeTranscriptEvidence({ chatDir, artifactDir, stage: "after-cancel", temporaryRoot: root });
    await rm(chatDir, { recursive: true });
    const evidence = join(artifactDir, "native-transcript");
    assert.equal(await readFile(join(evidence, "before-abort", "chat", "a.jsonl"), "utf8"), original);
    assert.equal(await readFile(join(evidence, "after-cancel", "chat", "a.jsonl"), "utf8"), original + "true}\n");
    assert.equal(await readFile(join(evidence, "before-abort", "chat", "a", "subagents", "child.jsonl"), "utf8"), "child bytes\n");
    const manifest = JSON.parse(await readFile(join(evidence, "after-cancel", "snapshot.json"), "utf8"));
    assert.equal(manifest.source, chatDir);
    assert.ok(manifest.paths.includes("a.jsonl"));
    await assert.rejects(saveNativeTranscriptEvidence({ chatDir, artifactDir, stage: "missing-source", temporaryRoot: root }), { code: "ENOENT" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
