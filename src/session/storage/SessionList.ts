import { open, readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { getPilotProjectChatDir } from "../../pilot/index.js";
import { mergeMetadata } from "../metadata/SessionMetadataStore.js";
import { readSessionLite, SESSION_LITE_READ_BYTES, type SessionLiteFile } from "./SessionLiteReader.js";
import type { SessionMetadataValue } from "../transcript/TranscriptEntry.js";
import { isInternalSession, isSessionTranscriptFile, listSessionFiles, type SessionFile } from "./SessionCatalog.js";

const SESSION_METADATA_SCAN_CHUNK_BYTES = 64 * 1024;
const MAX_SESSION_METADATA_LINE_BYTES = 128 * 1024;

export type SessionInfo = {
  sessionId: string;
  summary: string;
  lastModified: number;
  fileSize?: number;
  customTitle?: string;
  aiTitle?: string;
  firstPrompt?: string;
  cwd?: string;
  tag?: string;
  createdAt?: number;
  parentSessionId?: string;
  forkedFromTurnId?: string;
};

export type ListProjectSessionsOptions = {
  projectRoot: string;
  pilotHome: string;
  limit?: number;
  offset?: number;
  includeInternal?: boolean;
};

export async function listProjectSessions(options: ListProjectSessionsOptions): Promise<SessionInfo[]> {
  const chatDir = getPilotProjectChatDir(options.projectRoot, options.pilotHome);
  const files = (await listSessionFiles(options.pilotHome, chatDir))
    .filter((file) => options.includeInternal || !isInternalSession(file.sessionId));
  const sessions: SessionInfo[] = [];
  const offset = Math.max(0, options.offset ?? 0);
  const target = options.limit && options.limit > 0 ? offset + options.limit : Infinity;
  // Stat/sort first, then read only enough valid summaries to fill the page.
  // Offset still counts visible sessions, so corrupt records cannot leave gaps.
  for (let start = 0; start < files.length && sessions.length < target;) {
    const count = Math.min(8, target - sessions.length, files.length - start);
    const batch = files.slice(start, start + count);
    start += count;
    const infos = await Promise.all(batch.map((file) => readCachedSessionInfo(file, options.projectRoot)));
    sessions.push(...infos.filter((info): info is SessionInfo => info !== null));
  }
  return sessions.slice(offset);
}

// Derived, bounded process-local cache; transcripts remain the source of truth.
// File attributes are rechecked on every request, including edits from another
// process. Failed reads are retried instead of being cached indefinitely.
const sessionInfoCache = new Map<string, { signature: string; info: SessionInfo; bytes: number }>();
let sessionInfoCacheBytes = 0;
async function readCachedSessionInfo(file: SessionFile, projectRoot: string): Promise<SessionInfo | null> {
  const signature = `${file.mtime}:${file.ctime}:${file.size}`;
  const cached = sessionInfoCache.get(file.path);
  if (cached?.signature === signature) {
    sessionInfoCache.delete(file.path);
    sessionInfoCache.set(file.path, cached);
    return { ...cached.info, cwd: projectRoot };
  }
  const info = await readSessionInfo(file.path, file.sessionId, projectRoot);
  const previous = sessionInfoCache.get(file.path);
  if (previous) sessionInfoCacheBytes -= previous.bytes;
  sessionInfoCache.delete(file.path);
  if (info) {
    const bytes = Buffer.byteLength(JSON.stringify(info));
    // Oversized prompts must not turn a small title cache into a media cache.
    if (bytes <= 256 * 1024) {
      while (sessionInfoCache.size >= 512 || sessionInfoCacheBytes + bytes > 8 * 1024 * 1024) {
        const key = sessionInfoCache.keys().next().value!;
        sessionInfoCacheBytes -= sessionInfoCache.get(key)!.bytes;
        sessionInfoCache.delete(key);
      }
      // A concurrent append changes the next request's signature and forces a read.
      sessionInfoCache.set(file.path, { signature, info: { ...info }, bytes });
      sessionInfoCacheBytes += bytes;
    }
  }
  return info;
}

export async function readSessionInfo(
  path: string,
  sessionId: string,
  projectRoot?: string,
): Promise<SessionInfo | null> {
  const lite = await readSessionLite(path);
  if (!lite) return null;

  const preview = readPreview(lite);
  // Only explicit snapshots in the complete part of the tail can supersede
  // metadata patches hidden between the two preview windows.
  if (lite.size > SESSION_LITE_READ_BYTES && !preview.hasTailSnapshot) {
    preview.metadata = await readLastSessionMetadata(path) ?? preview.metadata;
  }
  return sessionInfoFromPreview(sessionId, lite, preview, projectRoot);
}

export function parseSessionInfoFromLite(
  sessionId: string,
  lite: SessionLiteFile,
  projectRoot?: string,
): SessionInfo | null {
  return sessionInfoFromPreview(sessionId, lite, readPreview(lite), projectRoot);
}

type SessionPreview = {
  metadata: SessionMetadataValue;
  hasTailSnapshot: boolean;
  firstPrompt?: string;
  latestInput?: string;
  createdAt?: number;
};

const METADATA_RECORD = /"type"\s*:\s*"session_metadata"/;
const INPUT_RECORD = /"type"\s*:\s*"accepted_input"/;

function readPreview(lite: SessionLiteFile): SessionPreview {
  const preview: SessionPreview = { metadata: {}, hasTailSnapshot: false };
  const scan = (text: string, tail: boolean) => {
    const lines = text.split(/\r?\n/);
    for (const [index, line] of lines.entries()) {
      if (tail && index === 0 && !lite.tailStartsAtLineBoundary) continue;
      const needsDate = !tail && preview.createdAt === undefined && line.includes('"createdAt"');
      if (!needsDate && !METADATA_RECORD.test(line) && !INPUT_RECORD.test(line)) continue;
      const entry = parseRecord(line);
      if (needsDate) {
        // An oversized first input can be cut off by the preview. Only that
        // incomplete prefix may supply a date without a fully parsed record.
        const truncated = !entry && index === 0 && lines.length === 1 && lite.size > SESSION_LITE_READ_BYTES;
        const value = truncated ? /"createdAt"\s*:\s*"([^"\\]+)"/.exec(line)?.[1] : entry?.createdAt;
        const timestamp = typeof value === "string" ? Date.parse(value) : NaN;
        if (Number.isFinite(timestamp)) preview.createdAt = timestamp;
      }
      if (!entry) continue;
      const metadata = parseSessionMetadata(entry);
      if (metadata) {
        preview.metadata = mergeMetadata(preview.metadata, metadata);
        // A snapshot can describe a newer input outside the preview. Later
        // accepted inputs in this window supersede it in turn.
        if (metadata.lastPrompt?.trim()) preview.latestInput = undefined;
        if (tail && metadata.isSnapshot) preview.hasTailSnapshot = true;
        continue;
      }
      const prompt = acceptedInputText(entry);
      if (!prompt) continue;
      if (!tail) preview.firstPrompt ??= prompt;
      if (tail || lite.size <= SESSION_LITE_READ_BYTES) preview.latestInput = prompt;
    }
  };
  scan(lite.head, false);
  if (lite.size > SESSION_LITE_READ_BYTES) scan(lite.tail, true);
  return preview;
}

