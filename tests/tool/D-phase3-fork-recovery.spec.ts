import assert from "node:assert/strict";
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { NsjailSessionExecutionProvider } from "../../src/sandbox/nsjail/NsjailProvider.js";
import type { SessionExecutionHandle, TrustedSessionBinding } from "../../src/sandbox/SessionExecutionProvider.js";
import type { SessionExecutionForkCapabilities, SessionExecutionProvider } from "../../src/sandbox/SessionExecutionProvider.js";
import { SessionExecutionProviderHost } from "../../src/sandbox/SessionExecutionProviderHost.js";
import { SessionExecutionTracking } from "../../src/sandbox/SessionExecutionTracking.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import { createNodeExecutionWorldBundle } from "../../src/tool/execution-world/ExecutionWorldBundle.js";

function binding(root: string, sessionKey: string, generation: number): TrustedSessionBinding {
  const sandboxKey = Buffer.from(sessionKey).toString("base64url");
  const home = join(root, sandboxKey, "home");
  return { sessionKey, sandboxKey, generation, policy: { network: "deny" }, storage: {
    workspace: join(root, sandboxKey, "workspace"), home, temp: join(root, sandboxKey, "tmp"),
    spill: join(root, sandboxKey, "spill"), artifact: join(root, sandboxKey, "artifact"),
    control: join(root, sandboxKey, "control"), browserProfile: join(root, sandboxKey, "browser"),
  } };
}

// Only handle creation is adapted. Production copy selection and settlement run unchanged.
class RecoveryScopeProvider extends NsjailSessionExecutionProvider {
  readonly created: { sessionKey: string; sandboxKey: string; generation: number }[] = [];
  readonly disposedHandles: string[] = [];
  readonly worlds: SessionExecutionHandle["world"][] = [];
  subprocessEffects = 0;

  constructor(root: string) { super({ rootfs: root, sessionsRoot: root }); }

  async createNativeHandle(value: TrustedSessionBinding): Promise<SessionExecutionHandle> {
    this.created.push({ sessionKey: value.sessionKey, sandboxKey: value.sandboxKey, generation: value.generation });
    for (const directory of Object.values(value.storage)) await mkdir(directory, { recursive: true });
    const native = createNodeExecutionWorldBundle();
    const world = { ...native,
      subprocess: {
        execute: async () => { this.subprocessEffects++; throw new Error("fork must not replay a command"); },
        executeFile: async () => { this.subprocessEffects++; throw new Error("fork must not replay an executable"); },
      },
      contextStorage: {
        fileHistoryFs: await import("node:fs/promises"), fileHistoryRoot: value.storage.home,
        instructionStorage: {} as never, toolResultSpill: {} as never, spillRoot: value.storage.spill!,
      },
    };
    this.worlds.push(world);
    return { sandboxKey: value.sandboxKey, generation: value.generation, guestCwd: "/workspace", world,
      stop: async () => {}, dispose: async () => { await native.dispose(); this.disposedHandles.push(value.sessionKey); } };
  }
}

