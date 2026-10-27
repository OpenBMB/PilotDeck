import { logCatch } from "../catchLogging.js";
import path from "node:path";
import { PilotDeckToolRuntimeError } from "../protocol/errors.js";
import { applyResultSizeLimit } from "../protocol/result.js";
import { resolvePilotDeckWorkspacePath } from "./filesystem/pathSafety.js";
import { createNodeFsPort } from "../execution-world/NodeFsPort.js";
import { countPdfPages, getImageMimeType, hasBinaryExtension, isBlockedDevicePath, isImagePath, isNotebookPath, isPdfPath, parsePdfPageRange, } from "./filesystem/fileTypeSafety.js";
import { readNotebook } from "./filesystem/readNotebook.js";
import { recordWriteSnapshot } from "./filesystem/writeSnapshots.js";
import { countTokens } from "../../context/budget/tokenizer.js";
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const MAX_TEXT_TOKENS = 25_000;
const LARGE_TEXT_AUTO_PAGE_BYTES = 200_000;
const SAFE_TEXT_BUDGET_BYTES = 80_000;
const OVERSIZED_LINE_PREVIEW_BYTES = 20_000;
const DEFAULT_LARGE_TEXT_PREVIEW_LINES = 2_000;
const MAX_PDF_PAGES_PER_REQUEST = 20;
const PDF_AT_MENTION_INLINE_THRESHOLD = 10;
const PDF_EXTRACT_SIZE_THRESHOLD = 3 * 1024 * 1024;
const FILE_UNCHANGED_STUB = "File unchanged since the last read. Refer to the earlier read_file result instead of re-reading it.";
export function createReadFileTool(options = {}) {
    const fs = options.fs ?? createNodeFsPort();
    return {
        name: "read_file",
        aliases: ["Read"],
        description: "Reads a file from the current workspace. You can access workspace files directly by using this tool.\n"
            + "If the User provides a path to a file, assume that path is valid as long as it resolves inside the current workspace. "
            + "It is okay to read a file that does not exist; an error will be returned.\n\nUsage:\n"
            + "- The file_path parameter may be a workspace-relative path or an absolute path, but it must resolve inside the current workspace\n"
            + "- If the user asks you to send or share a file, use send_attachment instead of read_file; do not inspect arbitrary binary files before sending them\n"
            + "- By default, offset is 1 and the tool reads from the beginning of the file\n"
            + "- You can optionally specify offset and limit (especially handy for long files), but it's recommended to read the whole file by not providing these parameters\n"
            + "- Results are returned using cat -n format, with line numbers starting at 1\n"
            + "- For image files, screenshots, extracted video frames, and PDFs, use this tool to inspect the visual/document content directly\n"
            + "- When the current model supports image input, image files are returned as model-visible image content\n"
            + "- When the current model supports PDF input, small PDF files are returned as model-visible PDF content. When specific PDF pages are requested, pages are rendered as model-visible images if the model supports image input\n"
            + "- Do not manually base64-encode local images/PDFs or route them through another vision/document API unless read_file reports that the current model cannot read that content\n"
            + "- When the current model does not support the required modality, reading the file returns a text notice explaining that the current model cannot read it\n"
            + "- For large PDFs, provide the pages parameter to validate specific page ranges (e.g., pages: \"1-5\"). Maximum 20 pages per request\n"
            + "- This tool can read Jupyter notebooks (.ipynb files) and returns a text rendering of notebook cells and outputs\n"
            + "- This tool can only read files, not directories\n"
            + "- If you read a file that exists but has empty contents you will receive a system reminder warning in place of file contents\n"
            + "- If a previous tool result says it was persisted, truncated, or preview-only, read the file_path shown in that notice with read_file",
        kind: "filesystem",
        inputSchema: {
            type: "object",
            required: ["file_path"],
            additionalProperties: false,
            properties: {
                file_path: {
                    type: "string",
                    description: "The relative or absolute path to the file to read. The path must resolve inside the current workspace.",
                },
                offset: {
                    type: "integer",
                    description: "The 1-based line number to start reading from. Only provide if the file is too large to read at once.",
                },
                limit: {
                    type: "integer",
                    description: "The number of lines to read. Only provide if the file is too large to read at once.",
                },
                pages: {
                    type: "string",
                    description: "Page range for PDF files (e.g., \"1-5\", \"3\", \"10-20\"). Only applicable to PDF files. Maximum 20 pages per request.",
                },
            },
        },
        maxResultBytes: 200_000,
        isReadOnly: () => true,
        isConcurrencySafe: () => false,
        checkPermissions: async (input, context) => checkReadFilePermission(input.file_path, context),
        validateInput: async (input, context) => {
            if (input.offset !== undefined && input.offset < 1) {
                return {
                    ok: false,
                    issues: [{ path: "offset", code: "invalid_schema", message: "offset must be a 1-based line number (>= 1)." }],
                };
            }
            if (input.limit !== undefined && input.limit < 0) {
                return {
                    ok: false,
                    issues: [{ path: "limit", code: "invalid_schema", message: "limit must be greater than or equal to 0." }],
                };
            }
            if (typeof input.pages === "string" && input.pages.trim().length === 0) {
                const { pages: _pages, ...rest } = input;
                input = rest;
            }
            if (input.pages !== undefined) {
                const parsed = parsePdfPageRange(input.pages);
                if (!parsed) {
                    return {
                        ok: false,
                        issues: [{ path: "pages", code: "invalid_schema", message: "pages must use formats like \"1-5\" or \"3\"." }],
                    };
                }
                if (parsed.lastPage - parsed.firstPage + 1 > MAX_PDF_PAGES_PER_REQUEST) {
                    return {
                        ok: false,
                        issues: [{
                                path: "pages",
                                code: "invalid_schema",
                                message: `pages exceeds the maximum of ${MAX_PDF_PAGES_PER_REQUEST} pages per request.`,
                            }],
                    };
                }
            }
            const absolutePath = path.resolve(path.isAbsolute(input.file_path) ? input.file_path : path.join(context.cwd, input.file_path));
            if (isBlockedDevicePath(absolutePath)) {
                return {
                    ok: false,
                    issues: [{ path: "file_path", code: "invalid_schema", message: "device files that block or stream infinitely are not readable." }],
                };
            }
            if (hasBinaryExtension(absolutePath)) {
                return {
                    ok: false,
                    issues: [{
                            path: "file_path",
                            code: "invalid_schema",
                            message: "binary files are not supported by read_file. Use the relevant document, spreadsheet, or presentation skill for Office files; convert archives or other binary files to a supported text, PDF, or image format before inspection. Use send_attachment/send_file only when the user wants this file sent back through the current channel.",
                        }],
                };
            }
            return { ok: true, input };
        },
        execute: async (input, context) => {
            const resolved = resolvePilotDeckWorkspacePath(input.file_path, context, {
                mustExist: true,
                allowRegisteredReadFiles: true,
                allowOutsideWorkspace: context.currentPermissionDecision?.type === "allow",
            });
            if (!resolved.ok) {
                throw new PilotDeckToolRuntimeError(resolved.error.code, resolved.error.message, resolved.error.details);
            }
            const fileStat = await fs.stat(resolved.absolutePath, context.abortSignal);
            const kind = classifyReadKind(resolved.absolutePath);
            const readState = context.readFileState ?? (context.readFileState = new Map());
            const dedupKey = buildReadStateKey(resolved.absolutePath, kind, input.offset, input.limit, input.pages);
            const previous = readState.get(dedupKey);
            if (previous && previous.mtimeMs === Math.floor(fileStat.mtimeMs)) {
                return {
                    content: [{ type: "text", text: FILE_UNCHANGED_STUB }],
                    data: {
                        filePath: resolved.relativePath,
                        kind,
                        unchanged: true,
                    },
                    metadata: { unchanged: true },
                };
            }
            if (kind === "image") {
                const mimeType = getImageMimeType(resolved.absolutePath);
                if (!mimeType) {
                    throw new PilotDeckToolRuntimeError("invalid_tool_input", `Unsupported image type: ${resolved.relativePath}.`);
                }
                const supportsImage = context.modelMultimodal?.input?.includes("image");
                if (!supportsImage) {
                    return {
                        content: [{
                                type: "text",
                                text: `[Image file: ${resolved.relativePath}, ${fileStat.size} bytes, ${mimeType}. Current model does not support image input.]`,
                            }],
                        data: { filePath: resolved.relativePath, kind, modelSupportsImage: false },
                    };
                }
                const imageBytes = await fs.readFile(resolved.absolutePath, { signal: context.abortSignal });
                if (typeof imageBytes === "string") {
                    throw new PilotDeckToolRuntimeError("invalid_tool_input", `Expected binary image data for ${resolved.relativePath}.`);
                }
                const imageBuffer = Buffer.from(imageBytes);
                const maxImageBytes = Math.min(MAX_IMAGE_BYTES, context.modelMultimodal?.maxImageBytes ?? MAX_IMAGE_BYTES);
                const preparedImage = await prepareImageForModel(imageBuffer, mimeType, maxImageBytes);
                if (!preparedImage.ok) {
                    return {
                        content: [{
                                type: "text",
                                text: `[Image file: ${resolved.relativePath}, ${fileStat.size} bytes, ${mimeType}. Image decoding failed, so it was not attached as model-visible image content. Diagnostic: ${preparedImage.error}]`,
                            }],
                        data: {
                            filePath: resolved.relativePath,
                            kind,
                            mimeType,
                            bytes: imageBuffer.byteLength,
                            imageDecodeFailed: true,
                            error: preparedImage.error,
                        },
                    };
                }
                const compressed = preparedImage.image;
                readState.set(dedupKey, {
                    mtimeMs: Math.floor(fileStat.mtimeMs),
                    kind,
                    offset: input.offset,
                    limit: input.limit,
                    pages: input.pages,
                });
                return {
                    content: [{
                            type: "image",
                            mimeType: compressed.mimeType,
                            data: compressed.buffer.toString("base64"),
                            bytes: compressed.buffer.byteLength,
                            detail: context.modelMultimodal?.imageDetail,
                        }],
                    data: {
                        filePath: resolved.relativePath,
                        kind,
                        mimeType: compressed.mimeType,
                        bytes: compressed.buffer.byteLength,
                        originalBytes: imageBuffer.byteLength,
                    },
                };
            }
            if (kind === "pdf") {
                const supportsPdf = context.modelMultimodal?.input?.includes("pdf");
                const supportsImage = context.modelMultimodal?.input?.includes("image");
                const parsedPages = input.pages ? parsePdfPageRange(input.pages) : undefined;
                if (input.pages && !parsedPages) {
                    throw new PilotDeckToolRuntimeError("invalid_tool_input", `Invalid PDF page range: ${input.pages}.`);
                }
                const pdfBytes = await fs.readFile(resolved.absolutePath, { signal: context.abortSignal });
                if (typeof pdfBytes === "string") {
                    throw new PilotDeckToolRuntimeError("invalid_tool_input", `Expected binary PDF data for ${resolved.relativePath}.`);
                }
                const pdfBuffer = Buffer.from(pdfBytes);
                const pageCount = await countPdfPages(pdfBuffer);
                if (parsedPages
                    && pageCount !== undefined
                    && parsedPages.lastPage > pageCount) {
                    throw new PilotDeckToolRuntimeError("invalid_tool_input", `PDF page range ${input.pages} exceeds the detected page count (${pageCount}).`);
                }
                // With pages parameter: always render as images via mupdf
                if (parsedPages) {
                    if (!supportsImage) {
                        return {
                            content: [{
                                    type: "text",
                                    text: `[PDF file: ${resolved.relativePath}, ${fileStat.size} bytes${pageCount ? `, ${pageCount} pages` : ""}. Current model does not support image input; cannot render requested pages.]`,
                                }],
                            data: { filePath: resolved.relativePath, kind, modelSupportsImage: false, pageCount },
                        };
                    }
                    const rendered = await renderPdfPagesAsImages(pdfBuffer, resolved.relativePath, parsedPages, pageCount, context.modelMultimodal?.maxImageBytes ?? MAX_IMAGE_BYTES, context.modelMultimodal?.imageDetail);
                    if (!rendered.ok) {
                        return {
                            content: [{
                                    type: "text",
                                    text: `[PDF file: ${resolved.relativePath}. PDF page rendering failed: ${rendered.error}]`,
                                }],
                            data: { filePath: resolved.relativePath, kind, pageCount, renderError: rendered.error },
                        };
                    }
                    readState.set(dedupKey, {
                        mtimeMs: Math.floor(fileStat.mtimeMs),
                        kind,
                        offset: input.offset,
                        limit: input.limit,
                        pages: input.pages,
                    });
                    return {
                        content: [{
                                type: "text",
                                text: `PDF pages extracted: ${rendered.lastPage - rendered.firstPage + 1} page(s) from ${resolved.relativePath} (pages ${rendered.firstPage}-${rendered.lastPage}${pageCount ? ` of ${pageCount}` : ""}).`,
                            }],
                        supplementalMessages: [{
                                role: "user",
                                content: rendered.images,
                                isMeta: true,
                            }],
                        data: {
                            filePath: resolved.relativePath,
                            kind,
                            pdfPagesRendered: true,
                            pageCount,
                            requestedPages: input.pages,
                            renderedPages: { firstPage: rendered.firstPage, lastPage: rendered.lastPage },
                            truncated: rendered.truncated,
                        },
                        metadata: { truncated: rendered.truncated },
                    };
                }
                // Without pages: enforce page count threshold
                if (pageCount !== undefined && pageCount > PDF_AT_MENTION_INLINE_THRESHOLD) {
                    throw new PilotDeckToolRuntimeError("invalid_tool_input", `This PDF has ${pageCount} pages, which is too many to read at once. ` +
                        `Use the pages parameter to read specific page ranges (e.g., pages: "1-5"). ` +
                        `Maximum ${MAX_PDF_PAGES_PER_REQUEST} pages per request.`);
                }
                // Degrade to image rendering when model lacks PDF support or file is large
                if (!supportsPdf || fileStat.size > PDF_EXTRACT_SIZE_THRESHOLD) {
                    if (!supportsImage) {
                        return {
                            content: [{
                                    type: "text",
                                    text: `[PDF file: ${resolved.relativePath}, ${fileStat.size} bytes${pageCount ? `, ${pageCount} pages` : ""}. Current model does not support PDF input or image input.]`,
                                }],
                            data: { filePath: resolved.relativePath, kind, modelSupportsPdf: false, modelSupportsImage: false, pageCount },
                        };
                    }
                    const rendered = await renderPdfPagesAsImages(pdfBuffer, resolved.relativePath, undefined, pageCount, context.modelMultimodal?.maxImageBytes ?? MAX_IMAGE_BYTES, context.modelMultimodal?.imageDetail);
                    if (rendered.ok) {
                        readState.set(dedupKey, {
                            mtimeMs: Math.floor(fileStat.mtimeMs),
                            kind,
                            offset: input.offset,
                            limit: input.limit,
                            pages: input.pages,
                        });
                        const degradeReason = !supportsPdf ? "model does not support PDF input" : `file exceeds ${PDF_EXTRACT_SIZE_THRESHOLD / 1024 / 1024}MB threshold`;
                        return {
                            content: [{
                                    type: "text",
                                    text: `[PDF pages rendered from ${resolved.relativePath}: ${rendered.firstPage}-${rendered.lastPage}${pageCount ? ` of ${pageCount}` : ""} (${degradeReason}).]`
                                        + (rendered.truncated ? `\n[PDF truncated to ${MAX_PDF_PAGES_PER_REQUEST} pages; use the pages parameter to read another range.]` : ""),
                                }],
                            supplementalMessages: [{
                                    role: "user",
                                    content: rendered.images,
                                    isMeta: true,
                                }],
                            data: {
                                filePath: resolved.relativePath,
                                kind,
                                modelSupportsPdf: !!supportsPdf,
                                pdfPagesRendered: true,
                                degradeReason,
                                pageCount,
                                renderedPages: { firstPage: rendered.firstPage, lastPage: rendered.lastPage },
                                truncated: rendered.truncated,
                            },
                            metadata: { truncated: rendered.truncated },
                        };
                    }
                    return {
                        content: [{
                                type: "text",
                                text: `[PDF file: ${resolved.relativePath}, ${fileStat.size} bytes${pageCount ? `, ${pageCount} pages` : ""}. PDF page rendering failed: ${rendered.error}]`,
                            }],
                        data: { filePath: resolved.relativePath, kind, modelSupportsPdf: !!supportsPdf, pageCount, renderError: rendered.error },
                    };
                }
                // Model supports PDF and file is small enough: send as document block
                readState.set(dedupKey, {
                    mtimeMs: Math.floor(fileStat.mtimeMs),
                    kind,
                    offset: input.offset,
                    limit: input.limit,
                    pages: input.pages,
                });
                return {
                    content: [
                        {
                            type: "text",
                            text: `PDF file read: ${resolved.relativePath} (${fileStat.size} bytes${pageCount ? `, ${pageCount} pages` : ""})`,
                        },
                    ],
                    supplementalMessages: [{
                            role: "user",
                            content: [
                                {
                                    type: "pdf",
                                    mimeType: "application/pdf",
                                    data: pdfBuffer.toString("base64"),
                                    bytes: pdfBuffer.byteLength,
                                    pages: pageCount,
                                },
                            ],
                            isMeta: true,
                        }],
                    data: {
                        filePath: resolved.relativePath,
                        kind,
                        bytes: pdfBuffer.byteLength,
                        pageCount,
                    },
                };
            }
            const offset = input.offset ?? 1;
            if (kind === "notebook") {
                const notebook = await readNotebook(resolved.absolutePath, fs);
                const ranged = sliceRenderedText(notebook.text, offset, input.limit);
                const numbered = renderNumberedLines(ranged.lines, ranged.startLine);
                ensureTokenBudget(numbered, resolved.relativePath);
                readState.set(dedupKey, {
                    mtimeMs: Math.floor(fileStat.mtimeMs),
                    kind,
                    offset: input.offset,
                    limit: input.limit,
                    pages: input.pages,
                });
                recordWriteSnapshot(context, resolved.absolutePath, await fs.readFile(resolved.absolutePath, { encoding: "utf8", signal: context.abortSignal }), fileStat.mtimeMs, { offset: input.offset, limit: input.limit });
                return {
                    content: [{ type: "text", text: numbered }],
                    data: {
                        filePath: resolved.relativePath,
                        kind,
                        startLine: ranged.startLine,
                        endLine: ranged.endLine,
                        totalLines: ranged.totalLines,
                        truncated: ranged.truncated,
                        cellCount: notebook.cellCount,
                    },
                    metadata: { truncated: ranged.truncated },
                };
            }
            const effectiveLimit = input.limit ?? (fileStat.size > LARGE_TEXT_AUTO_PAGE_BYTES ? DEFAULT_LARGE_TEXT_PREVIEW_LINES : undefined);
            let ranged = await fs.readFileInRange(resolved.absolutePath, offset, effectiveLimit, context.abortSignal);
            let text = renderReadableRange(ranged.content, ranged.startLine, ranged.totalLines);
            let autoPaged = input.limit === undefined && effectiveLimit !== undefined;
            let toolResultRefAutoPaged = false;
            if (autoPaged) {
                while (isOverTextBudget(text) && ranged.lineCount > 1) {
                    const nextLimit = Math.max(1, Math.floor(ranged.lineCount / 2));
                    ranged = await fs.readFileInRange(resolved.absolutePath, offset, nextLimit, context.abortSignal);
                    text = renderReadableRange(ranged.content, ranged.startLine, ranged.totalLines);
                }
            }
            if (!autoPaged && isManagedToolResultRefPath(resolved.relativePath)) {
                while (isOverTextBudget(text) && ranged.lineCount > 1) {
                    const nextLimit = Math.max(1, Math.floor(ranged.lineCount / 2));
                    ranged = await fs.readFileInRange(resolved.absolutePath, offset, nextLimit, context.abortSignal);
                    text = renderReadableRange(ranged.content, ranged.startLine, ranged.totalLines);
                    toolResultRefAutoPaged = true;
                }
            }
            if (isOverTextBudget(text) && input.limit === undefined) {
                autoPaged = true;
                text = renderOversizedLinePreview(text, resolved.relativePath, ranged.startLine);
            }
            if (isOverTextBudget(text) && toolResultRefAutoPaged) {
                text = renderOversizedLinePreview(text, resolved.relativePath, ranged.startLine);
            }
            ensureTokenBudget(text, resolved.relativePath, ranged.startLine);
            if (autoPaged && ranged.truncated) {
                text += renderReadMoreNotice(resolved.relativePath, ranged.endLine + 1, ranged.lineCount);
            }
            if (toolResultRefAutoPaged && ranged.truncated) {
                text += renderToolResultRefReadMoreNotice(resolved.relativePath, ranged.endLine + 1, ranged.lineCount);
            }
            readState.set(dedupKey, {
                mtimeMs: ranged.mtimeMs,
                kind,
                offset: input.offset,
                limit: input.limit,
                pages: input.pages,
            });
            recordWriteSnapshot(context, resolved.absolutePath, ranged.fullContent ?? ranged.content, ranged.mtimeMs, { offset: input.offset, limit: input.limit ?? (ranged.fullContent === undefined ? ranged.lineCount : undefined) });
            return {
                content: [{ type: "text", text }],
                data: {
                    filePath: resolved.relativePath,
                    kind,
                    startLine: ranged.startLine,
                    endLine: ranged.endLine,
                    totalLines: ranged.totalLines,
                    truncated: ranged.truncated,
                    autoPaged: autoPaged || toolResultRefAutoPaged,
                    nextOffset: ranged.truncated ? ranged.endLine + 1 : undefined,
                },
                metadata: { truncated: ranged.truncated },
            };
        },
    };
}
function classifyReadKind(filePath) {
    if (isImagePath(filePath)) {
        return "image";
    }
    if (isPdfPath(filePath)) {
        return "pdf";
    }
    if (isNotebookPath(filePath)) {
        return "notebook";
    }
    return "text";
}
function buildReadStateKey(filePath, kind, offset, limit, pages) {
    return `${filePath}::${kind}::${offset ?? 1}::${limit ?? "all"}::${pages ?? ""}`;
}
function renderReadableRange(content, startLine, totalLines) {
    if (content.length > 0) {
        return renderNumberedLines(content.split("\n"), startLine);
    }
    if (totalLines === 0) {
        return "<system-reminder>Warning: the file exists but the contents are empty.</system-reminder>";
    }
    return `<system-reminder>Warning: the file exists but is shorter than the provided offset (${startLine}). The file has ${totalLines} lines.</system-reminder>`;
}
function renderNumberedLines(lines, startLine) {
    return lines.map((line, index) => `${startLine + index}|${line}`).join("\n");
}
function renderReadMoreNotice(filePath, nextOffset, limit) {
    return "\n<system-reminder>"
        + `The file is too large to read in one response, so read_file returned the first ${limit} lines. `
        + `Continue with read_file({ file_path: "${filePath}", offset: ${nextOffset}, limit: ${limit} }) if you need more.`
        + "</system-reminder>";
}
function renderToolResultRefReadMoreNotice(filePath, nextOffset, limit) {
    return "\n<system-reminder>"
        + `The persisted tool result was too large for the requested range, so read_file returned ${limit} lines. `
        + `Continue with read_file({ file_path: "${filePath}", offset: ${nextOffset}, limit: ${limit} }) if you need more.`
        + "</system-reminder>";
}
function isManagedToolResultRefPath(filePath) {
    return /^\.pilotdeck[\\/]tool-results[\\/]refs[\\/]result-\d+\.(?:txt|json)$/.test(filePath);
}
function renderOversizedLinePreview(text, filePath, offset) {
    const limitedContent = applyResultSizeLimit([{ type: "text", text }], OVERSIZED_LINE_PREVIEW_BYTES).content[0];
    const limited = limitedContent?.type === "text" ? limitedContent.text : text;
    return limited
        + "\n<system-reminder>"
        + "This line range is still too large for the model context, so read_file returned a head/tail preview. "
        + `Use a smaller line range, for example read_file({ file_path: "${filePath}", offset: ${offset}, limit: 1 }), or use grep to find the relevant section.`
        + "</system-reminder>";
}
function isOverTextBudget(text) {
    const bytes = Buffer.byteLength(text, "utf8");
    if (bytes > LARGE_TEXT_AUTO_PAGE_BYTES) {
        return true;
    }
    if (bytes <= SAFE_TEXT_BUDGET_BYTES) {
        return false;
    }
    return countTokens(text) > MAX_TEXT_TOKENS;
}
async function renderPdfPagesAsImages(pdfBuffer, relativePath, pages, pageCount, maxImageBytes, imageDetail) {
    const firstPage = pages?.firstPage ?? 1;
    const lastPage = pages?.lastPage ?? Math.min(pageCount ?? MAX_PDF_PAGES_PER_REQUEST, MAX_PDF_PAGES_PER_REQUEST);
    const truncated = pages === undefined && pageCount !== undefined && pageCount > lastPage;
    try {
        const mupdf = await import("mupdf");
        const doc = mupdf.Document.openDocument(pdfBuffer, "application/pdf");
        const images = [];
        for (let i = firstPage - 1; i < lastPage; i++) {
            const page = doc.loadPage(i);
            const scale = 100 / 72;
            const pixmap = page.toPixmap(mupdf.Matrix.scale(scale, scale), mupdf.ColorSpace.DeviceRGB, false, true);
            const jpegData = pixmap.asJPEG(80, false);
            const jpegBuffer = Buffer.from(jpegData);
            const compressed = await compressImageForBudget(jpegBuffer, "image/jpeg", Math.min(MAX_IMAGE_BYTES, maxImageBytes));
            images.push({
                type: "image",
                mimeType: compressed.mimeType,
                data: compressed.buffer.toString("base64"),
                bytes: compressed.buffer.byteLength,
                ...(imageDetail ? { detail: imageDetail } : {}),
            });
        }
        if (images.length === 0) {
            return { ok: false, error: `mupdf produced no page images for ${relativePath}` };
        }
        return {
            ok: true,
            images,
            firstPage,
            lastPage,
            truncated,
        };
    }
    catch (error) {
        logCatch("warn", "tool.builtin.readFile.renderPdfPagesAsImages.catch690", error);
        const message = error instanceof Error ? error.message : String(error);
        return { ok: false, error: message || "mupdf rendering failed" };
    }
}
function sliceRenderedText(text, startLine, limit) {
    const lines = text.split(/\r?\n/);
    const startIndex = Math.max(0, startLine - 1);
    const selected = limit === undefined ? lines.slice(startIndex) : lines.slice(startIndex, startIndex + limit);
    const actualStart = selected.length > 0 ? startLine : Math.min(startLine, lines.length + 1);
    const actualEnd = selected.length > 0 ? actualStart + selected.length - 1 : actualStart - 1;
    return {
        lines: selected,
        startLine: actualStart,
        endLine: actualEnd,
        totalLines: lines.length,
        truncated: startIndex > 0 || (limit !== undefined && startIndex + limit < lines.length),
    };
}
function ensureTokenBudget(text, filePath, suggestedOffset) {
    if (isOverTextBudget(text)) {
        const action = suggestedOffset === undefined
            ? "Use offset and limit to read a smaller portion."
            : `Use a smaller limit, for example read_file({ file_path: "${filePath}", offset: ${suggestedOffset}, limit: 500 }).`;
        throw new PilotDeckToolRuntimeError("result_too_large", `File content from ${filePath} exceeds the text token budget. ${action}`);
    }
}
/**
 * Validate image integrity and attempt repair if truncated/corrupted.
 * Fast path: complete JPEGs (with EOI marker and > 1KB) pass through unchanged.
 * For suspicious images, attempt re-encode via sharp which can tolerate minor truncation.
 * Throws PilotDeckToolRuntimeError if the image is unrecoverably corrupt.
 */
