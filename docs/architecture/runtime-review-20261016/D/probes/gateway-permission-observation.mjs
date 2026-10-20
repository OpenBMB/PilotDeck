import assert from "node:assert/strict";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const root = process.env.D_PERMISSION_SOURCE_ROOT ? resolve(process.env.D_PERMISSION_SOURCE_ROOT) : resolve(here, "../../../../..");
if (process.env.D_PERMISSION_SOURCE_ROOT) assert(root.startsWith(resolve(here, "../artifacts") + "/"));
const runName = process.env.D_PERMISSION_RUN ?? "gateway-permission-observation";
assert(/^[a-z0-9-]+$/.test(runName));
const output = resolve(here, "../artifacts", runName);
const transport = process.env.D_PERMISSION_TRANSPORT ?? "tcp";
assert(["tcp", "stdio"].includes(transport));
const builtinWrite = process.env.D_PERMISSION_BUILTIN_WRITE === "1";
const builtinRestart = process.env.D_PERMISSION_BUILTIN_RESTART === "1";
const sessionWorldMode = process.env.D_PERMISSION_SESSION_WORLD_MODE;
const sessionWriteFault = process.env.D_PERMISSION_SESSION_WRITE_FAULT;
const hostCrashBarrier = process.env.D_PERMISSION_HOST_CRASH_BARRIER === "1";
if (hostCrashBarrier) {
  assert.equal(sessionWorldMode, "workspace-write");
  assert.equal(sessionWriteFault, undefined);
  assert.equal(typeof process.send, "function");
}
if (sessionWriteFault) {
  assert.equal(sessionWorldMode, "workspace-write");
  assert(["before-write", "after-write"].includes(sessionWriteFault));
}
if (sessionWorldMode) {
  assert(builtinWrite && !builtinRestart);
  assert.equal(transport, "stdio");
  assert(["workspace-write", "read-only"].includes(sessionWorldMode));
}
if (builtinRestart) {
  assert(builtinWrite);
  assert.equal(transport, "tcp");
  assert.equal(process.env.D_PERMISSION_CASE, "allow");
}
assert(!existsSync(output), "Use a fresh D_PERMISSION_RUN directory; preserve retained evidence.");
const fixture = resolve(root, "tests/cli/local-gateway-agent-loop-deployment.spec.ts");
const { SessionConfigOverrides } = await import(pathToFileURL(resolve(root, "src/always-on/runtime/SessionConfigOverrides.ts")));
const { PermissionRuntime } = await import(pathToFileURL(resolve(root, "src/permission/decision/PermissionRuntime.ts")));
const { createAgentProjectSessionStorage } = await import(pathToFileURL(resolve(root, "src/session/storage/ProjectSessionStorage.ts")));
const { RuntimeObservation } = await import(pathToFileURL(resolve(root, "src/agent/runtime/observation/RuntimeObservation.ts")));
const { JsonlRuntimeTraceSink, queryRuntimeTrace } = await import(pathToFileURL(resolve(root, "src/agent/runtime/observation/TraceStore.ts")));
const traceEnabled = process.env.D_PERMISSION_TRACE === "1";
const stacksEnabled = process.env.D_PERMISSION_STACKS === "1";
const modes = process.env.D_PERMISSION_CASE ? [process.env.D_PERMISSION_CASE] : ["allow", "deny", "ask allow", "ask timeout", "ask abort"];
assert(modes.every(mode => ["allow", "deny", "ask allow", "ask timeout", "ask abort", "effect abort"].includes(mode)));
const observations = [];
const restorers = [];
const compactStack = stack => stack?.split("\n").map(line => line.includes("data:text/javascript") ? line.slice(0, line.indexOf("data:text/javascript")) + "[in-memory fixture]" : line).join("\n");
function observe(kind, data) {
  if (stacksEnabled) observations.push({index: observations.length, timeNs: process.hrtime.bigint().toString(), mode: globalThis.__dPermissionAudit?.mode, kind, ...structuredClone(data), stack: compactStack(new Error().stack)});
}
if (stacksEnabled) {
  const { ContextStore } = await import(pathToFileURL(resolve(root, "src/agent/runtime/context/ContextStore.ts")));
  const { CommitLedger } = await import(pathToFileURL(resolve(root, "src/agent/loop/CommitLedger.ts")));
  const { JsonlTranscriptWriter } = await import(pathToFileURL(resolve(root, "src/session/transcript/JsonlTranscriptWriter.ts")));
  for (const [prototype, methods] of [[ContextStore.prototype, ["validate", "apply", "reserve"]], [CommitLedger.prototype, ["wrap", "close", "suppressCompensation"]], [JsonlTranscriptWriter.prototype, ["recordDurableMessage"]]]) {
    for (const name of methods) {
      const original = prototype[name];
      prototype[name] = function(...args) {
        const kind = `${this.constructor.name}.${name}`;
        const data = this instanceof ContextStore ? {contextId: this.snapshot().contextId, revision: this.snapshot().revision, messages: this.messages(), args}
          : this instanceof CommitLedger ? {pending: [...this.pending.keys()], persistenceFailed: this.persistenceFailed}
          : {path: this.options.path, args};
        observe(kind + ".enter", data);
        try {
          const result = original.apply(this, args);
          if (result && typeof result.then === "function") return result.then(value => { observe(kind + ".resolved", {}); return value; }, error => { observe(kind + ".rejected", {error: compactStack(error.stack)}); throw error; });
          observe(kind + ".returned", this instanceof CommitLedger ? {pending: [...this.pending.keys()]} : {});
          return result;
        } catch (error) { observe(kind + ".threw", {error: compactStack(error.stack)}); throw error; }
      };
      restorers.push(() => { prototype[name] = original; });
    }
  }
}
const traceSinks = new Set();
const originalRecord = RuntimeObservation.prototype.record;
if (traceEnabled || stacksEnabled) RuntimeObservation.prototype.record = function(...args) {
  if (stacksEnabled && ["operation.committed", "committed_projection_failed", "operation.rejected"].includes(args[1])) observe("runtime.record", {correlation: this.correlation, args});
  if (traceEnabled && !this.sink && this.correlation.sessionId === "tcp-deployment-session") {
    this.sink = new JsonlRuntimeTraceSink({root: resolve(output, "traces", audit.mode)}, {
      workspaceId: "D-observation-audit", sessionId: "tcp-deployment-session", turnId: "tcp-deployment-run",
    }, "snapshot", 4096);
    traceSinks.add(this.sink);
  }
  return originalRecord.apply(this, args);
};
const tasks = [];
const rows = [];
const decisions = [];
const builtinExecutions = [];
const builtinRegistrations = [];
if (builtinWrite) {
  const { ToolRegistry } = await import(pathToFileURL(resolve(root, "src/tool/registry/ToolRegistry.ts")));
  const originalRegister = ToolRegistry.prototype.register;
  const wrapped = new WeakSet();
  ToolRegistry.prototype.register = function(tool) {
    if (tool.name === "write_file" && !wrapped.has(tool)) {
      wrapped.add(tool);
      builtinRegistrations.push({pid: process.pid, stack: compactStack(new Error().stack)});
      const originalExecute = tool.execute;
      tool.execute = async function(input, context) {
        const caseRoot = resolve(output, audit.mode.replaceAll(" ", "-"));
        const workspace = sessionWorldMode ? audit.sessionProvider.state.bindings.at(-1).storage.workspace : caseRoot;
        assert.equal(resolve(context.cwd, input.file_path), resolve(workspace, "builtin-effect.txt"));
        const entry = {mode: audit.mode, pid: process.pid, input: structuredClone(input), toolCallId: context.currentToolCallId};
        builtinExecutions.push(entry);
        try {
          const result = await originalExecute.call(this, input, context);
          entry.result = structuredClone(result);
          return result;
        } catch (error) { entry.error = String(error); throw error; }
      };
    }
    return originalRegister.call(this, tool);
  };
  restorers.push(() => { ToolRegistry.prototype.register = originalRegister; });
}
const originalDecide = PermissionRuntime.prototype.decide;
PermissionRuntime.prototype.decide = async function(tool, input, context, toolCallId) {
  const decision = await originalDecide.call(this, tool, input, context, toolCallId);
  if (tool.name === (builtinWrite ? "write_file" : "host_probe")) decisions.push({mode: globalThis.__dPermissionAudit.mode, toolCallId, decision});
  return decision;
};
const audit = {tasks, rows, decisions, output, mkdir, readFile, writeFile, resolve, observe, transport, builtinWrite, builtinExecutions, builtinRegistrations, sourceRoot: root,
  stdioPath: resolve(here, "permission-stdio-bootstrap.ts"),
  recoveryEnabled: process.env.D_PERMISSION_RECOVERY === "1", SessionConfigOverrides, createAgentProjectSessionStorage};
