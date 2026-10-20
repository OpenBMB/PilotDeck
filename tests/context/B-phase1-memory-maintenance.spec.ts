import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { EdgeClawMemoryService } from "../../src/context/memory/edgeclaw-memory-core/src/service.js";
import type { IndependentMemoryScope, MemoryModelCall } from "../../src/context/memory/MemoryResolver.js";
import { GENERAL_WORKSPACE_DIR } from "../../src/context/memory/edgeclaw-memory-core/src/core/general-projects.js";

function scope(modelCall: MemoryModelCall, signal?: AbortSignal): IndependentMemoryScope {
  return { execution: { sessionId: "maintenance-session", turnId: "maintenance-turn", runId: "maintenance-run",
    operationId: "maintenance-operation", abortSignal: signal }, modelCall };
}

async function fixture(run: (service: EdgeClawMemoryService) => Promise<void>, general = false) {
  const root = await mkdtemp(join(tmpdir(), "memory-maintenance-"));
  const service = new EdgeClawMemoryService({ workspaceDir: general ? GENERAL_WORKSPACE_DIR : root, rootDir: root,
    ...(general ? { dataDir: join(root, "data") } : {}),
    llm: { provider: "host", model: "memory-model", apiType: "openai-completions", baseUrl: "https://legacy.invalid/v1", apiKey: "fixture" } });
  try { await run(service); }
  finally { service.close(); await rm(root, { recursive: true, force: true }); }
}

function capture(service: EdgeClawMemoryService, sessionKey = "dialogue") {
  service.captureTurn([{ role: "user", content: "Remember that this project uses bounded worker queues." }], { sessionKey });
  service.repository.setPipelineState("autoIndexAnchorAt", "2000-01-01T00:00:00.000Z");
}

test("scheduled heartbeat and dream use the original scope for every model request with zero direct fetch", async t => {
  let fetches = 0;
  t.mock.method(globalThis, "fetch", async () => { fetches += 1; throw new Error("direct fetch forbidden"); });
  await fixture(async service => {
    const store = service.repository.getFileMemoryStore();
    for (let i = 0; i < 2; i++) store.upsertCandidate({ type: "project", scope: "project", name: `queue-${i}`,
      description: `Queue constraint ${i}`, body: `## Summary\nWorker queue constraint ${i}` });
    const userStore = service.repository.getGlobalUserStore();
    userStore.upsertCandidate({ type: "user", scope: "global", name: "profession", description: "Engineer",
      body: "## Background\nThe user is an engineer." });
    capture(service);
    service.repository.setPipelineState("lastIndexedAt", "2000-01-01T00:00:00.000Z");
    service.repository.setPipelineState("autoDreamAnchorAt", "2000-01-01T00:00:00.000Z");
    const phases: string[] = [];
    const admitted = scope(async input => {
      assert.equal(input.execution, admitted.execution);
      assert.equal(input.provider, "host");
      assert.equal(input.model, "memory-model");
      assert.equal(input.signal?.aborted, false);
      const prompt = input.systemPrompt;
      if (prompt.includes("You classify one focus user turn")) {
        phases.push("classification");
        return JSON.stringify({ should_store: true, labels: [{ type: "project", reason: "durable", evidence: "queue" }] });
      }
      if (prompt.includes("You create one append-only project")) {
        phases.push("create");
        return JSON.stringify({ name: "new-queue", description: "Bounded worker queue", markdown: "## Summary\nUse bounded queues." });
      }
      if (prompt.includes("Dream cluster planner")) {
        phases.push("plan");
        const headers = JSON.parse(input.userPrompt).headers;
        return JSON.stringify({ summary: "merge", clusters: [{ member_relative_paths: headers.slice(0, 2).map((h: { relative_path: string }) => h.relative_path), reason: "same queue" }] });
      }
      if (prompt.includes("Dream refine engine")) {
        phases.push("refine");
        return JSON.stringify({ name: "merged-queue", description: "Bounded queues", markdown: "## Summary\nUse bounded worker queues." });
      }
      if (prompt.includes("Dream project metadata reviewer")) { phases.push("meta"); return '{"should_update":false}'; }
      if (prompt.includes('You rewrite the single')) { phases.push("profile"); return '{"identity_background_markdown":"Engineer"}'; }
      throw new Error(`Unexpected model phase: ${prompt.slice(0, 100)}`);
    });
    const result = await service.runDueScheduledMaintenance("scheduled", admitted);
    assert.equal(result.indexRan, true);
    assert.equal(result.dreamRan, true);
    assert.deepEqual(phases, ["classification", "create", "plan", "refine", "meta", "profile"]);
    assert.equal(fetches, 0);
  });
});

