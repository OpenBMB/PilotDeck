import assert from "node:assert/strict";
import test from "node:test";
import { buildOpenAIRequest } from "../../../src/model/providers/openai/request.js";
import type {
  CanonicalModelRequest,
  ModelDefinition,
  ProviderConfig,
} from "../../../src/model/protocol/canonical.js";

const request = {
  provider: "openai",
  model: "gpt-6-sol",
  messages: [{ role: "user", content: [{ type: "text", text: "hi" }] }],
} as CanonicalModelRequest;

const model = {
  id: "gpt-6-sol",
  capabilities: { maxOutputTokens: 2048 },
  multimodal: {},
} as ModelDefinition;

function provider(url: string): ProviderConfig {
  return {
    id: "openai",
    protocol: "openai",
    url,
    apiKey: "test",
    headers: {},
    models: {},
  };
}

test("official OpenAI requests use max_completion_tokens", () => {
  const body = buildOpenAIRequest(request, model, provider("https://api.openai.com/v1"));
  assert.equal(body.max_completion_tokens, 2048);
  assert.equal(body.max_tokens, undefined);
});

test("OpenAI-compatible providers keep max_tokens", () => {
  const body = buildOpenAIRequest(request, model, provider("https://api.deepseek.com/v1"));
  assert.equal(body.max_tokens, 2048);
  assert.equal(body.max_completion_tokens, undefined);
});

test("request maxOutputTokens overrides the model default", () => {
  const body = buildOpenAIRequest(
    { ...request, maxOutputTokens: 512 },
    model,
    provider("https://API.OPENAI.COM/v1"),
  );
  assert.equal(body.max_completion_tokens, 512);
  assert.equal(body.max_tokens, undefined);
});

test("lookalike hosts keep max_tokens", () => {
  const body = buildOpenAIRequest(request, model, provider("https://api.openai.com.example.test/v1"));
  assert.equal(body.max_tokens, 2048);
  assert.equal(body.max_completion_tokens, undefined);
});