if (builtinRestart) audit.startBuiltinRestart = (await import("./builtin-restart-transport.mjs")).startBuiltinRestart;
if (sessionWorldMode) {
  audit.sessionWorldMode = sessionWorldMode;
  audit.sessionWriteFault = sessionWriteFault;
  audit.createAuditSessionProvider = (await import("./session-world-provider.mjs")).createAuditSessionProvider;
  if (hostCrashBarrier) audit.afterSessionWrite = async ({entry, state}) => {
    assert.equal(entry.readbackBeforeBarrier, "D builtin write effect\n");
    const snapshot = structuredClone({kind: "D-host-post-write-barrier", hostPid: process.pid,
      entry, sessionProvider: state, decisions, builtinExecutions, builtinRegistrations,
      capturedModelRequests: audit.activeModel.capturedRequests});
    await new Promise((resolveSend, reject) => process.send(snapshot, error => error ? reject(error) : resolveSend()));
    await new Promise(() => {});
  };
}
globalThis.__dPermissionAudit = audit;
let source = await readFile(fixture, "utf8");
source = source.replace('import test from "node:test";', `
const audit = (globalThis as any).__dPermissionAudit;
const test = (name: string, run: any) => audit.tasks.push({name, run});`);
const firstEnd = source.indexOf('\ntest("local Gateway executes a sidecar agent-tool delegation');
assert(firstEnd > 0);
let first = source.slice(0, firstEnd);
const remainder = source.slice(firstEnd);
if (transport === "stdio" || builtinRestart) {
  const start = first.indexOf('  const factory: SidecarExecutionFactory');
  const end = first.indexOf('  const model = new ToolCallingModel();', start);
  assert(start > 0 && end > start);
  first = first.slice(0, start) + first.slice(end);
  if (builtinRestart) {
    first = first.replace('  const model = new ToolCallingModel();', `
  const restart = await audit.startBuiltinRestart(root);
  audit.restart = restart;
  t.after(() => restart.dispose());
  const model = new ToolCallingModel();`);
    first = first.replace('      PILOTDECK_AGENT_LOOP_TRANSPORT: "tcp",\n      PILOTDECK_AGENT_LOOP_TCP_HOST: address.host,\n      PILOTDECK_AGENT_LOOP_TCP_PORT: String(address.port),', '      PILOTDECK_AGENT_LOOP_TRANSPORT: "tcp",\n      PILOTDECK_AGENT_LOOP_TCP_HOST: "127.0.0.1",\n      PILOTDECK_AGENT_LOOP_TCP_PORT: "1",');
    first = first.replace('    __testModelFactory: () => model,', '    __testModelFactory: () => model,\n    agentLoopFactory: restart.factory,');
  }
  first = first.replace('      PILOTDECK_AGENT_LOOP_TRANSPORT: "tcp",\n      PILOTDECK_AGENT_LOOP_TCP_HOST: address.host,\n      PILOTDECK_AGENT_LOOP_TCP_PORT: String(address.port),', `
      PILOTDECK_AGENT_LOOP_TRANSPORT: "stdio",
      PILOTDECK_AGENT_LOOP_SIDECAR_PATH: audit.stdioPath,
      D_STDIO_DIRECTORY: root,
      D_STDIO_SOURCE_ROOT: audit.sourceRoot,`);
}
first = first.replace('        const response = await input.callModule(call);', `
        audit.observe("sidecar.module.enter", {module: call.module, payload: call.payload});
        let response;
        try { response = await input.callModule(call); }
        catch (error) { audit.observe("sidecar.module.rejected", {module: call.module, payload: call.payload, error: String(error)}); throw error; }
        audit.observe("sidecar.module.resolved", {module: call.module, payload: call.payload, response});`);
