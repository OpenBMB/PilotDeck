/**
 * Read a session's transcript and project it onto Web `WebMessage[]`.
 *
 * The Web UI cannot consume `CanonicalMessage[]` directly because the
 * shape leaks `tool_call_block` / `tool_result_block` / `thinking_block`
 * details that need merging. This reader is the Phase 2 contract:
 *
 *   sessionKey
 *     -> readTranscript(.jsonl)
 *     -> replayTranscriptEntries(...)
 *     -> CanonicalMessage[]
 *     -> WebMessage[]
 *
 * Pagination is offset-based (`cursor` is a stringified integer). We do
 * NOT slice individual content blocks within a message — paging cuts at
 * `WebMessage` boundaries.
 */
import { logCaughtError } from "../../composition/catchLogging.js";
import { flattenToolResultBlockText, } from "../../model/index.js";
import { projectSubagentReferences, projectWebHistory, readAgentProjectSessionPersistence, readSubagentProjectSessionPersistence, readTranscript, listProjectSessions, } from "../../session/index.js";
import { readAgentProjectSessionTranscript } from "../../session/storage/ProjectSessionStorage.js";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { realpath } from "node:fs/promises";
import { getPilotProjectChatDir } from "../../pilot/index.js";
import { sanitizeSessionIdForPath } from "../../session/storage/ProjectSessionStorage.js";
const DEFAULT_HISTORY_CONTEXT_TOKENS = 200_000;
export async function readWebSessionMessages(input, options) {
    const effectiveProjectRoot = input.projectKey ?? options.projectRoot;
    const chatDir = options.storage?.chatDir ?? getPilotProjectChatDir(effectiveProjectRoot, options.pilotHome);
    const transcriptPath = isBackgroundTaskInput(input)
        ? resolveTranscriptPath(input, chatDir)
        : options.storage?.transcriptPath ?? resolveTranscriptPath(input, chatDir);
    const isBackgroundTask = isBackgroundTaskInput(input);
    const { entries } = !isBackgroundTask && options.storage
        ? await readAgentProjectSessionTranscript(options.storage, {
            replacementRecovery: typeof options.storage.recoverTranscriptReplacements === "function" ? "legacy" : "none",
        })
        : !isBackgroundTask && options.storageProvider
            ? await readAgentProjectSessionPersistence({
                projectRoot: effectiveProjectRoot,
                pilotHome: options.pilotHome,
                sessionId: input.sessionKey,
                storageProvider: options.storageProvider,
            })
            : await readTranscript(isBackgroundTask
                ? await resolveNativeTranscriptPath(transcriptPath, chatDir)
                : transcriptPath);
    const sessionInfo = isBackgroundTask ? undefined : await locateSession(input.sessionKey, entries, {
        ...options,
        projectRoot: effectiveProjectRoot,
    });
    const subagentReferences = projectSubagentReferences(entries);
    const historyProjection = projectWebHistory(entries);
    const webReplay = extractWebVisibleMessages(entries);
    const entryTimestamps = webReplay.timestamps;
    const entryIds = webReplay.entryIds;
    const entryTurnIds = webReplay.turnIds;
    const entrySequences = webReplay.sequences;
    const incompleteTurnIds = historyProjection.incompleteTurnIds;
    const flattenedPerMessage = webReplay.messages
        .map((message, index) => flattenCanonicalMessage(message, {
        index,
        sessionKey: input.sessionKey,
        projectKey: input.projectKey,
        now: options.now,
        entryTimestamp: entryTimestamps[index],
        entryId: entryIds[index],
        forkUnsupportedContent: webReplay.forkUnsupportedContents[index],
    }).map((webMessage) => ({
        ...webMessage,
        turnId: entryTurnIds[index],
        sequence: entrySequences[index],
    })));
    const allMessages = flattenedPerMessage.flat();
    injectCompactBoundaryMessages(webReplay.compactBoundaries, allMessages, input.sessionKey, input.projectKey);
    const subagentToolUses = attachSubagentIds(subagentReferences.started, allMessages);
    recoverCompletedSubagentToolResults(subagentReferences.completed, allMessages, subagentToolUses);
    if (resolve(effectiveProjectRoot) !== resolve(options.pilotHome)) {
        injectFileArtifactMessages(historyProjection.fileArtifacts, allMessages, input.sessionKey, input.projectKey);
    }
    injectAgentStatusMessages(historyProjection.agentStatuses, allMessages, input.sessionKey, input.projectKey);
    injectErrorTurnMessages(historyProjection.turnErrors, allMessages, input.sessionKey, input.projectKey);
    if (incompleteTurnIds.length > 0) {
        allMessages.push(createIncompleteTurnStatusMessage(input, incompleteTurnIds, options));
    }
    const offset = parseCursor(input.cursor);
    const limit = input.limit ?? allMessages.length;
    const sliceEnd = limit === 0 ? allMessages.length : offset + limit;
    const slice = allMessages.slice(offset, sliceEnd);
    return {
        messages: slice,
        nextCursor: input.limit && offset + slice.length < allMessages.length
            ? String(offset + slice.length)
            : undefined,
        total: allMessages.length,
        tokenUsage: tokenUsageFromProjection(historyProjection.tokenUsage, options),
        session: {
            sessionId: sessionInfo?.sessionId ?? input.sessionKey,
            sessionKey: input.sessionKey,
            summary: sessionInfo?.summary ?? input.sessionKey,
            lastModified: sessionInfo?.lastModified ?? 0,
            fileSize: sessionInfo?.fileSize,
            customTitle: sessionInfo?.customTitle,
            aiTitle: sessionInfo?.aiTitle,
            firstPrompt: sessionInfo?.firstPrompt,
            cwd: sessionInfo?.cwd,
            tag: sessionInfo?.tag,
            createdAt: sessionInfo?.createdAt,
            ...(isBackgroundTask ? { sessionKind: "background_task" } : {}),
            parentSessionId: input.parentSessionId ?? sessionInfo?.parentSessionId,
            relativeTranscriptPath: input.relativeTranscriptPath,
            forkedFromTurnId: sessionInfo?.forkedFromTurnId,
        },
    };
}
function tokenUsageFromProjection(projection, options) {
    const latestBudget = projection.latestContextBudget;
    const latestCompact = projection.latestCompactBudget;
    if (latestCompact && (!latestBudget || latestCompact.index > latestBudget.index)) {
        return tokenUsageFromCompactBoundary(latestCompact, latestBudget?.usage, options);
    }
    if (latestBudget) {
        return latestBudget.usage;
    }
    const latestTurn = projection.latestTurnUsage;
    if (!latestTurn) {
        return undefined;
    }
    const inputTokens = positiveNumber(latestTurn.inputTokens);
    const outputTokens = positiveNumber(latestTurn.outputTokens) ?? 0;
    const cacheReadTokens = positiveNumber(latestTurn.cacheReadTokens) ?? 0;
    const cacheWriteTokens = positiveNumber(latestTurn.cacheWriteTokens) ?? 0;
    const totalTokens = positiveNumber(latestTurn.totalTokens);
    const used = inputTokens !== undefined
        ? Math.ceil(inputTokens + cacheReadTokens + cacheWriteTokens)
        : totalTokens !== undefined
            ? Math.max(0, Math.ceil(totalTokens - outputTokens))
            : undefined;
    if (used === undefined || used <= 0) {
        return undefined;
    }
    const total = positiveNumber(options.maxContextTokens) ?? DEFAULT_HISTORY_CONTEXT_TOKENS;
    const reservedOutputTokens = positiveNumber(options.maxOutputTokens) ?? 0;
    const effectiveTotal = Math.max(1, total - reservedOutputTokens);
    return {
        used,
        total,
        effectiveTotal,
        reservedOutputTokens,
        source: "history",
        // Turn usage can aggregate multiple model calls; it is not a context snapshot.
        exact: false,
        breakdown: {
            input: inputTokens ?? 0,
            cacheRead: cacheReadTokens,
            cacheWrite: cacheWriteTokens,
            output: outputTokens,
            total: totalTokens ?? Math.ceil(used + outputTokens),
        },
    };
}
function tokenUsageFromCompactBoundary(compact, previousBudget, options) {
    const used = Math.ceil(compact.postTokens);
    const total = positiveNumber(previousBudget?.total)
        ?? positiveNumber(options.maxContextTokens)
        ?? DEFAULT_HISTORY_CONTEXT_TOKENS;
    const reservedOutputTokens = positiveNumber(previousBudget?.reservedOutputTokens)
        ?? positiveNumber(options.maxOutputTokens)
        ?? 0;
    const effectiveTotal = positiveNumber(previousBudget?.effectiveTotal)
        ?? Math.max(1, total - reservedOutputTokens);
    const ratio = used / effectiveTotal;
    const state = ratio >= 0.95 ? "blocking" : ratio >= 0.8 ? "warning" : "ok";
    return {
        used,
        displayUsed: used,
        budgetUsed: used,
        total,
        effectiveTotal,
        reservedOutputTokens,
        ratio,
        state,
        source: "compact",
        exact: false,
        compacted: true,
        ...(compact.preTokens !== undefined ? { preCompactUsed: compact.preTokens } : {}),
        ...(compact.messagesSummarized !== undefined ? { messagesSummarized: compact.messagesSummarized } : {}),
    };
}
function positiveNumber(value) {
    return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined;
}
/**
 * Read a subagent's sidechain transcript and project it onto WebMessage[].
 * Selected storage providers are addressed through the parent durable
 * `subagent_started` reference; legacy and background records retain the
 * constrained JSONL relative-path fallback.
 */