test("execution fork copies current bytes rather than a historical checkpoint and recreates no running effect", async t => {
  const root = await mkdtemp(join(tmpdir(), "pd-D-history-scope-"));
  const provider = new RecoveryScopeProvider(root);
  t.mock.method(provider as unknown as { createSessionHandle: RecoveryScopeProvider["createNativeHandle"] },
    "createSessionHandle", provider.createNativeHandle.bind(provider));
  t.after(async () => { await provider.dispose(); await rm(root, { recursive: true, force: true }); });
  const source = binding(root, "source", 7), target = binding(root, "target", 1);
  const expectedCapabilities = { storage: "current", historicalFiles: false, executionState: false,
    copiedScopes: ["workspace", "home", "spill", "artifact"] };
  assert.deepEqual(provider.getForkCapabilities(), expectedCapabilities);
  const modifiedProjection = provider.getForkCapabilities();
  (modifiedProjection.copiedScopes as string[]).length = 0;
  assert.deepEqual(provider.getForkCapabilities(), expectedCapabilities);
  const historical = Object.freeze({ entryId: "fixture-confirmed-entry-1", bytes: "historical workspace bytes" });
  for (const directory of Object.values(source.storage)) await mkdir(directory, { recursive: true });
  const sourceFile = join(source.storage.workspace, "file");
  await writeFile(sourceFile, historical.bytes);
  await writeFile(sourceFile, "current workspace bytes");
  await writeFile(join(source.storage.home, "state"), "current home bytes");
  await writeFile(join(source.storage.spill!, "result"), "current spill bytes");
  await writeFile(join(source.storage.artifact!, "artifact"), "current artifact bytes");
  await writeFile(join(source.storage.temp, "running-temp"), "temporary runtime data");
  await writeFile(join(source.storage.control!, "lease"), "old runtime lease fixture");
  await writeFile(join(source.storage.browserProfile!, "profile"), "old browser fixture");
  for (const name of ["control", "browser"]) {
    await mkdir(join(source.storage.home, ".pilotdeck", name), { recursive: true });
    await writeFile(join(source.storage.home, ".pilotdeck", name, "excluded"), "guest private data");
  }
  const before = await readFile(sourceFile);
  // The original API has no historical entry/checkpoint parameter.
  const transaction = await provider.forkSession({ source, target });
  await transaction.commit();
  assert.equal(await readFile(join(target.storage.workspace, "file"), "utf8"), "current workspace bytes");
  assert.notEqual(await readFile(join(target.storage.workspace, "file"), "utf8"), historical.bytes);
  assert.equal(await readFile(join(target.storage.home, "state"), "utf8"), "current home bytes");
  assert.equal(await readFile(join(target.storage.spill!, "result"), "utf8"), "current spill bytes");
  assert.equal(await readFile(join(target.storage.artifact!, "artifact"), "utf8"), "current artifact bytes");
  for (const path of [join(target.storage.temp, "running-temp"), join(target.storage.control!, "lease"),
    join(target.storage.browserProfile!, "profile"), join(target.storage.home, ".pilotdeck", "control", "excluded"),
    join(target.storage.home, ".pilotdeck", "browser", "excluded")]) await assert.rejects(access(path), { code: "ENOENT" });
  assert.deepEqual(await readFile(sourceFile), before);
  assert.equal(historical.bytes, "historical workspace bytes");
  assert.deepEqual(provider.created, [
    { sessionKey: "source", sandboxKey: source.sandboxKey, generation: 7 },
    { sessionKey: "target", sandboxKey: target.sandboxKey, generation: 1 },
  ]);
  assert.notEqual(provider.worlds[0], provider.worlds[1]);
  assert.deepEqual([...provider.disposedHandles].sort(), ["source", "target"]);
  assert.equal(provider.subprocessEffects, 0);
  await writeFile(join(target.storage.workspace, "file"), "independent target bytes");
  assert.deepEqual(await readFile(sourceFile), before);
  assert.equal(await readFile(join(source.storage.control!, "lease"), "utf8"), "old runtime lease fixture");
  if (process.env.PILOTDECK_D_PHASE3_ARTIFACT_DIR) {
    await mkdir(process.env.PILOTDECK_D_PHASE3_ARTIFACT_DIR, { recursive: true });
    await writeFile(join(process.env.PILOTDECK_D_PHASE3_ARTIFACT_DIR, "current-vs-history.json"), JSON.stringify({
      historicalFixture: historical, copiedWorkspaceBytes: "current workspace bytes",
      copiedScopes: ["workspace", "home", "spill", "artifact"],
      excludedFixtureFiles: ["tmp/running-temp", "control/lease", "browser/profile", "home/.pilotdeck/control/excluded", "home/.pilotdeck/browser/excluded"],
      historicalFilesRestored: false, executionStateRestored: false, subprocessEffects: provider.subprocessEffects,
      declaredCapabilities: provider.getForkCapabilities(),
      created: provider.created, disposed: provider.disposedHandles, sourceUnchanged: true, independentTargetWrite: true,
      scope: "Original Nsjail fork with native handle adapter; historical marker is a fixture, not A checkpoint or real Linux restore",
    }, null, 2));
  }
});

