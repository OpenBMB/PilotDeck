import { extname, resolve } from "node:path";
import { createNodeAttachmentPort } from "./AttachmentPort.js";
import { logCaughtError } from "../../session/diagnostics/catchLog.js";
const DEFAULT_MAX_FILE_BYTES = 1_000_000; // 1 MB
const DEFAULT_MAX_IMAGE_BYTES = 5_242_880; // 5 MiB (legacy)
const DEFAULT_BYTES_PER_PDF_PAGE = 102_400; // 100 KB (legacy fallback)
const TEXT_EXTENSIONS = new Set([
    ".txt",
    ".md",
    ".json",
    ".yaml",
    ".yml",
    ".csv",
    ".tsv",
    ".xml",
    ".html",
    ".css",
    ".ts",
    ".tsx",
    ".js",
    ".jsx",
    ".py",
    ".go",
    ".rs",
    ".java",
    ".sh",
    ".log",
]);
const BINARY_CONTAINER_EXTENSIONS = new Set([
    ".zip",
    ".gz",
    ".tar",
    ".7z",
    ".rar",
    ".doc",
    ".docx",
    ".ppt",
    ".pptx",
    ".xls",
    ".xlsx",
    ".odt",
    ".ods",
    ".odp",
    ".pages",
    ".key",
    ".numbers",
]);
const IMAGE_MIME = new Map([
    [".png", "image/png"],
    [".jpg", "image/jpeg"],
    [".jpeg", "image/jpeg"],
    [".gif", "image/gif"],
    [".webp", "image/webp"],
]);
export class AttachmentResolver {
    maxFileBytes;
    maxImageBytes;
    bytesPerPdfPage;
    attachmentPort;
    constructor(options = {}) {
        this.maxFileBytes = options.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES;
        this.maxImageBytes = options.maxImageBytes ?? DEFAULT_MAX_IMAGE_BYTES;
        this.bytesPerPdfPage = options.bytesPerPdfPage ?? DEFAULT_BYTES_PER_PDF_PAGE;
        this.attachmentPort = options.attachmentPort ?? createNodeAttachmentPort();
    }
    async resolve(request) {
        switch (request.type) {
            case "file":
                return this.resolveFile(request.path, request.name);
            case "image":
                return this.resolveImage(request.path, request.mimeType);
            case "pdf":
                return this.resolvePdf(request.path);
        }
    }
    async resolveAll(requests) {
        const blocks = [];
        const diagnostics = [];
        for (const request of requests) {
            const result = await this.resolve(request);
            blocks.push(...result.blocks);
            diagnostics.push(...result.diagnostics);
        }
        return { blocks, diagnostics };
    }
    toUserMessage(attachment) {
        return { role: "user", content: attachment.blocks };
    }
    async resolveFile(path, name) {
        const absolute = resolve(path);
        let info;
        try {
            info = await this.attachmentPort.stat(absolute);
        }
        catch (error) {
            logCaughtError("context.attachment.file_stat", error, { path: absolute }, { expected: true });
            return {
                blocks: [],
                diagnostics: [
                    {
                        code: "attachment_missing",
                        severity: "warning",
                        message: `Attachment not found: ${absolute} (${error instanceof Error ? error.message : String(error)}).`,
                    },
                ],
            };
        }
        // Upload stores may use an opaque id as the on-disk path. Prefer the
        // original filename for format detection while keeping the resolved path
        // as the only filesystem target.
        const ext = extname(name?.trim() ?? "").toLowerCase() || extname(absolute).toLowerCase();
        if (!TEXT_EXTENSIONS.has(ext)) {
            return {
                blocks: [],
                diagnostics: [
                    {
                        code: "attachment_unsupported",
                        // Office and archive formats are expected to be available only as
                        // registered paths. They need a document tool or conversion, but
                        // are not an upload failure that belongs in the user's message.
                        severity: BINARY_CONTAINER_EXTENSIONS.has(ext) ? "info" : "warning",
                        message: unsupportedFileMessage(absolute, ext),
                    },
                ],
            };
        }
        if (info.size > this.maxFileBytes) {
            return {
                blocks: [],
                diagnostics: [
                    {
                        code: "attachment_too_large",
                        severity: "warning",
                        message: `Attachment ${absolute} is ${info.size} bytes (limit ${this.maxFileBytes}); skipped.`,
                    },
                ],
            };
        }
        const text = await this.attachmentPort.readText(absolute);
        return {
            blocks: [
                { type: "text", text: `<attachment path="${absolute}">\n${text}\n</attachment>` },
            ],
            diagnostics: [],
        };
    }
    async resolveImage(path, mimeType) {
        const absolute = resolve(path);
        let info;
        try {
            info = await this.attachmentPort.stat(absolute);
        }
        catch (error) {
            logCaughtError("context.attachment.image_stat", error, { path: absolute }, { expected: true });
            return {
                blocks: [],
                diagnostics: [
                    {
                        code: "attachment_missing",
                        severity: "warning",
                        message: `Image attachment not found: ${absolute} (${error instanceof Error ? error.message : String(error)}).`,
                    },
                ],
            };
        }
        if (info.size > this.maxImageBytes) {
            return {
                blocks: [],
                diagnostics: [
                    {
                        code: "attachment_too_large",
                        severity: "warning",
                        message: `Image ${absolute} is ${info.size} bytes (limit ${this.maxImageBytes}); skipped (PilotDeck does not resize, intentional_difference §4.5).`,
                    },
                ],
            };
        }
        const ext = extname(absolute).toLowerCase();
        const detectedMime = mimeType ?? IMAGE_MIME.get(ext);
        if (!detectedMime) {
            return {
                blocks: [],
                diagnostics: [
                    {
                        code: "attachment_unsupported",
                        severity: "warning",
                        message: `Cannot determine image mime type from ${absolute}; provide mimeType explicitly.`,
                    },
                ],
            };
        }
        const buffer = Buffer.from(await this.attachmentPort.readBytes(absolute));
        const actualMime = detectImageMime(buffer);
        if (!actualMime) {
            return {
                blocks: [],
                diagnostics: [
                    {
                        code: "image_invalid",
                        severity: "warning",
                        message: `Image ${absolute} could not be identified from its bytes; skipped and left as a local path diagnostic.`,
                    },
                ],
            };
        }
        const repaired = await validateImageForProvider(buffer, actualMime);
        if (!repaired.ok) {
            return {
                blocks: [],
                diagnostics: [
                    {
                        code: "image_invalid",
                        severity: "warning",
                        message: `Image ${absolute} bytes look like ${actualMime} but could not be decoded locally; skipped. Diagnostic: ${repaired.error}`,
                    },
                ],
            };
        }
        if (!imageMimeCompatible(detectedMime, actualMime)) {
            return {
                blocks: [],
                diagnostics: [
                    {
                        code: "image_invalid",
                        severity: "warning",
                        message: `Image ${absolute} was declared as ${detectedMime} but bytes look like ${actualMime}; skipped and left as a local path diagnostic.`,
                    },
                ],
            };
        }
        return {
            blocks: [
                {
                    type: "image",
                    source: "base64",
                    data: repaired.buffer.toString("base64"),
                    mimeType: repaired.mimeType,
                    bytes: repaired.buffer.byteLength,
                },
            ],
            diagnostics: [
                {
                    code: "image_no_resize",
                    severity: "info",
                    message: "PilotDeck does not resize images; original bytes forwarded (intentional_difference §4.5).",
                },
            ],
        };
    }
    async resolvePdf(path) {
        const absolute = resolve(path);
        let info;
        try {
            info = await this.attachmentPort.stat(absolute);
        }
        catch (error) {
            logCaughtError("context.attachment.pdf_stat", error, { path: absolute }, { expected: true });
            return {
                blocks: [],
                diagnostics: [
                    {
                        code: "attachment_missing",
                        severity: "warning",
                        message: `PDF attachment not found: ${absolute} (${error instanceof Error ? error.message : String(error)}).`,
                    },
                ],
            };
        }
        const estimatedPages = Math.max(1, Math.round(info.size / this.bytesPerPdfPage));
        return {
            blocks: [
                {
                    type: "text",
                    text: `[PDF attachment: ${absolute}, ${info.size} bytes, estimated ${estimatedPages} pages. Use read_file on this registered attachment path to inspect it.]`,
                },
            ],
            diagnostics: [
                {
                    code: "pdf_size_estimate",
                    severity: "info",
                    message: `Estimated ${estimatedPages} pages from ${info.size} bytes (PilotDeck does not invoke pdfinfo, intentional_difference §4.5).`,
                },
            ],
        };
    }
}
function unsupportedFileMessage(absolute, ext) {
    const displayExt = ext || "(none)";
    if (BINARY_CONTAINER_EXTENSIONS.has(ext)) {
        return `Attachment ${absolute} has Office/archive/binary extension ${displayExt}; it was registered as a file path but not shown inline, and read_file cannot inspect this format directly.`;
    }
    return `File extension ${displayExt} is not in the inline text whitelist; skipped. If this is plain text, use read_file with the exact path; otherwise convert it before inspection.`;
}
function detectImageMime(buffer) {
    if (buffer.length < 12)
        return undefined;
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff)
        return "image/jpeg";
    if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
        return "image/png";
    const gifHeader = buffer.subarray(0, 6).toString("ascii");
    if (gifHeader === "GIF87a" || gifHeader === "GIF89a")
        return "image/gif";
    if (buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP")
        return "image/webp";
    return undefined;
}
function imageMimeCompatible(declared, actual) {
    return declared.toLowerCase() === actual.toLowerCase();
}
async function validateImageForProvider(buffer, mimeType) {
    try {
        const sharpModule = await import("sharp");
        const sharp = sharpModule.default;
        await sharp(buffer).metadata();
        return { ok: true, buffer, mimeType };
    }
    catch (error) {
        logCaughtError("context.attachment.image_validate", error, {}, { expected: true });
        try {
            const sharpModule = await import("sharp");
            const sharp = sharpModule.default;
            const repaired = await sharp(buffer).rotate().jpeg({ quality: 90 }).toBuffer();
            return { ok: true, buffer: repaired, mimeType: "image/jpeg" };
        }
        catch (repairError) {
            logCaughtError("context.attachment.image_repair", repairError, {}, { expected: false });
            return { ok: false, error: formatImageError(repairError || error) };
        }
    }
}
function formatImageError(error) {
    const message = error instanceof Error ? error.message : String(error);
    return message.replace(/\s+/g, " ").slice(0, 300) || "unknown image decode error";
}