export async function readSubagentWebMessages(input, options) {
    const effectiveProjectRoot = input.projectKey ?? options.projectRoot;
    const chatDir = options.storage?.chatDir ?? getPilotProjectChatDir(effectiveProjectRoot, options.pilotHome);
    const parentTranscriptPath = options.storage?.transcriptPath ?? resolveTranscriptPath(input, chatDir);
    const parentSessionId = input.parentSessionId ?? input.sessionKey;
    const isBackgroundTask = isBackgroundTaskInput(input);
    const { entries: parentEntries } = !isBackgroundTask && options.storage
        ? await readAgentProjectSessionTranscript(options.storage, {
            replacementRecovery: typeof options.storage.recoverTranscriptReplacements === "function" ? "legacy" : "none",
        })
        : !isBackgroundTask && options.storageProvider
            ? await readAgentProjectSessionPersistence({
                projectRoot: effectiveProjectRoot,
                pilotHome: options.pilotHome,
                sessionId: parentSessionId,
                storageProvider: options.storageProvider,
            })
            : await readTranscript(isBackgroundTask
                ? await resolveNativeTranscriptPath(parentTranscriptPath, chatDir)
                : parentTranscriptPath);
    const sidechainReference = projectSubagentReferences(parentEntries).startedById.get(input.subagentId);
    const sidechainRelative = sidechainReference?.transcriptRelativePath;
    if (!sidechainReference) {
        return { messages: [], total: 0 };
    }
    const { entries } = !isBackgroundTask && options.storage?.readTranscriptAtPath && sidechainRelative
        ? await options.storage.readTranscriptAtPath(resolveRelativeTranscriptPath(sidechainRelative, dirname(parentTranscriptPath), chatDir))
        : !isBackgroundTask && options.storageProvider && sidechainReference.subagentSessionId
            ? await readSubagentProjectSessionPersistence({
                projectRoot: effectiveProjectRoot,
                pilotHome: options.pilotHome,
                parentSessionId,
                sessionId: sidechainReference.subagentSessionId,
                sidechainId: input.subagentId,
                storageProvider: options.storageProvider,
            })
            : sidechainRelative
                ? await readTranscript(await resolveNativeTranscriptPath(resolveRelativeTranscriptPath(sidechainRelative, dirname(parentTranscriptPath), chatDir), chatDir))
                : { entries: [] };
    const webReplay = extractSubagentExecutionMessages(entries);
    const flattenedPerMessage = webReplay.messages
        .filter((message) => !message.metadata?.synthetic)
        .map((message, index) => flattenCanonicalMessage(message, {
        index,
        sessionKey: `${input.sessionKey}::sub::${input.subagentId}`,
        projectKey: input.projectKey,
        now: options.now,
        entryTimestamp: webReplay.timestamps[index],
        entryId: webReplay.entryIds[index],
    }).map((webMessage) => ({
        ...webMessage,
        turnId: webReplay.turnIds[index],
        sequence: webReplay.sequences[index],
    })));
    const allMessages = flattenedPerMessage.flat();
    injectCompactBoundaryMessages(webReplay.compactBoundaries, allMessages, `${input.sessionKey}::sub::${input.subagentId}`, input.projectKey);
    return { messages: allMessages, total: allMessages.length };
}
function isBackgroundTaskInput(input) {
    return input.sessionKind === "background_task" &&
        typeof input.relativeTranscriptPath === "string" &&
        input.relativeTranscriptPath.length > 0;
}
function resolveTranscriptPath(input, chatDir) {
    if (isBackgroundTaskInput(input)) {
        return resolveRelativeTranscriptPath(input.relativeTranscriptPath, chatDir, chatDir);
    }
    return resolve(chatDir, `${sanitizeSessionIdForPath(input.sessionKey)}.jsonl`);
}
function resolveRelativeTranscriptPath(path, baseDir, allowedRoot) {
    if (!path || isAbsolute(path)) {
        throw new Error("relativeTranscriptPath must be a relative path.");
    }
    const candidate = resolve(baseDir, path);
    if (!isWithinDirectory(allowedRoot, candidate) || !candidate.endsWith(".jsonl")) {
        throw new Error("relativeTranscriptPath points outside the project transcript directory.");
    }
    return candidate;
}
async function resolveNativeTranscriptPath(candidate, allowedRoot) {
    const canonicalPath = async (target) => {
        let ancestor = target;
        for (;;) {
            try {
                return resolve(await realpath(ancestor), relative(ancestor, target));
            }
            catch (error) {
                if (error.code !== "ENOENT" || dirname(ancestor) === ancestor)
                    throw error;
                ancestor = dirname(ancestor);
            }
        }
    };
    const [root, target] = await Promise.all([canonicalPath(allowedRoot), canonicalPath(candidate)]);
    if (!isWithinDirectory(root, target)) {
        throw new Error("relativeTranscriptPath points outside the project transcript directory.");
    }
    return target;
}
function isWithinDirectory(parentDir, candidatePath) {
    const rel = relative(parentDir, candidatePath);
    return Boolean(rel) && rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}
