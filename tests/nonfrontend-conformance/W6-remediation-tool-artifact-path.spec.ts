import assert from "node:assert/strict";
import { resolve, relative, isAbsolute } from "node:path";
import test from "node:test";
import { GatewayToolResultArtifactStore } from "../../src/gateway/client/GatewayToolResultArtifactStore.js";

const rootDir = resolve(process.env.W6_ARTIFACT_ROOT!, "controlled-preview-root");
const flush = () => new Promise<void>(resolve => setImmediate(resolve));
for (const sessionId of [".", "..", " / ", "session/1"]) for (const turnId of [".", "..", "turn:1"]) {
  test(`Tool preview path keeps two identity directories below selected root: ${JSON.stringify([sessionId, turnId])}`, async () => {
    const directories: string[] = []; const writes: string[] = [];
    const store = new GatewayToolResultArtifactStore({ rootDir, thresholdBytes: 0,
      async createDirectory(path) { directories.push(path); }, async writeText(path) { writes.push(path); } });
    const path = store.persist({ sessionId, turnId, toolCallId: "tool", text: "original output" })!;
    const rel = relative(rootDir, path);
    assert.equal(isAbsolute(rel), false); assert.equal(rel.startsWith(".."), false);
    assert.equal(rel.split(/[\\/]/).length, 3, "session and turn identities must each retain a directory level");
    await flush(); assert.equal(directories.length, 1); assert.deepEqual(writes, [path]);
  });
}

test("Tool preview retains UTF8 threshold and ordinary safe paths", async () => {
  const writes: string[] = [];
  const store = new GatewayToolResultArtifactStore({ rootDir, thresholdBytes: 4, async createDirectory() {}, async writeText(_path, text) { writes.push(text); } });
  const input = { sessionId: "session-1", turnId: "turn-1", toolCallId: "tool-call" };
  assert.equal(store.persist({ ...input, text: "tiny" }), undefined);
  assert.equal(store.persist({ ...input, text: "éé" }), undefined);
  assert.equal(store.persist({ ...input, text: "ééé" }), resolve(rootDir, "session-1", "turn-1", "tool-call.txt"));
  await flush(); assert.deepEqual(writes, ["ééé"]);
});

for (const phase of ["directory", "write"]) test(`Tool preview remains advisory while ${phase} acquisition fails`, async () => {
  let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; }); let writes = 0;
  const store = new GatewayToolResultArtifactStore({ rootDir, thresholdBytes: 0,
    async createDirectory() { if (phase === "directory") { await gate; throw new Error("controlled directory failure"); } },
    async writeText() { writes++; await gate; throw new Error("controlled write failure"); } });
  const path = store.persist({ sessionId: "session", turnId: "turn", toolCallId: "tool", text: "original output" });
  try { assert.equal(path, resolve(rootDir, "session", "turn", "tool.txt")); await flush(); assert.equal(writes, phase === "directory" ? 0 : 1); }
  finally { release(); await flush(); }
});
