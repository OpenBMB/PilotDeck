import { createReadStream } from "node:fs";
import type { Stats } from "node:fs";
import { createInterface } from "node:readline";
import { readFile, stat } from "node:fs/promises";
import { PilotDeckToolRuntimeError } from "../../protocol/errors.js";

export type ReadFileRangeResult = {
  content: string;
  /** Full file content (BOM-stripped). Available for snapshot hashing. */
  fullContent?: string;
  lineCount: number;
  totalLines: number;
  totalBytes: number;
  readBytes: number;
  mtimeMs: number;
  startLine: number;
  endLine: number;
  truncated: boolean;
};

const UTF8_BOM = "\uFEFF";
const MAX_INDEX_CACHE_BYTES = 32 * 1024 * 1024;
type LineIndex = { version: string; buffer: Buffer; starts: number[] };
const lineIndexes = new Map<string, LineIndex>();

async function indexedRange(
  filePath: string, fileStat: Stats, startLine: number, limit: number, signal?: AbortSignal,
): Promise<ReadFileRangeResult> {
  const version = `${fileStat.dev}:${fileStat.ino}:${fileStat.size}:${fileStat.mtimeMs}:${fileStat.ctimeMs}`;
  let index = lineIndexes.get(filePath);
  if (index?.version !== version) {
    lineIndexes.delete(filePath);
    const buffer = await readFile(filePath, { signal });
    if (buffer.includes(0)) {
      throw new PilotDeckToolRuntimeError("invalid_tool_input", `${filePath} appears to be a binary file.`);
    }
    const starts = [0];
    for (let byte = 0; byte < buffer.length; byte += 1) {
      if (buffer[byte] === 13) {
        const next = byte + (buffer[byte + 1] === 10 ? 2 : 1);
        if (next < buffer.length) starts.push(next);
      } else if (buffer[byte] === 10 && byte + 1 < buffer.length && (byte === 0 || buffer[byte - 1] !== 13)) {
        starts.push(byte + 1);
      }
    }
    if (buffer.length === 0) starts.length = 0;
    index = { version, buffer, starts };
    const after = await stat(filePath);
    if (after.mtimeMs !== fileStat.mtimeMs || after.ctimeMs !== fileStat.ctimeMs || after.size !== fileStat.size) {
      throw new PilotDeckToolRuntimeError("file_conflict", "File changed while reading; read it again.");
    }
    lineIndexes.set(filePath, index);
    let bytes = [...lineIndexes.values()].reduce((sum, value) => sum + value.buffer.length + value.starts.length * 8, 0);
    while (bytes > MAX_INDEX_CACHE_BYTES && lineIndexes.size > 1) {
      const oldest = lineIndexes.keys().next().value!;
      const removed = lineIndexes.get(oldest)!;
      bytes -= removed.buffer.length + removed.starts.length * 8;
      lineIndexes.delete(oldest);
    }
  }
  throwIfAborted(signal);
  const first = Math.max(1, startLine) - 1;
  const end = Math.min(index.starts.length, first + Math.max(0, limit));
  const selected: string[] = [];
  for (let line = first; line < end; line += 1) {
    const begin = index.starts[line]!;
    const next = index.starts[line + 1] ?? index.buffer.length;
      selected.push(index.buffer.subarray(begin, next).toString("utf8").replace(/(?:\r\n|\r|\n)$/, ""));
  }
  if (first === 0 && selected.length > 0) selected[0] = stripBom(selected[0]!);
  const content = selected.join("\n");
  const actualStart = selected.length ? first + 1 : Math.min(first + 1, index.starts.length + 1);
  return {
    content, lineCount: selected.length, totalLines: index.starts.length,
    totalBytes: fileStat.size, readBytes: Buffer.byteLength(content),
    mtimeMs: Math.floor(fileStat.mtimeMs), startLine: actualStart,
    endLine: actualStart + selected.length - 1,
    truncated: first > 0 || end < index.starts.length,
  };
}

