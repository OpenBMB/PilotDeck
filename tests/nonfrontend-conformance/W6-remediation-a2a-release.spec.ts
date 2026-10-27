import assert from "node:assert/strict";
import test from "node:test";
import { A2AClientAdapter } from "../../src/adapters/a2a/A2AClientAdapter.js";

const call = { projectKey: "project", sessionId: "session", turnId: "turn", operationId: "operation" };
function adapter(fetchImpl: typeof fetch) {
  return new A2AClientAdapter({ scope: { call, operations: ["card"] }, credentials: { kind: "anonymous" }, fetchImpl,
    binding: { bindingId: "binding", generation: 1, projectKey: "project", sessionId: "session",
      endpoint: "http://127.0.0.1/rpc", cardUrl: "http://127.0.0.1/card", protocolVersion: "1.0", protocolBinding: "JSONRPC" } });
}
const input = () => ({ call, operationDeadline: new Date(Date.now() + 5_000).toISOString() });

test("A2A disposal waits for response cancellation and retains unknown physical release", async () => {
  let entered!: () => void; const cancelling = new Promise<void>(resolve => { entered = resolve; });
  let fail!: (error: Error) => void; const gate = new Promise<void>((_resolve, reject) => { fail = reject; });
  let fetches = 0;
  const client = adapter((async () => { fetches++; return new Response(new ReadableStream({ cancel() { entered(); return gate; } }), { status: 401 }); }) as typeof fetch);
  const reading = client.readCard(input());
  await cancelling;
  let settled = false;
  const stopping = client.dispose().then(() => undefined, error => { settled = true; return error; });
  await new Promise<void>(resolve => setImmediate(resolve));
  const early = settled;
  fail(new Error("controlled body cancellation failure"));
  const result = await reading; const failure = await stopping;
  assert.equal(early, false);
  assert.equal(result.result.kind, "unavailable");
  assert.equal(result.localRelease.kind, "unknown");
  assert.match(failure.message, /local release is unknown/);
  assert.equal(await client.dispose().catch(error => error), failure);
  assert.equal((await client.readCard(input())).result.kind, "unavailable");
  assert.equal(fetches, 1);
});

test("A2A original body read failure does not invent a second cancellation release failure", async () => {
  const original = new Error("controlled read failure");
  const client = adapter((async () => new Response(new ReadableStream({ start(controller) { controller.error(original); } }),
    { status: 200, headers: { "content-type": "application/json" } })) as typeof fetch);
  const result = await client.readCard(input());
  assert.equal(result.result.kind, "unavailable");
  assert.deepEqual(result.localRelease, { kind: "released" });
  await client.dispose();
});
