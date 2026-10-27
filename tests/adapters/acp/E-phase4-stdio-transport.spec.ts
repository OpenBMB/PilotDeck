import assert from "node:assert/strict";
import test from "node:test";
import { PassThrough, Writable } from "node:stream";
import { AcpStdioTransport } from "../../../src/adapters/acp/AcpStdioTransport.js";
import { AcpGatewayAdapter } from "../../../src/adapters/acp/AcpGatewayAdapter.js";
import type { GatewayEvent, GatewayPermissionDecisionInput } from "../../../src/gateway/protocol/types.js";

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}
const prompt = [{ type: "text", text: "hello" }];
const flushed = () => new Promise<void>(resolve => setImmediate(resolve));
function harness(mode = "normal", limits?: ConstructorParameters<typeof AcpStdioTransport>[0]["limits"], outputOverride?: Writable) {
  const input = new PassThrough(); const output = outputOverride ?? new PassThrough();
  const messages: Record<string, any>[] = []; let fragment = ""; let changed = gate();
  if (!outputOverride) output.on("data", chunk => {
    fragment += String(chunk);
    while (fragment.includes("\n")) {
      const index = fragment.indexOf("\n"); messages.push(JSON.parse(fragment.slice(0, index))); fragment = fragment.slice(index + 1);
      changed.resolve(); changed = gate();
    }
  });
  const entered = gate(); const cancelled = gate(); const final = gate(); const release = gate(); const prepare = gate();
  let submits = 0; let closes = 0; let aborts = 0; let rootDisposals = 0; let live = true;
  const decisions: GatewayPermissionDecisionInput[] = [];
  const transport = new AcpStdioTransport({ input, output, limits, createAdapter: callbacks => new AcpGatewayAdapter({
    ...callbacks, projectKey: "/project", gateway: {
      ...{ async dispose() { rootDisposals++; } },
      async newSession() { return { sessionKey: "s" }; }, async closeSession() { closes++; },
      reconnectInteraction(input) { return { outcome: "no_pending", binding: input.nextBinding, requests: [] }; },
      async listPermissions() { return { requests: live ? [{ requestId: "r", toolCallId: "tool", toolName: "effect" }] : [] }; },
      async permissionDecide(input) { decisions.push(input); live = false;
        if (input.decision === "allow" || !input.reason) cancelled.resolve(); return { delivered: true }; },
      async abortTurnWithConfirmation(input) {
        aborts++; cancelled.resolve(); await final.promise;
        return { ...input, request: "requested", cleanup: mode === "unknown" ? "unknown" : "normal_path_completed" };
      },
      async *submitTurn(input): AsyncIterable<GatewayEvent> {
        submits++; entered.resolve();
        try {
          if (mode === "permission") {
            yield { type: "permission_request", runId: input.runId, requestId: "r", toolName: "effect", payload: {} };
            await cancelled.promise;
          } else if (mode !== "normal") await cancelled.promise;
          if (!aborts) yield { type: "assistant_text_delta", runId: input.runId, blockId: "b", text: "answer" };
          yield { type: "turn_completed", runId: input.runId, resultType: aborts ? "aborted" : "success",
            finishReason: aborts ? "aborted_tools" : "completed", usage: {} };
        } finally { final.resolve(); if (mode === "gate" || mode === "unknown") await release.promise; }
      },
    }, async prepareSession(input) { if (mode === "prepare") { prepare.resolve(); await release.promise; }
      return { sessionKey: input.sessionKey, permissionPrompt: { available: mode === "permission" } }; },
  }) });
  transport.start();
  const send = (value: unknown) => input.write(`${JSON.stringify(value)}\n`);
  const wait = async (predicate: (message: Record<string, any>) => boolean) => {
    for (;;) { const found = messages.find(predicate); if (found) return found; await changed.promise; }
  };
  const setup = async () => {
    send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: 1 } }); await wait(item => item.id === 1);
    send({ jsonrpc: "2.0", id: 2, method: "session/new", params: { cwd: "/project", mcpServers: [] } });
    await wait(item => item.id === 2);
  };
  return { input, output, transport, messages, send, wait, setup, entered, cancelled, final, release, prepare, decisions,
    counts: () => ({ submits, closes, aborts, rootDisposals }) };
}

