import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createAgentProjectSessionStorage } from "../../../../src/session/storage/ProjectSessionStorage.ts";
import { requireSessionProjectionValue } from "../../../../src/session/projection/SessionProjection.ts";

const repo = fileURLToPath(new URL("../../../../", import.meta.url));
const artifacts = fileURLToPath(new URL("./artifacts/projection-native-lifecycle/", import.meta.url));
const name = "audit.metadata-count";
const sessionId = "native-projection-lifecycle";
const save = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + "\n");

function definition(version, stats, weight = 1, rejectDecode = false) {
  return {
    name, version,
    create() { stats.creates++; return { total: 0, titles: [] }; },
    reduce(state, entry) {
      stats.reduced.push(entry.sequence);
      if (entry.type !== "session_metadata") return state;
      return { total: state.total + weight, titles: [...state.titles, entry.metadata.title] };
    },
    checkpoint: {
      encode(state) { stats.encodes++; return structuredClone(state); },
      decode(value) {
        stats.decodes++;
        if (rejectDecode) throw new Error("audit incompatible checkpoint state");
        assert.equal(typeof value.total, "number");
        assert.ok(Array.isArray(value.titles));
        return structuredClone(value);
      },
    },
  };
}
const stats = () => ({ creates: 0, decodes: 0, encodes: 0, reduced: [] });

async function seed(root) {
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
  const counters = stats();
  storage.projectionRegistry.register(definition(1, counters));
  try {
    for (const title of ["first", "second"]) {
      await storage.transcript.recordSessionMetadata(sessionId, "metadata-turn", { title });
    }
    await storage.flush();
    const checkpoint = await storage.projectionCheckpointStore.load(sessionId);
    assert.equal(checkpoint.projections[name].state.total, 2);
    assert.equal(checkpoint.projections[name].asOfSequence, 2);
    return { checkpoint, path: storage.transcriptPath, state: storage.projections.snapshot().values[name] };
  } finally { await storage.dispose(); }
}

