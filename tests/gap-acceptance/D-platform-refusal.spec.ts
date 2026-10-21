import assert from "node:assert/strict";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { NsjailSessionExecutionProvider } from "../../src/sandbox/nsjail/NsjailProvider.js";
import { nextSessionExecutionBinding } from "../../src/sandbox/SessionExecutionStorage.js";

test("S5 unsupported platform or absent delegation refuses limited session without native fallback", async () => {
  const root = await mkdtemp(join(tmpdir(), "pd-s5-refusal-"));
  const provider = new NsjailSessionExecutionProvider({ sessionsRoot: root, rootfs: root });
  try {
    const binding = await nextSessionExecutionBinding(root, "limited", { network: "deny", maxMemoryBytes: 1024 });
    const before = await readdir(binding.storage.workspace).catch((error: NodeJS.ErrnoException) => {
      assert.equal(error.code, "ENOENT"); return [];
    });
    const reason = process.platform === "linux" ? /delegated cgroupV2Root/ : /requires Linux/;
    await assert.rejects(provider.createSession(binding), error => {
      assert.match(String(error), reason);
      assert.equal((error as { code?: string }).code, "provider_unavailable");
      return true;
    });
    assert.deepEqual(await readdir(binding.storage.workspace).catch((error: NodeJS.ErrnoException) => {
      assert.equal(error.code, "ENOENT"); return [];
    }), before);
    if (process.platform !== "linux") {
      const readiness = await provider.probe();
      assert.equal(readiness.ready, false); assert.match(readiness.reason!, /requires Linux/);
    }
  } finally {
    await provider.dispose(); await rm(root, { recursive: true, force: true });
  }
});
