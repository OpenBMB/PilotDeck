import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { snapshotSubagentDescriptor, parseSubagentDescriptor, foldSubagentDescriptor } from "../../../src/agent/sub/SubagentDescriptor.js";
import { SubagentSessionHost } from "../../../src/agent/sub/SubagentSessionHost.js";
import { createSubagentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";
import type { AgentHandle } from "../../../src/agent/scope/AgentHandle.js";
import type { AgentRuntimeConfig } from "../../../src/agent/runtime/AgentRuntimeConfig.js";
import type { AgentRuntimeDependencies } from "../../../src/agent/runtime/AgentRuntimeDependencies.js";

const descriptor = { mode: "continuable" as const, provider: "local", definitionId: "explore",
  parentSessionId: "parent", label: "original", agentProvider: "fixture", agentModel: "local" };

test("definition turn limit snapshot and parser preserve bounded, absent and legacy-unknown states", () => {
  for (const limit of [3, null, undefined]) {
    const saved = snapshotSubagentDescriptor({ ...descriptor, ...(limit === undefined ? {} : { definitionMaxTurns: limit }) });
    assert.equal(saved.definitionMaxTurns, limit);
    assert.equal("definitionMaxTurns" in saved, limit !== undefined);
    assert.deepEqual(parseSubagentDescriptor(saved), saved);
    if (limit !== undefined) assert.equal(parseSubagentDescriptor({ ...saved, definitionMaxTurns: limit })?.mode, "continuable");
  }
  for (const invalid of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, Infinity, "3"]) {
    assert.throws(() => snapshotSubagentDescriptor({ ...descriptor, definitionMaxTurns: invalid as number }), /definitionMaxTurns/);
    assert.throws(() => parseSubagentDescriptor({ ...descriptor, version: 2, definitionMaxTurns: invalid }), /definitionMaxTurns/);
  }
});

test("cold host uses the persisted definition limit instead of the current same-name definition", async () => {
  const host = new SubagentSessionHost();
  const parent = { sessionId: "parent" } as AgentHandle;
  host.bindParent({ parent, config: {} as AgentRuntimeConfig, dependencies: {} as AgentRuntimeDependencies,
    projectStorage: { projectRoot: "/tmp/A-definition-limit", pilotHome: "/tmp/A-definition-limit" } });
  const observed: Array<number | undefined> = [];
  // Capture the existing composition boundary without executing a child.
  (host as unknown as { createChild(input: { definition: { maxTurns?: number } }): Promise<AgentHandle> }).createChild = async input => {
    observed.push(input.definition.maxTurns);
    return {} as AgentHandle;
  };
  for (const definitionMaxTurns of [3, null]) {
    await host.resume({ parent, childSessionId: "child",
      descriptor: snapshotSubagentDescriptor({ ...descriptor, definitionMaxTurns }) });
  }
  assert.deepEqual(observed, [3, undefined]);
});

test("legacy child descriptor remains readable but cold resume rejects before child composition", async t => {
  const root = await mkdtemp(join(tmpdir(), "A-turn-limit-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const parent = { sessionId: "parent" } as AgentHandle;
  let contextCalls = 0;
  const host = new SubagentSessionHost();
  host.bindParent({ parent, config: {} as AgentRuntimeConfig,
    dependencies: { subagentComposition: { createContext() { contextCalls++; assert.fail("must reject before context"); } } } as unknown as AgentRuntimeDependencies,
    projectStorage: { projectRoot: root, pilotHome: root } });
  const storage = createSubagentProjectSessionStorage({ projectRoot: root, pilotHome: root, parentSessionId: "parent", sessionId: "child" });
  const original = snapshotSubagentDescriptor(descriptor);
  await storage.transcript.recordSessionEvent("child", "original-turn", { type: "subagent_descriptor", descriptor: original });
  await storage.dispose();
  const before = await readFile(storage.transcriptPath, "utf8");
  const inspected = await host.inspect({ parent, childSessionId: "child" });
  const folded = foldSubagentDescriptor(inspected.entries);
  assert.deepEqual(folded, original);
  assert.ok(folded?.mode === "continuable");
  await assert.rejects(host.resume({ parent, childSessionId: "child", descriptor: folded }), /definition turn limit is unavailable/);
  assert.equal(contextCalls, 0);
  assert.equal(await readFile(storage.transcriptPath, "utf8"), before);
  for (const limit of [3, null]) {
    const childSessionId = `child-${limit}`;
    const stored = createSubagentProjectSessionStorage({ projectRoot: root, pilotHome: root,
      parentSessionId: "parent", sessionId: childSessionId });
    const bounded = snapshotSubagentDescriptor({ ...descriptor, definitionMaxTurns: limit });
    await stored.transcript.recordSessionEvent(childSessionId, "original-turn", { type: "subagent_descriptor", descriptor: bounded });
    await stored.dispose();
    const bytes = await readFile(stored.transcriptPath, "utf8");
    assert.deepEqual(foldSubagentDescriptor((await host.inspect({ parent, childSessionId })).entries), bounded);
    assert.equal(await readFile(stored.transcriptPath, "utf8"), bytes);
  }
});
