import assert from "node:assert/strict";
import test from "node:test";
import { WeixinChannel } from "../../src/adapters/channel/weixin/WeixinChannel.js";

function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
const flush = () => new Promise<void>(resolve => setImmediate(resolve));
const message = { from_user_id: "chat", context_token: "original-context" };

for (const kind of ["extraction", "abort", "project", "permission", "elicitation"]) for (const fail of [false, true]) {
  test(`Weixin stop drains admitted ${kind} settlement, fail=${fail}`, async t => {
    const channel = new WeixinChannel({ credentialsPath: "/controlled/unopened.json" });
    t.mock.method(channel as any, "loadCredentials", () => null);
    t.mock.method(channel as any, "startQrLoginInBackground", () => {});
    const gate = deferred<void>(); const entered = deferred<void>(); let calls = 0; const sent: string[] = []; const turns: string[] = [];
    const operation = async () => { calls++; entered.resolve(); await gate.promise; if (fail) throw new Error(`original ${kind} failure`); };
    const text = kind === "abort" ? "/new body" : kind === "project" ? "/switch-project original" : kind === "permission" ? "1" : kind === "elicitation" ? "0" : "ordinary";
    t.mock.method(channel as any, "extractIncomingMessage", async () => { if (kind === "extraction") await operation(); return { text, attachments: [] }; });
    t.mock.method(channel as any, "sendReply", async (_chat: string, value: string) => { sent.push(value); return true; });
    t.mock.method(channel as any, "processMessage", async (_chat: string, _session: string, value: string) => { turns.push(value); });
    const handle = await channel.start({ gateway: {
      abortTurn: operation,
      async listProjects() { await operation(); return { projects: [{ projectKey: "original", name: "original", fullPath: "/controlled/original" }] }; },
      async permissionDecide() { await operation(); return { delivered: true }; },
      respondElicitation: operation,
    } as any });
    if (kind === "permission") {
      (channel as any).permissions.capture("chat", "original", { type: "permission_request", requestId: "original", toolName: "read_file", payload: {} });
      (channel as any).permissions.confirmInitialPrompt("chat");
    } else if (kind === "elicitation") {
      (channel as any).elicitation.capture("chat", "original", { type: "elicitation_request", requestId: "original", toolCallId: "tool", toolName: "ask", questions: [
        { question: "original", header: "Original", options: [{ label: "alpha", description: "A" }] },
      ] });
    }
    const pending = (channel as any).dispatchMessage(message).then(() => undefined, (error: unknown) => error);
    await entered.promise;
    const first = handle.stop(); const second = handle.stop(); let stopped = false; void first.then(() => { stopped = true; });
    try {
      await flush(); assert.equal(stopped, false, "stop must wait the original admitted operation"); assert.equal(first, second);
      await (channel as any).dispatchMessage(message); assert.equal(calls, 1, "stop seals preparation admission");
      gate.resolve(); await pending; await first;
      assert.deepEqual(sent, []); assert.deepEqual(turns, []);
      assert.equal((channel as any).preparationCalls.size, 0);
    } finally { gate.resolve(); await pending; await first; }
  });
}

test("Weixin replacement waits admitted preparation and leaves business turn settlement separate", async t => {
  const channel = new WeixinChannel({ credentialsPath: "/controlled/unopened.json" });
  t.mock.method(channel as any, "loadCredentials", () => null); t.mock.method(channel as any, "startQrLoginInBackground", () => {});
  const gate = deferred<void>(); const entered = deferred<void>(); let extractions = 0; let turns = 0;
  t.mock.method(channel as any, "extractIncomingMessage", async () => { if (++extractions === 1) { entered.resolve(); await gate.promise; } return { text: "ordinary", attachments: [] }; });
  const old = await channel.start({ gateway: {} as any });
  const pending = (channel as any).dispatchMessage(message); await entered.promise;
  const replacement = channel.start({ gateway: {} as any }); let started = false; void replacement.then(() => { started = true; }); let next: any;
  try {
    await flush(); assert.equal(started, false); gate.resolve(); await pending; next = await replacement;
    const business = deferred<void>(); const businessEntered = deferred<void>();
    t.mock.method(channel as any, "processMessage", async () => { turns++; businessEntered.resolve(); await business.promise; });
    const running = (channel as any).dispatchMessage(message); await businessEntered.promise;
    try { assert.equal((channel as any).preparationCalls.size, 0); await next.stop(); assert.equal(turns, 1); }
    finally { business.resolve(); await running; }
    await old.stop();
  } finally { gate.resolve(); await pending; next ??= await replacement; await next.stop(); }
});
