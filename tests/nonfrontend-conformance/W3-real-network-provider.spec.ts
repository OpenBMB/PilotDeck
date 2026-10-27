import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import test from "node:test";
import { networkFetch } from "../../src/network/fetch.js";

test("W3 real authenticated provider GET completes and preabort sends zero additional requests", async () => {
  const env = parseEnv(await readFile("/Users/a1/Desktop/.env_test", "utf8"));
  const token = env.OPENAI_API_KEY;
  assert.ok(token, "Required provider credential is not configured");
  const response = await networkFetch("https://api.openai.com/v1/models", {
    headers: { authorization: `Bearer ${token}` },
  }, { timeoutMs: 20000, retry: { maxRetries: 0 } });
  const status = response.status;
  await response.body?.cancel();
  console.info(JSON.stringify({ provider: "openai", operation: "GET /v1/models", status, retries: 0, responseBodyPersisted: false }));
  assert.equal(status, 200, `Provider GET status ${status}; response body intentionally omitted`);
  const controller = new AbortController(); controller.abort(new Error("W3 preabort"));
  await assert.rejects(networkFetch("https://api.openai.com/v1/models", {}, { signal: controller.signal, retry: { maxRetries: 0 } }), /W3 preabort/);
});
