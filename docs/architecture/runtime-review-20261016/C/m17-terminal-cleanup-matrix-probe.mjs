import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import { AgentLoopSidecarServer } from "../../../../src/agent/modules/sidecar.js";
import { AgentLoopResultUnknownError } from "../../../../src/agent/modules/transport/operationLedger.ts";

const cases = ["completed", "ordinary-failed", "result-unknown"];
const results = [];
for (const outcome of cases) results.push(await runCase(outcome));

console.log(JSON.stringify({ probe: "m17-terminal-cleanup-matrix", cases: results }, null, 2));

assert.deepEqual(results.map(result => result.outcome), cases);
for (const result of results) {
  assert.equal(result.accepted, true);
  assert.equal(result.finalSeen, true);
  assert.equal(result.streamConnections, 0);
  assert.equal(result.serveReturned, true);
  assert.equal(result.deliveryChains, 1);
  assert.equal(result.replayAfterServe, true);
  assert.equal(result.replayedFinal, true);
}
assert.equal(results.find(result => result.outcome === "completed").finalOutcome, "completed");
assert.equal(results.find(result => result.outcome === "ordinary-failed").finalOutcome, "failed");
assert.equal(results.find(result => result.outcome === "result-unknown").finalOutcome, "result_unknown");

async function runCase(outcome) {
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
        if (outcome === "ordinary-failed") throw new Error("provider lost after acceptance");
        if (outcome === "result-unknown") throw new AgentLoopResultUnknownError();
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
  input.write(`${JSON.stringify({ kind: "request", messageId: "execute", method: "execute", runId: "run", operationId: "operation", requestId: "request", payload: {} })}\n`);
  const final = await Promise.race([finalObserved, timeout(2000)]);
  const accepted = messages.find(message => message.inReplyTo === "execute");
  input.end();
  await serving;

  const replay = server.replayStore.resume({
    streamId: final.streamId,
    previousBinding: { moduleInstanceId: hello.moduleInstanceId, connectionGeneration: hello.connectionGeneration },
    lastAppliedSequence: -1,
  });
  return {
    outcome,
    accepted: accepted?.ok,
    finalSeen: final.final === true,
    finalOutcome: final.outcome,
    serveReturned: true,
    streamConnections: server.streamConnections.size,
    deliveryChains: server.streamDeliveryChains.size,
    replayAfterServe: replay.ok,
    replayedEvents: replay.ok ? replay.events.length : 0,
    replayedFinal: replay.ok ? replay.events.some(event => event.final === true) : false,
    replayCode: replay.ok ? undefined : replay.code,
  };
}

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
