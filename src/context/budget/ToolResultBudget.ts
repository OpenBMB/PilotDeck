import { basename, dirname, extname, isAbsolute, relative, resolve } from "node:path";
import type {
  CanonicalContentBlock,
  CanonicalMessage,
  CanonicalMediaReferenceBlock,
  CanonicalPdfBlock,
  CanonicalToolResultBlock,
  CanonicalToolResultContentBlock,
  CanonicalToolResultReferenceBlock,
} from "../../model/index.js";
import { flattenToolResultBlockText } from "../../model/index.js";
import type { ToolResultArtifactStorage } from "../../session/artifacts/ToolResultArtifactStorage.js";
import { countTokens } from "./tokenizer.js";
import { createNodeToolResultSpillPort, type ToolResultSpillPort } from "./ToolResultSpillPort.js";
import { logCaughtError } from "../../session/diagnostics/catchLog.js";

/** Default model-visible text cap for inline tool results. */
export const DEFAULT_MAX_RESULT_SIZE_TOKENS = 10_000;
/** Byte safety cap used as a cheap guardrail before tokenization can dominate. */
export const DEFAULT_MAX_RESULT_SIZE_CHARS = 200_000;
/** Inline preview length included alongside the persisted reference. */
export const PREVIEW_SIZE_BYTES = 12_000;

const EXACT_TOKEN_COUNT_MAX_BYTES = 40_000;
const TOKEN_ESTIMATE_SAMPLE_BYTES = 6_000;

export type ToolResultBudgetState = {
  replacements: Map<string, ToolResultReplacementRecord>;
  nextReadFileAliasIndex?: number;
};

export type ToolResultReplacementRecord = {
  toolCallId: string;
  isError?: boolean;
  path: string;
  readFilePath?: string;
  originalBytes: number;
  preview: string;
  mimeType?: string;
  reason: string;
};

export type MediaReplacementRecord = {
  id: string;
  toolCallId: string;
  path: string;
  originalBytes: number;
  preview: string;
  mimeType: string;
  mediaType: "image" | "pdf" | "audio";
  pages?: number;
  detail?: "auto" | "low" | "high";
  reason: string;
};

export type ToolResultBudgetOptions = {
  maxResultSizeChars?: number;
  maxResultSizeTokens?: number;
  previewBytes?: number;
  toolResultsDir: string;
  /** Optional durable host store; local files remain a read-only materialization cache. */
  artifactStorage?: ToolResultArtifactStorage;
  state?: ToolResultBudgetState;
  /** Context-owned storage provider for oversized tool-result bodies and aliases. */
  spillPort?: ToolResultSpillPort;
};

export type ToolResultBudgetApplyOptions = {
  turnId?: string;
};

export function createToolResultBudgetState(): ToolResultBudgetState {
  return { replacements: new Map(), nextReadFileAliasIndex: 1 };
}

/**
 * Replace tool_result blocks whose serialized text exceeds the budget with
 * structured `tool_result_reference` blocks. Persists the original body to
 * `{toolResultsDir}/{turnId}-{toolCallId}.{json|txt}` when a turn id is
 * available (write flag 'wx' to avoid overwriting on resume).
 */
export class ToolResultBudget {
  private readonly maxResultSizeChars: number;
  private readonly maxResultSizeTokens: number;
  private readonly previewBytes: number;
  private readonly toolResultsDir: string;
  private readonly artifactStorage?: ToolResultArtifactStorage;
  private readonly state: ToolResultBudgetState;
  private readonly spillPort: ToolResultSpillPort;

  constructor(options: ToolResultBudgetOptions) {
    this.maxResultSizeChars = options.maxResultSizeChars ?? DEFAULT_MAX_RESULT_SIZE_CHARS;
    this.maxResultSizeTokens = options.maxResultSizeTokens ?? DEFAULT_MAX_RESULT_SIZE_TOKENS;
    this.previewBytes = options.previewBytes ?? PREVIEW_SIZE_BYTES;
    this.toolResultsDir = resolve(options.toolResultsDir);
    this.artifactStorage = options.artifactStorage;
    this.state = options.state ?? createToolResultBudgetState();
    this.spillPort = options.spillPort ?? createNodeToolResultSpillPort();
  }

