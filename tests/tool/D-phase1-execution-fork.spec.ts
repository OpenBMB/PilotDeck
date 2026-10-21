import assert from "node:assert/strict";
import { access, mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { SessionExecutionProviderHost } from "../../src/sandbox/SessionExecutionProviderHost.js";
import { NsjailSessionExecutionProvider } from "../../src/sandbox/nsjail/NsjailProvider.js";
import type { SessionExecutionHandle, SessionExecutionProvider, TrustedSessionBinding } from "../../src/sandbox/SessionExecutionProvider.js";
import { createNodeExecutionWorldBundle } from "../../src/tool/execution-world/ExecutionWorldBundle.js";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

function binding(root: string, sessionKey: string): TrustedSessionBinding {
  const sandboxKey = Buffer.from(sessionKey).toString("base64url");
  const home = join(root, sandboxKey, "home");
  return { sessionKey, sandboxKey, generation: 1, policy: { network: "deny" },
    storage: { workspace: join(root, sandboxKey, "workspace"), home, temp: join(root, sandboxKey, "tmp"),
      spill: join(root, sandboxKey, "spill"), artifact: join(root, sandboxKey, "artifact") } };
}

test("Host waits for a pending fork rollback before provider shutdown and rejects the late transaction", async () => {
  const entered = deferred(), release = deferred(), rollbackEntered = deferred(), rollbackRelease = deferred();
  const trace: string[] = [];
  const provider: SessionExecutionProvider = { id: "fixture", contractVersion: 1,
    probe: async () => ({ providerId: "fixture", ready: true }), createSession: async () => { throw new Error("must not create"); },
    async forkSession() { entered.resolve(); await release.promise; return {
      async commit() { trace.push("commit"); },
      async rollback() { trace.push("rollback-start"); rollbackEntered.resolve(); await rollbackRelease.promise; trace.push("rollback-end"); },
    }; }, async dispose() { trace.push("provider-disposed"); } };
  const host = new SessionExecutionProviderHost(provider, { network: "deny" });
  const first = host.forkSession({ source: binding("/tmp", "source"), target: binding("/tmp", "target") });
  const rejected = assert.rejects(first, error => error instanceof Error && "code" in error && error.code === "session_closed");
  await entered.promise;
  let closed = false;
  const closing = host.dispose().then(() => { closed = true; });
  try {
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(closed, false);
    assert.deepEqual(trace, []);
    release.resolve();
    await rollbackEntered.promise;
    assert.equal(closed, false);
    assert.deepEqual(trace, ["rollback-start"]);
    rollbackRelease.resolve();
    await Promise.all([closing, rejected]);
    assert.deepEqual(trace, ["rollback-start", "rollback-end", "provider-disposed"]);
  } finally {
    release.resolve(); rollbackRelease.resolve();
    await Promise.allSettled([closing, rejected]);
  }
});

test("Host reserves a fork target and settles commit or rollback once before disposing its provider", async () => {
  const trace: string[] = [];
  const finish = deferred(), entered = deferred();
  let commits = 0, rollbacks = 0;
  const provider: SessionExecutionProvider = { id: "fixture", contractVersion: 1,
    probe: async () => ({ providerId: "fixture", ready: true }), createSession: async () => { throw new Error("target must stay reserved"); },
    async forkSession() { return {
      async commit() { commits++; trace.push("commit-start"); entered.resolve(); await finish.promise; trace.push("commit-end"); },
      async rollback() { rollbacks++; trace.push("rollback"); },
    }; }, async deleteSessionStorage() { throw new Error("target must stay reserved"); },
    async dispose() { trace.push("provider-disposed"); } };
  const host = new SessionExecutionProviderHost(provider, { network: "deny" });
  const source = binding("/tmp", "source"), target = binding("/tmp", "target");
  const tx = await host.forkSession({ source, target });
  try {
    await assert.rejects(host.createSession(target), /active|conflict/);
    await assert.rejects(host.deleteSessionStorage(target.sessionKey), /active|conflict/);
    const committed = tx.commit();
    await entered.promise;
    const repeated = tx.commit(), conflict = tx.rollback();
    let closed = false;
    const closing = host.dispose().then(() => { closed = true; });
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(closed, false);
    finish.resolve();
    await Promise.all([committed, repeated, conflict, closing]);
    assert.deepEqual([commits, rollbacks], [1, 0]);
    assert.deepEqual(trace, ["commit-start", "commit-end", "provider-disposed"]);
  } finally { finish.resolve(); await host.dispose(); }
});

test("failed fork settlement preserves the original failure and keeps its target reserved", async () => {
  const failure = new Error("original fork cleanup failed");
  let commits = 0, rollbacks = 0;
  const provider: SessionExecutionProvider = { id: "fixture", contractVersion: 1,
    probe: async () => ({ providerId: "fixture", ready: true }), createSession: async () => { throw new Error("must stay reserved"); },
    async forkSession() { return { async commit() { commits++; throw failure; }, async rollback() { rollbacks++; } }; },
    async dispose() {} };
  const host = new SessionExecutionProviderHost(provider, { network: "deny" });
  const target = binding("/tmp", "target");
  const transaction = await host.forkSession({ source: binding("/tmp", "source"), target });
  await assert.rejects(transaction.commit(), error => error === failure);
  await assert.rejects(transaction.rollback(), error => error === failure);
  await assert.rejects(host.createSession(target), /active/);
  await assert.rejects(host.dispose(), error => error instanceof AggregateError
    && error.errors.some(nested => nested instanceof AggregateError && nested.errors.includes(failure)));
  assert.deepEqual([commits, rollbacks], [1, 0]);
});

// This subclass substitutes handle creation only. The fork algorithm and real
// filesystem copy/commit/rollback/delete paths remain the production methods.
class NativeForkProvider extends NsjailSessionExecutionProvider {
  readonly created: string[] = [];
  readonly disposedHandles: string[] = [];
  readonly readEntered = deferred();
  readonly readRelease = deferred();
  readonly disposeAttempts: string[] = [];
  readonly disposeEntered = deferred();
  readonly disposeRelease = deferred();
  readonly copiedFiles: string[] = [];
  copyFailure?: Error;
  cleanupFailure?: Error;
  holdDispose = false;
  holdRead = false;
  constructor(readonly root: string) { super({ rootfs: root, sessionsRoot: root }); }
  override async createSession(value: TrustedSessionBinding): Promise<SessionExecutionHandle> {
    this.created.push(value.sessionKey);
    for (const directory of Object.values(value.storage)) await mkdir(directory, { recursive: true });
    const nativeWorld = createNodeExecutionWorldBundle();
    const read = nativeWorld.fs.readFile.bind(nativeWorld.fs);
    nativeWorld.fs.readFile = async (...args) => {
      if (this.holdRead && value.sessionKey === "source") {
        this.readEntered.resolve(); await this.readRelease.promise;
      }
      return read(...args);
    };
    const native = await import("node:fs/promises");
    const world = { ...nativeWorld, contextStorage: {
      fileHistoryFs: { ...native, writeFile: async (...args: Parameters<typeof native.writeFile>) => {
        if (value.sessionKey === "target" && this.copyFailure && this.copiedFiles.length > 0) throw this.copyFailure;
        await native.writeFile(...args);
        if (value.sessionKey === "target") this.copiedFiles.push(String(args[0]));
      } } as never, fileHistoryRoot: value.storage.home,
      instructionStorage: {} as never, toolResultSpill: {} as never, spillRoot: value.storage.spill!,
    } };
    return { sandboxKey: value.sandboxKey, generation: value.generation, guestCwd: "/workspace" as const,
      world, stop: async () => {}, dispose: async () => {
        this.disposeAttempts.push(value.sessionKey);
        if (this.disposeAttempts.length === 2) this.disposeEntered.resolve();
        await world.dispose();
        if (this.holdDispose) await this.disposeRelease.promise;
        if (value.sessionKey === "target" && this.cleanupFailure) throw this.cleanupFailure;
        this.disposedHandles.push(value.sessionKey);
      } };
  }
}

async function fixture(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), "pd-D-fork-native-"));
  const provider = new NativeForkProvider(root);
  t.mock.method(provider as unknown as { createSessionHandle: NativeForkProvider["createSession"] },
    "createSessionHandle", provider.createSession.bind(provider));
  const source = binding(root, "source"), target = binding(root, "target");
  for (const directory of Object.values(source.storage)) await mkdir(directory, { recursive: true });
  await writeFile(join(source.storage.workspace, "file"), "source bytes");
  await writeFile(join(source.storage.artifact!, "artifact"), "artifact bytes");
  t.after(async () => { provider.readRelease.resolve(); provider.disposeRelease.resolve(); await provider.dispose(); await rm(root, { recursive: true, force: true }); });
  return { root, provider, source, target };
}

