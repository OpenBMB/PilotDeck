/** 单次 run 的工具失败指纹、重复提示和一次宽限；不执行工具或发送事件。 */
import type { PilotDeckToolErrorResult, PilotDeckToolResult } from "../../../tool/index.js";

export const MAX_SAME_INVALID_FINGERPRINT = 3;

export const CIRCUIT_BREAKER_GRACE_PROMPT = [
  "Your last several tool calls all failed input validation with the same error.",
  "This may indicate a tool-side issue rather than a problem with your approach.",
  "Options: (1) try a different tool or different parameters,",
  "(2) explain the situation in text without calling tools,",
  "(3) if you believe the tool should work, try once more with corrected input.",
].join(" ");

export function buildInvalidFingerprint(results: PilotDeckToolResult[]): string {
  return results
    .filter(
      (result): result is PilotDeckToolErrorResult =>
        result.type === "error" && result.error.code === "invalid_tool_input",
    )
    .map((result) => `${result.toolName}::${result.error.message}`)
    .sort()
    .join("\n");
}

/** 同时识别批内重复错误和相邻批次的相同失败集合，供提示模型改变策略。 */
function detectRepeatedToolFailure(
  results: PilotDeckToolResult[],
  lastFingerprint: string | undefined,
): {
  currentFingerprint?: string;
  repeatedKeys: Set<string>;
} {
  const keys = buildToolFailureKeys(results);
  const fingerprint = keys.length > 0 ? keys.join("\n") : undefined;
  const repeatedKeys = findRepeatedValues(keys);
  if (fingerprint && fingerprint === lastFingerprint) {
    for (const key of keys) {
      repeatedKeys.add(key);
    }
  }
  if (!fingerprint) {
    return { repeatedKeys };
  }
  return {
    currentFingerprint: fingerprint,
    repeatedKeys,
  };
}

function buildToolFailureKeys(results: PilotDeckToolResult[]): string[] {
  return results
    .filter((result): result is PilotDeckToolErrorResult => result.type === "error")
    .map((result) => {
      const recovery = readRecoveryMetadata(result);
      return toolFailureKey(result, recovery);
    })
    .sort();
}

/** 将重复失败提示附到工具错误内容和恢复元数据中，随工具结果一起交回模型。 */
function annotateRepeatedToolFailures(
  results: PilotDeckToolResult[],
  repeatedKeys: Set<string>,
): PilotDeckToolResult[] {
  if (repeatedKeys.size === 0) {
    return results;
  }

  return results.map((result) => {
    if (result.type !== "error") {
      return result;
    }
    const recovery = readRecoveryMetadata(result);
    if (!repeatedKeys.has(toolFailureKey(result, recovery))) {
      return result;
    }
    const avoidRetryReason = typeof recovery?.avoidRetryReason === "string"
      ? recovery.avoidRetryReason
      : "The same tool, error code, and recovery class repeated. Retrying unchanged is likely to fail again.";
    const repeatedText =
      `\n\nRepeated failure: ${avoidRetryReason}\n` +
      "Change at least one of the tool, parameters, path, scope, permission path, or explain the blocker in text.";
    return {
      ...result,
      content: appendTextToFirstContent(result.content, repeatedText),
      metadata: {
        ...(result.metadata ?? {}),
        recovery: recovery
          ? {
            ...recovery,
            avoidRetryReason,
            repeatedFailure: true,
          }
          : {
            avoidRetryReason,
            repeatedFailure: true,
          },
      },
    };
  });
}

/** 此处按工具、错误码和恢复类别归类；与无效参数熔断器使用的错误文本指纹不同。 */
function toolFailureKey(
  result: PilotDeckToolErrorResult,
  recovery: Record<string, unknown> | undefined,
): string {
  return `${result.toolName}::${result.error.code}::${recovery?.failureClass ?? "unknown"}`;
}

function findRepeatedValues(values: string[]): Set<string> {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) {
      repeated.add(value);
    } else {
      seen.add(value);
    }
  }
  return repeated;
}

function appendTextToFirstContent(
  content: PilotDeckToolErrorResult["content"],
  suffix: string,
): PilotDeckToolErrorResult["content"] {
  const [first, ...rest] = content;
  if (!first) {
    return [{ type: "text", text: suffix.trimStart() }];
  }
  if (first.type !== "text") {
    return [{ type: "text", text: suffix.trimStart() }, first, ...rest];
  }
  return [{ ...first, text: `${first.text}${suffix}` }, ...rest];
}

function readRecoveryMetadata(result: PilotDeckToolErrorResult): Record<string, unknown> | undefined {
  const recovery = result.metadata?.recovery;
  return isRecord(recovery) ? recovery : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
export class ToolFailureRecovery {
  private lastInvalidFingerprint?: string;
  private invalidCount = 0;
  private usedGrace = false;
  private lastFailureFingerprint?: string;
  get repeatedInvalidCount(): number { return this.invalidCount; }
  annotate(results: PilotDeckToolResult[]): PilotDeckToolResult[] {
    const repeated = detectRepeatedToolFailure(results, this.lastFailureFingerprint);
    this.lastFailureFingerprint = repeated.currentFingerprint;
    return annotateRepeatedToolFailures(results, repeated.repeatedKeys);
  }
  observeInvalid(results: PilotDeckToolResult[]): "continue" | "prompt" | "stop" {
    const fingerprint = buildInvalidFingerprint(results);
    if (fingerprint === this.lastInvalidFingerprint) this.invalidCount++;
    else { this.invalidCount = 1; this.lastInvalidFingerprint = fingerprint; this.usedGrace = false; }
    if (this.invalidCount < MAX_SAME_INVALID_FINGERPRINT) return "continue";
    if (!this.usedGrace) { this.usedGrace = true; return "prompt"; }
    return "stop";
  }
  resetAfterNonInvalidBatch(results: PilotDeckToolResult[]): void {
    this.invalidCount = 0; this.lastInvalidFingerprint = undefined; this.usedGrace = false;
    if (!results.some(result => result.type === "error")) this.lastFailureFingerprint = undefined;
  }
}