function parseRecord(line: string): Record<string, unknown> | undefined {
  try {
    const entry: unknown = JSON.parse(line);
    return isRecord(entry) ? entry : undefined;
  } catch {
    return undefined;
  }
}

function acceptedInputText(entry: Record<string, unknown>): string | undefined {
  if (entry.type !== "accepted_input" || !Array.isArray(entry.messages)) return;
  for (const message of entry.messages) {
    if (!isRecord(message) || !Array.isArray(message.content)) continue;
    for (const block of message.content) {
      if (isRecord(block) && block.type === "text" && typeof block.text === "string" && block.text.trim()) {
        return block.text.trim();
      }
    }
  }
}

function sessionInfoFromPreview(
  sessionId: string,
  lite: SessionLiteFile,
  preview: SessionPreview,
  projectRoot?: string,
): SessionInfo | null {
  const { metadata } = preview;
  const customTitle = metadata.title?.trim() ? metadata.title : undefined;
  const aiTitle = metadata.aiTitle?.trim() ? metadata.aiTitle : undefined;
  // Forks copy parent inputs before writing their own first prompt. In an
  // ordinary transcript the complete input can exceed the metadata cap.
  const firstPrompt = metadata.parentSessionId && metadata.firstPrompt?.trim()
    ? metadata.firstPrompt
    : preview.firstPrompt ?? metadata.firstPrompt;
  const summary = customTitle ?? aiTitle ?? preview.latestInput ?? metadata.lastPrompt ?? firstPrompt;
  if (!summary?.trim()) return null;
  return {
    sessionId,
    summary,
    lastModified: lite.mtime,
    fileSize: lite.size,
    customTitle,
    aiTitle,
    firstPrompt,
    cwd: projectRoot,
    createdAt: preview.createdAt,
    tag: metadata.tag,
    parentSessionId: metadata.parentSessionId,
    forkedFromTurnId: metadata.forkedFromTurnId,
  };
}

