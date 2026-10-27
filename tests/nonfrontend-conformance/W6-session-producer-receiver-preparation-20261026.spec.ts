import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { MockAgent, getGlobalDispatcher, setGlobalDispatcher } from "undici";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { validateModuleAssemblyAssociation } from "../../src/cli/ModuleAssemblyAssociation.js";
import { createAgentProjectSessionStorage, type AgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { getPilotProjectChatDir } from "../../src/pilot/index.js";

function gate() { let release!: () => void; const promise = new Promise<void>(done => { release = done; }); return { promise, release }; }

for (const fails of [false, true]) test(`W6 original storage receiver retains producer identity during ${fails ? "failed" : "held"} Handle cleanup`, async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "receiver-"));
  await writeFile(join(root, "pilotdeck.yaml"), JSON.stringify({ schemaVersion: 1, agent: { model: "fixture/none" },
    router: { enabled: false, stats: { enabled: false } }, extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { fixture: { protocol: "openai", url: "http://127.0.0.1:1", apiKey: "fixture", models: { none: {} } } } } }));
  const dispatcher = getGlobalDispatcher(), refusing = new MockAgent(); refusing.disableNetConnect(); setGlobalDispatcher(refusing);
  let storage: AgentProjectSessionStorage | undefined;
  const local = createLocalGateway({ projectRoot: root, fallbackProjectRoot: root, pilotHome: root, builtinPlugins: [],
    env: { PILOT_HOME: root, PILOTDECK_TELEMETRY_DISABLED: "1" }, nativeSessionStorage: {
      getProjectChatDir: input => getPilotProjectChatDir(input.projectRoot, input.pilotHome),
      createSessionStorage(input) { storage = createAgentProjectSessionStorage(input); return storage; },
    } });
  const entered = gate(), release = gate();
  let closeCalls = 0;
  let handle: Awaited<ReturnType<typeof local.registry.createSession>> | undefined;
  try {
    await local.ready;
    handle = await local.registry.createSession({ sessionKey: "receiver", projectKey: root, channelKey: "test" });
    assert.ok(storage);
    const producer = storage.getModuleAssemblySnapshot!(), before = local.getModuleAssemblySnapshot();
    for (const binding of producer.bindings) assert.ok(before.bindings.some(item => item.value === binding.value && item.record === binding.record));
    const storageRecord = producer.bindings.find(binding => binding.value === storage)!.record;
    const owner = before.ownership!.find(relation => relation.member === storageRecord)!.owner;
    assert.equal(owner.moduleId, "ProjectSessionRuntimeBundle");
    assert.throws(() => validateModuleAssemblyAssociation({ ...before, ownership: [
      ...before.ownership!.filter(relation => relation.member !== owner), { owner: storageRecord, member: owner }] }), /Cyclic/);
    const close = storage.transcript.close.bind(storage.transcript);
    storage.transcript.close = async () => { closeCalls++; entered.release(); await release.promise; await close(); if (fails) throw new Error("original native close refused"); };
    const disposal = handle.dispose("receiver_test");
    const observed = disposal.then(() => ({ ok: true }), error => ({ error }));
    await entered.promise;
    const held = local.getModuleAssemblySnapshot();
    assert.ok(held.bindings.some(binding => binding.value === storage && binding.record === storageRecord));
    local.registry.invalidate(root);
    release.release();
    const result = await observed;
    if (fails) {
      assert.ok("error" in result); assert.equal(handle.state, "dispose_failed");
      assert.equal(handle.dispose("again"), disposal);
      await assert.rejects(disposal);
      assert.ok(local.getModuleAssemblySnapshot().bindings.some(binding => binding.value === storage && binding.record === storageRecord));
    } else {
      assert.ok("ok" in result); assert.equal(handle.state, "disposed");
      assert.ok(!local.getModuleAssemblySnapshot().bindings.some(binding => binding.value === storage));
      const replacement = await local.registry.createSession({ sessionKey: "receiver", projectKey: root, channelKey: "test" });
      assert.ok(local.getModuleAssemblySnapshot().bindings.some(binding => binding.value === storage));
      await replacement.dispose("replacement_complete");
    }
    const originalCloseCalls = closeCalls;
    assert.equal(originalCloseCalls, 2, "Original Session and storage each await the same writer close boundary");
    await handle.dispose("cached_cleanup").catch(() => {});
    assert.equal(closeCalls, originalCloseCalls);
    assert.ok(before.bindings.some(binding => binding.record === storageRecord));
    await writeFile(join(root, "observations.json"), JSON.stringify({ originalBindings: producer.bindings.map(binding => binding.record.instanceId),
      retainedExactRecordIdentity: true, held: true, failedCleanup: fails, closeCalls, networkRequests: 0,
      full13ObjectAcceptance: false, projectInvalidatedDuringCleanup: true }, null, 2));
  } finally {
    release.release();
    try { await handle?.dispose("receiver_finally"); } catch (error) { if (!fails) throw error; }
    try { await local.dispose(); } catch (error) { if (!fails) throw error; }
    setGlobalDispatcher(dispatcher); await refusing.close();
  }
});
