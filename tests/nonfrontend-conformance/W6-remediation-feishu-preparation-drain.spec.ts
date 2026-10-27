import assert from "node:assert/strict";
import test from "node:test";
import { FeishuChannel } from "../../src/adapters/channel/feishu/FeishuChannel.js";

function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
const flush = () => new Promise<void>(resolve => setImmediate(resolve));
const permission = (id: string) => ({ type: "permission_request", requestId: id, toolName: "read_file", payload: {} });

for (const kind of ["extraction", "abort", "project", "permission", "elicitation"]) for (const fail of [false, true]) test(`Feishu stop waits admitted ${kind} before socket release, fail=${fail}`, async t => {
  const gate = deferred<void>(); const entered = deferred<void>(); let calls = 0; let releases = 0; const sent: string[] = []; let turns = 0;
  const channel = new FeishuChannel({ connectionMode: "webhook", send: async message => { sent.push(message.text); } });
  const operation = async () => { calls++; entered.resolve(); await gate.promise; if (fail) throw new Error(`original ${kind} failure`); };
  t.mock.method(channel as any, "extractIncomingAttachments", async () => { if (kind === "extraction") await operation(); return { attachments: [], diagnostics: [] }; });
  t.mock.method(channel as any, "processTurn", async () => { turns++; });
  const handle = await channel.start({ gateway: { abortTurn: operation, respondElicitation: operation,
    async permissionDecide() { await operation(); return { delivered: true }; },
    async listProjects() { await operation(); return { projects: [{ projectKey: "old", name: "old", fullPath: "/controlled/old" }] }; },
  } as any });
  (channel as any).wsClient = { async stop() { releases++; } };
  if (kind === "permission") { (channel as any).permissions.capture("chat", "old", permission("old")); (channel as any).permissions.confirmInitialPrompt("chat"); }
  if (kind === "elicitation") (channel as any).elicitation.capture("chat", "old", { type: "elicitation_request", requestId: "old", toolCallId: "tool", toolName: "ask", questions: [
    { question: "original", header: "Original", options: [{ label: "alpha", description: "A" }] },
  ] });
  const invoke = () => kind === "permission" ? (channel as any).answerPendingPermission("chat", "1")
    : kind === "elicitation" ? (channel as any).answerPendingElicitation("chat", "0")
    : (channel as any).processInboundMessages([{ chatId: "chat", text: kind === "abort" ? "/new body" : kind === "project" ? "/projects" : "ordinary", eventId: "original" }]);
  const pending = invoke().then(() => undefined, (error: unknown) => error); await entered.promise;
  const first = handle.stop(); const second = handle.stop(); let stopped = false; void first.then(() => { stopped = true; });
  try {
    await flush(); assert.equal(stopped, false, "stop must await admitted operation"); assert.equal(releases, 0); assert.equal(first, second);
    await invoke(); assert.equal(calls, 1); gate.resolve(); await pending; await first;
    assert.equal(releases, 1); assert.deepEqual(sent, []); assert.equal(turns, 0); assert.equal((channel as any).preparationCalls.size, 0);
  } finally { gate.resolve(); await pending; await first; }
});

test("Feishu stop waits an admitted permission confirmation without admitting next prompt", async () => {
  const gate = deferred<void>(); const entered = deferred<void>(); let sends = 0; let releases = 0;
  const channel = new FeishuChannel({ connectionMode: "webhook", send: async () => { sends++; entered.resolve(); await gate.promise; } });
  const handle = await channel.start({ gateway: { async permissionDecide() { return { delivered: true }; } } as any });
  (channel as any).wsClient = { async stop() { releases++; } }; const helper = (channel as any).permissions;
  helper.capture("chat", "old", permission("one")); helper.confirmInitialPrompt("chat"); helper.capture("chat", "old", permission("two"));
  const pending = (channel as any).answerPendingPermission("chat", "1"); await entered.promise; const closing = handle.stop();
  try { await flush(); assert.equal(releases, 0); gate.resolve(); await pending; await closing; assert.equal(sends, 1); assert.equal(releases, 1); }
  finally { gate.resolve(); await pending; await closing; }
});

