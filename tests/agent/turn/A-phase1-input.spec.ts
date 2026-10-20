import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AgentLoopInput } from "../../../src/agent/loop/AgentLoopInput.js";
import type { CanonicalMessage } from "../../../src/model/index.js";
import { TurnRunner } from "../../../src/agent/turn/TurnRunner.js";
import { TurnInputProcessor } from "../../../src/agent/turn/TurnInputProcessor.js";
import { InMemoryTranscriptWriter } from "../../../src/session/transcript/InMemoryTranscriptWriter.js";
import { JsonlTranscriptWriter } from "../../../src/session/transcript/JsonlTranscriptWriter.js";
import { readTranscript } from "../../../src/session/transcript/TranscriptReader.js";
import { commitTranscript, CommitResultUnknownError } from "../../../src/agent/runtime/context/CommitReceipt.js";
import { AgentLoop } from "../../../src/agent/loop/AgentLoop.js";
import { createSidecarAgentTurnCapabilities } from "../../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";

test("direct and synthetic candidates match saved receipt and first loop input despite mutation", async () => {
  const writer = new InMemoryTranscriptWriter();
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let queried!: () => void;
  const querying = new Promise<void>(resolve => { queried = resolve; });
  writer.queryCommitEntries = async () => { queried(); await gate; return []; };
  let firstInput: CanonicalMessage[] = [];
  const runner = new TurnRunner({
    snapshotFileState: () => ({}),
    async *run(input: AgentLoopInput) {
      firstInput = structuredClone(input.turn.messages);
      return { messages: input.turn.messages, result: {
        type: "success" as const, sessionId: "s", turnId: "t", stopReason: "completed" as const,
        usage: {}, turns: 1, permissionDenials: [], startedAt: "now", completedAt: "now",
      } };
    },
  }, writer, undefined, undefined, undefined, { cwd: process.cwd(), transcriptPath: "", collectFileArtifacts: false });
  const content = [{ type: "text" as const, text: "user" }];
  const synthetic: CanonicalMessage[] = [{ role: "user", content: [{ type: "text", text: "synthetic" }], metadata: { forkCarryover: { sourceSessionId: "original" } } }];
  const expected = [{ role: "user", content: structuredClone(content) }, ...structuredClone(synthetic)];
  const running = (async () => {
    for await (const _ of runner.run({ sessionId: "s", turnId: "t", messages: [], input: { type: "blocks", content }, syntheticMessages: synthetic })) {}
  })();
  await querying;
  content[0].text = "changed";
  synthetic[0].content.length = 0;
  synthetic[0].metadata!.forkCarryover!.sourceSessionId = "changed";
  release();
  await running;
  const entry = writer.entries.find(value => value.type === "accepted_input");
  assert.ok(entry?.type === "accepted_input");
  assert.deepEqual(entry.messages, expected);
  assert.deepEqual(entry.runtimeCommit?.input, expected);
  assert.deepEqual(firstInput, expected);
});

test("admission output nested metadata is isolated and invalid input fails before saving", () => {
  const message: CanonicalMessage = { role: "user", content: [{ type: "text", text: "original" }], metadata: { forkCarryover: { sourceSessionId: "original" } } };
  const processor = new TurnInputProcessor({ accept: () => ({ messages: [message], shouldCallModel: true }) });
  const accepted = processor.accept({ type: "text", text: "input" });
  message.content.length = 0;
  assert.equal(accepted.messages[0].content.length, 1);
  assert.throws(() => { accepted.messages[0].metadata!.forkCarryover!.sourceSessionId = "changed"; }, TypeError);
  for (const content of [[() => {}], [NaN], [new Date()]]) {
    assert.throws(() => new TurnInputProcessor().accept({ type: "blocks", content } as never), /JSON/);
  }
  assert.throws(() => new TurnInputProcessor().accept({ type: "text", text: 123 } as never), /Invalid/);
  for (const content of [[null], ["text"], [{ type: "text", text: 123 }], [{ type: "unknown" }]]) {
    assert.throws(() => new TurnInputProcessor().accept({ type: "blocks", content } as never), /Invalid/);
  }
  for (const metadata of [null, [], "metadata"]) {
    const invalid = new TurnInputProcessor({ accept: () => ({ messages: [{ role: "user", content: [], metadata } as never], shouldCallModel: true }) });
    assert.throws(() => invalid.accept({ type: "text", text: "input" }), /Invalid/);
  }
});

