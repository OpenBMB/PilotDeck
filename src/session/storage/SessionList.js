import { logCaughtError } from "../diagnostics/catchLog.js";
import { open, readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { getPilotProjectChatDir } from "../../pilot/index.js";
import { mergeMetadata } from "../metadata/SessionMetadataStore.js";
import { readSessionLite, SESSION_LITE_READ_BYTES } from "./SessionLiteReader.js";
import { readTranscript } from "../transcript/TranscriptReader.js";
import { validateSessionEventLog } from "../events/SessionEventLogValidation.js";
import { validateSessionDomainLog } from "../events/SessionDomainValidation.js";
import { sanitizeSessionIdForPath } from "./ProjectSessionStorage.js";
const ALWAYS_ON_AUXILIARY_PATTERN = /^always-on-(discovery|workspace|report)[:\-]/;
const SESSION_METADATA_SCAN_CHUNK_BYTES = 64 * 1024;
const MAX_SESSION_METADATA_LINE_BYTES = 128 * 1024;
function isInternalSession(sessionId) {
    return ALWAYS_ON_AUXILIARY_PATTERN.test(sessionId);
}
export async function listProjectSessions(options) {
    const chatDir = options.chatDir ?? getPilotProjectChatDir(options.projectRoot, options.pilotHome);
    let names;
    try {
        names = await readdir(chatDir);
    }
    catch (caughtError) {
        logCaughtError("src/session/storage/SessionList.ts:31 listProjectSessions", caughtError, {});
        if (caughtError?.code === "ENOENT")
            return [];
        throw caughtError;
    }
    const sessions = [];
    for (const name of names) {
        if (!name.endsWith(".jsonl")) {
            continue;
        }
        const sessionId = name.slice(0, -".jsonl".length);
        if (!options.includeInternal && isInternalSession(sessionId)) {
            continue;
        }
        const info = await readListedSessionInfo(join(chatDir, name), sessionId, options.projectRoot);
        if (info)
            sessions.push(info);
    }
    sessions.sort((left, right) => right.lastModified - left.lastModified);
    const offset = Math.max(0, options.offset ?? 0);
    const limit = options.limit ?? sessions.length;
    return sessions.slice(offset, limit === 0 ? undefined : offset + limit);
}
async function readListedSessionInfo(path, sessionId, projectRoot) {
    const info = await readSessionInfo(path, sessionId, projectRoot);
    if (info)
        return info;
    const history = await readTranscript(path);
    if (history.entries.length === 0 && history.diagnostics.length === 0)
        return null;
    const durableId = history.entries[0]?.sessionId;
    if (history.diagnostics.some(item => item.severity === "error")
        || !durableId || history.entries.some(entry => entry.sessionId !== durableId)) {
        throw new Error(`Session catalog history is invalid or unavailable: ${sessionId}`);
    }
    try {
        validateSessionEventLog(history.entries);
        validateSessionDomainLog(history.entries);
    }
    catch (cause) {
        throw new Error(`Session catalog history is invalid or unavailable: ${sessionId}`, { cause });
    }
    // Valid histories may be outside the filename scope or have no display summary.
    return null;
}
export async function readSessionInfo(path, sessionId, projectRoot) {
    const history = await readTranscript(path);
    if (history.diagnostics.some(item => item.severity === "error"))
        return null;
    const durableId = history.entries[0]?.sessionId;
    if (!durableId || history.entries.some(entry => entry.sessionId !== durableId))
        return null;
    const nativeId = path.split(/[\\/]/).pop()?.replace(/\.jsonl$/, "");
    if (sanitizeSessionIdForPath(durableId) !== nativeId || (sessionId !== nativeId && sessionId !== durableId))
        return null;
    try {
        validateSessionEventLog(history.entries);
        validateSessionDomainLog(history.entries);
    }
    catch (caughtError) {
        logCaughtError("src/session/storage/SessionList.ts:70 readSessionInfo", caughtError, { sessionId: sessionId });
        return null;
    }
    sessionId = durableId;
    const lite = await readSessionLite(path);
    if (!lite)
        return null;
    const fastInfo = parseSessionInfoFromLite(sessionId, lite, projectRoot);
    if (fastInfo && lite.size <= SESSION_LITE_READ_BYTES)
        return fastInfo;
    const tailSnapshot = readLatestTailSnapshot(lite);
    if (tailSnapshot) {
        const snapshotInfo = parseSessionInfoFromMetadata(sessionId, lite, tailSnapshot, projectRoot);
        if (snapshotInfo)
            return mergeSessionInfo(fastInfo, snapshotInfo);
    }
    // Large inline media can make the first JSONL record exceed the 64 KiB
    // preview. Fall back unless the preview includes a complete latest metadata
    // record; an older head title must not hide a newer oversized tail record.
    const metadata = await readLastSessionMetadata(path);
    const metadataInfo = metadata
        ? parseSessionInfoFromMetadata(sessionId, lite, metadata, projectRoot)
        : null;
    return mergeSessionInfo(fastInfo, metadataInfo);
}
function mergeSessionInfo(fastInfo, metadataInfo) {
    if (!metadataInfo)
        return fastInfo;
    if (!fastInfo)
        return metadataInfo;
    return {
        ...fastInfo,
        ...metadataInfo,
        firstPrompt: metadataInfo.firstPrompt ?? fastInfo.firstPrompt,
        createdAt: metadataInfo.createdAt ?? fastInfo.createdAt,
    };
}
function readLatestTailSnapshot(lite) {
    if (lite.size <= SESSION_LITE_READ_BYTES) {
        return undefined;
    }
    // The tail starts at an arbitrary byte offset, so its first line can be
    // partial. Any complete metadata record after it is necessarily newer.
    let latestMetadata;
    const lines = lite.tail.split(/\r?\n/);
    for (const line of lines.slice(1)) {
        if (!line.includes('"type":"session_metadata"'))
            continue;
        const metadata = parseSessionMetadataLine(line);
        if (!metadata)
            return undefined;
        latestMetadata = metadata;
    }
    // Metadata records are patches. Only `reappendTail()` writes an explicit
    // full snapshot, so ordinary trailing patches cannot skip title recovery.
    if (latestMetadata?.isSnapshot === true
        && (latestMetadata.title?.trim()
            || latestMetadata.aiTitle?.trim()
            || latestMetadata.lastPrompt?.trim()
            || latestMetadata.firstPrompt?.trim())) {
        return latestMetadata;
    }
    return undefined;
}
export function parseSessionInfoFromLite(sessionId, lite, projectRoot) {
    const source = `${lite.head}\n${lite.tail}`;
    const customTitle = lastMetadataStringField(source, "title");
    const aiTitle = lastMetadataStringField(source, "aiTitle");
    const tag = lastMetadataStringField(source, "tag");
    const parentSessionId = lastMetadataStringField(source, "parentSessionId");
    const forkedFromTurnId = lastMetadataStringField(source, "forkedFromTurnId");
    const firstPrompt = firstAcceptedInputText(lite.head);
    const lastPrompt = lastAcceptedInputText(lite.tail) ?? firstPrompt;
    const summary = customTitle ?? aiTitle ?? lastPrompt;
    if (!summary) {
        return null;
    }
    const firstCreatedAt = firstJsonStringField(lite.head, "createdAt");
    return {
        sessionId,
        summary,
        lastModified: lite.mtime,
        fileSize: lite.size,
        customTitle,
        aiTitle,
        firstPrompt,
        cwd: projectRoot,
        tag,
        createdAt: firstCreatedAt ? Date.parse(firstCreatedAt) : undefined,
        parentSessionId,
        forkedFromTurnId,
    };
}
function firstAcceptedInputText(head) {
    for (const line of head.split(/\r?\n/)) {
        if (!line.includes('"type":"accepted_input"')) {
            continue;
        }
        try {
            const entry = JSON.parse(line);
            const text = entry.messages?.flatMap((message) => message.content ?? []).find((block) => block.type === "text")?.text;
            if (text?.trim()) {
                return text.trim();
            }
        }
        catch (caughtError) {
            logCaughtError("src/session/storage/SessionList.ts:186 firstAcceptedInputText", caughtError, {}, { expected: true });
            return undefined;
        }
    }
    return undefined;
}
function lastAcceptedInputText(tail) {
    let last;
    for (const line of tail.split(/\r?\n/)) {
        if (!line.includes('"type":"accepted_input"')) {
            continue;
        }
        try {
            const entry = JSON.parse(line);
            const text = entry.messages?.flatMap((message) => message.content ?? []).find((block) => block.type === "text")?.text;
            if (text?.trim()) {
                last = text.trim();
            }
        }
        catch (caughtError) {
            logCaughtError("src/session/storage/SessionList.ts:207 lastAcceptedInputText", caughtError, {}, { expected: true });
            // partial line at tail boundary — skip
        }
    }
    return last;
}
function firstJsonStringField(source, field) {
    const match = source.match(new RegExp(`"${escapeRegExp(field)}"\\s*:\\s*"((?:\\\\.|[^"])*)"`));
    return match?.[1] ? unescapeJsonString(match[1]) : undefined;
}
function lastJsonStringField(source, field) {
    const regex = new RegExp(`"${escapeRegExp(field)}"\\s*:\\s*"((?:\\\\.|[^"])*)"`, "g");
    let value;
    for (const match of source.matchAll(regex)) {
        if (match[1]) {
            value = unescapeJsonString(match[1]);
        }
    }
    return value;
}
/**
 * Like {@link lastJsonStringField} but restricted to JSONL lines whose
 * `"type"` is `"session_metadata"`. The old approach scanned the entire
 * raw head+tail text for `"title"`, which would pick up stray `"title"`
 * keys from tool-call inputs, web-search results, or activity frames —
 * causing the sidebar to display an intermediate tool argument instead
 * of the actual session title.
 */
function lastMetadataStringField(source, field) {
    const fieldRegex = new RegExp(`"${escapeRegExp(field)}"\\s*:\\s*"((?:\\\\.|[^"])*)"`);
    let value;
    for (const line of source.split(/\r?\n/)) {
        if (!line.includes('"session_metadata"'))
            continue;
        const match = line.match(fieldRegex);
        if (match?.[1]) {
            value = unescapeJsonString(match[1]);
        }
    }
    return value;
}
function unescapeJsonString(value) {
    return JSON.parse(`"${value}"`);
}
function escapeRegExp(value) {
    return value.replace(/[\\^$*+?.()|[\]{}]/g, "\\$&");
}
function parseSessionInfoFromMetadata(sessionId, lite, metadata, projectRoot) {
    const summary = metadata.title ?? metadata.aiTitle ?? metadata.lastPrompt ?? metadata.firstPrompt;
    if (!summary?.trim())
        return null;
    const firstCreatedAt = firstJsonStringField(lite.head, "createdAt");
    return {
        sessionId,
        summary,
        lastModified: lite.mtime,
        fileSize: lite.size,
        customTitle: metadata.title,
        aiTitle: metadata.aiTitle,
        firstPrompt: metadata.firstPrompt,
        cwd: projectRoot,
        createdAt: firstCreatedAt ? Date.parse(firstCreatedAt) : undefined,
        tag: metadata.tag,
        parentSessionId: metadata.parentSessionId,
        forkedFromTurnId: metadata.forkedFromTurnId,
    };
}
/**
 * Scan only for strict session_metadata records while keeping oversized JSONL
 * records (such as base64 image inputs) out of memory.
 */
async function readLastSessionMetadata(path) {
    let handle;
    try {
        handle = await open(path, "r");
        const buffer = Buffer.allocUnsafe(SESSION_METADATA_SCAN_CHUNK_BYTES);
        let lastMetadata;
        let lineChunks = [];
        let lineBytes = 0;
        let lineTooLarge = false;
        let lineIsSessionMetadata = false;
        const append = (segment) => {
            if (segment.length === 0)
                return;
            lineBytes += segment.length;
            if (lineTooLarge)
                return;
            // Transcript records serialize `type` first, so the initial buffered
            // prefix identifies metadata before a large fork `firstPrompt` forces
            // us past the normal per-line cap.
            if (!lineIsSessionMetadata) {
                const prefix = Buffer.concat([...lineChunks, segment]).toString("utf8");
                lineIsSessionMetadata = prefix.includes('"type":"session_metadata"');
            }
            if (!lineIsSessionMetadata && lineBytes > MAX_SESSION_METADATA_LINE_BYTES) {
                lineChunks = [];
                lineTooLarge = true;
                return;
            }
            lineChunks.push(Buffer.from(segment));
        };
        const finishLine = () => {
            if (!lineTooLarge) {
                const metadata = parseSessionMetadataLine(Buffer.concat(lineChunks).toString("utf8").replace(/\r$/, ""));
                if (metadata)
                    lastMetadata = mergeMetadata(lastMetadata ?? {}, metadata);
            }
            lineChunks = [];
            lineBytes = 0;
            lineTooLarge = false;
            lineIsSessionMetadata = false;
        };
        let position = 0;
        while (true) {
            const { bytesRead } = await handle.read(buffer, 0, buffer.length, position);
            if (bytesRead === 0)
                break;
            position += bytesRead;
            let start = 0;
            for (let newline = buffer.indexOf(0x0a, start); newline !== -1 && newline < bytesRead; newline = buffer.indexOf(0x0a, start)) {
                append(buffer.subarray(start, newline));
                finishLine();
                start = newline + 1;
            }
            append(buffer.subarray(start, bytesRead));
        }
        if (lineBytes > 0 || lineChunks.length > 0)
            finishLine();
        return lastMetadata;
    }
    catch (caughtError) {
        logCaughtError("src/session/storage/SessionList.ts:346 readLastSessionMetadata", caughtError, {}, { expected: caughtError?.code === "ENOENT" });
        return undefined;
    }
    finally {
        await handle?.close().catch((caughtError) => {
            logCaughtError("src/session/storage/SessionList.ts:349 readLastSessionMetadata", caughtError, {});
        });
    }
}
function parseSessionMetadataLine(line) {
    if (!line.includes('"type":"session_metadata"'))
        return undefined;
    try {
        const entry = JSON.parse(line);
        if (!isRecord(entry) || entry.type !== "session_metadata" || !isRecord(entry.metadata)) {
            return undefined;
        }
        const metadata = entry.metadata;
        const parsed = {};
        if (metadata.isSnapshot === true) {
            parsed.isSnapshot = true;
        }
        const stringFields = [
            "title",
            "aiTitle",
            "tag",
            "firstPrompt",
            "lastPrompt",
            "parentSessionId",
            "forkedFromTurnId",
        ];
        for (const field of stringFields) {
            const value = stringValue(metadata[field]);
            if (value !== undefined) {
                parsed[field] = value;
            }
        }
        return parsed;
    }
    catch (caughtError) {
        logCaughtError("src/session/storage/SessionList.ts:381 parseSessionMetadataLine", caughtError, {}, { expected: true });
        return undefined;
    }
}
function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function stringValue(value) {
    return typeof value === "string" ? value : undefined;
}
/**
 * List sessions across **all** projects under `{pilotHome}/projects/`. Each
 * project directory is scanned for `.jsonl` files in its `chats/` subfolder.
 * Results are sorted by lastModified descending (most-recent first), then
 * paginated via `limit` / `offset`.
 */
export async function listAllSessions(options) {
    const projectsDir = resolve(options.pilotHome, "projects");
    let projectIds;
    try {
        projectIds = await readdir(projectsDir);
    }
    catch (caughtError) {
        logCaughtError("src/session/storage/SessionList.ts:413 listAllSessions", caughtError, {});
        if (caughtError?.code === "ENOENT")
            return [];
        throw caughtError;
    }
    const all = [];
    for (const projectId of projectIds) {
        const chatDir = join(projectsDir, projectId, "chats");
        let names;
        try {
            names = await readdir(chatDir);
        }
        catch (caughtError) {
            logCaughtError("src/session/storage/SessionList.ts:423 listAllSessions", caughtError, {});
            if (caughtError?.code === "ENOENT")
                continue;
            throw caughtError;
        }
        for (const name of names) {
            if (!name.endsWith(".jsonl"))
                continue;
            const sessionId = name.slice(0, -".jsonl".length);
            if (!options.includeInternal && isInternalSession(sessionId))
                continue;
            const info = await readListedSessionInfo(join(chatDir, name), sessionId);
            if (!info)
                continue;
            info.cwd = projectId;
            all.push(info);
        }
    }
    all.sort((left, right) => right.lastModified - left.lastModified);
    const offset = Math.max(0, options.offset ?? 0);
    const limit = options.limit ?? all.length;
    return all.slice(offset, limit === 0 ? undefined : offset + limit);
}
/**
 * Search sessions within a project by matching `query` (case-insensitive
 * substring) against `customTitle`, `aiTitle`, and `firstPrompt`. Returns
 * results sorted by lastModified descending.
 */
export async function searchSessionsByTitle(options) {
    const chatDir = getPilotProjectChatDir(options.projectRoot, options.pilotHome);
    let names;
    try {
        names = await readdir(chatDir);
    }
    catch (caughtError) {
        logCaughtError("src/session/storage/SessionList.ts:464 searchSessionsByTitle", caughtError, {});
        if (caughtError?.code === "ENOENT")
            return [];
        throw caughtError;
    }
    const needle = options.query.toLowerCase();
    const results = [];
    for (const name of names) {
        if (!name.endsWith(".jsonl"))
            continue;
        const sessionId = name.slice(0, -".jsonl".length);
        if (!options.includeInternal && isInternalSession(sessionId))
            continue;
        const info = await readListedSessionInfo(join(chatDir, name), sessionId, options.projectRoot);
        if (!info)
            continue;
        const haystack = [info.customTitle, info.aiTitle, info.firstPrompt]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
        if (haystack.includes(needle)) {
            results.push(info);
        }
    }
    results.sort((left, right) => right.lastModified - left.lastModified);
    return options.limit ? results.slice(0, options.limit) : results;
}
