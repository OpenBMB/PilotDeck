import assert from "node:assert/strict";
import * as fs from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { NsjailSessionExecutionProvider } from "../../src/sandbox/nsjail/NsjailProvider.js";
import type { SessionExecutionHandle, TrustedSessionBinding } from "../../src/sandbox/SessionExecutionProvider.js";
import { createNodeExecutionWorldBundle } from "../../src/tool/execution-world/ExecutionWorldBundle.js";
import { createNodeInstructionStoragePort } from "../../src/context/instructions/InstructionStoragePort.js";
import { createNodeToolResultSpillPort } from "../../src/context/budget/ToolResultSpillPort.js";
import { createAgentProjectSessionStorage } from "../../src/session/index.js";
import { ChainModel, createChainFixture, textResponse, toolResponse } from "../sdk/E-phase2-chain-fixture.js";

// Native handles adapt only OS execution; production fork copy and restoration stay unchanged.
class NativeForkProvider extends NsjailSessionExecutionProvider {
  creates = 0;
  disposals = 0;
  readonly observedBindings: TrustedSessionBinding[] = [];
  async nativeHandle(binding: TrustedSessionBinding): Promise<SessionExecutionHandle> {
    this.creates++;
    this.observedBindings.push(binding);
    for (const root of Object.values(binding.storage)) await fs.mkdir(root, { recursive: true });
    if (this.creates === 1) await fs.writeFile(join(binding.storage.workspace, "tracked.txt"), "before\n");
    const native = createNodeExecutionWorldBundle({ projectRoot: binding.storage.workspace, sandboxMode: "danger-full-access" });
    const world = { ...native, fs: { ...native.fs, async stat(path: string) {
      const info = await native.fs.stat(path);
      return { ...info, mode: (await fs.stat(path)).mode };
    } }, contextStorage: { fileHistoryFs: fs,
      fileHistoryRoot: join(binding.storage.home, ".pilotdeck", "history"),
      instructionStorage: createNodeInstructionStoragePort(), toolResultSpill: createNodeToolResultSpillPort(), spillRoot: binding.storage.spill! } };
    await fs.mkdir(world.contextStorage.fileHistoryRoot, { recursive: true });
    return { sandboxKey: binding.sandboxKey, generation: binding.generation, guestCwd: "/workspace",
      hostWorkspaceRoot: binding.storage.workspace, hostStorageRoot: join(binding.storage.workspace, ".."), world,
      stop: async () => {}, dispose: async () => { this.disposals++; await native.dispose(); } };
  }
}

test("explicit fork restores selected tracked checkpoints only in an independent target and releases every lease", { timeout: 45000 }, async t => {
  let provider!: NativeForkProvider;
  const model = new ChainModel(async function* (_request, index) {
    if (index === 1) yield* toolResponse("read_file", { file_path: "tracked.txt" });
    else if (index === 2) yield* toolResponse("write_file", { file_path: "tracked.txt", content: "after\n" });
    else yield* textResponse("Checkpoint done.");
  });
  const f = await createChainFixture("fork-files", model, true, { sessionExecutionProviderFactory(root) {
    provider = new NativeForkProvider({ rootfs: root, sessionsRoot: root });
    t.mock.method(provider, "probe", async () => ({ ready: true, providerId: provider.id }));
    t.mock.method(provider as unknown as { createSessionHandle: NativeForkProvider["nativeHandle"] }, "createSessionHandle", provider.nativeHandle.bind(provider));
    return provider;
  } });
  t.after(() => f.dispose());
  const client = f.client();
  const session = await client.sessions.create();
  const query = client.query("Edit the tracked file.", { sessionId: session.id, tools: ["read_file", "write_file"],
    maxTurns: 4, enableFileCheckpointing: true, canUseTool: () => ({ behavior: "allow" }) });
  assert.equal((await query.result()).status, "completed");
  await query.close();
  await client.sessions.close(session.id);
  const storage = createAgentProjectSessionStorage({ projectRoot: f.root, pilotHome: f.pilotHome, sessionId: session.id });
  const sourceEntries = (await storage.persistence.load()).entries;
  const selected = sourceEntries.find(entry => entry.type === "accepted_input");
  assert.ok(selected?.entryId);
  const sourceBinding = provider.observedBindings.find(value => value.sessionKey === session.id)!;
  const sourcePath = join(sourceBinding.storage.workspace, "tracked.txt");
  assert.equal(await fs.readFile(sourcePath, "utf8"), "after\n");
  await fs.writeFile(join(sourceBinding.storage.workspace, "untracked.txt"), "current untracked\n");
  const fork = await client.sessions.fork(session.id, { fromEntryId: selected.entryId, operationId: "restore-independent", restoreFiles: true });
  const target = provider.observedBindings.find(value => value.sessionKey === fork.sessionId)!;
  await f.artifact({ fork, sourceEntries, sourceBinding, target, targetBytes: await fs.readFile(join(target.storage.workspace, "tracked.txt"), "utf8") });
  assert.equal(fork.recovery.files.status, "partial", JSON.stringify(fork.recovery.files));
  assert.equal(fork.recovery.files.reason, "untracked_history_unknown");
  assert.equal(fork.recovery.files.complete, false);
  assert.equal(fork.recovery.files.coverage, "tracked_only");
  assert.deepEqual(fork.recovery.files.filesChanged, [join(target.storage.workspace, "tracked.txt")]);
  assert.equal(await fs.readFile(join(target.storage.workspace, "tracked.txt"), "utf8"), "before\n");
  assert.equal(await fs.readFile(sourcePath, "utf8"), "after\n");
  assert.equal(await fs.readFile(join(target.storage.workspace, "untracked.txt"), "utf8"), "current untracked\n");
  assert.equal(fork.recovery.world.status, "unavailable");
  assert.equal(provider.creates, provider.disposals);
  const snapshot = [...sourceEntries].reverse().find(entry => entry.type === "file_snapshot_recorded");
  assert.ok(snapshot && snapshot.type === "file_snapshot_recorded");
  const backup = snapshot.trackedFileBackups[sourcePath].backupFileName;
  assert.ok(backup);
  await fs.rm(join(sourceBinding.storage.home, ".pilotdeck", "history", backup));
  const missing = await client.sessions.fork(session.id, { fromEntryId: selected.entryId, operationId: "restore-missing", restoreFiles: true });
  assert.equal(missing.recovery.files.reason, "checkpoint_backup_missing");
  assert.equal(missing.recovery.files.missing?.length, 1);
  assert.deepEqual(missing.recovery.files.filesChanged, []);
  assert.equal(provider.creates, provider.disposals);
  await fs.writeFile(sourcePath, "external edit\n");
  const conflict = await client.sessions.fork(session.id, { fromEntryId: selected.entryId, operationId: "restore-conflict", restoreFiles: true });
  assert.equal(conflict.recovery.files.reason, "checkpoint_conflict");
  assert.equal(conflict.recovery.files.conflicts?.length, 1);
  assert.deepEqual(conflict.recovery.files.filesChanged, []);
  assert.equal(await fs.readFile(sourcePath, "utf8"), "external edit\n");
  assert.equal(provider.creates, provider.disposals);
  assert.equal(model.requests.length, 3);
  await storage.dispose();
  await f.artifact({ fork, missing, conflict, creates: provider.creates, disposals: provider.disposals, modelCalls: model.requests.length });
});
