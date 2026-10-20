import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { InMemoryTranscriptWriter } from "../../src/session/transcript/InMemoryTranscriptWriter.js";
import { JsonlTranscriptWriter } from "../../src/session/transcript/JsonlTranscriptWriter.js";
import { readTranscript } from "../../src/session/transcript/TranscriptReader.js";
import type { CanonicalMessage } from "../../src/model/index.js";
import { AgentSessionEventRecorder } from "../../src/agent/session/AgentSessionEventRecorder.js";
import { searchNodeSessionHistory } from "../../src/session/search/NodeSessionSearchPort.js";
import { getPilotProjectChatDir } from "../../src/pilot/paths.js";

test("both writers retain raw tool facts and classify model-visible results identically", async () => {
  const directory = await mkdtemp(join(tmpdir(), "a-record-kind-"));
  try {
    const path = join(directory, "s.jsonl");
    const native = new JsonlTranscriptWriter({ path });
    const memory = new InMemoryTranscriptWriter();
    const call: CanonicalMessage = { role: "assistant", content: [{ type: "tool_call", id: "call", name: "tool", input: {} }] };
    const result: CanonicalMessage = { role: "user", content: [{ type: "tool_result", toolCallId: "call", content: [{ type: "text", text: "result" }] }] };
    for (const writer of [memory, native]) {
      await writer.recordDurableMessage("s", "t", call);
      await writer.recordDurableMessage("s", "t", result);
    }
    await native.close();
    const history = await readTranscript(path);
    assert.deepEqual(memory.entries.map(entry => entry.type), ["assistant_message", "tool_result_message"]);
    assert.deepEqual(history.entries.map(entry => entry.type), memory.entries.map(entry => entry.type));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("raw execution results and model-visible messages both persist while search uses message role", async () => {
  const directory = await mkdtemp(join(tmpdir(), "a-record-search-"));
  try {
    const path = join(getPilotProjectChatDir(directory, directory), "s.jsonl");
    const writer = new JsonlTranscriptWriter({ path });
    const recorder = new AgentSessionEventRecorder(writer);
    await recorder.startTurn("s", "t");
    await recorder.recordModelRequest("s", "t", { provider: "p", model: "m", request: { provider: "p", model: "m", messages: [], tools: [] } });
    await recorder.recordToolCalls("s", "t", [{ id: "call", name: "tool", input: {} }]);
    await recorder.recordToolResults("s", "t", [{ type: "success", toolCallId: "call", toolName: "tool", content: [{ type: "text", text: "raw marker" }], startedAt: "now", completedAt: "now" }]);
    await writer.recordDurableMessage("s", "t", { role: "assistant", content: [{ type: "tool_call", id: "call", name: "tool", input: {} }] });
    await writer.recordDurableMessage("s", "t", { role: "user", content: [
      { type: "tool_result", toolCallId: "call", content: [] }, { type: "text", text: "visible marker" },
    ] });
    await writer.close();
    const history = await readTranscript(path);
    assert.equal(history.entries.filter(entry => entry.type === "tool_result").length, 1);
    assert.equal(history.entries.filter(entry => entry.type === "tool_result_message").length, 1);
    const found = await searchNodeSessionHistory({ pilotHome: directory, projectRoot: directory, sessionId: "s", query: "visible marker", role: "user" });
    assert.equal(found.matches.length, 1);
    assert.equal(found.matches[0].role, "user");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