/**
 * Scan only for strict session_metadata records while keeping oversized JSONL
 * records (such as base64 image inputs) out of memory.
 */
async function readLastSessionMetadata(path: string): Promise<SessionMetadataValue | undefined> {
  let handle: Awaited<ReturnType<typeof open>> | undefined;
  try {
    handle = await open(path, "r");
    const buffer = Buffer.allocUnsafe(SESSION_METADATA_SCAN_CHUNK_BYTES);
    let lastMetadata: SessionMetadataValue | undefined;
    let lineChunks: Buffer[] = [];
    let lineBytes = 0;
    let lineTooLarge = false;
    let lineIsSessionMetadata = false;

    const append = (segment: Buffer): void => {
      if (segment.length === 0) return;
      lineBytes += segment.length;
      if (lineTooLarge) return;

      // Transcript records serialize `type` first, so the initial buffered
      // prefix identifies metadata before a large fork `firstPrompt` forces
      // us past the normal per-line cap.
      if (!lineIsSessionMetadata) {
        const prefix = Buffer.concat([...lineChunks, segment]).toString("utf8");
        lineIsSessionMetadata = METADATA_RECORD.test(prefix);
      }
      if (!lineIsSessionMetadata && lineBytes > MAX_SESSION_METADATA_LINE_BYTES) {
        lineChunks = [];
        lineTooLarge = true;
        return;
      }
      lineChunks.push(Buffer.from(segment));
    };

    const finishLine = (): void => {
      if (!lineTooLarge && lineIsSessionMetadata) {
        const metadata = parseSessionMetadata(parseRecord(Buffer.concat(lineChunks).toString("utf8")));
        if (metadata) lastMetadata = mergeMetadata(lastMetadata ?? {}, metadata);
      }
      lineChunks = [];
      lineBytes = 0;
      lineTooLarge = false;
      lineIsSessionMetadata = false;
    };

    let position = 0;
    while (true) {
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, position);
      if (bytesRead === 0) break;
      position += bytesRead;

      let start = 0;
      for (let newline = buffer.indexOf(0x0a, start); newline !== -1 && newline < bytesRead; newline = buffer.indexOf(0x0a, start)) {
        append(buffer.subarray(start, newline));
        finishLine();
        start = newline + 1;
      }
      append(buffer.subarray(start, bytesRead));
    }
    if (lineBytes > 0 || lineChunks.length > 0) finishLine();
    return lastMetadata;
  } catch {
    return undefined;
  } finally {
    await handle?.close().catch(() => {});
  }
}