test("invalid or cancelled independent scope fails before service work and sends zero requests", async t => {
  let fetches = 0;
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => { fetches += 1; throw new Error("direct fetch forbidden"); });
  await fixture(async service => {
    capture(service);
    const admitted = scope(async () => { calls += 1; return "{}"; });
    for (const invalid of [{ ...admitted, modelCall: undefined }, { ...admitted, execution: { ...admitted.execution, operationId: "" } }, null]) {
      await assert.rejects(service.runDueScheduledMaintenance("scheduled", invalid as never), { code: "MEMORY_EXECUTION_CONTEXT_REQUIRED" });
    }
    const controller = new AbortController();
    const original = new Error("cancelled by owner");
    controller.abort(original);
    await assert.rejects(service.runDueScheduledMaintenance("scheduled", scope(admitted.modelCall, controller.signal)), error => error === original);
    assert.equal(service.overview().pendingSessions, 1);
    assert.equal(calls, 0);
    assert.equal(fetches, 0);
  });
});

test("native heartbeat preserves unknown failure without indexing or fallback", async t => {
  let calls = 0;
  let fetches = 0;
  t.mock.method(globalThis, "fetch", async () => { fetches += 1; throw new Error("direct fetch forbidden"); });
  await fixture(async service => {
    capture(service);
    const original = Object.assign(new Error("unknown outcome"), { code: "RESULT_UNKNOWN" });
    await assert.rejects(service.runDueScheduledMaintenance("scheduled", scope(async () => { calls += 1; throw original; })), error => error === original);
    assert.equal(calls, 1);
    assert.equal(fetches, 0);
    assert.equal(service.overview().pendingSessions, 1);
  });
});

test("legacy one-argument maintenance keeps its direct transport compatibility", async t => {
  let fetches = 0;
  t.mock.method(globalThis, "fetch", async () => {
    fetches += 1;
    return new Response(JSON.stringify({ choices: [{ message: { content: '{"should_store":false,"labels":[]}' } }] }));
  });
  await fixture(async service => {
    capture(service);
    const result = await service.runDueScheduledMaintenance("scheduled");
    assert.equal(result.indexRan, true);
    assert.equal(fetches, 1);
    assert.equal(result.indexStats?.failedSessions, 0);
    assert.equal(result.indexStats?.capturedSessions, 1);
    assert.equal(service.overview().pendingSessions, 0);
  });
});

function gate() {
  let release!: () => void;
  const promise = new Promise<void>(resolve => { release = resolve; });
  return { promise, release };
}

test("scoped scheduled cancellation waits for the original model finalization and propagates its original failure", { timeout: 5000 }, async t => {
  t.mock.method(globalThis, "fetch", async () => { assert.fail("direct fetch forbidden"); });
  await fixture(async service => {
    capture(service);
    const started = gate();
    const aborted = gate();
    const finalized = gate();
    const controller = new AbortController();
    const original = Object.assign(new Error("settlement unknown"), { code: "RESULT_UNKNOWN" });
    let complete = false;
    let calls = 0;
    const admitted = scope(async input => {
      calls += 1;
      input.signal!.addEventListener("abort", aborted.release, { once: true });
      started.release();
      await finalized.promise;
      throw original;
    }, controller.signal);
    const pending = service.runDueScheduledMaintenance("scheduled", admitted).then(
      () => { complete = true; return undefined; }, error => { complete = true; return error; });
    try {
      await started.promise;
      controller.abort(new Error("retired generation"));
      await aborted.promise;
      await new Promise<void>(resolve => setImmediate(resolve));
      assert.equal(complete, false);
      assert.equal(calls, 1);
      assert.equal(service.overview().pendingSessions, 1);
      finalized.release();
      assert.equal(await pending, original);
    } finally { finalized.release(); await pending; }
  });
});

