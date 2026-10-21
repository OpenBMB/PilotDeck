import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import type { ProviderSource } from "./E-sdk-provider-driver.js";

const envPath = "/Users/a1/Desktop/.env";
const model = "qwen3.6-flash-distill";

export type ServicePriceEvidence = Readonly<{
  source: string;
  observedAt: string;
  currency: "CNY";
  inputPerMillionUpper: number;
  outputPerMillionUpper: number;
  fixedPerRequestUpper: number;
  totalInputUpper: number;
  /** Must include the service's template/hidden/billing additions, not JSON length alone. */
  encodedInputUpper: (body: unknown) => Promise<number>;
}>;

export type AcceptedUnknownFee = Readonly<{
  mode: "user-accepted-unknown-fee";
  userDecision: "你就用吧，大大方方的用";
  budgetIntentCny: 100;
}>;

export type AuthorizedDesktopRoute = Readonly<{
  provider: string;
  model: string;
  protocol: NonNullable<ProviderSource["protocol"]>;
  url: string;
  sourceEvidence: string;
}>;

export function desktopLinuxRoutePlan(route: AuthorizedDesktopRoute, decision: AcceptedUnknownFee) {
  const plan = acceptedUnknownFeePlan(decision);
  assert.ok(route.provider.trim() && route.model.trim() && route.sourceEvidence.trim(), "explicit verified route required");
  assert.ok(["openai", "openai-responses", "anthropic", "google"].includes(route.protocol));
  const endpoint = new URL(route.url);
  assert.equal(endpoint.protocol, "https:");
  assert.ok(!endpoint.username && !endpoint.password && !endpoint.search && !endpoint.hash);
  return { route, ...plan, totalInputUpper: 131072 };
}

/** The named alternate file contains a key only; the route must be supplied from separate evidence. */
export function createDesktopAlternateLinuxM1Source(route: AuthorizedDesktopRoute, decision: AcceptedUnknownFee,
  fetchImpl: typeof fetch = fetch): Omit<ProviderSource, "mode" | "maxRequests" | "batchAdmission"> {
  const plan = desktopLinuxRoutePlan(route, decision);
  const env = parseEnv(readFileSync("/Users/a1/Desktop/.env_deepseek", "utf8"));
  const apiKey = env.PILOTDECK_MODEL_API_KEY?.trim();
  assert.ok(apiKey, "specified desktop alternate key required; no fallback");
  return { provider: route.provider, model: route.model, protocol: route.protocol, url: route.url, apiKey,
    fetch: fetchImpl, timeoutMs: 45000, maxOutputTokensPerRequest: 256,
    authorization: { provider: route.provider, model: route.model, serviceIdentity: route.sourceEvidence,
      serviceVersion: "explicit user-selected alternate route; current Linux tool packet",
      quotaEvidence: "user accepts unknown tariff under cumulative CNY100 budget intent; Linux packet permits at most two sends",
      quotaObservedAt: new Date().toISOString(), remainingRequests: 2, maxRequests: 2,
      maxInputTokens: plan.totalInputUpper, maxOutputTokens: 512, maxOutputTokensPerRequest: 256, retries: 0 },
    inputTokenUpperBound: plan.encodedInputUpper };
}

export function acceptedUnknownFeePlan(decision: AcceptedUnknownFee) {
  assert.equal(decision.mode, "user-accepted-unknown-fee");
  assert.equal(decision.userDecision, "你就用吧，大大方方的用");
  assert.equal(decision.budgetIntentCny, 100);
  return {
    totalInputUpper: 262144,
    quotaEvidence: "user explicitly accepts unknown route tariff; CNY100 budget intent, no proven cost upper bound; four-send cap",
    async encodedInputUpper(body: unknown) {
      const bytes = Buffer.byteLength(JSON.stringify(body), "utf8");
      assert.ok(bytes <= 65536, "short-input engineering byte cap exceeded");
      // This risk-accepted mode bounds encoded bytes, not service token or bill units.
      return bytes;
    },
  };
}

