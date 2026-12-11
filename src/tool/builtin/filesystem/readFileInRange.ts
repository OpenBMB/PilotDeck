import { createReadStream } from "node:fs";
import type { Stats } from "node:fs";
import { createInterface } from "node:readline";
import { open, readFile, stat } from "node:fs/promises";
import { PilotDeckToolRuntimeError } from "../../protocol/errors.js";

export type ReadFileRangeResult = {
  content: string;
  /** Full file content as decoded from disk, BOM included, so its hash matches write freshness checks. */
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
type LineIndex = { version: string; starts: number[] };
const lineIndexes = new Map<string, LineIndex>();

async function indexedRange(
  filePath: string, fileStat: Stats, startLine: number, limit: number, signal?: AbortSignal,
): Promise<ReadFileRangeResult> {
  const version = `${fileStat.dev}:${fileStat.ino}:${fileStat.size}:${fileStat.mtimeMs}:${fileStat.ctimeMs}`;
  let index = lineIndexes.get(filePath);
  if (index?.version !== version) {
    lineIndexes.delete(filePath);
    const starts = [0];
    const stream = createReadStream(filePath, { signal });
    let offset = 0;
    let previousCR = false;
    for await (const chunk of stream) {
      const buffer = chunk as Buffer;
      if (buffer.includes(0)) {
        stream.destroy();
        throw new PilotDeckToolRuntimeError("invalid_tool_input", `${filePath} appears to be a binary file.`);
      }
      for (let byte = 0; byte < buffer.length; byte += 1) {
        const position = offset + byte;
        if (previousCR && buffer[byte] === 10) {
          if (starts.at(-1) === position) starts.pop();
        }
        if ((buffer[byte] === 13 || buffer[byte] === 10) && position + 1 < fileStat.size) {
          starts.push(position + 1);
        }
        previousCR = buffer[byte] === 13;
      }
      offset += buffer.length;
    }
    if (fileStat.size === 0) starts.length = 0;
    index = { version, starts };
    const after = await stat(filePath);
    if (after.mtimeMs !== fileStat.mtimeMs || after.ctimeMs !== fileStat.ctimeMs || after.size !== fileStat.size) {
      throw new PilotDeckToolRuntimeError("file_conflict", "File changed while reading; read it again.");
    }
    if (starts.length * 8 <= MAX_INDEX_CACHE_BYTES) lineIndexes.set(filePath, index);
    let bytes = [...lineIndexes.values()].reduce((sum, value) => sum + value.starts.length * 8, 0);
    while (bytes > MAX_INDEX_CACHE_BYTES) {
      const oldest = lineIndexes.keys().next().value!;
      const removed = lineIndexes.get(oldest)!;
      bytes -= removed.starts.length * 8;
      lineIndexes.delete(oldest);
    }
  }
  lineIndexes.delete(filePath);
  if (index.starts.length * 8 <= MAX_INDEX_CACHE_BYTES) lineIndexes.set(filePath, index);
  throwIfAborted(signal);
  const first = Math.max(1, startLine) - 1;
  const end = Math.min(index.starts.length, first + Math.max(0, limit));
  const selected: string[] = [];
  if (first < end) {
    const begin = index.starts[first]!;
    const next = index.starts[end] ?? fileStat.size;
    const handle = await open(filePath, "r");
    try {
      const buffer = Buffer.alloc(next - begin);
      let read = 0;
      while (read < buffer.length) {
        throwIfAborted(signal);
        const result = await handle.read(buffer, read, buffer.length - read, begin + read);
        if (result.bytesRead === 0) {
          throw new PilotDeckToolRuntimeError("file_conflict", "File changed while reading; read it again.");
        }
        read += result.bytesRead;
      }
      for (const line of buffer.toString("utf8").replace(/(?:\r\n|\r|\n)$/, "").split(/\r\n|\r|\n/)) {
        selected.push(line);
      }
      const after = await handle.stat();
      if (after.size !== fileStat.size || after.mtimeMs !== fileStat.mtimeMs || after.ctimeMs !== fileStat.ctimeMs) {
        throw new PilotDeckToolRuntimeError("file_conflict", "File changed while reading; read it again.");
      }
    } finally {
      await handle.close();
    }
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

  const rawText = buffer.toString("utf8");
  const text = stripBom(rawText);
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
    fullContent: rawText,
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
