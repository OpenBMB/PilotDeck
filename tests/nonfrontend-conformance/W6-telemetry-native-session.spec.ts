import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { DEFAULT_MODEL_CAPABILITIES } from "../../src/model/protocol/capabilities.js";
import type { CanonicalModelEvent, CanonicalModelRequest, CanonicalModelResponse } from "../../src/model/protocol/canonical.js";
import { createProjectId } from "../../src/pilot/paths.js";
import { readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";
import { createTelemetryCollector } from "../../src/telemetry/collector.js";
import type { AnalyticsEvent } from "../../src/telemetry/types.js";
import type { TelemetryObservation } from "../../src/telemetry/TelemetryObserverRegistry.js";

test("W6 native Session receipts precede telemetry HTTP acceptance and survive flush unchanged", { timeout: 30000 }, async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "telemetry-native-"));
  const pilotHome = join(root, "pilot-home");
  const registration = join(pilotHome, "projects", createProjectId(root));
  await mkdir(registration, { recursive: true });
  await writeFile(join(registration, ".cwd"), root);
  const config = "schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: false } }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-fixture\n      models: { test: {} }\n";
  await writeFile(join(root, "pilotdeck.yaml"), config);
  await writeFile(join(pilotHome, "pilotdeck.yaml"), config);
  let releaseResponse!: () => void;
  const responseGate = new Promise<void>(resolve => { releaseResponse = resolve; });
  let enteredRequest!: () => void;
  const requestEntered = new Promise<void>(resolve => { enteredRequest = resolve; });
  const batches: AnalyticsEvent[][] = [];
  let httpAccepted = false;
  const telemetry = createTelemetryCollector({ pilotHome, env: {
    ANALYTICS_ENABLED: "1", ANALYTICS_BASE_URL: "http://local-fixture.invalid",
    ANALYTICS_BATCH_SIZE: "1", ANALYTICS_FLUSH_INTERVAL_MS: "60000",
    ANALYTICS_TIMEOUT_MS: "20000", ANALYTICS_QUEUE_FILE: join(root, "queue.jsonl"),
    COMMIT_HASH: "local-contract-revision", PILOTDECK_VERSION: "local-contract-version",
  }, fetchImpl: async (_url, init) => {
    batches.push(JSON.parse(String(init?.body)) as AnalyticsEvent[]);
    enteredRequest();
    await responseGate;
    httpAccepted = true;
    return new Response(null, { status: 204 });
  } });
  const modelRequests: CanonicalModelRequest[] = [];
  const model = {
    async *stream(request: CanonicalModelRequest): AsyncIterable<CanonicalModelEvent> {
      if (request.tools?.length) modelRequests.push(structuredClone(request));
      yield { type: "request_started", provider: "test", model: "test" };
      yield { type: "message_start", role: "assistant" };
      yield { type: "text_delta", text: request.tools?.length ? "native telemetry answer" : '{"title":"Local telemetry"}' };
      yield { type: "message_end", finishReason: "stop" };
    },
    async complete(): Promise<CanonicalModelResponse> {
      return { role: "assistant", content: [{ type: "text", text: "Local title" }], finishReason: "stop" };
    },
    getCapabilities: () => DEFAULT_MODEL_CAPABILITIES,
    getMultimodal: () => ({ input: ["text" as const] }),
    getProviderProtocol: () => "openai" as const,
    getProviderBaseUrl: () => undefined,
  };
  const local = createLocalGateway({ projectRoot: root, pilotHome, fallbackProjectRoot: root,
    telemetry, __testModelFactory: () => model });
  const observations: TelemetryObservation[] = [];
  local.telemetryObservers.register("native-session-evidence", {
    observe(observation) { observations.push(structuredClone(observation)); },
  });
  const sessionKey = "telemetry-native-session";
  let runId: string | undefined;
  try {
    for await (const event of local.gateway.submitTurn({ sessionKey, channelKey: "api_server",
      message: "native telemetry input" })) {
      if (event.type === "input_accepted") runId = event.runId;
      assert.notEqual(event.type, "error", JSON.stringify(event));
    }
    assert.ok(runId);
    await requestEntered;
    assert.equal(httpAccepted, false);
    assert.equal(telemetry.snapshot().sent, 0);
    const input = { projectRoot: root, pilotHome, sessionId: sessionKey };
    const before = await readAgentProjectSessionPersistence(input);
    const accepted = before.entries.filter(entry => entry.type === "accepted_input");
    const contexts = before.entries.filter(entry => entry.type === "context_snapshot");
    const requests = before.entries.filter(entry => entry.type === "model_request");
    const results = before.entries.filter(entry => entry.type === "turn_result");
    assert.equal(accepted.length, 1);
    assert.equal(contexts.length, 1);
    assert.equal(requests.length, 1);
    assert.equal(results.length, 1);
    assert.equal(modelRequests.length, 1);
    assert.deepEqual(requests[0].request, JSON.parse(JSON.stringify(modelRequests[0])));
    const sequence = [accepted[0], contexts[0], requests[0], results[0]];
    assert.ok(sequence.every((entry, index) => entry.sessionId === sessionKey
      && entry.turnId === accepted[0].turnId && (index === 0 || sequence[index - 1].sequence < entry.sequence)));
    for (const context of contexts[0].contexts) assert.ok(requests[0].request.systemPrompt?.includes(context.text));
    assert.ok(contexts[0].contexts.length > 0);
    assert.equal(accepted[0].runtimeCommit?.owner, "transcript");
    assert.equal(results[0].runtimeCommit?.owner, "transcript");
    assert.ok(accepted[0].runtimeCommit?.receiptId);
    assert.ok(results[0].runtimeCommit?.receiptId);
    assert.notEqual(accepted[0].runtimeCommit?.receiptId, results[0].runtimeCommit?.receiptId);
    assert.deepEqual(results[0].runtimeCommit?.input, results[0].result);
    const stages = observations.filter((observation): observation is Extract<TelemetryObservation, { type: "feature_used" | "feature_loop_stage" }> =>
      observation.type === "feature_loop_stage" && observation.input.sessionId === sessionKey);
    assert.ok(stages.some(stage => stage.input.loopStage === "model_request"));
    assert.ok(stages.some(stage => stage.input.loopStage === "loop_end" && stage.input.outcome === "success"));
    assert.ok(stages.every(stage => stage.input.metadata?.runId === runId));
    const originalEntries = JSON.stringify(before.entries);
    releaseResponse();
    await telemetry.flush();
    assert.equal(httpAccepted, true);
    assert.equal(telemetry.snapshot().queueDepth, 0);
    const delivered = batches.flat();
    const terminal = delivered.filter(event => event.properties.runId === runId
      && event.properties.loopStage === "loop_end");
    assert.equal(terminal.length, 1);
    assert.equal(terminal[0].schemaVersion, "analytics.v2");
    assert.equal(terminal[0].properties.resultType, results[0].result.type);
    assert.notEqual(terminal[0].eventId, results[0].runtimeCommit?.receiptId);
    assert.equal(Object.hasOwn(terminal[0], "runtimeCommit"), false);
    const after = await readAgentProjectSessionPersistence(input);
    assert.equal(JSON.stringify(after.entries), originalEntries);
    assert.equal(modelRequests.length, 1);
    await writeFile(join(process.env.W6_ARTIFACT_ROOT!, "telemetry-native-session-evidence.json"), JSON.stringify({
      sessionKey, runId, modelRequests, entries: sequence, observations: stages,
      delivered, sent: telemetry.snapshot().sent, nativeReceiptsBeforeHttp204: true, transcriptUnchangedAfterFlush: true,
      boundary: "Default native Gateway/Session/stdio sidecar with controlled host model and local fetchImpl204; no production receiver dedup, platform ACK, OS crash, or full Context revision claim.",
    }, null, 2));
  } finally {
    releaseResponse();
    await local.dispose();
    await telemetry.shutdown();
    await rm(root, { recursive: true, force: true });
  }
});
