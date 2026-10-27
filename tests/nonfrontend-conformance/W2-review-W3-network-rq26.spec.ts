import assert from "node:assert/strict";
import test from "node:test";
import { networkFetchBytes } from "../../src/network/fetch.js";

test("RQ26 bytes completion waits for the entire body before returning", async () => {
  let release!: (value: ArrayBuffer) => void;
  let bodyStarted!: () => void;
  const started = new Promise<void>(resolve => { bodyStarted = resolve; });
  const body = new Promise<ArrayBuffer>(resolve => { release = resolve; });
  let calls = 0, settled = false;
  const pending = networkFetchBytes("https://fixture.invalid/bytes", { method: "POST" }, {
    timeoutMs: 1000, retry: { maxRetries: 0 }, fetchImpl: async () => {
      calls++;
      return { status: 200, async arrayBuffer() { bodyStarted(); return body; } } as Response;
    },
  }).then(result => { settled = true; return result; });
  await started;
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(settled, false);
  release(new Uint8Array([0, 65, 255]).buffer);
  const result = await pending;
  assert.equal(result.response.status, 200);
  assert.deepEqual([...new Uint8Array(result.bytes)], [0, 65, 255]);
  assert.equal(calls, 1);
});

test("RQ26 parent cancellation stays attached while bytes consume and cannot retry", async () => {
  const controller = new AbortController();
  let bodyStarted!: () => void;
  const started = new Promise<void>(resolve => { bodyStarted = resolve; });
  let calls = 0, receivedSignal: AbortSignal | null | undefined;
  const pending = networkFetchBytes("https://fixture.invalid/bytes", { method: "POST", signal: controller.signal }, {
    timeoutMs: 1000, retry: { maxRetries: 2, retryOnPost: true, baseDelayMs: 1 },
    fetchImpl: async (_url, init) => {
      calls++; receivedSignal = init?.signal;
      return { arrayBuffer: () => new Promise<ArrayBuffer>((_resolve, reject) => {
        receivedSignal!.addEventListener("abort", () => reject(receivedSignal!.reason), { once: true });
        bodyStarted();
      }) } as Response;
    },
  });
  const rejected = assert.rejects(pending, { code: "network_abort" });
  await started;
  controller.abort(new Error("RQ26 controlled body cancellation"));
  await rejected;
  assert.equal(receivedSignal?.aborted, true);
  assert.equal(calls, 1);
});

test("RQ26 preabort refuses both option and init signals before dispatch", async () => {
  let sends = 0;
  const controller = new AbortController(); controller.abort();
  for (const source of ["options", "init"] as const) {
    await assert.rejects(networkFetchBytes("https://fixture.invalid/bytes", {
      method: "POST", ...(source === "init" ? { signal: controller.signal } : {}),
    }, { ...(source === "options" ? { signal: controller.signal } : {}),
      timeoutMs: 1000, retry: { maxRetries: 2, retryOnPost: true },
      fetchImpl: async () => { sends++; throw new Error("Unexpected dispatch"); },
    }), { code: "network_abort" });
  }
  assert.equal(sends, 0);
});
