import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import type { RunRegistryPort } from "../../src/gateway/run/RunRegistry.js";

test("W4 local Gateway disposal does not wait for its startup registry recovery", async () => {
  const root = await mkdtemp(join(tmpdir(), "W4-registry-startup-"));
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let finishRecovery!: () => void;
  const recoveryFinished = new Promise<void>(resolve => { finishRecovery = resolve; });
  let entered = false;
  let recovered = false;
  const registry: RunRegistryPort = {
    async accept() { throw new Error("No run admission expected"); },
    async append() { throw new Error("No run append expected"); },
    async get() { return undefined; },
    async events() { return []; },
    async markOrphansInterrupted() { entered = true; await gate; recovered = true; finishRecovery(); },
  };
  let local: ReturnType<typeof createLocalGateway> | undefined;
  try {
    const pilotHome = join(root, "pilot-home");
    await mkdir(pilotHome, { recursive: true });
    const config = "schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: false } }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-fixture\n      models: { test: {} }\n";
    await writeFile(join(root, "pilotdeck.yaml"), config);
    await writeFile(join(pilotHome, "pilotdeck.yaml"), config);
    local = createLocalGateway({
      projectRoot: root, pilotHome, fallbackProjectRoot: root, runRegistry: registry,
      env: { ...process.env, PILOTDECK_TELEMETRY_DISABLED: "1" },
    });
    assert.equal(entered, true);
    await local.dispose();
    assert.equal(recovered, false, "Caller-owned startup recovery remains pending after local lifecycle release");
  } finally {
    release();
    if (entered) await recoveryFinished;
    await local?.dispose();
    await rm(root, { recursive: true, force: true });
  }
});