async function runCase(root, mode) {
  await mkdir(root);
  const seeded = await seed(root);
  // Retain an older valid log cut while the native log gains a suffix.
  const suffix = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
  try {
    await suffix.restore();
    await suffix.transcript.recordSessionMetadata(sessionId, "metadata-turn", { title: "third" });
    await suffix.flush();
  } finally { await suffix.dispose(); }
  const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
  const counters = stats(), weight = mode === "version-upgrade" ? 10 : 1;
  const version = mode === "version-upgrade" ? 2 : 1;
  const checkpoint = structuredClone(seeded.checkpoint);
  if (mode === "anchor-mismatch") checkpoint.anchor.entryId = "audit-stale-anchor";
  await storage.projectionCheckpointStore.save(checkpoint);
  const bodyBefore = await readFile(seeded.path, "utf8");
  const late = mode === "late-registration";
  let registration = late ? undefined : storage.projectionRegistry.register(
    definition(version, counters, weight, mode === "decode-failure"));
  let result;
  try {
    const restored = await storage.restore();
    assert.deepEqual(restored.diagnostics, []);
    assert.deepEqual(restored.entries.map(entry => entry.sequence), [1, 2, 3]);
    const afterRestore = storage.projections.snapshot();
    if (late) {
      assert.equal(afterRestore.values[name], undefined);
      assert.throws(() => requireSessionProjectionValue(afterRestore, name), /not available/);
      registration = storage.projectionRegistry.register(definition(1, counters));
    }
    const expected = { total: 3 * weight, titles: ["first", "second", "third"] };
    assert.deepEqual(storage.projections.snapshot().values[name], expected);
    const readCounters = structuredClone(counters);
    const expectedDecode = ["matching-suffix", "decode-failure", "unload-reinstall"].includes(mode) ? 1 : 0;
    assert.equal(readCounters.decodes, expectedDecode);
    assert.deepEqual(readCounters.reduced, mode === "matching-suffix" || mode === "unload-reinstall" ? [3] : [1, 2, 3]);
    assert.equal(await readFile(seeded.path, "utf8"), bodyBefore);
    let unloaded, replacement, absentCheckpoint;
    if (mode === "unload-reinstall") {
      const oldRegistration = registration;
      registration.dispose();
      assert.equal(registration.active, false);
      assert.equal(storage.projectionRegistry.resolve(name), undefined);
      assert.equal(storage.projections.stateOf(name), undefined);
      assert.throws(() => requireSessionProjectionValue(storage.projections.snapshot(), name), /not available/);
      await storage.transcript.recordSessionMetadata(sessionId, "metadata-turn", { title: "while-unloaded" });
      await storage.flush();
      absentCheckpoint = await storage.projectionCheckpointStore.load(sessionId);
      assert.equal(absentCheckpoint.projections[name], undefined);
      unloaded = storage.projections.snapshot();
      const upgraded = stats();
      registration = storage.projectionRegistry.register(definition(2, upgraded, 10));
      oldRegistration.dispose();
      assert.equal(registration.active, true);
      assert.equal(storage.projectionRegistry.resolve(name).version, 2);
      const snapshot = storage.projections.snapshot();
      assert.deepEqual(snapshot.values[name], { total: 40, titles: ["first", "second", "third", "while-unloaded"] });
      assert.deepEqual(upgraded.reduced, [1, 2, 3, 4]);
      assert.equal(upgraded.decodes, 0);
      await storage.flush();
      const saved = await storage.projectionCheckpointStore.load(sessionId);
      assert.equal(saved.projections[name].version, 2);
      assert.equal(saved.projections[name].asOfSequence, 4);
      assert.deepEqual(saved.projections[name].state, snapshot.values[name]);
      replacement = { snapshot, counters: upgraded, checkpoint: saved };
    }
    const snapshot = storage.projections.snapshot();
    // Both public snapshots and checkpoint rows must be detached values.
    const detached = storage.projections.stateOf(name);
    detached.titles.push("mutated consumer");
    const detachedCheckpoint = storage.projections.checkpoint();
    detachedCheckpoint[name].state.titles.push("mutated checkpoint");
    assert.deepEqual(storage.projections.snapshot(), snapshot);
    const peer = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: "independent-projection-peer" });
    const peerStats = stats();
    peer.projectionRegistry.register(definition(1, peerStats));
    try {
      await peer.restore();
      assert.deepEqual(peer.projections.stateOf(name), { total: 0, titles: [] });
      assert.equal(peerStats.decodes, 0);
    } finally { await peer.dispose(); }
    assert.deepEqual(storage.projections.snapshot(), snapshot);
    result = { mode, version, readCounters, snapshot, expectedDecode, peerEmpty: true,
      snapshotDetached: true, checkpointDetached: true, unloaded, replacement, absentCheckpoint,
      restoredSequences: restored.entries.map(entry => entry.sequence) };
    await save(join(root, "report.json"), { result, checkpointInput: checkpoint, seeded, afterRestore, restored,
      bodyBefore, bodyAfter: await readFile(seeded.path, "utf8") });
    console.log(JSON.stringify({ mode, readCounters, value: snapshot.values[name], peerEmpty: true }));
  } finally { await storage.dispose(); }
  const reopened = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId });
  const reopenStats = stats(), reopenVersion = mode === "unload-reinstall" ? 2 : version;
  reopened.projectionRegistry.register(definition(reopenVersion, reopenStats,
    mode === "unload-reinstall" ? 10 : weight));
  try {
    const restored = await reopened.restore();
    assert.deepEqual(restored.diagnostics, []);
    const reopenedSnapshot = reopened.projections.snapshot();
    const expectedSnapshot = structuredClone(result.snapshot);
    const metadata = expectedSnapshot.values["agent-transcript.metadata"];
    const omittedUndefinedMetadata = Object.keys(metadata).filter(key => metadata[key] === undefined);
    for (const key of omittedUndefinedMetadata) delete metadata[key];
    assert.deepEqual(reopenedSnapshot, expectedSnapshot);
    assert.equal(reopenStats.decodes, 1);
    assert.deepEqual(reopenStats.reduced, []);
    result.reopen = { version: reopenVersion, counters: structuredClone(reopenStats), snapshot: reopenedSnapshot, omittedUndefinedMetadata };
    await save(join(root, "reopen.json"), result.reopen);
  } finally { await reopened.dispose(); }
  return result;
}

await mkdir(artifacts, { recursive: true });
const root = await mkdtemp(join(artifacts, "run-")), results = [];
let failure;
try {
  await save(join(root, "provenance.json"), { node: process.version, platform: process.platform,
    head: execFileSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" }).trim(),
    sourceStatus: execFileSync("git", ["status", "--short", "--", "src", "tests"], { cwd: repo, encoding: "utf8" }),
    limits: "Custom audit projection through native storage/driver/checkpoint; deterministic local, no Gateway/model/process crash or remote-provider claim." });
  for (const mode of ["matching-suffix", "version-upgrade", "decode-failure", "anchor-mismatch", "late-registration", "unload-reinstall"]) {
    results.push(await runCase(join(root, mode), mode));
  }
} catch (error) { failure = error; }
await save(join(root, "result.json"), { status: failure ? "FAIL" : "PASS", results, error: failure?.stack });
console.log(JSON.stringify({ artifactRoot: root, status: failure ? "FAIL" : "PASS", cases: results.length }));
if (failure) throw failure;