async function validateAndRepairImage(buffer, mimeType) {
    const isJpeg = mimeType === "image/jpeg";
    const hasEoi = isJpeg && buffer.length >= 2
        && buffer[buffer.length - 2] === 0xff
        && buffer[buffer.length - 1] === 0xd9;
    if (isJpeg && hasEoi && buffer.length > 1000) {
        return { buffer, mimeType };
    }
    if (!isJpeg && buffer.length > 1000) {
        // For non-JPEG formats, do a quick decode check via sharp
        try {
            const sharpModule = await import("sharp");
            const sharp = sharpModule.default;
            await sharp(buffer).metadata();
            return { buffer, mimeType };
        }
        catch (caughtError) {
            logCatch("warn", "tool.builtin.readFile.validateAndRepairImage.catch753", caughtError);
            // Fall through to repair attempt
        }
    }
    try {
        const sharpModule = await import("sharp");
        const sharp = sharpModule.default;
        const repaired = await sharp(buffer).jpeg({ quality: 90 }).toBuffer();
        return { buffer: repaired, mimeType: "image/jpeg" };
    }
    catch (caughtError) {
        logCatch("warn", "tool.builtin.readFile.validateAndRepairImage.catch763", caughtError);
        throw new PilotDeckToolRuntimeError("invalid_tool_input", `Image file appears truncated or corrupted (${buffer.length} bytes). Cannot decode.`);
    }
}
async function prepareImageForModel(buffer, mimeType, maxBytes) {
    try {
        const validated = await validateAndRepairImage(buffer, mimeType);
        return { ok: true, image: await compressImageForBudget(validated.buffer, validated.mimeType, maxBytes) };
    }
    catch (error) {
        logCatch("warn", "tool.builtin.readFile.prepareImageForModel.catch782", error);
        return { ok: false, error: formatImageDecodeError(error) };
    }
}
function formatImageDecodeError(error) {
    const message = error instanceof Error ? error.message : String(error);
    return message.replace(/\s+/g, " ").slice(0, 300) || "unknown image decode error";
}
/**
 * Multi-pass image compressor. We size against a single byte budget (which
 * the model's own `maxImageBytes` constraint also enforces) — there's no
 * separate "image token" cap because multimodal LLMs price images by
 * dimensions or fixed tile cost, not by base64 length. A `bytes / 6`
 * heuristic on top of that just rejects perfectly cheap images (e.g. a
 * 250 KB JPEG that the model charges ~700 tokens for).
 *
 * Cascade: pass 1 = format-appropriate 1600px / quality 80, pass 2 =
 * 1200px JPEG quality 55, pass 3 = 800px JPEG quality 40. Only after all
 * three fail to fit do we surface `result_too_large`.
 */
