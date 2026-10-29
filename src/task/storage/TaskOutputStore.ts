import { logCaughtError } from "../../session/diagnostics/catchLog.js";
/**
 * Per-task output buffer (C5 §6.5.5 step 2).
 *
 * Implementation notes:
 *   - In-memory ring buffer holds up to `maxMemoryBytes` (default 1 MB).
 *   - On overflow, oldest bytes are dropped (`truncated = true`) — the spec
 *     calls for "1 MB ring buffer + disk spill". Disk spill is optional
 *     (configured via `diskSpillDir`); the default constructor stores
 *     in-memory only, sufficient for tests and a forwards-compatible
 *     persistence hook.
 *   - `readSlice(offset, maxBytes)` returns the bytes from `offset` to the
 *     current head, capped at `maxBytes`. The caller updates `offset` and
 *     polls again. If `offset` is older than what the buffer retains, we
 *     return everything available with `truncated=true`.
 *   - `totalBytes()` is monotonically increasing — it represents the total
 *     volume seen, not the buffer size. Callers can use it as the next
 *     polling offset.
 */

import { closeSync, fstatSync, openSync, promises as fs, readFileSync, readSync, statSync, type BigIntStats } from "node:fs";
import path from "node:path";
import type { PilotDeckTaskOutputSlice } from "../protocol/types.js";

export type TaskOutputStoreOptions = {
  taskId: string;
  /** Hard cap on in-memory bytes retained (default 1 MB). */
  maxMemoryBytes?: number;
  /**
   * Optional spill directory. When set, each chunk is queued for a best-effort
   * append to `<diskSpillDir>/<taskId>.log`, including bytes still in memory.
   */
  diskSpillDir?: string;
  /** Recover the retained output window from an already-flushed spill file. */
  restore?: {
    expectedTotalBytes: number;
    confirmedBytes?: number;
  };
};

const DEFAULT_MEMORY_BYTES = 1_000_000;

export class TaskOutputStore {
  private chunks: Buffer[] = [];
  private memBytes = 0;
  private totalSeenBytes = 0;
  private droppedBytes = 0;
  private readonly options: TaskOutputStoreOptions;
  private readonly maxMemoryBytes: number;
  private readonly diskSpillPath: string | null;
  private spillReady = false;
  private confirmedSpillBytes = 0;
  private spillHasGap = false;
  private spillTail: Promise<void> = Promise.resolve();
  private closed = false;
  private closePromise?: Promise<void>;
  private restoredFile?: BigIntStats;
  private restoredFromMissingFile = false;

  constructor(options: TaskOutputStoreOptions) {
    this.options = options;
    this.maxMemoryBytes = options.maxMemoryBytes ?? DEFAULT_MEMORY_BYTES;
    this.diskSpillPath = options.diskSpillDir
      ? path.join(options.diskSpillDir, `${options.taskId}.log`)
      : null;
    if (options.restore) {
      const { expectedTotalBytes, confirmedBytes } = options.restore;
      if (confirmedBytes !== undefined && (!Number.isSafeInteger(confirmedBytes)
        || confirmedBytes < 0 || confirmedBytes !== expectedTotalBytes)) {
        throw new Error("Task output snapshot does not confirm the complete spill prefix.");
      }
      this.restoreFromSpill(expectedTotalBytes);
    }
  }

  /** Append a stdout/stderr chunk. */
  append(chunk: Buffer | string): void {
    if (this.closed) return;
    const buf = Buffer.from(chunk);
    if (buf.length === 0) return;
    this.totalSeenBytes += buf.length;

    if (this.diskSpillPath) {
      this.queueSpill(buf);
    }

    this.chunks.push(buf);
    this.memBytes += buf.length;
    while (this.memBytes > this.maxMemoryBytes && this.chunks.length > 0) {
      const overflow = this.memBytes - this.maxMemoryBytes;
      const oldest = this.chunks[0]!;
      if (oldest.length <= overflow) {
        this.chunks.shift();
        this.memBytes -= oldest.length;
        this.droppedBytes += oldest.length;
      } else {
        this.chunks[0] = oldest.subarray(overflow);
        this.memBytes -= overflow;
        this.droppedBytes += overflow;
      }
    }
  }

  /**
   * Read the slice at [offset, head). Bytes preceding `offset` that have
   * been dropped from memory are reflected via `truncated=true`. Pass
   * `maxBytes` to bound the return size.
   */
  readSlice(offset: number, maxBytes?: number): PilotDeckTaskOutputSlice {
    this.assertRestoredFileUnchanged();
    const slice = this.readSliceUnchecked(offset, maxBytes);
    this.assertRestoredFileUnchanged();
    return slice;
  }

