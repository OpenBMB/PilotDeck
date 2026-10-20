import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createAuditSessionProvider } from "./session-world-provider.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../..");
const runName = process.env.D_GATEWAY_PENDING_RUN ?? "gateway-pending-provider-close";
assert(/^[a-z0-9-]+$/.test(runName));
const output = resolve(here, "../artifacts", runName);
assert(!existsSync(output));
await mkdir(output);
await writeFile(resolve(output, "pilotdeck.yaml"), await readFile(resolve(here, "../artifacts/session-world-write-allow/allow/pilotdeck.yaml")));
const load = path => import(pathToFileURL(resolve(root, path)));
const { createLocalGateway } = await load("src/cli/createLocalGateway.ts");
const { DEFAULT_MODEL_CAPABILITIES } = await load("src/model/protocol/capabilities.ts");
const { createAgentProjectSessionStorage } = await load("src/session/storage/ProjectSessionStorage.ts");
const events = [];
const note = (kind, data = {}) => events.push({index: events.length, kind, ...data});
const unhandled = [];
if (process.env.D_OBSERVE_REJECTIONS === "1") process.on("unhandledRejection", reason => {
  const error = {message: reason?.message ?? String(reason), stack: reason?.stack};
  unhandled.push(error); note("unhandled-rejection", error);
});
const audit = createAuditSessionProvider(output, "workspace-write");
let release;
const gate = new Promise(resolveGate => {release = resolveGate;});
let entered;
const ready = new Promise(resolveReady => {entered = resolveReady;});
const originalCreate = audit.provider.createSession;
audit.provider.createSession = async binding => {
  const handle = await originalCreate.call(audit.provider, binding);
  note("provider-handle-created-blocked");
  entered();
  await gate;
  note("provider-handle-returning");
  return handle;
};
let modelRequests = 0;
const model = {
  async *stream(request) {
    modelRequests++; note("model-stream-entered");
    yield {type: "request_started", provider: request.provider, model: request.model};
    yield {type: "message_start", role: "assistant"};
    yield {type: "text_delta", text: "D pending close observation"};
    yield {type: "message_end", finishReason: "stop"};
  },
  async complete() {return {role: "assistant", content: [], finishReason: "stop"};},
  getCapabilities: () => DEFAULT_MODEL_CAPABILITIES,
  getMultimodal: () => ({input: ["text"]}), getProviderProtocol: () => "openai", getProviderBaseUrl: () => undefined,
};
const local = createLocalGateway({projectRoot: output, pilotHome: output,
  sessionExecutionProvider: audit.provider, sessionExecutionStorageRoot: resolve(output, "session-worlds"),
  env: {PILOTDECK_AGENT_LOOP_TRANSPORT: "stdio", PILOTDECK_AGENT_LOOP_SIDECAR_PATH: resolve(here, "permission-stdio-bootstrap.ts"),
    D_STDIO_DIRECTORY: output, D_STDIO_SOURCE_ROOT: root}, __testModelFactory: () => model,
});
let callerError = null;
let streamDone = false;
const gatewayEvents = [];
const submit = (async () => {
  try {
    for await (const event of local.gateway.submitTurn({sessionKey: "D-gateway-pending-close", projectKey: output,
      channelKey: "test", message: "Observe pending session shutdown", runId: "D-pending-close-turn", timeoutMs: 5000})) {
      gatewayEvents.push(event); note("gateway-event", {type: event.type, code: event.code});
    }
  } catch (error) {callerError = {message: error.message, code: error.code ?? null}; note("submit-rejected", callerError);}
  finally {streamDone = true; note("submit-ended");}
})();
let disposeDone = false;
let disposeError = null;
let disposing;
let checkpoint;
let atDisposeReturn;
const watchdog = setTimeout(() => {note("watchdog-release"); release();}, 10000);
try {
  await ready;
  note("local-dispose-called");
  disposing = local.dispose().then(() => {
    disposeDone = true;
    atDisposeReturn = {provider: structuredClone(audit.state), modelRequests, streamDone};
    note("local-dispose-returned");
  }, error => {disposeError = String(error); note("local-dispose-rejected", {error: disposeError});});
  await new Promise(resolveTurn => setImmediate(resolveTurn));
  checkpoint = {disposeDone, modelRequests, streamDone, provider: structuredClone(audit.state)};
  note("before-release-checkpoint", {disposeDone, modelRequests, streamDone});
  release();
  await Promise.all([submit, disposing]);
  await new Promise(resolveTurn => setImmediate(resolveTurn));
} finally {
  release();
  await submit;
  await (disposing ?? local.dispose());
  clearTimeout(watchdog);
}
const storage = createAgentProjectSessionStorage({projectRoot: output, pilotHome: output, sessionId: "D-gateway-pending-close"});
let entries;
try {entries = (await storage.restore()).entries;} finally {await storage.dispose();}
const result = {node: process.version, pid: process.pid, checkpoint, atDisposeReturn, disposeDone, disposeError,
  streamDone, callerError, modelRequests, events, gatewayEvents, provider: audit.state, unhandled,
  transcriptPath: storage.transcriptPath, entries,
  sidecarLifecycle: existsSync(resolve(output, "stdio-lifecycle.json")) ? JSON.parse(await readFile(resolve(output, "stdio-lifecycle.json"), "utf8")) : null,
  method: "Full production Gateway local.dispose while supported audit provider holds actual native world handle before create return; explicit barrier and complete original event/cleanup record"};
if (result.sidecarLifecycle) {
  assert.equal(result.sidecarLifecycle.exitCode, 0);
  assert.throws(() => process.kill(result.sidecarLifecycle.pid, 0), error => error.code === "ESRCH");
}
await writeFile(resolve(output, "result.json"), JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify({pid: process.pid, checkpoint, atDisposeReturn, disposeDone, disposeError, callerError,
  modelRequests, events, provider: audit.state.lifecycle}, null, 2));