test("Three overlapping Feishu starts retain original admitted preparation drain", async t => {
  const gate = deferred<void>(); const entered = deferred<void>(); const channel = new FeishuChannel({ connectionMode: "webhook", send: async () => {} });
  t.mock.method(channel as any, "extractIncomingAttachments", async () => { entered.resolve(); await gate.promise; return { attachments: [], diagnostics: [] }; });
  const old = await channel.start({ gateway: {} as any }); const pending = (channel as any).processInboundMessages([{ chatId: "chat", text: "original" }]); await entered.promise;
  const middle = channel.start({ gateway: {} as any }); const latest = channel.start({ gateway: {} as any }); let starts = 0;
  void middle.then(() => { starts++; }); void latest.then(() => { starts++; }); let handles: any[] = [];
  try { await flush(); assert.equal(starts, 0, "newest replacement must not bypass original drain"); gate.resolve(); await pending; handles = await Promise.all([middle, latest]);
    assert.equal(handles[0].readiness.state, "failed"); assert.equal(handles[1].readiness.state, "ready"); await old.stop(); assert.equal((channel as any).running, true);
  } finally { gate.resolve(); await pending; if (!handles.length) handles = await Promise.all([middle, latest]); for (const handle of handles) await handle.stop(); }
});

test("Feishu batch preparation retains held sibling after another attachment rejects", async t => {
  const gate = deferred<void>(); const entered = deferred<void>(); let releases = 0; let turns = 0; const original = new Error("original attachment failure");
  const channel = new FeishuChannel({ connectionMode: "webhook", send: async () => {} });
  t.mock.method(channel as any, "extractIncomingAttachments", async (input: any) => {
    if (input.eventId === "failed") throw original; entered.resolve(); await gate.promise; return { attachments: [], diagnostics: [] };
  });
  t.mock.method(channel as any, "processTurn", async () => { turns++; });
  const handle = await channel.start({ gateway: {} as any }); (channel as any).wsClient = { async stop() { releases++; } };
  const pending = (channel as any).processInboundMessages([{ chatId: "chat", text: "one", eventId: "failed" }, { chatId: "chat", text: "two", eventId: "held" }]).then(() => undefined, (error: unknown) => error);
  await entered.promise; await flush(); const closing = handle.stop();
  try { await flush(); assert.equal(releases, 0, "failed sibling cannot remove remaining physical preparation from drain"); gate.resolve(); assert.equal(await pending, original); await closing; assert.equal(releases, 1); assert.equal(turns, 0); }
  finally { gate.resolve(); await pending; await closing; }
});

test("Feishu batch preparation retains all original rejection values after physical settlement", async t => {
  const gate = deferred<void>(); const entered = deferred<void>(); const failures = [undefined, new Error("second original attachment failure")];
  const channel = new FeishuChannel({ connectionMode: "webhook", send: async () => {} });
  t.mock.method(channel as any, "extractIncomingAttachments", async (input: any) => { if (input.eventId === "second") { entered.resolve(); await gate.promise; throw failures[1]; } throw failures[0]; });
  const handle = await channel.start({ gateway: {} as any });
  const pending = (channel as any).processInboundMessages([{ chatId: "chat", text: "one", eventId: "first" }, { chatId: "chat", text: "two", eventId: "second" }]).then(() => undefined, (error: unknown) => error);
  await entered.promise; const closing = handle.stop();
  try { gate.resolve(); const result = await pending; assert.ok(result instanceof AggregateError); assert.deepEqual(result.errors, failures); assert.equal(result.cause, undefined); await closing; }
  finally { gate.resolve(); await pending; await closing; }
});
