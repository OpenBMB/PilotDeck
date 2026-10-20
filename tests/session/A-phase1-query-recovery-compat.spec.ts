import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  createAgentProjectSessionStorage,
  readAgentProjectSessionTranscript,
  type AgentProjectSessionStorage,
  type ReadAgentProjectSessionTranscriptOptions,
} from "../../src/session/storage/ProjectSessionStorage.js";

function legacyStorage(overrides: Pick<AgentProjectSessionStorage, "readTranscript" | "recoverTranscriptReplacements">) {
  return { transcriptPath: "/unused", ...overrides } as AgentProjectSessionStorage;
}

for (const form of ["omitted", "undefined", "empty", "maxBytes"] as const) {
  test(`legacy ${form} options await recovery before reading`, async () => {
    const calls: string[] = [];
    const result = { entries: [], diagnostics: [] };
    let finishRecovery!: () => void;
    const recovery = new Promise<void>(resolve => { finishRecovery = resolve; });
    const storage = legacyStorage({
      async recoverTranscriptReplacements() { calls.push("recover"); await recovery; calls.push("recovered"); },
      async readTranscript(options) {
        calls.push("read");
        assert.deepEqual(options, form === "maxBytes" ? { maxBytes: 512 } : {});
        return result;
      },
    });
    const options: ReadAgentProjectSessionTranscriptOptions | undefined = form === "maxBytes"
      ? { maxBytes: 512 } : form === "empty" ? {} : undefined;
    const pending = form === "omitted"
      ? readAgentProjectSessionTranscript(storage) : readAgentProjectSessionTranscript(storage, options);
    assert.deepEqual(calls, ["recover"]);
    finishRecovery();
    assert.equal(await pending, result);
    assert.deepEqual(calls, ["recover", "recovered", "read"]);
  });
}

test("explicit modes strip recovery options and none never invokes recovery", async () => {
  let recovered = 0;
  const received: unknown[] = [];
  const storage = legacyStorage({
    async recoverTranscriptReplacements() { recovered++; },
    async readTranscript(options) { received.push(options); return { entries: [], diagnostics: [] }; },
  });
  await readAgentProjectSessionTranscript(storage, { replacementRecovery: "none", maxBytes: 123 });
  assert.equal(recovered, 0);
  await readAgentProjectSessionTranscript(storage, { replacementRecovery: "legacy", maxBytes: 456 });
  assert.equal(recovered, 1);
  assert.deepEqual(received, [{ maxBytes: 123 }, { maxBytes: 456 }]);
});

test("recovery and reader failures retain their original objects", async () => {
  const recoveryFailure = new Error("recovery failed");
  const readFailure = new Error("read failed");
  let reads = 0;
  const storage = legacyStorage({
    async recoverTranscriptReplacements() { throw recoveryFailure; },
    async readTranscript() { reads++; throw readFailure; },
  });
  await assert.rejects(readAgentProjectSessionTranscript(storage), error => error === recoveryFailure);
  assert.equal(reads, 0);
  await assert.rejects(readAgentProjectSessionTranscript(storage, { replacementRecovery: "none" }), error => error === readFailure);
  assert.equal(reads, 1);
});

test("native none reads without creating or changing replacement artifacts", async t => {
  const root = await mkdtemp(join(tmpdir(), "a-query-no-repair-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const options = { projectRoot: root, pilotHome: root, sessionId: "original" };
  const writer = createAgentProjectSessionStorage(options);
  try {
    await writer.transcript.recordSessionMetadata("original", "turn", { title: "Original title" });
  } finally {
    await writer.dispose();
  }
  const journal = join(writer.chatDir, ".original.pending.replace.json");
  const backup = join(writer.chatDir, ".original.pending.replace.bak");
  await writeFile(journal, "{unrecoverable journal");
  await writeFile(backup, "original backup");
  const files = (await readdir(writer.chatDir)).sort();
  const before = await Promise.all(files.map(file => readFile(join(writer.chatDir, file))));
  const reader = createAgentProjectSessionStorage(options);
  try {
    assert.equal(reader.recoverTranscriptReplacements, undefined);
    const result = await readAgentProjectSessionTranscript(reader, { replacementRecovery: "none", maxBytes: 4096 });
    assert.equal(result.entries.length, 1);
    assert.equal(result.entries[0]?.sessionId, "original");
    assert.deepEqual(result.diagnostics, []);
    assert.deepEqual((await readdir(reader.chatDir)).sort(), files);
    assert.deepEqual(await Promise.all(files.map(file => readFile(join(reader.chatDir, file)))), before);
    assert.equal(reader.events.snapshotState().sequence, 0);
  } finally {
    await reader.dispose();
  }
});
