import assert from "node:assert/strict";
import { resolve } from "node:path";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import test from "node:test";
import { GatewayToolResultArtifactStore } from "../../src/gateway/client/GatewayToolResultArtifactStore.js";
import { GatewayAgentEventProjector } from "../../src/gateway/client/GatewayAgentEventProjector.js";

const rootDir = resolve(process.env.W6_ARTIFACT_ROOT!, "controlled-preview-identity");
const flush = () => new Promise<void>(resolve => setImmediate(resolve));
const pairs = [["a/b", "a-b"], ["a:b", "a b"], [" x ", "x"], [".", "value"], ["..", "value"],
  ["", "value"], ["A", "a"], ["中文", "value"], ["é", "é"], ["\ud800", "\ud801"], ["~0061", "a"]];
for (const field of ["sessionId", "turnId", "toolCallId"] as const) for (const pair of pairs) {
  test(`Tool preview retains distinct ${field} identities: ${JSON.stringify(pair)}`, async () => {
    const files = new Map<string, string>();
    const store = new GatewayToolResultArtifactStore({ rootDir, thresholdBytes: 0, async createDirectory() {},
      async writeText(path, text) { files.set(path.toLowerCase(), text); } });
    const base = { sessionId: "session", turnId: "turn", toolCallId: "tool" };
    const paths = pair.map((id, index) => store.persist({ ...base, [field]: id, text: `original-${index}` })!);
    assert.notEqual(paths[0].toLowerCase(), paths[1].toLowerCase(), "distinct IDs must not overwrite even on case-insensitive storage");
    await flush(); assert.equal(files.get(paths[0].toLowerCase()), "original-0"); assert.equal(files.get(paths[1].toLowerCase()), "original-1");
    assert.equal(store.persist({ ...base, [field]: pair[0], text: "same identity" }), paths[0]); await flush();
  });
}

test("Actual Gateway event projector associates each colliding legacy ID with its original artifact text", async () => {
  const files = new Map<string, string>();
  const store = new GatewayToolResultArtifactStore({ rootDir, thresholdBytes: 0, async createDirectory() {},
    async writeText(path, text) { files.set(path.toLowerCase(), text); } });
  const projector = new GatewayAgentEventProjector({ toolResultArtifacts: store });
  const frames = ["call/a", "call-a"].map((toolCallId, index) => projector.project({ runId: "run", event: {
    type: "tool_result", sessionId: "session", turnId: "turn", result: { type: "success", toolCallId, toolName: "bash",
      content: [{ type: "text", text: `original result ${index}` }], startedAt: "2026-10-23T00:00:00.000Z", completedAt: "2026-10-23T00:00:01.000Z" },
  } }).find(frame => frame.type === "tool_call_finished"));
  await flush();
  for (let index = 0; index < frames.length; index++) {
    const frame = frames[index]; assert.ok(frame?.type === "tool_call_finished");
    assert.equal(frame.toolCallId, index === 0 ? "call/a" : "call-a"); assert.ok(frame.resultPath);
    assert.equal(files.get(frame.resultPath.toLowerCase()), `original result ${index}`);
  }
});

test("Independent native preview stores retain colliding legacy IDs in separate readable files", { timeout: 10000 }, async () => {
  const root = await mkdtemp(resolve(process.env.W6_ARTIFACT_ROOT!, "preview-identity-"));
  let complete!: () => void; const done = new Promise<void>(resolve => { complete = resolve; }); let completed = 0;
  const failures: unknown[] = [];
  const stores = [0, 1].map(() => new GatewayToolResultArtifactStore({ rootDir: root, thresholdBytes: 0,
    async writeText(path, text) {
      try { await writeFile(path, text, { mode: 0o600 }); } catch (error) { failures.push(error); }
      finally { if (++completed === 2) complete(); }
    } }));
  const paths = ["call/a", "call-a"].map((toolCallId, index) => stores[index].persist({ sessionId: "session", turnId: "turn", toolCallId, text: `native original ${index}` })!);
  try {
    await done; assert.deepEqual(failures, []);
    assert.notEqual(paths[0].toLowerCase(), paths[1].toLowerCase());
    assert.deepEqual(await Promise.all(paths.map(path => readFile(path, "utf8"))), ["native original 0", "native original 1"]);
    assert.equal(stores[1].persist({ sessionId: "session", turnId: "turn", toolCallId: "tiny", text: "" }), undefined);
  } finally { await rm(root, { recursive: true, force: true }); }
});