async function compressImageForBudget(buffer, mimeType, maxBytes) {
    let output = buffer;
    let outputMimeType = mimeType;
    if (output.byteLength > maxBytes) {
        try {
            const sharpModule = await import("sharp");
            const sharp = sharpModule.default;
            const pipeline = sharp(buffer).rotate();
            if (mimeType === "image/png") {
                output = await pipeline
                    .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
                    .png({ compressionLevel: 9 })
                    .toBuffer();
                outputMimeType = "image/png";
            }
            else if (mimeType === "image/webp") {
                output = await pipeline
                    .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
                    .webp({ quality: 80 })
                    .toBuffer();
                outputMimeType = "image/webp";
            }
            else if (mimeType === "image/gif") {
                output = await pipeline
                    .resize({ width: 1200, height: 1200, fit: "inside", withoutEnlargement: true })
                    .png({ compressionLevel: 9 })
                    .toBuffer();
                outputMimeType = "image/png";
            }
            else {
                output = await pipeline
                    .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
                    .jpeg({ quality: 80 })
                    .toBuffer();
                outputMimeType = "image/jpeg";
            }
            if (output.byteLength > maxBytes) {
                output = await sharp(output)
                    .resize({ width: 1200, height: 1200, fit: "inside", withoutEnlargement: true })
                    .jpeg({ quality: 55 })
                    .toBuffer();
                outputMimeType = "image/jpeg";
            }
            if (output.byteLength > maxBytes) {
                output = await sharp(output)
                    .resize({ width: 800, height: 800, fit: "inside", withoutEnlargement: true })
                    .jpeg({ quality: 40 })
                    .toBuffer();
                outputMimeType = "image/jpeg";
            }
        }
        catch (caughtError) {
            logCatch("warn", "tool.builtin.readFile.compressImageForBudget.catch857", caughtError);
            // Fall back to the original bytes when image compression is unavailable.
        }
    }
    if (output.byteLength > maxBytes) {
        throw new PilotDeckToolRuntimeError("result_too_large", `Image content exceeds the read_file byte budget after compression attempts (${mimeType}).`, { mimeType: outputMimeType, bytes: output.byteLength, maxBytes });
    }
    return { buffer: output, mimeType: outputMimeType };
}
function checkReadFilePermission(inputPath, context) {
    const workspaceResolved = resolvePilotDeckWorkspacePath(inputPath, context, {
        mustExist: true,
        allowRegisteredReadFiles: true,
    });
    if (workspaceResolved.ok) {
        return { type: "passthrough" };
    }
    if (workspaceResolved.error.code !== "path_not_allowed") {
        return {
            type: "deny",
            reason: { type: "safety", message: workspaceResolved.error.message },
            message: workspaceResolved.error.message,
        };
    }
    const outsideResolved = resolvePilotDeckWorkspacePath(inputPath, context, {
        mustExist: true,
        allowOutsideWorkspace: true,
    });
    if (!outsideResolved.ok) {
        return {
            type: "deny",
            reason: { type: "safety", message: outsideResolved.error.message },
            message: outsideResolved.error.message,
        };
    }
    const rule = buildRecursiveReadFileRule(outsideResolved.absolutePath);
    const reason = {
        type: "tool",
        toolName: "read_file",
        message: "read_file targets a path outside the workspace.",
    };
    return {
        type: "ask",
        reason,
        request: {
            toolCallId: "",
            toolName: "read_file",
            inputSummary: JSON.stringify({ file_path: outsideResolved.absolutePath }),
            reason,
            options: [
                { id: "allow_once", label: "Allow once" },
                { id: "allow_session", label: "Allow this folder for this session", rules: [rule] },
                { id: "deny", label: "Deny" },
                { id: "cancel", label: "Cancel" },
            ],
            metadata: {
                externalPath: outsideResolved.absolutePath,
                allowedDirectory: path.dirname(outsideResolved.absolutePath),
                pattern: rule.pattern,
            },
        },
    };
}
function buildRecursiveReadFileRule(absolutePath) {
    return {
        source: "session",
        behavior: "allow",
        toolName: "read_file",
        pattern: path.join(path.dirname(absolutePath), "*"),
    };
}
