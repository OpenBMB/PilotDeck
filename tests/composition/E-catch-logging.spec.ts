import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { logCaughtError } from "../../src/composition/catchLogging.js";
import { RuntimeObservation, type RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { HomeAssistantChannel } from "../../src/adapters/channel/homeassistant/HomeAssistantChannel.js";
import { CallbackHookExecutor } from "../../src/extension/hooks/execution/CallbackHookExecutor.js";
import { createNativeSopAuthorityReader } from "../../src/composition/nativeSopAuthority.js";

test("SOP owner diagnostic preserves an error whose code getter throws", async t => {
  const writes: string[] = [];
  t.mock.method(process.stderr, "write", (value: string | Uint8Array) => { writes.push(String(value)); return true; });
  const principal = { pilotDeckUserId: "owner", tenantId: "tenant", actorUserId: "actor", agentId: "agent" };
  const original = Object.defineProperty(new Error("private"), "code", { get() { throw new Error("getter"); } });
  const reader = createNativeSopAuthorityReader({
    readOwner: () => "owner", listProjects: async () => ["project"], listSessions: async () => [{ sessionId: "session" }],
    sessionAdmission: async () => ({ ...principal, projectKey: "project", credentialId: "credential", staffDeckOrigin: "http://formal" }),
    readState: async () => { throw original; },
  });
  await assert.rejects(reader({ sessionKey: "session", projectKey: "project", requestId: "request", expectedRevision: 1,
    admissionCredentialId: "credential" }, principal), error => error === original);
  assert.equal(writes.length, 1);
  assert.match(writes[0]!, /sop\.authority\.readState/);
  assert.ok(!writes[0]!.includes("private"));
});

test("catch diagnostics preserve runtime correlation and the caller's chosen severity", () => {
  const records: RuntimeRecord[] = [];
  const observation = new RuntimeObservation({ sessionId: "session", runId: "run", operationId: "operation" }, {
    emit: record => records.push(record),
  });
  const error = Object.assign(new Error("Bearer private-input"), { code: "ENOENT" });
  observation.run(() => {
    logCaughtError("read.required", error, "warn", { requestId: "request" });
    logCaughtError("read.optional", error, "debug");
  });
  assert.deepEqual(records.map(record => record.data.level), ["warn", "debug"]);
  assert.equal(records[0]!.correlation.operationId, "operation");
  assert.equal(records[0]!.correlation.sessionId, "session");
  assert.deepEqual(records[0]!.data.fields, { requestId: "request", error: { name: "Error", code: "ENOENT" } });
  assert.equal(JSON.stringify(records).includes("private-input"), false);
  assert.equal(error.message, "Bearer private-input");
});

test("catch fallback uses stderr and cannot replace a business error when logging fails", t => {
  const writes: string[] = [];
  t.mock.method(process.stdout, "write", () => { assert.fail("protocol stdout was used"); });
  t.mock.method(process.stderr, "write", (value: string | Uint8Array) => { writes.push(String(value)); return true; });
  const original = new Error("business failure");
  assert.throws(() => {
    try { throw original; } catch (error) { logCaughtError("cleanup.release", error); throw error; }
  }, error => error === original);
  assert.equal(writes.length, 1);
  assert.match(writes[0]!, /\[pilotdeck:warn\] cleanup\.release/);
  writes.length = 0;
  assert.doesNotThrow(() => logCaughtError("cleanup.release", original, "error", {}, {
    error: () => { throw new Error("logger unavailable"); },
  }));
  assert.equal(writes.length, 1);
  t.mock.method(process.stderr, "write", () => { throw new Error("stderr unavailable"); });
  assert.doesNotThrow(() => logCaughtError("cleanup.release", original));
  assert.doesNotThrow(() => logCaughtError("cleanup.hostile", { get name() { throw original; } }));
  assert.doesNotThrow(() => logCaughtError("cleanup.level", original, () => { throw original; }));
  assert.doesNotThrow(() => logCaughtError("cleanup.context", original, "warn", () => { throw original; }));
});

test("catch diagnostics reuse an injected logger once and isolate its failure", t => {
  const entries: unknown[][] = [];
  t.mock.method(console, "warn", () => { assert.fail("injected logger should be reused"); });
  logCaughtError("channel.send", new Error("private"), "error", { sessionId: "session" }, {
    error: (...args: unknown[]) => { entries.push(args); },
  });
  assert.deepEqual(entries, [["channel.send", { sessionId: "session", error: { name: "Error" } }]]);
  const writes: string[] = [];
  t.mock.method(process.stderr, "write", (value: string | Uint8Array) => { writes.push(String(value)); return true; });
  assert.doesNotThrow(() => logCaughtError("channel.send", new Error("business"), "error", {}, {
    error: () => { throw new Error("logger unavailable"); },
  }));
  assert.equal(writes.length, 1);
});

test("catch fallback emits normalized errors without writing protocol stdout", t => {
  const writes: string[] = [];
  t.mock.method(process.stderr, "write", (value: string | Uint8Array) => { writes.push(String(value)); return true; });
  t.mock.method(process.stdout, "write", () => { assert.fail("protocol stdout was used"); });
  logCaughtError("observer.notify", { name: "Error", code: "secret with spaces", message: "private" }, "debug");
  assert.equal(writes.length, 1);
  assert.match(writes[0]!, /^\[pilotdeck:debug\] observer\.notify /);
  assert.equal(writes[0]!.includes("secret with spaces"), false);
  assert.equal(writes[0]!.includes("private"), false);
});

test("channel catch without an injected logger emits once and retains its false fallback", async t => {
  const writes: string[] = [];
  t.mock.method(process.stderr, "write", (value: string | Uint8Array) => { writes.push(String(value)); return true; });
  const channel = new HomeAssistantChannel();
  const transport = channel as unknown as { ws: { readyState: number; send(): void }; sendReply(target: string, text: string): Promise<boolean> };
  transport.ws = { readyState: 1, send() { throw new Error("Bearer private"); } };
  assert.equal(await transport.sendReply("conversation.chat", "input"), false);
  assert.equal(writes.length, 1);
  assert.match(writes[0]!, /HomeAssistantChannel.*sendJson/);
  assert.equal(writes.join("").includes("private"), false);
});

test("hook callback catch logs its original session and keeps its nonblocking outcome", async t => {
  const writes: string[] = [];
  t.mock.method(process.stderr, "write", (value: string | Uint8Array) => { writes.push(String(value)); return true; });
  const executor = new CallbackHookExecutor();
  executor.register("failing", () => { throw new Error("callback failure"); });
  const result = await executor.execute({
    hook: { type: "callback", name: "failing" },
    hookInput: { sessionId: "original-session", transcriptPath: "", cwd: ".", hookEventName: "SessionStart" },
  });
  assert.equal(result.outcome, "non_blocking_error");
  assert.equal(result.stderr, "callback failure");
  assert.equal(writes.length, 1);
  assert.match(writes[0]!, /^\[pilotdeck:warn\] hook\.callback\.execute /);
  assert.match(writes[0]!, /original-session/);
  assert.equal(writes[0]!.includes("callback failure"), false);
  await executor.dispose();
});

test("standalone FunASR catches log to stderr while stdout remains valid JSON RPC", () => {
  const result = spawnSync(process.execPath, ["src/extension/plugins/builtin/funasr/funasr-local-mcp.mjs"], {
    input: 'invalid-json\n{"jsonrpc":"2.0","id":"original-request","method":"initialize"}\n',
    encoding: "utf8",
  });
  assert.equal(result.status, 0);
  assert.match(result.stderr, /\[funasr:warn\] rpc.parse/);
  const frames = result.stdout.trim().split("\n").map(line => JSON.parse(line));
  assert.equal(frames.length, 1);
  assert.equal(frames[0].id, "original-request");
  assert.equal(frames[0].result.serverInfo.name, "pilotdeck-funasr-local");
});
