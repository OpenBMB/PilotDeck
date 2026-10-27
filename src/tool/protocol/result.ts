import type {
  CanonicalToolResultBlock,
  CanonicalToolResultContentBlock,
} from "../../model/index.js";
import { isPilotDeckToolError, type PilotDeckToolError } from "./errors.js";
import { isToolResultRecord as isRecord, isToolResultCount as isByteCount, isToolResultImage } from "./resultFields.js";
import type { PilotDeckToolCall, PilotDeckToolResultContent, PilotDeckToolSupplementalMessage } from "./types.js";

export type PilotDeckToolSuccessResult = {
  type: "success";
  toolCallId: string;
  toolName: string;
  content: PilotDeckToolResultContent[];
  supplementalMessages?: PilotDeckToolSupplementalMessage[];
  data?: unknown;
  metadata?: Record<string, unknown>;
  startedAt: string;
  completedAt: string;
};

export type PilotDeckToolErrorResult = {
  type: "error";
  toolCallId: string;
  toolName: string;
  error: PilotDeckToolError;
  content: PilotDeckToolResultContent[];
  supplementalMessages?: PilotDeckToolSupplementalMessage[];
  metadata?: Record<string, unknown>;
  startedAt: string;
  completedAt: string;
};

export type PilotDeckToolResult = PilotDeckToolSuccessResult | PilotDeckToolErrorResult;

export type PilotDeckToolResultSizeMetadata = {
  truncated?: boolean;
  originalBytes?: number;
  returnedBytes?: number;
  persistedPath?: string;
};

export function isPilotDeckToolResultContent(value: unknown): value is PilotDeckToolResultContent {
  if (!isRecord(value)) return false;
  switch (value.type) {
    case "text": return typeof value.text === "string";
    case "json": return "value" in value;
    case "image":
      return isToolResultImage(value);
    case "pdf":
      return value.mimeType === "application/pdf" && typeof value.data === "string" && isByteCount(value.bytes)
        && (value.pages === undefined || isByteCount(value.pages));
    case "file":
      return typeof value.path === "string"
        && (value.mimeType === undefined || typeof value.mimeType === "string")
        && (value.description === undefined || typeof value.description === "string");
    default: return false;
  }
}

export function isPilotDeckToolResult(value: unknown): value is PilotDeckToolResult {
  if (!isRecord(value) || (value.type !== "success" && value.type !== "error")) return false;
  if (typeof value.toolCallId !== "string" || typeof value.toolName !== "string"
    || typeof value.startedAt !== "string" || typeof value.completedAt !== "string"
    || !Array.isArray(value.content) || !Array.from(value.content).every(isPilotDeckToolResultContent)) return false;
  if (value.type === "error" && !isPilotDeckToolError(value.error)) return false;
  if (value.supplementalMessages !== undefined && (!Array.isArray(value.supplementalMessages)
    || !Array.from(value.supplementalMessages).every(message => isRecord(message) && message.role === "user"
      && Array.isArray(message.content) && Array.from(message.content).every(isPilotDeckToolResultContent)
      && (message.isMeta === undefined || typeof message.isMeta === "boolean")))) return false;
  if (value.metadata !== undefined) {
    if (!isRecord(value.metadata)) return false;
    const metadata = value.metadata;
    if ((metadata.originalBytes !== undefined && !isByteCount(metadata.originalBytes))
      || (metadata.returnedBytes !== undefined && !isByteCount(metadata.returnedBytes))
      || (metadata.truncated !== undefined && typeof metadata.truncated !== "boolean")
      || (metadata.persistedPath !== undefined && typeof metadata.persistedPath !== "string")) return false;
  }
  return true;
}

/** Validate declared payload fields; data, cause and extension metadata remain opaque. */
export function assertPilotDeckToolResult(
  value: unknown,
  call?: Pick<PilotDeckToolCall, "id">,
): asserts value is PilotDeckToolResult {
  if (!isPilotDeckToolResult(value)) throw new Error("Invalid tool result payload.");
  if (call && value.toolCallId !== call.id) {
    throw new Error(`Tool result does not match tool call ${call.id}.`);
  }
}

export function assertPilotDeckToolResults(
  value: unknown,
  calls: readonly Pick<PilotDeckToolCall, "id">[],
): asserts value is PilotDeckToolResult[] {
  if (!Array.isArray(value) || value.length !== calls.length) {
    throw new Error("Invalid tool results: expected one result for every tool call.");
  }
  for (const [index, call] of calls.entries()) assertPilotDeckToolResult(value[index], call);
}

const EMPTY_TOOL_OUTPUT = "Tool completed with no output.";

export function contentToText(content: PilotDeckToolResultContent): string {
  switch (content.type) {
    case "text":
      return content.text;
    case "json":
      return JSON.stringify(content.value);
    case "image":
      return `[Image: ${content.mimeType}, ${content.data.length} base64 characters]`;
    case "pdf":
      return `[PDF: ${content.mimeType}, ${content.data.length} base64 characters${content.pages ? `, ${content.pages} pages` : ""}]`;
    case "file":
      return `[File: ${content.path}${content.mimeType ? `, ${content.mimeType}` : ""}${
        content.description ? `, ${content.description}` : ""
      }]`;
  }
}