  getState(): ToolResultBudgetState {
    return this.state;
  }

  /**
   * Restore Gateway-local read caches for references in a resumed transcript.
   * The canonical reference remains the source of truth; this only makes the
   * existing native `read_file` and media materialization paths work after a
   * Gateway process starts on an empty local cache.
   */
  async hydrateReferences(messages: readonly CanonicalMessage[]): Promise<void> {
    if (!this.artifactStorage) return;
    const hydrated = new Set<string>();
    for (const message of messages) {
      for (const block of message.content) {
        if (block.type !== "tool_result_reference" && block.type !== "media_reference") continue;
        const path = this.managedArtifactPath(block.path);
        if (!path || hydrated.has(path)) continue;
        hydrated.add(path);
        const bytes = await this.artifactStorage.read(basename(path));
        // Keep the historical missing-payload behavior: the reference stays
        // inspectable and provider materialization reports a normal failure.
        if (!bytes) continue;
        await this.materializeArtifact(path, bytes);
        if (block.type === "tool_result_reference" && block.readFilePath) {
          const aliasPath = this.resolveManagedReadFileAlias(block.readFilePath);
          if (aliasPath) await this.materializeArtifact(aliasPath, bytes);
        }
      }
    }
  }

  async applyToMessage(
    message: CanonicalMessage,
    options: ToolResultBudgetApplyOptions = {},
  ): Promise<CanonicalMessage> {
    if (message.role !== "user") {
      return message;
    }
    const primaryContent: CanonicalMessage["content"] = [];
    const mediaReferences: CanonicalMediaReferenceBlock[] = [];
    let modified = false;
    for (const block of message.content) {
      if (block.type !== "tool_result") {
        primaryContent.push(block);
        continue;
      }
      const replaced = await this.maybeReplaceToolResult(block, options);
      if (replaced.block !== block || replaced.mediaReferences.length > 0) {
        modified = true;
      }
      primaryContent.push(replaced.block);
      mediaReferences.push(...replaced.mediaReferences);
    }
    if (!modified) {
      return message;
    }
    return { ...message, content: [...primaryContent, ...mediaReferences] };
  }

  async applyToSupplementalMessage(
    message: CanonicalMessage,
    toolCallId: string,
    options: ToolResultBudgetApplyOptions = {},
  ): Promise<CanonicalMessage> {
    if (message.role !== "user") {
      return message;
    }
    const newContent: CanonicalContentBlock[] = [];
    let modified = false;
    for (let index = 0; index < message.content.length; index += 1) {
      const block = message.content[index];
      const replaced = await this.maybeReplaceMedia(block, index, toolCallId, options);
      if (replaced !== block) {
        modified = true;
      }
      newContent.push(replaced);
    }
    return modified ? { ...message, content: newContent } : message;
  }

  private async maybeReplaceToolResult(
    block: CanonicalToolResultBlock,
    options: ToolResultBudgetApplyOptions,
  ): Promise<{
    block: CanonicalToolResultBlock | CanonicalToolResultReferenceBlock;
    mediaReferences: CanonicalMediaReferenceBlock[];
  }> {
    if (!block.content.some(isToolResultMediaBlock)) {
      return { block: await this.maybeReplaceTextToolResult(block, options), mediaReferences: [] };
    }

    const content: CanonicalToolResultContentBlock[] = [];
    const mediaReferences: CanonicalMediaReferenceBlock[] = [];

    for (let index = 0; index < block.content.length; index += 1) {
      const entry = block.content[index];
      if (!isToolResultMediaBlock(entry)) {
        content.push(entry);
        continue;
      }

      const replaced = await this.maybeReplaceMedia(entry, index, block.toolCallId, options);
      if (replaced.type === "media_reference") {
        mediaReferences.push(replaced);
        content.push({ type: "text", text: replaced.preview });
      } else {
        content.push(entry);
      }
    }

    return {
      block: mediaReferences.length > 0 ? { ...block, content } : block,
      mediaReferences,
    };
  }