test("fragmented and multiple frames route once; ACP null request IDs respond, notifications never respond", async () => {
  const f = harness();
  f.input.write('{"jsonrpc":"2.0","id":null,"method":"initialize","params":');
  f.input.write('{"protocolVersion":1}}\n{"jsonrpc":"2.0","method":"unknown"}\n');
  assert.equal((await f.wait(item => item.id === null)).result.protocolVersion, 1);
  f.send({ jsonrpc: "2.0", id: "new", method: "session/new", params: { cwd: "/project", mcpServers: [] } });
  await f.wait(item => item.id === "new");
  f.send({ jsonrpc: "2.0", id: 3, method: "session/prompt", params: { sessionId: "s", prompt } });
  assert.equal((await f.wait(item => item.id === 3)).result.stopReason, "end_turn");
  assert.equal(f.messages.filter(item => item.method === "session/update").length, 1);
  assert.equal(f.messages.filter(item => Object.hasOwn(item, "id")).length, 3);
  assert.equal(f.counts().submits, 1); await flushed(); await f.transport.stop(); assert.equal(f.counts().closes, 1);
});

test("parse/envelope/method/params classifications retain null ID semantics and zero submit", async () => {
  const f = harness(); f.input.write("{bad}\n[]\n");
  f.send({ jsonrpc: "2.0", id: "missing", method: "missing", params: {} });
  f.send({ jsonrpc: "2.0", id: "params", method: "initialize", params: { protocolVersion: -1 } });
  await f.wait(item => item.id === "params");
  assert.deepEqual(f.messages.map(item => item.error.code), [-32700, -32600, -32601, -32602]);
  assert.deepEqual(f.messages.slice(0, 2).map(item => item.id), [null, null]);
  assert.equal(f.counts().submits, 0); await flushed(); await f.transport.stop();
});

test("business failures use application 1000 with safe host diagnostics and no automatic retry", async () => {
  const input = new PassThrough(); const output = new PassThrough(); const messages: any[] = [];
  output.on("data", chunk => { for (const line of String(chunk).trim().split("\n")) messages.push(JSON.parse(line)); });
  let calls = 0; let cause: unknown;
  const transport = new AcpStdioTransport({ input, output, createAdapter: () => ({
    initialize: () => { throw new Error("unused"); }, newSession: async () => { throw new Error("unused"); },
    prompt: async () => { calls++; throw cause; }, cancel: async () => {}, dispose: async () => {},
  }) });
  transport.start();
  for (const code of ["SESSION_BUSY", "unsupported_content", "result_unknown", "CAPABILITY_UNAVAILABLE", "private-code"]) {
    cause = Object.assign(new Error("private-message"), { code, runId: "real-run", credentials: "private-secret" });
    input.write(`${JSON.stringify({ jsonrpc: "2.0", id: code, method: "session/prompt", params: { sessionId: "s", prompt } })}\n`);
    while (!messages.some(item => item.id === code)) await flushed();
    const response = messages.find(item => item.id === code);
    assert.equal(response.error.code, 1000);
    assert.deepEqual(response.error.data.pilotdeck, { code: code === "private-code" ? "request_failed" : code, runId: "real-run",
      requiresHostCheck: code === "result_unknown" || code === "private-code" });
  }
  cause = Object.assign(new Error("private-message"), { code: "INVALID_PARAMS" });
  input.write(`${JSON.stringify({ jsonrpc: "2.0", id: "params", method: "session/prompt", params: { sessionId: "s", prompt } })}\n`);
  while (!messages.some(item => item.id === "params")) await flushed();
  assert.equal(messages.find(item => item.id === "params").error.code, -32602);
  assert.equal(calls, 6); assert.equal(JSON.stringify(messages.map(item => item.error)).includes("private-"), false);
  await transport.stop();
});

test("load and optional method names explicitly reject with zero business calls and notifications have no response", async () => {
  const f = harness(); await f.setup();
  const names = ["session/load", "session/resume", "session/list", "session/close", "session/delete", "session/fork",
    "session/set_mode", "session/set_config_option", "authenticate"];
  for (const method of names) {
    f.send({ jsonrpc: "2.0", id: method, method, params: { sessionId: "s" } });
    assert.equal((await f.wait(item => item.id === method)).error.code, method === "session/load" ? -32602 : -32601);
    f.send({ jsonrpc: "2.0", method, params: { sessionId: "s" } });
  }
  f.send({ jsonrpc: "2.0", id: "valid-load", method: "session/load",
    params: { sessionId: "s", cwd: "/project", mcpServers: [] } });
  const load = await f.wait(item => item.id === "valid-load");
  assert.equal(load.error.code, 1000);
  assert.equal(load.error.data.pilotdeck.code, "CAPABILITY_UNAVAILABLE");
  await flushed(); assert.equal(f.messages.length, 3 + names.length);
  assert.deepEqual(f.counts(), { submits: 0, closes: 0, aborts: 0, rootDisposals: 0 }); await f.transport.stop();
});

