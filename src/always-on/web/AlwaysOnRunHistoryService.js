import { logCaughtError } from "../../session/diagnostics/catchLog.js";
/**
 * Always-On run history: event merging, session recovery, and
 * history querying.
 *
 * Extracted from `ui/server/services/always-on-run-history.js`.
 * All filesystem paths are resolved through the injected `paths`
 * helper so the module stays decoupled from ui/server specifics.
 */
import { promises as fs } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { homedir } from "node:os";
import { readJsonlSource } from "../storage/JsonlSource.js";
import { withStoreWriteLock } from "../../storage/StoreWriteLock.js";
// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const RUN_HISTORY_FILE_NAME = "run-history.jsonl";
const RUN_HISTORY_MAX_ITEMS = 500;
const OUTPUT_LOG_MAX_CHARS = 60_000;
const RECOVERY_MATCH_WINDOW_MS = 5 * 60 * 1000;
const VALID_KINDS = new Set(["plan", "cron"]);
const VALID_STATUSES = new Set(["queued", "running", "completed", "failed", "unknown"]);
const TASK_NOTIFICATION_REGEX = /<task-notification>\s*<task-id>([\s\S]*?)<\/task-id>\s*<output-file>([\s\S]*?)<\/output-file>\s*<status>([\s\S]*?)<\/status>\s*<summary>([\s\S]*?)<\/summary>\s*<\/task-notification>/i;
const CRON_TRANSCRIPT_FILENAME_REGEX = /^agent-cron[^/]*\.jsonl$/i;
// ---------------------------------------------------------------------------
// Shared string helpers
// ---------------------------------------------------------------------------
function normalizeString(value, fallback = "") {
    return typeof value === "string" && value.trim() ? value.trim() : fallback;
}
function toIsoTimestamp(value) {
    const timestamp = value ? Date.parse(value) : NaN;
    return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : "";
}
// ---------------------------------------------------------------------------
// JSONL reader
// ---------------------------------------------------------------------------
async function readJsonlEntries(filePath) {
    let raw = "";
    try {
        raw = await fs.readFile(filePath, "utf8");
    }
    catch (caughtError) {
        logCaughtError("src/always-on/web/AlwaysOnRunHistoryService.ts:132 readJsonlEntries", caughtError, {});
        return [];
    }
    return raw
        .split(/\r?\n/)
        .filter((line) => line.trim())
        .map((line) => {
        try {
            return JSON.parse(line);
        }
        catch (caughtError) {
            logCaughtError("src/always-on/web/AlwaysOnRunHistoryService.ts:141 readJsonlEntries", caughtError, {});
            return null;
        }
    })
        .filter((entry) => entry !== null);
}
// ---------------------------------------------------------------------------
// Normalization & merging
// ---------------------------------------------------------------------------
function sanitizeMetadata(value) {
    if (!value || typeof value !== "object" || Array.isArray(value))
        return {};
    return value;
}
function normalizeRunEvent(event) {
    const runId = normalizeString(event?.runId);
    const kind = normalizeString(event?.kind);
    const status = normalizeString(event?.status);
    const sourceId = normalizeString(event?.sourceId);
    if (!runId || !VALID_KINDS.has(kind) || !VALID_STATUSES.has(status) || !sourceId)
        return null;
    return {
        runId,
        projectRoot: normalizeString(event?.projectRoot),
        kind,
        sourceId,
        title: normalizeString(event?.title, sourceId),
        status,
        timestamp: toIsoTimestamp(event?.timestamp) || new Date().toISOString(),
        startedAt: toIsoTimestamp(event?.startedAt) || undefined,
        finishedAt: toIsoTimestamp(event?.finishedAt) || undefined,
        sessionId: normalizeString(event?.sessionId) || undefined,
        parentSessionId: normalizeString(event?.parentSessionId) || undefined,
        relativeTranscriptPath: normalizeString(event?.relativeTranscriptPath) || undefined,
        transcriptKey: normalizeString(event?.transcriptKey) || undefined,
        output: normalizeString(event?.output) || undefined,
        error: normalizeString(event?.error) || undefined,
        metadata: sanitizeMetadata(event?.metadata),
    };
}
function mergeRunEvent(record, event) {
    const metadata = { ...(record.metadata || {}), ...(event.metadata || {}) };
    const next = {
        ...record,
        title: event.title || record.title,
        status: event.status || record.status,
        updatedAt: event.timestamp || record.updatedAt,
        startedAt: event.startedAt || record.startedAt || event.timestamp,
        finishedAt: event.finishedAt || record.finishedAt,
        sessionId: event.sessionId || record.sessionId,
        parentSessionId: event.parentSessionId || record.parentSessionId,
        relativeTranscriptPath: event.relativeTranscriptPath || record.relativeTranscriptPath,
        transcriptKey: event.transcriptKey || record.transcriptKey,
        metadata,
        outputLog: record.outputLog,
        createdAt: record.createdAt,
    };
    const outputParts = [record.outputLog, event.output, event.error ? `Error: ${event.error}` : ""].filter(Boolean);
    next.outputLog = outputParts.join("\n\n").slice(-OUTPUT_LOG_MAX_CHARS);
    if (event.error)
        next.error = event.error;
    return next;
}
function createRecordFromEvent(event) {
    return mergeRunEvent({
        ...event,
        createdAt: event.timestamp,
        updatedAt: event.timestamp,
        startedAt: event.startedAt || event.timestamp,
        outputLog: "",
    }, event);
}
// ---------------------------------------------------------------------------
// Transcript path / session ID helpers
// ---------------------------------------------------------------------------
function normalizeTranscriptFilename(value) {
    const rawName = basename(normalizeString(value));
    if (!rawName)
        return "";
    const withoutJsonl = rawName.replace(/\.jsonl$/i, "");
    const withAgentPrefix = withoutJsonl.startsWith("agent-") ? withoutJsonl : `agent-${withoutJsonl}`;
    return `${withAgentPrefix}.jsonl`;
}
function getRecordParentSessionId(record) {
    return (record.parentSessionId ||
        normalizeString(record.metadata?.originSessionId) ||
        undefined);
}
function getRecordRelativeTranscriptPath(record) {
    const parentSessionId = getRecordParentSessionId(record);
    const relPath = normalizeString(record.relativeTranscriptPath);
    const transcriptKey = record.transcriptKey || normalizeString(record.metadata?.transcriptKey);
    if (!parentSessionId)
        return relPath || undefined;
    if (relPath) {
        const dir = dirname(relPath);
        const normalizedFilename = normalizeTranscriptFilename(basename(relPath));
        if (normalizedFilename) {
            return join(dir === "." ? parentSessionId : dir, normalizedFilename);
        }
        return relPath;
    }
    const transcriptFilename = normalizeTranscriptFilename(transcriptKey);
    if (!transcriptFilename)
        return undefined;
    return join(parentSessionId, "subagents", transcriptFilename);
}
function createBackgroundSessionId(parentSessionId, relativeTranscriptPath) {
    const safeParent = normalizeString(parentSessionId).replace(/[^a-zA-Z0-9._-]/g, "-");
    const transcriptName = basename(normalizeString(relativeTranscriptPath));
    const safeTranscript = transcriptName.replace(/\.jsonl$/i, "").replace(/[^a-zA-Z0-9._-]/g, "-");
    if (!safeParent || !safeTranscript)
        return undefined;
    return `background-${safeParent}-${safeTranscript}`;
}
function getRecordSessionId(record) {
    return (record.sessionId ||
        createBackgroundSessionId(getRecordParentSessionId(record), getRecordRelativeTranscriptPath(record)));
}
// ---------------------------------------------------------------------------
// Recovery: task-notification XML from parent transcript
// ---------------------------------------------------------------------------
function getProjectStoreDir(projectName) {
    return projectName ? join(homedir(), ".pilotdeck", "projects", projectName) : "";
}
function extractContentText(content) {
    if (typeof content === "string")
        return content;
    if (Array.isArray(content)) {
        return content
            .map((part) => {
            if (typeof part === "string")
                return part;
            if (typeof part?.text === "string")
                return part.text;
            if (typeof part?.content === "string")
                return part.content;
            return "";
        })
            .filter(Boolean)
            .join("\n");
    }
    if (content && typeof content?.text === "string") {
        return content.text;
    }
    return "";
}
function getTaskNotificationContent(entry) {
    if (typeof entry?.content === "string" && entry.content.trim()) {
        return entry.content;
    }
    return extractContentText(entry?.message?.content);
}
function parseTaskNotificationContent(content) {
    if (!content?.trim())
        return null;
    const match = content.match(TASK_NOTIFICATION_REGEX);
    if (!match)
        return null;
    return {
        taskId: (match[1] ?? "").trim(),
        outputFile: (match[2] ?? "").trim(),
        status: (match[3] ?? "").trim(),
        summary: (match[4] ?? "").trim(),
    };
}
function isRunTaskNotification(record, notification) {
    const sourceId = normalizeString(record.sourceId);
    const taskId = normalizeString(record.metadata?.taskId, sourceId);
    const haystack = [notification.taskId, notification.outputFile, notification.summary].join("\n");
    return Boolean((sourceId && haystack.includes(sourceId)) || (taskId && haystack.includes(taskId)));
}
function isWithinDirectory(parentDir, candidatePath) {
    const rel = relative(parentDir, candidatePath);
    return Boolean(rel) && rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}