export function desktopProtocolPlan(protocol: "anthropic" | "google", candidate: "primary" | "alternative" = "primary") {
  assert.ok(protocol === "anthropic" || protocol === "google", "explicit authorized protocol required");
  assert.ok(candidate === "primary" || candidate === "alternative", "explicit catalog candidate required");
  return protocol === "anthropic"
    ? { protocol, model: candidate === "primary" ? "claude-sonnet-5" : "claude-sonnet-4-5-20250929",
      url: "https://llm-center.modelbest.co", catalogRecord: candidate === "primary" ? "CLAUDE_5x3ex6" : "CLAUDE_ruivhq" }
    : { protocol, model: candidate === "primary" ? "gemini-2.5-flash-lite" : "gemini-2.5-flash",
      url: "https://llm-center.modelbest.co/v1beta", catalogRecord: candidate === "primary" ? "GEMINI_g5uc5u" : "GEMINI_l1t24s" };
}

/** One explicitly selected proxy protocol; catalog references do not pin upstream channels. */
export function createDesktopProtocolM1Source(protocol: "anthropic" | "google", decision: AcceptedUnknownFee,
  fetchImpl: typeof fetch = fetch, candidate: "primary" | "alternative" = "primary"):
  Omit<ProviderSource, "mode" | "maxRequests" | "batchAdmission"> {
  const route = desktopProtocolPlan(protocol, candidate);
  const source = createDesktopM1Source(decision, fetchImpl);
  return { ...source, protocol: route.protocol, model: route.model, url: route.url,
    authorization: { ...source.authorization!, model: route.model,
      serviceVersion: `LLMCenter ${protocol} proxy protocol; catalog ${route.catalogRecord}, not an upstream channel pin`,
      quotaEvidence: "user accepts unknown tariff under cumulative CNY100 budget intent; this protocol packet permits one send",
      remainingRequests: 1, maxRequests: 1, maxInputTokens: 65536, maxOutputTokens: 256 } };
}

/** Explicit desktop source; reading/importing this module never sends a request. */
export function createDesktopM1Source(evidence: ServicePriceEvidence | AcceptedUnknownFee, fetchImpl: typeof fetch = fetch):
  Omit<ProviderSource, "mode" | "maxRequests" | "batchAdmission"> {
  let plan: { totalInputUpper: number; encodedInputUpper: (body: unknown) => Promise<number>; quotaEvidence: string };
  if ("mode" in evidence) {
    plan = acceptedUnknownFeePlan(evidence);
  } else {
    assert.ok(evidence.source.trim(), "service price evidence required; built-in estimate is not a tariff");
    assert.ok(Number.isFinite(Date.parse(evidence.observedAt)));
    assert.equal(evidence.currency, "CNY");
    for (const value of [evidence.inputPerMillionUpper, evidence.outputPerMillionUpper, evidence.fixedPerRequestUpper]) {
      assert.ok(Number.isFinite(value) && value >= 0);
    }
    assert.ok(Number.isSafeInteger(evidence.totalInputUpper) && evidence.totalInputUpper > 0);
    assert.equal(typeof evidence.encodedInputUpper, "function");
    const reservedCny = evidence.totalInputUpper * evidence.inputPerMillionUpper / 1e6
      + 1024 * evidence.outputPerMillionUpper / 1e6 + 4 * evidence.fixedPerRequestUpper;
    assert.ok(reservedCny <= 100, "four-send conservative reservation exceeds CNY100");
    plan = { ...evidence, quotaEvidence: "user approved cumulative CNY100; account sufficient; four-send cap, not queried account balance" };
  }
  const env = parseEnv(readFileSync(envPath, "utf8"));
  const apiKey = env.PILOTDECK_MODEL_API_KEY?.trim();
  assert.ok(apiKey, "desktop .env PILOTDECK_MODEL_API_KEY required; no fallback");
  return {
    provider: "LLMCenter", model, protocol: "openai", url: "https://llm-center.modelbest.co/v1", apiKey,
    fetch: fetchImpl, timeoutMs: 45000, maxOutputTokensPerRequest: 256,
    authorization: { provider: "LLMCenter", model, serviceIdentity: "LLMCenter desktop-env documented route",
      serviceVersion: "OpenAI Chat /v1/chat/completions; selected model metadata START 2026-10-21",
      quotaEvidence: plan.quotaEvidence,
      quotaObservedAt: new Date().toISOString(), remainingRequests: 4, maxRequests: 4,
      maxInputTokens: plan.totalInputUpper, maxOutputTokens: 1024, maxOutputTokensPerRequest: 256, retries: 0 },
    inputTokenUpperBound: plan.encodedInputUpper,
  };
}