test("the real Loop prepares its first model request from the exact saved input candidate", async () => {
  const writer = new InMemoryTranscriptWriter();
  const config = {
    provider: "test", model: "test", cwd: "/tmp", permissionMode: "default" as const,
    permissionContext: createDefaultPermissionContext({ cwd: "/tmp", mode: "default" }),
    agentLoop: { preset: "legacy" as const },
  };
  let firstRequest: CanonicalMessage[] | undefined;
  const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, { ports: {
    model: {
      prepare: async ({ request }) => {
        firstRequest ??= structuredClone(request.messages);
        return { request, provider: "test", model: "test" };
      },
      async *stream() {
        yield { type: "text_delta", text: "done" };
        yield { type: "message_end", finishReason: "stop" };
      },
    },
    toolExecution: { list: () => [], executeAll: async () => [] },
  } }));
  const runner = new TurnRunner({ run: input => loop.run(input), snapshotFileState: () => ({}) }, writer,
    undefined, undefined, undefined, { cwd: "/tmp", transcriptPath: "", collectFileArtifacts: false });
  const content = [{ type: "text" as const, text: "user" }];
  const synthetic: CanonicalMessage[] = [{ role: "user", content: [{ type: "text", text: "synthetic" }], metadata: { synthetic: true } }];
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let queried!: () => void;
  const querying = new Promise<void>(resolve => { queried = resolve; });
  writer.queryCommitEntries = async () => { queried(); await gate; return []; };
  const expected = [{ role: "user", content: structuredClone(content) }, ...structuredClone(synthetic)];
  const run = (async () => {
    for await (const _ of runner.run({ sessionId: "s", turnId: "t", messages: [], input: { type: "blocks", content }, syntheticMessages: synthetic })) {}
  })();
  await querying;
  content.length = 0;
  synthetic[0].content.length = 0;
  release();
  await run;
  assert.deepEqual(firstRequest, expected);
  const entry = writer.entries.find(value => value.type === "accepted_input");
  assert.ok(entry?.type === "accepted_input");
  assert.deepEqual(entry.messages, firstRequest);
  assert.deepEqual(entry.runtimeCommit?.input, firstRequest);
  assert.ok(writer.entries.some(entry => entry.type === "turn_result" && entry.result.type === "success"));
});

test("native accepted input reopens with the original candidate and reuses its receipt", async () => {
  const directory = await mkdtemp(join(tmpdir(), "a-phase1-input-"));
  try {
    const path = join(directory, "session.jsonl");
    const writer = new JsonlTranscriptWriter({ path });
    const candidate = new TurnInputProcessor().accept({ type: "blocks", content: [{ type: "text", text: "original" }] }).messages;
    const descriptor = { sessionId: "s", turnId: "t", expectedEntries: [{ type: "accepted_input" as const, messages: candidate }] };
    const receipt = await commitTranscript(writer, "accepted", candidate, () => writer.recordAcceptedInput("s", "t", candidate), descriptor);
    await writer.close();
    const restored = await readTranscript(path);
    assert.deepEqual(restored.diagnostics, []);
    const entry = restored.entries[0];
    assert.ok(entry.type === "accepted_input");
    assert.deepEqual(entry.messages, candidate);
    assert.deepEqual(entry.runtimeCommit?.input, candidate);
    const reopened = new JsonlTranscriptWriter({ path });
    let saves = 0;
    const recovered = await commitTranscript(reopened, "accepted", candidate, () => { saves++; }, descriptor);
    assert.equal(saves, 0);
    assert.deepEqual(recovered, receipt);
    await reopened.close();
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("save rejection and post-save unknown never dispatch the first loop request", async () => {
  for (const afterSave of [false, true]) {
    const writer = new InMemoryTranscriptWriter();
    const save = writer.recordAcceptedInput.bind(writer);
    let loopCalls = 0;
    writer.recordAcceptedInput = async (...args) => {
      if (afterSave) {
        await save(...args);
        throw new CommitResultUnknownError({ receiptId: "unknown", operationId: "accepted", owner: "transcript", confirmation: "unknown", entries: [] });
      }
      throw new Error("save rejected");
    };
    const runner = new TurnRunner({
      snapshotFileState: () => ({}),
      async *run() { loopCalls++; throw new Error("unexpected loop"); },
    }, writer, undefined, undefined, undefined, { cwd: process.cwd(), transcriptPath: "", collectFileArtifacts: false });
    const run = async () => { for await (const _ of runner.run({ sessionId: "s", turnId: "t", messages: [], input: { type: "text", text: "original" } })) {} };
    await assert.rejects(run(), CommitResultUnknownError);
    assert.equal(loopCalls, 0);
    assert.equal(writer.entries.filter(entry => entry.type === "accepted_input").length, afterSave ? 1 : 0);
    assert.equal(writer.entries.some(entry => entry.type === "turn_result"), false);
  }
});
