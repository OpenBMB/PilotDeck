import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { NsjailSessionExecutionProvider } from "../../src/sandbox/nsjail/NsjailProvider.js";
import { nextSessionExecutionBinding } from "../../src/sandbox/SessionExecutionStorage.js";
import type { SandboxPort } from "../../src/tool/execution-world/SandboxPort.js";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

test("real nsjail late import drains before replacement and old references cannot write its generation", {
  skip: process.platform !== "linux" || !process.env.PILOTDECK_NSJAIL_ROOTFS,
  timeout: 30_000,
}, async () => {
  const root = await mkdtemp(join(tmpdir(), "pd-D-linux-import-"));
  const entered = deferred();
  const release = deferred();
  const trace: string[] = [];
  let armed = false;
  let preparedCalls = 0;
  class ObservedProvider extends NsjailSessionExecutionProvider {
    override createSandboxPort(...args: Parameters<NsjailSessionExecutionProvider["createSandboxPort"]>): SandboxPort {
      const original = super.createSandboxPort(...args);
      return {
        ...original,
        async prepare(request) {
          if (armed && ++preparedCalls === 2) {
            trace.push("old-write-prepare-entered");
            entered.resolve();
            await release.promise;
          }
          return original.prepare(request);
        },
      };
    }
  }
  const provider = new ObservedProvider({ sessionsRoot: root,
    rootfs: process.env.PILOTDECK_NSJAIL_ROOTFS!, executable: process.env.PILOTDECK_NSJAIL_BIN });
  const keepAlive = setInterval(() => {}, 1_000);
  let closing: Promise<void> | undefined;
  let originalResult: Promise<unknown> | undefined;
  try {
    const readiness = await provider.probe();
    assert.equal(readiness.ready, true, readiness.reason);
    const binding = await nextSessionExecutionBinding(root, "a", { network: "deny" });
    const old = await provider.createSession(binding);
    const oldImport = old.world.attachmentDelivery.importBytes!;
    armed = true;
    originalResult = oldImport("same.txt", Buffer.from("old bytes")).then(
      value => ({ value }), error => ({ error }),
    );
    await entered.promise;
    const imports = join(binding.storage.artifact!, "imports");
    const directories = await readdir(imports);
    assert.equal(directories.length, 1, "original FS worker completed mkdir before the gate");
    const oldDirectory = join(imports, directories[0]!);
    assert.deepEqual(await readdir(oldDirectory), []);
    let disposed = false;
    closing = old.dispose().then(() => { disposed = true; trace.push("old-disposed"); });
    await Promise.resolve();
    assert.equal(disposed, false);
    const next = await nextSessionExecutionBinding(root, "a", { network: "deny" });
    assert.equal(next.generation, 2);
    await assert.rejects(provider.createSession(next), error => error instanceof Error
      && "code" in error && error.code === "session_conflict");
    await assert.rejects(oldImport("late.txt", Buffer.from("late")), /closed/);
    assert.equal(disposed, false);
    release.resolve();
    const result = await originalResult as { error?: unknown; value?: unknown };
    assert.equal(result.value, undefined);
    assert.match(String(result.error), /closed|abort/i);
    await closing;
    assert.equal(disposed, true);
    assert.deepEqual(await readdir(oldDirectory), [], "cancelled write did not reach the worker");
    armed = false;
    const replacement = await provider.createSession(next);
    trace.push("new-created");
    assert.ok(trace.indexOf("old-disposed") < trace.indexOf("new-created"));
    const imported = await replacement.world.attachmentDelivery.importBytes!("same.txt", Buffer.from("new bytes"));
    assert.notEqual(imported.path, join(oldDirectory, "same.txt"));
    assert.equal(await replacement.world.fs.readFile(imported.path, { encoding: "utf8" }), "new bytes");
    assert.equal(await readFile(imported.path, "utf8"), "new bytes");
    const exported = await replacement.world.attachmentDelivery.prepareFile!(imported.path);
    assert.equal(await readFile(exported.path, "utf8"), "new bytes");
    await assert.rejects(oldImport("same.txt", Buffer.from("stale bytes")), /closed/);
    await assert.rejects(old.world.fs.writeText(imported.path, "stale bytes", { allowOverwrite: true }), /closed/);
    await assert.rejects(old.world.contextStorage!.fileHistoryFs.writeFile(imported.path, Buffer.from("stale bytes")), /closed/);
    assert.equal(await readFile(imported.path, "utf8"), "new bytes");
    await Promise.all([replacement.dispose(), old.dispose()]);
    const evidence = { status: "PASS", root, oldGeneration: old.generation, replacementGeneration: replacement.generation,
      preparedCalls, trace, originalResult: String(result.error), oldDirectoryEntries: await readdir(oldDirectory),
      imported, exported, content: await readFile(imported.path, "utf8"), cgroupConfigured: false,
      scope: "Real provider/FS worker/nsjail; prepare gate only, no worldFactory or FS substitution; no Gateway/model/sidecar" };
    if (process.env.PILOTDECK_D_LINUX_ARTIFACT_DIR) {
      await writeFile(join(process.env.PILOTDECK_D_LINUX_ARTIFACT_DIR, "import-drain.json"), JSON.stringify(evidence, null, 2));
    }
  } finally {
    release.resolve();
    try {
      await originalResult;
      await closing;
      await provider.dispose();
    } finally {
      clearInterval(keepAlive);
      await rm(root, { recursive: true, force: true });
    }
  }
});
