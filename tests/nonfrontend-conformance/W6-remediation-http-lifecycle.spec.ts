import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { stringify } from "yaml";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";
import type { GatewayEvent } from "../../src/gateway/protocol/types.js";

function gate() {
  let open!: () => void;
  return { promise: new Promise<void>(resolve => { open = resolve; }), open: () => open() };
}

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "w6-http-life-"));
  const admitted = gate(), disconnected = gate();
  const calls: Array<{ slot: string; operation: string; body: Record<string, unknown> }> = [];
  const manifests: string[] = [];
  let compatible = true, hold = false;
  const server = createServer(async (req, res) => {
    try {
      const slot = req.url!.slice(1);
      assert.ok(slot === "a" || slot === "b");
      res.setHeader("content-type", "application/json");
      if (req.method === "GET") {
        manifests.push(slot);
        res.end(JSON.stringify({ protocolVersion: "2.0", implementationId: compatible ? slot : "wrong",
          contract: "pilotdeck.model/v1", transport: "module-http-v2", methods: ["prepare", "stream"] }));
        return;
      }
      const chunks: Buffer[] = []; for await (const chunk of req) chunks.push(Buffer.from(chunk));
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      const operation = body.payload.operation as string;
      calls.push({ slot, operation, body });
      if (operation === "stream" && hold) {
        res.once("close", disconnected.open);
        res.writeHead(200); res.write('{"kind":"response",'); admitted.open(); return;
      }
      const payload = operation === "prepare"
        ? { prepared: { request: body.payload.request, provider: "remote", model: "m" } }
        : { events: [{ type: "request_started", provider: "remote", model: "m" },
          { type: "message_start", role: "assistant" }, { type: "text_delta", text: `ORIGINAL_ENDPOINT_${slot}` },
          { type: "message_end", finishReason: "stop" }] };
      res.end(JSON.stringify({ kind: "response", messageId: `response-${body.messageId}`,
        inReplyTo: body.messageId, requestId: body.requestId, ok: true, payload }));
    } catch (error) { res.destroy(error as Error); }
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address(); assert.ok(address && typeof address !== "string");
  const endpoint = `http://127.0.0.1:${address.port}`;
  async function configure(slot: "a" | "b") {
    await writeFile(join(root, "pilotdeck.yaml"), stringify({ schemaVersion: 1, agent: { model: "remote/m" },
      router: { enabled: false }, telemetry: { enabled: false }, extension: { builtinPluginsEnabled: { funasr: false } },
      model: { providers: { remote: { protocol: "openai", url: "http://127.0.0.1:1", apiKey: "fixture", models: { m: {} } } } },
      modules: { modelProvider: { enabled: true, implementationId: slot, contract: "pilotdeck.model/v1",
        transport: "module-http-v2", endpoint, manifestPath: `/${slot}`, callPath: `/${slot}`,
        methods: ["prepare", "stream"] }, skills: { enabled: false }, knowledge: { enabled: false } },
    }));
  }
  const create = () => createLocalGateway({ projectRoot: root, pilotHome: root, env: { PILOT_HOME: root },
    sessionTitleProviderFactory: () => ({ providerId: "fixture", generate: async () => null }) });
  const collect = async (local: ReturnType<typeof create>, runId: string) => {
    const events: GatewayEvent[] = [];
    for await (const event of local.gateway.submitTurn({ sessionKey: "original", projectKey: root,
      runId, channelKey: "test", message: `INPUT_${runId}` })) events.push(event);
    return events;
  };
  return { root, calls, manifests, admitted, disconnected, configure, create, collect,
    setCompatible(value: boolean) { compatible = value; }, setHold() { hold = true; },
    async close() {
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      await rm(root, { recursive: true, force: true });
    },
  };
}

test("W6 HTTP native missing compatible manifest refuses dispatch and explicit retry discovers recovery", { timeout: 25000 }, async () => {
  const f = await fixture(); await f.configure("a"); f.setCompatible(false);
  const local = f.create();
  try {
    const refused = await f.collect(local, "refused");
    assert.ok(refused.some(event => event.type === "error" || event.type === "turn_completed" && event.resultType !== "success"));
    assert.equal(refused.some(event => event.type === "turn_completed" && event.resultType === "success"), false);
    assert.ok(f.manifests.length > 0); assert.equal(f.calls.length, 0);
    f.setCompatible(true);
    const recovered = await f.collect(local, "explicit-retry");
    assert.equal(recovered.filter(event => event.type === "turn_completed" && event.resultType === "success").length, 1);
    assert.ok(JSON.stringify(recovered).includes("ORIGINAL_ENDPOINT_a"));
    assert.deepEqual(f.calls.map(call => call.operation), ["prepare", "stream"]);
    assert.ok(f.manifests.length >= 2);
  } finally { try { await local.dispose(); } finally { await f.close(); } }
});

test("W6 HTTP native binding replacement requires restart and cold root selects new endpoint without replay", { timeout: 25000 }, async () => {
  const f = await fixture(); await f.configure("a");
  let local = f.create();
  try {
    assert.ok(JSON.stringify(await f.collect(local, "before-change")).includes("ORIGINAL_ENDPOINT_a"));
    await f.configure("b");
    assert.ok(local.gateway.reloadConfig);
    assert.deepEqual((await local.gateway.reloadConfig()).activation, { status: "restart-required", restartRequired: true });
    const boundary = f.calls.length;
    assert.ok(JSON.stringify(await f.collect(local, "old-root-retained")).includes("ORIGINAL_ENDPOINT_a"));
    assert.ok(f.calls.slice(boundary).every(call => call.slot === "a"));
    assert.equal(f.calls.some(call => call.slot === "b"), false);
    await local.dispose();
    const original = (await readAgentProjectSessionPersistence({ projectRoot: f.root, pilotHome: f.root, sessionId: "original" })).entries;
    const modelBoundary = f.calls.length;
    local = f.create();
    assert.equal(f.calls.length, modelBoundary);
    assert.ok(JSON.stringify(await f.collect(local, "new-root")).includes("ORIGINAL_ENDPOINT_b"));
    const newCalls = f.calls.slice(modelBoundary);
    assert.deepEqual(newCalls.map(call => [call.slot, call.operation]), [["b", "prepare"], ["b", "stream"]]);
    const request = (newCalls[1].body.payload as { request: unknown }).request;
    for (const text of ["INPUT_before-change", "INPUT_old-root-retained", "INPUT_new-root"]) {
      assert.ok(JSON.stringify(request).includes(text));
    }
    const after = (await readAgentProjectSessionPersistence({ projectRoot: f.root, pilotHome: f.root, sessionId: "original" })).entries;
    for (const type of ["accepted_input", "turn_result"]) {
      assert.deepEqual(after.filter(entry => entry.type === type).slice(0, 2), original.filter(entry => entry.type === type));
      assert.equal(after.filter(entry => entry.type === type).length, 3);
    }
  } finally { try { await local.dispose(); } finally { await f.close(); } }
});

test("W6 HTTP native unload cancels admitted response and refuses late submit without claiming known success", { timeout: 25000 }, async () => {
  const f = await fixture(); await f.configure("a"); f.setHold();
  const local = f.create();
  const running = f.collect(local, "unload-active");
  try {
    await Promise.race([f.admitted.promise, running.then(events => { throw new Error("Turn ended before HTTP hold: " + JSON.stringify(events)); })]);
    await local.dispose(); await f.disconnected.promise;
    const events = await running;
    const history = (await readAgentProjectSessionPersistence({ projectRoot: f.root, pilotHome: f.root, sessionId: "original" })).entries;
    assert.equal(events.some(event => event.type === "turn_completed" && event.resultType === "success"), false);
    const completed = events.filter(event => event.type === "turn_completed");
    assert.equal(completed.length, 1);
    assert.equal(completed[0].resultType, "aborted");
    assert.equal(completed[0].finishReason, "aborted_streaming");
    const boundary = f.calls.length;
    let lateEvents: GatewayEvent[] = [];
    let lateError: unknown;
    try { lateEvents = await f.collect(local, "late"); } catch (error) { lateError = error; }
    assert.ok(lateError || lateEvents.some(event => event.type === "error"));
    assert.equal(lateEvents.some(event => event.type === "input_accepted"), false);
    assert.equal(f.calls.length, boundary);
    assert.deepEqual(f.calls.map(call => call.operation), ["prepare", "stream"]);
    const results = history.filter(entry => entry.type === "turn_result");
    assert.equal(results.length, 1); assert.equal(results[0].result.type, "aborted");
    assert.ok(results[0].runtimeCommit?.receiptId);
    const terminals = history.filter(entry => entry.type === "agent_loop_operation_terminal");
    assert.equal(terminals.length, 1); assert.equal(terminals[0].outcome, "cancelled");
    assert.equal(terminals[0].runId, "unload-active");
    assert.equal(history.filter(entry => entry.type === "accepted_input").length, 1);
  } finally { try { await local.dispose(); await running; } finally { await f.close(); } }
});
