import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FileSessionExecutionIdentityStore } from "../../src/sandbox/SessionExecutionIdentityStore.js";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { SessionExecutionManager } from "../../src/sandbox/SessionExecutionManager.js";
import type { SessionExecutionHandle, SessionExecutionProvider, TrustedSessionBinding } from "../../src/sandbox/SessionExecutionProvider.js";

test("fresh manager recovers persisted identity, fences live owners and requires revision authorization", async () => {
  const home = await mkdtemp(join(tmpdir(), "pd-execution-recovery-"));
  const bindings: TrustedSessionBinding[] = [];
  const recovered: string[] = [];
  const store = new FileSessionExecutionIdentityStore(home);
  let revision = "v1";
  const provider = (): SessionExecutionProvider => ({
    id: "fixture", contractVersion: 1,
    probe: async () => ({ ready: true, providerId: "fixture" }),
    async recoverSession(name) { recovered.push(name); },
    async createSession(binding) {
      bindings.push(binding);
      return { async dispose() {} } as SessionExecutionHandle;
    },
    async dispose() {},
  });
  const manager = () => new SessionExecutionManager({
    provider: provider(), storageRoot: "/remote/private", identityStore: store,
    resolveConfiguration: async () => ({ revision, isolation: { network: "deny" } }),
  });
  const first = manager();
  const input = { sessionKey: "test/session", projectRoot: "/project" };
  try {
    await first.acquire(input);
    await assert.rejects(manager().acquire(input), /live Gateway/);
    await first.dispose();
    const next = manager();
    await next.acquire(input);
    assert.equal(bindings[1].sandboxKey, bindings[0].sandboxKey);
    assert.equal(bindings[1].generation, 2);
    assert.deepEqual(bindings[1].storage, bindings[0].storage);
    assert.deepEqual(recovered, [bindings[0].instanceName]);
    await next.dispose();
    revision = "v2";
    const changed = manager();
    await assert.rejects(changed.acquire(input), /Unauthorized/);
    await changed.dispose();
    assert.equal(bindings.length, 2);
  } finally {
    await first.dispose();
    await rm(home, { recursive: true, force: true });
  }
});

for (const mode of ["crash-creating", "crash-active"]) {
  test(`independent processes recover ${mode} with the same storage and next generation`, async () => {
    const home = await mkdtemp(join(tmpdir(), "pd-process-recovery-"));
    const run = (mode: string) => new Promise<{ code: number | null; output: string }>((resolve, reject) => {
      const child = spawn(process.execPath, ["--import", "tsx",
        fileURLToPath(new URL("./fixtures/execution-identity-child.ts", import.meta.url)), home, mode],
      { env: { PATH: process.env.PATH }, stdio: ["ignore", "pipe", "pipe"] });
      let output = "", errors = "";
      child.stdout.on("data", data => { output += data; });
      child.stderr.on("data", data => { errors += data; });
      child.once("error", reject);
      child.once("close", code => code === 0 || code === 19 ? resolve({ code, output })
        : reject(new Error(errors)));
    });
    try {
      assert.equal((await run(mode)).code, 19);
      const store = new FileSessionExecutionIdentityStore(home);
      const lease = await store.acquire("process-session");
      const previous = (await lease.read())!;
      await lease.release();
      const next = JSON.parse((await run("normal")).output) as { binding: TrustedSessionBinding; recovered: string[] };
      assert.equal(next.binding.sandboxKey, previous.sandboxKey);
      assert.equal(next.binding.generation, previous.generation + 1);
      assert.deepEqual(next.recovered, [previous.instanceName]);
    } finally { await rm(home, { recursive: true, force: true }); }
  });
}

test("failed cleanup prevents creation and never selects a new storage identity", async () => {
  const home = await mkdtemp(join(tmpdir(), "pd-failed-recovery-"));
  const store = new FileSessionExecutionIdentityStore(home);
  const lease = await store.acquire("a");
  const identity = { sessionKey: "a", sandboxKey: "stable", generation: 1, revision: "1",
    providerId: "fixture", storageRoot: "/remote", projectRoot: "/project", instanceName: "pd-0123456789abcdef" };
  await lease.write(identity);
  await lease.release();
  let creates = 0;
  const manager = new SessionExecutionManager({
    identityStore: store, storageRoot: "/remote",
    resolveConfiguration: async () => ({ revision: "1", isolation: { network: "deny" } }),
    provider: {
      id: "fixture", contractVersion: 1, probe: async () => ({ ready: true, providerId: "fixture" }),
      async recoverSession() { throw new Error("deletion unconfirmed"); },
      async createSession() { creates++; throw new Error("unexpected creation"); },
      async dispose() {},
    },
  });
  try {
    await assert.rejects(manager.acquire({ sessionKey: "a", projectRoot: "/project" }), /deletion unconfirmed/);
    assert.equal(creates, 0);
    const lease = await store.acquire("a");
    assert.deepEqual(await lease.read(), identity);
    await lease.release();
  } finally { await manager.dispose(); await rm(home, { recursive: true, force: true }); }
});
