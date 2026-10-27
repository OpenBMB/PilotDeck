import { logCaughtError } from "../../../composition/catchLogging.js";
import { open } from "node:fs/promises";
import type { GatewayOutboundAttachment } from "../../../gateway/index.js";

export type PreparedImAttachment = {
  name: string;
  mimeType?: string;
  buffer: Buffer;
  fileType: "image" | "file";
  path?: string;
};

export type ImAttachmentDeliveryOptions = {
  maxBytes: number;
  sendPrepared(attachment: PreparedImAttachment): Promise<void>;
  sendTextFallback(text: string): Promise<void>;
  logger?: { info?(message: string): void; warn?(message: string): void; error?(message: string): void };
};

export class ImAttachmentDelivery {
  constructor(private readonly options: ImAttachmentDeliveryOptions) {}

  async send(attachment: GatewayOutboundAttachment): Promise<boolean> {
    if (attachment.source === "local_path" && attachment.path) {
      await this.options.sendTextFallback(`附件 ${attachment.path} 需要授权后才能发送。`);
      return false;
    }

    try {
      const prepared = await this.prepare(attachment);
      await this.options.sendPrepared(prepared);
      return true;
    } catch (error) {
      logCaughtError("adapters/channel/protocol/ImAttachmentDelivery.ImAttachmentDelivery.send:32", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "error", {}, this.options.logger);

      await this.options.sendTextFallback(formatImAttachmentFallback(attachment));
      return false;
    }
  }

  private async prepare(attachment: GatewayOutboundAttachment): Promise<PreparedImAttachment> {
    const name = sanitizeFilename(attachment.name ?? attachment.path?.split(/[\\/]/).pop() ?? "attachment");
    const buffer = attachment.content
      ? Buffer.from(attachment.content, "base64")
      : attachment.path
        ? await this.readBoundedFile(attachment.path, name)
        : undefined;
    if (!buffer) throw new Error("attachment has neither content nor path");
    if (buffer.byteLength > this.options.maxBytes) {
      throw new Error(`attachment ${name} is ${buffer.byteLength} bytes (limit ${this.options.maxBytes})`);
    }
    const mimeType = attachment.mimeType ?? guessMimeTypeFromName(name);
    const fileType = attachment.type === "image" || mimeType?.startsWith("image/") ? "image" : "file";
    return { name, mimeType, buffer, fileType, ...(attachment.path ? { path: attachment.path } : {}) };
  }

  private async readBoundedFile(path: string, name: string): Promise<Buffer> {
    const file = await open(path, "r");
    try {
      const stat = await file.stat();
      if (stat.size > this.options.maxBytes) {
        throw new Error(`attachment ${name} is ${stat.size} bytes (limit ${this.options.maxBytes})`);
      }
      const chunks: Buffer[] = [];
      let bytes = 0;
      // One extra byte detects growth after stat without reading the whole file.
      while (bytes <= this.options.maxBytes) {
        const chunk = Buffer.alloc(Math.min(64 * 1024, this.options.maxBytes + 1 - bytes));
        const { bytesRead } = await file.read(chunk, 0, chunk.length, null);
        if (bytesRead === 0) break;
        bytes += bytesRead;
        if (bytes > this.options.maxBytes) {
          throw new Error(`attachment ${name} exceeds ${this.options.maxBytes} bytes`);
        }
        chunks.push(chunk.subarray(0, bytesRead));
      }
      return Buffer.concat(chunks, bytes);
    } finally { await file.close(); }
  }
}

export function guessMimeTypeFromName(name: string | undefined): string | undefined {
  const lower = name?.toLowerCase() ?? "";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".txt") || lower.endsWith(".log")) return "text/plain";
  if (lower.endsWith(".md")) return "text/markdown";
  if (lower.endsWith(".json")) return "application/json";
  return undefined;
}

export function formatImAttachmentFallback(attachment: GatewayOutboundAttachment): string {
  const name = attachment.name ?? attachment.path?.split(/[\\/]/).pop() ?? "附件";
  const pathText = attachment.path ? `，可在本机查看：${attachment.path}` : "";
  return `附件发送失败：${name}${pathText}`;
}

function sanitizeFilename(name: string): string {
  return name.replace(/[\x00-\x1f\\/:*?"<>|]+/g, "_").trim().slice(0, 180) || "attachment.bin";
}

function formatError(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  return String(error);
}