first = first.replace('  const model = new ToolCallingModel();', `
  const mode = audit.mode;
  const overrides = new audit.SessionConfigOverrides();
  const behavior = mode === "allow" || mode === "effect abort" ? "allow" : mode === "deny" ? "deny" : "ask";
  overrides.set("tcp-deployment-session", {permissionRules: {
    [behavior]: [{source: "cli", behavior, toolName: "host_probe"}],
  }});
  const model = new ToolCallingModel();`);
first = first.replace('    permissionMode: "bypassPermissions",', `
    permissionMode: "default",
    permissionTimeoutMs: 100,
    sessionOverrides: overrides,`);
first = first.replace('    timeoutMs: 5_000,', '    timeoutMs: 5_000,\n    canPrompt: true,');
first = first.replace('    events.push(event);', `
    events.push(event);
    audit.observe("gateway.event", {event});
    if (event.type === "permission_request" && mode === "ask allow") {
      await local.gateway.permissionDecide({sessionKey: "tcp-deployment-session", requestId: event.requestId, decision: "allow"});
    }
    if (event.type === "permission_request" && mode === "ask abort") {
      abortPromise = local.gateway.abortTurn({sessionKey: "tcp-deployment-session", runId: "tcp-deployment-run", reason: "D_permission_audit"});
      void abortPromise.catch(() => undefined);
    }`);
