import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FileArtifactCollector } from "../../src/session/artifacts/FileArtifactCollector.js";
import type { PilotDeckToolResult } from "../../src/tool/index.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { WEB_HISTORY_PROJECTION_NAMES } from "../../src/session/projection/WebHistoryProjections.js";
import { requireSessionProjectionValue } from "../../src/session/projection/SessionProjection.js";
import type { AgentFileArtifactsTranscriptEntry } from "../../src/session/transcript/TranscriptEntry.js";
import { TurnRunner, type AgentLoopRunner } from "../../src/agent/turn/TurnRunner.js";
import type { AgentEvent } from "../../src/agent/protocol/events.js";

const report = (toolCallId: string, paths: string[]): PilotDeckToolResult => ({ type: "success", toolCallId,
  toolName: "generator", startedAt: "now", completedAt: "now", content: paths.map(path => ({ type: "file", path })) });

test("two owners reporting one path cannot establish which owner wrote its final bytes", async () => {
  const root = await mkdtemp(join(tmpdir(), "a-artifact-owner-"));
  const first = await FileArtifactCollector.start({ cwd: root, hashFile: async () => "fixture-fingerprint" });
  const second = await FileArtifactCollector.start({ cwd: root, hashFile: async () => "fixture-fingerprint" });
  try {
    await writeFile(join(root, "shared.txt"), "written by first owner");
    first.observeToolResult(report("first", ["shared.txt"]));
    await writeFile(join(root, "shared.txt"), "overwritten by second owner");
    second.observeToolResult(report("second", ["shared.txt"]));
    const [a] = await first.finish("complete");
    const [b] = await second.finish("complete");
    assert.equal(a.source, "tool"); assert.equal(b.source, "tool");
    assert.equal(a.status, "complete"); assert.equal(b.status, "complete");
    assert.equal(a.path, b.path);
    assert.equal(a.size, Buffer.byteLength("overwritten by second owner"));
    assert.equal(a.size, b.size);
    assert.deepEqual(a.attribution, { completeness: "incomplete", reason: "concurrent_workspace_owners", evidence: "tool_report" });
    assert.deepEqual(b.attribution, a.attribution);
  } finally { first.dispose(); second.dispose(); await rm(root, { recursive: true, force: true }); }
});

test("unattributed workspace evidence stays explicit through native persistence and cold history", async () => {
  const root = await mkdtemp(join(tmpdir(), "a-artifact-history-"));
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "session" });
  let cold: ReturnType<typeof createAgentProjectSessionStorage> | undefined;
  const collector = await FileArtifactCollector.start({ cwd: root, hashFile: async () => "fixture-fingerprint" });
  try {
    await storage.restore();
    await writeFile(join(root, "unattributed.txt"), "possibly another process");
    collector.observeToolResult({ ...report("bash", []), toolName: "bash" });
    const artifacts = await collector.finish("complete");
    const artifact = artifacts.find(value => value.path === "unattributed.txt")!;
    assert.deepEqual(artifact.attribution, { completeness: "incomplete", reason: "workspace_diff_unattributed", evidence: "workspace_diff" });
    await storage.transcript.recordDurableMessage("session", "turn", { role: "user", content: [{ type: "tool_result",
      toolCallId: "bash", content: [{ type: "text", text: "reported" }] }] });
    await storage.transcript.recordFileArtifacts!("session", "turn", [artifact]);
    await storage.dispose();
    cold = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "session" });
    await cold.restore();
    const persisted = (await cold.events.read()).entries.find(entry => entry.type === "file_artifacts");
    assert.deepEqual(persisted?.type === "file_artifacts" ? persisted.artifacts : undefined, [artifact]);
    const history = requireSessionProjectionValue<AgentFileArtifactsTranscriptEntry[]>(cold.projections.snapshot(), WEB_HISTORY_PROJECTION_NAMES.fileArtifacts);
    assert.deepEqual(history[0].artifacts, [artifact]);
  } finally { collector.dispose(); await cold?.dispose(); await storage.dispose(); await rm(root, { recursive: true, force: true }); }
});

test("artifact persistence failure preserves the original successful turn result", async () => {
  const root = await mkdtemp(join(tmpdir(), "a-artifact-storage-failure-"));
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "session" });
  try {
    await storage.restore();
    const result = { type: "success" as const, sessionId: "session", turnId: "turn", stopReason: "completed" as const,
      usage: {}, permissionDenials: [], turns: 1, startedAt: "now", completedAt: "now" };
    let saves = 0, calls = 0;
    const failure = new Error("original auxiliary save failure");
    storage.transcript.recordFileArtifacts = async () => { saves++; throw failure; };
    const loop: AgentLoopRunner = { snapshotFileState: () => ({}), async *run(input) {
      calls++;
      await writeFile(join(root, "owned.txt"), "owned");
      yield { type: "tool_result", sessionId: "session", turnId: "turn", result: report("tool", ["owned.txt"]) };
      return { result, messages: input.turn.messages };
    } };
    const runner = new TurnRunner(loop, storage.transcript, undefined, undefined, undefined,
      { cwd: root, transcriptPath: storage.transcriptPath });
    const events: AgentEvent[] = [];
    const iterator = runner.run({ sessionId: "session", turnId: "turn", messages: [], input: { type: "text", text: "task" } });
    let terminal;
    while (true) { const next = await iterator.next(); if (next.done) { terminal = next.value; break; } events.push(next.value); }
    assert.equal(terminal.result, result);
    assert.equal(calls, 1); assert.equal(saves, 1);
    assert.equal(events.filter(event => event.type === "turn_completed").length, 1);
    assert.equal(events.filter(event => event.type === "turn_failed").length, 0);
    const entries = (await storage.events.read()).entries;
    assert.equal(entries.filter(entry => entry.type === "turn_result").length, 1);
    assert.equal(entries.filter(entry => entry.type === "file_artifacts").length, 0);
  } finally { await storage.dispose(); await rm(root, { recursive: true, force: true }); }
});
