import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import { AgentLoopSidecarServer } from "../../../../src/agent/modules/sidecar.js";
import { SidecarStreamReplayStore } from "../../../../src/agent/modules/transport/streamReplayStore.ts";

const input = new PassThrough();
const output = new PassThrough();
const messages = [];
let buffered = "";
let finalSeen;
const finalObserved = new Promise(resolve => { finalSeen = resolve; });
output.on("data", chunk => {
  buffered += chunk.toString("utf8");
  const lines = buffered.split("\n");
  buffered = lines.pop() ?? "";
  for (const line of lines) if (line.trim()) {
    const message = JSON.parse(line);
    messages.push(message);
    if (message.kind === "event" && message.final === true) finalSeen(message);
  }
});

let now = 1_000;
const replayStore = new SidecarStreamReplayStore({ ttlMs: 10, now: () => now });
const capabilities = {
  capabilitiesVersion: "2.0",
  methods: [
    { name: "execute", enabled: true, profiles: ["streaming"], cancel: true, resumeSupport: "streaming" },
    { name: "resume", enabled: true },
    { name: "ack", enabled: true },
  ],
};
const server = new AgentLoopSidecarServer(() => ({
  loop: {
    async *run() {
      yield { type: "text_delta", text: "done" };
      return { result: { type: "success" }, messages: [] };
    },
  },
  input: {},
}), { capabilities, replayStore });
const serving = server.serve(input, output);
input.write(`${JSON.stringify({ kind: "request", messageId: "hello", method: "hello", payload: {} })}\n`);
await waitFor(() => messages.some(message => message.inReplyTo === "hello"));
const hello = messages.find(message => message.inReplyTo === "hello");
input.write(`${JSON.stringify({ kind: "request", messageId: "execute", method: "execute", runId: "run", operationId: "operation", requestId: "request", payload: {} })}\n`);
const final = await Promise.race([finalObserved, timeout(2000)]);
const accepted = messages.find(message => message.inReplyTo === "execute");
input.write(`${JSON.stringify({ kind: "request", messageId: "ack", method: "ack", streamId: final.streamId, lastAppliedSequence: final.sequence })}\n`);
await waitFor(() => messages.some(message => message.inReplyTo === "ack"));
const ack = messages.find(message => message.inReplyTo === "ack");
input.end();
await serving;

const beforeExpiry = replayStore.resume({
  streamId: final.streamId,
  previousBinding: { moduleInstanceId: hello.moduleInstanceId, connectionGeneration: hello.connectionGeneration },
  lastAppliedSequence: final.sequence,
});
now += 11;
const afterExpiry = replayStore.resume({
  streamId: final.streamId,
  previousBinding: { moduleInstanceId: hello.moduleInstanceId, connectionGeneration: hello.connectionGeneration },
  lastAppliedSequence: -1,
});
const result = {
  accepted: accepted?.ok,
  finalOutcome: final.outcome,
  finalSequence: final.sequence,
  ackOk: ack?.ok,
  replayBeforeExpiry: beforeExpiry.ok,
  replayBeforeExpiryEvents: beforeExpiry.ok ? beforeExpiry.events.length : 0,
  replayAfterTtl: afterExpiry.ok,
  replayAfterTtlCode: afterExpiry.ok ? undefined : afterExpiry.code,
  streamConnections: server.streamConnections.size,
  deliveryChains: server.streamDeliveryChains.size,
  serveReturned: true,
};
console.log(JSON.stringify(result, null, 2));

assert.equal(result.accepted, true);
assert.equal(result.finalOutcome, "completed");
assert.equal(result.ackOk, true);
assert.equal(result.replayBeforeExpiry, true);
assert.equal(result.replayBeforeExpiryEvents, 0);
assert.equal(result.replayAfterTtl, false);
assert.equal(result.replayAfterTtlCode, "CURSOR_EXPIRED");
assert.equal(result.streamConnections, 0);
assert.equal(result.deliveryChains, 1);

async function waitFor(predicate) {
  const deadline = Date.now() + 2000;
  while (!predicate()) {
    if (Date.now() >= deadline) throw new Error("Timed out waiting for sidecar message.");
    await new Promise(resolve => setTimeout(resolve, 1));
  }
}

function timeout(ms) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error("Timed out waiting for sidecar final event.")), ms));
}
