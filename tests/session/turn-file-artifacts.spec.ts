import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

import type { AgentEvent } from "../../src/agent/protocol/events.js";
import type { AgentTurnResult } from "../../src/agent/protocol/result.js";
import type { AgentLoop, AgentLoopInput, AgentLoopRunResult } from "../../src/agent/loop/AgentLoop.js";
import { TurnRunner } from "../../src/agent/turn/TurnRunner.js";
import { FileArtifactCollector } from "../../src/session/artifacts/FileArtifactCollector.js";
import { InMemoryTranscriptWriter } from "../../src/session/transcript/InMemoryTranscriptWriter.js";

test("Stop during checkpoint recovery completes the accepted turn without reporting a transcript failure", async () => {
  const controller = new AbortController();
  const transcript = new InMemoryTranscriptWriter();
  const runner = new TurnRunner({} as AgentLoop, transcript, undefined, undefined, undefined, undefined, {
    fileHistory: {
      async trackEdit() {},
      async beginTurn(_session, _turn, _messages, signal) {
        controller.abort("aborted:recovery");
        signal!.throwIfAborted();
      },
    },
  });
  const events: AgentEvent[] = [];
  for await (const event of runner.run({
    sessionId: "session", turnId: "recovery", messages: [],
    input: { type: "text", text: "Test recovery" }, abortSignal: controller.signal,
  })) events.push(event);
  assert.deepEqual(events.map(event => event.type), ["turn_started", "input_accepted", "turn_completed"]);
  const last = events.at(-1);
  assert.ok(last?.type === "turn_completed" && last.result.type === "aborted");
  assert.ok(transcript.entries.some(entry => entry.type === "turn_result"));
});

test("TurnRunner emits and persists file artifacts before completing the turn", async () => {
  const projectRoot = await mkdtemp(join(tmpdir(), "pilotdeck-turn-artifacts-"));
  try {
    const result: AgentTurnResult = {
      type: "success",
      sessionId: "session-1",
      turnId: "turn-1",
      stopReason: "completed",
      usage: {},
      permissionDenials: [],
      turns: 1,
      startedAt: "2026-07-21T10:00:00.000Z",
      completedAt: "2026-07-21T10:00:01.000Z",
    };
    const fakeLoop = {
      async *run(input: AgentLoopInput): AsyncGenerator<AgentEvent, AgentLoopRunResult, unknown> {
        await mkdir(join(projectRoot, "app"), { recursive: true });
        await writeFile(join(projectRoot, "app", "page.tsx"), "export default function Page() {}\n");
        await writeFile(join(projectRoot, "app", "globals.css"), "body { margin: 0; }\n");
        await mkdir(join(projectRoot, ".pilotdeck", "work", input.sessionId, input.turnId), { recursive: true });
        await writeFile(
          join(projectRoot, ".pilotdeck", "work", input.sessionId, input.turnId, "builder.mjs"),
          "// internal\n",
        );
        yield {
          type: "tool_result",
          sessionId: input.sessionId,
          turnId: input.turnId,
          result: {
            type: "success",
            toolCallId: "bash-1",
            toolName: "bash",
            content: [{ type: "text", text: "created files" }],
            startedAt: "2026-07-21T10:00:00.000Z",
            completedAt: "2026-07-21T10:00:00.500Z",
          },
        };
        yield { type: "turn_completed", sessionId: input.sessionId, turnId: input.turnId, result };
        return { result, messages: input.messages };
      },
      snapshotFileState: () => ({}),
    } as unknown as AgentLoop;
    const transcript = new InMemoryTranscriptWriter();
    const runner = new TurnRunner(
      fakeLoop,
      transcript,
      undefined,
      () => new Date("2026-07-21T10:00:01.000Z"),
      undefined,
      { cwd: projectRoot, transcriptPath: "" },
    );

    const eventTypes: string[] = [];
    let acceptedBeforeBaseline = false;
    for await (const event of runner.run({
      sessionId: "session-1",
      turnId: "turn-1",
      messages: [],
      input: { type: "text", text: "Create a workbook" },
    })) {
      eventTypes.push(event.type);
      if (event.type === "input_accepted") {
        assert.ok(transcript.entries.some(entry => entry.type === "accepted_input"));
        // A file existing at the acceptance boundary must become baseline,
        // not be reported as a file produced by the upcoming tools.
        await writeFile(join(projectRoot, "already-present.txt"), "baseline");
        acceptedBeforeBaseline = true;
      }
      if (event.type === "turn_completed") {
        assert.ok(transcript.entries.some(entry => entry.type === "turn_result"));
      }
    }

    assert.ok(acceptedBeforeBaseline);
    assert.ok(eventTypes.indexOf("file_artifacts") > -1);
    assert.ok(eventTypes.indexOf("file_artifacts") < eventTypes.indexOf("turn_completed"));
    const artifactEntryIndex = transcript.entries.findIndex((entry) => entry.type === "file_artifacts");
    const resultEntryIndex = transcript.entries.findIndex((entry) => entry.type === "turn_result");
    assert.ok(artifactEntryIndex > -1);
    assert.ok(artifactEntryIndex < resultEntryIndex);
    const artifactEntry = transcript.entries[artifactEntryIndex];
    assert.deepEqual(
      artifactEntry.type === "file_artifacts"
        ? artifactEntry.artifacts.map((artifact) => artifact.path)
        : undefined,
      ["app/globals.css", "app/page.tsx"],
    );
  } finally {
    await rm(projectRoot, { recursive: true, force: true });
  }
});

