import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import test from "node:test";
import { parse } from "yaml";
import { createModelRuntime } from "../../src/model/ModelRuntime.js";
import { parseModelConfig } from "../../src/model/config/parseModelConfig.js";
import { networkFetchBytes } from "../../src/network/fetch.js";

test("W3 mapped real provider consumes bytes once and preabort sends nothing", { timeout: 50000 }, async () => {
  delete process.env.PILOTDECK_DUMP_REQUEST;
  const env = parseEnv(await readFile("/Users/a1/Desktop/.env_test", "utf8"));
  const apiKey = env.PILOTDECK_MODEL_API_KEY ?? env.OPENAI_API_KEY;
  assert.ok(apiKey, "Authorized environment credential is required");
  let configured: ReturnType<typeof parseModelConfig>;
  try {
    const raw = parse(await readFile("/Users/a1/.pilotdeck/pilotdeck.yaml", "utf8"));
    const original = raw.model?.providers?.provider2;
    assert.ok(original?.models?.["claude-sonnet-5"]);
    assert.ok(original.protocol === "anthropic");
    assert.ok(original.apiKey === apiKey);
    configured = parseModelConfig({ providers: { provider2: {
      ...original, apiKey, models: { "claude-sonnet-5": original.models["claude-sonnet-5"] },
      timeoutMs: 40000, retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
    } } });
  } catch {
    assert.fail("Authorized provider mapping or credential equality check failed; details omitted");
  }
  let sends = 0, status: number | undefined, consumedBytes = 0, textEvents = 0, terminalEvents = 0;
  let failed = false, preabortChecked = false, preabortSends = 0;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  const model = createModelRuntime(configured, {
    signal: controller.signal, streamTimeoutMs: 40000,
    fetch: async (input, init) => {
      const result = await networkFetchBytes(input, init, {
        timeoutMs: 40000, retry: { maxRetries: 0 },
        fetchImpl: async (url, options) => {
          assert.equal(sends, 0, "Only one actual HTTP send is permitted");
          sends++;
          const response = await fetch(url, options);
          status = response.status;
          return response;
        },
      });
      consumedBytes = result.bytes.byteLength;
      const aborted = new AbortController(); aborted.abort();
      await assert.rejects(networkFetchBytes(input, init, {
        signal: aborted.signal, timeoutMs: 40000, retry: { maxRetries: 0 },
        fetchImpl: async () => { preabortSends++; throw new Error("Preabort dispatched unexpectedly"); },
      }), { code: "network_abort" });
      preabortChecked = true;
      // Buffer only this bounded response; this does not certify live SSE timing.
      return new Response(result.bytes, {
        status: result.response.status,
        headers: { "content-type": result.response.headers.get("content-type") ?? "text/event-stream" },
      });
    },
  });
  try {
    for await (const event of model.stream({
      provider: "provider2", model: "claude-sonnet-5", stream: true, maxOutputTokens: 32,
      messages: [{ role: "user", content: [{ type: "text", text: "Reply with exactly OK. Do not use any tools." }] }],
    })) {
      if (event.type === "text_delta") textEvents++;
      if (event.type === "message_end") terminalEvents++;
      if (event.type === "error") failed = true;
    }
  } catch { failed = true; }
  finally { clearTimeout(timer); controller.abort(); }
  console.info(JSON.stringify({ provider: "provider2", model: "claude-sonnet-5", protocol: "anthropic",
    boundary: "networkFetchBytes", sends, status, consumedBytes, textEvents, terminalEvents,
    failed, preabortChecked, preabortSends, retries: 0, responseBodyPersisted: false, credentialsPersisted: false }));
  assert.equal(sends, 1); assert.equal(status, 200); assert.ok(consumedBytes > 0);
  assert.equal(failed, false, "Provider completion not confirmed; details omitted");
  assert.ok(textEvents > 0); assert.equal(terminalEvents, 1);
  assert.equal(preabortChecked, true); assert.equal(preabortSends, 0);
});
