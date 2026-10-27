import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import * as native from "../../src/gateway/storage/NativeSessionStorageAdapter.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { getPilotProjectChatDir } from "../../src/pilot/index.js";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { forkWebSession } from "../../src/web/server/forkSession.js";

function gate() { let release!: () => void; const promise = new Promise<void>(done => { release = done; }); return { promise, release }; }
const tick = () => new Promise<void>(done => setImmediate(done));
const input = { projectRoot: resolve("project"), pilotHome: resolve("pilot-home"), sessionId: "original" };
const chatDir = getPilotProjectChatDir(input.projectRoot, input.pilotHome);
function storage(value = input) { return createAgentProjectSessionStorage({ ...value, storageProvider: { create: () => ({
  persistence: { load: async () => ({ entries: [], diagnostics: [] }), append: async () => {}, flush: async () => {} },
  projectionCheckpointStore: { load: async () => undefined, save: async () => {} },
}) } }); }
const createAsync = (...args: any[]) => { assert.equal(typeof (native as any).createGatewayNativeSessionStorageAsync, "function"); return (native as any).createGatewayNativeSessionStorageAsync(...args); };

for (const cleanupFailure of [null, new Error("original cleanup"), false, undefined]) test(`Native async validation awaits original cleanup ${String(cleanupFailure)}`, async () => {
  const selected = storage(); const entered = gate(); const release = gate(); let calls = 0; let settled = false;
  const invalid = { ...selected, chatDir: "relative", async dispose() { assert.equal(this, invalid); calls++; entered.release(); await release.promise; if (cleanupFailure !== null) throw cleanupFailure; } };
  let pending: Promise<any> | undefined;
  try {
    pending = createAsync(input, { getProjectChatDir: () => chatDir, createSessionStorage: () => invalid }).then((value: any) => ({ value }), (error: any) => ({ error }));
    void pending!.then(() => { settled = true; }); await entered.promise; await tick(); assert.equal(settled, false); assert.equal(calls, 1);
    release.release(); const result = await pending!;
    if (cleanupFailure === null) assert.match(String(result.error), /non-absolute chatDir/);
    else { assert.ok(result.error instanceof AggregateError); assert.match(String(result.error.errors[0]), /non-absolute chatDir/); assert.equal(result.error.errors[1], cleanupFailure); }
  } finally { release.release(); await pending; await selected.dispose(); }
});

test("Native async success keeps exact original identity, layout and frozen copied context", async () => {
  const selected = storage(); let acquired = 0;
  try {
    const result = await createAsync(input, { getProjectChatDir(value: any) { assert.equal(Object.isFrozen(value), true); return chatDir; }, createSessionStorage(value: any) { acquired++; assert.equal(Object.isFrozen(value), true); assert.notEqual(value, input); return selected; } });
    assert.equal(result, selected); assert.equal(acquired, 1); assert.equal(Object.isFrozen(input), false);
  } finally { await selected.dispose(); }
});

test("Native async pre-acquisition errors preserve original identity without acquiring", async () => {
  let acquired = 0; const original = new Error("original creation");
  await assert.rejects(createAsync(input, { getProjectChatDir: () => "relative", createSessionStorage() { acquired++; } }), /non-absolute project chatDir/); assert.equal(acquired, 0);
  await assert.rejects(createAsync(input, { getProjectChatDir: () => chatDir, createSessionStorage() { throw original; } }), error => error === original);
});

