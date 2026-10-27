import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFile, readFile, readdir, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { getPilotProjectChatDir } from "../../src/pilot/paths.js";
import { sanitizeSessionIdForPath } from "../../src/session/storage/ProjectSessionStorage.js";
import { JsonFileSessionProjectionCheckpointStore } from "../../src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.js";
import { checkpointMatchesLog } from "../../src/session/projection/checkpoint/SessionProjectionCheckpointStore.js";
import type { AgentTranscriptEntry } from "../../src/session/transcript/TranscriptEntry.js";

export async function inspectA2ACheckpoint(input: { projectRoot: string; pilotHome: string;
  sessionId: string; entries: AgentTranscriptEntry[]; output: string; cold: boolean }) {
  const path = join(getPilotProjectChatDir(input.projectRoot, input.pilotHome),
    `${sanitizeSessionIdForPath(input.sessionId)}.jsonl.projections.json`);
  const nameBytes = Buffer.byteLength(basename(path));
  assert.ok(nameBytes <= 255 && nameBytes + ".12345.00000000-0000-0000-0000-000000000000.tmp".length > 255,
    `Original near-limit identity must expose old temporary overflow: ${nameBytes}`);
  const bytes = await readFile(path);
  const checkpoint = await new JsonFileSessionProjectionCheckpointStore({ path }).load(input.sessionId);
  assert.ok(checkpoint, "Actual A2A run must publish its original checkpoint file");
  assert.equal(checkpoint.sessionId, input.sessionId);
  assert.equal(checkpoint.asOfSequence, input.entries.at(-1)?.sequence);
  assert.equal(checkpointMatchesLog(checkpoint, input.entries), true);
  assert.ok(Object.keys(checkpoint.projections).length > 0);
  const worker = spawnSync(process.execPath, ["--import", "tsx", "--import",
    "./tests/nonfrontend-conformance/W6-native-admission-loader.mjs",
    "tests/nonfrontend-conformance/W6-remediation-a2a-checkpoint-worker.ts", path, input.sessionId],
    { cwd: process.cwd(), env: process.env, encoding: "utf8", timeout: 15000 });
  assert.equal(worker.error, undefined); assert.equal(worker.signal, null);
  assert.equal(worker.status, 0, worker.stdout + worker.stderr);
  const cold = JSON.parse(worker.stdout);
  assert.notEqual(cold.pid, process.pid);
  assert.deepEqual(cold.checkpoint, checkpoint);
  assert.equal(checkpointMatchesLog(cold.checkpoint, input.entries), true);
  assert.deepEqual(await readFile(path), bytes, "Cold load must not rewrite final bytes");
  assert.deepEqual((await readdir(dirname(path))).filter(name => name.startsWith(".projection-") || name.endsWith(".tmp")), []);
  await copyFile(path, join(input.output, "checkpoint.json"));
  await writeFile(join(input.output, "checkpoint-evidence.json"), JSON.stringify({
    coldScenario: input.cold, path, sessionId: input.sessionId, nameBytes,
    oldFiveDigitPidTemporaryBytes: nameBytes + ".12345.00000000-0000-0000-0000-000000000000.tmp".length,
    nativeEntries: input.entries.length, asOfSequence: checkpoint.asOfSequence,
    originalIdentityAndAnchor: true, finalBytesUnchanged: true, coldWorkerPid: cold.pid,
    projections: Object.keys(checkpoint.projections),
  }, null, 2));
  console.log(`W6_CHECKPOINT_VERIFIED ${JSON.stringify({ cold: input.cold, nameBytes, sequence: checkpoint.asOfSequence, child: cold.pid })}`);
}
