import type { CanonicalUsage } from "../../model/index.js";
import { lookupModelPricingWithSource, type RouterModelPricingMap } from "../utils/modelPricing.js";

/** 统计与预算共享的纯计价；与统计持久化开关无关。 */
export function priceUsage(usage: CanonicalUsage, provider: string, model: string, prices?: RouterModelPricingMap) {
  if (typeof usage.nativeCost === "number" && Number.isFinite(usage.nativeCost) && usage.nativeCost >= 0) {
    return { breakdown: { input: 0, output: 0, cacheRead: 0, total: usage.nativeCost }, source: "provider_reported" as const };
  }
  const result = lookupModelPricingWithSource(provider, model, prices);
  const pricing = result.pricing;
  const input = ((usage.inputTokens ?? 0) / 1e6) * (pricing.input ?? 0);
  const output = ((usage.outputTokens ?? 0) / 1e6) * (pricing.output ?? 0);
  const cacheRead = ((usage.cacheReadTokens ?? 0) / 1e6) * (pricing.cacheRead ?? 0);
  const cacheWrite = ((usage.cacheWriteTokens ?? 0) / 1e6) * (pricing.input ?? 0);
  return { breakdown: { input, output, cacheRead, total: input + output + cacheRead + cacheWrite }, source: result.source };
}
