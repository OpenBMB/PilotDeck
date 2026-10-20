import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import { AgentLoopSidecarServer } from "../../../../src/agent/modules/sidecar.js";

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

const capabilities = {
  capabilitiesVersion: "2.0",
  runtimeObservation: 1,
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
}), { capabilities });
const serving = server.serve(input, output);
input.write(`${JSON.stringify({ kind: "request", messageId: "hello", method: "hello", payload: { runtimeObservation: 1 } })}\n`);
await waitFor(() => messages.some(message => message.inReplyTo === "hello"));
const hello = messages.find(message => message.inReplyTo === "hello");
input.write(`${JSON.stringify({ kind: "request", messageId: "execute", method: "execute", runId: "run", operationId: "operation", requestId: "request", runtimeCorrelation: { traceId: "trace", spanId: "span", sessionId: "s", turnId: "t" }, payload: {} })}\n`);
const final = await Promise.race([finalObserved, timeout(2000)]);
input.end();
await serving;

const observationReplay = server.observationReplays.get(final.streamId);
const replay = server.replayStore.resume({
  streamId: final.streamId,
  previousBinding: { moduleInstanceId: hello.moduleInstanceId, connectionGeneration: hello.connectionGeneration },
  lastAppliedSequence: -1,
});
const result = {
  accepted: messages.some(message => message.inReplyTo === "execute" && message.ok === true),
  finalOutcome: final.outcome,
  serveReturned: true,
  streamConnections: server.streamConnections.size,
  deliveryChains: server.streamDeliveryChains.size,
  observationReplays: server.observationReplays.size,
  observationReplayRetained: !!observationReplay,
  observationReplayEnded: observationReplay?.ended,
  observationRecords: observationReplay?.buffer.snapshot().records.length,
  businessReplayAfterServe: replay.ok,
  businessReplayFinal: replay.ok && replay.events.some(event => event.final === true),
};
console.log(JSON.stringify(result, null, 2));

assert.equal(result.accepted, true);
assert.equal(result.finalOutcome, "completed");
assert.equal(result.streamConnections, 0);
assert.equal(result.deliveryChains, 1);
assert.equal(result.observationReplays, 1);
assert.equal(result.observationReplayRetained, true);
assert.equal(result.observationReplayEnded, true);
assert.equal(result.businessReplayAfterServe, true);
assert.equal(result.businessReplayFinal, true);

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
