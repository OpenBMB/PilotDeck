import assert from "node:assert/strict";
import test from "node:test";
import childProcess from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import { promisify } from "node:util";
import { executeChannelCommand } from "../../src/adapters/channel/protocol/ChannelCommandRegistry.js";

function context(reply: (text: string) => Promise<void>) {
  return { gateway: {} as any, chatId: "fixture", channelKey: "fixture", reply, logger: { error() {} } };
}

for (const failure of [false, true]) test(`channel status uses original git command sequence and handles child failure=${failure}`, async () => {
  const calls: any[] = []; const replies: string[] = [];
  const exec = (...args: any[]) => {
    const callback = args.pop(); calls.push(args);
    callback(failure ? new Error("original git unavailable") : null,
      calls.length === 1 ? "fixture-branch\n" : "abc123 fixture commit\n", "");
    return {} as any;
  };
  Object.defineProperty(exec, promisify.custom, { value: async (...args: any[]) => {
    calls.push(args); if (failure) throw new Error("original git unavailable");
    return { stdout: calls.length === 1 ? "fixture-branch\n" : "abc123 fixture commit\n", stderr: "" };
  } });
  const original = childProcess.execFile;
  childProcess.execFile = exec as any;
  syncBuiltinESMExports();
  try {
    assert.equal(await executeChannelCommand("/status", context(async text => { replies.push(text); })), true);
    assert.equal(calls.length, failure ? 1 : 2); assert.equal(calls[0][0], "git");
    assert.deepEqual(calls[0][1], ["branch", "--show-current"]);
    assert.equal(calls[0][2].cwd, process.cwd());
    if (failure) assert.match(replies[0], /original git unavailable/);
    else {
      assert.deepEqual(calls[1][1], ["log", "--oneline", "-1", "HEAD"]);
      assert.match(replies[0], /fixture-branch/); assert.match(replies[0], /abc123 fixture commit/);
      assert.ok(replies[0].includes(process.version)); assert.ok(replies[0].includes(process.platform));
    }
    assert.equal(replies.length, 1);
  } finally { childProcess.execFile = original; syncBuiltinESMExports(); }
});

test("channel project acknowledgement failure does not replay project selection or reset", async () => {
  const original = new Error("original acknowledgement failure"); const calls: string[] = []; const replies: string[] = [];
  const ctx = { ...context(async text => { replies.push(text); if (replies.length === 1) throw original; }),
    gateway: { async listProjects() { calls.push("lookup"); return { projects: [{ projectKey: "original", name: "Original", fullPath: "/fixture" }] }; } } as any,
    bindProject(key: string) { calls.push(`bind:${key}`); }, resetSession() { calls.push("reset"); } };
  assert.equal(await executeChannelCommand("/switch-project Original", ctx), true);
  assert.deepEqual(calls, ["lookup", "bind:original", "reset"]); assert.equal(replies.length, 2);
  assert.match(replies[1], /original acknowledgement failure/);
});

test("channel error reply rejection retains its original cause without provider retry", async () => {
  const replyFailure = new Error("original transport failure"); let lookups = 0; let replies = 0;
  const ctx = { ...context(async () => { replies++; throw replyFailure; }),
    gateway: { async listProjects() { lookups++; throw new Error("original lookup failure"); } } as any };
  await assert.rejects(executeChannelCommand("/projects", ctx), error => error === replyFailure);
  assert.equal(lookups, 1); assert.equal(replies, 1);
});
