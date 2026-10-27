import assert from "node:assert/strict";
import test from "node:test";
import { resolve } from "node:path";
import { createGatewayNativeSessionStorage, createGatewayNativeSessionCatalog, resolveGatewayNativeProjectChatDir } from "../../src/gateway/storage/NativeSessionStorageAdapter.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { getPilotProjectChatDir } from "../../src/pilot/index.js";

const input = { projectRoot: resolve("project"), pilotHome: resolve("pilot-home"), sessionId: "original-session" };
const chatDir = getPilotProjectChatDir(input.projectRoot, input.pilotHome);
function storage() {
  return createAgentProjectSessionStorage({ ...input, storageProvider: { create() { return {
    persistence: { load: async () => ({ entries: [], diagnostics: [] }), append: async () => {}, flush: async () => {} },
    projectionCheckpointStore: { load: async () => undefined, save: async () => {} },
  }; } } });
}

test("Native storage adapter freezes copied host input and returns exact original selected storage", async () => {
  const selected = storage(); const calls: string[] = []; let provided: any;
  try {
    const result = createGatewayNativeSessionStorage(input, { getProjectChatDir(value) { calls.push("layout"); assert.equal(Object.isFrozen(value), true); assert.notEqual(value, input); return chatDir; },
      createSessionStorage(value) { calls.push("create"); provided = value; assert.equal(Object.isFrozen(value), true); return selected; } });
    assert.equal(result, selected); assert.equal(provided.sessionId, input.sessionId); assert.deepEqual(calls, ["layout", "create"]); assert.equal(Object.isFrozen(input), false);
  } finally { await selected.dispose(); }
});

test("Native layout query does not invent or acquire a session and normalizes selected absolute directory", () => {
  let acquired = 0;
  assert.equal(resolveGatewayNativeProjectChatDir(input, { getProjectChatDir: () => resolve(chatDir, "child", ".."), createSessionStorage() { acquired++; assert.fail("layout cannot acquire storage"); } }), chatDir);
  assert.equal(acquired, 0);
});

test("Native invalid project directory refuses before storage acquisition", () => {
  let acquired = 0; const original = new Error("original layout failure");
  for (const value of ["relative", "", undefined]) assert.throws(() => createGatewayNativeSessionStorage(input, { getProjectChatDir: () => value as any, createSessionStorage() { acquired++; return storage(); } }), /non-absolute project chatDir/);
  assert.throws(() => createGatewayNativeSessionStorage(input, { getProjectChatDir() { throw original; }, createSessionStorage() { acquired++; return storage(); } }), error => error === original);
  assert.equal(acquired, 0);
});

for (const field of ["chatDir", "transcriptPath", "toolResultsDir", "fileHistoryDir", "subagentsDir", "subagentTranscriptPath", "transcript"]) test(`Native storage validates acquired ${field} without fallback`, async () => {
  const selected = storage(); let acquired = 0;
  const invalid = { ...selected, [field]: field === "transcript" ? {} : field === "subagentTranscriptPath" ? undefined : "relative" };
  try { assert.throws(() => createGatewayNativeSessionStorage(input, { getProjectChatDir: () => chatDir, createSessionStorage() { acquired++; return invalid as any; } }), /nativeSessionStorage adapter/); assert.equal(acquired, 1); }
  finally { await selected.dispose(); }
});

test("Native storage detects inconsistent host chat directory and preserves creation error identity", async () => {
  const selected = storage(); const original = new Error("original storage acquisition error");
  try {
    assert.throws(() => createGatewayNativeSessionStorage(input, { getProjectChatDir: () => resolve("different-layout"), createSessionStorage: () => selected }), /different from getProjectChatDir/);
    assert.throws(() => createGatewayNativeSessionStorage(input, { getProjectChatDir: () => chatDir, createSessionStorage() { throw original; } }), error => error === original);
  } finally { await selected.dispose(); }
});

test("Native selected catalog forwards frozen original options and original host failure", async () => {
  const original = new Error("original catalog failure"); let received: any; let fail = false; let acquired = 0;
  const catalog = createGatewayNativeSessionCatalog({ getProjectChatDir: () => chatDir, createSessionStorage() { acquired++; assert.fail("catalog cannot acquire session"); },
    async listSessions(value) { received = value; if (fail) throw original; return [{ sessionId: "original", summary: "original", lastModified: 4 }]; } });
  const request = { ...input, includeInternal: true, offset: 2, limit: 0 };
  assert.deepEqual(await catalog.list(request), [{ sessionId: "original", summary: "original", lastModified: 4 }]);
  assert.deepEqual(received, { projectRoot: input.projectRoot, pilotHome: input.pilotHome, includeInternal: true, offset: 2, limit: 0 }); assert.equal(Object.isFrozen(received), true); assert.equal(acquired, 0);
  fail = true; await assert.rejects(catalog.list(request), error => error === original);
});

test("Native invalid acquired storage must release original resource before reporting validation failure", async () => {
  let released = 0; const selected = storage();
  const invalid = { ...selected, chatDir: "relative", async dispose() { released++; await selected.dispose(); } };
  try {
    assert.throws(() => createGatewayNativeSessionStorage(input, { getProjectChatDir: () => chatDir, createSessionStorage: () => invalid }), /non-absolute chatDir/);
    await new Promise<void>(done => setImmediate(done)); assert.equal(released, 1, "invalid acquired storage requires rollback ownership");
  } finally { await selected.dispose(); }
});
