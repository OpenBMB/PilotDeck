import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { NsjailSessionExecutionProvider } from "../../src/sandbox/nsjail/NsjailProvider.js";
import { SessionExecutionProviderHost } from "../../src/sandbox/SessionExecutionProviderHost.js";
import { nextSessionExecutionBinding, sessionExecutionSandboxKey } from "../../src/sandbox/SessionExecutionStorage.js";

test("D-C02/C06 declared storage capabilities retain current-only fork semantics and delete only owned storage", async t => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "pd-D-storage-cap-")));
  const outside = await realpath(await mkdtemp(join(tmpdir(), "pd-D-storage-external-")));
  const provider = new NsjailSessionExecutionProvider({ sessionsRoot: root, rootfs: root });
  t.after(async () => { await provider.dispose(); await rm(root, { recursive: true, force: true }); await rm(outside, { recursive: true, force: true }); });
  assert.deepEqual(provider.getForkCapabilities(), { storage: "current", historicalFiles: false, executionState: false,
    copiedScopes: ["workspace", "home", "spill", "artifact"] });
  const binding = await nextSessionExecutionBinding(root, "D-delete", { network: "deny" });
  await mkdir(binding.storage.workspace, { recursive: true });
  await writeFile(join(binding.storage.workspace, "owned"), "one");
  await provider.deleteSessionStorage(binding.sessionKey);
  await assert.rejects(readFile(join(binding.storage.workspace, "owned")), { code: "ENOENT" });
  await provider.deleteSessionStorage(binding.sessionKey);
  await writeFile(join(outside, "keep"), "external");
  await symlink(outside, join(root, sessionExecutionSandboxKey("D-outside")));
  await assert.rejects(provider.deleteSessionStorage("D-outside"), { code: "session_conflict" });
  assert.equal(await readFile(join(outside, "keep"), "utf8"), "external");
  await assert.rejects(provider.deleteSessionStorage(""), { code: "session_conflict" });
});

test("D-C02 Host refuses unsupported fork/delete rather than claiming an empty successful effect", async () => {
  const host = new SessionExecutionProviderHost({ id: "D-no-storage", contractVersion: 1,
    probe: async () => ({ ready: true, providerId: "D-no-storage" }),
    createSession: async () => { throw Error("must not create"); }, dispose: async () => {} }, { network: "deny" });
  try {
    const source = await nextSessionExecutionBinding("/unused-D-storage", "source", { network: "deny" });
    const target = await nextSessionExecutionBinding("/unused-D-storage", "target", { network: "deny" });
    assert.equal(host.getForkCapabilities(source), undefined);
    await assert.rejects(host.forkSession({ source, target }), { code: "provider_unavailable" });
    await assert.rejects(host.deleteSessionStorage("source"), { code: "provider_unavailable" });
  } finally { await host.dispose(); }
});