  private readSliceUnchecked(offset: number, maxBytes?: number): PilotDeckTaskOutputSlice {
    const head = this.totalSeenBytes;
    let cursor = Number.isFinite(offset) ? Math.max(0, Math.floor(offset)) : 0;
    const cap = maxBytes ?? Infinity;
    let remaining = Number.isFinite(cap) ? Math.max(0, Math.floor(cap)) : this.maxMemoryBytes;
    let truncated = false;
    const slices: Buffer[] = [];

    if (cursor < this.droppedBytes && this.diskSpillPath && remaining > 0) {
      const disk = this.readDiskSlice(cursor, remaining);
      if (disk) {
        slices.push(disk.content);
        cursor = disk.nextOffset;
        remaining -= disk.content.length;
      }
    }

    if (remaining <= 0) {
      return {
        content: Buffer.concat(slices).toString("utf8"),
        nextOffset: cursor,
        totalBytes: head,
        truncated,
      };
    }

    if (cursor < this.droppedBytes) {
      // The in-memory ring no longer has this range and the disk spill has
      // not flushed it yet (or is unavailable), so report an explicit gap.
      truncated = true;
      cursor = this.droppedBytes;
    }

    if (cursor >= head) {
      return {
        content: Buffer.concat(slices).toString("utf8"),
        nextOffset: Math.min(cursor, head),
        totalBytes: head,
        truncated,
      };
    }

    const wanted = Math.min(head - cursor, remaining);
    if (wanted <= 0) {
      return {
        content: Buffer.concat(slices).toString("utf8"),
        nextOffset: cursor,
        totalBytes: head,
        truncated,
      };
    }
    let toSkip = cursor - this.droppedBytes;
    let collected = 0;
    for (const buf of this.chunks) {
      if (collected >= wanted) break;
      if (toSkip >= buf.length) {
        toSkip -= buf.length;
        continue;
      }
      const start = toSkip;
      toSkip = 0;
      const remaining = wanted - collected;
      const end = Math.min(buf.length, start + remaining);
      slices.push(buf.subarray(start, end));
      collected += end - start;
    }
    const content = Buffer.concat(slices).toString("utf8");
    return {
      content,
      nextOffset: cursor + collected,
      totalBytes: head,
      truncated,
    };
  }

  totalBytes(): number {
    return this.totalSeenBytes;
  }

  /** Wait for accepted spill attempts; handled write failures do not reject this drain. */
  flush(): Promise<void> {
    return this.spillTail;
  }

  /** Whether spill storage is configured, not whether every byte was persisted. */
  hasDurableOutput(): boolean {
    return this.diskSpillPath !== null;
  }

  /** Successfully appended continuous prefix; later writes cannot heal a gap. */
  confirmedBytes(): number {
    return this.confirmedSpillBytes;
  }

  /** Flush accepted spill writes before releasing the in-memory buffer. */
  close(): Promise<void> {
    if (this.closePromise) return this.closePromise;
    this.closed = true;
    this.closePromise = this.flush().then(() => {
      this.chunks = [];
      this.memBytes = 0;
    });
    return this.closePromise;
  }

  // ---------------------------------------------------------------------

  private queueSpill(chunk: Buffer): void {
    this.spillTail = this.spillTail.then(() => this.writeSpill(chunk));
  }

  private async writeSpill(chunk: Buffer): Promise<void> {
    if (!this.diskSpillPath) return;
    try {
      if (!this.spillReady) {
        await fs.mkdir(path.dirname(this.diskSpillPath), { recursive: true });
        this.spillReady = true;
      }
      await fs.appendFile(this.diskSpillPath, chunk);
      if (!this.spillHasGap) this.confirmedSpillBytes += chunk.length;
    } catch (caughtError) {
      this.spillHasGap = true;
      logCaughtError("src/task/storage/TaskOutputStore.ts:210 TaskOutputStore.writeSpill", caughtError, { taskId: this.options.taskId });
      // Disk spill is best-effort; never crash the runtime over a write
      // error. Subsequent appends retry through the same ordered chain.
      this.spillReady = false;
    }
  }

