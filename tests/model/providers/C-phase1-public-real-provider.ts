import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parse } from "yaml";
import { createNativeModelInvocationProvider, createModelRuntimeFromProviderRegistry,
  ModelInvocationProviderRegistry, parseModelConfig, type CanonicalModelEvent } from "../../../src/model/index.js";
import { createPublicModelInvokerPort } from "../../../src/agent/modules/llm/publicModelInvokerAdapter.js";
import { streamModelInvocation } from "../../../src/agent/modules/llm/modelInvocationStream.js";
import { modelInvocationIdentityFromContext } from "../../../src/agent/modules/llm/accountingModelInvokerPort.js";
import type { ModelExecutionContext } from "../../../src/agent/modules/protocol.js";
import type { ModelInvocationAccounting, ModelInvocationIdentity } from "../../../src/model/protocol/accounting.js";
import { createPublicModelOperation } from "../../../src/agent/session/PublicModelOperation.js";
import { createAgentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";
import { sameModelInvocationAccounting } from "../../../src/session/events/ModelInvocationSettlement.js";
import { createRouterRuntime } from "../../../src/router/RouterRuntime.js";
import { TokenStatsCollector } from "../../../src/router/stats/TokenStatsCollector.js";
import { JsonlInvocationLogSink, type InvocationLogRecord } from "../../../src/storage/invocationStorage.js";

const output = new URL("../../../docs/plan/phase-1/C-public-real-provider-sonnet-20261020.json", import.meta.url);
if (existsSync(output)) throw new Error("Existing acceptance evidence must not be overwritten or rerun.");
const source = "/Users/a1/.pilotdeck/pilotdeck.yaml";
const raw = parse(readFileSync(source, "utf8"));
const providerId = "provider2", modelId = "claude-sonnet-5";
const configured = parseModelConfig({ providers: { [providerId]: raw.model.providers[providerId] } });
const original = configured.providers[providerId]!;
if (original.protocol !== "anthropic" || !original.models[modelId]) throw new Error("Approved existing Anthropic route is unavailable.");
const secrets = Object.values(raw.model.providers).flatMap((value: unknown) => {
  const provider = value as { apiKey?: string; url?: string };
  return [provider.apiKey, provider.url].filter((item): item is string => typeof item === "string" && item.length > 0);
});
function redact(value: unknown): unknown {
  let text = JSON.stringify(value);
  for (const secret of secrets) text = text.split(secret).join("[REDACTED]");
  return JSON.parse(text.replace(/https?:\/\/[^\s"<>\\]+/g, "[REDACTED_URL]"));
}
const root = mkdtempSync(join(tmpdir(), "C-public-real-"));
let totalSends = 0;
const evidence = { startedAt: new Date().toISOString(), source, provider: providerId, model: modelId,
  protocol: original.protocol, entry: "native Registry -> C direct adapter/helper -> A original public operation/storage",
  root, limits: { maxSends: 2, maxSendsPerRun: 1, requestMaxRetries: 0, streamMaxRetries: 0, timeoutMs: 45000 },
  defaultConfigurationChanged: false, remoteComputationStopped: "unverified", totalSends, runs: [] as Record<string, unknown>[],
  endedAt: undefined as string | undefined };
function save() { evidence.totalSends = totalSends; writeFileSync(output, JSON.stringify(redact(evidence), null, 2) + "\n"); }
save();
for (const kind of ["complete", "cancel"] as const) {
  const directory = join(root, kind);
  let sends = 0, records = 0, queries = 0, consumers = 0, storageClosed = 0, cancelledOnContent = false;
  let identity: ModelInvocationIdentity | undefined, delivered: ModelInvocationAccounting | undefined;
  const audits: InvocationLogRecord[] = [], events: CanonicalModelEvent[] = [];
  const registry = new ModelInvocationProviderRegistry();
  registry.register(createNativeModelInvocationProvider({ ...original, timeoutMs: 45000,
    retry: { ...original.retry, requestMaxRetries: 0, streamMaxRetries: 0 } }, {
    fetch: async (input, init) => {
      if (sends >= 1 || totalSends >= 2) throw new Error("Acceptance send limit reached; retry refused.");
      sends++; totalSends++; save();
      return fetch(input, init);
    },
  }));
  const model = createModelRuntimeFromProviderRegistry(registry);
  const statsConfig = { enabled: true, filePath: join(directory, "router", "stats.json") };
  const router = createRouterRuntime({ enabled: false, stats: statsConfig }, { modelRuntime: model });
  const audit = new JsonlInvocationLogSink({ root: join(directory, "audit") });
  const invocationLogSink = { stage: audit.stage.bind(audit), async append(record: InvocationLogRecord) {
    await audit.append(record); audits.push(structuredClone(record));
  } };
  const controller = new AbortController();
  const cancelReason = new Error("Acceptance original cancellation after first content");
  const timer = setTimeout(() => controller.abort(new Error("Acceptance 45000ms deadline")), 45000);
  const run: Record<string, unknown> = { kind, startedAt: new Date().toISOString(), generation: registry.getProviderGeneration(providerId) };
  evidence.runs.push(run); save();
  const operation = createPublicModelOperation({ projectRoot: directory, projectKey: "C-public-real",
    createStorage({ execution }) {
      identity = modelInvocationIdentityFromContext(execution);
      const storage = createAgentProjectSessionStorage({ projectRoot: directory, pilotHome: directory, sessionId: execution.sessionId });
      return { ...storage, async dispose() { await storage.dispose(); storageClosed++; } };
    },
    createObservationSink() { return { emit() {}, async deliver(record) {
      if (record.name !== "model.public.completed") throw new Error("Unexpected consumer delivery.");
      consumers++; delivered = structuredClone(record.data.accounting) as ModelInvocationAccounting;
    }, async flush() {} }; },
    createModelPort({ admission, settlementPort, consumeAccounting }) {
      const port = createPublicModelInvokerPort(model, { purpose: admission.operation, projectPath: directory, streamTimeoutMs: 45000,
        settlementPort: {
          async record(...args) { records++; await settlementPort.record(...args); },
          async query(value) { queries++; return settlementPort.query(value); },
        }, consumeAccounting,
        observeAttempt: (attempt, context) => router.observeModelAttempt(attempt, context,
          { projectPath: directory, caller: "public_model", purpose: admission.operation }),
      });
      const audited = (context: ModelExecutionContext) => ({ ...context, workspaceId: "C-public-real", invocationLogSink });
      return { ...port, prepare: input => port.prepare({ ...input, context: audited(input.context) }),
        stream: input => port.stream({ ...input, context: audited(input.context) }) };
    },
  });
  let operationError: unknown, passed = false;
  try {
    try {
      await operation({ projectRoot: directory, profileId: "C-acceptance", requestId: `C-public-real-${kind}`,
        operation: "model_stream", principal: { pilotDeckUserId: "C-acceptance", tenantId: "local", actorUserId: "C" },
        signal: controller.signal }, async scope => {
        for await (const event of streamModelInvocation({ modelPort: scope.modelPort, context: scope.execution, request: {
          provider: providerId, model: modelId, stream: true, maxOutputTokens: kind === "complete" ? 128 : 256,
          messages: [{ role: "user", content: [{ type: "text", text: kind === "complete" ? "Reply with exactly OK."
            : "Count from 1 to 100, spelling each number in English on a separate line." }] }],
        } })) {
          events.push(structuredClone(event));
          if (kind === "cancel" && !cancelledOnContent && (event.type === "text_delta" || event.type === "thinking_delta")) {
            cancelledOnContent = true; controller.abort(cancelReason);
          }
        }
      });
    } catch (error) { operationError = error; }
    clearTimeout(timer);
    assert.ok(identity);
    const cold = createAgentProjectSessionStorage({ projectRoot: directory, pilotHome: directory, sessionId: identity.sessionId });
    try {
      const restored = await cold.restore();
      const result = await cold.transcript.queryInvocationAccounting!(identity);
      run.coldQuery = result;
      run.entries = restored.entries;
      assert.equal(result.state, "settled");
      if (result.state !== "settled") throw new Error("Original cold accounting unavailable.");
      assert.ok(delivered && sameModelInvocationAccounting(delivered, result.accounting));
      const attempt = result.accounting.attempts[0]!;
      assert.equal(result.accounting.coverage, "attempts");
      assert.equal(result.accounting.attempts.length, 1);
      assert.equal(attempt.status, kind === "complete" ? "completed" : "cancelled");
      assert.equal(restored.entries.filter(entry => entry.type === "model_invocation_settled").length, 1);
      assert.equal(records, 1); assert.equal(consumers, 1); assert.equal(storageClosed, 1); assert.equal(sends, 1);
      assert.equal(audits.length, 1); assert.equal(audits[0]!.requestId, attempt.attemptId);
      assert.equal(audits[0]!.outcome, kind === "complete" ? "success" : "aborted");
      assert.equal(audits[0]!.caller, "public_model"); assert.equal(audits[0]!.purpose, "model_stream");
      assert.equal(audits[0]!.logicalCallId, identity.invocationId);
      const live = router.stats.sessionSnapshot!(identity.sessionId);
      const coldStats = new TokenStatsCollector(statsConfig);
      try { assert.deepEqual(JSON.parse(JSON.stringify(live)), JSON.parse(JSON.stringify(coldStats.sessionSnapshot(identity.sessionId)))); }
      finally { coldStats.dispose(); }
      assert.equal(live!.requestLog.length, 1);
      assert.equal(live!.requestLog[0]!.attemptId, attempt.attemptId);
      assert.equal(live!.requestLog[0]!.status, attempt.status);
      assert.deepEqual(JSON.parse(JSON.stringify(live!.requestLog[0]!.usage)), JSON.parse(JSON.stringify(attempt.usage ?? {})));
      run.m13 = live;
      assert.equal(events.some(event => event.type === "error"), false);
      if (kind === "complete") {
        assert.equal(operationError, undefined); assert.equal(controller.signal.aborted, false);
        assert.ok(events.some(event => event.type === "text_delta"));
      } else {
        assert.equal(cancelledOnContent, true); assert.equal(operationError, cancelReason);
      }
      passed = true;
    } finally { await cold.dispose(); }
  } catch (error) {
    run.verificationError = { name: error instanceof Error ? error.name : "unknown", message: error instanceof Error ? error.message : String(error) };
  } finally {
    clearTimeout(timer);
    Object.assign(run, { passed, sends, identity, records, queries, consumers, storageClosed, cancelledOnContent,
      iterationSettled: true, events, audits, delivered, operationError: operationError instanceof Error
        ? { name: operationError.name, message: operationError.message, code: (operationError as { code?: string }).code } : operationError });
    try { await router.shutdown(); await registry.dispose(); run.registryDisposed = true; }
    catch (error) { run.cleanupError = { name: error instanceof Error ? error.name : "unknown" }; passed = false; run.passed = false; }
    run.endedAt = new Date().toISOString(); save();
    console.log(JSON.stringify({ kind, passed, sends, totalSends, records, consumers, output: output.pathname }));
  }
  if (!passed) { process.exitCode = 1; break; }
}
evidence.endedAt = new Date().toISOString(); save();
