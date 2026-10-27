import assert from "node:assert/strict";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { startA2AServer } from "../../src/adapters/a2a/A2AServer.js";
import { createA2AServerScope } from "../../src/permission/A2AServerScope.js";
import { createA2AServerContinuationPolicy } from "../../src/permission/A2AServerContinuationPolicy.js";
import type { Gateway } from "../../src/gateway/protocol/types.js";

test("W6 A2A startup refuses missing original facts before listener binding and session allocation", { timeout: 10000 }, async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "w6-a2a-startup-")));
  const occupied = createServer();
  await new Promise<void>(resolve => occupied.listen(0, "127.0.0.1", resolve));
  const address = occupied.address(); assert.ok(address && typeof address !== "string");
  const scope = await createA2AServerScope({ projectRoot: root, token: "w6-startup", skills: [] });
  const calls: string[] = [];
  const gateway = new Proxy({} as Gateway, { get(_target, key) {
    calls.push(String(key)); throw new Error("Startup touched Gateway before admission");
  } });
  type Options = Parameters<typeof startA2AServer>[0];
  const facts = (): Options["facts"] => ({
    async read() { calls.push("read"); return undefined; },
    async admit() { calls.push("admit"); },
    async append() { calls.push("append"); },
  });
  const options = (): Options => ({ gateway, scope, facts: facts(), host: "127.0.0.1", port: address.port,
    async prepare() { calls.push("prepare"); } });
  let running: Awaited<ReturnType<typeof startA2AServer>> | undefined;
  let occupiedOpen = true;
  try {
    for (const method of ["read", "admit", "append"]) {
      const missing = options(); Reflect.deleteProperty(missing.facts, method);
      await assert.rejects(startA2AServer(missing), { name: "TypeError", message: `A2AServer.facts requires ${method}.` });
      assert.deepEqual(calls, []);
    }
    const continuation = createA2AServerContinuationPolicy({ kind: "input", prompt: "Supply task input" });
    for (const present of ["neither", "suspend", "consume"]) {
      const missing = options(); missing.continuation = continuation;
      if (present === "suspend") missing.facts.suspend = async () => { calls.push("suspend"); };
      if (present === "consume") missing.facts.consume = async () => { calls.push("consume"); throw new Error("Unexpected consume"); };
      await assert.rejects(startA2AServer(missing), /Continuation requires original wait facts/);
      assert.deepEqual(calls, []);
    }
    await assert.rejects(startA2AServer(options()), { code: "EADDRINUSE" });
    assert.deepEqual(calls, []);
    await new Promise<void>((resolve, reject) => occupied.close(error => error ? reject(error) : resolve()));
    occupiedOpen = false;
    running = await startA2AServer(options());
    const response = await fetch(running.endpoint, { method: "POST", headers: {
      authorization: "Bearer w6-startup", "content-type": "application/json",
    }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "GetTask", params: { id: "unknown" } }),
    signal: AbortSignal.timeout(3000) });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).error.code, -32001);
    assert.deepEqual(calls, ["read"]);
    const closing = running.dispose(); assert.equal(running.dispose(), closing); await closing;
    assert.deepEqual(calls, ["read"]);
  } finally {
    try { await running?.dispose(); } finally {
      if (occupiedOpen) await new Promise<void>((resolve, reject) => occupied.close(error => error ? reject(error) : resolve()));
      await rm(root, { recursive: true, force: true });
    }
  }
});
