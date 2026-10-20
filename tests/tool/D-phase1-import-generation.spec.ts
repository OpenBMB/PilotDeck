import assert from "node:assert/strict";
import * as fs from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { SessionExecutionLease } from "../../src/sandbox/SessionExecutionLease.js";
import { SessionExecutionProviderHost } from "../../src/sandbox/SessionExecutionProviderHost.js";
import type { SessionExecutionProvider, TrustedSessionBinding } from "../../src/sandbox/SessionExecutionProvider.js";
import { createNsjailAttachmentDeliveryPort } from "../../src/sandbox/nsjail/NsjailAttachmentDeliveryPort.js";
import { fenceNsjailSessionPort } from "../../src/sandbox/nsjail/NsjailSessionPorts.js";
import { createExecutionWorldBundleWithOwner, createNodeExecutionWorldBundle } from "../../src/tool/execution-world/ExecutionWorldBundle.js";
import { createNodeFsPort } from "../../src/tool/execution-world/NodeFsPort.js";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

for (const outcome of ["copied", "write-failed"] as const) {
  test(`late attachment import ${outcome} drains before the same sandbox key admits a replacement`, { timeout: 10_000 }, async t => {
    const root = await fs.mkdtemp(join(tmpdir(), "pilotdeck-D-import-generation-"));
    const entered = deferred();
    const release = deferred();
    const failure = new Error("original import write failure");
    const imports = join(root, "imports");
    const events: string[] = [];
    const copies: string[] = [];
    let firstDisposals = 0;
    let secondCreates = 0;
    const originalProvider: SessionExecutionProvider = {
      id: "original-native-fixture", contractVersion: 1,
      async probe() { return { ready: true, providerId: this.id }; },
      async createSession(binding) {
        let stopped = false;
        const native = createNodeExecutionWorldBundle({ sandboxMode: "danger-full-access" });
        const delivery = createNsjailAttachmentDeliveryPort({
          ...createNodeFsPort(),
          fileHistoryFs: {
            ...fs,
            async mkdir(path, options) {
              await fs.mkdir(path, options);
              entered.resolve();
              await release.promise;
            },
            async writeFile(path, bytes) {
              if (outcome === "write-failed") throw failure;
              await fs.writeFile(path, bytes);
              copies.push(path);
              events.push("old-copy-complete");
            },
          },
        }, join(root, "exports"), imports);
        const world = createExecutionWorldBundleWithOwner({
          ...native,
          attachmentDelivery: fenceNsjailSessionPort(delivery, () => {
            if (stopped) throw new Error("Original generation is closed");
          }),
        }, () => native.dispose());
        let disposal: Promise<void> | undefined;
        return {
          sandboxKey: binding.sandboxKey, generation: binding.generation, guestCwd: "/workspace", world,
          async stop() { stopped = true; await world.dispose(); },
          dispose() {
            stopped = true;
            return disposal ??= world.dispose().then(() => { firstDisposals++; events.push("old-disposed"); });
          },
        };
      },
      async dispose() {},
    };
    const replacementProvider: SessionExecutionProvider = {
      id: "replacement-native-fixture", contractVersion: 1,
      async probe() { return { ready: true, providerId: this.id }; },
      async createSession(binding) {
        secondCreates++;
        events.push("new-created");
        const native = createNodeExecutionWorldBundle({ sandboxMode: "danger-full-access" });
        const world = createExecutionWorldBundleWithOwner({
          ...native,
          attachmentDelivery: createNsjailAttachmentDeliveryPort({ ...createNodeFsPort(), fileHistoryFs: fs }, join(root, "exports"), imports),
        }, () => native.dispose());
        return {
          sandboxKey: binding.sandboxKey, generation: binding.generation, guestCwd: "/workspace", world,
          async stop() { await world.dispose(); }, async dispose() { await world.dispose(); },
        };
      },
      async dispose() {},
    };
    const host = new SessionExecutionProviderHost(originalProvider, { network: "deny" });
    t.after(async () => {
      release.resolve();
      await host.dispose();
      await fs.rm(root, { recursive: true, force: true });
    });
    const binding: TrustedSessionBinding = {
      sessionKey: "session", sandboxKey: "c2Vzc2lvbg", generation: 1,
      storage: { workspace: join(root, "workspace"), home: join(root, "home"), temp: join(root, "tmp") },
      policy: { network: "deny" },
    };
    const oldLease = new SessionExecutionLease(host, binding);
    const oldHandle = await oldLease.acquire();
    const oldImport = oldHandle.world.attachmentDelivery.importBytes!;
    const original = oldImport("shared.txt", Buffer.from("old generation"));
    const rejected = assert.rejects(original, error => outcome === "write-failed" ? error === failure : /closed/.test(String(error)));
    await entered.promise;
    host.replace(replacementProvider, { network: "deny" });
    let released = false;
    const closing = oldLease.release().then(() => { released = true; });
    await Promise.resolve();
    assert.equal(released, false);
    assert.equal(firstDisposals, 0);
    await assert.rejects(host.createSession({ ...binding, generation: 2 }), error =>
      error instanceof Error && "code" in error && error.code === "session_conflict");
    assert.equal(secondCreates, 0);
    await assert.rejects(oldImport("late.txt", Buffer.from("late")), /closed/);
    assert.equal(copies.length, 0);
    release.resolve();
    await Promise.all([closing, rejected]);
    assert.equal(firstDisposals, 1);
    assert.equal(copies.length, outcome === "copied" ? 1 : 0);
    if (outcome === "copied") {
      assert.equal(await fs.readFile(copies[0]!, "utf8"), "old generation");
      assert.ok(events.indexOf("old-copy-complete") < events.indexOf("old-disposed"));
    }
    const newLease = new SessionExecutionLease(host, { ...binding, generation: 2 });
    const replacement = await newLease.acquire();
    assert.equal(replacement.generation, 2);
    assert.equal(secondCreates, 1);
    assert.ok(events.indexOf("old-disposed") < events.indexOf("new-created"));
    const imported = await replacement.world.attachmentDelivery.importBytes!("shared.txt", Buffer.from("new generation"));
    assert.equal(await fs.readFile(imported.path, "utf8"), "new generation");
    if (outcome === "copied") assert.notEqual(imported.path, copies[0]);
    const before = await fs.readdir(imports, { recursive: true });
    await assert.rejects(oldImport("shared.txt", Buffer.from("stale overwrite")), /closed/);
    assert.deepEqual(await fs.readdir(imports, { recursive: true }), before);
    assert.equal(await fs.readFile(imported.path, "utf8"), "new generation");
    await Promise.all([newLease.release(), oldLease.release()]);
    assert.equal(firstDisposals, 1);
  });
}
