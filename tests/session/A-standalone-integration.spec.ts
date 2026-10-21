import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { ProjectSessionFactory } from "../../src/cli/ProjectSessionFactory.js";
import type { AgentLoopRuntimeFactory, AgentLoopRuntimeFactoryInput } from "../../src/agent/runtime/AgentLoopRuntimeFactory.js";
import { expandedLoopPlugins } from "../../src/agent/loop/plugins/config.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import type { SessionMetadataValue } from "../../src/session/transcript/TranscriptEntry.js";

async function fixture(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), "A-standalone-admission-"));
  const sessionId = "original-session";
  let storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
  t.after(async () => { await storage.dispose(); await rm(root, { recursive: true, force: true }); });
  const stop = new Error("validated original storage handed to dependency assembly");
  let admissions = 0;
  let releases = 0;
  function factory(admission: SessionMetadataValue["pilotDeckAdmission"] | SessionMetadataValue["staffDeckAdmission"]) {
    const owner = new ProjectSessionFactory({
      createStorage: () => storage,
      sessionAdmission: async () => { admissions++; return admission; },
      getSessionOverride: () => undefined,
      getSdkSessionConfig: () => undefined,
      shouldCollectFileArtifacts: () => false,
      now: () => new Date(),
    } as never);
    (owner as unknown as { prepare(): Promise<unknown> }).prepare = async () => ({
      runtime: { projectRoot: root },
      baseDependencies: { now: () => new Date() },
      resources: { release: async () => { releases++; } },
      extendDependencies: async () => { throw stop; },
    });
    return owner;
  }
  return { root, sessionId, get storage() { return storage; }, stop, factory,
    reopen() { storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId }); },
    counts: () => ({ admissions, releases }) };
}

for (const kind of ["pilotdeck", "staffdeck"] as const) {
  test(`integrated Factory persists fresh ${kind} admission in its original field after scope`, async t => {
    const f = await fixture(t);
    const admission = kind === "pilotdeck"
      ? { hostAdapter: "pilotdeck" as const, ownerId: "owner", projectKey: f.root, executionProfileId: "local" }
      : { tenantId: "tenant", agentId: "agent", pilotDeckUserId: "owner", projectKey: f.root,
        actorUserId: "actor", credentialId: "credential", staffDeckOrigin: "http://127.0.0.1" };
    await assert.rejects(f.factory(admission).createSession({ sessionKey: f.sessionId, channelKey: "test" }), error => error === f.stop);
    const entries = (await f.storage.persistence.load()).entries;
    assert.equal(entries.length, 2);
    assert.equal(entries[0]?.type, "session_metadata");
    assert.ok(entries[0]?.type === "session_metadata" && entries[0].metadata.sessionScope);
    assert.ok(entries[1]?.type === "session_metadata");
    assert.deepEqual(entries[1].metadata[kind === "pilotdeck" ? "pilotDeckAdmission" : "staffDeckAdmission"], admission);
    assert.equal(entries[1].metadata[kind === "pilotdeck" ? "staffDeckAdmission" : "pilotDeckAdmission"], undefined);
    assert.deepEqual(f.counts(), { admissions: 1, releases: 1 });
  });
}

for (const explicit of [false, true]) {
  test(`integrated Factory leaves existing original history untouched on ${explicit ? "explicit cold load" : "ordinary resume"}`, async t => {
    const f = await fixture(t);
    await f.storage.restore();
    await f.storage.transcript.recordSessionMetadata(f.sessionId, "original", {
      sessionScope: { version: 1, projectRoot: f.root, workspaceCwd: f.root }, title: "Original business metadata",
    });
    await f.storage.dispose();
    const before = await readFile(f.storage.transcriptPath, "utf8");
    f.reopen();
    const admission = { hostAdapter: "pilotdeck" as const, ownerId: "owner", projectKey: f.root, executionProfileId: "local" };
    await assert.rejects(f.factory(admission).createSession({ sessionKey: f.sessionId, channelKey: "test" },
      { requireExisting: explicit }), error => error === f.stop);
    assert.equal(await readFile(f.storage.transcriptPath, "utf8"), before);
    assert.deepEqual(f.counts(), { admissions: 0, releases: 1 });
  });
}

test("integrated Factory explicit missing load neither initializes scope nor requests host admission", async t => {
  const f = await fixture(t);
  const admission = { hostAdapter: "pilotdeck" as const, ownerId: "owner", projectKey: f.root, executionProfileId: "local" };
  await assert.rejects(f.factory(admission).createSession({ sessionKey: f.sessionId, channelKey: "test" },
    { requireExisting: true }), { code: "session_not_found" });
  await assert.rejects(readFile(f.storage.transcriptPath), { code: "ENOENT" });
  assert.deepEqual(f.counts(), { admissions: 0, releases: 1 });
});

for (const selected of ["explicit", "dependency"] as const) {
  test(`SOP-v4 Factory keeps ${selected} current runner and full module input while removing the legacy decorator`, () => {
    let received: AgentLoopRuntimeFactoryInput | undefined;
    const runner = { snapshotFileState: () => ({}) };
    const factory: AgentLoopRuntimeFactory = input => { received = input; return runner as never; };
    const owner = new ProjectSessionFactory({ agentLoopFactory: selected === "explicit" ? factory : undefined } as never);
    const select = (owner as unknown as { sessionLoopFactory(...input: unknown[]): AgentLoopRuntimeFactory }).sessionLoopFactory.bind(owner);
    const wrapped = select({ channelKey: "sop-v4" }, { baseDependencies: { agentLoopFactory: factory } });
    const input = { config: { cwd: "/project", staffDeckSop: { enabled: true } },
      sidecarModules: {}, seedState: { checkpoint: true }, pluginState: { version: 1 },
      sessionStorage: {}, contextRuntime: {}, sidecarTransportContext: {} } as unknown as AgentLoopRuntimeFactoryInput;
    assert.equal(wrapped(input), runner);
    assert.ok(received);
    assert.equal(received.config.staffDeckSop, undefined);
    assert.equal(received.config.stopOnStructuredOutput, true);
    assert.deepEqual(expandedLoopPlugins(received.config.agentLoop), [{ id: "pilotdeck.structured-output" }]);
    for (const field of ["sidecarModules", "seedState", "pluginState", "sessionStorage", "contextRuntime", "sidecarTransportContext"] as const) {
      assert.equal(received[field], input[field]);
    }
    assert.ok(input.config.staffDeckSop);
    for (const agentLoop of [
      { preset: "minimal" as const, plugins: [{ id: "custom.policy", options: { enabled: true } }] },
      { preset: "minimal" as const, plugins: [{ id: "pilotdeck.structured-output", options: { selected: true } }] },
      { preset: "legacy" as const },
    ]) {
      const original = structuredClone(agentLoop);
      wrapped({ ...input, config: { ...input.config, agentLoop } });
      assert.equal(expandedLoopPlugins(received.config.agentLoop).filter(plugin => plugin.id === "pilotdeck.structured-output").length, 1);
      assert.deepEqual(agentLoop, original);
      for (const plugin of agentLoop.plugins ?? []) {
        assert.deepEqual(expandedLoopPlugins(received.config.agentLoop).find(value => value.id === plugin.id), plugin);
      }
    }
  });
}