test("long prompt keeps reading cancel notifications, with one prompt response after the original gate", async () => {
  const f = harness("gate"); await f.setup();
  f.send({ jsonrpc: "2.0", id: "prompt", method: "session/prompt", params: { sessionId: "s", prompt } }); await f.entered.promise;
  f.send({ jsonrpc: "2.0", method: "session/cancel", params: { sessionId: "s" } }); await f.cancelled.promise; await f.final.promise;
  assert.equal(f.messages.some(item => item.id === "prompt"), false);
  f.release.resolve(); assert.equal((await f.wait(item => item.id === "prompt")).result.stopReason, "cancelled");
  assert.equal(f.messages.filter(item => item.id === "prompt").length, 1); assert.equal(f.counts().aborts, 1);
  await flushed(); await f.transport.stop();
});

test("permission responses arrive during prompt; unknown and duplicate responses never create extra approvals", async () => {
  const f = harness("permission"); await f.setup();
  f.send({ jsonrpc: "2.0", id: "prompt", method: "session/prompt", params: { sessionId: "s", prompt } });
  const request = await f.wait(item => item.method === "session/request_permission");
  f.send({ jsonrpc: "2.0", id: "unknown", result: { outcome: { outcome: "selected", optionId: "allow_once" } } });
  f.send({ jsonrpc: "2.0", id: request.id, result: { outcome: { outcome: "selected", optionId: "allow_once" } } });
  f.send({ jsonrpc: "2.0", id: request.id, result: { outcome: { outcome: "selected", optionId: "allow_once" } } });
  await f.wait(item => item.id === "prompt");
  assert.deepEqual(f.decisions.map(item => [item.decision, item.remember]), [["allow", false]]);
  await flushed(); await f.transport.stop();
});

test("EOF settles the actual pending permission callback and active adapter before shutdown, with late allow ignored", async () => {
  const f = harness("permission"); await f.setup();
  f.send({ jsonrpc: "2.0", id: "prompt", method: "session/prompt", params: { sessionId: "s", prompt } });
  const request = await f.wait(item => item.method === "session/request_permission");
  f.input.end(); await new Promise<void>(resolve => f.input.once("end", resolve));
  const stopping = f.transport.stop(); assert.equal(f.transport.stop(), stopping); await stopping;
  f.input.emit("data", Buffer.from(`${JSON.stringify({ jsonrpc: "2.0", id: request.id,
    result: { outcome: { outcome: "selected", optionId: "allow_once" } } })}\n`));
  assert.ok(f.decisions.every(item => item.decision === "deny"));
  assert.equal(f.counts().closes, 1); assert.equal(f.messages.some(item => item.id === "prompt"), false);
});

test("duplicate in-flight request closes connection with zero second submit or ambiguous same-ID responses", async () => {
  const f = harness("gate"); await f.setup();
  const request = { jsonrpc: "2.0", id: "dup", method: "session/prompt", params: { sessionId: "s", prompt } };
  f.send(request); await f.entered.promise; f.send(request); await f.cancelled.promise; f.release.resolve();
  await assert.rejects(f.transport.stop(), { code: "result_unknown" });
  assert.equal(f.counts().submits, 1); assert.equal(f.messages.some(item => item.id === "dup"), false);
});

test("EOF during preparation waits exact cleanup without publishing a response", async () => {
  const f = harness("prepare");
  f.send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: 1 } }); await f.wait(item => item.id === 1);
  f.send({ jsonrpc: "2.0", id: 2, method: "session/new", params: { cwd: "/project", mcpServers: [] } }); await f.prepare.promise;
  f.input.end(); await new Promise<void>(resolve => f.input.once("end", resolve));
  let stopped = false; const stopping = f.transport.stop().then(() => { stopped = true; });
  assert.equal(stopped, false); f.release.resolve(); await stopping;
  assert.equal(f.counts().closes, 1); assert.equal(f.messages.some(item => item.id === 2), false);
});

