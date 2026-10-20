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
  methods: [
    { name: "execute", enabled: true, profiles: ["streaming"], cancel: true, resumeSupport: "streaming" },
    { name: "cancel", enabled: true },
    { name: "status", enabled: true },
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
input.write(`${JSON.stringify({ kind: "request", messageId: "hello", method: "hello", payload: {} })}\n`);
await waitFor(() => messages.some(message => message.inReplyTo === "hello"));
const hello = messages.find(message => message.inReplyTo === "hello");
input.write(`${JSON.stringify({ kind: "request", messageId: "caps", method: "capabilities", payload: {} })}\n`);
await waitFor(() => messages.some(message => message.inReplyTo === "caps"));
input.write(`${JSON.stringify({ kind: "request", messageId: "execute", method: "execute", runId: "run", operationId: "operation", requestId: "request", payload: {} })}\n`);
await Promise.race([finalObserved, timeout(2000)]);
const accepted = messages.find(message => message.inReplyTo === "execute");
const final = messages.find(message => message.kind === "event" && message.final === true);
input.end();
await serving;

const replayStore = server.replayStore;
const replay = replayStore.resume({
  streamId: final.streamId,
  previousBinding: {
    moduleInstanceId: hello.moduleInstanceId,
    connectionGeneration: hello.connectionGeneration,
  },
  lastAppliedSequence: -1,
});
const result = {
  accepted: accepted?.ok,
  streamId: final.streamId,
  finalOutcome: final.outcome,
  serveReturned: true,
  streamConnections: server.streamConnections.size,
  deliveryChains: server.streamDeliveryChains.size,
  replayAfterServe: replay.ok,
  replayedEvents: replay.ok ? replay.events.length : 0,
  replayedFinal: replay.ok ? replay.events.some(event => event.final === true) : false,
  replayCode: replay.ok ? undefined : replay.code,
};
console.log(JSON.stringify(result, null, 2));

assert.equal(result.accepted, true);
assert.equal(result.finalOutcome, "completed");
assert.equal(result.streamConnections, 0);
assert.equal(result.serveReturned, true);
assert.equal(result.replayAfterServe, true);
assert.equal(result.replayedFinal, true);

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
