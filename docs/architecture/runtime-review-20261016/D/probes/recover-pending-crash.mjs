import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {existsSync} from "node:fs";
import {mkdir, readFile, writeFile} from "node:fs/promises";
import {dirname, resolve} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";

const self = fileURLToPath(import.meta.url);
const here = dirname(self);
const root = resolve(here, "../../../../..");
const source = resolve(here, "../artifacts/cross-session-permission-crash-delayed");
const output = resolve(here, "../artifacts/pending-crash-same-root-recovery");
const projectRoot = resolve(source, "project");
const load = path => import(pathToFileURL(resolve(root, path)));
const readJson = async path => JSON.parse(await readFile(path, "utf8"));
const baseline = await readJson(resolve(source, "result.json"));
const sessionId = id => `D-cross-permission-${id}`;
const newTurnId = id => `D-pending-crash-recovery-${id}`;

if (process.argv[2] === "--case") {
  const id = process.argv[3];
  assert(["A", "B"].includes(id));
  const directory = resolve(output, id);
  const {createAgentProjectSessionStorage} = await load("src/session/storage/ProjectSessionStorage.ts");
  const options = {projectRoot, pilotHome: projectRoot, sessionId: sessionId(id)};
  const seed = createAgentProjectSessionStorage(options);
  const before = await readFile(seed.transcriptPath, "utf8");
  await writeFile(resolve(directory, "before.transcript.jsonl"), before);
  await seed.dispose();
  const binding = baseline.provider.bindings.find(binding => binding.sessionKey === sessionId(id));
  const file = resolve(binding.storage.workspace, "cross-session-effect.txt");
  const effectBefore = await readFile(file, "utf8");
  const {createLocalGateway} = await load("src/cli/createLocalGateway.ts");
  const {DEFAULT_MODEL_CAPABILITIES} = await load("src/model/protocol/capabilities.ts");
  const {ToolRuntime} = await load("src/tool/execution/ToolRuntime.ts");
  const {PermissionRuntime} = await load("src/permission/decision/PermissionRuntime.ts");
  const {createAuditSessionProvider} = await import("./session-world-provider.mjs");
  const provider = createAuditSessionProvider(projectRoot, "workspace-write");
  const modelRequests = [];
  const toolCalls = [];
  const decisions = [];
  const originalExecute = ToolRuntime.prototype.execute;
  const originalDecide = PermissionRuntime.prototype.decide;
  ToolRuntime.prototype.execute = function(...args) {toolCalls.push(structuredClone(args[0])); return originalExecute.apply(this, args);};
  PermissionRuntime.prototype.decide = async function(...args) {const value = await originalDecide.apply(this, args); decisions.push(value); return value;};
  const model = {
    async *stream(request) {
      modelRequests.push(structuredClone(request));
      yield {type: "request_started", provider: request.provider, model: request.model};
      yield {type: "message_start", role: "assistant"};
      yield {type: "text_delta", text: `D pending-crash recovery ${id} observation.`};
      yield {type: "message_end", finishReason: "stop"};
    },
    async complete() {return {role: "assistant", content: [], finishReason: "stop"};},
    getCapabilities: () => DEFAULT_MODEL_CAPABILITIES,
    getMultimodal: () => ({input: ["text"]}), getProviderProtocol: () => "openai", getProviderBaseUrl: () => undefined,
  };
  const local = createLocalGateway({projectRoot, pilotHome: projectRoot, permissionMode: "default",
    sessionExecutionProvider: provider.provider, sessionExecutionStorageRoot: resolve(projectRoot, "session-worlds"),
    env: {PILOTDECK_AGENT_LOOP_TRANSPORT: "stdio", PILOTDECK_AGENT_LOOP_SIDECAR_PATH: resolve(here, "permission-stdio-bootstrap.ts"),
      D_STDIO_DIRECTORY: directory, D_STDIO_SOURCE_ROOT: root}, __testModelFactory: () => model});
  const events = [];
  let callerError = null;
  try {
    for await (const event of local.gateway.submitTurn({sessionKey: sessionId(id), channelKey: "test", projectKey: projectRoot,
      message: `Continue session ${id} after pending sidecar crash.`, runId: newTurnId(id), timeoutMs: 6000})) events.push(event);
  } catch (error) {callerError = {code: error.code ?? null, message: error.message};}
  finally {await local.dispose(); ToolRuntime.prototype.execute = originalExecute; PermissionRuntime.prototype.decide = originalDecide;}
  const storage = createAgentProjectSessionStorage(options);
  try {
    const {entries} = await storage.restore();
    const after = await readFile(storage.transcriptPath, "utf8");
    const child = existsSync(resolve(directory, "stdio-lifecycle.json")) ? await readJson(resolve(directory, "stdio-lifecycle.json")) : null;
    const calls = child ? (await readFile(resolve(directory, "stdio-module-calls.jsonl"), "utf8")).trim().split("\n").map(JSON.parse) : [];
    const result = {id, pid: process.pid, node: process.version, projectRoot, transcriptPath: storage.transcriptPath,
      originalEntryCount: before.trim().split("\n").length, originalPrefixUnchanged: after.startsWith(before),
      events, callerError, modelRequests, toolCalls, decisions, provider: provider.state, child, calls,
      effectBefore, effectAfter: await readFile(file, "utf8"), newTurnId: newTurnId(id)};
    await writeFile(resolve(directory, "after.entries.json"), JSON.stringify(entries, null, 2) + "\n");
    await writeFile(resolve(directory, "result.json"), JSON.stringify(result, null, 2) + "\n");
    assert(result.originalPrefixUnchanged);
    assert.equal(result.effectAfter, effectBefore);
    console.log(JSON.stringify({id, pid: process.pid, child, modelRequests: modelRequests.length,
      toolCalls: toolCalls.length, callerError, terminalEvents: events.filter(event => ["error", "turn_completed"].includes(event.type))}, null, 2));
  } finally {await storage.dispose();}
} else if (["--query", "--query-detail"].includes(process.argv[2])) {
  const target = resolve(output, process.argv[2] === "--query-detail" ? "fresh-process-detail.json" : "fresh-process-query.json");
  assert(!existsSync(target));
  const {createAgentProjectSessionStorage} = await load("src/session/storage/ProjectSessionStorage.ts");
  const {SessionAgentLoopOperationLedger} = await load("src/agent/modules/transport/sessionOperationLedger.ts");
  const {replayTranscriptEntries} = await load("src/session/transcript/TranscriptReplay.ts");
  const {ContextStore, validateCompletedToolProjection} = await load("src/agent/runtime/context/ContextStore.ts");
  const reports = [];
  for (const id of ["A", "B"]) {
    const directory = resolve(output, id);
    const result = await readJson(resolve(directory, "result.json"));
    const original = await readFile(resolve(directory, "before.transcript.jsonl"), "utf8");
    const old = original.trim().split("\n").map(JSON.parse);
    const storage = createAgentProjectSessionStorage({projectRoot, pilotHome: projectRoot, sessionId: sessionId(id)});
    const before = await readFile(storage.transcriptPath, "utf8");
    try {
      const {entries} = await storage.restore();
      assert(before.startsWith(original));
      assert.deepEqual(entries.slice(0, old.length), old);
      assert.deepEqual(entries, await readJson(resolve(directory, "after.entries.json")));
      const ledger = new SessionAgentLoopOperationLedger({sessionId: sessionId(id), transcript: storage.transcript, restoredEntries: entries});
      const oldStart = old.find(entry => entry.type === "agent_loop_operation_started");
      const oldRecovery = ledger.recover(oldStart);
      assert.equal(oldRecovery.state, id === "A" ? "result_unknown" : "terminal");
      assert.equal(result.toolCalls.length, 0);
      assert.equal(result.decisions.length, 0);
      assert.equal(result.provider.writes.length, 0);
      assert.equal(result.effectBefore, `D session ${id} effect\n`);
      assert.equal(result.effectAfter, result.effectBefore);
      const binding = result.provider.bindings.find(binding => binding.sessionKey === sessionId(id));
      assert.equal(binding.storage.workspace, baseline.provider.bindings.find(binding => binding.sessionKey === sessionId(id)).storage.workspace);
      assert.equal(result.child.exitCode, 0);
      for (const pid of [result.pid, result.child.pid]) assert.throws(() => process.kill(pid, 0), error => error.code === "ESRCH");
      const newTurn = entries.find(entry => entry.type === "turn_result" && entry.turnId === newTurnId(id));
      assert(newTurn);
      assert((await storage.transcript.queryCommitEntries(newTurn.runtimeCommit.operationId)).some(entry => entry.entryId === newTurn.entryId));
      const oldTurn = old.find(entry => entry.type === "turn_result");
      assert((await storage.transcript.queryCommitEntries(oldTurn.runtimeCommit.operationId)).some(entry => entry.entryId === oldTurn.entryId));
      let completedError = null;
      const projection = replayTranscriptEntries(entries);
      new ContextStore(projection.messages);
      try {validateCompletedToolProjection(projection.messages);} catch (error) {completedError = error.message;}
      const visible = result.modelRequests.flatMap(request => request.messages).flatMap(message => message.content);
      assert.equal(result.modelRequests.length, 1);
      assert.equal(newTurn.result.type, "success");
      assert.equal(result.callerError, null);
      assert.equal(completedError, null);
      const oldFact = old.find(entry => entry.type === "tool_result");
      assert.equal(oldFact.result.type, "success");
      assert.equal(entries.slice(old.length).filter(entry => entry.type === "tool_result").length, 0);
      assert.equal(result.calls.filter(call => call.kind === "request" && call.call.payload?.operation === "execute_batch").length, 0);
      const visibleResults = visible.filter(block => block.type === "tool_result");
      assert.equal(visibleResults.length, 1);
      let synthetic = null;
      if (id === "A") {
        assert.equal(old.filter(entry => entry.type === "tool_result_message").length, 0);
        assert.deepEqual(visibleResults[0].content, [{type: "text", text: "[result truncated]"}]);
        assert.equal(visibleResults[0].raw, undefined);
        const saved = entries.slice(old.length).filter(entry => entry.type === "tool_result_message");
        assert.equal(saved.length, 1);
        const block = saved[0].message.content.find(block => block.type === "tool_result");
        assert.equal(block.raw.type, "error");
        assert.equal(block.raw.error.message, "Model error interrupted tool execution.");
        assert.equal(block.toolCallId, oldFact.result.toolCallId);
        assert.equal(saved[0].turnId, newTurnId(id));
        assert.notDeepEqual(block.raw, oldFact.result);
        const receipt = saved[0].runtimeCommit;
        assert((await storage.transcript.queryCommitEntries(receipt.operationId)).some(entry => entry.entryId === saved[0].entryId));
        assert(result.calls.some(call => call.kind === "response" && call.response.payload?.receipt?.receiptId === receipt.receiptId));
        assert(Date.parse(saved[0].createdAt) > Date.parse(entries.find(entry => entry.type === "model_request" && entry.turnId === newTurnId(id)).createdAt));
        synthetic = {entryId: saved[0].entryId, receiptId: receipt.receiptId, turnId: saved[0].turnId,
          raw: block.raw, receivedByChild: true, differsFromOriginalSuccessFact: true};
      } else {
        assert.equal(entries.slice(old.length).filter(entry => entry.type === "tool_result_message").length, 0);
        assert.deepEqual(visibleResults[0].raw, oldFact.result);
      }
      reports.push({id, gatewayPid: result.pid, childPid: result.child.pid, oldRecovery: oldRecovery.state,
        newTurn: newTurn.result.type, newTurnReceipt: newTurn.runtimeCommit.receiptId,
        modelRequests: result.modelRequests.length, visibleOldToolCalls: visible.filter(block => block.type === "tool_call").length,
        visibleOldToolResults: visible.filter(block => block.type === "tool_result").length, completedError,
        newFacts: entries.slice(old.length).filter(entry => entry.type === "tool_result").length,
        newResultMessages: entries.slice(old.length).filter(entry => entry.type === "tool_result_message").length,
        executeBatches: result.calls.filter(call => call.kind === "request" && call.call.payload?.operation === "execute_batch").length,
        effectUnchanged: true, originalPrefixUnchanged: true, sameWorkspace: true,
        errors: result.events.filter(event => event.type === "error"), projectionDiagnostics: projection.diagnostics,
        visibleOldResult: visibleResults[0], synthetic});
    } finally {await storage.dispose();}
    assert.equal(await readFile(storage.transcriptPath, "utf8"), before);
  }
  const report = {pid: process.pid, node: process.version, reports,
    limitation: "Same-root new-turn admission with deterministic no-tool model; production compensation observed, no manual history repair, old-operation retry, business reconciliation, nsjail or full acceptance"};
  await writeFile(target, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report, null, 2));
} else {
  assert(!existsSync(output));
  await mkdir(output);
  const cases = [];
  for (const id of ["A", "B"]) {
    const directory = resolve(output, id);
    await mkdir(directory);
    const env = {...process.env};
    delete env.NODE_OPTIONS;
    const child = spawn(process.execPath, ["--import", "tsx", self, "--case", id], {cwd: root, env, stdio: ["ignore", "pipe", "pipe"]});
    const exit = new Promise((resolveExit, reject) => {child.once("error", reject); child.once("exit", (code, signal) => resolveExit({code, signal}));});
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", data => {stdout += data;});
    child.stderr.on("data", data => {stderr += data;});
    const timer = setTimeout(() => child.kill("SIGTERM"), 20000);
    const status = await exit;
    clearTimeout(timer);
    await writeFile(resolve(directory, "gateway.stdout.log"), stdout);
    await writeFile(resolve(directory, "gateway.stderr.log"), stderr);
    cases.push({id, pid: child.pid, ...status});
    assert.equal(status.code, 0, stderr || stdout);
  }
  const report = {pid: process.pid, node: process.version, cases};
  await writeFile(resolve(output, "summary.json"), JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report, null, 2));
}
