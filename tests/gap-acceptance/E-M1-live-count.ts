import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { TokenAccountingRuntime } from "../../src/context/budget/TokenAccountingRuntime.js";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";

assert.equal(process.argv[2], "--execute-authorized-count", "explicit count execution flag required");
const evidence = await mkdtemp("/tmp/pilotdeck-M1-a6f2fbcd8/evidence/E-M1-live-count-");
const apiKey = parseEnv(readFileSync("/Users/a1/Desktop/.env", "utf8")).PILOTDECK_MODEL_API_KEY?.trim();
assert.ok(apiKey);
const model = "claude-sonnet-5";
const requests: unknown[] = [];
const runtime = new TokenAccountingRuntime({ cacheSize: 0, timeoutMs: 45000,
  modelConfig: parseModelConfig({ providers: { LLMCenter: { protocol: "anthropic",
    url: "https://llm-center.modelbest.co", apiKey, retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
    models: { [model]: {} } } } }),
  fetch: async (url, init) => {
    assert.equal(requests.length, 0, "one count POST only; no retry");
    assert.equal(new URL(String(url)).pathname, "/v1/messages/count_tokens");
    const record = { method: init?.method, path: new URL(String(url)).pathname,
      body: JSON.parse(String(init?.body)), signalPresent: !!init?.signal, httpStatus: null as number | null,
      signalAborted: false, responseBody: null as unknown };
    requests.push(record);
    init?.signal?.addEventListener("abort", () => { record.signalAborted = true; }, { once: true });
    const response = await fetch(url, init);
    record.httpStatus = response.status;
    record.responseBody = (await response.clone().text()).split(apiKey).join("[redacted]");
    return response;
  } });
const signal = new AbortController();
const startedAt = new Date().toISOString();
const result = await runtime.countRequestInput({ provider: "LLMCenter", model,
  messages: [{ role: "user", content: [{ type: "text", text: "Count this short input." }] }],
  maxOutputTokens: 256, stream: false }, { signal: signal.signal });
const artifact = { startedAt, endedAt: new Date().toISOString(), evidence, catalogRecord: "CLAUDE_5x3ex6",
  priorGenerationSends: 5, countPosts: requests.length, requests, result,
  billing: "unknown; provider token count is not generation usage or an actual bill",
  boundary: "same-account LLMCenter Anthropic-compatible count; not direct official-service certification" };
await writeFile(join(evidence, "count.json"), JSON.stringify(artifact, null, 2));
console.log(JSON.stringify(artifact));