  private async maybeReplaceTextToolResult(
    block: CanonicalToolResultBlock,
    options: ToolResultBudgetApplyOptions,
  ): Promise<CanonicalToolResultBlock | CanonicalToolResultReferenceBlock> {
    const replacementKey = scopedToolResultKey(block.toolCallId, options.turnId);
    if (this.state.replacements.has(replacementKey)) {
      return this.toReferenceBlock(this.state.replacements.get(replacementKey)!);
    }

    const flat = flattenToolResultBlockText(block);
    const byteLength = Buffer.byteLength(flat, "utf8");
    if (this.shouldInlineTextResult(flat, byteLength)) {
      return block;
    }

    const isJson = looksLikeJson(flat);
    const ext = isJson ? "json" : "txt";
    const path = resolve(this.toolResultsDir, `${replacementKey}.${ext}`);
    await this.persistArtifact(path, flat);
    const readFilePath = await this.createReadFileAlias(path, ext);

    const preview = headTailPreview(flat, this.previewBytes);
    const record: ToolResultReplacementRecord = {
      toolCallId: block.toolCallId,
      isError: block.isError,
      path,
      readFilePath,
      originalBytes: byteLength,
      preview,
      mimeType: isJson ? "application/json" : "text/plain",
      reason: "tool_result_too_large",
    };
    this.state.replacements.set(replacementKey, record);
    return this.toReferenceBlock(record);
  }

  private shouldInlineTextResult(text: string, byteLength: number): boolean {
    if (byteLength > this.maxResultSizeChars) {
      return false;
    }
    return estimateTokens(text, byteLength) <= this.maxResultSizeTokens;
  }

  private toReferenceBlock(record: ToolResultReplacementRecord): CanonicalToolResultReferenceBlock {
    return {
      type: "tool_result_reference",
      toolCallId: record.toolCallId,
      isError: record.isError,
      path: record.path,
      readFilePath: record.readFilePath,
      originalBytes: record.originalBytes,
      preview: record.preview,
      hasMore: Buffer.byteLength(record.preview, "utf8") < record.originalBytes,
      mimeType: record.mimeType,
      reason: record.reason,
    };
  }

  private async createReadFileAlias(sourcePath: string, ext: string): Promise<string> {
    const { refsDir, workspaceRoot } = this.resolveReadFileAliasLocation();
    const normalizedExt = extname(ext) ? ext.slice(1) : ext;
    while (true) {
      const index = this.state.nextReadFileAliasIndex ?? 1;
      this.state.nextReadFileAliasIndex = index + 1;
      const aliasPath = resolve(refsDir, `result-${String(index).padStart(4, "0")}.${normalizedExt || "txt"}`);
      try {
        const copy = await this.spillPort.copyFileIfAbsent(sourcePath, aliasPath);
        if (copy.created) {
          return relative(workspaceRoot, aliasPath);
        }
      } catch (error) {
        logCaughtError("context.tool_result.alias_copy", error, { sourcePath, destinationPath: aliasPath }, { expected: true });
        if (isFileExistsError(error)) {
          continue;
        }
        throw error;
      }
    }
  }

  private resolveReadFileAliasLocation(): { refsDir: string; workspaceRoot: string } {
    const maybeToolResultsRoot = dirname(this.toolResultsDir);
    if (basename(maybeToolResultsRoot) === "tool-results") {
      return {
        refsDir: resolve(maybeToolResultsRoot, "refs"),
        workspaceRoot: dirname(dirname(maybeToolResultsRoot)),
      };
    }
    return {
      refsDir: resolve(this.toolResultsDir, "refs"),
      workspaceRoot: dirname(dirname(this.toolResultsDir)),
    };
  }

