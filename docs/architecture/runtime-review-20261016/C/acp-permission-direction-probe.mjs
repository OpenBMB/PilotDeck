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
  throw new Error("ACP permission direction probe must not start a Module Protocol execution.");
});
const serving = server.serve(input, output);
const permissionRequest = {
  jsonrpc: "2.0",
  id: 9,
  method: "session/request_permission",
  params: {
    sessionId: "session",
    toolCall: { toolCallId: "tool-call", title: "probe" },
    options: [{ optionId: "allow", name: "Allow", kind: "allow_once" }],
  },
};
input.end(`${JSON.stringify(permissionRequest)}\n`);
await serving;

const response = responses[0];
const result = {
  sent: permissionRequest,
  received: response,
  responseCount: responses.length,
  receivedKind: response?.kind,
  receivedCode: response?.code,
  jsonRpcResponse: response?.jsonrpc === "2.0",
  executionStarted: false,
  directionLimitation: "client-sent request cannot prove agent-to-client permission event delivery",
};
console.log(JSON.stringify(result, null, 2));

assert.equal(responses.length, 1);
assert.equal(response.kind, "error");
assert.equal(response.code, "INVALID_KIND");
assert.equal(result.jsonRpcResponse, false);