function createIncompleteTurnStatusMessage(input, turnIds, options) {
    const stamp = (options.now ?? (() => new Date()))().toISOString();
    return {
        id: `${input.sessionKey}-incomplete-turn-status-${turnIds.join("-")}`,
        sessionKey: input.sessionKey,
        projectKey: input.projectKey,
        createdAt: stamp,
        provider: "pilotdeck",
        role: "system",
        kind: "status",
        text: "本轮记录尚未写入最终结果，已恢复当时产生的工具调用和输出。",
        payload: { incompleteTurnIds: turnIds },
        source: "history",
    };
}
async function locateSession(sessionKey, entries, options) {
    let sessions;
    try {
        sessions = options.sessionCatalog
            ? await options.sessionCatalog.list({
                projectRoot: options.projectRoot,
                pilotHome: options.pilotHome,
            })
            : await listProjectSessions({
                projectRoot: options.projectRoot,
                pilotHome: options.pilotHome,
                ...(options.storage ? { chatDir: options.storage.chatDir } : {}),
            });
    }
    catch (error) {
        logCaughtError("web/server/readSessionMessages.locateSession:428", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", { sessionId: sessionKey });
        // Exact-session history already has durable entries from the selected
        // provider. Catalog enumeration is optional and must not force a JSONL
        // fallback for this direct read.
        if (!options.storageProvider && !options.storage)
            throw error;
        return sessionInfoFromEntries(sessionKey, entries, options.projectRoot);
    }
    // sessionId in SessionInfo is the on-disk filename (already sanitized);
    // the incoming sessionKey may still be the raw form (e.g. tui:project=/foo:default).
    // Compare against the sanitized form so locating works for both shapes.
    const safeKey = sanitizeSessionIdForPath(sessionKey);
    return sessions.find((session) => session.sessionId === sessionKey || session.sessionId === safeKey) ?? sessionInfoFromEntries(sessionKey, entries, options.projectRoot);
}
function sessionInfoFromEntries(sessionId, entries, projectRoot) {
    if (entries.length === 0)
        return undefined;
    let customTitle;
    let aiTitle;
    let tag;
    let firstPrompt;
    let lastPrompt;
    let parentSessionId;
    let forkedFromTurnId;
    for (const entry of entries) {
        if (entry.type === "accepted_input") {
            for (const message of entry.messages) {
                const text = message.content.find((block) => block.type === "text")?.text?.trim();
                if (!text)
                    continue;
                firstPrompt ??= text;
                lastPrompt = text;
            }
            continue;
        }
        if (entry.type !== "session_metadata")
            continue;
        customTitle = entry.metadata.title ?? customTitle;
        aiTitle = entry.metadata.aiTitle ?? aiTitle;
        tag = entry.metadata.tag ?? tag;
        firstPrompt = entry.metadata.firstPrompt ?? firstPrompt;
        lastPrompt = entry.metadata.lastPrompt ?? lastPrompt;
        parentSessionId = entry.metadata.parentSessionId ?? parentSessionId;
        forkedFromTurnId = entry.metadata.forkedFromTurnId ?? forkedFromTurnId;
    }
    const createdAt = Date.parse(entries[0].createdAt);
    const lastModified = Date.parse(entries[entries.length - 1].createdAt);
    return {
        sessionId,
        summary: customTitle ?? aiTitle ?? lastPrompt ?? firstPrompt ?? sessionId,
        lastModified: Number.isFinite(lastModified) ? lastModified : 0,
        customTitle,
        aiTitle,
        firstPrompt,
        cwd: projectRoot,
        tag,
        ...(Number.isFinite(createdAt) ? { createdAt } : {}),
        parentSessionId,
        forkedFromTurnId,
    };
}
function parseCursor(cursor) {
    if (!cursor)
        return 0;
    const parsed = Number.parseInt(cursor, 10);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}
/**
 * Flatten a CanonicalMessage's content blocks into one or more WebMessages.
 * Adjacent legacy text blocks merge; identified model blocks stay distinct.
 *
 * Tool-result images get special handling: when an `image` block immediately
 * follows a `tool_result` block (as produced by `projectToolResults`), the
 * image is attached to that tool_result WebMessage instead of being emitted as
 * a separate user-role text message. Without this, read_file image responses
 * would render as a "user" bubble on the right side of the chat — see
 * https://github.com/ — the canonical wire format requires role=user, but the
 * UI semantics want the picture rendered alongside the tool result on the
 * assistant/tool side.
 */
export function flattenCanonicalMessage(message, context) {
    const stamp = context.entryTimestamp ?? (context.now ?? (() => new Date()))().toISOString();
    const out = [];
    const role = message.role === "user" ? "user" : "assistant";
    let textBuffer = "";
    let textBlockId;
    let textTimeline;
    let pendingImages = [];
    let lastToolResultMessage;
    const flushText = () => {
        if (!textBuffer && pendingImages.length === 0)
            return;
        out.push({
            id: `${context.sessionKey}-msg-${context.index}-${out.length}`,
            sessionKey: context.sessionKey,
            projectKey: context.projectKey,
            createdAt: stamp,
            provider: "pilotdeck",
            role,
            kind: "text",
            text: textBuffer,
            ...(textBlockId ? { blockId: textBlockId } : {}),
            ...(textTimeline ? { timeline: textTimeline } : {}),
            ...(role === "assistant" && typeof message.metadata?.model === "string" ? { model: message.metadata.model } : {}),
            ...(pendingImages.length > 0 ? { images: pendingImages } : {}),
            ...(context.forkUnsupportedContent
                ? {
                    payload: {
                        forkUnsupportedContent: true,
                        forkUnsupportedReason: "This turn contains attachments or media.",
                    },
                }
                : {}),
            ...(context.entryId ? { entryId: context.entryId } : {}),
            source: "history",
        });
        textBuffer = "";
        textBlockId = undefined;
        textTimeline = undefined;
        pendingImages = [];
    };
    for (const block of message.content) {
        if (block.type === 'text') {
            if (textBlockId !== block.blockId)
                flushText();
            textBlockId = block.blockId;
            textTimeline = block.timeline;
        }
        if (block.type !== "image" && block.type !== "tool_result") {
            // Any other block breaks the tool_result → image association.
            lastToolResultMessage = undefined;
        }
        if (block.type === "image" && lastToolResultMessage && role === "user") {
            const existing = lastToolResultMessage.images ?? [];
            lastToolResultMessage.images = [...existing, toWebMessageImage(block)];
            continue;
        }
        flushBlock(block, out, context, stamp, role, () => {
            flushText();
        }, (chunk) => {
            textBuffer += chunk;
        }, (image) => {
            pendingImages.push(toWebMessageImage(image));
        });
        if (block.type !== "text" && block.timeline && out.length)
            out[out.length - 1].timeline = block.timeline;
        if (block.type === "tool_result") {
            lastToolResultMessage = out[out.length - 1];
        }
    }
    flushText();
    const queueItemId = message.metadata?.queueItemId;
    const moduleId = message.metadata?.moduleId;
    if (typeof queueItemId === "string" && queueItemId) {
        for (const webMessage of out) {
            webMessage.queueItemId = queueItemId;
        }
    }
    if (typeof moduleId === "string" && moduleId) {
        for (const webMessage of out)
            webMessage.moduleId = moduleId;
    }
    return out;
}
function flushBlock(block, out, context, stamp, role, flushText, appendText, appendImage) {
    switch (block.type) {
        case "text":
            appendText(block.text);
            return;
        case "thinking":
            flushText();
            out.push({
                id: `${context.sessionKey}-thinking-${context.index}-${out.length}`,
                sessionKey: context.sessionKey,
                projectKey: context.projectKey,
                createdAt: stamp,
                provider: "pilotdeck",
                role: "assistant",
                kind: "thinking",
                text: block.text,
                ...(block.blockId ? { blockId: block.blockId } : {}),
                source: "history",
            });
            return;
        case "tool_call":
            flushText();
            out.push({
                id: `${context.sessionKey}-tool-${context.index}-${block.id}`,
                sessionKey: context.sessionKey,
                projectKey: context.projectKey,
                createdAt: stamp,
                provider: "pilotdeck",
                role: "tool",
                kind: "tool_use",
                toolCallId: block.id,
                toolName: block.name,
                payload: block.input,
                source: "history",
            });
            return;
        case "tool_result": {
            flushText();
            const resultText = flattenToolResultBlockText(block);
            const errorCode = readToolResultErrorCode(block.raw);
            const toolName = readToolResultToolName(block.raw);
            const subagentId = readToolResultSubagentId(block.raw, toolName);
            const planData = readPlanData(block.raw);
            const searchData = readSearchToolData(block.raw);
            const resultImages = [];
            for (const sub of block.content) {
                if (sub.type === "image") {
                    resultImages.push(toWebMessageImage(sub));
                }
            }
            out.push({
                id: `${context.sessionKey}-tool-${context.index}-${block.toolCallId}-result`,
                sessionKey: context.sessionKey,
                projectKey: context.projectKey,
                createdAt: stamp,
                provider: "pilotdeck",
                role: "tool",
                kind: "tool_result",
                toolCallId: block.toolCallId,
                ...(toolName ? { toolName } : {}),
                ...(subagentId ? { subagentId } : {}),
                ok: !block.isError,
                text: resultText,
                ...(errorCode ? { errorCode } : {}),
                ...(planData || searchData ? { payload: planData ?? searchData } : {}),
                ...(resultImages.length > 0 ? { images: resultImages } : {}),
                source: "history",
            });
            return;
        }
        case "tool_result_reference":
            flushText();
            out.push({
                id: `${context.sessionKey}-tool-${context.index}-${block.toolCallId}-result-ref`,
                sessionKey: context.sessionKey,
                projectKey: context.projectKey,
                createdAt: stamp,
                provider: "pilotdeck",
                role: "tool",
                kind: "tool_result",
                toolCallId: block.toolCallId,
                ok: !block.isError,
                text: block.preview,
                resultPath: block.path,
                payload: {
                    path: block.path,
                    originalBytes: block.originalBytes,
                    hasMore: block.hasMore,
                    mimeType: block.mimeType,
                    reason: block.reason,
                },
                source: "history",
            });
            return;
        case "media_reference":
            flushText();
            out.push({
                id: `${context.sessionKey}-media-${context.index}-${out.length}`,
                sessionKey: context.sessionKey,
                projectKey: context.projectKey,
                createdAt: stamp,
                provider: "pilotdeck",
                role: "tool",
                kind: "tool_result",
                toolCallId: block.toolCallId,
                ok: true,
                text: block.preview,
                payload: {
                    path: block.path,
                    originalBytes: block.originalBytes,
                    hasMore: block.hasMore,
                    mimeType: block.mimeType,
                    mediaType: block.mediaType,
                    pages: block.pages,
                    detail: block.detail,
                    reason: block.reason,
                },
                source: "history",
            });
            return;
        case "image":
            if (role === "user") {
                appendImage(block);
                return;
            }
            flushText();
            out.push({
                id: `${context.sessionKey}-attachment-${context.index}-${out.length}`,
                sessionKey: context.sessionKey,
                projectKey: context.projectKey,
                createdAt: stamp,
                provider: "pilotdeck",
                role,
                kind: "status",
                text: `[${block.type} attachment]`,
                payload: { mimeType: block.mimeType, bytes: "bytes" in block ? block.bytes : undefined },
                source: "history",
            });
            return;
        case "pdf":
        case "audio":
            flushText();
            const kind = "status";
            out.push({
                id: `${context.sessionKey}-attachment-${context.index}-${out.length}`,
                sessionKey: context.sessionKey,
                projectKey: context.projectKey,
                createdAt: stamp,
                provider: "pilotdeck",
                role,
                kind,
                text: `[${block.type} attachment]`,
                payload: { mimeType: block.mimeType, bytes: "bytes" in block ? block.bytes : undefined },
                source: "history",
            });
            return;
    }
}
function toWebMessageImage(block) {
    return {
        data: block.source === "url" ? block.data : `data:${block.mimeType};base64,${block.data}`,
        mimeType: block.mimeType,
    };
}
function isCompactReplacementMessage(message) {
    return message.metadata?.compactReplacement === true;
}
function shouldShowCompactReplacementInWeb(message) {
    return !isCompactReplacementMessage(message);
}
function compactBoundaryMetadata(entry) {
    const meta = {};
    if (entry.boundary.kind === "compact" &&
        "subtype" in entry.boundary &&
        entry.boundary.subtype === "compact_boundary" &&
        "compactMetadata" in entry.boundary) {
        const cm = entry.boundary.compactMetadata;
        if (cm.timeline)
            meta.timeline = cm.timeline;
        if (typeof cm.compactionId === "string" && cm.compactionId.length > 0) {
            meta.compactionId = cm.compactionId;
        }
        meta.trigger = cm.trigger;
        meta.preTokens = cm.preTokens;
        meta.postTokens = cm.postTokens;
        meta.messagesSummarized = cm.messagesSummarized;
        if (typeof cm.targetTokens === "number")
            meta.targetTokens = cm.targetTokens;
        if (typeof cm.summaryGenerated === "boolean")
            meta.summaryGenerated = cm.summaryGenerated;
        if (typeof cm.checkpointMerged === "boolean")
            meta.checkpointMerged = cm.checkpointMerged;
        if (typeof cm.finalRatio === "number")
            meta.finalRatio = cm.finalRatio;
        meta.level = cm.level;
        meta.stage = cm.stage;
        meta.stageLabel = cm.stageLabel;
    }
    return meta;
}
function extractWebVisibleMessages(entries) {
    const messages = [];
    const timestamps = [];
    const entryIds = [];
    const turnIds = [];
    const sequences = [];
    const forkUnsupportedContents = [];
    const compactBoundaries = [];
    for (let index = 0; index < entries.length; index += 1) {
        const entry = entries[index];
        switch (entry.type) {
            case "accepted_input":
                {
                    const entryForkUnsupported = entry.messages.some((message) => message.content.some((block) => block.type !== "text"));
                    for (const message of entry.messages) {
                        if (message.metadata?.synthetic) {
                            continue;
                        }
                        if (!shouldShowCompactReplacementInWeb(message)) {
                            continue;
                        }
                        messages.push(cloneMessage(message));
                        timestamps.push(entry.createdAt);
                        entryIds.push(entry.entryId);
                        turnIds.push(entry.turnId);
                        sequences.push(entry.sequence);
                        forkUnsupportedContents.push(entryForkUnsupported);
                    }
                }
                break;
            case "assistant_message":
            case "tool_result_message":
            case "durable_message":
                if (entry.message.metadata?.synthetic) {
                    break;
                }
                if (!shouldShowCompactReplacementInWeb(entry.message)) {
                    break;
                }
                messages.push(cloneMessage(entry.message));
                timestamps.push(entry.createdAt);
                entryIds.push(entry.entryId);
                turnIds.push(entry.turnId);
                sequences.push(entry.sequence);
                forkUnsupportedContents.push(false);
                break;
            case "control_boundary": {
                if (entry.boundary && entry.boundary.kind === "compact") {
                    compactBoundaries.push({
                        timestamp: entry.createdAt,
                        turnId: entry.turnId,
                        sequence: entry.sequence,
                        entryId: entry.entryId,
                        metadata: compactBoundaryMetadata(entry),
                    });
                }
                break;
            }
        }
    }
    return {
        messages,
        timestamps,
        entryIds,
        turnIds,
        sequences,
        forkUnsupportedContents,
        compactBoundaries,
    };
}
function extractSubagentExecutionMessages(entries) {
    const messages = [];
    const timestamps = [];
    const entryIds = [];
    const turnIds = [];
    const sequences = [];
    const compactBoundaries = [];
    let sawExecutionMessage = false;
    for (let index = 0; index < entries.length; index += 1) {
        const entry = entries[index];
        switch (entry.type) {
            case "accepted_input":
                // Sidechain accepted_input is the fork prelude: parent assistant
                // context + fork directive. It is model input, not subagent output.
                break;
            case "assistant_message":
            case "tool_result_message":
            case "durable_message":
                sawExecutionMessage = true;
                if (entry.message.metadata?.synthetic || !shouldShowCompactReplacementInWeb(entry.message)) {
                    break;
                }
                messages.push(cloneMessage(entry.message));
                timestamps.push(entry.createdAt);
                entryIds.push(entry.entryId);
                turnIds.push(entry.turnId);
                sequences.push(entry.sequence);
                break;
            case "control_boundary": {
                if (sawExecutionMessage &&
                    entry.boundary &&
                    entry.boundary.kind === "compact") {
                    compactBoundaries.push({
                        timestamp: entry.createdAt,
                        turnId: entry.turnId,
                        sequence: entry.sequence,
                        entryId: entry.entryId,
                        metadata: compactBoundaryMetadata(entry),
                    });
                }
                break;
            }
        }
    }
    return { messages, timestamps, entryIds, turnIds, sequences, compactBoundaries };
}
function cloneMessage(message) {
    return JSON.parse(JSON.stringify(message));
}
function injectCompactBoundaryMessages(boundaries, allMessages, sessionKey, projectKey) {
    for (const boundary of boundaries) {
        const message = {
            id: boundary.entryId ?? `${sessionKey}-compact-${boundary.turnId}-${boundary.sequence}`,
            sessionKey,
            projectKey,
            createdAt: boundary.timestamp,
            provider: "pilotdeck",
            role: "system",
            kind: "compact_boundary",
            ...(boundary.metadata?.timeline ? { timeline: boundary.metadata.timeline } : {}),
            turnId: boundary.turnId,
            sequence: boundary.sequence,
            text: "Context compacted",
            payload: boundary.metadata ?? {},
            source: "history",
            ...(boundary.entryId ? { entryId: boundary.entryId } : {}),
        };
        insertWebMessageByTranscriptOrder(allMessages, message);
    }
}
function insertWebMessageByTranscriptOrder(allMessages, message) {
    if (Number.isFinite(message.sequence)) {
        const insertAt = allMessages.findIndex((candidate) => Number.isFinite(candidate.sequence) && candidate.sequence > message.sequence);
        allMessages.splice(insertAt === -1 ? allMessages.length : insertAt, 0, message);
        return;
    }
    let insertAt = allMessages.length;
    for (let index = allMessages.length - 1; index >= 0; index -= 1) {
        if (allMessages[index].createdAt <= message.createdAt) {
            insertAt = index + 1;
            break;
        }
        if (index === 0)
            insertAt = 0;
    }
    allMessages.splice(insertAt, 0, message);
}
/**
 * Correlate `subagent_started` transcript entries with their parent `tool_use`
 * (agent/Task) WebMessages using durable started/result identity, then legacy
 * order within the original turn only for records without exact identity.
 */
function attachSubagentIds(startedEntries, allMessages) {
    const toolUseBySubagentId = new Map();
    const subagentQueues = new Map();
    for (const entry of startedEntries) {
        const queue = subagentQueues.get(entry.turnId) ?? { ids: [], index: 0 };
        queue.ids.push(entry.subagentId);
        subagentQueues.set(entry.turnId, queue);
    }
    if (subagentQueues.size === 0)
        return toolUseBySubagentId;
    const exactIds = new Map();
    const childClaims = new Map();
    const claim = (turnId, toolCallId, subagentId) => {
        const key = `${turnId}\u0000${toolCallId}`;
        const ids = exactIds.get(key) ?? new Set();
        ids.add(subagentId);
        exactIds.set(key, ids);
        const claims = childClaims.get(subagentId) ?? new Set();
        claims.add(key);
        childClaims.set(subagentId, claims);
    };
    for (const entry of startedEntries) {
        if (typeof entry.toolCallId === "string" && entry.toolCallId.length > 0) {
            claim(entry.turnId, entry.toolCallId, entry.subagentId);
        }
    }
    for (const msg of allMessages) {
        if (msg.kind !== "tool_result" || !msg.toolCallId || !msg.subagentId || msg.turnId === undefined)
            continue;
        if (!subagentQueues.get(msg.turnId)?.ids.includes(msg.subagentId))
            continue;
        claim(msg.turnId, msg.toolCallId, msg.subagentId);
    }
    for (const msg of allMessages) {
        if (msg.kind !== "tool_use")
            continue;
        const name = String(msg.toolName ?? "").toLowerCase();
        if (name !== "agent" && name !== "task")
            continue;
        const queue = msg.turnId === undefined ? undefined : subagentQueues.get(msg.turnId);
        if (!queue)
            continue;
        const ids = exactIds.get(`${msg.turnId}\u0000${msg.toolCallId}`);
        let subagentId;
        if (ids) {
            if (ids.size !== 1)
                continue;
            const id = ids.values().next().value;
            if (id === undefined || childClaims.get(id)?.size !== 1)
                continue;
            subagentId = id;
        }
        else {
            // Reserve durable identities before consuming the legacy ordered queue.
            while (queue.index < queue.ids.length && childClaims.has(queue.ids[queue.index]))
                queue.index += 1;
            subagentId = queue.ids[queue.index++];
        }
        if (subagentId === undefined)
            continue;
        msg.subagentId = subagentId;
        toolUseBySubagentId.set(subagentId, msg);
    }
    return toolUseBySubagentId;
}
/**
 * Concurrent Agent calls project their tool results as a batch. If the parent
 * turn is aborted after one child has already completed, that child's
 * `subagent_completed` entry is durable but its parent tool result may never
 * be written. Recreate only successful missing results so history preserves
 * the completed child while unfinished/failed siblings still use terminal
 * parent-state handling.
 */
function recoverCompletedSubagentToolResults(completedEntries, allMessages, toolUseBySubagentId) {
    const existingResults = new Set(allMessages
        .filter((message) => message.kind === "tool_result" && message.toolCallId)
        .map((message) => `${message.turnId ?? ""}\u0000${message.toolCallId}`));
    for (const entry of completedEntries) {
        if (entry.errored === true)
            continue;
        const toolUse = toolUseBySubagentId.get(entry.subagentId);
        if (!toolUse?.toolCallId)
            continue;
        const resultKey = `${toolUse.turnId ?? ""}\u0000${toolUse.toolCallId}`;
        if (existingResults.has(resultKey))
            continue;
        insertWebMessageByTranscriptOrder(allMessages, {
            id: `${toolUse.id}-subagent-result`,
            sessionKey: toolUse.sessionKey,
            projectKey: toolUse.projectKey,
            createdAt: entry.createdAt,
            provider: "pilotdeck",
            role: "tool",
            kind: "tool_result",
            turnId: toolUse.turnId ?? entry.turnId,
            sequence: entry.sequence,
            toolCallId: toolUse.toolCallId,
            toolName: toolUse.toolName,
            ok: true,
            text: entry.summaryPreview,
            source: "history",
            ...(entry.entryId ? { entryId: entry.entryId } : {}),
        });
        existingResults.add(resultKey);
    }
}
function injectFileArtifactMessages(entries, allMessages, sessionKey, projectKey) {
    const artifactMessages = [];
    for (const entry of entries) {
        artifactMessages.push({
            id: entry.entryId ?? `${sessionKey}-file-artifacts-${entry.turnId}-${entry.sequence}`,
            sessionKey,
            projectKey,
            createdAt: entry.createdAt,
            provider: "pilotdeck",
            role: "assistant",
            kind: "file_artifacts",
            turnId: entry.turnId,
            sequence: entry.sequence,
            artifacts: entry.artifacts,
            payload: { turnId: entry.turnId },
            source: "history",
            ...(entry.entryId ? { entryId: entry.entryId } : {}),
        });
    }
    for (const artifactMessage of artifactMessages) {
        insertWebMessageByTranscriptOrder(allMessages, artifactMessage);
    }
}
/**
 * Scan transcript entries for failed turns (`turn_result` with `type === "error"`)
 * and inject corresponding `WebMessage { kind: 'error' }` into the message list
 * so error banners survive history reload when no visible semantic status
 * already represents the same turn.
 */
function injectErrorTurnMessages(entries, allMessages, sessionKey, projectKey) {
    const errorMessages = [];
    for (const entry of entries) {
        const errorTexts = entry.result.errors?.map((e) => e.message).filter(Boolean) ?? [];
        const text = errorTexts.length > 0
            ? errorTexts.join("\n")
            : `Turn failed: ${entry.result.stopReason}`;
        errorMessages.push({
            id: `${sessionKey}-turn-error-${entry.turnId}`,
            sessionKey,
            projectKey,
            createdAt: entry.createdAt,
            provider: "pilotdeck",
            role: "error",
            kind: "error",
            turnId: entry.turnId,
            sequence: entry.sequence,
            text,
            payload: { code: entry.result.stopReason, recoverable: false },
            source: "history",
        });
    }
    if (errorMessages.length === 0)
        return;
    for (const errMsg of errorMessages) {
        insertWebMessageByTranscriptOrder(allMessages, errMsg);
    }
}
function injectAgentStatusMessages(entries, allMessages, sessionKey, projectKey) {
    const statusMessages = [];
    for (const entry of entries) {
        statusMessages.push({
            id: entry.entryId ?? `${sessionKey}-agent-status-${entry.turnId}-${entry.sequence}`,
            sessionKey,
            projectKey,
            createdAt: entry.createdAt,
            provider: "pilotdeck",
            role: entry.kind === "error" ? "error" : "system",
            kind: entry.kind,
            turnId: entry.turnId,
            sequence: entry.sequence,
            text: entry.text,
            ...(isI18nDescriptor(entry.detail?.messageI18n) ? { contentI18n: entry.detail.messageI18n } : {}),
            ...(isI18nDescriptor(entry.detail?.userHintI18n) ? { userHintI18n: entry.detail.userHintI18n } : {}),
            payload: { event: entry.event, ...(entry.detail ? { detail: entry.detail } : {}) },
            source: "history",
        });
    }
    if (statusMessages.length === 0)
        return;
    for (const statusMsg of statusMessages) {
        insertWebMessageByTranscriptOrder(allMessages, statusMsg);
    }
}
function isI18nDescriptor(value) {
    return typeof value === "object"
        && value !== null
        && typeof value.key === "string";
}
function readToolResultErrorCode(raw) {
    if (!raw || typeof raw !== "object")
        return undefined;
    const error = raw.error;
    if (!error || typeof error !== "object")
        return undefined;
    const code = error.code;
    return typeof code === "string" && code.length > 0 ? code : undefined;
}
function readToolResultToolName(raw) {
    if (!raw || typeof raw !== "object")
        return undefined;
    const toolName = raw.toolName;
    return typeof toolName === "string" && toolName.length > 0 ? toolName : undefined;
}
function readToolResultSubagentId(raw, toolName) {
    const name = toolName?.toLowerCase();
    if (name !== "agent" && name !== "task")
        return undefined;
    if (!raw || typeof raw !== "object")
        return undefined;
    const metadata = raw.metadata;
    if (!metadata || typeof metadata !== "object")
        return undefined;
    const id = metadata.subagentId;
    return typeof id === "string" && id.length > 0 ? id : undefined;
}
function readPlanData(raw) {
    if (!raw || typeof raw !== "object")
        return undefined;
    const data = raw.data;
    if (!data || typeof data !== "object")
        return undefined;
    const d = data;
    if (typeof d.planFilePath !== "string")
        return undefined;
    return {
        planFilePath: d.planFilePath,
        planTitle: d.planTitle,
        planSummary: d.planSummary,
    };
}
function readSearchToolData(raw) {
    if (!raw || typeof raw !== "object")
        return undefined;
    const record = raw;
    if (!isSearchToolName(record.toolName))
        return undefined;
    return record.data && typeof record.data === "object"
        ? record.data
        : undefined;
}
function isSearchToolName(name) {
    const normalized = typeof name === "string" ? name.toLowerCase() : "";
    return normalized === "grep" || normalized === "glob";
}