test("fork capability queries retain the known source owner across replacement and keep unknown sources unknown", async () => {
  const queried: { owner: string; source: TrustedSessionBinding | undefined }[] = [];
  const created: string[] = [];
  const oldCapabilities: SessionExecutionForkCapabilities = {
    storage: "current", historicalFiles: false, executionState: false, copiedScopes: ["workspace", "home"],
  };
  const newCapabilities: SessionExecutionForkCapabilities = {
    storage: "current", historicalFiles: false, executionState: false, copiedScopes: ["workspace"],
  };
  const makeProvider = (id: string, capabilities?: SessionExecutionForkCapabilities): SessionExecutionProvider => ({
    id, contractVersion: 1, probe: async () => ({ ready: true, providerId: id }),
    ...(capabilities ? { getForkCapabilities: (source?: TrustedSessionBinding) => {
      queried.push({ owner: id, source }); return capabilities;
    } } : {}),
    async createSession(source) {
      created.push(id);
      const world = createNodeExecutionWorldBundle();
      return { sandboxKey: source.sandboxKey, generation: source.generation, guestCwd: "/workspace",
        world, stop: async () => {}, dispose: () => world.dispose() };
    },
    async dispose() {},
  });
  const oldProvider = makeProvider("old", oldCapabilities);
  const newProvider = makeProvider("new", newCapabilities);
  const legacyProvider = makeProvider("legacy");
  const host = new SessionExecutionProviderHost(oldProvider, { network: "deny" });
  const store = new RuntimeEntityStore();
  const tracking = new SessionExecutionTracking(store, { projectId: "fork-capability-project" });
  const wrapped = tracking.wrap(host);
  const source = binding("/fixture", "old-source", 1);
  const missing = binding("/fixture", "never-acquired", 1);
  try {
    assert.equal(wrapped.getForkCapabilities!(), undefined);
    assert.equal(wrapped.getForkCapabilities!(source), undefined);
    assert.equal(queried.length, 0);
    const oldHandle = await wrapped.createSession(source);
    host.replace(newProvider, { network: "deny" });
    const before = store.query({ projectId: "fork-capability-project", sessionId: source.sessionKey });
    assert.equal(wrapped.getForkCapabilities!(source), oldCapabilities);
    assert.equal(queried[0]!.source, source, "Tracking and Host must pass the original trusted source");
    assert.equal(wrapped.getForkCapabilities!(missing), undefined);
    assert.equal(wrapped.getForkCapabilities!(), undefined);
    assert.deepEqual(store.query({ projectId: "fork-capability-project", sessionId: source.sessionKey }), before, "query cannot emit or create a handle");
    assert.deepEqual(created, ["old"]);
    await oldHandle.dispose();
    assert.equal(wrapped.getForkCapabilities!(source), oldCapabilities, "released storage retains its original owner");
    const next = binding("/fixture", "new-source", 1);
    const nextHandle = await wrapped.createSession(next);
    assert.equal(wrapped.getForkCapabilities!(next), newCapabilities);
    host.replace(legacyProvider, { network: "deny" });
    const legacySource = binding("/fixture", "legacy-source", 1);
    const legacy = await wrapped.createSession(legacySource);
    host.replace(newProvider, { network: "deny" });
    assert.equal(wrapped.getForkCapabilities!(legacySource), undefined, "known legacy owner must not fall back to new provider");
    assert.equal(tracking.wrap(legacyProvider).getForkCapabilities, undefined);
    assert.deepEqual(queried.map(query => query.owner), ["old", "old", "new"]);
    assert.deepEqual(created, ["old", "new", "legacy"]);
    await Promise.all([legacy.dispose(), nextHandle.dispose()]);
    if (process.env.PILOTDECK_D_PHASE3_ARTIFACT_DIR) {
      await mkdir(process.env.PILOTDECK_D_PHASE3_ARTIFACT_DIR, { recursive: true });
      await writeFile(join(process.env.PILOTDECK_D_PHASE3_ARTIFACT_DIR, "source-owner-capabilities.json"), JSON.stringify({
        queriedOwners: queried.map(query => query.owner), createdProviders: created,
        oldSourceAfterReplacement: oldCapabilities, newSource: newCapabilities,
        missingSource: "unknown", noSource: "unknown", legacyOwnerWithoutMethod: "unknown",
        sourceReferencePreserved: true, queryEmitsObservations: false, queryCreatesHandles: false,
        scope: "Real Host ownership and Tracking passthrough with controlled provider capabilities; no new registry or transaction change",
      }, null, 2));
    }
  } finally { await host.dispose(); }
});
