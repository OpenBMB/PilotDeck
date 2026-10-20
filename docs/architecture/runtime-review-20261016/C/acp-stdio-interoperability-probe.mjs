import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import { AgentLoopSidecarServer } from "../../../../src/agent/modules/sidecar.js";

const input = new PassThrough();
const output = new PassThrough();
const responses = [];
let buffered = "";
output.on("data", chunk => {
  buffered += chunk.toString("utf8");
  const lines = buffered.split("\n");
  buffered = lines.pop() ?? "";
  for (const line of lines) if (line.trim()) responses.push(JSON.parse(line));
});

const server = new AgentLoopSidecarServer(() => {
  throw new Error("ACP initialize must not start a Module Protocol execution.");
});
const serving = server.serve(input, output);
const acpInitialize = {
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: { protocolVersion: 1, clientCapabilities: {}, clientInfo: { name: "probe", version: "1" } },
};
input.end(`${JSON.stringify(acpInitialize)}\n`);
await serving;

const response = responses[0];
const result = {
  sent: acpInitialize,
  received: response,
  receivedMessageKind: response?.kind,
  receivedCode: response?.code,
  jsonRpcResponse: response?.jsonrpc === "2.0",
  acpInitializeAccepted: response?.jsonrpc === "2.0" && response?.id === 1,
};
console.log(JSON.stringify(result, null, 2));

assert.equal(responses.length, 1);
assert.equal(response.kind, "error");
assert.equal(response.code, "INVALID_KIND");
assert.equal(result.jsonRpcResponse, false);
assert.equal(result.acpInitializeAccepted, false);