  private async persistArtifact(path: string, content: string): Promise<void> {
    if (this.artifactStorage) {
      await this.artifactStorage.write(basename(path), Buffer.from(content, "utf8"));
    }
    await this.spillPort.writeTextIfAbsent(path, content);
  }

  private async materializeArtifact(path: string, bytes: Uint8Array): Promise<void> {
    await this.spillPort.writeTextIfAbsent(path, new TextDecoder().decode(bytes));
  }

  private managedArtifactPath(path: string): string | undefined {
    const candidate = resolve(path);
    const rel = relative(this.toolResultsDir, candidate);
    if (!rel || rel.startsWith("..") || isAbsolute(rel) || dirname(rel) !== ".") return undefined;
    return candidate;
  }

  private resolveManagedReadFileAlias(readFilePath: string): string | undefined {
    const { refsDir, workspaceRoot } = this.resolveReadFileAliasLocation();
    const candidate = resolve(workspaceRoot, readFilePath);
    const rel = relative(refsDir, candidate);
    if (!rel || rel.startsWith("..") || isAbsolute(rel) || dirname(rel) !== ".") return undefined;
    return candidate;
  }

  private async maybeReplaceMedia(
    block: CanonicalContentBlock,
    index: number,
    toolCallId: string,
    options: ToolResultBudgetApplyOptions,
  ): Promise<CanonicalContentBlock> {
    if (block.type !== "image" && block.type !== "pdf" && block.type !== "audio") {
      return block;
    }
    const originalBytes = mediaOriginalBytes(block);
    const encodedBytes = Buffer.byteLength(block.data, "utf8");
    if (encodedBytes <= this.maxResultSizeChars) {
      return block;
    }

    const mediaType = block.type;
    const mimeType = block.mimeType;
    const ext = extensionForMedia(mediaType, mimeType);
    const id = `${scopedToolResultKey(toolCallId, options.turnId)}-${mediaType}-${index}-${hashString(block.data).slice(0, 12)}`;
    const path = resolve(this.toolResultsDir, `${id}.${ext}`);
    await this.persistArtifact(path, block.data);

    const record: MediaReplacementRecord = {
      id,
      toolCallId,
      path,
      originalBytes,
      preview: mediaPreview(mediaType, mimeType, originalBytes, block),
      mimeType,
      mediaType,
      reason: "media_result_too_large",
      ...(block.type === "pdf" && block.pages !== undefined ? { pages: block.pages } : {}),
      ...(block.type === "image" && block.detail ? { detail: block.detail } : {}),
    };
    return this.toMediaReferenceBlock(record);
  }

  private toMediaReferenceBlock(record: MediaReplacementRecord): CanonicalMediaReferenceBlock {
    return {
      type: "media_reference",
      toolCallId: record.toolCallId,
      path: record.path,
      originalBytes: record.originalBytes,
      preview: record.preview,
      hasMore: true,
      mimeType: record.mimeType,
      mediaType: record.mediaType,
      ...(record.pages !== undefined ? { pages: record.pages } : {}),
      ...(record.detail ? { detail: record.detail } : {}),
      reason: record.reason,
    };
  }
}

function looksLikeJson(value: string): boolean {
  const trimmed = value.trimStart();
  return trimmed.startsWith("{") || trimmed.startsWith("[");
}

function truncateToBytes(value: string, maxBytes: number): string {
  if (Buffer.byteLength(value, "utf8") <= maxBytes) {
    return value;
  }
  const buffer = Buffer.from(value, "utf8");
  let end = Math.min(buffer.length, maxBytes);
  while (end > 0 && (buffer[end] & 0b11000000) === 0b10000000) {
    end -= 1;
  }
  return buffer.subarray(0, end).toString("utf8");
}

/**
 * Head + tail preview: first half of budget from the start,
 * last half from the end, joined by a separator.
 */