test("bounded input, pending requests and writes stop instead of retaining unbounded work", async () => {
  const oversized = harness("normal", { maxFrameBytes: 16 }); oversized.input.write("x".repeat(17));
  await assert.rejects(oversized.transport.stop(), { code: "result_unknown" });
  const pending = harness("normal", { maxPending: 1 });
  pending.input.write('{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":1}}\n'
    + '{"jsonrpc":"2.0","id":2,"method":"initialize","params":{"protocolVersion":1}}\n');
  await assert.rejects(pending.transport.stop(), { code: "result_unknown" }); assert.equal(pending.counts().submits, 0);
  const writes = harness("normal", { maxQueuedBytes: 8 }); writes.input.write("bad\n");
  await assert.rejects(writes.transport.stop(), { code: "result_unknown" });
  const count = harness("normal", { maxQueuedWrites: 1 }); count.input.write("bad\nbad\n");
  await assert.rejects(count.transport.stop(), { code: "result_unknown" });
});

test("update write callback is a result barrier and broken output settles all writes without recursive responses", async () => {
  const entered = gate(); let release!: (cause?: Error) => void; const written: Record<string, any>[] = [];
  const output = new Writable({ write(chunk, _encoding, callback) {
    const message = JSON.parse(String(chunk));
    written.push(message);
    if (message.method === "session/update") { release = callback; entered.resolve(); } else callback();
  } });
  const f = harness("normal", undefined, output);
  f.send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: 1 } });
  await new Promise<void>(resolve => setImmediate(resolve));
  f.send({ jsonrpc: "2.0", id: 2, method: "session/new", params: { cwd: "/project", mcpServers: [] } });
  await new Promise<void>(resolve => setImmediate(resolve));
  f.send({ jsonrpc: "2.0", id: 3, method: "session/prompt", params: { sessionId: "s", prompt } }); await entered.promise;
  assert.equal(written.some(item => item.id === 3), false);
  const broken = new Error("broken pipe"); release(broken);
  await assert.rejects(f.transport.stop(), { code: "result_unknown" });
  assert.equal(f.counts().submits, 1);
  await flushed(); assert.equal(written.some(item => item.id === 3), false);
});

test("cancel invalidates a live permission response before a late allow and keeps one prompt response", async () => {
  const f = harness("permission"); await f.setup();
  f.send({ jsonrpc: "2.0", id: "prompt", method: "session/prompt", params: { sessionId: "s", prompt } });
  const request = await f.wait(item => item.method === "session/request_permission");
  f.send({ jsonrpc: "2.0", method: "session/cancel", params: { sessionId: "s" } });
  await f.cancelled.promise;
  f.send({ jsonrpc: "2.0", id: request.id, result: { outcome: { outcome: "selected", optionId: "allow_once" } } });
  assert.equal((await f.wait(item => item.id === "prompt")).result.stopReason, "cancelled");
  assert.ok(f.decisions.every(item => item.decision === "deny"));
  assert.equal(f.messages.filter(item => item.id === "prompt").length, 1);
  await flushed(); await f.transport.stop();
});

test("matched error and malformed permission responses settle callbacks and never retry or allow", async () => {
  for (const response of [{ error: { code: -32000, message: "unavailable" } },
    { result: { outcome: { outcome: "selected", optionId: 42 } } }]) {
    const f = harness("permission"); await f.setup();
    f.send({ jsonrpc: "2.0", id: "prompt", method: "session/prompt", params: { sessionId: "s", prompt } });
    const request = await f.wait(item => item.method === "session/request_permission");
    f.send({ jsonrpc: "2.0", id: request.id, ...response });
    await flushed();
    assert.ok(f.decisions.length > 0); assert.ok(f.decisions.every(item => item.decision === "deny"));
    assert.equal(f.messages.filter(item => item.method === "session/request_permission").length, 1);
    await assert.rejects(f.transport.stop(), { code: "result_unknown" });
    assert.equal(f.counts().aborts, 1);
  }
});

test("successful write callbacks gate prompt response and graceful stop; output close rejects held writes", async () => {
  for (const close of [false, true]) {
    const entered = gate(); let release!: () => void; const written: Record<string, any>[] = [];
    const output = new Writable({ write(chunk, _encoding, callback) {
      const message = JSON.parse(String(chunk)); written.push(message);
      if (message.method === "session/update") { release = callback; entered.resolve(); } else callback();
    } });
    const f = harness("normal", undefined, output);
    f.send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: 1 } }); await flushed();
    f.send({ jsonrpc: "2.0", id: 2, method: "session/new", params: { cwd: "/project", mcpServers: [] } }); await flushed();
    f.send({ jsonrpc: "2.0", id: 3, method: "session/prompt", params: { sessionId: "s", prompt } }); await entered.promise;
    assert.equal(written.some(item => item.id === 3), false);
    if (close) {
      output.emit("close"); await assert.rejects(f.transport.stop(), { code: "result_unknown" }); release();
    } else {
      release(); await flushed(); assert.equal(written.filter(item => item.id === 3).length, 1);
      await f.transport.stop();
    }
  }
});

