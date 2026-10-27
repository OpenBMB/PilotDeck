import assert from "node:assert/strict";
import test from "node:test";
import { FeishuChannel } from "../../src/adapters/channel/feishu/FeishuChannel.js";

function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
const permission = (requestId: string) => ({ type: "permission_request", requestId, toolName: "read_file", payload: {} });

for (const kind of ["permission", "elicitation"]) test(`Feishu retired ${kind} response cannot confirm through restarted generation`, async () => {
  const entered = deferred<void>(); const gate = deferred<void>(); const sent: string[] = []; let decisions = 0;
  const channel = new FeishuChannel({ connectionMode: "webhook", send: async message => { sent.push(message.text); } });
  const old = await channel.start({ gateway: {
    async permissionDecide() { decisions++; entered.resolve(); await gate.promise; return { delivered: true }; },
    async respondElicitation() { decisions++; entered.resolve(); await gate.promise; },
  } as any });
  const helper = (channel as any)[kind === "permission" ? "permissions" : "elicitation"];
  if (kind === "permission") { helper.capture("chat", "old-session", permission("old-request")); helper.confirmInitialPrompt("chat"); }
  else helper.capture("chat", "old-session", { type: "elicitation_request", requestId: "old-request", toolCallId: "tool", toolName: "ask", questions: [
    { question: "original question", header: "Original", options: [{ label: "alpha", description: "A" }] },
  ] });
  const answering = (channel as any)[kind === "permission" ? "answerPendingPermission" : "answerPendingElicitation"]("chat", kind === "permission" ? "1" : "0");
  await entered.promise; const stopping = old.stop(); gate.resolve(); await answering; await stopping; const next = await channel.start({ gateway: {} as any });
  const current = (channel as any).permissions; current.capture("chat", "new-session", permission("new-request"));
  try { gate.resolve(); await answering; assert.deepEqual(sent, []); assert.equal(decisions, 1); assert.equal(current.hasPending("chat"), true); }
  finally { gate.resolve(); await answering; await next.stop(); }
});

test("Feishu retired permission confirmation completion cannot advance replacement queue", async () => {
  const entered = deferred<void>(); const gate = deferred<void>(); const sent: string[] = [];
  const channel = new FeishuChannel({ connectionMode: "webhook", send: async message => { sent.push(message.text); entered.resolve(); await gate.promise; } });
  const old = await channel.start({ gateway: { async permissionDecide() { return { delivered: true }; } } as any });
  const previous = (channel as any).permissions;
  previous.capture("chat", "old", permission("old-one")); previous.confirmInitialPrompt("chat"); previous.capture("chat", "old", permission("old-two"));
  const answering = (channel as any).answerPendingPermission("chat", "1"); await entered.promise; const stopping = old.stop(); gate.resolve(); await answering; await stopping;
  const next = await channel.start({ gateway: {} as any }); const current = (channel as any).permissions;
  current.capture("chat", "new", permission("new-one")); current.confirmInitialPrompt("chat"); current.capture("chat", "new", permission("new-two"));
  try { gate.resolve(); await answering; assert.equal(sent.length, 1, "already admitted confirmation may finish, but no next prompt can be admitted"); }
  finally { gate.resolve(); await answering; await next.stop(); }
});