for (const operation of ["prepare", "recovered", "archive", "history", "status", "memory", "public-model", "acp-load", "a2a-read", "a2a-write"]) test(`Native actual host ${operation} waits invalid acquisition rollback before settling`, async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "native-async-host-"));
  await writeFile(join(root, "pilotdeck.yaml"), "schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: fixture\n      models:\n        test: {}\nextension:\n  builtinPluginsEnabled:\n    funasr: false\n");
  const entered = gate(); const release = gate(); let acquired = 0; let disposed = 0;
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, nativeSessionStorage: {
    getProjectChatDir: value => getPilotProjectChatDir(value.projectRoot, value.pilotHome),
    createSessionStorage(value) { acquired++; const selected = storage(value); return { ...selected, chatDir: "relative", async dispose() { disposed++; entered.release(); await release.promise; await selected.dispose(); } }; },
  } });
  let pending: Promise<any> | undefined;
  try {
    const run = async () => {
      if (operation === "prepare") return local.registry.createSession({ sessionKey: "original", projectKey: root, channelKey: "test" });
      if (operation === "recovered") return local.registry.listRecoveredUserDialogsForSdk(root, "original");
      if (operation === "archive") return local.gateway.nativeArchiveManifest!({ sessionKey: "original", projectKey: root });
      if (operation === "history") return local.gateway.readSessionMessages!({ sessionKey: "original", projectKey: root });
      if (operation === "memory") return local.registry.withIndependentMemoryOperation(local.registry.resolve(root), { projectRoot: root, reason: "test" }, async () => assert.fail("invalid acquisition cannot run"));
      if (operation === "public-model") return local.registry.publicModelOperation(local.registry.resolve(root))({ projectRoot: root, profileId: "test", requestId: "request", operation: "model_prepare", principal: { pilotDeckUserId: "pilot", tenantId: "tenant", actorUserId: "actor" } } as any, async () => assert.fail("invalid acquisition cannot run"));
      if (operation === "acp-load") return local.registry.loadAcpSession({ sessionKey: "original", projectKey: root, workspaceCwd: root } as any, async () => { assert.fail("invalid acquisition cannot prepare"); });
      if (operation === "a2a-read") return local.registry.readA2AServerTask({ projectKey: root, sessionId: "original" } as any);
      if (operation === "a2a-write") return local.registry.admitA2AServerTask({ binding: { projectKey: root, sessionId: "original" }, eventId: "event", message: {} } as any);
      return local.gateway.recordAgentStatusMessage!({ sessionKey: "original", projectKey: root, turnId: "turn", status: {} } as any);
    };
    let settled = false; pending = run().then(value => ({ value }), error => ({ error })); void pending.then(() => { settled = true; });
    await Promise.race([entered.promise, pending.then(result => { throw new Error(`host settled before cleanup: ${String(result.error)}`); })]);
    await tick(); assert.equal(settled, false); assert.equal(acquired, 1); assert.equal(disposed, 1);
    if (operation === "prepare") assert.equal(local.registry.resolve(root).sessionLeases, 1);
    release.release(); const result = await pending; assert.match(String(result.error), /nativeSessionStorage|prepare|session/i);
    assert.equal(local.registry.resolve(root).sessionLeases, 0);
  } finally { release.release(); await pending; await local.dispose(); await rm(root, { recursive: true, force: true }); }
});

test("Native synchronous compatibility still returns exact original storage immediately", async () => {
  const selected = storage();
  try { assert.equal(native.createGatewayNativeSessionStorage(input, { getProjectChatDir: () => chatDir, createSessionStorage: () => selected }), selected); }
  finally { await selected.dispose(); }
});

for (const operation of ["recovered", "archive", "archive-failure"]) for (const cleanupFailure of [null, false]) test(`Native healthy actual host ${operation} awaits temporary release ${String(cleanupFailure)}`, async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "native-healthy-host-"));
  await writeFile(join(root, "pilotdeck.yaml"), "schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: fixture\n      models:\n        test: {}\nextension:\n  builtinPluginsEnabled:\n    funasr: false\n");
  const entered = gate(); const release = gate(); let disposed = 0; let acquired = 0;
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, nativeSessionStorage: {
    getProjectChatDir: value => getPilotProjectChatDir(value.projectRoot, value.pilotHome),
    createSessionStorage(value) { acquired++; const selected = storage(value); const result = { ...selected, async readTranscript() { if (operation === "archive-failure") throw undefined; return { entries: [], diagnostics: [] }; }, async dispose() { assert.equal(this, result); disposed++; entered.release(); await release.promise; await selected.dispose(); if (cleanupFailure !== null) throw cleanupFailure; } }; return result; },
  } });
  let pending: Promise<any> | undefined;
  try {
    let settled = false;
    pending = (operation === "recovered" ? local.registry.listRecoveredUserDialogsForSdk(root, "original") : local.gateway.nativeArchiveManifest!({ sessionKey: "original", projectKey: root })).then(value => ({ value }), error => ({ error }));
    void pending.then(() => { settled = true; });
    await Promise.race([entered.promise, pending.then(result => { throw new Error(`host settled before release: ${String(result.error)}`); })]);
    await tick(); assert.equal(settled, false); assert.equal(acquired, 1); assert.equal(disposed, 1);
    release.release(); const result = await pending;
    if (operation === "archive-failure") {
      assert.ok("error" in result);
      if (cleanupFailure === null) assert.equal(result.error, undefined);
      else { assert.ok(result.error instanceof AggregateError); assert.deepEqual(result.error.errors, [undefined, cleanupFailure]); }
    }
    else if (cleanupFailure !== null) { assert.ok("error" in result); assert.equal(result.error, cleanupFailure); }
    else if (operation === "recovered") assert.deepEqual(result.value, []);
    else { assert.equal(result.value.entryCount, 0); assert.equal(result.value.sessionKey, "original"); }
  } finally { release.release(); await pending; await local.dispose(); await rm(root, { recursive: true, force: true }); }
});

