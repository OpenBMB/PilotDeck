import { readFileSync, writeFileSync } from "node:fs";
import { parse } from "yaml";
import { randomUUID } from "node:crypto";
import {
  createNativeModelInvocationProvider, ModelInvocationProviderRegistry, parseModelConfig,
  type CanonicalModelEvent, type CanonicalModelRequest,
} from "../../../src/model/index.js";
import type { ModelAttemptAccounting } from "../../../src/model/protocol/accounting.js";
import { createModelMessageAssemblerState, applyModelEventToAssembler } from "../../../src/model/streaming/assembleModelMessage.js";
import { createRouterRuntime } from "../../../src/router/RouterRuntime.js";
import { createRegistryRouterModelInvocationPort } from "../../../src/router/provider/RouterModelInvocationPort.js";
import { createNativeRouterUsageObserver } from "../../../src/router/usage/RouterUsageObserver.js";
import type { InvocationLogRecord } from "../../../src/storage/invocationStorage.js";

const source = "/Users/a1/.pilotdeck/pilotdeck.yaml";
const raw = parse(readFileSync(source, "utf8"));
const selection = process.env.C_REAL_MODEL ?? String(raw.agent.model);
const separator = selection.indexOf("/");
const providerId = selection.slice(0, separator);
const model = selection.slice(separator + 1);
if (providerId !== "provider2" || !["CLAUDE_5boy00", "claude-sonnet-5"].includes(model)) throw new Error("Selected route changed; re-inventory required.");
const output = new URL(model === "CLAUDE_5boy00"
  ? "../../../docs/plan/phase-1/C-real-provider-20261020.json"
  : "../../../docs/plan/phase-1/C-real-provider-sonnet-20261020.json", import.meta.url);
const configured = parseModelConfig({ providers: { [providerId]: raw.model.providers[providerId] } });
const original = configured.providers[providerId]!;
if (original.protocol !== "anthropic" || !original.models[model]) throw new Error("Explicit model lacks its existing Anthropic configuration.");
const secrets = Object.values(raw.model.providers).flatMap((value: unknown) => {
  const provider = value as { apiKey?: string; url?: string };
  return [provider.apiKey, provider.url].filter((item): item is string => typeof item === "string" && item.length > 0);
});
function redact(value: unknown): unknown {
  let text = JSON.stringify(value);
  for (const secret of secrets) text = text.split(secret).join("[REDACTED]");
  return JSON.parse(text.replace(/https?:\/\/[^\s"<>\\]+/g, "[REDACTED_URL]"));
}
const evidence: Record<string, unknown> = { startedAt: new Date().toISOString(), source, provider: providerId,
  model, protocol: original.protocol, defaultNegotiationEnabled: false, selectedMode: "snapshot",
  limits: { sends: 2, requestMaxRetries: 0, streamMaxRetries: 0, callTimeoutMs: 45000 }, runs: [] };
function save() { writeFileSync(output, JSON.stringify(redact(evidence), null, 2) + "\n"); }
save();
for (const kind of ["complete", "cancel"] as const) {
  const registry = new ModelInvocationProviderRegistry();
  const provider = { ...original, timeoutMs: 45000,
    retry: { ...original.retry, requestMaxRetries: 0, streamMaxRetries: 0 } };
  registry.register(createNativeModelInvocationProvider(provider));
  const observer = createNativeRouterUsageObserver({ statsConfig: { enabled: false } });
  const observations: unknown[] = [];
  const router = createRouterRuntime({ enabled: false, stats: { enabled: false } }, {
    modelInvoker: createRegistryRouterModelInvocationPort(registry), usageObserver: {
      ...observer, observeRequest(record) { observations.push(structuredClone(record)); observer.observeRequest(record); },
    },
  });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error("Acceptance call timeout")), 45000);
  const facts: ModelAttemptAccounting[] = [];
  const records: InvocationLogRecord[] = [];
  const pending: Promise<void>[] = [];
  const events: CanonicalModelEvent[] = [];
  const assembler = createModelMessageAssemblerState();
  const sessionId = `C-real-${kind}-${randomUUID()}`;
  const logicalCallId = randomUUID();
  let cancelledOnContent = false;
  const run: Record<string, unknown> = { kind, sessionId, logicalCallId,
    generation: registry.getProviderGeneration(providerId), supportedModes: router.getSupportedUsageModes!(providerId),
    startedAt: new Date().toISOString() };
  (evidence.runs as unknown[]).push(run);
  save();
  try {
    const request: CanonicalModelRequest = { provider: providerId, model, stream: true,
      maxOutputTokens: kind === "complete" ? 128 : 256,
      messages: [{ role: "user", content: [{ type: "text", text: kind === "complete"
        ? "Reply with exactly OK."
        : "Count from 1 to 100, spelling each number in English on a separate line." }] }] };
    for await (const event of router.execute({ provider: providerId, model, scenarioType: "explicit",
      isSubagent: false, orchestrating: false, resolvedFrom: "explicit", mutations: {} }, request, {
      sessionId, turnId: "real-acceptance", logicalCallId, workspaceId: "C-local-acceptance", usageMode: "snapshot",
      abortSignal: controller.signal, onAttemptAccounting: fact => facts.push(structuredClone(fact)),
      invocationLogSink: { stage() {}, append(record) {
        const work = Promise.resolve().then(() => { records.push(structuredClone(record)); });
        pending.push(work);
        return work;
      } },
    })) {
      events.push(structuredClone(event));
      applyModelEventToAssembler(assembler, event);
      if (kind === "cancel" && !cancelledOnContent && (event.type === "text_delta" || event.type === "thinking_delta")) {
        cancelledOnContent = true;
        controller.abort(new Error("Acceptance cancel after first content"));
      }
    }
  } catch (error) {
    run.error = { name: error instanceof Error ? error.name : "unknown", code: (error as { code?: string }).code };
  } finally {
    clearTimeout(timer);
    await Promise.all(pending);
    run.cancelledOnContent = cancelledOnContent;
    run.iterationSettled = true;
    run.remoteComputationStopped = "unverified";
    run.events = events;
    run.attempts = facts;
    run.assemblerUsageByAttempt = [...assembler.usageByAttempt];
    run.observations = observations;
    run.raw = records.map(record => ({ requestId: record.requestId, attempt: record.attempt,
      outcome: record.outcome, httpStatus: record.httpStatus, responseComplete: record.responseComplete,
      responseBody: record.responseBody }));
    run.endedAt = new Date().toISOString();
    await router.shutdown();
    await registry.dispose();
    run.registryDisposed = true;
    save();
    console.log(JSON.stringify(redact({ kind, selected: selection, facts, rawCount: records.length,
      httpStatus: records.map(record => record.httpStatus), cancelledOnContent,
      error: run.error, output: output.pathname })));
  }
  if (kind === "complete" && (facts.length !== 1 || facts[0]?.status !== "completed")) break;
}
evidence.endedAt = new Date().toISOString();
save();
