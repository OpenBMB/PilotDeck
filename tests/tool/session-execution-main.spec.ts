import assert from "node:assert/strict";
import test from "node:test";
import { SessionExecutionManager } from "../../src/sandbox/SessionExecutionManager.js";
import { createSessionExecutionTools } from "../../src/sandbox/SessionExecutionTools.js";
import type { SessionExecutionHandle, SessionExecutionProvider, TrustedSessionBinding } from "../../src/sandbox/SessionExecutionProvider.js";
import { createBuiltinRegistry } from "../../src/tool/registry/createBuiltinRegistry.js";

function fixture() {
  const bindings: TrustedSessionBinding[] = [];
  let release!: () => void;
  const deletion = new Promise<void>(resolve => { release = resolve; });
  const handle = {
    world: { fs: {}, subprocess: {}, executionWorkspace: {}, executionTransport: {}, codeRuntime: {} },
    dispose: () => deletion,
  } as unknown as SessionExecutionHandle;
  const provider: SessionExecutionProvider = {
    id: "fixture", contractVersion: 1,
    probe: async () => ({ ready: true, providerId: "fixture" }),
    createSession: async (binding: TrustedSessionBinding) => { bindings.push(binding); return handle; },
    dispose: async () => {},
  };
  return { bindings, handle, provider, release };
}

test("main tool composition applies allow/deny to aliases and excludes host execution paths", () => {
  const f = fixture();
  const tools = createSessionExecutionTools(createBuiltinRegistry(), {
    ...f.handle, toolPolicy: { allow: ["Read", "write_file", "bash", "web_fetch", "execute_code"], deny: ["Bash"] },
  });
  assert.equal(tools.has("read_file"), true);
  assert.equal(tools.has("Read"), true);
  assert.equal(tools.has("write_file"), true);
  assert.equal(tools.has("execute_code"), true);
  assert.equal(tools.has("bash"), false);
  assert.equal(tools.has("web_fetch"), false);
  assert.equal(tools.has("agent"), false);
  assert.equal(tools.has("edit_file"), false);
});

test("session generations wait for confirmed deletion and reuse private storage", async () => {
  const f = fixture();
  let revision = "v1";
  const manager = new SessionExecutionManager({ provider: f.provider, storageRoot: "/remote/private",
    resolveConfiguration: async () => ({ revision, isolation: { network: "deny" }, filesystem: { readOnly: [], readWrite: [] } }) });
  const input = { sessionKey: "a", projectRoot: "/project" };
  await manager.acquire(input);
  await assert.rejects(manager.acquire(input), /already leased/);
  const closing = manager.release("a");
  let acquired = false;
  const next = manager.acquire(input).then(() => { acquired = true; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(acquired, false);
  f.release();
  await closing;
  await next;
  assert.deepEqual(f.bindings[0].storage, f.bindings[1].storage);
  assert.equal(f.bindings[1].generation, 2);
  await manager.release("a");
  revision = "v2";
  await assert.rejects(manager.acquire(input), /Unauthorized/);
  await manager.dispose();
  await assert.rejects(manager.acquire(input), /closed/);
});

test("provider readiness failure does not create a host fallback", async () => {
  const f = fixture();
  f.provider.probe = async () => ({ ready: false, providerId: "fixture" });
  const manager = new SessionExecutionManager({ provider: f.provider, storageRoot: "/remote",
    resolveConfiguration: async () => ({ revision: "1", isolation: { network: "deny" } }) });
  await assert.rejects(manager.acquire({ sessionKey: "a", projectRoot: "/project" }), /unavailable/);
  assert.equal(f.bindings.length, 0);
  await manager.dispose();
});
