import assert from "node:assert/strict";
import test from "node:test";
import { WeixinChannel } from "../../src/adapters/channel/weixin/WeixinChannel.js";
import { WeixinSessionMapper } from "../../src/adapters/channel/weixin/WeixinSessionMapper.js";

function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
const message = { from_user_id: "chat", context_token: "original-context" };
const permission = (requestId: string) => ({ type: "permission_request", requestId, toolName: "read_file", payload: {} });
function fixture(t: test.TestContext) {
  let sequence = 0; const sent: string[] = []; const turns: string[] = []; let publications = 0;
  const mapper = new WeixinSessionMapper(undefined, () => `session-${++sequence}`);
  const channel = new WeixinChannel({ mapper, credentialsPath: "/controlled/unopened.json", onStateChange() { publications++; }, liveReplyOptions: { turnTimeoutMs: 0 } });
  t.mock.method(channel as any, "loadCredentials", () => null);
  t.mock.method(channel as any, "startQrLoginInBackground", () => {});
  t.mock.method(channel as any, "sendReply", async (_chat: string, text: string) => { sent.push(text); return true; });
  t.mock.method(channel as any, "processMessage", async (_chat: string, _session: string, text: string) => { turns.push(text); });
  return { channel, mapper, sent, turns, publications: () => publications };
}

for (const restart of [false, true]) test(`Weixin retired message extraction cannot map or submit after stop, restart=${restart}`, async t => {
  const f = fixture(t); const gate = deferred<any>(); const entered = deferred<void>();
  t.mock.method(f.channel as any, "extractIncomingMessage", async () => { entered.resolve(); return gate.promise; });
  const old = await f.channel.start({ gateway: { async abortTurn() {} } as any });
  const pending = (f.channel as any).dispatchMessage(message); await entered.promise; const stopping = old.stop();
  const expectedBeforeRelease = f.mapper.snapshot();
  gate.resolve({ text: "/new old message", attachments: [] }); await pending; await stopping;
  const next = restart ? await f.channel.start({ gateway: { async abortTurn() {} } as any }) : undefined;
  const expected = f.mapper.snapshot();
  try { assert.deepEqual(f.turns, []); assert.deepEqual(f.sent, []); assert.deepEqual(expected, expectedBeforeRelease); assert.deepEqual(f.mapper.snapshot(), expected); }
  finally { gate.resolve({ text: "", attachments: [] }); await pending; await next?.stop(); }
});

for (const command of ["/new", "/new old message"]) test(`Weixin retired new command cannot acknowledge or submit after original abort: ${command}`, async t => {
  const f = fixture(t); const gate = deferred<void>(); const entered = deferred<void>();
  t.mock.method(f.channel as any, "extractIncomingMessage", async () => ({ text: command, attachments: [] }));
  const old = await f.channel.start({ gateway: { async abortTurn() { entered.resolve(); await gate.promise; } } as any });
  const pending = (f.channel as any).dispatchMessage(message); await entered.promise; const stopping = old.stop(); gate.resolve(); await pending; await stopping;
  const next = await f.channel.start({ gateway: {} as any });
  try { gate.resolve(); await pending; assert.deepEqual(f.sent, []); assert.deepEqual(f.turns, []); }
  finally { gate.resolve(); await pending; await next.stop(); }
});

test("Weixin retired project command cannot reply or alter replacement mapping", async t => {
  const f = fixture(t); const gate = deferred<any>(); const entered = deferred<void>();
  t.mock.method(f.channel as any, "extractIncomingMessage", async () => ({ text: "/switch-project old", attachments: [] }));
  const old = await f.channel.start({ gateway: { async listProjects() { entered.resolve(); return gate.promise; } } as any });
  const pending = (f.channel as any).dispatchMessage(message); await entered.promise; const stopping = old.stop();
  gate.resolve({ projects: [{ projectKey: "old", name: "old", fullPath: "/controlled/old" }] }); await pending; await stopping;
  const next = await f.channel.start({ gateway: {} as any }); f.mapper.bindProject("chat", "replacement"); f.mapper.resolve({ chatId: "chat", text: "/new" });
  const expected = f.mapper.snapshot(); const publications = f.publications();
  try {
    gate.resolve({ projects: [{ projectKey: "old", name: "old", fullPath: "/controlled/old" }] }); await pending;
    assert.deepEqual(f.sent, []); assert.deepEqual(f.mapper.snapshot(), expected); assert.equal(f.publications(), publications);
  } finally { gate.resolve({ projects: [] }); await pending; await next.stop(); }
});

for (const kind of ["permission", "elicitation"]) test(`Weixin retired ${kind} decision cannot confirm or consume replacement request`, async t => {
  const f = fixture(t); const gate = deferred<void>(); const entered = deferred<void>(); let decisions = 0;
  t.mock.method(f.channel as any, "extractIncomingMessage", async () => ({ text: kind === "permission" ? "1" : "0", attachments: [] }));
  const old = await f.channel.start({ gateway: {
    async permissionDecide() { decisions++; entered.resolve(); await gate.promise; return { delivered: true }; },
    async respondElicitation() { decisions++; entered.resolve(); await gate.promise; },
  } as any });
  const helper = (f.channel as any)[kind === "permission" ? "permissions" : "elicitation"];
  if (kind === "permission") { helper.capture("chat", "old", permission("old")); helper.confirmInitialPrompt("chat"); }
  else helper.capture("chat", "old", { type: "elicitation_request", requestId: "old", toolCallId: "tool", toolName: "ask", questions: [
    { question: "original", header: "Original", options: [{ label: "alpha", description: "A" }] },
  ] });
  const pending = (f.channel as any).dispatchMessage(message); await entered.promise; const stopping = old.stop(); gate.resolve(); await pending; await stopping;
  const next = await f.channel.start({ gateway: {} as any });
  const current = (f.channel as any).permissions; current.capture("chat", "new", permission("new"));
  try { gate.resolve(); await pending; assert.deepEqual(f.sent, []); assert.equal(decisions, 1); assert.equal(current.hasPending("chat"), true); }
  finally { gate.resolve(); await pending; await next.stop(); }
});

test("Weixin current text/new/project/permission paths retain original dispatch behavior", async t => {
  const f = fixture(t); let text = "ordinary"; let decisions = 0;
  t.mock.method(f.channel as any, "extractIncomingMessage", async () => ({ text, attachments: [] }));
  const handle = await f.channel.start({ gateway: { async abortTurn() {}, async permissionDecide() { decisions++; return { delivered: true }; },
    async listProjects() { return { projects: [{ projectKey: "selected", name: "selected", fullPath: "/controlled/selected" }] }; } } as any });
  try {
    await (f.channel as any).dispatchMessage(message); text = "/new"; await (f.channel as any).dispatchMessage(message);
    text = "/new body"; await (f.channel as any).dispatchMessage(message); text = "/switch-project selected"; await (f.channel as any).dispatchMessage(message);
    const helper = (f.channel as any).permissions; helper.capture("chat", "current", permission("current")); helper.confirmInitialPrompt("chat");
    text = "1"; await (f.channel as any).dispatchMessage(message);
    assert.deepEqual(f.turns, ["ordinary", "body"]); assert.equal(f.mapper.getProject("chat"), "selected"); assert.equal(decisions, 1); assert.equal(f.sent.length, 3);
  } finally { await handle.stop(); }
});
