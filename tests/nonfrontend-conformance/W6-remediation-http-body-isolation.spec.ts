import assert from "node:assert/strict";
import test from "node:test";
import { createServer, type ServerResponse } from "node:http";
import { HttpModuleClient } from "../../src/composition/HttpModuleClient.js";

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}
const manifest = { protocolVersion: "2.0", implementationId: "local", contract: "local/v1",
  transport: "module-http-v2" as const, methods: ["write"] };

test("W6 HTTP held body caller abort preserves independent response and mutation uncertainty without replay", { timeout: 10000 }, async () => {
  for (const readOnly of [false, true]) {
    const bothBodies = gate(), cancelledClosed = gate();
    const calls = new Map<string, { response: ServerResponse; messageId: string }>();
    const signals = new Map<string, AbortSignal>();
    let gets = 0, posts = 0;
    const server = createServer(async (request, response) => {
      if (request.method === "GET") { gets++; response.end(JSON.stringify(manifest)); return; }
      let body = ""; for await (const chunk of request) body += String(chunk);
      const message = JSON.parse(body); posts++;
      calls.set(message.requestId, { response, messageId: message.messageId });
      if (message.requestId === "cancelled") response.once("close", cancelledClosed.resolve);
      response.writeHead(200, { "content-type": "application/json" });
      response.write('{"kind":"response",');
      if (calls.size === 2) bothBodies.resolve();
    });
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const address = server.address(); assert.ok(address && typeof address !== "string");
    const controllers = [new AbortController(), new AbortController()];
    const client = new HttpModuleClient({ enabled: true, ...manifest, timeoutMs: 2000,
      endpoint: `http://127.0.0.1:${address.port}`, manifestPath: "/manifest", callPath: "/call" },
    (async (url, init) => {
      if (init?.method === "POST") signals.set(JSON.parse(String(init.body)).requestId, init.signal as AbortSignal);
      return fetch(url, init);
    }) as typeof fetch);
    const pending: Promise<unknown>[] = [];
    try {
      await client.manifest();
      const cancelled = client.call({ requestId: "cancelled", abortSignal: controllers[0].signal, readOnly } as never)
        .then(value => ({ value }), error => ({ error }));
      const survivor = client.call({ requestId: "survivor", abortSignal: controllers[1].signal } as never);
      pending.push(cancelled, survivor);
      await bothBodies.promise; controllers[0].abort();
      const outcome = await cancelled;
      assert.ok("error" in outcome); assert.equal(outcome.error.code, "MODULE_ABORTED");
      assert.equal(outcome.error.outcome, readOnly ? undefined : "result_unknown");
      await cancelledClosed.promise;
      assert.equal(signals.get("cancelled")?.aborted, true);
      assert.equal(signals.get("survivor")?.aborted, false);
      const original = calls.get("survivor")!;
      original.response.end(JSON.stringify({ protocolVersion: "2.0", messageId: "peer",
        inReplyTo: original.messageId, requestId: "survivor", ok: true, payload: { original: true } }).slice(1));
      const result = await survivor;
      assert.equal(result.ok, true); assert.equal(result.inReplyTo, original.messageId);
      assert.deepEqual(result.payload, { original: true });
      controllers[1].abort();
      assert.equal(signals.get("survivor")?.aborted, false);
      assert.equal(gets, 1); assert.equal(posts, 2);
      assert.notEqual(calls.get("cancelled")?.messageId, original.messageId);
    } finally {
      controllers.forEach(controller => controller.abort());
      server.closeAllConnections();
      await Promise.allSettled(pending);
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  }
});