test("separate connections keep permissions, sessions and borrowed root ownership isolated", async () => {
  const first = harness("permission"); const second = harness("permission");
  await first.setup(); await second.setup();
  for (const f of [first, second]) f.send({ jsonrpc: "2.0", id: "prompt", method: "session/prompt", params: { sessionId: "s", prompt } });
  await first.wait(item => item.method === "session/request_permission");
  const request = await second.wait(item => item.method === "session/request_permission");
  await first.transport.stop(); assert.equal(second.counts().closes, 0); assert.equal(second.counts().aborts, 0);
  second.send({ jsonrpc: "2.0", id: request.id, result: { outcome: { outcome: "selected", optionId: "allow_once" } } });
  assert.equal((await second.wait(item => item.id === "prompt")).result.stopReason, "end_turn");
  await flushed(); await second.transport.stop();
  assert.equal(first.counts().rootDisposals + second.counts().rootDisposals, 0);
  assert.deepEqual(second.decisions.map(item => item.decision), ["allow"]);
});

test("nested initialize params reject before admission and valid notifications keep zero responses", async () => {
  const f = harness();
  for (const [index, extra] of [{ clientInfo: { name: "client" } },
    { clientCapabilities: { fs: { readTextFile: "yes" } } }].entries()) {
    f.send({ jsonrpc: "2.0", id: index, method: "initialize", params: { protocolVersion: 1, ...extra } });
  }
  f.send({ jsonrpc: "2.0", method: "session/cancel", params: { sessionId: 9 } });
  await f.wait(item => item.id === 1); await flushed();
  assert.deepEqual(f.messages.map(item => item.error.code), [-32602, -32602]);
  assert.equal(f.counts().submits, 0); await f.transport.stop();
});

test("stream failure during graceful shutdown keeps the shared promise and preserves the late cause", async () => {
  for (const surface of ["input", "output"] as const) {
    const f = harness("prepare");
    f.send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: 1 } }); await f.wait(item => item.id === 1);
    f.send({ jsonrpc: "2.0", id: 2, method: "session/new", params: { cwd: "/project", mcpServers: [] } }); await f.prepare.promise;
    const stopping = f.transport.stop(); const failure = new Error(`${surface} failed during stop`);
    f[surface].emit("error", failure); assert.equal(f.transport.stop(), stopping); f.release.resolve();
    await assert.rejects(stopping, (result: any) => {
      assert.equal(result.code, "result_unknown");
      assert.equal(result.cause.errors[0].cause, failure); return true;
    });
    assert.equal(f.counts().closes, 1);
  }
});

test("graceful shutdown waits a real response write callback without classifying it as failure", async () => {
  const entered = gate(); let release!: () => void;
  const output = new Writable({ write(_chunk, _encoding, callback) { release = callback; entered.resolve(); } });
  const f = harness("normal", undefined, output);
  f.send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: 1 } }); await entered.promise;
  let done = false; const stopping = f.transport.stop(); void stopping.then(() => { done = true; });
  await flushed(); assert.equal(done, false); assert.equal(f.transport.stop(), stopping);
  release(); await stopping; assert.equal(done, true);
});

test("completed stays pending until shutdown gates finish and exposes the same success or failure", async () => {
  for (const fail of [false, true]) {
    const f = harness("prepare");
    f.send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: 1 } }); await f.wait(item => item.id === 1);
    f.send({ jsonrpc: "2.0", id: 2, method: "session/new", params: { cwd: "/project", mcpServers: [] } }); await f.prepare.promise;
    let completed = false; void f.transport.completed.then(() => { completed = true; }, () => { completed = true; });
    const stopping = f.transport.stop(fail ? new Error("controlled failure") : undefined);
    await flushed(); assert.equal(completed, false); assert.equal(f.transport.stop(), stopping);
    f.release.resolve();
    const [stopResult, completion] = await Promise.allSettled([stopping, f.transport.completed]);
    assert.equal(completion.status, fail ? "rejected" : "fulfilled");
    if (stopResult.status === "rejected" && completion.status === "rejected") assert.equal(completion.reason, stopResult.reason);
    assert.equal(completed, true);
  }
});
