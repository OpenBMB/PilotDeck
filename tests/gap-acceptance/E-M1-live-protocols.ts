import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createDesktopProtocolM1Source, createDesktopAlternateLinuxM1Source, desktopProtocolPlan } from "./C-M1-desktop-source.js";
import { createM1BatchAdmission } from "./C-M1-batch-admission.js";
import { runProviderDriver, redactProviderEvidence } from "./E-sdk-provider-driver.js";

assert.ok(process.argv[2] === "anthropic" || process.argv[2] === "google", "explicit authorized protocol required");
const protocol = process.argv[2] as "anthropic" | "google";
const candidate = process.argv[3] === "alternative" ? "alternative" : "primary";
const alternateKey = process.argv[3] === "--specified-alternate-key";
assert.ok(!alternateKey || protocol === "google", "alternate key packet only authorizes Google");
const evidence = await mkdtemp(`/tmp/pilotdeck-M1-a6f2fbcd8/evidence/E-M1-${protocol}-live-`);
process.env.E_ACCEPTANCE_EVIDENCE = evidence;
const decision = { mode: "user-accepted-unknown-fee" as const, userDecision: "你就用吧，大大方方的用" as const, budgetIntentCny: 100 as const };
const configured = alternateKey ? createDesktopAlternateLinuxM1Source({ ...desktopProtocolPlan("google"), provider: "LLMCenter",
  sourceEvidence: "user confirms specified desktop .env_deepseek key belongs to LLMCenter; Google catalog GEMINI_g5uc5u START" }, decision)
  : createDesktopProtocolM1Source(protocol, decision, fetch, candidate);
const source = alternateKey ? { ...configured, authorization: { ...configured.authorization!, remainingRequests: 1, maxRequests: 1,
  maxInputTokens: 65536, maxOutputTokens: 256, serviceVersion: "explicit alternate-key Google native protocol acceptance",
  quotaEvidence: "user-authorized single Google acceptance send under cumulative CNY100 unknown-fee intent" } } : configured;
const { model, authorization } = source;
try {
  const artifact = await runProviderDriver({ ...source, mode: "live", maxRequests: 1,
    batchAdmission: createM1BatchAdmission(authorization!) }, "text");
  assert.ok(artifact.events.some(e => e.type === "assistant.message" && e.text?.length));
  const summary = { evidence, protocol, model, credentialSource: alternateKey ? "desktop-env-deepseek" : "desktop-env-original", sends: artifact.rawSends.length,
    result: artifact.result.status, attempts: artifact.sends, originalGlobalFetchRestored: globalThis.fetch === source.fetch,
    boundary: "LLMCenter proxy protocol, not vendor-direct; all prior actual sends remain cumulative" };
  await writeFile(join(evidence, "summary.json"), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary));
} catch (error) {
  const summary = redactProviderEvidence({ evidence, protocol, model, status: "failed-stopped",
    error: error instanceof Error ? error.message : String(error) }, source);
  await writeFile(join(evidence, "summary.json"), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary)); process.exitCode = 1;
}
