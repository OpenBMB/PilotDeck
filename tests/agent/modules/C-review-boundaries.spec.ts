import assert from "node:assert/strict";
import test from "node:test";
import { createHostCapabilityToolPort } from "../../../src/agent/modules/capability/hostToolPort.js";
import { HostSteerCommit } from "../../../src/agent/modules/steer/HostSteerCommit.js";
import { TurnSteerDelivery } from "../../../src/agent/turn/TurnSteerDelivery.js";
import type { CanonicalMessage } from "../../../src/model/index.js";
import type { PilotDeckToolDefinition, PilotDeckToolRuntimeContext } from "../../../src/tool/index.js";
import { ToolRuntime } from "../../../src/tool/execution/ToolRuntime.js";
import { ToolRegistry } from "../../../src/tool/registry/ToolRegistry.js";
import { ConcurrentToolScheduler } from "../../../src/tool/scheduler/ConcurrentToolScheduler.js";
import { SteerMailbox } from "../../../src/agent/session/SteerMailbox.js";

const source = (): CanonicalMessage => ({ role: "user", content: [{ type: "text", text: "original" }] });
const context: PilotDeckToolRuntimeContext = {
  sessionId: "session", turnId: "turn", cwd: "/tmp", permissionMode: "default",
  permissionContext: { mode: "default", cwd: "/tmp", rules: { allow: [], deny: [], ask: [] },
    additionalWorkingDirectories: [], canPrompt: false, bypassAvailable: false },
};
const tool: PilotDeckToolDefinition = { name: "lookup", description: "lookup", kind: "custom",
  inputSchema: { type: "object" }, isReadOnly: () => true, isConcurrencySafe: () => true,
  execute: async () => ({ content: [] }) };

test("C: host Steer cached canonical message cannot be changed through its returned object", async () => {
  const commit = new HostSteerCommit({ persistSteerMessage: () => {} }, value => value);
  const input = source();
  const saved = await commit.persist("item", input);
  try { saved.content[0] = { type: "text", text: "changed" }; } catch {}
  assert.deepEqual(await commit.persist("item", input), source());
  assert.deepEqual(commit.confirm("item", () => {}), source());
});

test("C: turn delivery cached canonical message cannot be changed through its returned object", async () => {
  const projected: CanonicalMessage[] = [];
  const delivery = new TurnSteerDelivery("session", "turn", {
    open() {}, drain: async () => [], drainOrClose: async () => ({ messages: [], closed: true }),
    claim: async () => {}, ack: () => true, close: async () => [],
  }, () => {}, message => { projected.push(message); });
  const input = source();
  const saved = await delivery.host.commitSteerMessage!("item", input);
  try { saved.message.content[0] = { type: "text", text: "changed" }; } catch {}
  assert.deepEqual((await delivery.host.commitSteerMessage!("item", input)).message, source());
});

test("C: unknown Steer receipt cannot authorize host confirmation", async () => {
  let applied = 0;
  const commit = new HostSteerCommit({
    commitSteerMessage: async (_item, message) => ({ message, receipt: {
      receiptId: "receipt", operationId: "operation", owner: "host", confirmation: "unknown", entries: [],
    } }),
    onSteerApplied: () => { applied++; },
  }, value => value);
  await assert.rejects(commit.persist("item", source()), (error: Error & { code?: string }) => error.code === "AGENT_LOOP_RESULT_UNKNOWN");
  assert.throws(() => commit.confirm("item", () => {}), /without persist_steer/);
  assert.equal(applied, 0);
});

test("C: parallel capability rejection waits for every started sibling", async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let started = 0;
  const port = createHostCapabilityToolPort(async request => {
    started++;
    if (request.payload.toolCallId === "unknown") return {
      kind: "response", messageId: "unknown", inReplyTo: request.requestId, ok: false,
      outcome: "result_unknown", code: "RESULT_UNKNOWN",
    };
    await gate;
    return { kind: "response", messageId: "success", inReplyTo: request.requestId, ok: true,
      payload: { type: "success", toolCallId: "slow", toolName: "lookup", content: [], startedAt: "now", completedAt: "now" } };
  }, { tools: [tool] });
  let settled = false;
  const pending = port.executeAll([{ id: "unknown", name: "lookup", input: {} }, { id: "slow", name: "lookup", input: {} }],
    context, { sessionId: "session", turnId: "turn", runId: "run" });
  const rejection = assert.rejects(pending, (error: Error & { code?: string }) => error.code === "RESULT_UNKNOWN");
  void pending.then(() => { settled = true; }, () => { settled = true; });
  await new Promise<void>(resolve => setImmediate(resolve));
  const settledBeforeDrain = settled;
  release();
  await rejection;
  assert.equal(started, 2);
  assert.equal(settledBeforeDrain, false);
});

