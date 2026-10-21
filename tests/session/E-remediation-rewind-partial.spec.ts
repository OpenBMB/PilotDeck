import assert from "node:assert/strict";
import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { createAgentProjectSessionStorage } from "../../src/session/index.js";
import { ChainModel, createChainFixture, textResponse, toolResponse } from "../sdk/E-phase2-chain-fixture.js";

test("public rewind cold recovery reports conflicts and partial missing backups", { timeout: 45000 }, async t => {
  const model = new ChainModel(async function* (_request, index) {
    if (index === 1) yield* toolResponse("read_file", { file_path: "first.txt" });
    else if (index === 2) yield* toolResponse("write_file", { file_path: "first.txt", content: "first after\n" });
    else if (index === 3) yield* toolResponse("read_file", { file_path: "second.txt" });
    else if (index === 4) yield* toolResponse("write_file", { file_path: "second.txt", content: "second after\n" });
    else yield* textResponse("Local file checkpoint recorded.");
  });
  const f = await createChainFixture("rewind-partial", model, false);
  t.after(() => f.dispose());
  const first = join(f.root, "first.txt");
  const second = join(f.root, "second.txt");
  await writeFile(first, "first before\n");
  await writeFile(second, "second before\n");
  let client = f.client();
  const session = await client.sessions.create();
  const initial = client.query("Edit both local files.", { sessionId: session.id, tools: ["read_file", "write_file"],
    maxTurns: 6, enableFileCheckpointing: true, canUseTool: () => ({ behavior: "allow" }) });
  assert.equal((await initial.result()).status, "completed");
  await initial.close();
  await client.sessions.close(session.id);
  const storage = createAgentProjectSessionStorage({ projectRoot: f.root, pilotHome: f.pilotHome, sessionId: session.id });
  const entries = (await storage.restore()).entries;
  const checkpoint = entries.filter(entry => entry.type === "file_snapshot_recorded").reverse()
    .find(entry => first in entry.trackedFileBackups && second in entry.trackedFileBackups);
  assert.ok(checkpoint && checkpoint.type === "file_snapshot_recorded");
  const missingBackup = checkpoint.trackedFileBackups[second].backupFileName;
  assert.ok(missingBackup);
  const accepted = entries.find(entry => entry.type === "accepted_input" && entry.turnId === checkpoint.turnId);
  assert.ok(accepted?.entryId);
  await storage.dispose();
  const shared = await client.sessions.fork(session.id, { fromEntryId: accepted.entryId, operationId: "shared-files-refusal", restoreFiles: true });
  assert.equal(shared.recovery.files.status, "unavailable");
  assert.equal(shared.recovery.files.reason, "independent_target_files_unavailable");
  assert.equal(await readFile(first, "utf8"), "first after\n");
  assert.equal(await readFile(second, "utf8"), "second after\n");
  await rm(join(storage.fileHistoryDir, missingBackup));
  await storage.dispose();
  await f.restart();
  client = f.client();
  const cold = client.query("Read the checkpoint state without changing files.", { sessionId: session.id,
    tools: ["read_file"], maxTurns: 2, enableFileCheckpointing: true });
  assert.equal((await cold.result()).status, "completed");
  t.after(() => cold.close());
  await writeFile(first, "external edit\n");
  const conflict = await cold.rewindFiles(checkpoint.messageId);
  assert.equal(conflict.canRewind, false);
  assert.deepEqual(conflict.conflicts, [first]);
  assert.equal(await readFile(first, "utf8"), "external edit\n");
  assert.equal(await readFile(second, "utf8"), "second after\n");
  await writeFile(first, "first after\n");
  const partial = await cold.rewindFiles(checkpoint.messageId);
  assert.deepEqual(partial.filesChanged, [first]);
  assert.deepEqual(partial.missing, [second]);
  assert.deepEqual(partial.conflicts ?? [], []);
  assert.equal(await readFile(first, "utf8"), "first before\n");
  assert.equal(await readFile(second, "utf8"), "second after\n");
  assert.equal(model.requests.length, 6);
  await f.artifact({ checkpoint, shared, conflict, partial, requests: model.requests });
});