first = first.replace('  const events = [];', '  const events = [];\n  let abortPromise: Promise<unknown> | undefined;');
first = first.replace('      isReadOnly: () => true,', '      isReadOnly: () => audit.transport !== "stdio" && mode !== "effect abort",');
first = first.replace('      execute: async () => {\n        toolExecutions += 1;', `
      execute: async (_input, context) => {
        toolExecutions += 1;
        if (audit.transport === "stdio" && mode !== "effect abort") {
          const effectPath = audit.resolve(root, "effect-counter.txt");
          const before = Number(await audit.readFile(effectPath, "utf8").catch(() => "0"));
          await audit.writeFile(effectPath, String(before + 1));
        }
        if (mode === "effect abort") {
          const effectPath = audit.resolve(root, "effect-counter.txt");
          const before = Number(await audit.readFile(effectPath, "utf8").catch(() => "0"));
          await audit.writeFile(effectPath, String(before + 1));
          const observed = await audit.readFile(effectPath, "utf8");
          audit.observe("tool.effect.observed", {effectPath, value: observed, toolCallId: context.currentToolCallId});
          abortPromise = local.gateway.abortTurn({sessionKey: "tcp-deployment-session", runId: "tcp-deployment-run", reason: "D_abort_after_observed_file_write"});
          void abortPromise.catch(() => undefined);
          await new Promise<void>((_resolve, reject) => {
            if (context.abortSignal?.aborted) reject(new Error("D tool cancelled after file effect"));
            else context.abortSignal?.addEventListener("abort", () => reject(new Error("D tool cancelled after file effect")), {once: true});
          });
        }`);
