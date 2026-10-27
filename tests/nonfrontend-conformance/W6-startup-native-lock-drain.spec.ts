import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { join } from "node:path";
import test from "node:test";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { FileRunRegistry } from "../../src/gateway/run/RunRegistry.js";

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

test("W4-U02 native registry initialize and recovery lock handles drain before root removal", async () => {
  const root = await fs.mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "startup-native-lock-"));
  const pilotHome = join(root, "pilot-home");
  const registryPath = join(pilotHome, "runs", "registry.json");
  const lockPath = registryPath + ".lock";
  const native = { mkdir: fs.mkdir, open: fs.open, unlink: fs.unlink, rm: fs.rm };
  await fs.mkdir(join(pilotHome, "runs"), { recursive: true });
  const config = "schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: false } }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-fixture\n      models: { test: {} }\n";
  await fs.writeFile(join(root, "pilotdeck.yaml"), config);
  await fs.writeFile(join(pilotHome, "pilotdeck.yaml"), config);
  await fs.writeFile(registryPath, JSON.stringify({ schemaVersion: 1, records: [{
    sessionKey: "native-lock-session", runId: "native-lock-run", state: "accepted",
    revision: 1, lastSeq: 0, requestMaterial: "local-fixture", acceptedAt: "2026-10-24T00:00:00Z",
    updatedAt: "2026-10-24T00:00:00Z",
  }], events: {} }));

  const entered = [gate(), gate()];
  const releases = [gate(), gate()];
  const recoveryDone = gate();
  const trace: { order: number; event: string; pendingRecovery: boolean }[] = [];
  let pendingRecovery = false;
  let lockCount = 0;
  let local: ReturnType<typeof createLocalGateway> | undefined;
  let closing: Promise<void> | undefined;
  const record = (event: string) => trace.push({ order: trace.length + 1, event, pendingRecovery });
  const originalRecovery = FileRunRegistry.prototype.markOrphansInterrupted;
  FileRunRegistry.prototype.markOrphansInterrupted = async function () {
    pendingRecovery = true;
    record("registry.recovery.enter");
    try { await originalRecovery.call(this); }
    finally {
      pendingRecovery = false;
      record("registry.recovery.settled");
      recoveryDone.resolve();
    }
  };
  fs.mkdir = (async (...args: Parameters<typeof fs.mkdir>) => {
    if (args[0] === join(pilotHome, "runs")) record("fs.mkdir.runs");
    return native.mkdir(...args);
  }) as typeof fs.mkdir;
  fs.open = async (...args: Parameters<typeof fs.open>) => {
    const handle = await native.open(...args);
    if (args[0] === lockPath && args[1] === "wx") {
      const index = lockCount++;
      record(`fs.open.lock.${index + 1}.native-acquired`);
      if (index < releases.length) {
        entered[index].resolve();
        await releases[index].promise;
      }
    }
    return handle;
  };
  fs.unlink = async (...args: Parameters<typeof fs.unlink>) => {
    await native.unlink(...args);
    if (args[0] === lockPath) record("fs.unlink.lock");
  };
  fs.rm = async (...args: Parameters<typeof fs.rm>) => {
    if (args[0] === root) record("fs.rm.root.enter");
    await native.rm(...args);
    if (args[0] === root) record("fs.rm.root.resolve");
  };
  syncBuiltinESMExports();

  try {
    // Default production assembly constructs FileRunRegistry; no injected registry Port.
    local = createLocalGateway({ projectRoot: root, pilotHome, fallbackProjectRoot: root,
      env: { ...process.env, PILOTDECK_TELEMETRY_DISABLED: "1" } });
    await entered[0].promise;
    assert.ok((await fs.stat(lockPath)).isFile());
    let disposed = false;
    closing = Promise.resolve(local.dispose()).then(() => { disposed = true; record("gateway.dispose.resolve"); });
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(disposed, false, "disposal must wait while initialize holds a native lock handle");
    assert.equal(pendingRecovery, true);
    releases[0].resolve();

    await entered[1].promise;
    assert.ok((await fs.stat(lockPath)).isFile());
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(disposed, false, "disposal must wait while orphan recovery holds its native lock handle");
    assert.equal(pendingRecovery, true);
    releases[1].resolve();
    await closing;
    assert.equal(lockCount, 2);
    assert.equal(pendingRecovery, false);
    const snapshot = JSON.parse(await fs.readFile(registryPath, "utf8"));
    assert.equal(snapshot.records[0].state, "interrupted");
    assert.equal(snapshot.records[0].revision, 2);
    await assert.rejects(fs.stat(lockPath), { code: "ENOENT" });
    await fs.rm(root, { recursive: true, force: true, maxRetries: 0 });
    await new Promise<void>(resolve => setImmediate(resolve));
    await assert.rejects(fs.stat(root), { code: "ENOENT" });
    const recovery = trace.find(entry => entry.event === "registry.recovery.settled")!;
    const disposal = trace.find(entry => entry.event === "gateway.dispose.resolve")!;
    const removal = trace.find(entry => entry.event === "fs.rm.root.enter")!;
    assert.ok(recovery.order < disposal.order && disposal.order < removal.order);
    assert.equal(removal.pendingRecovery, false);
    assert.equal(trace.filter(entry => entry.event === "fs.unlink.lock").length, 2);
  } finally {
    for (const release of releases) release.resolve();
    try {
      await closing;
      await local?.dispose();
      if (local) await recoveryDone.promise;
    } finally {
      Object.assign(fs, native);
      FileRunRegistry.prototype.markOrphansInterrupted = originalRecovery;
      syncBuiltinESMExports();
      await native.rm(root, { recursive: true, force: true });
      for (const entry of trace) console.log(`W6_NATIVE_LOCK_DRAIN ${JSON.stringify(entry)}`);
    }
  }
});
