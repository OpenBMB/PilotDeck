import assert from "node:assert/strict";
import test from "node:test";
import { HttpModuleClient } from "../../src/composition/HttpModuleClient.js";
import { GatewayPermissionBus } from "../../src/gateway/permission/GatewayPermissionBus.js";
import { createGatewayPermissionHook } from "../../src/gateway/permission/createGatewayPermissionHook.js";

const manifest = { protocolVersion: "2.0", implementationId: "local", contract: "local/v1",
  transport: "module-http-v2", methods: ["write"] };
const binding = { enabled: true, endpoint: "http://127.0.0.1:1", manifestPath: "/manifest", callPath: "/call",
  ...manifest, timeoutMs: 2000 } as const;
const tick = () => new Promise<void>(resolve => setImmediate(resolve));

test("HTTP cold callers and explicit manifest coalescing retain independent cancellation and one mutation", async () => {
  const discoveries: { signal: AbortSignal; release(): void }[] = [];
  let writes = 0;
  const client = new HttpModuleClient(binding, (async (_url, init) => {
    if (init?.method === "GET") return new Promise<Response>((resolve, reject) => {
      const signal = init.signal as AbortSignal;
      const onAbort = () => reject(new Error("cancelled discovery"));
      signal.addEventListener("abort", onAbort, { once: true });
      discoveries.push({ signal, release() { signal.removeEventListener("abort", onAbort); resolve(Response.json(manifest)); } });
    });
    writes++;
    const request = JSON.parse(init?.body as string);
    return Response.json({ kind: "response", protocolVersion: "2.0", messageId: "peer", inReplyTo: request.messageId,
      requestId: request.requestId, ok: true, payload: {} });
  }) as typeof fetch);
  const cancelled = new AbortController();
  const first = assert.rejects(client.call({ requestId: "cancelled", abortSignal: cancelled.signal } as never),
    (error: any) => error.code === "MODULE_ABORTED" && error.outcome === undefined);
  const second = client.call({ requestId: "survivor" } as never);
  const discoveryA = client.manifest(); const discoveryB = client.manifest();
  assert.equal(discoveries.length, 3);
  cancelled.abort(); await first;
  assert.deepEqual(discoveries.map(item => item.signal.aborted), [true, false, false]);
  discoveries[1].release(); discoveries[2].release();
  assert.equal((await second).ok, true);
  assert.deepEqual(await discoveryA, await discoveryB);
  assert.equal(writes, 1);
  await client.manifest(); assert.equal(discoveries.length, 3);
});

test("HTTP body parse and correlation failures retain mutation uncertainty without resubmission", async () => {
  for (const mode of ["body", "correlation"]) for (const readOnly of [false, true]) {
    let posts = 0;
    const client = new HttpModuleClient(binding, (async (_url, init) => {
      if (init?.method === "GET") return Response.json(manifest);
      posts++;
      if (mode === "body") return { ok: true, json: async () => { throw new Error("body failed"); } } as Response;
      return Response.json({ kind: "response", protocolVersion: "2.0", messageId: "peer", inReplyTo: "wrong",
        requestId: "request", ok: true, payload: {} });
    }) as typeof fetch);
    await assert.rejects(client.call({ requestId: "request", readOnly } as never),
      (error: any) => error.code === "MODULE_PROTOCOL_INCOMPATIBLE" && error.outcome === (readOnly ? undefined : "result_unknown"));
    assert.equal(posts, 1);
  }
});

test("permission emit reentry consumes the original request once and abort fences a synchronous allow", async () => {
  for (const abort of [false, true]) {
    const bus = new GatewayPermissionBus(); const controller = new AbortController(); const rules: any[] = [];
    let callbacks = 0;
    const hook = createGatewayPermissionHook({ sessionKey: "session", bus, permissionRules: rules, uuid: () => "original",
      timeoutMs: 1000, emit(event) {
        callbacks++;
        const pending = bus.consume("session", event.type === "permission_request" ? event.requestId : "");
        assert.ok(pending); pending.resolve({ requestId: "original", decision: "allow", remember: true });
        assert.equal(bus.consume("session", "original"), undefined);
        if (abort) controller.abort();
        return true;
      } });
    const result = await hook({ signal: controller.signal, hookInput: { hookEventName: "PermissionRequest",
      sessionId: "session", transcriptPath: "", cwd: "/workspace", toolName: "write_file", toolCallId: "call", toolInput: {} } as never });
    assert.equal((result as any).specific.decision.behavior, abort ? "deny" : "allow");
    assert.equal(rules.length, abort ? 0 : 1); assert.equal(callbacks, 1);
    assert.equal(bus.pendingCount("session"), 0); await tick();
  }
});