function getTranscriptInfoFromPath(projectDir, transcriptPath) {
    const relativeTranscriptPath = relative(projectDir, transcriptPath).split(/[\\/]/).join("/");
    const parts = relativeTranscriptPath.split("/");
    if (parts.length < 3 || parts[1] !== "subagents")
        return null;
    const parentSessionId = parts[0];
    const transcriptFilename = parts[parts.length - 1] || "";
    if (!parentSessionId || !CRON_TRANSCRIPT_FILENAME_REGEX.test(transcriptFilename))
        return null;
    return {
        parentSessionId,
        relativeTranscriptPath,
        transcriptKey: transcriptFilename,
        sessionId: createBackgroundSessionId(parentSessionId, relativeTranscriptPath),
    };
}
async function recoverFromTaskNotification(record, projectName) {
    const parentSessionId = getRecordParentSessionId(record);
    const projectDir = getProjectStoreDir(projectName);
    if (!parentSessionId || !projectDir)
        return null;
    const parentTranscriptPath = join(projectDir, `${parentSessionId}.jsonl`);
    const entries = await readJsonlEntries(parentTranscriptPath);
    for (const entry of entries) {
        if (entry?.sessionId !== parentSessionId)
            continue;
        const notification = parseTaskNotificationContent(getTaskNotificationContent(entry));
        if (!notification || !isRunTaskNotification(record, notification) || !notification.outputFile) {
            continue;
        }
        const outputPath = resolve(notification.outputFile);
        let realOutputPath = outputPath;
        try {
            realOutputPath = await fs.realpath(outputPath);
        }
        catch (caughtError) {
            logCaughtError("src/always-on/web/AlwaysOnRunHistoryService.ts:373 recoverFromTaskNotification", caughtError, { sessionId: record.sessionId, runId: record.runId });
            // symlink target may be cleaned up
        }
        const transcriptPath = realOutputPath.endsWith(".output")
            ? realOutputPath.replace(/\.output$/i, ".jsonl")
            : realOutputPath;
        const realTranscriptPath = await fs.realpath(transcriptPath).catch((caughtError) => { logCaughtError("src/always-on/web/AlwaysOnRunHistoryService.ts:379 recoverFromTaskNotification.realTranscriptPath", caughtError, { sessionId: record.sessionId, runId: record.runId }); return transcriptPath; });
        if (!isWithinDirectory(projectDir, realTranscriptPath))
            continue;
        const info = getTranscriptInfoFromPath(projectDir, realTranscriptPath);
        if (info) {
            return {
                ...info,
                taskId: notification.taskId,
                taskStatus: notification.status,
                outputFile: notification.outputFile,
            };
        }
    }
    return null;
}
// ---------------------------------------------------------------------------
// Recovery: timestamp-proximity scan of subagent transcripts
// ---------------------------------------------------------------------------
function isTimestampNearRun(record, timestamps) {
    const runStart = Date.parse(record.startedAt || "");
    const runFinish = Date.parse(record.finishedAt || record.updatedAt || "");
    const anchors = [runStart, runFinish].filter(Number.isFinite);
    if (anchors.length === 0)
        return false;
    return timestamps.some((ts) => anchors.some((anchor) => Math.abs(ts - anchor) <= RECOVERY_MATCH_WINDOW_MS));
}
async function recoverFromSubagents(record, projectName) {
    const parentSessionId = getRecordParentSessionId(record);
    const projectDir = getProjectStoreDir(projectName);
    if (!parentSessionId || !projectDir)
        return null;
    const subagentsDir = join(projectDir, parentSessionId, "subagents");
    let entries = [];
    try {
        entries = await fs.readdir(subagentsDir, { withFileTypes: true });
    }
    catch (caughtError) {
        logCaughtError("src/always-on/web/AlwaysOnRunHistoryService.ts:415 recoverFromSubagents", caughtError, { sessionId: record.sessionId, runId: record.runId });
        return null;
    }
    const candidates = [];
    for (const entry of entries) {
        if (!entry.isFile() || !CRON_TRANSCRIPT_FILENAME_REGEX.test(entry.name))
            continue;
        const transcriptPath = join(subagentsDir, entry.name);
        const transcriptEntries = await readJsonlEntries(transcriptPath);
        const timestamps = transcriptEntries
            .map((item) => Date.parse(item?.timestamp || ""))
            .filter(Number.isFinite);
        if (!isTimestampNearRun(record, timestamps))
            continue;
        const info = getTranscriptInfoFromPath(projectDir, transcriptPath);
        if (info) {
            candidates.push({
                ...info,
                distance: Math.min(...timestamps.map((ts) => Math.abs(ts - (Date.parse(record.startedAt || "") || ts)))),
            });
        }
    }
    candidates.sort((a, b) => a.distance - b.distance);
    return candidates[0] || null;
}
async function recoverRecordSessionInfo(record, projectName) {
    if (getRecordSessionId(record) && getRecordRelativeTranscriptPath(record)) {
        return {
            sessionId: getRecordSessionId(record),
            parentSessionId: getRecordParentSessionId(record),
            relativeTranscriptPath: getRecordRelativeTranscriptPath(record),
            transcriptKey: record.transcriptKey || normalizeString(record.metadata?.transcriptKey) || undefined,
        };
    }
    return ((await recoverFromTaskNotification(record, projectName)) ||
        (await recoverFromSubagents(record, projectName)) || {
        sessionId: undefined,
        parentSessionId: getRecordParentSessionId(record),
        relativeTranscriptPath: getRecordRelativeTranscriptPath(record),
        transcriptKey: record.transcriptKey || normalizeString(record.metadata?.transcriptKey) || undefined,
    });
}
// ---------------------------------------------------------------------------
// Session output log
// ---------------------------------------------------------------------------
function formatMessageForLog(entry) {
    const role = normalizeString(entry?.message?.role || entry?.type || entry?.role, "message");
    const content = extractContentText(entry?.message?.content ?? entry?.content).trim();
    if (!content)
        return "";
    const timestamp = toIsoTimestamp(entry?.timestamp);
    const prefix = timestamp ? `[${timestamp}] ${role}` : role;
    return `${prefix}\n${content}`;
}
async function buildSessionOutputLog(projectName, record, sessionInfo, sessionMessages) {
    const sessionId = sessionInfo?.sessionId || getRecordSessionId(record);
    const parentSessionId = sessionInfo?.parentSessionId || getRecordParentSessionId(record);
    const relativeTranscriptPath = sessionInfo?.relativeTranscriptPath || getRecordRelativeTranscriptPath(record);
    if (!projectName || !sessionId || !sessionMessages)
        return "";
    try {
        const result = await sessionMessages.getSessionMessages(projectName, sessionId, {
            limit: null,
            offset: 0,
            sessionKind: parentSessionId && relativeTranscriptPath ? "background_task" : null,
            parentSessionId,
            relativeTranscriptPath,
        });
        const messages = Array.isArray(result?.messages) ? result.messages : [];
        return messages.map(formatMessageForLog).filter(Boolean).join("\n\n").slice(-OUTPUT_LOG_MAX_CHARS);
    }
    catch (caughtError) {
        logCaughtError("src/always-on/web/AlwaysOnRunHistoryService.ts:504 buildSessionOutputLog", caughtError, { sessionId: sessionId, runId: record.runId });
        return "";
    }
}
// ---------------------------------------------------------------------------
// History entry builders
// ---------------------------------------------------------------------------
function toHistoryEntry(record, sessionInfo = null) {
    const sessionId = sessionInfo?.sessionId || getRecordSessionId(record);
    const parentSessionId = sessionInfo?.parentSessionId || getRecordParentSessionId(record);
    const relativeTranscriptPath = sessionInfo?.relativeTranscriptPath || getRecordRelativeTranscriptPath(record);
    return {
        runId: record.runId,
        title: record.title,
        kind: record.kind,
        status: record.status,
        startedAt: record.startedAt,
        sourceId: record.sourceId,
        session: { sessionId, parentSessionId, relativeTranscriptPath },
    };
}
// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------
export class AlwaysOnRunHistoryService {
    deps;
    constructor(deps) {
        this.deps = deps;
    }
    runHistoryPath(projectRoot) {
        return join(this.deps.paths.getAlwaysOnRoot(projectRoot), RUN_HISTORY_FILE_NAME);
    }
    async readRecords(projectRoot) {
        const entries = await readJsonlSource(this.runHistoryPath(projectRoot));
        const recordsById = new Map();
        for (const entry of entries) {
            const event = normalizeRunEvent(entry);
            if (!event)
                continue;
            const existing = recordsById.get(event.runId);
            recordsById.set(event.runId, existing ? mergeRunEvent(existing, event) : createRecordFromEvent(event));
        }
        return Array.from(recordsById.values()).sort((a, b) => {
            const aTime = Date.parse(a.startedAt || a.updatedAt || a.createdAt || "") || 0;
            const bTime = Date.parse(b.startedAt || b.updatedAt || b.createdAt || "") || 0;
            return bTime - aTime;
        });
    }
    async appendRunEvent(projectRoot, event) {
        const normalized = normalizeRunEvent({ ...event, projectRoot });
        if (!normalized)
            return null;
        const root = this.deps.paths.getAlwaysOnRoot(projectRoot);
        await withStoreWriteLock(root, async () => {
            await readJsonlSource(this.runHistoryPath(projectRoot));
            await fs.mkdir(root, { recursive: true });
            await fs.appendFile(this.runHistoryPath(projectRoot), `${JSON.stringify(normalized)}\n`, "utf8");
        });
        return normalized;
    }
    async getRunHistory(projectRoot, options = {}) {
        const records = (await this.readRecords(projectRoot)).filter((r) => r.status !== "unknown");
        const safeLimit = Number.isFinite(options.limit) && options.limit > 0
            ? options.limit
            : RUN_HISTORY_MAX_ITEMS;
        const sliced = records.slice(0, safeLimit);
        const entries = await Promise.all(sliced.map(async (record) => toHistoryEntry(record, options.projectName ? await recoverRecordSessionInfo(record, options.projectName) : null)));
        return { runs: entries };
    }
    async getRunHistoryDetail(projectRoot, runId, options = {}) {
        const records = await this.readRecords(projectRoot);
        const record = records.find((r) => r.runId === runId);
        if (!record) {
            const error = new Error("Run history entry not found");
            error.code = "NOT_FOUND";
            throw error;
        }
        const sessionInfo = await recoverRecordSessionInfo(record, options.projectName ?? "");
        const sessionOutput = await buildSessionOutputLog(options.projectName ?? "", record, sessionInfo, this.deps.sessionMessages);
        const fileLog = await this.deps.logs.getAlwaysOnRunLog(projectRoot, runId);
        const outputLog = fileLog.content || sessionOutput || record.outputLog || record.error || "";
        const logSource = fileLog.content ? "log-file" : sessionOutput ? "session" : "history";
        const sessionId = sessionInfo?.sessionId || getRecordSessionId(record);
        const parentSessionId = sessionInfo?.parentSessionId || getRecordParentSessionId(record);
        const relativeTranscriptPath = sessionInfo?.relativeTranscriptPath || getRecordRelativeTranscriptPath(record);
        return {
            ...toHistoryEntry(record, sessionInfo),
            outputLog,
            metadata: {
                ...record.metadata,
                runId: record.runId,
                sourceId: record.sourceId,
                status: record.status,
                startedAt: record.startedAt,
                finishedAt: record.finishedAt,
                sessionId: sessionId ?? null,
                parentSessionId,
                relativeTranscriptPath,
                transcriptKey: sessionInfo?.transcriptKey ||
                    record.transcriptKey ||
                    normalizeString(record.metadata?.transcriptKey) ||
                    undefined,
                taskId: record.metadata?.taskId,
                runtimeTaskId: sessionInfo?.taskId,
                taskStatus: sessionInfo?.taskStatus,
                outputFile: sessionInfo?.outputFile,
                logSource,
                logUpdatedAt: fileLog.updatedAt,
                logSize: fileLog.size,
                logTruncated: fileLog.truncated,
            },
        };
    }
}
