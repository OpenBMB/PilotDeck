import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import {mkdir, readFile, readdir, writeFile} from "node:fs/promises";
import {dirname, resolve} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../..");
const crashPending = process.env.D_CROSS_SESSION_CRASH === "1";
const crashDelayMs = Number(process.env.D_CROSS_SESSION_CRASH_DELAY_MS ?? "0");
assert([0, 250].includes(crashDelayMs));
const output = resolve(here, crashPending ? `../artifacts/cross-session-permission-crash${crashDelayMs ? "-delayed" : ""}` : "../artifacts/cross-session-permission");
const projectRoot = resolve(output, "project");
const ids = ["A", "B"];
const sessionId = id => `D-cross-permission-${id}`;
const turnId = id => `D-cross-permission-turn-${id}`;
const toolCallId = "D-shared-write-call";
const filename = "cross-session-effect.txt";
const load = path => import(pathToFileURL(resolve(root, path)));
const readJson = async path => JSON.parse(await readFile(path, "utf8"));

if (process.argv[2] === "--query") {
  assert(!crashPending, "Use query-cross-session-crash.mjs for crash evidence");
  const target = resolve(output, "fresh-process-query.json");
  assert(!existsSync(target));
  const result = await readJson(resolve(output, "result.json"));
  const {createAgentProjectSessionStorage} = await load("src/session/storage/ProjectSessionStorage.ts");
  const {replayTranscriptEntries} = await load("src/session/transcript/TranscriptReplay.ts");
  const {ContextStore} = await load("src/agent/runtime/context/ContextStore.ts");
  assert.equal(result.pending.length, 2);
  assert.notEqual(result.pending[0].requestId, result.pending[1].requestId);
  assert.equal(result.crossAnswers.length, 2);
  assert(result.crossAnswers.every(answer => answer.response.delivered === false));
  assert.equal(result.correctAnswers.length, 2);
  assert(result.correctAnswers.every(answer => answer.response.delivered));
  assert(result.lateAnswers.every(answer => answer.delivered === false));
  for (const snapshot of [result.beforeCross, result.afterCross]) {
    for (const id of ids) {
      assert.equal(snapshot[id].requests.length, 1);
      assert.equal(snapshot[id].requests[0].requestId, result.pending.find(request => request.id === id).requestId);
      assert.equal(snapshot[id].requests[0].toolCallId, toolCallId);
    }
  }
  assert.deepEqual(result.afterCross, result.beforeCross);
  assert.equal(result.executions.length, 1);
  const bindingA = result.provider.bindings.find(binding => binding.sessionKey === sessionId("A"));
  const bindingB = result.provider.bindings.find(binding => binding.sessionKey === sessionId("B"));
  assert(bindingA && bindingB);
  assert.notEqual(bindingA.storage.workspace, bindingB.storage.workspace);
  assert.equal(result.executions[0].cwd, bindingA.storage.workspace);
  assert.equal(result.executions[0].toolCallId, toolCallId);
  assert.equal(result.provider.writes.length, 1);
  assert.equal(result.provider.writes[0].path, resolve(bindingA.storage.workspace, filename));
  assert.equal(await readFile(resolve(bindingA.storage.workspace, filename), "utf8"), "D session A effect\n");
  assert(!existsSync(resolve(bindingB.storage.workspace, filename)));
  assert(!existsSync(resolve(projectRoot, filename)));
  const reports = [];
  for (const id of ids) {
    assert.equal(result.settled[ids.indexOf(id)].status, "fulfilled");
    const storage = createAgentProjectSessionStorage({projectRoot, pilotHome: projectRoot, sessionId: sessionId(id)});
    const before = await readFile(storage.transcriptPath, "utf8");
    try {
      const {entries} = await storage.restore();
      const starts = entries.filter(entry => entry.type === "permission_started");
      const permissions = entries.filter(entry => entry.type === "permission_completed");
      assert.equal(starts.length, 1);
      assert.equal(starts[0].toolCallId, toolCallId);
      assert.equal(permissions.length, 1);
      assert.equal(permissions[0].decision, id === "A" ? "allow" : "deny");
      const decisions = result.decisions.filter(decision => decision.cwd === (id === "A" ? bindingA : bindingB).storage.workspace);
      assert.equal(decisions.length, 1);
      assert.equal(decisions[0].value.type, "ask");
      const facts = entries.filter(entry => entry.type === "tool_result");
      const saved = entries.filter(entry => entry.type === "tool_result_message");
      assert.equal(facts.length, 1);
      assert.equal(saved.length, 1);
      const requests = result.modelRequests.filter(request => request.id === id);
      assert.equal(requests.length, 2);
      const visible = requests[1].request.messages.flatMap(message => message.content).filter(block => block.type === "tool_result");
      assert.equal(visible.length, 1);
      const blocks = saved[0].message.content.filter(block => block.type === "tool_result");
      assert.equal(blocks.length, 1);
      assert.deepEqual(facts[0].result, blocks[0].raw);
      assert.deepEqual(facts[0].result, visible[0].raw);
      assert.equal(facts[0].result.type, id === "A" ? "success" : "error");
      if (id === "B") assert.equal(facts[0].result.error.code, "permission_required");
      const receipt = saved[0].runtimeCommit;
      assert((await storage.transcript.queryCommitEntries(receipt.operationId)).some(entry => entry.entryId === saved[0].entryId));
      const child = result.children.find(child => result.calls.some(call => call.pid === child.pid && call.kind === "execute" && call.operationId === turnId(id)));
      assert(child);
      assert.equal(result.calls.filter(call => call.pid === child.pid && call.kind === "execute").length, 1);
      assert.equal(result.calls.filter(call => call.pid === child.pid && call.kind === "request" && call.call.payload?.operation === "execute_batch").length, 1);
      assert(result.calls.some(call => call.pid === child.pid && call.kind === "response" && call.response.payload?.receipt?.receiptId === receipt.receiptId));
      new ContextStore(replayTranscriptEntries(entries).messages);
      assert.equal(entries.find(entry => entry.type === "turn_result").result.type, "success");
      reports.push({id, sessionId: sessionId(id), childPid: child.pid, permission: permissions[0].decision,
        toolResult: facts[0].result.type, receiptId: receipt.receiptId, rawFactMessageModelMatch: true, replay: "valid"});
    } finally {await storage.dispose();}
    assert.equal(await readFile(storage.transcriptPath, "utf8"), before);
  }
  assert.equal(result.children.length, 2);
  assert(result.children.every(child => child.exitCode === 0));
  for (const pid of [result.pid, ...result.children.map(child => child.pid)]) {
    assert.throws(() => process.kill(pid, 0), error => error.code === "ESRCH");
  }
  const lifecycle = result.provider.lifecycle.map(entry => entry.kind);
  assert.equal(lifecycle.filter(kind => kind === "create").length, 2);
  assert.equal(lifecycle.filter(kind => kind === "handle-dispose").length, 2);
  assert.equal(lifecycle.filter(kind => kind === "provider-dispose").length, 1);
  assert(lifecycle.lastIndexOf("handle-dispose") < lifecycle.indexOf("provider-dispose"));
  const report = {pid: process.pid, node: process.version, hostPid: result.pid,
    crossSessionAnswersDelivered: false, pendingSnapshotsUnchanged: true, sharedToolCallId: toolCallId,
    actualBuiltinWrites: {A: 1, B: 0}, providerWrites: 1, projectFileAbsent: true,
    reports, handlesDisposedBeforeProvider: true,
    limitation: "Concurrent separate sessions with deterministic model and audit native session world, not concurrent writes within one session, nsjail or M16 observation join acceptance"};
  await writeFile(target, JSON.stringify(report, null, 2) + "\n");
  console.log(JSON.stringify(report, null, 2));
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
  const provider = createAuditSessionProvider(projectRoot, "workspace-write");
  const decisions = [];
  const executions = [];
  const originalDecide = PermissionRuntime.prototype.decide;
  const originalRegister = ToolRegistry.prototype.register;
  const wrapped = new WeakSet();
  PermissionRuntime.prototype.decide = async function(tool, input, context, callId) {
    const value = await originalDecide.call(this, tool, input, context, callId);
    if (tool.name === "write_file") decisions.push({cwd: context.cwd, toolCallId: callId, input, value});
    return value;
  };
  ToolRegistry.prototype.register = function(tool) {
    if (tool.name === "write_file" && !wrapped.has(tool)) {
      wrapped.add(tool);
      const original = tool.execute;
      tool.execute = async function(input, context) {
        const entry = {cwd: context.cwd, toolCallId: context.currentToolCallId, input};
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
      const text = request.messages.flatMap(message => message.content).filter(block => block.type === "text").map(block => block.text).join("\n");
      const id = ids.find(id => text.includes(`D cross session ${id} request`));
      assert(id);
      modelRequests.push({id, request: structuredClone(request)});
      yield {type: "request_started", provider: request.provider, model: request.model};
      yield {type: "message_start", role: "assistant"};
      if (modelRequests.filter(entry => entry.id === id).length === 1) {
        yield {type: "tool_call_start", id: toolCallId, name: "write_file"};
        yield {type: "tool_call_end", toolCall: {id: toolCallId, name: "write_file", input: {file_path: filename, content: `D session ${id} effect\n`}}};
        yield {type: "message_end", finishReason: "tool_call"};
      } else {
        yield {type: "text_delta", text: `D session ${id} observed.`};
        yield {type: "message_end", finishReason: "stop"};
      }
    },
    async complete() {return {role: "assistant", content: [], finishReason: "stop"};},
    getCapabilities: () => ({...DEFAULT_MODEL_CAPABILITIES, supportsToolUse: true}),
    getMultimodal: () => ({input: ["text"]}), getProviderProtocol: () => "openai", getProviderBaseUrl: () => undefined,
  };
  const overrides = new SessionConfigOverrides();
  for (const id of ids) overrides.set(sessionId(id), {permissionRules: {ask: [{source: "cli", behavior: "ask", toolName: "write_file"}]}});
  const local = createLocalGateway({projectRoot, pilotHome: projectRoot, permissionMode: "default", permissionTimeoutMs: 10000,
    sessionOverrides: overrides, sessionExecutionProvider: provider.provider, sessionExecutionStorageRoot: resolve(projectRoot, "session-worlds"),
    env: {PILOTDECK_AGENT_LOOP_TRANSPORT: "stdio", PILOTDECK_AGENT_LOOP_SIDECAR_PATH: resolve(here, "permission-stdio-bootstrap.ts"),
      D_STDIO_DIRECTORY: output, D_STDIO_SOURCE_ROOT: root, D_STDIO_PID_LOGS: "1"}, __testModelFactory: () => model});
  const events = [];
  const pending = [];
  const crossAnswers = [];
  const correctAnswers = [];
  const lateAnswers = [];
  let beforeCross;
  let afterCross;
  let settled;
  let crash;
  const snapshot = async () => Object.fromEntries(await Promise.all(ids.map(async id => [id, await local.gateway.listPermissions({sessionKey: sessionId(id)})])));
  try {
    settled = await Promise.allSettled(ids.map(async id => {
      for await (const event of local.gateway.submitTurn({sessionKey: sessionId(id), projectKey: projectRoot, channelKey: "test",
        message: `D cross session ${id} request`, runId: turnId(id), canPrompt: true, timeoutMs: 20000})) {
        events.push({id, event});
        if (event.type !== "permission_request") continue;
        pending.push({id, ...event});
        if (pending.length !== 2) continue;
        beforeCross = await snapshot();
        if (crashPending) {
          const logs = (await readdir(output)).filter(file => /^stdio-module-calls-\d+\.jsonl$/.test(file));
          const candidates = await Promise.all(logs.map(async file =>
            (await readFile(resolve(output, file), "utf8")).trim().split("\n").map(JSON.parse)));
          const execution = candidates.flat().find(call => call.kind === "execute" && call.operationId === turnId("A"));
          assert(execution);
          crash = {pid: execution.pid, signal: "SIGKILL", at: new Date().toISOString()};
          process.kill(execution.pid, "SIGKILL");
          const deadline = Date.now() + 2000;
          while (true) {
            try {process.kill(execution.pid, 0);}
            catch (error) {assert.equal(error.code, "ESRCH"); break;}
            assert(Date.now() < deadline, "Killed child did not exit");
            await new Promise(resolve => setTimeout(resolve, 10));
          }
          crash.confirmedAbsentAt = new Date().toISOString();
          if (crashDelayMs) await new Promise(resolve => setTimeout(resolve, crashDelayMs));
          crash.delayMs = crashDelayMs;
          crash.snapshotAt = new Date().toISOString();
          crash.pendingAfterExit = await snapshot();
          crash.writesBeforeLateAnswer = structuredClone(provider.state.writes);
          crash.eventsBeforeLateAnswer = structuredClone(events);
          const requestA = pending.find(request => request.id === "A");
          crash.lateAnswer = await local.gateway.permissionDecide({sessionKey: sessionId("A"), requestId: requestA.requestId, decision: "allow"});
          crash.answeredAt = new Date().toISOString();
          const requestB = pending.find(request => request.id === "B");
          correctAnswers.push({id: "B", requestId: requestB.requestId, decision: "allow",
            response: await local.gateway.permissionDecide({sessionKey: sessionId("B"), requestId: requestB.requestId, decision: "allow"})});
          continue;
        }
        for (const request of pending) {
          const wrongId = ids.find(id => id !== request.id);
          const response = await local.gateway.permissionDecide({sessionKey: sessionId(wrongId), requestId: request.requestId, decision: "allow"});
          crossAnswers.push({requestSession: request.id, answerSession: wrongId, requestId: request.requestId, response});
        }
        afterCross = await snapshot();
        for (const request of [...pending].reverse()) {
          const decision = request.id === "A" ? "allow" : "deny";
          const response = await local.gateway.permissionDecide({sessionKey: sessionId(request.id), requestId: request.requestId, decision});
          correctAnswers.push({id: request.id, requestId: request.requestId, decision, response});
        }
        for (const request of pending) lateAnswers.push(await local.gateway.permissionDecide({sessionKey: sessionId(request.id), requestId: request.requestId, decision: "allow"}));
      }
    }));
  } finally {
    await local.dispose();
    PermissionRuntime.prototype.decide = originalDecide;
    ToolRegistry.prototype.register = originalRegister;
  }
  const files = await readdir(output);
  const children = await Promise.all(files.filter(file => /^stdio-lifecycle-\d+\.json$/.test(file)).map(file => readJson(resolve(output, file))));
  const calls = (await Promise.all(files.filter(file => /^stdio-module-calls-\d+\.jsonl$/.test(file)).map(async file =>
    (await readFile(resolve(output, file), "utf8")).trim().split("\n").map(JSON.parse)))).flat();
  const result = {pid: process.pid, node: process.version, crash, events, pending, crossAnswers, correctAnswers, lateAnswers,
    beforeCross, afterCross, settled: settled.map(entry => entry.status === "fulfilled" ? entry : {status: entry.status, reason: String(entry.reason)}),
    decisions, executions, modelRequests, provider: provider.state, children, calls};
  await writeFile(resolve(output, "result.json"), JSON.stringify(result, null, 2) + "\n");
  console.log(JSON.stringify({pid: result.pid, children, crossAnswers, correctAnswers, writes: provider.state.writes.length, settled: result.settled}, null, 2));
}