function parseSessionMetadata(entry?: Record<string, unknown>): SessionMetadataValue | undefined {
  if (entry?.type !== "session_metadata" || !isRecord(entry.metadata)) return undefined;
  const metadata = entry.metadata;
  const parsed: SessionMetadataValue = {};
  if (metadata.isSnapshot === true) {
    parsed.isSnapshot = true;
  }
  const stringFields = [
    "title",
    "aiTitle",
    "tag",
    "firstPrompt",
    "lastPrompt",
    "parentSessionId",
    "forkedFromTurnId",
  ] as const;
  for (const field of stringFields) {
    const value = stringValue(metadata[field]);
    if (value !== undefined) {
      parsed[field] = value;
    }
  }
  return parsed;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringValue(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

/** Options for listing sessions across all known projects. */
export type ListAllSessionsOptions = {
  pilotHome: string;
  limit?: number;
  offset?: number;
  includeInternal?: boolean;
};

/**
 * List sessions across **all** projects under `{pilotHome}/projects/`. Each
 * project directory is scanned for `.jsonl` files in its `chats/` subfolder.
 * Results are sorted by lastModified descending (most-recent first), then
 * paginated via `limit` / `offset`.
 */
export async function listAllSessions(options: ListAllSessionsOptions): Promise<SessionInfo[]> {
  const projectsDir = resolve(options.pilotHome, "projects");
  let projectIds: string[];
  try {
    projectIds = await readdir(projectsDir);
  } catch {
    return [];
  }

  const all: SessionInfo[] = [];
  for (const projectId of projectIds) {
    const chatDir = join(projectsDir, projectId, "chats");
    let names: string[];
    try {
      names = await readdir(chatDir);
    } catch {
      continue;
    }

    for (const name of names) {
      if (!isSessionTranscriptFile(name)) continue;
      const sessionId = name.slice(0, -".jsonl".length);
      if (!options.includeInternal && isInternalSession(sessionId)) continue;
      const info = await readSessionInfo(join(chatDir, name), sessionId);
      if (info) {
        info.cwd = projectId;
        all.push(info);
      }
    }
  }

  all.sort((left, right) => right.lastModified - left.lastModified);
  const offset = Math.max(0, options.offset ?? 0);
  const limit = options.limit ?? all.length;
  return all.slice(offset, limit === 0 ? undefined : offset + limit);
}

/** Options for title-based session search. */
export type SearchSessionsByTitleOptions = {
  projectRoot: string;
  pilotHome: string;
  query: string;
  limit?: number;
  includeInternal?: boolean;
};

/**
 * Search sessions within a project by matching `query` (case-insensitive
 * substring) against `customTitle`, `aiTitle`, and `firstPrompt`. Returns
 * results sorted by lastModified descending.
 */
export async function searchSessionsByTitle(options: SearchSessionsByTitleOptions): Promise<SessionInfo[]> {
  const chatDir = getPilotProjectChatDir(options.projectRoot, options.pilotHome);
  let names: string[];
  try {
    names = await readdir(chatDir);
  } catch {
    return [];
  }

  const needle = options.query.toLowerCase();
  const results: SessionInfo[] = [];
  for (const name of names) {
    if (!isSessionTranscriptFile(name)) continue;
    const sessionId = name.slice(0, -".jsonl".length);
    if (!options.includeInternal && isInternalSession(sessionId)) continue;
    const info = await readSessionInfo(join(chatDir, name), sessionId, options.projectRoot);
    if (!info) continue;
    const haystack = [info.customTitle, info.aiTitle, info.firstPrompt]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    if (haystack.includes(needle)) {
      results.push(info);
    }
  }

  results.sort((left, right) => right.lastModified - left.lastModified);
  return options.limit ? results.slice(0, options.limit) : results;
}