  private restoreFromSpill(expectedTotalBytes: number): void {
    if (!Number.isSafeInteger(expectedTotalBytes) || expectedTotalBytes < 0) {
      throw new TypeError("Task output restore totalBytes must be a non-negative safe integer.");
    }
    if (!this.diskSpillPath) {
      throw new Error("Task output cannot be restored without durable spill storage.");
    }
    let output: Buffer;
    let handle: number | undefined;
    try {
      handle = openSync(this.diskSpillPath, "r");
      const before = fstatSync(handle, {bigint: true});
      output = readFileSync(handle);
      const after = fstatSync(handle, {bigint: true});
      if (!sameFileVersion(before, after)) throw new Error("Task output changed during recovery.");
      this.restoredFile = after;
    } catch (error) {
      logCaughtError("src/task/storage/TaskOutputStore.ts:227 TaskOutputStore.restoreFromSpill", error, { taskId: this.options.taskId }, { expected: expectedTotalBytes === 0 && isMissingFile(error) });
      if (expectedTotalBytes === 0 && isMissingFile(error)) {
        output = Buffer.alloc(0);
        this.restoredFromMissingFile = true;
      } else {
        throw new Error(`Could not restore task output from ${this.diskSpillPath}.`, { cause: error });
      }
    } finally {
      if (handle !== undefined) closeSync(handle);
    }
    if (output.length !== expectedTotalBytes) {
      throw new Error(
        `Task output at ${this.diskSpillPath} has ${output.length} bytes; expected ${expectedTotalBytes}.`,
      );
    }
    this.totalSeenBytes = output.length;
    this.confirmedSpillBytes = output.length;
    const retainedStart = Math.max(0, output.length - this.maxMemoryBytes);
    const retained = output.subarray(retainedStart);
    if (retained.length > 0) this.chunks = [retained];
    this.memBytes = retained.length;
    this.droppedBytes = retainedStart;
    this.spillReady = true;
    this.assertRestoredFileUnchanged();
  }

  private assertRestoredFileUnchanged(): void {
    if (!this.diskSpillPath || (!this.restoredFile && !this.restoredFromMissingFile)) return;
    let current: BigIntStats;
    try {
      current = statSync(this.diskSpillPath, {bigint: true});
    } catch (error) {
      if (this.restoredFromMissingFile && isMissingFile(error)) return;
      throw new Error("Restored task output is unavailable; recovery is required.", {cause: error});
    }
    if (!this.restoredFile || !sameFileVersion(this.restoredFile, current)) {
      throw new Error("Restored task output changed after recovery; recovery is required.");
    }
  }

  private readDiskSlice(offset: number, maxBytes: number): { content: Buffer; nextOffset: number } | undefined {
    if (!this.diskSpillPath || maxBytes <= 0) return undefined;
    let size: number;
    try {
      size = statSync(this.diskSpillPath).size;
    } catch (caughtError) {
      if (this.restoredFile || this.restoredFromMissingFile) throw caughtError;
      logCaughtError("src/task/storage/TaskOutputStore.ts:253 TaskOutputStore.readDiskSlice", caughtError, { taskId: this.options.taskId });
      return undefined;
    }
    // A failed append can leave later physical bytes at the wrong logical offset.
    const readable = Math.min(size, this.confirmedSpillBytes) - offset;
    if (readable <= 0) return undefined;
    const wanted = Math.min(readable, maxBytes);
    let handle: number | undefined;
    try {
      handle = openSync(this.diskSpillPath, "r");
      if (this.restoredFile && !sameFileVersion(this.restoredFile, fstatSync(handle, {bigint: true}))) {
        throw new Error("Restored task output changed before reading; recovery is required.");
      }
      const target = Buffer.allocUnsafe(wanted);
      const read = readSync(handle, target, 0, wanted, offset);
      if (this.restoredFile && !sameFileVersion(this.restoredFile, fstatSync(handle, {bigint: true}))) {
        throw new Error("Restored task output changed while reading; recovery is required.");
      }
      this.assertRestoredFileUnchanged();
      if (read === 0) return undefined;
      return { content: target.subarray(0, read), nextOffset: offset + read };
    } catch (caughtError) {
      if (this.restoredFile || this.restoredFromMissingFile) throw caughtError;
      logCaughtError("src/task/storage/TaskOutputStore.ts:266 TaskOutputStore.readDiskSlice", caughtError, { taskId: this.options.taskId });
      return undefined;
    } finally {
      if (handle !== undefined) closeSync(handle);
    }
  }
}

function sameFileVersion(left: BigIntStats, right: BigIntStats): boolean {
  return left.dev === right.dev && left.ino === right.ino && left.size === right.size
    && left.mtimeNs === right.mtimeNs && left.ctimeNs === right.ctimeNs;
}

function isMissingFile(error: unknown): boolean {
  return typeof error === "object"
    && error !== null
    && "code" in error
    && error.code === "ENOENT";
}