export function toCanonicalToolResultBlock(result: PilotDeckToolResult): CanonicalToolResultBlock {
  const contentBlocks = result.content.map(toCanonicalToolResultContentBlock);

  return {
    type: "tool_result",
    toolCallId: result.toolCallId,
    isError: result.type === "error" || undefined,
    content: contentBlocks.length > 0 ? contentBlocks : [{ type: "text", text: EMPTY_TOOL_OUTPUT }],
    raw: sanitizeToolResultRaw(result),
  };
}

function sanitizeToolResultRaw(result: PilotDeckToolResult): unknown {
  return {
    ...result,
    content: result.content.map(sanitizeRawContent),
    ...(result.supplementalMessages
      ? {
          supplementalMessages: result.supplementalMessages.map((message) => ({
            ...message,
            content: message.content.map(sanitizeRawContent),
          })),
        }
      : {}),
  };
}

function sanitizeRawContent(content: PilotDeckToolResultContent): unknown {
  const kind = (content as { type?: unknown }).type;
  if (kind === "image" || kind === "pdf" || kind === "audio") {
    const { data: _omitted, ...rest } = content as Record<string, unknown>;
    return rest;
  }

  return content;
}

function toCanonicalToolResultContentBlock(
  content: PilotDeckToolResultContent,
): CanonicalToolResultContentBlock {
  if (content.type === "image") {
    return {
      type: "image",
      source: "base64",
      data: content.data,
      mimeType: content.mimeType,
      bytes: content.bytes,
      detail: content.detail,
    };
  }

  if (content.type === "pdf") {
    return {
      type: "pdf",
      source: "base64",
      data: content.data,
      mimeType: content.mimeType,
      bytes: content.bytes,
      pages: content.pages,
    };
  }

  return {
    type: "text",
    text: contentToText(content),
  };
}

export function estimateResultContentBytes(content: PilotDeckToolResultContent[]): number {
  return content.reduce((total, item) => {
    switch (item.type) {
      case "image":
      case "pdf":
        return total + item.data.length;
      default:
        return total + Buffer.byteLength(contentToText(item), "utf8");
    }
  }, 0);
}

export function applyResultSizeLimit(
  content: PilotDeckToolResultContent[],
  maxBytes: number | undefined,
): { content: PilotDeckToolResultContent[]; metadata?: PilotDeckToolResultSizeMetadata } {
  if (maxBytes === undefined || maxBytes < 0) {
    return { content };
  }

  if (content.some((item) => item.type === "image" || item.type === "pdf")) {
    return {
      content,
      metadata: {
        originalBytes: estimateResultContentBytes(content),
      },
    };
  }

  const originalBytes = estimateResultContentBytes(content);
  if (originalBytes <= maxBytes) {
    return { content };
  }

  const suffix = "\n[Tool output truncated: head and tail shown.]";
  const suffixBytes = Buffer.byteLength(suffix, "utf8");
  const budget = Math.max(0, maxBytes - suffixBytes);
  const text = content.map(contentToText).join("\n");
  const truncatedText = headTailTruncateUtf8(text, budget) + suffix;
  const returnedBytes = Buffer.byteLength(truncatedText, "utf8");

  return {
    content: [{ type: "text", text: truncatedText }],
    metadata: {
      truncated: true,
      originalBytes,
      returnedBytes,
    },
  };
}

function truncateUtf8(value: string, maxBytes: number): string {
  const bytes = Buffer.from(value, "utf8");
  if (bytes.byteLength <= maxBytes) {
    return value;
  }

  return bytes.subarray(0, maxBytes).toString("utf8").replace(/\uFFFD$/u, "");
}

function headTailTruncateUtf8(value: string, maxBytes: number): string {
  if (Buffer.byteLength(value, "utf8") <= maxBytes) {
    return value;
  }
  if (maxBytes <= 64) {
    return truncateUtf8(value, maxBytes);
  }

  const separator = "\n... [middle omitted] ...\n";
  const separatorBytes = Buffer.byteLength(separator, "utf8");
  const contentBudget = Math.max(0, maxBytes - separatorBytes);
  const headBudget = Math.ceil(contentBudget / 2);
  const tailBudget = Math.floor(contentBudget / 2);
  const head = truncateUtf8(value, headBudget);
  const tail = truncateUtf8FromEnd(value, tailBudget);
  return `${head}${separator}${tail}`;
}

function truncateUtf8FromEnd(value: string, maxBytes: number): string {
  const bytes = Buffer.from(value, "utf8");
  if (bytes.byteLength <= maxBytes) {
    return value;
  }

  let start = Math.max(0, bytes.byteLength - maxBytes);
  while (start < bytes.byteLength && (bytes[start] & 0b11000000) === 0b10000000) {
    start += 1;
  }
  return bytes.subarray(start).toString("utf8").replace(/^\uFFFD/u, "");
}
