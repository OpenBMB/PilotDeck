import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { parse } from "yaml";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createModelRuntime } from "../../src/model/ModelRuntime.js";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { getPilotProjectChatDir } from "../../src/pilot/paths.js";
import { ModelProviderError } from "../../src/model/protocol/errors.js";

assert.ok(process.env.W6_ARTIFACT_ROOT);
const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, "provider-public-"));
const env = parseEnv(await readFile("/Users/a1/Desktop/.env_test", "utf8"));
const key = (env.PILOTDECK_MODEL_API_KEY ?? env.OPENAI_API_KEY)?.trim();
assert.ok(key, "Authorized provider credential is required");
const model = "claude-sonnet-5";
const original = parse(await readFile("/Users/a1/.pilotdeck/pilotdeck.yaml", "utf8")).model?.providers?.provider2;
assert.ok(original?.models?.[model]); assert.equal(original.protocol, "anthropic");
assert.equal(original.apiKey === key, true, "Existing route must match authorized credential");
const provider = { protocol: "anthropic", url: "https://unused.invalid", apiKey: "process-only",
  timeoutMs: 45000, retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
  models: { [model]: { capabilities: { supportsStreaming: true, supportsToolUse: true } } } };
const config = { schemaVersion: 1, agent: { model: `w6/${model}`, maxContextTokens: 32768, maxOutputTokens: 128 },
  extension: { builtinPluginsEnabled: { funasr: false } },
  router: { enabled: true, tokenSaver: { enabled: false }, zeroUsageRetry: { enabled: false }, stats: { enabled: true } },
  model: { providers: { w6: provider } } };
await writeFile(join(root, "pilotdeck.yaml"), JSON.stringify(config));
const nativeConfig = parseModelConfig({ providers: { w6: { ...original, apiKey: key,
  models: { [model]: original.models[model] }, timeoutMs: 40000,
  retry: { requestMaxRetries: 0, streamMaxRetries: 0 } } } });
let sends = 0;
let httpStatus: number | undefined;
const sessions: string[] = [];
const local = createLocalGateway({ projectRoot: root, pilotHome: root, fallbackProjectRoot: root,
  env: { PILOT_HOME: root, PILOTDECK_STORAGE_ROOT: join(root, "audit"), PILOTDECK_TELEMETRY_DISABLED: "1" },
  nativeSessionStorage: {
    getProjectChatDir: input => getPilotProjectChatDir(input.projectRoot, input.pilotHome),
    createSessionStorage(input) { sessions.push(input.sessionId); return createAgentProjectSessionStorage(input); },
  },
  __testModelFactory: () => createModelRuntime(nativeConfig, {
    retryPolicy: { decide: () => ({ maxRetries: 0, delayMs: 0 }) },
    fetch: async (url, init) => { assert.equal(sends, 0, "One-send cap"); sends++;
      const response = await fetch(url, init); httpStatus = response.status; return response; },
  }),
});
let status = "FAILED", failureName: string | undefined;
try {
  const response = await local.getPublicHostCapabilities().call("model_stream", {
    requestId: "W6-authorized-provider-one", modelId: `w6/${model}`,
    budget: { timeoutMs: 50000 }, request: { provider: "w6", model,
      messages: [{ role: "user", content: [{ type: "text", text: "Reply with W6_OK only." }] }], maxOutputTokens: 128 },
  }, { principal: { pilotDeckUserId: "w6", tenantId: "w6-owned", actorUserId: "w6-author" } });
  assert.equal(response.status, 200);
  let text = "", ended = false;
  for await (const event of response.body as AsyncIterable<any>) {
    if (event.type === "text_delta") text += event.text;
    if (event.type === "message_end") ended = true;
  }
  assert.match(text, /W6_OK/); assert.equal(ended, true); assert.equal(sends, 1); assert.equal(sessions.length, 1);
  await local.dispose();
  const cold = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: sessions[0]! });
  let attempts = 0, settlements = 0;
  try {
    const restored = await cold.restore();
    const facts = restored.entries.filter(entry => entry.type === "model_invocation_settled");
    settlements = facts.length; assert.equal(settlements, 1);
    attempts = facts[0]!.accounting.attempts.length; assert.equal(attempts, 1);
    assert.equal(facts[0]!.accounting.attempts[0]!.model, model);
  } finally { await cold.dispose(); }
  status = "EVIDENCE_READY";
  console.log(JSON.stringify({ status, scenario: "W6 public model_stream real provider and cold native accounting",
    sends, settlements, attempts, terminal: ended, exactMarker: text.includes("W6_OK"), retries: 0,
    credentials: "process-only; no credential configuration written", independentAcceptance: false }));
} catch (error) {
  failureName = error instanceof Error ? error.name : typeof error;
  const canonical = error instanceof ModelProviderError ? error.error : undefined;
  console.log(JSON.stringify({ status, sends, httpStatus, failureName,
    canonicalCode: canonical?.code, canonicalStatus: canonical?.status,
    interruption: canonical?.streamInterruption?.phase, rawErrorOmitted: true, retries: 0 }));
  process.exitCode = 1;
} finally { await local.dispose(); await rm(root, { recursive: true, force: true }); }