test("TurnRunner does not collect generated files when artifacts are disabled", async () => {
  const generalRoot = await mkdtemp(join(tmpdir(), "pilotdeck-general-no-artifacts-"));
  try {
    const result: AgentTurnResult = {
      type: "success",
      sessionId: "general-session",
      turnId: "turn-1",
      stopReason: "completed",
      usage: {},
      permissionDenials: [],
      turns: 1,
      startedAt: "2026-07-22T10:00:00.000Z",
      completedAt: "2026-07-22T10:00:01.000Z",
    };
    const fakeLoop = {
      async *run(input: AgentLoopInput): AsyncGenerator<AgentEvent, AgentLoopRunResult, unknown> {
        await writeFile(join(generalRoot, "generated.md"), "# Generated in general chat\n");
        await writeFile(join(generalRoot, `${input.sessionId}.jsonl`), '{"type":"turn_result"}\n');
        yield { type: "turn_completed", sessionId: input.sessionId, turnId: input.turnId, result };
        return { result, messages: input.messages };
      },
      snapshotFileState: () => ({}),
    } as unknown as AgentLoop;
    const transcript = new InMemoryTranscriptWriter();
    const runner = new TurnRunner(
      fakeLoop,
      transcript,
      undefined,
      () => new Date("2026-07-22T10:00:01.000Z"),
      undefined,
      { cwd: generalRoot, transcriptPath: "", collectFileArtifacts: false },
    );

    const eventTypes: string[] = [];
    for await (const event of runner.run({
      sessionId: "general-session",
      turnId: "turn-1",
      messages: [],
      input: { type: "text", text: "你好" },
    })) {
      eventTypes.push(event.type);
    }

    assert.equal(eventTypes.includes("file_artifacts"), false);
    assert.equal(transcript.entries.some((entry) => entry.type === "file_artifacts"), false);
  } finally {
    await rm(generalRoot, { recursive: true, force: true });
  }
});

test("TurnRunner unregisters its artifact collector when the event stream closes early", async () => {
  const projectRoot = await mkdtemp(join(tmpdir(), "pilotdeck-turn-artifact-cleanup-"));
  try {
    const result: AgentTurnResult = {
      type: "success",
      sessionId: "session-cleanup",
      turnId: "turn-cleanup",
      stopReason: "completed",
      usage: {},
      permissionDenials: [],
      turns: 1,
      startedAt: "2026-07-22T10:00:00.000Z",
      completedAt: "2026-07-22T10:00:01.000Z",
    };
    const fakeLoop = {
      async *run(input: AgentLoopInput): AsyncGenerator<AgentEvent, AgentLoopRunResult, unknown> {
        yield { type: "turn_completed", sessionId: input.sessionId, turnId: input.turnId, result };
        return { result, messages: input.messages };
      },
      snapshotFileState: () => ({}),
    } as unknown as AgentLoop;
    const runner = new TurnRunner(
      fakeLoop,
      new InMemoryTranscriptWriter(),
      undefined,
      () => new Date("2026-07-22T10:00:01.000Z"),
      undefined,
      { cwd: projectRoot, transcriptPath: "" },
    );
    const run = runner.run({
      sessionId: "session-cleanup",
      turnId: "turn-cleanup",
      messages: [],
      input: { type: "text", text: "Start and stop early" },
    });

    const started = await run.next();
    assert.equal(started.done, false);
    if (started.done) assert.fail("turn stream ended before turn_started");
    assert.equal(started.value.type, "turn_started");

    const accepted = await run.next();
    assert.equal(accepted.done, false);
    if (accepted.done) assert.fail("turn stream ended before input_accepted");
    assert.equal(accepted.value.type, "input_accepted");
    await run.return({ result, messages: [] });

    const nextCollector = await FileArtifactCollector.start({ cwd: projectRoot });
    await writeFile(join(projectRoot, "detected-after-close.txt"), "workspace diff remains enabled");
    nextCollector.observeToolResult({
      type: "success",
      toolCallId: "bash-cleanup",
      toolName: "bash",
      content: [{ type: "text", text: "ok" }],
      startedAt: "2026-07-22T10:00:01.000Z",
      completedAt: "2026-07-22T10:00:01.100Z",
    });
    const artifacts = await nextCollector.finish("complete");

    assert.deepEqual(artifacts.map((artifact) => artifact.path), ["detected-after-close.txt"]);
    assert.equal(artifacts[0]?.source, "workspace_diff");
  } finally {
    await rm(projectRoot, { recursive: true, force: true });
  }
});
