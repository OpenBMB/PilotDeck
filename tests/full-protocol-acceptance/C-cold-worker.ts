import assert from "node:assert/strict";
import { join } from "node:path";
import { JsonlTranscriptWriter } from "../../src/session/transcript/JsonlTranscriptWriter.js";
import { AgentSessionEventRecorder } from "../../src/agent/session/AgentSessionEventRecorder.js";
import { createModelRuntime } from "../../src/model/index.js";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";
import { createRouterRuntime } from "../../src/router/RouterRuntime.js";
import { createRouterModelInvokerPort } from "../../src/agent/modules/llm/routerModelInvokerAdapter.js";
import { createNativeRouterUsageObserver } from "../../src/router/usage/RouterUsageObserver.js";
import { TokenStatsCollector } from "../../src/router/stats/TokenStatsCollector.js";
import { createModelStatsEntitySource } from "../../src/router/stats/ModelStatsEntitySource.js";
import { createEntityQuery } from "../../src/composition/entityQuery.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";

const [mode, root, endpoint, oldCursor] = process.argv.slice(2);
assert.ok(root && endpoint);
const scope = { projectId: root, sessionId: "cold-session", actorId: "reader" };
const writer = new JsonlTranscriptWriter({ path: join(root, "transcript.jsonl") });
const recorder = new AgentSessionEventRecorder(writer);
const stats = new TokenStatsCollector({ enabled: true, filePath: join(root, "stats.json") });
const store = new RuntimeEntityStore();
const observer = createNativeRouterUsageObserver({ stats, entityObservationSink: store, entityObservationScope: scope });
const model = createModelRuntime(parseModelConfig({ providers: { p: { protocol: "openai", url: endpoint,
  apiKey: "local-fixture", retry: { requestMaxRetries: 0, streamMaxRetries: 0 }, models: { m: {} } } } }));
const router = createRouterRuntime({ enabled: false, stats: { enabled: false } }, { modelRuntime: model, usageObserver: observer });
const port = createRouterModelInvokerPort(router, { projectPath: root, settlementPort: {
  record: (identity, accounting) => recorder.recordModelInvocationSettlement(identity, accounting),
  query: identity => recorder.queryModelInvocationSettlement(identity),
} });
const identities = ["first", "second"].map(invocationId => ({ ...scope, turnId: "turn", runId: "run", operationId: `op-${invocationId}`, invocationId }));
const source = createModelStatsEntitySource({ scope, projectRoot: root, collector: stats });
const query = createEntityQuery({ authorize: async input => {
  if (input.projectId !== scope.projectId || input.sessionId !== scope.sessionId) throw new Error("foreign scope");
  return scope;
}, resolve: async () => [source, store.source(scope)] });
try {
  if (mode === "write") {
    for (const context of identities) {
      const request = { provider: "p", model: "m", messages: [{ role: "user" as const, content: [{ type: "text" as const, text: context.invocationId }] }] };
      const prepared = await port.prepare({ request, context });
      for await (const _ of port.stream({ prepared, context })) {}
      const bill = await port.settleInvocation!({ prepared, context });
      assert.ok(bill); assert.equal(bill.attempts.length, 1); assert.equal(bill.completeness?.unknownCostCount, 1);
      await recorder.recordModelInvocationSettlement(context, bill);
      const live = store.query({ ...scope, entityType: "model.attempt" });
      assert.equal(live.records.length, context.invocationId === "first" ? 1 : 2);
    }
  }
  for (const identity of identities) {
    const found = await port.queryInvocationAccounting!(identity);
    assert.equal(found.state, "settled");
    if (found.state === "settled") {
      assert.equal(found.accounting.knownCostUsd, 0);
      assert.equal(found.accounting.completeness?.unknownCostCount, 1);
      assert.equal(found.accounting.attempts[0]!.costUsd, undefined);
    }
    assert.deepEqual(await port.queryInvocationAccounting!({ ...identity, operationId: "wrong" }), { state: "unknown" });
  }
  const first = await query({ ...scope, entityType: "model.attempt", limit: 1 });
  assert.equal(first.durability, "durable"); assert.equal(first.completeness, "incomplete");
  assert.ok(first.reasons.includes("model_stats_not_invocation_history")); assert.ok(first.nextCursor);
  assert.equal(first.records.length, 1); assert.equal(first.records[0]!.correlation.operationId, undefined);
  const second = await query({ ...scope, entityType: "model.attempt", limit: 1, cursor: first.nextCursor });
  assert.deepEqual(await query({ ...scope, entityType: "model.attempt", limit: 1, cursor: first.nextCursor }), second);
  assert.equal(second.records.length, 1); assert.notEqual(first.records[0]!.eventId, second.records[0]!.eventId);
  await assert.rejects(query({ ...scope, projectId: "foreign", entityType: "model.attempt" }), /foreign scope/);
  await assert.rejects(source.read({ scope: { ...scope, actorId: "foreign" }, limit: 1 }), /scope mismatch/);
  if (oldCursor) await assert.rejects(query({ ...scope, entityType: "model.attempt", limit: 1, cursor: oldCursor }), { code: "ENTITY_CURSOR_UNAVAILABLE" });
  process.stdout.write(JSON.stringify({ pid: process.pid, mode, cursor: first.nextCursor, durableRows: 2, liveRows: store.query({ ...scope, entityType: "model.attempt" }).records.length }) + "\n");
} finally { await router.shutdown(); await writer.close(); }
