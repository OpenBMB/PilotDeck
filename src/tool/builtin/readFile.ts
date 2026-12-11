import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import type { PilotDeckToolDefinition } from "../protocol/types.js";
import type { PermissionResult, PermissionRule } from "../../permission/index.js";
import { PilotDeckToolRuntimeError } from "../protocol/errors.js";
import { applyResultSizeLimit } from "../protocol/result.js";
import { resolvePilotDeckWorkspacePath } from "./filesystem/pathSafety.js";
import { readFileInRange, type ReadFileRangeResult } from "./filesystem/readFileInRange.js";
import {
  countPdfPages,
  getImageMimeType,
  hasBinaryExtension,
  isBlockedDevicePath,
  isImagePath,
  isNotebookPath,
  isPdfPath,
  parsePdfPageRange,
} from "./filesystem/fileTypeSafety.js";
import { readNotebook } from "./filesystem/readNotebook.js";
import { recordWriteSnapshot } from "./filesystem/writeSnapshots.js";
import { countTokens } from "../../context/budget/tokenizer.js";
import { compressImageToFit } from "../../model/request/compressImage.js";

export type ReadFileInput = {
  file_path: string;
  offset?: number;
  limit?: number;
  char_offset?: number;
  pages?: string;
};

const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const MAX_TEXT_TOKENS = 25_000;
const LARGE_TEXT_AUTO_PAGE_BYTES = 200_000;
const SAFE_TEXT_BUDGET_BYTES = 80_000;
const OVERSIZED_LINE_PREVIEW_BYTES = 20_000;
const DEFAULT_LARGE_TEXT_PREVIEW_LINES = 2_000;
const CHARACTER_PAGE_SIZE = 4_000;
const MAX_PDF_PAGES_PER_REQUEST = 20;
const PDF_AT_MENTION_INLINE_THRESHOLD = 10;
const PDF_EXTRACT_SIZE_THRESHOLD = 3 * 1024 * 1024;
const FILE_UNCHANGED_STUB =
  "File unchanged since the last read. Refer to the earlier read_file result instead of re-reading it.";

