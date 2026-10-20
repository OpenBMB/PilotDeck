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
  throw new Error("ACP method matrix must not start a Module Protocol execution.");
});
const serving = server.serve(input, output);
const requests = [
  { id: 1, method: "initialize", params: { protocolVersion: 1, clientCapabilities: {}, clientInfo: { name: "probe", version: "1" } } },
  { id: 2, method: "session/new", params: { cwd: "/tmp", mcpServers: [] } },
  { id: 3, method: "session/prompt", params: { sessionId: "session", prompt: [{ type: "text", text: "hello" }] } },
  { id: 4, method: "session/cancel", params: { sessionId: "session" } },
  { id: 5, method: "session/update", params: { sessionId: "session", update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "x" } } } },
];
input.end(`${requests.map(request => JSON.stringify({ jsonrpc: "2.0", ...request })).join("\n")}\n`);
await serving;

const result = {
  requests,
  responses: responses.map(response => ({ id: response.id, kind: response.kind, code: response.code,
    jsonrpc: response.jsonrpc, message: response.message })),
  responseCount: responses.length,
  allInvalidModuleKind: responses.every(response => response.kind === "error" && response.code === "INVALID_KIND"),
  jsonRpcAccepted: responses.some(response => response.jsonrpc === "2.0"),
};
console.log(JSON.stringify(result, null, 2));

assert.equal(responses.length, requests.length);
assert.equal(result.allInvalidModuleKind, true);
assert.equal(result.jsonRpcAccepted, false);
assert.deepEqual(responses.map(response => response.id), [undefined, undefined, undefined, undefined, undefined]);