test("Native actual host validation rollback retains original cleanup rejection", async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "native-cleanup-host-"));
  await writeFile(join(root, "pilotdeck.yaml"), "schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: fixture\n      models:\n        test: {}\nextension:\n  builtinPluginsEnabled:\n    funasr: false\n");
  const cleanup = new Error("original host cleanup"); let disposed = 0;
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, nativeSessionStorage: {
    getProjectChatDir: value => getPilotProjectChatDir(value.projectRoot, value.pilotHome),
    createSessionStorage(value) { const selected = storage(value); return { ...selected, chatDir: "relative", async dispose() { disposed++; await selected.dispose(); throw cleanup; } }; },
  } });
  try {
    await assert.rejects(local.registry.listRecoveredUserDialogsForSdk(root, "original"), (error: any) => {
      assert.ok(error instanceof AggregateError); assert.match(String(error.errors[0]), /non-absolute chatDir/); assert.equal(error.errors[1], cleanup); assert.equal(error.cause, error.errors[0]); return true;
    });
    assert.equal(disposed, 1);
  } finally { await local.dispose(); await rm(root, { recursive: true, force: true }); }
});

for (const failTarget of [false, true]) test(`Native fork awaits async source and target acquisition, target rejects ${failTarget}`, async () => {
  const source = storage(); const target = storage({ ...input, sessionId: "target" });
  const entered = gate(); const release = gate(); const cleanupEntered = gate(); const cleanupRelease = gate();
  const original = new Error("original target acquisition"); let calls = 0; let sourceReleased = 0; let targetReleased = 0; let writes = 0;
  const entries = [{ type: "accepted_input", entryId: "entry", sequence: 1, sessionId: "original", turnId: "turn", timestamp: "2026-10-23T00:00:00.000Z", messages: [{ role: "user", content: [{ type: "text", text: "fork prompt" }] }] }];
  const selectedSource = { ...source, restore: async () => ({ entries, diagnostics: [] }), async dispose() { sourceReleased++; cleanupEntered.release(); await cleanupRelease.promise; await source.dispose(); } };
  const selectedTarget = { ...target, async dispose() { targetReleased++; await target.dispose(); } };
  let pending: Promise<any> | undefined;
  try {
    let settled = false;
    pending = forkWebSession({ sessionKey: "original", fromEntryId: "entry" }, {
      projectRoot: input.projectRoot, pilotHome: input.pilotHome,
      async storageForSession() { calls++; await tick(); if (calls === 1) return selectedSource as any; entered.release(); await release.promise; if (failTarget) throw original; return selectedTarget; },
      sessionForkPort: { async fork(value: any) { writes++; assert.equal(value.entries.at(-1).type, "session_metadata"); } },
    }).then(value => ({ value }), error => ({ error }));
    void pending.then(() => { settled = true; });
    await Promise.race([entered.promise, pending.then(result => { throw new Error(`fork settled before target: ${String(result.error)}`); })]);
    assert.equal(settled, false); assert.equal(writes, 0); release.release();
    await cleanupEntered.promise; await tick(); assert.equal(settled, false); cleanupRelease.release();
    const result = await pending; assert.equal(calls, 2); assert.equal(sourceReleased, 1); assert.equal(targetReleased, failTarget ? 0 : 1); assert.equal(writes, failTarget ? 0 : 1);
    if (failTarget) assert.equal(result.error, original); else assert.equal(result.value.prefillText, "fork prompt");
  } finally { release.release(); cleanupRelease.release(); await pending; await target.dispose(); await source.dispose(); }
});
