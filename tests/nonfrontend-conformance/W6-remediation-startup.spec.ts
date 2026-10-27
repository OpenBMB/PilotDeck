import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { FileRunRegistry } from "../../src/gateway/run/RunRegistry.js";
import type { RunRegistryPort } from "../../src/gateway/run/RunRegistry.js";

test("W4-U02 local Gateway disposal drains admitted startup recovery", async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "startup-"));
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let recovered = false;
  const registry: RunRegistryPort = {
    async accept() { throw new Error("No run admission expected"); },
    async append() { throw new Error("No run append expected"); },
    async get() { return undefined; }, async events() { return []; },
    async markOrphansInterrupted() { await gate; recovered = true; },
  };
  let local: ReturnType<typeof createLocalGateway> | undefined;
  let closing: Promise<void> | undefined;
  try {
    const pilotHome = join(root, "pilot-home");
    await mkdir(pilotHome);
    const config = "schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: false } }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-fixture\n      models: { test: {} }\n";
    await writeFile(join(root, "pilotdeck.yaml"), config);
    await writeFile(join(pilotHome, "pilotdeck.yaml"), config);
    local = createLocalGateway({ projectRoot: root, pilotHome, fallbackProjectRoot: root,
      runRegistry: registry, env: { ...process.env, PILOTDECK_TELEMETRY_DISABLED: "1" } });
    let closed = false;
    closing = local.dispose().then(() => { closed = true; });
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(closed, false);
    release();
    await closing;
    assert.equal(recovered, true);
    await local.dispose();
  } finally {
    release();
    await closing;
    await local?.dispose();
    await rm(root, { recursive: true, force: true });
  }
});

test("W4-U02 actual FileRunRegistry startup recovery is admitted to Gateway disposal drain", async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "startup-native-"));
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let recovered = false;
  const pilotHome = join(root, "pilot-home");
  await mkdir(pilotHome);
  const actual = new FileRunRegistry(join(pilotHome, "runs", "registry.json"));
  const registry: RunRegistryPort = {
    accept: actual.accept.bind(actual),
    append: actual.append.bind(actual),
    get: actual.get.bind(actual),
    events: actual.events.bind(actual),
    async markOrphansInterrupted() {
      await gate;
      await actual.markOrphansInterrupted();
      recovered = true;
    },
  };
  const config = "schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: false } }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-fixture\n      models: { test: {} }\n";
  await writeFile(join(root, "pilotdeck.yaml"), config);
  await writeFile(join(pilotHome, "pilotdeck.yaml"), config);
  let local: ReturnType<typeof createLocalGateway> | undefined;
  let closing: Promise<void> | undefined;
  try {
    local = createLocalGateway({ projectRoot: root, pilotHome, fallbackProjectRoot: root,
      runRegistry: registry, env: { ...process.env, PILOTDECK_TELEMETRY_DISABLED: "1" } });
    let closed = false;
    closing = local.dispose().then(() => { closed = true; });
    await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(closed, false);
    release();
    await closing;
    assert.equal(recovered, true);
  } finally {
    release();
    await closing;
    await local?.dispose();
    await rm(root, { recursive: true, force: true });
  }
});