const assertionStart = first.indexOf('  assert.equal(model.requests, 2,');
assert(assertionStart > 0);
first = first.slice(0, assertionStart) + `
  await abortPromise;
  const storage = audit.createAgentProjectSessionStorage({projectRoot: root, pilotHome: root, sessionId: "tcp-deployment-session"});
  const persisted = await storage.restore();
  const turnResult = persisted.entries.find((e: any) => e.type === "turn_result");
  const turnId = turnResult?.turnId ?? persisted.entries.find((e: any) => e.type === "turn_started")?.turnId;
  const turnReceipts = await storage.transcript.queryCommitEntries(turnId + ":result");
  const toolReceipts = await storage.transcript.queryCommitEntries("host-probe-call");
  const request = events.find(e => e.type === "permission_request");
  const lateAnswer = request && mode !== "ask allow" ? await local.gateway.permissionDecide({
    sessionKey: "tcp-deployment-session", requestId: request.requestId, decision: "allow",
  }) : undefined;
  const row = {
    mode, root, transport: audit.transport, hostPid: process.pid, modelRequests: model.requests, toolExecutions,
    effectCounter: mode === "effect abort" || audit.transport === "stdio" ? await audit.readFile(audit.resolve(root, "effect-counter.txt"), "utf8").catch(() => "0") : undefined,
    permissionDecisions: audit.decisions.filter((d: any) => d.mode === mode),
    moduleCalls, transportObservations, events, lateAnswer,
    permissionEntries: persisted.entries.filter((e: any) => e.type.startsWith("permission")),
    toolEntries: persisted.entries.filter((e: any) => e.type === "tool_call" || e.type === "tool_result"),
    operationTerminals: persisted.entries.filter((e: any) => e.type === "agent_loop_operation_terminal").map((e: any) => ({outcome: e.outcome, operationId: e.operationId})),
    turnReceipts: turnReceipts.map((e: any) => ({type: e.type, runtimeCommit: e.runtimeCommit})),
    toolReceipts: toolReceipts.map((e: any) => e.type), transcriptPath: storage.transcriptPath,
  };
  await storage.dispose();
  if (audit.recoveryEnabled) {
    await audit.writeFile(audit.resolve(root, "before-close.entries.json"), JSON.stringify(persisted.entries, null, 2) + "\\n");
    await local.gateway.closeSession({sessionKey: "tcp-deployment-session", reason: "D_abort_recovery_observation"});
    const recoveryEvents = [];
    let callerError = null;
    const requestsBefore = model.requests;
    try {
      for await (const event of local.gateway.submitTurn({sessionKey: "tcp-deployment-session", channelKey: "test", projectKey: root,
        message: "Continue after the cancelled request.", runId: "tcp-recovery-run", timeoutMs: 5000})) recoveryEvents.push(event);
    } catch (error) { callerError = {message: error.message, code: error.code}; }
    row.recovery = {events: recoveryEvents, callerError, requestsBefore, requestsAfter: model.requests, toolExecutions};
    if (mode === "effect abort") row.recovery.effectCounter = await audit.readFile(audit.resolve(root, "effect-counter.txt"), "utf8");
    const afterStorage = audit.createAgentProjectSessionStorage({projectRoot: root, pilotHome: root, sessionId: "tcp-deployment-session"});
    const after = await afterStorage.restore();
    await audit.writeFile(audit.resolve(root, "after-close-recovery.entries.json"), JSON.stringify(after.entries, null, 2) + "\\n");
    await afterStorage.dispose();
  }
  audit.rows.push(row);
  await audit.writeFile(audit.resolve(root, "result.json"), JSON.stringify(row, null, 2) + "\\n");
});
`;
source = first + remainder;
if (sessionWorldMode) {
  source = source.replace('  const model = new ToolCallingModel();', `
  const sessionProvider = audit.createAuditSessionProvider(root, audit.sessionWorldMode, audit.sessionWriteFault, audit.afterSessionWrite);
  audit.sessionProvider = sessionProvider;
  const model = new ToolCallingModel();`);
  source = source.replace('  const model = new ToolCallingModel();', '  const model = new ToolCallingModel();\n  audit.activeModel = model;');
  source = source.replace('    __testModelFactory: () => model,', `    __testModelFactory: () => model,
    sessionExecutionProvider: sessionProvider.provider,
    sessionExecutionStorageRoot: audit.resolve(root, "session-worlds"),`);
  source = source.replace('  const row = {', `  const executionEntities = await local.gateway.executionEntitiesQuery({sessionKey: "tcp-deployment-session"});
  const row = {executionEntities,`);
}
if (builtinWrite) {
  const start = source.indexOf('    extraTools: [{');
  const end = source.indexOf('    } satisfies PilotDeckToolDefinition],', start);
  assert(start > 0 && end > start);
  source = source.slice(0, start) + source.slice(end + '    } satisfies PilotDeckToolDefinition],'.length);
  source = source.replaceAll('"host_probe"', '"write_file"');
  source = source.replace('name: "write_file", input: {}', 'name: "write_file", input: {file_path: "builtin-effect.txt", content: "D builtin write effect\\n"}');
  source = source.replace('  requests = 0;\n\n  async *stream(request: CanonicalModelRequest)', '  requests = 0;\n  capturedRequests: unknown[] = [];\n\n  async *stream(request: CanonicalModelRequest)');
  source = source.replace('    this.requests += 1;', '    this.requests += 1;\n    this.capturedRequests.push(structuredClone(request));');
  source = source.replace('hostPid: process.pid, modelRequests: model.requests, toolExecutions,', `hostPid: process.pid, modelRequests: model.requests,
    capturedModelRequests: model.capturedRequests,
    builtinExecutions: audit.builtinExecutions.filter((entry: any) => entry.mode === mode),
    builtinRegistrations: audit.builtinRegistrations,
    toolExecutions: audit.builtinExecutions.filter((entry: any) => entry.mode === mode).length,`);
  source = source.replace('effectCounter: mode === "effect abort" || audit.transport === "stdio" ? await audit.readFile(audit.resolve(root, "effect-counter.txt"), "utf8").catch(() => "0") : undefined,',
    'builtinEffect: await audit.readFile(audit.resolve(audit.sessionProvider?.state.bindings.at(-1).storage.workspace ?? root, "builtin-effect.txt"), "utf8").catch(() => null),');
}
source = source.replace('  const root = await mkdtemp(join(tmpdir(), "pilotdeck-gateway-sidecar-profile-"));\n  t.after(() => rm(root, { recursive: true, force: true }));', `
  const root = audit.resolve(audit.output, audit.mode.replaceAll(" ", "-"));
  await audit.mkdir(root, {recursive: true});`);
