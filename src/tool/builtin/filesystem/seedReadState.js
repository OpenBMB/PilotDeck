import { stat } from "node:fs/promises";
import { resolvePilotDeckWorkspacePath } from "./pathSafety.js";
import { readTextFile } from "./readTextFile.js";
import { recordWriteSnapshot } from "./writeSnapshots.js";
import { hasBinaryExtension, isBlockedDevicePath, isImagePath, isNotebookPath, isPdfPath, } from "./fileTypeSafety.js";
import { PilotDeckToolRuntimeError } from "../../protocol/errors.js";
export async function seedAgentReadState(config, state, filePath, mtimeMs) {
    const pathContext = {
        cwd: config.cwd,
        permissionMode: config.permissionMode,
        permissionContext: config.permissionContext,
        allowedReadFiles: [...state.allowedReadFiles],
    };
    const resolved = resolvePilotDeckWorkspacePath(filePath, pathContext, {
        mustExist: true,
        allowRegisteredReadFiles: true,
    });
    if (!resolved.ok) {
        throw new PilotDeckToolRuntimeError(resolved.error.code, resolved.error.message, resolved.error.details);
    }
    if (isBlockedDevicePath(resolved.absolutePath)
        || hasBinaryExtension(resolved.absolutePath)
        || isImagePath(resolved.absolutePath)
        || isPdfPath(resolved.absolutePath)
        || isNotebookPath(resolved.absolutePath)) {
        throw new PilotDeckToolRuntimeError("invalid_tool_input", "seedReadState supports only text files previously read by read_file.");
    }
    const expectedMtimeMs = Math.floor(mtimeMs);
    const beforeRead = await stat(resolved.absolutePath);
    if (!beforeRead.isFile()) {
        throw new PilotDeckToolRuntimeError("file_conflict", `${resolved.absolutePath} is not a regular file.`);
    }
    if (Math.floor(beforeRead.mtimeMs) !== expectedMtimeMs)
        return { applied: false };
    const content = await readTextFile(resolved.absolutePath);
    const afterRead = await stat(resolved.absolutePath);
    if (!afterRead.isFile()) {
        throw new PilotDeckToolRuntimeError("file_conflict", `${resolved.absolutePath} is not a regular file.`);
    }
    if (Math.floor(afterRead.mtimeMs) !== expectedMtimeMs)
        return { applied: false };
    state.allowedReadFiles.add(resolved.absolutePath);
    state.readFileState.set(`${resolved.absolutePath}::text::1::all::`, {
        mtimeMs: expectedMtimeMs,
        kind: "text",
    });
    recordWriteSnapshot({ writeSnapshots: state.writeSnapshots }, resolved.absolutePath, content, expectedMtimeMs);
    return { applied: true };
}