test("overlapping heartbeat requests on the shared extractor retain their own scope", { timeout: 5000 }, async t => {
  t.mock.method(globalThis, "fetch", async () => { assert.fail("direct fetch forbidden"); });
  await fixture(async service => {
    capture(service, "first");
    capture(service, "second");
    const firstStarted = gate();
    const secondStarted = gate();
    const release = gate();
    const seen: string[] = [];
    const first = scope(async input => {
      assert.equal(input.execution, first.execution);
      seen.push("first"); firstStarted.release(); await release.promise;
      return '{"should_store":false,"labels":[]}';
    });
    const second: IndependentMemoryScope = { execution: { ...first.execution, sessionId: "second", runId: "second-run" },
      modelCall: async input => {
        assert.equal(input.execution, second.execution);
        seen.push("second"); secondStarted.release(); await release.promise;
        return '{"should_store":false,"labels":[]}';
      } };
    const one = service.flush({ sessionKeys: ["first"] }, first);
    await firstStarted.promise;
    const two = service.flush({ sessionKeys: ["second"] }, second);
    try {
      await secondStarted.promise;
      assert.deepEqual(seen, ["first", "second"]);
      release.release();
      const results = await Promise.all([one, two]);
      assert.equal(results.every(result => result.capturedSessions === 1 && result.failedSessions === 0), true);
    } finally { release.release(); await Promise.allSettled([one, two]); }
  });
});

test("scoped dream user-profile failure escapes best-effort fallback and preserves the original unknown", async t => {
  let fetches = 0;
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => { fetches += 1; throw new Error("direct fetch forbidden"); });
  await fixture(async service => {
    service.repository.getGlobalUserStore().upsertCandidate({ type: "user", scope: "global", name: "role",
      description: "Engineer", body: "## Background\nEngineer" });
    const original = Object.assign(new Error("consumer unknown"), { code: "RESULT_UNKNOWN" });
    await assert.rejects(service.dream("scheduled", scope(async () => { calls += 1; throw original; })), error => error === original);
    assert.equal(calls, 1);
    assert.equal(fetches, 0);
    assert.equal(service.repository.getPipelineState("lastDreamStatus"), undefined);
  });
});

test("General assignment and merge planning retain scope and propagate merge unknown without fallback", async t => {
  let fetches = 0;
  t.mock.method(globalThis, "fetch", async () => { fetches += 1; throw new Error("direct fetch forbidden"); });
  await fixture(async service => {
    const store = service.repository.getFileMemoryStore();
    assert.equal(store.isGeneralMode(), true);
    const target = store.upsertProjectMeta({ projectName: "Worker queues", description: "Bounded queues", status: "in_progress" });
    store.upsertProjectMeta({ projectName: "Other project", description: "Independent project", status: "in_progress" });
    capture(service);
    const phases: string[] = [];
    const original = Object.assign(new Error("merge outcome unknown"), { code: "RESULT_UNKNOWN" });
    const admitted = scope(async input => {
      assert.equal(input.execution, admitted.execution);
      if (input.systemPrompt.includes("You classify one focus user turn")) {
        phases.push("classification");
        return '{"should_store":true,"labels":[{"type":"project","reason":"durable","evidence":"queue"}]}';
      }
      if (input.systemPrompt.includes("You create one append-only project")) {
        phases.push("create");
        return '{"name":"queue-limit","description":"Bounded worker queues","markdown":"## Summary\\nUse bounded queues."}';
      }
      if (input.systemPrompt.includes("You assign a newly generated")) {
        phases.push("assignment");
        return JSON.stringify({ decision: "attach_existing", selected_project_id: target.projectId, reason: "same project" });
      }
      phases.push("merge");
      assert.match(input.systemPrompt, /merge/i);
      throw original;
    });
    const stats = await service.flush({}, admitted);
    assert.equal(stats.failedSessions, 0);
    assert.equal(service.overview().pendingSessions, 0);
    assert.equal(store.listProjectMetas().length, 2);
    assert.equal(store.listMemoryEntries({ projectId: target.projectId, kinds: ["project"] }).length, 1);
    await assert.rejects(service.dream("scheduled", admitted), error => error === original);
    assert.deepEqual(phases, ["classification", "create", "assignment", "merge"]);
    assert.equal(service.repository.getPipelineState("lastDreamStatus"), undefined);
    assert.equal(store.listProjectMetas().length, 2);
    assert.equal(fetches, 0);
  }, true);
});