source = source.replace(/from "(\.\.[^"]+)"/g, (_, relative) => {
  const base = resolve(dirname(fixture), relative.replace(/\.js$/, ".ts"));
  const target = existsSync(base) ? base : base.replace(/\.ts$/, ".js");
  return `from ${JSON.stringify(pathToFileURL(target).href)}`;
});
const compiled = ts.transpileModule(source, {compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext}}).outputText;
await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);
assert(tasks.length >= 1);
try {
  for (const mode of modes) {
    audit.mode = mode;
    const callbacks = [];
    try { await tasks[0].run({after: callback => callbacks.push(callback)}); }
    finally { for (const callback of callbacks.reverse()) { observe("dispose.enter", {}); await callback(); observe("dispose.resolved", {}); } }
    if (builtinRestart) {
      rows.at(-1).processRestart = audit.restart.state;
      await writeFile(resolve(rows.at(-1).root, "result.json"), JSON.stringify(rows.at(-1), null, 2) + "\n");
    }
    if (sessionWorldMode) {
      rows.at(-1).sessionProvider = audit.sessionProvider.state;
      rows.at(-1).projectRootEffect = await readFile(resolve(rows.at(-1).root, "builtin-effect.txt"), "utf8").catch(() => null);
    }
    if (transport === "stdio") {
      const row = rows.at(-1);
      row.childLifecycle = JSON.parse(await readFile(resolve(row.root, "stdio-lifecycle.json"), "utf8"));
      row.childModuleCalls = (await readFile(resolve(row.root, "stdio-module-calls.jsonl"), "utf8")).trim().split("\n").filter(Boolean).map(JSON.parse);
      assert.notEqual(row.childLifecycle.pid, process.pid);
      assert.equal(row.childLifecycle.exitCode, 0);
      assert.throws(() => process.kill(row.childLifecycle.pid, 0), error => error.code === "ESRCH");
      await writeFile(resolve(row.root, "result.json"), JSON.stringify(row, null, 2) + "\n");
    }
    if (traceEnabled) {
      for (const sink of traceSinks) await sink.flush();
      const trace = await queryRuntimeTrace({root: resolve(output, "traces", mode)}, {
        workspaceId: "D-observation-audit", sessionId: "tcp-deployment-session", turnId: "tcp-deployment-run",
      });
      await writeFile(resolve(output, mode.replaceAll(" ", "-"), "trace-query.json"), JSON.stringify(trace, null, 2) + "\n");
      rows.at(-1).trace = {records: trace.records.length, completeness: trace.completeness, reasons: trace.reasons};
    }
  }
  const summary = {node: process.version, sourceRoot: root, platform: process.platform, transport, builtinWrite, builtinRestart, sessionWorldMode, sessionWriteFault,
    method: sessionWorldMode ? "Audit SessionExecutionProvider supplies actual native Node execution world and observes delegated fs writes; production Gateway/session lease/tool registry/builtin and independent stdio CLI; deterministic model" : builtinRestart ? "Full Gateway/product builtin write_file/native world fs; independent production TCP server/default factory children with receipt negotiation, SIGKILL after Host commit before response and same-port replacement; unresolved observer only" : builtinWrite ? "Independent production stdio CLI/default factory, product builtin registry/write_file/world fs; delegating registry execute observer; deterministic model with captured requests" : "Existing Gateway default-factory fixture adapted in memory; production PermissionRuntime observes decisions; deterministic model/custom host tool; stdio uses independent production CLI process with D-only log wrapper", rows};
  await writeFile(resolve(output, "summary.json"), JSON.stringify(summary, null, 2) + "\n");
  console.log(JSON.stringify(rows.map(r => ({mode: r.mode, modelRequests: r.modelRequests, toolExecutions: r.toolExecutions, decisions: r.permissionDecisions, requestCount: r.events.filter(e => e.type === "permission_request").length, terminalCount: r.events.filter(e => e.type === "turn_completed").length, lateAnswer: r.lateAnswer, toolReceipts: r.toolReceipts})), null, 2));
} finally {
  if (stacksEnabled) await writeFile(resolve(output, "stack-observations.json"), JSON.stringify({node: process.version, observations}, null, 2) + "\n");
  for (const restore of restorers.reverse()) restore();
  PermissionRuntime.prototype.decide = originalDecide;
  RuntimeObservation.prototype.record = originalRecord;
  delete globalThis.__dPermissionAudit;
}
