import { logCatch } from "../catchLogging.js";
import { PilotDeckToolRuntimeError } from "../protocol/errors.js";
import { resolvePilotDeckWorkspacePath } from "./filesystem/pathSafety.js";
import { checkFilesystemWritePermission } from "./filesystem/writePermissions.js";
import { createNodeFsPort } from "../execution-world/NodeFsPort.js";
import { buildStructuredPatch, buildUnifiedDiff, } from "./filesystem/structuredPatch.js";
import { ensureWriteSnapshotFresh, invalidateReadFileState, recordWriteSnapshot, validateWriteSnapshotFresh, } from "./filesystem/writeSnapshots.js";
import { formatSyntaxDiagnostics } from "./filesystem/syntaxDiagnostics.js";
export function createWriteFileTool(options = {}) {
    const fs = options.fs ?? createNodeFsPort();
    return {
        name: "write_file",
        aliases: ["Write"],
        description: "Writes a UTF-8 text file inside the workspace, or outside the workspace after explicit host permission.\n\nUsage:\n- The file_path parameter may be relative to the current workspace or an absolute path. Paths outside the workspace require explicit user permission before execution.\n- You may create a new file directly; use ls/glob/git status if you need to confirm it does not exist.\n- This tool will overwrite the existing file if there is one at the provided path.\n- You must read an existing file with read_file before writing to it. This tool will fail if an existing file was not read first.\n- If the target file changed after the last read, this tool will fail and you must read it again before writing.\n- Prefer the edit_file tool for modifying existing files. Only use this tool to create new files or for complete rewrites.\n- Prefer this tool for reusable scripts, generators, and parameterized helpers before running them with bash.\n- The returned filePath is always the resolved absolute path.\n- Do not create documentation files (*.md) or README files unless explicitly requested by the User.\n- Only use emojis if the user explicitly requests it. Avoid writing emojis to files unless asked.",
        kind: "filesystem",
        inputSchema: {
            type: "object",
            required: ["file_path", "content"],
            additionalProperties: false,
            properties: {
                file_path: {
                    type: "string",
                    description: "The path to the file to write. It may be relative to the current workspace or absolute. Paths outside the workspace require explicit user permission.",
                },
                content: {
                    type: "string",
                    description: "The content to write to the file.",
                },
            },
        },
        outputSchema: {
            type: "object",
            required: ["type", "filePath", "content", "structuredPatch", "originalFile"],
            additionalProperties: false,
            properties: {
                type: { type: "string", enum: ["create", "update"] },
                filePath: { type: "string" },
                content: { type: "string" },
                structuredPatch: {
                    type: "array",
                    items: {
                        type: "object",
                        required: ["oldStart", "oldLines", "newStart", "newLines", "lines"],
                        additionalProperties: false,
                        properties: {
                            oldStart: { type: "integer" },
                            oldLines: { type: "integer" },
                            newStart: { type: "integer" },
                            newLines: { type: "integer" },
                            lines: {
                                type: "array",
                                items: {
                                    type: "object",
                                    required: ["type", "text"],
                                    additionalProperties: false,
                                    properties: {
                                        type: { type: "string", enum: ["context", "delete", "add"] },
                                        text: { type: "string" },
                                    },
                                },
                            },
                        },
                    },
                },
                originalFile: { type: ["string", "null"] },
                gitDiff: {
                    type: "object",
                    required: ["path", "diff"],
                    additionalProperties: false,
                    properties: {
                        path: { type: "string" },
                        diff: { type: "string" },
                    },
                },
            },
        },
        isReadOnly: () => false,
        isConcurrencySafe: () => false,
        isDestructive: () => true,
        checkPermissions: async (input, context) => checkFilesystemWritePermission("write_file", input.file_path, context),
        validateInput: async (input, context) => {
            const resolved = resolvePilotDeckWorkspacePath(input.file_path, context, {
                forWrite: true,
                allowOutsideWorkspace: true,
            });
            if (!resolved.ok) {
                return {
                    ok: false,
                    issues: [{
                            path: "file_path",
                            code: "invalid_schema",
                            message: resolved.error.message,
                        }],
                };
            }
            try {
                await validateWriteSnapshotFresh(context, resolved.absolutePath, fs);
            }
            catch (error) {
                logCatch("warn", "tool.builtin.writeFile.validateInput.catch134", error);
                const normalized = error instanceof PilotDeckToolRuntimeError ? error.message : String(error);
                if (normalized === "File has not been read yet. Read it first before writing to it."
                    || normalized === "File has changed since the last read. Read it again before writing to it.") {
                    return {
                        ok: false,
                        issues: [{
                                path: "file_path",
                                code: "invalid_schema",
                                message: normalized,
                            }],
                    };
                }
                throw error;
            }
            return { ok: true, input };
        },
        execute: async (input, context) => {
            const resolved = resolvePilotDeckWorkspacePath(input.file_path, context, {
                forWrite: true,
                allowOutsideWorkspace: context.currentPermissionDecision?.type === "allow",
            });
            if (!resolved.ok) {
                throw new PilotDeckToolRuntimeError(resolved.error.code, resolved.error.message, resolved.error.details);
            }
            const freshness = await ensureWriteSnapshotFresh(context, resolved.absolutePath, fs);
            if (context.fileHistory) {
                await context.fileHistory.trackEdit(resolved.absolutePath, context.messageId ?? context.turnId);
            }
            const write = await fs.writeText(resolved.absolutePath, input.content, {
                allowOverwrite: true,
                workspaceRoot: resolved.root,
            });
            await context.fileHistory?.markEditCommitted?.(resolved.absolutePath, context.messageId ?? context.turnId);
            invalidateReadFileState(context, resolved.absolutePath);
            recordWriteSnapshot(context, resolved.absolutePath, input.content, write.mtimeMs);
            const type = write.action === "created" ? "create" : "update";
            const structuredPatch = buildStructuredPatch(freshness.previousContent, input.content);
            const gitDiffText = buildUnifiedDiff(resolved.relativePath, freshness.previousContent, input.content);
            const data = {
                type,
                filePath: resolved.absolutePath,
                content: input.content,
                structuredPatch,
                originalFile: freshness.previousContent,
                ...(gitDiffText ? { gitDiff: { path: resolved.relativePath, diff: gitDiffText } } : {}),
            };
            const update = {
                absolutePath: resolved.absolutePath,
                relativePath: resolved.relativePath,
                root: resolved.root,
                content: input.content,
                previousContent: freshness.previousContent,
            };
            await context.fileUpdateNotifier?.didChange?.(update);
            await context.fileUpdateNotifier?.didSave?.(update);
            const successText = `${type === "create" ? "Created" : "Overwrote"} ${resolved.relativePath}.`;
            const syntaxDiagnostics = await formatSyntaxDiagnostics(resolved.relativePath, input.content);
            return {
                content: [{
                        type: "text",
                        text: syntaxDiagnostics ? `${successText}\n\n${syntaxDiagnostics}` : successText,
                    }],
                data,
                metadata: {
                    bytesWritten: Buffer.byteLength(input.content, "utf8"),
                    mtimeMs: write.mtimeMs,
                },
            };
        },
    };
}
