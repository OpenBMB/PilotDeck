import type { ProcessObservation } from "./types.js";

/** Decode one Worker pipe while keeping its transport and text resume positions. */
export class RemoteTerminalStream {
  private pending = Buffer.alloc(0);

  constructor(public readOffset = 0) {}

  get displayedOffset(): number {
    return this.readOffset - this.pending.length;
  }

  read(page: ProcessObservation["stdout"], exited: boolean): string {
    const chunk = Buffer.from(page.data, "base64");
    const contiguous = !page.truncated && page.nextOffset - chunk.length === this.readOffset;
    const bytes = this.pending.length && contiguous ? Buffer.concat([this.pending, chunk]) : chunk;
    this.readOffset = page.nextOffset;
    const end = exited && !page.hasMore ? bytes.length : completeUtf8End(bytes);
    this.pending = Buffer.from(bytes.subarray(end));
    return bytes.toString("utf8", 0, end);
  }
}

function completeUtf8End(bytes: Buffer): number {
  // Only the last three bytes can form an incomplete UTF-8 character.
  for (let i = bytes.length - 1; i >= Math.max(0, bytes.length - 3); i--) {
    const byte = bytes[i]!;
    if ((byte & 0xc0) === 0x80) continue;
    if (byte >= 0xc2 && byte <= 0xf4) {
      const probe = new TextDecoder("utf-8", { ignoreBOM: true });
      if (!probe.decode(bytes.subarray(i), { stream: true })) return i;
    }
    break;
  }
  return bytes.length;
}
