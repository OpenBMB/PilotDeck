import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { GatewayToolResultArtifactStore } from "../../src/gateway/client/GatewayToolResultArtifactStore.js";

function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
const flush = () => new Promise<void>(resolve => setImmediate(resolve));
const input = { sessionId: "session", turnId: "turn", toolCallId: "tool", text: "original" };

for (const phase of ["directory", "write"]) test(`Same-identity artifact operations retain admission order while original ${phase} is held`, async () => {
  const gate = deferred<void>(); const entered = deferred<void>(); const files = new Map<string, string>(); const writes: string[] = []; let directories = 0;
  const store = new GatewayToolResultArtifactStore({ thresholdBytes: 0, async createDirectory() {
    if (++directories === 1 && phase === "directory") { entered.resolve(); await gate.promise; }
  }, async writeText(path, text) {
    writes.push(text); if (text === "original" && phase === "write") { entered.resolve(); await gate.promise; } files.set(path, text);
  } });
  const path = store.persist(input)!; await entered.promise;
  assert.equal(store.persist({ ...input, text: "latest" }), path); const closing = store.close(); let closed = false; void closing.then(() => { closed = true; });
  try {
    await flush(); assert.equal(closed, false); const admittedDirectories = directories;
    gate.resolve(); await closing; assert.equal(files.get(path), "latest", "older completion cannot overwrite newest admitted result");
    assert.equal(admittedDirectories, 1, "same identity must not acquire a second directory/write out of order"); assert.deepEqual(writes, ["original", "latest"]);
    assert.equal((store as any).pendingWrites.size, 0); assert.equal((store as any).writeTails.size, 0);
  } finally { gate.resolve(); await closing; }
});

test("Artifact persist captures original text at synchronous admission", async () => {
  const writes: string[] = []; const original = { ...input };
  const store = new GatewayToolResultArtifactStore({ thresholdBytes: 0, async createDirectory() {}, async writeText(_path, text) { writes.push(text); } });
  const path = store.persist(original); original.text = "mutated after admission"; original.sessionId = "replacement";
  await store.close(); assert.ok(path); assert.deepEqual(writes, ["original"]);
});

for (const failPhase of ["directory", "write"]) test(`Advisory ${failPhase} failure releases same-identity successor without replay`, async () => {
  const gate = deferred<void>(); const entered = deferred<void>(); const writes: string[] = []; let directories = 0;
  const store = new GatewayToolResultArtifactStore({ thresholdBytes: 0, async createDirectory() {
    if (++directories === 1 && failPhase === "directory") { entered.resolve(); await gate.promise; throw new Error("original mkdir failure"); }
  }, async writeText(_path, text) {
    writes.push(text); if (text === "original" && failPhase === "write") { entered.resolve(); await gate.promise; throw new Error("original write failure"); }
  } });
  store.persist(input); await entered.promise; store.persist({ ...input, text: "latest" }); const closing = store.close();
  try {
    await flush(); assert.equal(directories, 1); gate.resolve(); await closing;
    assert.deepEqual(writes, failPhase === "directory" ? ["latest"] : ["original", "latest"]);
    assert.equal((store as any).writeTails.size, 0);
  } finally { gate.resolve(); await closing; }
});

test("Different artifact identities progress independently of a held write", async () => {
  const gate = deferred<void>(); const entered = deferred<void>(); const writes: string[] = [];
  const store = new GatewayToolResultArtifactStore({ thresholdBytes: 0, async createDirectory() {}, async writeText(_path, text) {
    if (text === "original") { entered.resolve(); await gate.promise; } writes.push(text);
  } });
  store.persist(input); await entered.promise; store.persist({ ...input, toolCallId: "other", text: "independent" });
  try { await flush(); assert.deepEqual(writes, ["independent"]); gate.resolve(); await store.close(); assert.deepEqual(writes, ["independent", "original"]); }
  finally { gate.resolve(); await store.close(); }
});

test("Native artifact file retains newest admitted text after a held earlier write and close", async () => {
  const rootDir = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "preview-order-"));
  const gate = deferred<void>(); const entered = deferred<void>();
  const store = new GatewayToolResultArtifactStore({ rootDir, thresholdBytes: 0, async writeText(path, text) {
    if (text === "original") { entered.resolve(); await gate.promise; } await writeFile(path, text, { mode: 0o600 });
  } });
  const path = store.persist(input)!; await entered.promise; store.persist({ ...input, text: "latest" }); const closing = store.close();
  try { gate.resolve(); await closing; assert.equal(await readFile(path, "utf8"), "latest"); assert.equal(store.persist(input), undefined); }
  finally { gate.resolve(); await closing; await rm(rootDir, { recursive: true, force: true }); }
});
