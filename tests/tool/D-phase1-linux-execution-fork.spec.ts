import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { NsjailSessionExecutionProvider } from "../../src/sandbox/nsjail/NsjailProvider.js";
import { SessionExecutionProviderHost } from "../../src/sandbox/SessionExecutionProviderHost.js";
import { nextSessionExecutionBinding } from "../../src/sandbox/SessionExecutionStorage.js";
import type { SandboxPort } from "../../src/tool/execution-world/SandboxPort.js";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

test("real Host and nsjail execution fork commit, rollback and shutdown preserve source and drain target", {
  skip: process.platform !== "linux" || !process.env.PILOTDECK_NSJAIL_ROOTFS,
  timeout: 40_000,
}, async () => {
  const root = await mkdtemp(join(tmpdir(), "pd-D-linux-fork-"));
  const entered = deferred(), release = deferred();
  const trace: string[] = [];
  let armed = false;
  let sourceWorkspace = "";
  class ObservedProvider extends NsjailSessionExecutionProvider {
    override createSandboxPort(...args: Parameters<NsjailSessionExecutionProvider["createSandboxPort"]>): SandboxPort {
      const original = super.createSandboxPort(...args);
      return { ...original, async prepare(request) {
        if (armed && args[0]?.workspace === sourceWorkspace) {
          armed = false;
          trace.push("source-copy-prepare-entered");
          entered.resolve(); await release.promise;
        }
        return original.prepare(request);
      } };
    }
  }
  const provider = new ObservedProvider({ sessionsRoot: root,
    rootfs: process.env.PILOTDECK_NSJAIL_ROOTFS!, executable: process.env.PILOTDECK_NSJAIL_BIN });
  const host = new SessionExecutionProviderHost(provider, { network: "deny" });
  const keepAlive = setInterval(() => {}, 1000);
  let pending: Promise<unknown> | undefined;
  let closing: Promise<void> | undefined;
  try {
    const readiness = await provider.probe();
    assert.equal(readiness.ready, true, readiness.reason);
    const source = await nextSessionExecutionBinding(root, "source", { network: "deny" });
    sourceWorkspace = source.storage.workspace;
    const original = await host.createSession(source);
    await original.world.fs.writeText(join(source.storage.workspace, "file"), "source bytes");
    await original.world.contextStorage!.fileHistoryFs.writeFile(join(source.storage.artifact!, "artifact"), Buffer.from("artifact bytes"));
    const target = await nextSessionExecutionBinding(root, "target", { network: "deny" });
    const committed = await host.forkSession({ source, target });
    assert.equal(await readFile(join(target.storage.workspace, "file"), "utf8"), "source bytes");
    await assert.rejects(host.createSession(target), /active/);
    await assert.rejects(host.deleteSessionStorage(target.sessionKey), /active/);
    await Promise.all([committed.commit(), committed.commit(), committed.rollback()]);
    trace.push("committed");
    assert.equal(await readFile(join(target.storage.artifact!, "artifact"), "utf8"), "artifact bytes");
    const next = await nextSessionExecutionBinding(root, "target", { network: "deny" });
    assert.equal(next.generation, 2);
    const resumed = await host.createSession(next);
    assert.equal(await resumed.world.fs.readFile(join(next.storage.workspace, "file"), { encoding: "utf8" }), "source bytes");
    await resumed.dispose();
    const rollbackTarget = await nextSessionExecutionBinding(root, "rollback", { network: "deny" });
    const rolled = await host.forkSession({ source, target: rollbackTarget });
    await Promise.all([rolled.rollback(), rolled.rollback(), rolled.commit()]);
    await assert.rejects(readFile(join(rollbackTarget.storage.workspace, "file")), { code: "ENOENT" });
    trace.push("rolled-back");
    assert.equal(await original.world.fs.readFile(join(source.storage.workspace, "file"), { encoding: "utf8" }), "source bytes");
    const closingTarget = await nextSessionExecutionBinding(root, "closing", { network: "deny" });
    armed = true;
    pending = host.forkSession({ source, target: closingTarget }).then(value => ({ value }), error => ({ error }));
    await entered.promise;
    let closed = false;
    closing = host.dispose().then(() => { closed = true; trace.push("host-disposed"); });
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(closed, false);
    await assert.rejects(host.forkSession({ source, target: closingTarget }), /disposed/);
    release.resolve();
    const result = await pending as { value?: unknown; error?: unknown };
    assert.equal(result.value, undefined);
    assert.match(String(result.error), /closed|disposed/);
    await closing;
    assert.equal(closed, true);
    await assert.rejects(readFile(join(closingTarget.storage.workspace, "file")), { code: "ENOENT" });
    assert.equal(await readFile(join(source.storage.workspace, "file"), "utf8"), "source bytes");
    await assert.rejects(original.world.fs.writeText(join(source.storage.workspace, "late"), "late"), /closed/);
    const evidence = { status: "PASS", root, trace, cgroupConfigured: false, sourceUnchanged: true,
      committedTargetGeneration: next.generation, rollbackTargetRemoved: true, closingTargetRemoved: true,
      lateForkError: String(result.error), scope: "Actual Host/NsjailProvider/FS workers; source prepare return gate, no worldFactory, no model/Gateway/cgroup" };
    if (process.env.PILOTDECK_D_LINUX_ARTIFACT_DIR) {
      await writeFile(join(process.env.PILOTDECK_D_LINUX_ARTIFACT_DIR, "execution-fork.json"), JSON.stringify(evidence, null, 2));
    }
  } finally {
    release.resolve();
    try { await pending; await closing; await host.dispose(); }
    finally { clearInterval(keepAlive); await rm(root, { recursive: true, force: true }); }
  }
});
