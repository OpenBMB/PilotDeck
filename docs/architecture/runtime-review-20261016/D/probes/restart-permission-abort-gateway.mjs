import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = process.env.D_PERMISSION_SOURCE_ROOT ? resolve(process.env.D_PERMISSION_SOURCE_ROOT) : resolve(here, "../../../../..");
if (process.env.D_PERMISSION_SOURCE_ROOT) assert(root.startsWith(resolve(here, "../artifacts") + "/"));
const runName = process.env.D_PERMISSION_RUN ?? "gateway-permission-abort-recovery";
assert(/^[a-z0-9-]+$/.test(runName));
const output = resolve(here, "../artifacts", runName);
const {rows: [previous]} = JSON.parse(await readFile(resolve(output, "summary.json"), "utf8"));
const load = path => import(pathToFileURL(resolve(root, path)));
const { AgentLoopSidecarServer, AgentLoopSidecarTcpServer } = await load("src/agent/index.ts");
const { createSidecarExecution } = await load("src/cli/pilotdeck-agent-loop-default-factory.ts");
const { createLocalGateway } = await load("src/cli/createLocalGateway.ts");
const { createAgentProjectSessionStorage } = await load("src/session/storage/ProjectSessionStorage.ts");
const { replayTranscriptEntries } = await load("src/session/transcript/TranscriptReplay.ts");
const { validateToolProjection } = await load("src/agent/runtime/context/ContextStore.ts");
const { DEFAULT_MODEL_CAPABILITIES } = await load("src/model/protocol/capabilities.ts");
const moduleCalls = [];
let factoryCalls = 0;
const sidecar = new AgentLoopSidecarTcpServer(new AgentLoopSidecarServer(async input => {
  factoryCalls++;
  return createSidecarExecution({...input, callModule: async call => {
    moduleCalls.push({module: call.module, operation: call.payload?.operation});
    return input.callModule(call);
  }});
}));
let modelRequests = 0;
let toolExecutions = 0;
const model = {
  async *stream() { modelRequests++; yield {type: "request_started", provider: "test", model: "test"}; yield {type: "message_start", role: "assistant"}; yield {type: "text_delta", text: "restarted"}; yield {type: "message_end", finishReason: "stop"}; },
  async complete() { return {role: "assistant", content: [{type: "text", text: "restarted"}], finishReason: "stop"}; },
  getCapabilities: () => DEFAULT_MODEL_CAPABILITIES,
  getMultimodal: () => ({input: ["text"]}), getProviderProtocol: () => "openai", getProviderBaseUrl: () => undefined,
};
const address = await sidecar.listen({host: "127.0.0.1", port: 0});
const local = createLocalGateway({
  projectRoot: previous.root, pilotHome: previous.root, permissionMode: "default",
  env: {PILOTDECK_AGENT_LOOP_TRANSPORT: "tcp", PILOTDECK_AGENT_LOOP_TCP_HOST: address.host,
    PILOTDECK_AGENT_LOOP_TCP_PORT: String(address.port), PILOTDECK_AGENT_LOOP_CONNECT_TIMEOUT_MS: "500"},
  __testModelFactory: () => model,
  extraTools: [{name: "host_probe", description: "D restart observation", kind: "custom", inputSchema: {type: "object"},
    isReadOnly: () => true, isConcurrencySafe: () => true, execute: async () => {toolExecutions++; return {content: [{type: "text", text: "done"}]}; }}],
});
const events = [];
let callerError = null;
try {
  for await (const event of local.gateway.submitTurn({sessionKey: "tcp-deployment-session", channelKey: "test", projectKey: previous.root,
    message: "Continue after a fresh Gateway process.", runId: "tcp-fresh-process-run", timeoutMs: 5000})) events.push(event);
} catch (error) { callerError = {message: error.message, code: error.code}; }
finally { await local.dispose(); await sidecar.close(); }
const storage = createAgentProjectSessionStorage({projectRoot: previous.root, pilotHome: previous.root, sessionId: "tcp-deployment-session"});
let result;
try {
  const {entries} = await storage.restore();
  let replayProjectionError = null;
  try { validateToolProjection(replayTranscriptEntries(entries).messages); }
  catch (error) { replayProjectionError = error.message; }
  const messages = entries.filter(entry => entry.message?.content?.some(block => block.type === "tool_result" && block.toolCallId === "host-probe-call"));
  const receipts = [];
  for (const entry of messages) {
    assert(entry.runtimeCommit);
    assert((await storage.transcript.queryCommitEntries(entry.runtimeCommit.operationId)).some(queried => queried.entryId === entry.entryId));
    receipts.push({sequence: entry.sequence, runtimeCommit: entry.runtimeCommit});
  }
  result = {node: process.version, sourceRoot: root, pid: process.pid, factoryCalls, modelRequests, toolExecutions, moduleCalls, callerError, events, replayProjectionError, receipts,
    effectCounter: previous.mode === "effect abort" ? await readFile(resolve(previous.root, "effect-counter.txt"), "utf8") : undefined,
    turns: entries.filter(entry => entry.type === "turn_result").map(entry => ({turnId: entry.turnId, type: entry.result.type, errors: entry.result.errors}))};
  await writeFile(resolve(output, "fresh-process.entries.json"), JSON.stringify(entries, null, 2) + "\n");
} finally { await storage.dispose(); }
await writeFile(resolve(output, "fresh-process-recovery.json"), JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify(result, null, 2));