function headTailPreview(value: string, budgetBytes: number): string {
  const totalBytes = Buffer.byteLength(value, "utf8");
  if (totalBytes <= budgetBytes) {
    return value;
  }
  const halfBudget = Math.floor(budgetBytes / 2) - 20;
  if (halfBudget <= 0) {
    return truncateToBytes(value, budgetBytes);
  }
  const head = truncateToBytes(value, halfBudget);
  const tailStart = value.length - halfBudget * 2;
  const tail = tailStart > 0 ? value.slice(tailStart) : "";
  const omitted = totalBytes - Buffer.byteLength(head, "utf8") - Buffer.byteLength(tail, "utf8");
  return `${head}\n\n... [${omitted} bytes omitted] ...\n\n${tail}`;
}

/** Helper for tests / inspection. */
export function flattenToolResultText(block: CanonicalToolResultBlock): string {
  return flattenToolResultBlockText(block);
}

function estimateTokens(text: string, byteLength: number): number {
  if (byteLength <= EXACT_TOKEN_COUNT_MAX_BYTES) {
    return countTokens(text);
  }
  const samples = sampleTextForTokenEstimate(text);
  let sampledBytes = 0;
  let sampledTokens = 0;
  for (const sample of samples) {
    sampledBytes += Buffer.byteLength(sample, "utf8");
    sampledTokens += countTokens(sample);
  }
  if (sampledBytes === 0) {
    return 0;
  }
  return Math.ceil((sampledTokens / sampledBytes) * byteLength);
}

function sampleTextForTokenEstimate(text: string): string[] {
  if (text.length <= TOKEN_ESTIMATE_SAMPLE_BYTES * 3) {
    return [text];
  }
  const middleStart = Math.max(0, Math.floor((text.length - TOKEN_ESTIMATE_SAMPLE_BYTES) / 2));
  return [
    text.slice(0, TOKEN_ESTIMATE_SAMPLE_BYTES),
    text.slice(middleStart, middleStart + TOKEN_ESTIMATE_SAMPLE_BYTES),
    text.slice(-TOKEN_ESTIMATE_SAMPLE_BYTES),
  ];
}

function isToolResultMediaBlock(
  block: CanonicalToolResultContentBlock,
): block is Extract<CanonicalToolResultContentBlock, { type: "image" | "pdf" }> {
  return block.type === "image" || block.type === "pdf";
}

function mediaOriginalBytes(block: Extract<CanonicalContentBlock, { type: "image" | "pdf" | "audio" }>): number {
  return ("bytes" in block ? block.bytes : undefined) ?? Buffer.byteLength(block.data, "utf8");
}

function scopedToolResultKey(toolCallId: string, turnId: string | undefined): string {
  const safeToolCallId = safePathPart(toolCallId) || "tool-call";
  const safeTurnId = turnId === undefined ? undefined : safePathPart(turnId);
  return safeTurnId ? `${safeTurnId}-${safeToolCallId}` : safeToolCallId;
}

function safePathPart(value: string): string {
  return value.trim().replace(/[^A-Za-z0-9_.-]+/g, "-").replace(/^-+|-+$/g, "");
}

function isFileExistsError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "EEXIST";
}

function extensionForMedia(mediaType: "image" | "pdf" | "audio", mimeType: string): string {
  if (mediaType === "pdf") return "pdf.b64";
  const subType = mimeType.split("/")[1]?.toLowerCase().replace(/[^a-z0-9.+-]/g, "");
  return `${subType || mediaType}.b64`;
}

function mediaPreview(
  mediaType: "image" | "pdf" | "audio",
  mimeType: string,
  originalBytes: number,
  block: Extract<CanonicalContentBlock, { type: "image" | "pdf" | "audio" }>,
): string {
  const size = `${originalBytes} bytes`;
  if (mediaType === "pdf") {
    const pages = (block as CanonicalPdfBlock).pages;
    return `[PDF omitted from memory: ${mimeType}, ${size}${pages ? `, ${pages} pages` : ""}]`;
  }
  return `[${mediaType} omitted from memory: ${mimeType}, ${size}]`;
}

function hashString(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}
