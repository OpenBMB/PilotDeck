import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import { AgentLoopSidecarServer } from "../../../../src/agent/modules/sidecar.js";

const firstInput = new PassThrough();
const firstOutput = new PassThrough();
const firstMessages = collectMessages(firstOutput);
const capabilities = {
  capabilitiesVersion: "2.0",
  methods: [
    { name: "execute", enabled: true, profiles: ["streaming"], cancel: true, resumeSupport: "streaming" },
    { name: "resume", enabled: true },
    { name: "ack", enabled: true },
  ],
};
const server = new AgentLoopSidecarServer(({ callModule }) => ({
  loop: {
    async *run() {
      const response = await callModule({
        runId: "run",
        operationId: "operation",
        requestId: "request",
        module: "model",
        payload: { operation: "disconnect-probe" },
        idempotencyKey: "disconnect-probe-call",
      });
      yield { type: "text_delta", text: response.ok ? "released" : "rejected" };
      return { result: { type: "success" }, messages: [] };
    },
  },
  input: {},
}), { capabilities, uuid: (() => { let n = 0; return () => String(++n); })() });

const firstServing = server.serve(firstInput, firstOutput);
firstInput.write(`${JSON.stringify({ kind: "request", messageId: "hello", method: "hello", payload: {} })}\n`);
await waitFor(() => firstMessages.messages.some(message => message.inReplyTo === "hello"));
const hello = firstMessages.messages.find(message => message.inReplyTo === "hello");
firstInput.write(`${JSON.stringify({ kind: "request", messageId: "execute", method: "execute", runId: "run", operationId: "operation", requestId: "request", payload: {} })}\n`);
await waitFor(() => firstMessages.messages.some(message => message.inReplyTo === "execute"));
await waitFor(() => firstMessages.messages.some(message => message.kind === "request" && message.method === "module_call"));
const accepted = firstMessages.messages.find(message => message.inReplyTo === "execute");
const moduleCall = firstMessages.messages.find(message => message.kind === "request" && message.method === "module_call");
firstInput.end();
const firstServeReturnedBeforeResume = await settles(firstServing, 50);
const pendingCallsAfterDisconnect = server.pendingCalls.size;

const secondInput = new PassThrough();
const secondOutput = new PassThrough();
const secondMessages = collectMessages(secondOutput);
const secondServing = server.serve(secondInput, secondOutput);
secondInput.write(`${JSON.stringify({
  kind: "request",
  messageId: "resume",
  method: "resume",
  streamId: accepted.streamId,
  previousBinding: {
    moduleInstanceId: hello.moduleInstanceId,
    connectionGeneration: hello.connectionGeneration,
  },
  lastAppliedSequence: -1,
})}\n`);
await waitFor(() => secondMessages.messages.some(message => message.inReplyTo === "resume"));
const replayedModuleCall = secondMessages.messages.find(message => message.kind === "request" && message.method === "module_call");
secondInput.write(`${JSON.stringify({
  kind: "response",
  messageId: "module-response",
  inReplyTo: replayedModuleCall.messageId,
  requestId: replayedModuleCall.requestId,
  ok: true,
  payload: { released: true },
})}\n`);
await waitFor(() => secondMessages.messages.some(message => message.kind === "event" && message.final === true));
const final = secondMessages.messages.find(message => message.kind === "event" && message.final === true);
secondInput.end();
await secondServing;
await firstServing;

const result = {
  accepted: accepted?.ok,
  streamId: accepted.streamId,
  firstModuleCallMessageId: moduleCall.messageId,
  replayedModuleCall: replayedModuleCall.messageId === moduleCall.messageId,
  firstServeReturnedBeforeResume,
  pendingCallsAfterDisconnect,
  pendingCallsAfterResume: server.pendingCalls.size,
  finalOutcome: final.outcome,
  firstServeReturned: true,
  secondServeReturned: true,
  streamConnections: server.streamConnections.size,
};
console.log(JSON.stringify(result, null, 2));

assert.equal(result.accepted, true);
assert.equal(result.replayedModuleCall, true);
assert.equal(result.firstServeReturnedBeforeResume, false);
assert.equal(result.pendingCallsAfterDisconnect, 1);
assert.equal(result.pendingCallsAfterResume, 0);
assert.equal(result.finalOutcome, "completed");
assert.equal(result.streamConnections, 0);

function collectMessages(output) {
  const messages = [];
  let buffered = "";
  output.on("data", chunk => {
    buffered += chunk.toString("utf8");
    const lines = buffered.split("\n");
    buffered = lines.pop() ?? "";
    for (const line of lines) if (line.trim()) messages.push(JSON.parse(line));
  });
  return { messages };
}

async function waitFor(predicate) {
  const deadline = Date.now() + 2000;
  while (!predicate()) {
    if (Date.now() >= deadline) throw new Error("Timed out waiting for sidecar message.");
    await new Promise(resolve => setTimeout(resolve, 1));
  }
}

async function settles(promise, ms) {
  const marker = Symbol("pending");
  const result = await Promise.race([promise.then(() => true), new Promise(resolve => setTimeout(() => resolve(marker), ms))]);
  return result === true;
}
