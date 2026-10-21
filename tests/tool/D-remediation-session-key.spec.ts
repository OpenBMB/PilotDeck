import assert from "node:assert/strict";
import * as fs from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { nextSessionExecutionBinding, retargetExecutionSnapshot, sessionExecutionSandboxKey } from "../../src/sandbox/SessionExecutionStorage.js";
import { SessionExecutionProviderHost } from "../../src/sandbox/SessionExecutionProviderHost.js";
import { NsjailSessionExecutionProvider } from "../../src/sandbox/nsjail/NsjailProvider.js";
import type { SessionExecutionHandle, SessionExecutionProvider, TrustedSessionBinding } from "../../src/sandbox/SessionExecutionProvider.js";
import type { AgentTranscriptEntry } from "../../src/session/transcript/TranscriptEntry.js";
import { createNodeExecutionWorldBundle } from "../../src/tool/execution-world/ExecutionWorldBundle.js";

const longSession = `api_server:project=/Users/example/${"long-project-directory/".repeat(12)}:s_default-session`;

test("bounded session identity preserves short layouts and generation and fork snapshot retargeting", async () => {
  const root = await fs.mkdtemp(join(tmpdir(), "D-session-key-"));
  try {
    for (const key of ["short", "a".repeat(96)]) assert.equal(sessionExecutionSandboxKey(key), Buffer.from(key).toString("base64url"));
    assert.ok(Buffer.from(longSession).toString("base64url").length > 128);
    const source = await nextSessionExecutionBinding(root, longSession, { network: "deny" });
    const target = await nextSessionExecutionBinding(root, `${longSession}:fork`, { network: "deny" });
    assert.match(source.sandboxKey, /^[A-Za-z0-9_-]{1,128}$/);
    assert.equal(source.sandboxKey, sessionExecutionSandboxKey(longSession));
    assert.notEqual(source.sandboxKey, target.sandboxKey);
    assert.equal(Buffer.from(source.sandboxKey, "base64url").toString("utf8").includes("\ufffd"), true);
    await fs.mkdir(source.storage.control!, { recursive: true });
    await fs.writeFile(join(source.storage.control!, "generation"), "7");
    assert.equal((await nextSessionExecutionBinding(root, longSession, { network: "deny" })).generation, 8);
    const path = join(source.storage.workspace, "tracked.txt");
    const snapshot: Extract<AgentTranscriptEntry, { type: "file_snapshot_recorded" }> = { type: "file_snapshot_recorded", sessionId: longSession,
      turnId: "source-turn", sequence: 1, createdAt: new Date().toISOString(),
      messageId: "checkpoint", trackedFileBackups: { [path]: { backupFileName: "original-backup", version: 1, backupTime: new Date().toISOString() } },
      expectedFileStates: { [path]: { exists: false } }, snapshotTimestamp: new Date().toISOString() };
    const retargeted = retargetExecutionSnapshot(snapshot, root, longSession, target.sessionKey);
    assert.equal(retargeted.type, "file_snapshot_recorded");
    if (retargeted.type !== "file_snapshot_recorded") assert.fail();
    assert.deepEqual(Object.keys(retargeted.trackedFileBackups), [join(target.storage.workspace, "tracked.txt")]);
    assert.deepEqual(Object.keys(retargeted.expectedFileStates!), [join(target.storage.workspace, "tracked.txt")]);
    assert.deepEqual(Object.keys(snapshot.trackedFileBackups), [path]);
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});

test("host deletion of a long session stays with its original provider after replacement", async () => {
  const root = await fs.mkdtemp(join(tmpdir(), "D-key-owner-"));
  let deleted = "";
  const provider: SessionExecutionProvider = { id: "original", contractVersion: 1,
    async probe() { return { ready: true, providerId: "original" }; },
    async createSession(binding) {
      const world = createNodeExecutionWorldBundle();
      return { sandboxKey: binding.sandboxKey, generation: binding.generation, guestCwd: "/workspace", world,
        async stop() {}, async dispose() { await world.dispose(); } };
    }, async deleteSessionStorage(key) { deleted = key; }, async dispose() {} };
  const host = new SessionExecutionProviderHost(provider, { network: "deny" });
  try {
    const binding = await nextSessionExecutionBinding(root, longSession, { network: "deny" });
    const handle = await host.createSession(binding);
    await assert.rejects(host.deleteSessionStorage(longSession), /active/);
    await handle.dispose();
    host.replace({ ...provider, id: "replacement", async deleteSessionStorage() { assert.fail("wrong provider"); } }, { network: "deny" });
    await host.deleteSessionStorage(longSession);
    assert.equal(deleted, longSession);
  } finally { await host.dispose(); await fs.rm(root, { recursive: true, force: true }); }
});

test("original Nsjail fork validates long identities and cold delete uses the same bounded root", async t => {
  const root = await fs.realpath(await fs.mkdtemp(join(tmpdir(), "D-key-fork-")));
  const provider = new NsjailSessionExecutionProvider({ rootfs: root, sessionsRoot: root });
  const disposed: string[] = [];
  const create = async (binding: TrustedSessionBinding): Promise<SessionExecutionHandle> => {
    for (const path of Object.values(binding.storage)) await fs.mkdir(path, { recursive: true });
    const native = createNodeExecutionWorldBundle();
    return { sandboxKey: binding.sandboxKey, generation: binding.generation, guestCwd: "/workspace",
      world: { ...native, contextStorage: { fileHistoryFs: fs, fileHistoryRoot: join(binding.storage.home, ".pilotdeck", "history"),
        instructionStorage: { readText: path => fs.readFile(path, "utf8"), readDirectory: path => native.fs.readDirectory(path) },
        toolResultSpill: { async writeTextIfAbsent() { throw new Error("unused"); }, async copyFileIfAbsent() { throw new Error("unused"); } },
        spillRoot: binding.storage.spill! } },
      async stop() {}, async dispose() { disposed.push(binding.sessionKey); await native.dispose(); } };
  };
  // Keep production binding validation/copy/settlement/delete; substitute only OS handle creation.
  t.mock.method(provider as unknown as { createSessionHandle: typeof create }, "createSessionHandle", create);
  try {
    const source = await nextSessionExecutionBinding(root, longSession, { network: "deny" });
    const target = await nextSessionExecutionBinding(root, `${longSession}:target`, { network: "deny" });
    for (const key of ["workspace", "home", "spill", "artifact"] as const) await fs.mkdir(source.storage[key]!, { recursive: true });
    await fs.writeFile(join(source.storage.workspace, "file.txt"), "source bytes");
    const transaction = await provider.forkSession({ source, target });
    await transaction.commit();
    assert.equal(await fs.readFile(join(target.storage.workspace, "file.txt"), "utf8"), "source bytes");
    assert.equal(disposed.length, 2);
    await provider.deleteSessionStorage(target.sessionKey);
    await assert.rejects(fs.access(join(root, target.sandboxKey)), { code: "ENOENT" });
    assert.equal(await fs.readFile(join(source.storage.workspace, "file.txt"), "utf8"), "source bytes");
  } finally { await provider.dispose(); await fs.rm(root, { recursive: true, force: true }); }
});