export async function readFileInRange(
  filePath: string,
  startLine: number,
  limit?: number,
  signal?: AbortSignal,
): Promise<ReadFileRangeResult> {
  throwIfAborted(signal);
  const fileStat = await stat(filePath).catch((error: unknown) => {
    if (isNodeError(error) && error.code === "ENOENT") {
      throw new PilotDeckToolRuntimeError("file_not_found", `File ${filePath} does not exist.`);
    }
    throw error;
  });
  if (!fileStat.isFile()) {
    throw new PilotDeckToolRuntimeError("file_conflict", `${filePath} is not a regular file.`);
  }

  if (limit !== undefined) {
    return indexedRange(filePath, fileStat, startLine, limit, signal);
  }

  const buffer = await readFile(filePath, { signal }).catch((error: unknown) => {
    if (signal?.aborted) {
      throw abortedReadError();
    }
    throw error;
  });
  if (buffer.includes(0)) {
    throw new PilotDeckToolRuntimeError("invalid_tool_input", `${filePath} appears to be a binary file.`);
  }

  const text = stripBom(buffer.toString("utf8"));
  const lines = text.split(/\r?\n/);
  const normalizedStart = Math.max(1, startLine);
  const startIndex = normalizedStart - 1;
  const normalizedLimit = limit === undefined ? undefined : Math.max(0, limit);
  const selected = normalizedLimit === undefined
    ? lines.slice(startIndex)
    : lines.slice(startIndex, startIndex + normalizedLimit);
  const content = selected.join("\n");
  const actualStart = selected.length > 0 ? normalizedStart : Math.min(normalizedStart, lines.length + 1);
  const actualEnd = selected.length > 0 ? actualStart + selected.length - 1 : actualStart - 1;

  return {
    content,
    fullContent: text,
    lineCount: selected.length,
    totalLines: lines.length,
    totalBytes: buffer.byteLength,
    readBytes: Buffer.byteLength(content, "utf8"),
    mtimeMs: Math.floor(fileStat.mtimeMs),
    startLine: actualStart,
    endLine: actualEnd,
    truncated: startIndex > 0 || (normalizedLimit !== undefined && startIndex + normalizedLimit < lines.length),
  };
}

async function readFileLineRange(
  filePath: string,
  fileStat: Stats,
  startLine: number,
  limit: number,
  signal?: AbortSignal,
): Promise<ReadFileRangeResult> {
  throwIfAborted(signal);
  const normalizedStart = Math.max(1, startLine);
  const normalizedLimit = Math.max(0, limit);
  const startIndex = normalizedStart - 1;
  const endIndexExclusive = startIndex + normalizedLimit;
  const selected: string[] = [];
  let totalLines = 0;
  let sawNul = false;
  let aborted = false;

  const stream = createReadStream(filePath, { encoding: "utf8" });
  let rl: ReturnType<typeof createInterface> | undefined;
  const stopReading = () => {
    rl?.close();
    stream.destroy();
  };
  const onData = (chunk: string | Buffer) => {
    if (String(chunk).includes("\0")) {
      sawNul = true;
      stopReading();
    }
  };
  const onAbort = () => {
    aborted = true;
    stopReading();
  };
  stream.on("data", onData);
  signal?.addEventListener("abort", onAbort, { once: true });

  rl = createInterface({ input: stream, crlfDelay: Infinity });
  try {
    for await (const rawLine of rl) {
      const line = totalLines === 0 ? stripBom(rawLine) : rawLine;
      if (totalLines >= startIndex && totalLines < endIndexExclusive) {
        selected.push(line);
      }
      totalLines += 1;
    }
  } catch (error) {
    if (!sawNul && !aborted) throw error;
  } finally {
    signal?.removeEventListener("abort", onAbort);
    stream.off("data", onData);
    stopReading();
  }

  if (aborted || signal?.aborted) {
    throw abortedReadError();
  }

  if (sawNul) {
    throw new PilotDeckToolRuntimeError("invalid_tool_input", `${filePath} appears to be a binary file.`);
  }

  const content = selected.join("\n");
  const actualStart = selected.length > 0 ? normalizedStart : Math.min(normalizedStart, totalLines + 1);
  const actualEnd = selected.length > 0 ? actualStart + selected.length - 1 : actualStart - 1;

  return {
    content,
    lineCount: selected.length,
    totalLines,
    totalBytes: fileStat.size,
    readBytes: Buffer.byteLength(content, "utf8"),
    mtimeMs: Math.floor(fileStat.mtimeMs),
    startLine: actualStart,
    endLine: actualEnd,
    truncated: startIndex > 0 || endIndexExclusive < totalLines,
  };
}

function stripBom(value: string): string {
  return value.startsWith(UTF8_BOM) ? value.slice(1) : value;
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw abortedReadError();
  }
}

function abortedReadError(): PilotDeckToolRuntimeError {
  return new PilotDeckToolRuntimeError("tool_aborted", "File reading was aborted.");
}
