import assert from "node:assert/strict";
import { request } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import test from "node:test";
import { HostedHookServer } from "../../packages/sdk/src/hook-server.js";

for (const timeout of [undefined, 30]) for (const reject of [false, true]) {
  test(`hosted hook close drains admitted callback after socket close (timeout ${timeout ?? "none"}, reject ${reject})`, async () => {
    let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; });
    let entered!: () => void; const started = new Promise<void>(resolve => { entered = resolve; });
    let signal: AbortSignal | undefined; let completed = false; let calls = 0;
    const server = new HostedHookServer({ PreToolUse: [{ timeout, hooks: [async (_input, _id, context) => {
      calls++; signal = context.signal; entered();
      await gate; completed = true;
      if (reject) throw new Error("original callback rejected after transport closure");
      return { continue: true };
    }] }] });
    const endpoint = await server.start();
    const req = request(`${endpoint.url}?event=PreToolUse&matcher=0`, { method: "POST",
      headers: { ...endpoint.headers, "content-type": "application/json" } });
    req.on("error", () => undefined);
    const socketClosed = new Promise<void>(resolve => req.once("close", resolve));
    req.end(JSON.stringify({ hook_event_name: "PreToolUse", session_id: "session", transcript_path: "/unused", cwd: "/unused" }));
    let closing: Promise<void> | undefined;
    try {
      await started;
      req.destroy(); await socketClosed;
      // The server observes the peer close on a later I/O turn.
      for (let index = 0; index < 100 && !signal?.aborted; index++) await delay(1);
      assert.equal(signal?.aborted, true);
      let closed = false;
      closing = server.close();
      assert.equal(server.close(), closing);
      void closing.then(() => { closed = true; });
      let restarted = false;
      const starting = server.start().then(endpoint => { restarted = true; return endpoint; });
      await delay(20);
      const closedBeforeCallback = closed;
      const restartedBeforeCallback = restarted;
      release(); await closing;
      const nextEndpoint = await starting;
      assert.equal(closedBeforeCallback, false, "close must not confirm release before the original callback settles");
      assert.equal(restartedBeforeCallback, false, "new generation waits original callback drain");
      assert.equal(completed, true);
      assert.equal(calls, 1);
      assert.notEqual(nextEndpoint.headers.authorization, endpoint.headers.authorization);
      const response = await fetch(nextEndpoint.url);
      assert.equal(response.status, 404); await response.text();
    } finally { release(); req.destroy(); await closing; await server.close(); }
  });
}

test("hosted hook callback timeout response does not release the original callback before close drain", async () => {
  let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; });
  let signal: AbortSignal | undefined; let completed = false;
  const server = new HostedHookServer({ PreToolUse: [{ timeout: 0.01, hooks: [async (_input, _id, context) => {
    signal = context.signal; await gate; completed = true; return {};
  }] }] });
  const endpoint = await server.start();
  try {
    const response = await fetch(`${endpoint.url}?event=PreToolUse&matcher=0`, { method: "POST",
      headers: { ...endpoint.headers, "content-type": "application/json" },
      body: JSON.stringify({ hook_event_name: "PreToolUse", session_id: "session", transcript_path: "/unused", cwd: "/unused" }) });
    assert.equal(response.status, 500);
    assert.equal((await response.json() as { code: string }).code, "timeout");
    assert.equal(signal?.aborted, true);
    let closed = false; const closing = server.close().then(() => { closed = true; });
    await delay(20); const early = closed;
    release(); await closing;
    assert.equal(early, false);
    assert.equal(completed, true);
  } finally { release(); await server.close(); }
});