test("C: concurrent scheduler rejection drains an already started sibling", async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const registry = new ToolRegistry();
  registry.register(tool);
  const runtime = new ToolRuntime(registry, { decide: async () => {
    throw new Error("permission failed");
  } });
  const execute = runtime.execute.bind(runtime);
  runtime.execute = async (call, runtimeContext) => {
    if (call.id === "slow") await gate;
    return execute(call, runtimeContext);
  };
  const scheduler = new ConcurrentToolScheduler(runtime, registry);
  let settled = false;
  const pending = scheduler.executeAll([{ id: "failed", name: "lookup", input: {} }, { id: "slow", name: "lookup", input: {} }], context);
  const rejection = assert.rejects(pending, /permission failed/);
  void pending.then(() => { settled = true; }, () => { settled = true; });
  await new Promise<void>(resolve => setImmediate(resolve));
  const early = settled;
  release();
  await rejection;
  assert.equal(early, false);
});

test("C: successful execution survives a post-execution audit failure", async () => {
  let executions = 0;
  let audits = 0;
  const registry = new ToolRegistry();
  registry.register({ ...tool, execute: async () => { executions++; return { content: [{ type: "text", text: "saved" }] }; } });
  const runtime = new ToolRuntime(registry, { decide: async () => ({ type: "allow", reason: { type: "runtime", message: "allowed" } }) });
  const result = await runtime.execute({ id: "call", name: "lookup", input: {} }, {
    ...context, auditRecorder: { recordPermission() {}, recordTool() { audits++; throw new Error("audit offline"); } },
  });
  assert.equal(result.type, "success");
  assert.deepEqual(result.content, [{ type: "text", text: "saved" }]);
  assert.equal(executions, 1);
  assert.equal(audits, 1);
  assert.match(JSON.stringify(result.metadata), /audit offline/);
});

test("C: abort during permission wait does not start the tool", async () => {
  let executions = 0;
  const controller = new AbortController();
  const registry = new ToolRegistry();
  registry.register({ ...tool, execute: async () => { executions++; return { content: [] }; } });
  const runtime = new ToolRuntime(registry, { decide: async () => {
    controller.abort();
    return { type: "allow", reason: { type: "runtime", message: "late allow" } };
  } });
  const result = await runtime.execute({ id: "call", name: "lookup", input: {} }, { ...context, abortSignal: controller.signal });
  assert.equal(executions, 0);
  assert.equal(result.type === "error" && result.error.code, "tool_aborted");
});

test("C: uncertain capability transport exception remains a terminal unknown", async () => {
  const port = createHostCapabilityToolPort(async () => {
    throw Object.assign(new Error("connection lost after dispatch"), { code: "MODULE_TRANSPORT_UNAVAILABLE", outcome: "result_unknown" });
  }, { tools: [tool] });
  await assert.rejects(port.executeAll([{ id: "call", name: "lookup", input: {} }], context,
    { sessionId: "session", turnId: "turn", runId: "run" }),
  (error: Error & { code?: string }) => error.code === "RESULT_UNKNOWN");
});

test("C: mailbox owns the accepted payload and rejects conflicting item replay", async () => {
  const mailbox = new SteerMailbox();
  mailbox.start("turn");
  const input = { itemId: "item", message: source(), allowedReadFiles: ["/original"] };
  const accepted = mailbox.enqueue("turn", input);
  input.message.content[0] = { type: "text", text: "changed" };
  input.allowedReadFiles[0] = "/changed";
  await accepted;
  const offered = await mailbox.drain("turn");
  assert.deepEqual(offered[0].message, source());
  assert.deepEqual(offered[0].allowedReadFiles, ["/original"]);
  await assert.rejects(mailbox.enqueue("turn", input), /conflict/);
});