// Remote workspaces render a local snapshot but expose the server path in
// continuation hints. This option is host-owned, never part of the tool schema.
export function createReadFileTool(options: { displayPath?: string } = {}): PilotDeckToolDefinition<ReadFileInput> {
  return {
    name: "read_file",
    aliases: ["Read"],
    description:
      "Reads a file from the current workspace. You can access workspace files directly by using this tool.\n"
      + "If the User provides a path to a file, assume that path is valid as long as it resolves inside the current workspace. "
      + "It is okay to read a file that does not exist; an error will be returned.\n\nUsage:\n"
      + "- The file_path parameter may be a workspace-relative path or an absolute path, but it must resolve inside the current workspace\n"
      + "- If the user asks you to send or share a file, use send_attachment instead of read_file; do not inspect arbitrary binary files before sending them\n"
      + "- By default, offset is 1 and the tool reads from the beginning of the file\n"
      + "- You can optionally specify offset and limit (especially handy for long files), but it's recommended to read the whole file by not providing these parameters\n"
      + "- Results are returned using cat -n format, with line numbers starting at 1\n"
      + "- For oversized text lines (including JSONL), use offset for the line and char_offset for a zero-based UTF-16 character offset within it; each page returns a continuation offset\n"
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
          description:
            "The relative or absolute path to the file to read. The path must resolve inside the current workspace.",
        },
        offset: {
          type: "integer",
          description:
            "The 1-based line number to start reading from. Only provide if the file is too large to read at once.",
        },
        limit: {
          type: "integer",
          description:
            "The number of lines to read. Only provide if the file is too large to read at once.",
        },
        char_offset: {
          type: "integer",
          minimum: 0,
          description: "Zero-based UTF-16 character offset within the single text line selected by offset. Reads at most 4000 characters; ignores limit.",
        },
        pages: {
          type: "string",
          description:
            "Page range for PDF files (e.g., \"1-5\", \"3\", \"10-20\"). Only applicable to PDF files. Maximum 20 pages per request.",
        },
      },
    },
    maxResultBytes: 200_000,
    isReadOnly: () => true,
    isConcurrencySafe: () => false,
    checkPermissions: async (input, context): Promise<PermissionResult> =>
      checkReadFilePermission(input.file_path, context),
    validateInput: async (input, context) => {
      if (input.char_offset !== undefined && (!Number.isInteger(input.char_offset) || input.char_offset < 0)) {
        return {
          ok: false,
          issues: [{ path: "char_offset", code: "invalid_schema", message: "char_offset must be a non-negative integer." }],
        };
      }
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
        input = rest as ReadFileInput;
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

      const absolutePath = path.resolve(
        path.isAbsolute(input.file_path) ? input.file_path : path.join(context.cwd, input.file_path),
      );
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
      const displayPath = options.displayPath ?? input.file_path;
      const resolved = resolvePilotDeckWorkspacePath(input.file_path, context, {
        mustExist: true,
        allowRegisteredReadFiles: true,
        allowOutsideWorkspace: context.currentPermissionDecision?.type === "allow",
      });
      if (!resolved.ok) {
        throw new PilotDeckToolRuntimeError(resolved.error.code, resolved.error.message, resolved.error.details);
      }

      const fileStat = await stat(resolved.absolutePath);
      const kind = classifyReadKind(resolved.absolutePath);
      if (input.char_offset !== undefined) {
        if (kind !== "text") {
          throw new PilotDeckToolRuntimeError("invalid_tool_input", "char_offset is only supported for text files.");
        }
        const ranged = await readFileInRange(resolved.absolutePath, input.offset ?? 1, 1, context.abortSignal);
        await recordWriteSnapshot(context, resolved.absolutePath, ranged.content, ranged.mtimeMs,
          { offset: ranged.startLine, limit: 1, fullHash: false });
        return renderCharacterPage(ranged, displayPath, input.char_offset);
      }
      const readState = context.readFileState ?? (context.readFileState = new Map());
      const dedupKey = buildReadStateKey(resolved.absolutePath, kind, input.offset, input.limit, input.pages);
      const previous = readState.get(dedupKey);
      const managedRevision = await context.fileHistory?.readVersion?.(resolved.absolutePath);
      if (previous && previous.mtimeMs === Math.floor(fileStat.mtimeMs) && previous.managedRevision === managedRevision) {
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
        const imageBuffer = await readFile(resolved.absolutePath, { signal: context.abortSignal });
        const preparedImage = await prepareImageForModel(imageBuffer, mimeType, MAX_IMAGE_BYTES);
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
          managedRevision,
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

        const pdfBuffer = await readFile(resolved.absolutePath, { signal: context.abortSignal });
        const pageCount = await countPdfPages(pdfBuffer);

        if (
          parsedPages
          && pageCount !== undefined
          && parsedPages.lastPage > pageCount
        ) {
          throw new PilotDeckToolRuntimeError(
            "invalid_tool_input",
            `PDF page range ${input.pages} exceeds the detected page count (${pageCount}).`,
          );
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
          const rendered = await renderPdfPagesAsImages(
            pdfBuffer,
            resolved.relativePath,
            parsedPages,
            pageCount,
            context.modelMultimodal?.maxImageBytes ?? MAX_IMAGE_BYTES,
            context.modelMultimodal?.imageDetail,
          );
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
          managedRevision,
            mtimeMs: Math.floor(fileStat.mtimeMs),
            kind,
            offset: input.offset,
            limit: input.limit,
            pages: input.pages,
          });
          return {
            content: [{
              type: "text" as const,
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
          throw new PilotDeckToolRuntimeError(
            "invalid_tool_input",
            `This PDF has ${pageCount} pages, which is too many to read at once. ` +
            `Use the pages parameter to read specific page ranges (e.g., pages: "1-5"). ` +
            `Maximum ${MAX_PDF_PAGES_PER_REQUEST} pages per request.`,
          );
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
          const rendered = await renderPdfPagesAsImages(
            pdfBuffer,
            resolved.relativePath,
            undefined,
            pageCount,
            context.modelMultimodal?.maxImageBytes ?? MAX_IMAGE_BYTES,
            context.modelMultimodal?.imageDetail,
          );
          if (rendered.ok) {
            readState.set(dedupKey, {
          managedRevision,
              mtimeMs: Math.floor(fileStat.mtimeMs),
              kind,
              offset: input.offset,
              limit: input.limit,
              pages: input.pages,
            });
            const degradeReason = !supportsPdf ? "model does not support PDF input" : `file exceeds ${PDF_EXTRACT_SIZE_THRESHOLD / 1024 / 1024}MB threshold`;
            return {
              content: [{
                type: "text" as const,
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
          managedRevision,
          mtimeMs: Math.floor(fileStat.mtimeMs),
          kind,
          offset: input.offset,
          limit: input.limit,
          pages: input.pages,
        });
        return {
          content: [
            {
              type: "text" as const,
              text: `PDF file read: ${resolved.relativePath} (${fileStat.size} bytes${pageCount ? `, ${pageCount} pages` : ""})`,
            },
          ],
          supplementalMessages: [{
            role: "user",
            content: [
              {
                type: "pdf" as const,
                mimeType: "application/pdf" as const,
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
        const notebook = await readNotebook(resolved.absolutePath);
        const ranged = sliceRenderedText(notebook.text, offset, input.limit);
        const numbered = renderNumberedLines(ranged.lines, ranged.startLine);
        ensureTokenBudget(numbered, resolved.relativePath);
        readState.set(dedupKey, {
          managedRevision,
          mtimeMs: Math.floor(fileStat.mtimeMs),
          kind,
          offset: input.offset,
          limit: input.limit,
          pages: input.pages,
        });
        await recordWriteSnapshot(
          context,
          resolved.absolutePath,
          await readFile(resolved.absolutePath, { encoding: "utf8", signal: context.abortSignal }),
          fileStat.mtimeMs,
          { offset: input.offset, limit: input.limit },
        );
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
      let ranged = await readFileInRange(resolved.absolutePath, offset, effectiveLimit, context.abortSignal);
      let text = renderReadableRange(ranged.content, ranged.startLine, ranged.totalLines);
      let autoPaged = input.limit === undefined && effectiveLimit !== undefined;
      let toolResultRefAutoPaged = false;
      if (autoPaged) {
        while (isOverTextBudget(text) && ranged.lineCount > 1) {
          const nextLimit = Math.max(1, Math.floor(ranged.lineCount / 2));
          ranged = await readFileInRange(resolved.absolutePath, offset, nextLimit, context.abortSignal);
          text = renderReadableRange(ranged.content, ranged.startLine, ranged.totalLines);
        }
      }
      if (!autoPaged && isManagedToolResultRefPath(resolved.relativePath)) {
        while (isOverTextBudget(text) && ranged.lineCount > 1) {
          const nextLimit = Math.max(1, Math.floor(ranged.lineCount / 2));
          ranged = await readFileInRange(resolved.absolutePath, offset, nextLimit, context.abortSignal);
          text = renderReadableRange(ranged.content, ranged.startLine, ranged.totalLines);
          toolResultRefAutoPaged = true;
        }
      }
      if (ranged.lineCount === 1 && isOverTextBudget(text)) {
        await recordWriteSnapshot(context, resolved.absolutePath, ranged.content, ranged.mtimeMs,
          { offset: ranged.startLine, limit: 1, fullHash: false });
        return renderCharacterPage(ranged, displayPath, 0);
      }
      if (isOverTextBudget(text) && input.limit === undefined) {
        const firstLine = await readFileInRange(resolved.absolutePath, offset, 1, context.abortSignal);
        if (isOverTextBudget(firstLine.content)) {
          await recordWriteSnapshot(context, resolved.absolutePath, firstLine.content, firstLine.mtimeMs,
            { offset: firstLine.startLine, limit: 1, fullHash: false });
          return renderCharacterPage(firstLine, displayPath, 0);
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
        text += renderReadMoreNotice(displayPath, ranged.endLine + 1, ranged.lineCount);
      }
      if (toolResultRefAutoPaged && ranged.truncated) {
        text += renderToolResultRefReadMoreNotice(displayPath, ranged.endLine + 1, ranged.lineCount);
      }
      readState.set(dedupKey, {
          managedRevision,
        mtimeMs: ranged.mtimeMs,
        kind,
        offset: input.offset,
        limit: input.limit,
        pages: input.pages,
      });
      await recordWriteSnapshot(
        context,
        resolved.absolutePath,
        ranged.fullContent ?? ranged.content,
        ranged.mtimeMs,
        { offset: input.offset, limit: input.limit ?? (ranged.fullContent === undefined ? ranged.lineCount : undefined), fullHash: ranged.fullContent !== undefined },
      );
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

function renderCharacterPage(ranged: ReadFileRangeResult, filePath: string, charOffset: number) {
  const end = Math.min(ranged.content.length, charOffset + CHARACTER_PAGE_SIZE);
  const nextCharOffset = end < ranged.content.length ? end : undefined;
  const truncated = ranged.truncated || nextCharOffset !== undefined;
  let text = renderReadableRange(ranged.content.slice(charOffset, end), ranged.startLine, ranged.totalLines);
  if (nextCharOffset !== undefined) {
    text += "\n<system-reminder>Continue this line with read_file("
      + JSON.stringify({ file_path: filePath, offset: ranged.startLine, char_offset: nextCharOffset })
      + ").</system-reminder>";
  } else if (ranged.endLine < ranged.totalLines) {
    text += renderReadMoreNotice(filePath, ranged.endLine + 1, 1);
  }
  return {
    content: [{ type: "text" as const, text }],
    data: {
      filePath,
      kind: "text" as const,
      startLine: ranged.startLine,
      endLine: ranged.endLine,
      totalLines: ranged.totalLines,
      charOffset,
      autoPaged: true,
      nextCharOffset,
      nextOffset: nextCharOffset === undefined && ranged.endLine < ranged.totalLines ? ranged.endLine + 1 : undefined,
      truncated,
    },
    metadata: { truncated },
  };
}

function classifyReadKind(filePath: string): "text" | "image" | "pdf" | "notebook" {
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

function buildReadStateKey(
  filePath: string,
  kind: "text" | "image" | "pdf" | "notebook",
  offset?: number,
  limit?: number,
  pages?: string,
): string {
  return `${filePath}::${kind}::${offset ?? 1}::${limit ?? "all"}::${pages ?? ""}`;
}

function renderReadableRange(content: string, startLine: number, totalLines: number): string {
  if (content.length > 0) {
    return renderNumberedLines(content.split("\n"), startLine);
  }
  if (totalLines === 0) {
    return "<system-reminder>Warning: the file exists but the contents are empty.</system-reminder>";
  }
  return `<system-reminder>Warning: the file exists but is shorter than the provided offset (${startLine}). The file has ${totalLines} lines.</system-reminder>`;
}

function renderNumberedLines(lines: string[], startLine: number): string {
  return lines.map((line, index) => `${startLine + index}|${line}`).join("\n");
}

function renderReadMoreNotice(filePath: string, nextOffset: number, limit: number): string {
  return "\n<system-reminder>"
    + `The file is too large to read in one response, so read_file returned the first ${limit} lines. `
    + `Continue with read_file({ file_path: "${filePath}", offset: ${nextOffset}, limit: ${limit} }) if you need more.`
    + "</system-reminder>";
}

function renderToolResultRefReadMoreNotice(filePath: string, nextOffset: number, limit: number): string {
  return "\n<system-reminder>"
    + `The persisted tool result was too large for the requested range, so read_file returned ${limit} lines. `
    + `Continue with read_file({ file_path: "${filePath}", offset: ${nextOffset}, limit: ${limit} }) if you need more.`
    + "</system-reminder>";
}

function isManagedToolResultRefPath(filePath: string): boolean {
  return /^\.pilotdeck[\\/]tool-results[\\/]refs[\\/]result-\d+\.(?:txt|json)$/.test(filePath);
}

function renderOversizedLinePreview(text: string, filePath: string, offset: number): string {
  const limitedContent = applyResultSizeLimit([{ type: "text", text }], OVERSIZED_LINE_PREVIEW_BYTES).content[0];
  const limited = limitedContent?.type === "text" ? limitedContent.text : text;
  return limited
    + "\n<system-reminder>"
    + "This line range is still too large for the model context, so read_file returned a head/tail preview. "
    + `Use a smaller line range, for example read_file({ file_path: "${filePath}", offset: ${offset}, limit: 1 }), or use grep to find the relevant section.`
    + "</system-reminder>";
}

function isOverTextBudget(text: string): boolean {
  const bytes = Buffer.byteLength(text, "utf8");
  if (bytes > LARGE_TEXT_AUTO_PAGE_BYTES) {
    return true;
  }
  if (bytes <= SAFE_TEXT_BUDGET_BYTES) {
    return false;
  }
  return countTokens(text) > MAX_TEXT_TOKENS;
}

async function renderPdfPagesAsImages(
  pdfBuffer: Buffer,
  relativePath: string,
  pages: { firstPage: number; lastPage: number } | undefined,
  pageCount: number | undefined,
  maxImageBytes: number,
  imageDetail: "auto" | "low" | "high" | undefined,
): Promise<{
  ok: true;
  images: Array<{
    type: "image";
    mimeType: string;
    data: string;
    bytes: number;
    detail?: "auto" | "low" | "high";
  }>;
  firstPage: number;
  lastPage: number;
  truncated: boolean;
} | {
  ok: false;
  error: string;
}> {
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
      const pixmap = page.toPixmap(
        mupdf.Matrix.scale(scale, scale),
        mupdf.ColorSpace.DeviceRGB,
        false,
        true,
      );
      const jpegData = pixmap.asJPEG(80, false);
      const jpegBuffer = Buffer.from(jpegData);

      const compressed = await compressImageForBudget(
        jpegBuffer,
        "image/jpeg",
        Math.min(MAX_IMAGE_BYTES, maxImageBytes),
      );
      images.push({
        type: "image" as const,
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
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, error: message || "mupdf rendering failed" };
  }
}

function sliceRenderedText(
  text: string,
  startLine: number,
  limit?: number,
): { lines: string[]; startLine: number; endLine: number; totalLines: number; truncated: boolean } {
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

function ensureTokenBudget(text: string, filePath: string, suggestedOffset?: number): void {
  if (isOverTextBudget(text)) {
    const action = suggestedOffset === undefined
      ? "Use offset and limit to read a smaller portion."
      : `Use a smaller limit, for example read_file({ file_path: "${filePath}", offset: ${suggestedOffset}, limit: 500 }).`;
    throw new PilotDeckToolRuntimeError(
      "result_too_large",
      `File content from ${filePath} exceeds the text token budget. ${action}`,
    );
  }
}

/**
 * Validate image integrity and attempt repair if truncated/corrupted.
 * Fast path: complete JPEGs (with EOI marker and > 1KB) pass through unchanged.
 * For suspicious images, attempt re-encode via sharp which can tolerate minor truncation.
 * Throws PilotDeckToolRuntimeError if the image is unrecoverably corrupt.
 */
async function validateAndRepairImage(
  buffer: Buffer,
  mimeType: string,
): Promise<{ buffer: Buffer; mimeType: string }> {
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
    } catch {
      // Fall through to repair attempt
    }
  }

  try {
    const sharpModule = await import("sharp");
    const sharp = sharpModule.default;
    const repaired = await sharp(buffer).jpeg({ quality: 90 }).toBuffer();
    return { buffer: repaired, mimeType: "image/jpeg" };
  } catch {
    throw new PilotDeckToolRuntimeError(
      "invalid_tool_input",
      `Image file appears truncated or corrupted (${buffer.length} bytes). Cannot decode.`,
    );
  }
}

async function prepareImageForModel(
  buffer: Buffer,
  mimeType: string,
  maxBytes: number,
): Promise<
  | { ok: true; image: { buffer: Buffer; mimeType: string } }
  | { ok: false; error: string }
> {
  try {
    const validated = await validateAndRepairImage(buffer, mimeType);
    return { ok: true, image: await compressImageForBudget(validated.buffer, validated.mimeType, maxBytes) };
  } catch (error) {
    return { ok: false, error: formatImageDecodeError(error) };
  }
}

function formatImageDecodeError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(/\s+/g, " ").slice(0, 300) || "unknown image decode error";
}

async function compressImageForBudget(
  buffer: Buffer,
  mimeType: string,
  maxBytes: number,
): Promise<{ buffer: Buffer; mimeType: string }> {
  const image = await compressImageToFit(buffer, mimeType, maxBytes);
  if (!image) {
    throw new PilotDeckToolRuntimeError(
      "result_too_large",
      `Image content exceeds the read_file byte budget after compression attempts (${mimeType}).`,
      { mimeType, bytes: buffer.byteLength, maxBytes },
    );
  }
  return image;
}

function checkReadFilePermission(
  inputPath: string,
  context: Parameters<NonNullable<PilotDeckToolDefinition<ReadFileInput>["checkPermissions"]>>[1],
): PermissionResult {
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
    type: "tool" as const,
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

function buildRecursiveReadFileRule(absolutePath: string): PermissionRule {
  return {
    source: "session",
    behavior: "allow",
    toolName: "read_file",
    pattern: path.join(path.dirname(absolutePath), "*"),
  };
}
