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

const server = new AgentLoopSidecarServer(() => ({
  loop: {
    async *run() {
      throw new Error("provider connection lost after acceptance");
    },
  },
  input: {},
}));
const serving = server.serve(input, output);
input.write(`${JSON.stringify({
  kind: "request",
  messageId: "execute-ordinary-error",
  method: "execute",
  runId: "run-ordinary-error",
  operationId: "operation-ordinary-error",
  requestId: "request-ordinary-error",
  payload: {},
})}\n`);
await Promise.race([
  finalObserved,
  new Promise((_, reject) => setTimeout(() => reject(new Error("Timed out waiting for sidecar final event.")), 2000)),
]);
input.end();
await serving;

const accepted = messages.find(message => message.inReplyTo === "execute-ordinary-error");
const finals = messages.filter(message => message.kind === "event" && message.final === true);
const final = finals.at(-1);
const result = {
  accepted: { ok: accepted?.ok, streamId: accepted?.streamId },
  final: final && {
    eventType: final.eventType,
    outcome: final.outcome,
    code: final.code,
    error: final.error,
  },
  finalCount: finals.length,
  hasResultUnknown: finals.some(message => message.outcome === "result_unknown" || message.eventType === "agent.execute.unknown"),
};
console.log(JSON.stringify(result, null, 2));

assert.equal(accepted?.ok, true);
assert.equal(finals.length, 1);
assert.equal(final?.eventType, "agent.execute.failed");
assert.equal(final?.outcome, "failed");
assert.equal(result.hasResultUnknown, false);
