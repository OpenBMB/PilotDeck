import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../..");
const output = resolve(here, "../artifacts/concurrent-session-permission");
const projectRoot = resolve(output, "project");
const sessionId = "D-concurrent-permission-session";
const turnId = "D-concurrent-permission-turn";
const load = path => import(pathToFileURL(resolve(root, path)));
const {createAgentProjectSessionStorage} = await load("src/session/storage/ProjectSessionStorage.ts");
const {replayTranscriptEntries} = await load("src/session/transcript/TranscriptReplay.ts");
const {ContextStore} = await load("src/agent/runtime/context/ContextStore.ts");
const readJson = async path => JSON.parse(await readFile(path, "utf8"));

if (process.argv[2] === "--query") {
  const target = resolve(output, "fresh-process-query.json");
  assert(!existsSync(target));
  const result = await readJson(resolve(output, "result.json"));
  const storage = createAgentProjectSessionStorage({projectRoot, pilotHome: projectRoot, sessionId});
  const before = await readFile(storage.transcriptPath, "utf8");
  try {
    const {entries} = await storage.restore();
    const requests = result.events.filter(event => event.type === "permission_request");
    assert.equal(requests.length, 2);
    assert.notEqual(requests[0].requestId, requests[1].requestId);
    assert.equal(result.answers[0].pendingCount, 2);
    assert.deepEqual(result.answers.map(answer => answer.requestId), requests.map(request => request.requestId).reverse());
    assert.deepEqual(result.answers.map(answer => answer.pattern), requests.map(request => request.payload.pattern).reverse());
    assert.equal(result.answers.length, 2);
    assert(result.answers.every(answer => answer.response.delivered));
    assert(result.lateAnswers.every(answer => answer.delivered === false));
    assert.deepEqual(result.decisions.map(decision => decision.toolCallId).sort(), ["D-glob-allow", "D-glob-deny"]);
    assert(result.decisions.every(decision => decision.value.type === "ask"));
    for (const id of ["D-glob-allow", "D-glob-deny"]) {
      assert.equal(entries.filter(entry => entry.type === "permission_started" && entry.toolCallId === id).length, 1);
      const [permission] = entries.filter(entry => entry.type === "permission_completed" && entry.toolCallId === id);
      assert.equal(permission.decision, id === "D-glob-allow" ? "allow" : "deny");
    }
    assert.equal(result.executions.length, 1);
    assert.equal(result.executions[0].toolCallId, "D-glob-allow");
    assert.deepEqual(result.executions[0].result.data.files, ["allow-marker.txt"]);
    assert.equal(result.modelRequests.length, 2);
    const facts = entries.filter(entry => entry.type === "tool_result");
    assert.equal(facts.length, 2);
    const visible = result.modelRequests[1].messages.flatMap(message => message.content).filter(block => block.type === "tool_result");
    assert.equal(visible.length, 2);
    const saved = entries.filter(entry => entry.type === "tool_result_message");
    assert.equal(saved.length, 1);
    assert.equal(saved[0].message.content.filter(block => block.type === "tool_result").length, 2);
    const receipts = [];
    for (const entry of saved) {
      assert((await storage.transcript.queryCommitEntries(entry.runtimeCommit.operationId)).some(found => found.entryId === entry.entryId));
      assert(result.calls.some(call => call.kind === "response" && call.response.payload?.receipt?.receiptId === entry.runtimeCommit.receiptId));
      receipts.push({entryId: entry.entryId, receiptId: entry.runtimeCommit.receiptId});
      for (const block of entry.message.content.filter(block => block.type === "tool_result")) {
        assert.deepEqual(block.raw, facts.find(fact => fact.result.toolCallId === block.toolCallId).result);
        assert.deepEqual(block.raw, visible.find(found => found.toolCallId === block.toolCallId).raw);
      }
    }
    assert.equal(visible.find(block => block.toolCallId === "D-glob-allow").raw.type, "success");
    assert.equal(visible.find(block => block.toolCallId === "D-glob-deny").raw.error.code, "permission_required");
    assert.equal(visible.find(block => block.toolCallId === "D-glob-deny").raw.error.message, "Permission prompt denied.");
    new ContextStore(replayTranscriptEntries(entries).messages);
    assert.equal(entries.find(entry => entry.type === "turn_result").result.type, "success");
    assert.equal(result.callerError, null);
    assert.equal(result.child.exitCode, 0);
    for (const pid of [result.pid, result.child.pid]) assert.throws(() => process.kill(pid, 0), error => error.code === "ESRCH");
    const workspace = result.sessionProvider.bindings[0].storage.workspace;
    assert.equal(await readFile(resolve(workspace, "allow-marker.txt"), "utf8"), "allow fixture\n");
    assert.equal(await readFile(resolve(workspace, "deny-marker.txt"), "utf8"), "deny fixture\n");
    assert.equal(result.sessionProvider.writes.length, 0);
    assert.deepEqual(result.sessionProvider.lifecycle.map(entry => entry.kind), ["probe", "create", "handle-dispose", "provider-dispose"]);
    assert.equal(result.calls.filter(call => call.kind === "execute").length, 1);
    assert.equal(result.calls.filter(call => call.kind === "request" && call.call.payload?.operation === "execute_batch").length, 1);
    const report = {node: process.version, pid: process.pid, gatewayPid: result.pid, childPid: result.child.pid,
      pendingRequestsBeforeFirstAnswer: 2, decisionsPerCall: 1, finalDecisions: {"D-glob-allow": "allow", "D-glob-deny": "deny"},
      answerOrder: result.answers.map(answer => answer.pattern), lateAnswerDelivered: false,
      builtinExecutions: {allow: 1, deny: 0}, factCount: facts.length, savedMessageCount: saved.length,
      resultFactMessageModelMatch: true, receipts, replay: "valid", hostTurn: "success", fsWrites: 0,
      sidecarExecutions: 1, executeBatches: 1, handleDisposedBeforeProvider: true,
      limitation: "Read-only product glob concurrency with audit native session world; no concurrent mutating-tool, nsjail or general lifecycle acceptance"};
    await writeFile(target, JSON.stringify(report, null, 2) + "\n");
    console.log(JSON.stringify(report, null, 2));
  } finally {await storage.dispose();}
  assert.equal(await readFile(storage.transcriptPath, "utf8"), before);
} else {
  assert(!existsSync(output));
  await mkdir(projectRoot, {recursive: true});
  await writeFile(resolve(projectRoot, "pilotdeck.yaml"), await readFile(resolve(here, "../artifacts/session-world-permission-five-modes/allow/pilotdeck.yaml")));
  const {createLocalGateway} = await load("src/cli/createLocalGateway.ts");
  const {SessionConfigOverrides} = await load("src/always-on/runtime/SessionConfigOverrides.ts");
  const {DEFAULT_MODEL_CAPABILITIES} = await load("src/model/protocol/capabilities.ts");
  const {PermissionRuntime} = await load("src/permission/decision/PermissionRuntime.ts");
  const {ToolRegistry} = await load("src/tool/registry/ToolRegistry.ts");
  const {createAuditSessionProvider} = await import("./session-world-provider.mjs");
  const sessionProvider = createAuditSessionProvider(projectRoot, "workspace-write");
  const originalCreate = sessionProvider.provider.createSession;
  sessionProvider.provider.createSession = async binding => {
    const handle = await originalCreate(binding);
    await writeFile(resolve(binding.storage.workspace, "allow-marker.txt"), "allow fixture\n");
    await writeFile(resolve(binding.storage.workspace, "deny-marker.txt"), "deny fixture\n");
    return handle;
  };
  const decisions = [];
  const executions = [];
  const originalDecide = PermissionRuntime.prototype.decide;
  const originalRegister = ToolRegistry.prototype.register;
  const wrapped = new WeakSet();
  PermissionRuntime.prototype.decide = async function(tool, input, context, toolCallId) {
    const value = await originalDecide.call(this, tool, input, context, toolCallId);
    if (tool.name === "glob") decisions.push({toolCallId, input, value});
    return value;
  };
  ToolRegistry.prototype.register = function(tool) {
    if (tool.name === "glob" && !wrapped.has(tool)) {
      wrapped.add(tool);
      const original = tool.execute;
      tool.execute = async function(input, context) {
        const entry = {toolCallId: context.currentToolCallId, input, cwd: context.cwd};
        executions.push(entry);
        entry.result = await original.call(this, input, context);
        return entry.result;
      };
    }
    return originalRegister.call(this, tool);
  };
  const modelRequests = [];
  const model = {
    async *stream(request) {
      modelRequests.push(structuredClone(request));
      yield {type: "request_started", provider: request.provider, model: request.model};
      yield {type: "message_start", role: "assistant"};
      if (modelRequests.length === 1) {
        for (const kind of ["allow", "deny"]) {
          const id = "D-glob-" + kind;
          yield {type: "tool_call_start", id, name: "glob"};
          yield {type: "tool_call_end", toolCall: {id, name: "glob", input: {pattern: kind + "-*.txt"}}};
        }
        yield {type: "message_end", finishReason: "tool_call"};
      } else {
        yield {type: "text_delta", text: "D concurrent permission observation complete."};
        yield {type: "message_end", finishReason: "stop"};
      }
    },
    async complete() {return {role: "assistant", content: [], finishReason: "stop"};},
    getCapabilities: () => ({...DEFAULT_MODEL_CAPABILITIES, supportsToolUse: true}),
    getMultimodal: () => ({input: ["text"]}), getProviderProtocol: () => "openai", getProviderBaseUrl: () => undefined,
  };
  const overrides = new SessionConfigOverrides();
  overrides.set(sessionId, {permissionRules: {ask: [{source: "cli", behavior: "ask", toolName: "glob"}]}});
  const local = createLocalGateway({projectRoot, pilotHome: projectRoot, permissionMode: "default", permissionTimeoutMs: 3000,
    sessionOverrides: overrides, sessionExecutionProvider: sessionProvider.provider, sessionExecutionStorageRoot: resolve(projectRoot, "session-worlds"),
    env: {PILOTDECK_AGENT_LOOP_TRANSPORT: "stdio", PILOTDECK_AGENT_LOOP_SIDECAR_PATH: resolve(here, "permission-stdio-bootstrap.ts"),
      D_STDIO_DIRECTORY: output, D_STDIO_SOURCE_ROOT: root}, __testModelFactory: () => model});
  const events = [];
  const pending = [];
  const answers = [];
  const lateAnswers = [];
  let callerError = null;
  try {
    for await (const event of local.gateway.submitTurn({sessionKey: sessionId, projectKey: projectRoot, channelKey: "test",
      message: "Run both glob queries.", runId: turnId, canPrompt: true, timeoutMs: 10000})) {
      events.push(event);
      if (event.type === "permission_request") {
        pending.push(event);
        if (pending.length === 2) {
          for (const request of [...pending].reverse()) {
            const pattern = request.payload.pattern;
            const response = await local.gateway.permissionDecide({sessionKey: sessionId, requestId: request.requestId,
              decision: pattern.startsWith("allow") ? "allow" : "deny"});
            answers.push({pattern, requestId: request.requestId, response, pendingCount: pending.length});
          }
          for (const request of pending) lateAnswers.push(await local.gateway.permissionDecide({sessionKey: sessionId,
            requestId: request.requestId, decision: "allow"}));
        }
      }
    }
  } catch (error) {callerError = {message: error.message, code: error.code};}
  finally {await local.dispose(); PermissionRuntime.prototype.decide = originalDecide; ToolRegistry.prototype.register = originalRegister;}
  const child = await readJson(resolve(output, "stdio-lifecycle.json"));
  const calls = (await readFile(resolve(output, "stdio-module-calls.jsonl"), "utf8")).trim().split("\n").map(JSON.parse);
  const result = {node: process.version, pid: process.pid, events, answers, lateAnswers, decisions, executions, modelRequests,
    callerError, child, calls, sessionProvider: sessionProvider.state};
  await writeFile(resolve(output, "result.json"), JSON.stringify(result, null, 2) + "\n");
  console.log(JSON.stringify({pid: process.pid, childPid: child.pid, permissionRequests: pending.length, answers,
    lateAnswers, executions: executions.map(entry => entry.toolCallId), callerError}, null, 2));
}
