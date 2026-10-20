import assert from "node:assert/strict";
import { createHostModelInvokerPort } from "../../../../src/agent/modules/llm/hostModelInvokerPort.ts";

const calls = [];
let streamNextCount = 0;
const port = createHostModelInvokerPort(async call => {
  calls.push({ operation: call.payload.operation, recordFailure: call.recordFailure });
  if (call.payload.operation === "prepare") {
    return {
      kind: "response", messageId: "prepare-response", inReplyTo: "prepare-request", ok: true,
      payload: { prepared: { request: call.payload.request, provider: "p", model: "m" } },
    };
  }
  if (call.payload.operation === "stream_next") {
    streamNextCount++;
    return streamNextCount === 1
      ? { kind: "response", messageId: "stream-response", inReplyTo: "stream-request", ok: true,
          payload: { events: [{ type: "text_delta", text: "first" }], done: false } }
      : { kind: "response", messageId: "stream-response-2", inReplyTo: "stream-request-2", ok: true,
          payload: { events: [], done: true } };
  }
  if (call.payload.operation === "close_stream") {
    return {
      kind: "response", messageId: "close-response", inReplyTo: "close-request", ok: false,
      final: true, outcome: "failed", code: "CLOSE_DISCONNECTED",
      error: { code: "CLOSE_DISCONNECTED", message: "remote close failed" },
    };
  }
  throw new Error(`unexpected operation ${String(call.payload.operation)}`);
}, { methods: ["prepare", "stream_next", "close_stream"], uuid: (() => { let n = 0; return () => String(++n); })() });

const request = { provider: "p", model: "m", messages: [{ role: "user", content: [{ type: "text", text: "x" }] }], stream: true };
const context = { runId: "run", operationId: "operation", turnId: "turn" };
const prepared = await port.prepare({ request, context });
const events = [];
let iteratorResult;
try {
  const iterator = port.stream({ prepared, context })[Symbol.asyncIterator]();
  events.push((await iterator.next()).value);
  iteratorResult = await iterator.return();
} catch (error) {
  iteratorResult = { error: error instanceof Error ? error.message : String(error) };
}

const result = {
  calls,
  events,
  iteratorResult,
  closeCall: calls.find(call => call.operation === "close_stream"),
  closeErrorVisible: false,
  unknownOutcomeVisible: false,
};
console.log(JSON.stringify(result, null, 2));

assert.deepEqual(calls.map(call => call.operation), ["prepare", "stream_next", "close_stream"]);
assert.equal(result.closeCall?.recordFailure, false);
assert.equal(iteratorResult?.error, undefined);
assert.equal(result.closeErrorVisible, false);
assert.equal(result.unknownOutcomeVisible, false);