test("original Nsjail fork commits copied files or rolls them back with exactly one handle release", async t => {
  const { provider, source, target, root } = await fixture(t);
  const tx = await provider.forkSession({ source, target });
  assert.equal(await readFile(join(target.storage.workspace, "file"), "utf8"), "source bytes");
  await Promise.all([tx.commit(), tx.commit(), tx.rollback()]);
  assert.equal(await readFile(join(target.storage.artifact!, "artifact"), "utf8"), "artifact bytes");
  assert.deepEqual(provider.disposedHandles.sort(), ["source", "target"]);
  const rolled = binding(root, "rolled");
  const rollback = await provider.forkSession({ source, target: rolled });
  await Promise.all([rollback.rollback(), rollback.rollback(), rollback.commit()]);
  await assert.rejects(readFile(join(rolled.storage.workspace, "file")), { code: "ENOENT" });
  assert.equal(await readFile(join(source.storage.workspace, "file"), "utf8"), "source bytes");
  assert.equal(provider.disposedHandles.filter(key => key === "rolled").length, 1);
});

test("original Nsjail fork drains copying and rolls back a late transaction before provider dispose returns", async t => {
  const { provider, source, target } = await fixture(t);
  provider.holdRead = true;
  const pending = provider.forkSession({ source, target });
  const rejected = assert.rejects(pending, /closed|disposed/);
  await provider.readEntered.promise;
  let closed = false;
  const closing = provider.dispose().then(() => { closed = true; });
  try {
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(closed, false);
    provider.readRelease.resolve();
    await Promise.all([closing, rejected]);
    assert.deepEqual(provider.disposedHandles.sort(), ["source", "target"]);
    await assert.rejects(readFile(join(target.storage.workspace, "file")), { code: "ENOENT" });
    assert.equal(await readFile(join(source.storage.workspace, "file"), "utf8"), "source bytes");
  } finally { provider.readRelease.resolve(); await Promise.allSettled([pending, closing]); }
});

