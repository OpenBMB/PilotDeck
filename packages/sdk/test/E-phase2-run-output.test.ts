import assert from "node:assert/strict";
import test from "node:test";
import { createPilotDeckClientWithTransportFactory } from "../src/client.js";
import type { GatewayTransportClient } from "../src/transport.js";

const delta = (text: string, blockId?: string) => ({ type: "assistant_text_delta", text, ...(blockId ? { blockId } : {}) });
const snapshot = (text: string, blockId: string) => ({ type: "assistant_block", kind: "text", text, blockId });
const cases: Array<{ name: string; events: Record<string, unknown>[]; output: string }> = [
  { name: "delta fragments plus final snapshot", events: [delta("fi", "a"), delta("xed", "a"), snapshot("fixed", "a")], output: "fixed" },
  { name: "snapshots replace prior revisions", events: [snapshot("fi", "a"), snapshot("fixed", "a")], output: "fixed" },
  { name: "equal text in independent blocks remains twice", events: [delta("same", "a"), snapshot("same", "a"), delta("same", "b"), snapshot("same", "b")], output: "samesame" },
  { name: "legacy unkeyed deltas retain all chunks", events: [delta("same"), delta("same")], output: "samesame" },
  { name: "snapshot-only timeline identity", events: [{ ...snapshot("fixed", "unused"), blockId: undefined, timeline: { id: "a" } }], output: "fixed" },
];
for (const selected of cases) test(`durable SDK output: ${selected.name}`, async () => {
  const events = selected.events.map((event, index) => ({ seq: index + 1, event }));
  const transport: GatewayTransportClient = {
    async connect() { return { mode: "remote", capabilities: [] }; },
    async request(method) { return method === "run_get"
      ? { state: "completed", lastSeq: events.length, result: { type: "turn_completed", finishReason: "stop" } }
      : { events, nextSeq: events.length }; },
    stream: () => ({ async *[Symbol.asyncIterator]() {} }), close() {},
  };
  const client = createPilotDeckClientWithTransportFactory({}, () => transport);
  try {
    const result = await client.runs.result({ sessionId: "s", runId: "r" });
    assert.equal(result.status, "completed");
    assert.equal(result.output, selected.output);
  }
  finally { await client.close(); }
});
