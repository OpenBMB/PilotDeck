import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { parse } from "yaml";
import { Dispatcher, getGlobalDispatcher, setGlobalDispatcher } from "undici";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { loadPilotConfig } from "../../src/pilot/config/loadPilotConfig.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { getPilotProjectChatDir } from "../../src/pilot/paths.js";

assert.ok(process.env.W6_ARTIFACT_ROOT);
const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, "default-provider-"));
let sends = 0;
let local: ReturnType<typeof createLocalGateway> | undefined;
const originalDispatcher = getGlobalDispatcher();
const sessions: string[] = [];
class OneSendDispatcher extends Dispatcher {
  dispatch(options: Dispatcher.DispatchOptions, handler: Dispatcher.DispatchHandler): boolean {
    assert.equal(sends, 0, "One-send cap; no second provider request is authorized");
    assert.equal(options.method, "POST");
    sends++;
    return originalDispatcher.dispatch(options, handler);
  }
}

try {
  const authorized = parseEnv(await readFile("/Users/a1/Desktop/.env_test", "utf8"));
  const key = (authorized.PILOTDECK_MODEL_API_KEY ?? authorized.OPENAI_API_KEY)?.trim();
  assert.ok(key, "Authorized provider credential is required");
  const model = "claude-sonnet-5";
  const original = parse(await readFile("/Users/a1/.pilotdeck/pilotdeck.yaml", "utf8")).model?.providers?.provider2;
  assert.ok(original?.models?.[model]);
  assert.equal(original.protocol, "anthropic");
  assert.equal(original.apiKey === key, true, "Route must match the authorized credential");
  const endpoint = new URL(original.url);
  assert.equal(endpoint.username, "");
  assert.equal(endpoint.password, "");
  assert.equal(endpoint.search, "");
  const config = {
    schemaVersion: 1,
    agent: { model: `w6/${model}`, maxContextTokens: 32768, maxOutputTokens: 128 },
    extension: { builtinPluginsEnabled: { funasr: false } },
    router: { enabled: true, tokenSaver: { enabled: false }, zeroUsageRetry: { enabled: false }, stats: { enabled: true } },
    model: { providers: { w6: { protocol: original.protocol, url: original.url, apiKey: "${W6_MODEL_API_KEY}",
      timeoutMs: 40000, retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
      models: { [model]: original.models[model] } } } },
  };
  const raw = JSON.stringify(config);
  assert.equal(raw.includes(key), false);
  await writeFile(join(root, "pilotdeck.yaml"), raw);
  const env = { PILOT_HOME: root, PILOTDECK_STORAGE_ROOT: join(root, "audit"),
    PILOTDECK_TELEMETRY_DISABLED: "1", W6_MODEL_API_KEY: key };
  const snapshot = loadPilotConfig({ projectRoot: root, env });
  assert.equal(snapshot.config.model.providers.w6?.credentialSource, "environment");
  assert.equal(snapshot.config.model.providers.w6?.apiKey, key);
  assert.equal(snapshot.config.model.providers.w6?.retry?.requestMaxRetries, 0);
  assert.equal(snapshot.config.model.providers.w6?.retry?.streamMaxRetries, 0);
  setGlobalDispatcher(new OneSendDispatcher());
  local = createLocalGateway({ projectRoot: root, pilotHome: root, fallbackProjectRoot: root, env,
    nativeSessionStorage: {
      getProjectChatDir: input => getPilotProjectChatDir(input.projectRoot, input.pilotHome),
      createSessionStorage(input) { sessions.push(input.sessionId); return createAgentProjectSessionStorage(input); },
    },
  });
  const response = await local.getPublicHostCapabilities().call("model_stream", {
    requestId: "W6-default-provider-one", modelId: `w6/${model}`, budget: { timeoutMs: 50000 },
    request: { provider: "w6", model, messages: [{ role: "user", content: [{ type: "text", text: "Reply with W6_OK only." }] }], maxOutputTokens: 128 },
  }, { principal: { pilotDeckUserId: "w6", tenantId: "w6-owned", actorUserId: "w6-author" } });
  assert.equal(response.status, 200);
  let text = "", ended = false;
  for await (const event of response.body as AsyncIterable<{ type: string; text?: string }>) {
    if (event.type === "text_delta") text += event.text ?? "";
    if (event.type === "message_end") ended = true;
  }
  assert.match(text, /W6_OK/);
  assert.equal(ended, true);
  assert.equal(sends, 1);
  assert.equal(sessions.length, 1);
  await local.dispose();
  const cold = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: sessions[0]! });
  try {
    const restored = await cold.restore();
    const facts = restored.entries.filter(entry => entry.type === "model_invocation_settled");
    assert.equal(facts.length, 1);
    assert.equal(facts[0]!.accounting.attempts.length, 1);
    assert.equal(facts[0]!.accounting.attempts[0]!.model, model);
    console.log(JSON.stringify({ status: "EVIDENCE_READY", scenario: "default native production factory via public model_stream",
      modelFactoryOverride: false, providerFactoryOverride: false, transportResponseOverride: false,
      credentialSource: "environment", credentialPersisted: false, sends, retries: 0,
      terminal: ended, exactMarker: text.includes("W6_OK"), settlements: facts.length,
      attempts: facts[0]!.accounting.attempts.length, coldRestore: true, independentAcceptance: false }));
  } finally { await cold.dispose(); }
} catch (error) {
  console.log(JSON.stringify({ status: "FAILED", sends, failureName: error instanceof Error ? error.name : typeof error,
    rawErrorOmitted: true, retryAuthorized: false }));
  process.exitCode = 1;
} finally {
  try { await local?.dispose(); }
  finally { setGlobalDispatcher(originalDispatcher); await rm(root, { recursive: true, force: true }); }
}