for (const cleanupFails of [false, true]) {
  test(`original Nsjail partial copy failure preserves bytes and ${cleanupFails ? "reports cleanup failure with occupied storage" : "removes target after both handles drain"}`, { timeout: 10000 }, async t => {
    const { root, provider, source, target } = await fixture(t);
    const original = new Error("injected second target write failure");
    const cleanup = new Error("injected target disposer failure");
    provider.copyFailure = original;
    provider.cleanupFailure = cleanupFails ? cleanup : undefined;
    provider.holdDispose = true;
    const sourceFiles = [join(source.storage.workspace, "file"), join(source.storage.artifact!, "artifact")];
    const before = await Promise.all(sourceFiles.map(path => readFile(path)));
    let settled = false, transactionReturned = false;
    const pending = provider.forkSession({ source, target }).then(
      () => { settled = true; transactionReturned = true; return undefined; },
      (error: unknown) => { settled = true; return error; },
    );
    try {
      await provider.disposeEntered.promise;
      assert.equal(settled, false);
      assert.equal(provider.copiedFiles.length, 1);
      assert.equal(provider.copiedFiles[0], join(target.storage.workspace, "file"));
      assert.equal(await readFile(provider.copiedFiles[0]!, "utf8"), "source bytes");
      assert.deepEqual([...provider.disposeAttempts].sort(), ["source", "target"]);
      assert.deepEqual(await Promise.all(sourceFiles.map(path => readFile(path))), before);
      await assert.rejects(provider.forkSession({ source, target: binding(root, "contender") }), /active/);
      assert.deepEqual(provider.created, ["source", "target"]);
      provider.disposeRelease.resolve();
      const error = await pending;
      assert.equal(transactionReturned, false);
      assert.deepEqual(await Promise.all(sourceFiles.map(path => readFile(path))), before);
      if (cleanupFails) {
        assert.ok(error instanceof AggregateError);
        assert.equal(error.message, "Fork and its cleanup failed");
        assert.equal(error.errors[0], original);
        const draining = error.errors[1];
        assert.ok(draining instanceof AggregateError);
        assert.equal(draining.message, "Fork handles failed to drain");
        assert.deepEqual(draining.errors, [cleanup]);
        assert.deepEqual(provider.disposedHandles, ["source"]);
        await access(join(root, target.sandboxKey));
        assert.equal(await readFile(provider.copiedFiles[0]!, "utf8"), "source bytes");
        // Creation failed: reservations are released, but surviving storage blocks admission.
        await assert.rejects(provider.forkSession({ source, target }), /storage already exists/);
        assert.deepEqual(provider.created, ["source", "target"]);
      } else {
        assert.equal(error, original);
        assert.deepEqual([...provider.disposedHandles].sort(), ["source", "target"]);
        await assert.rejects(access(join(root, target.sandboxKey)), { code: "ENOENT" });
      }
      assert.deepEqual([...provider.disposeAttempts].sort(), ["source", "target"]);
      await provider.dispose();
      assert.equal(provider.disposeAttempts.length, 2, "provider shutdown must not compensate or repeat cleanup");
      if (process.env.PILOTDECK_D_R1_R2_ARTIFACT_DIR) {
        await mkdir(process.env.PILOTDECK_D_R1_R2_ARTIFACT_DIR, { recursive: true });
        await writeFile(join(process.env.PILOTDECK_D_R1_R2_ARTIFACT_DIR, cleanupFails ? "R2-cleanup-failure.json" : "R2-copy-failure.json"), JSON.stringify({
          copiedFiles: provider.copiedFiles, sourceBytesUnchanged: true, transactionReturned,
          disposeAttempts: provider.disposeAttempts, disposedHandles: provider.disposedHandles,
          pendingCopyReservation: "contender rejected before drain", originalErrorIdentityPreserved: true,
          targetAfterDrain: cleanupFails ? "retained; subsequent fork rejected by existing storage" : "removed",
          cleanupError: cleanupFails ? "AggregateError(original, AggregateError(cleanup)); creation reservation released" : null,
          compensationRetries: 0,
          scope: "Original Nsjail fork/copy/cleanup with native handle adapter and real filesystem; no nsjail worker/Linux/cgroup certification",
        }, null, 2));
      }
    } finally {
      provider.disposeRelease.resolve();
      await pending;
    }
  });
}
