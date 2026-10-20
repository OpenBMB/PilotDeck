import type { CanonicalUsage, CanonicalUsageMode } from "../protocol/canonical.js";

export const NATIVE_SUPPORTED_USAGE_MODES: readonly CanonicalUsageMode[] = Object.freeze(["snapshot", "delta"]);

/** Copy explicit declarations; malformed or missing declarations stay unknown. */
export function copySupportedUsageModes(value: unknown): readonly CanonicalUsageMode[] | undefined {
  if (!Array.isArray(value) || !Array.from(value).every(mode => mode === "snapshot" || mode === "delta")) return undefined;
  return Object.freeze([...new Set<CanonicalUsageMode>(value)]);
}

export function applyCanonicalUsage(
  previous: CanonicalUsage | undefined,
  next: CanonicalUsage,
  mode: CanonicalUsageMode,
): CanonicalUsage {
  if (mode === "delta") return addUsage(previous ?? {}, next);
  return inheritUsage(previous ?? {}, next);
}

export function aggregateCanonicalUsage(values: Iterable<CanonicalUsage>): CanonicalUsage | undefined {
  let result: CanonicalUsage | undefined;
  for (const value of values) result = addUsage(result ?? {}, value);
  return result && Object.values(result).some(value => value !== undefined) ? result : undefined;
}

function inheritUsage(previous: CanonicalUsage, next: CanonicalUsage): CanonicalUsage {
  return {
    inputTokens: next.inputTokens ?? previous.inputTokens,
    outputTokens: next.outputTokens ?? previous.outputTokens,
    cacheReadTokens: next.cacheReadTokens ?? previous.cacheReadTokens,
    cacheWriteTokens: next.cacheWriteTokens ?? previous.cacheWriteTokens,
    totalTokens: next.totalTokens ?? previous.totalTokens,
    nativeCost: next.nativeCost ?? previous.nativeCost,
  };
}

function addUsage(previous: CanonicalUsage, next: CanonicalUsage): CanonicalUsage {
  return {
    inputTokens: add(previous.inputTokens, next.inputTokens),
    outputTokens: add(previous.outputTokens, next.outputTokens),
    cacheReadTokens: add(previous.cacheReadTokens, next.cacheReadTokens),
    cacheWriteTokens: add(previous.cacheWriteTokens, next.cacheWriteTokens),
    totalTokens: add(previous.totalTokens, next.totalTokens),
    nativeCost: add(previous.nativeCost, next.nativeCost),
  };
}

function add(previous: number | undefined, next: number | undefined): number | undefined {
  if (previous === undefined && next === undefined) return undefined;
  return (previous ?? 0) + (next ?? 0);
}
