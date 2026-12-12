/**
 * PilotDeck bridge — the only chat-execution entry point in `ui/server/`.
 *
 *
 *   1. Connects to the standalone PilotDeck gateway server
 *      (`pilotdeck server`, default ws://127.0.0.1:18789/ws) as a
 *      WebSocket client. We never instantiate an in-process gateway
 *      here — that would create a second, divergent agent runtime that
 *      doesn't share `~/.pilotdeck/projects/<id>/chats/*.jsonl` writes
 *      and permission state with the CLI/TUI surfaces. One process, one
 *      gateway.
 *   2. Maps each old "sessionId" → PilotDeck "sessionKey" (1:1, generated
 *      on first turn and remembered for resume).
 *   3. Translates GatewayEvent → NormalizedMessage and writes back via
 *      `writer.send(...)` so the existing UI rendering pipeline stays
 *      unchanged.
 *   4. Tracks active runs so `abort-session` and the `complete` ack work.
 *
 * Anything that is NOT chat execution (project listing, files, git, mcp,
 * skills, taskmaster, memory, cron management) still runs through the
 * existing `ui/server/` route handlers — those are local/disk operations
 * that do not need an agent runtime.
 *
 * Two-process launch:
 *
 *   - `pilotdeck server` (port 18789) owns the gateway, agent loop,
 *     model router, MCP runtime, cron daemon, and on-disk session
 *     transcripts. Edit `src/**` then restart this process to pick up
 *     changes — no `npm run build` required when running via `tsx`.
 *   - `ui/server/index.js` (port 3001) is the express bridge: REST
 *     endpoints for non-agent UI concerns + a WebSocket adapter that
 *     re-shapes gateway events into the legacy NormalizedMessage frames
 *     the React frontend reducer still expects.
 *
 * The runtime supervisor starts the UI server first, then starts the Gateway
 * after model configuration is ready. The bridge still retries the WebSocket
 * handshake for `GATEWAY_CONNECT_TIMEOUT_MS` while Gateway is starting.
 */

import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import { promises as fsPromises } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { currentRequestContext } from '../../src/network/requestContext.js';

import { installGlobalProxy } from '../../src/cli/proxy.js';
await installGlobalProxy();

import {
    resolvePilotHome,
    createProjectId,
    resolveProjectStorageId,
    sanitizeSessionIdForPath,
} from './utils/pilotPaths.js';
// Read the gateway client straight from TypeScript source via tsx — the UI
// server is launched with `node --import tsx`, so no prior `npm run build`
// is required. (A prior tsx 4.x JSDoc dynamic-import parse bug was fixed by
// rewriting the offending @type annotation below to `ReturnType<typeof
// createRemoteGateway>`, which is why this import can live on `src/` again.)
import { createRemoteGateway } from '../../src/gateway/index.js';
import { getModelConfigurationState } from './services/modelConfigurationState.js';
import { createModelFreeHistory } from './services/modelFreeHistory.js';
import {
    createVisibleErrorStatusDetail,
    isVisibleFailureStatusDetail,
} from '../../src/status/agentStatus.js';
import { createNormalizedMessage } from './pilotdeck-message.js';
import { readPermissionSettings } from './services/permissionSettings.js';
import { createGatewayConnectionCache } from './services/gatewayConnectionCache.js';
import { createRouterDashboard } from './services/routerDashboard.js';
import { ensureGeneralWorkspaceDirectory } from './utils/generalWorkspace.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const GENERAL_HOME = resolvePilotHome(process.env);

const GATEWAY_URL =
    process.env.PILOTDECK_GATEWAY_URL || 'ws://127.0.0.1:18789/ws';
const GATEWAY_TOKEN_PATH =
    process.env.PILOTDECK_GATEWAY_TOKEN_PATH ||
    path.join(GENERAL_HOME, 'server-token');
// Gateway starts only after model configuration is ready. Allow enough time
// for a cold MCP startup before failing the first call.
const GATEWAY_CONNECT_TIMEOUT_MS =
    Number.parseInt(process.env.PILOTDECK_BRIDGE_TIMEOUT ?? '', 10) || 60_000;
const GATEWAY_CONNECT_RETRY_INTERVAL_MS = 500;
const subagentActivityStarts = new Map();
/** @type {Map<string, string[]>} sessionId → [toolCallId, ...] for pending agent/Task tool calls */
const pendingAgentToolCalls = new Map();
const visibleFailureAgentStatusEvents = new Set([
    'model_empty_response_exhausted',
    'max_turns_reached',
    'max_output_recovery_exhausted',
    'model_request_failed',
    'tool_call_recovery_exhausted',
    'tool_error_loop',
    'lifecycle_blocked',
    'turn_failed',
    'turn_timeout',
    'gateway_submit_failed',
    'session_busy',
    'gateway_bridge_error',
    'gateway_stream_ended_without_completion',
    'web_http_request_failed',
    'project_unavailable',
    'config_invalid',
    'gateway_unavailable',
    'channel_submit_failed',
    'subagent_failed',
    'content_filter_stop',
    'unknown_finish_reason',
]);
const nonTerminalParentErrorCodes = new Set([
    'session_busy',
]);

function isTerminalParentError(code) {
    return !nonTerminalParentErrorCodes.has(String(code || ''));
}

function normalizeToolDisplayName(name) {
    const aliases = {
        agent: 'Task',
        ask_user_question: 'AskUserQuestion',
        bash: 'Bash',
        edit_file: 'Edit',
        glob: 'Glob',
        grep: 'Grep',
        read_file: 'Read',
        write_file: 'Write',
    };
    if (aliases[name]) return aliases[name];
    if (name === 'todo_write') return 'TodoWrite';
    if (name === 'todo_read') return 'TodoRead';
    return name;
}

function readOnlyModeToolDenyCode(text) {
    if (typeof text !== 'string') return undefined;
    if (/\[PLAN_MODE_VIOLATION\]/i.test(text) || /plan mode denies side-effecting tool\b/i.test(text)) {
        return 'plan_mode_denied';
    }
    if (/\[ASK_MODE_VIOLATION\]/i.test(text) || /ask mode denies side-effecting tool\b/i.test(text)) {
        return 'ask_mode_denied';
    }
    return undefined;
}

function isSearchToolName(name) {
    const normalized = String(name || '').toLowerCase();
    return normalized === 'grep' || normalized === 'glob';
}

function normalizeToolErrorCode(errorCode, resultPreview) {
    if (errorCode === 'plan_mode_violation') return 'plan_mode_denied';
    if (errorCode === 'ask_mode_violation') return 'ask_mode_denied';
    return readOnlyModeToolDenyCode(resultPreview) || errorCode;
}

const MAX_TOOL_RESULT_PREVIEW_CHARS = 20_000;

function limitToolResultPreview(value) {
    const text = typeof value === 'string' ? value : '';
    if (text.length <= MAX_TOOL_RESULT_PREVIEW_CHARS) return text;
    const headLength = Math.floor(MAX_TOOL_RESULT_PREVIEW_CHARS / 2);
    const tailLength = MAX_TOOL_RESULT_PREVIEW_CHARS - headLength;
    return `${text.slice(0, headLength)}\n\n... [UI preview truncated: ${text.length - MAX_TOOL_RESULT_PREVIEW_CHARS} characters omitted] ...\n\n${text.slice(-tailLength)}`;
}

function isVisibleFailureAgentStatus(event) {
    return event?.type === 'agent_status'
        && (visibleFailureAgentStatusEvents.has(event.event) || isVisibleFailureStatusDetail(event.detail))
        && event.detail?.visible !== false;
}

/**
 * Default permission mode for sessions started from the Web UI. We use
 * `default` so PilotDeck's `Permission.decide()` fully evaluates rules
 * + tool semantics — read-only tools allow, side-effecting tools either
 * surface an interactive `permission_request` (resolved via the banner)
 * or short-circuit on an allow rule the user accumulated this session.
 * Override with `PILOTDECK_WEB_PERMISSION_MODE`.
 */
const WEB_DEFAULT_PERMISSION_MODE =
    process.env.PILOTDECK_WEB_PERMISSION_MODE || 'default';


// Resolves to the Gateway returned by `createRemoteGateway`. We express
// the type via `typeof createRemoteGateway` (the symbol is already imported
// above) instead of a JSDoc dynamic-import annotation, because some tsx 4.x
// builds mis-parse such tokens inside JSDoc when running through
// `node --import tsx`, producing a spurious "Parse error" at EOF during
// ESM rewriting on fresh installs.
/** @type {Set<(name: string, payload: unknown) => void>} */
const gatewayNotificationHandlers = new Set();

async function readGatewayToken() {
    try {
        const raw = await fsPromises.readFile(GATEWAY_TOKEN_PATH, 'utf8');
        const trimmed = raw.trim();
        return trimmed || null;
    } catch {
        return null;
    }
}

async function connectWithRetry() {
    const deadline = Date.now() + GATEWAY_CONNECT_TIMEOUT_MS;
    let lastError;
    while (Date.now() < deadline) {
        const token = await readGatewayToken();
        if (token) {
            try {
                const gateway = await createRemoteGateway({
                    url: GATEWAY_URL,
                    token,
                    clientName: 'web',
                });
                console.log(
                    `[pilotdeck-bridge] connected → ${GATEWAY_URL}`,
                );
                return gateway;
            } catch (error) {
                lastError = error;
            }
        }
        await new Promise((resolve) =>
            setTimeout(resolve, GATEWAY_CONNECT_RETRY_INTERVAL_MS),
        );
    }
    const detail = lastError instanceof Error ? `: ${lastError.message}` : '';
    throw new Error(
        `[pilotdeck-bridge] gateway connect failed after ${GATEWAY_CONNECT_TIMEOUT_MS}ms${detail}`,
    );
}

const gatewayConnections = createGatewayConnectionCache({
    connect: connectWithRetry,
    shouldReconnect: () => gatewayNotificationHandlers.size > 0,
    onConnected(gateway) {
        for (const handler of gatewayNotificationHandlers) {
            gateway.onNotification(handler);
        }
    },
    onDisconnected(error) {
        console.warn(
            '[pilotdeck-bridge] gateway disconnected; notification forwarding will reconnect:',
            error?.message || error,
        );
    },
});

function ensureGateway() {
    return gatewayConnections.get();
}

function resetGatewayConnection(expectedGateway) {
    gatewayConnections.invalidate(expectedGateway);
}

export function isGatewayUnavailableError(error) {
    const message = error instanceof Error ? error.message : String(error);
    return /gateway websocket (closed|is not connected)|failed to connect to gateway websocket|gateway hello timed out|gateway closed during hello|gateway connect failed/i.test(message);
}

/**
 * Public accessor for the shared gateway client. Other ui/server modules
 * (`projects.js`, etc.) await this so they share one WebSocket
 * connection instead of opening their own.
 */
export async function getPilotDeckGateway() {
    return ensureGateway();
}

/**
 * Retry a read-only Gateway operation once when the shared WebSocket drops.
 * Mutating operations deliberately do not use this helper: replaying an
 * uncertain submit/steer/write could duplicate user-visible effects.
 *
 * @template T
 * @param {(gateway: Awaited<ReturnType<typeof createRemoteGateway>>) => Promise<T>} operation
 * @returns {Promise<T>}
 */
export async function withPilotDeckGatewayReadRetry(operation) {
    if (getModelConfigurationState({ validateGateway: false }).state === 'empty') {
        return operation(createModelFreeHistory({ pilotHome: resolvePilotHome(process.env), projectRoot: REPO_ROOT }));
    }
    let gateway = await ensureGateway();
    try {
        return await operation(gateway);
    } catch (error) {
        if (!isGatewayUnavailableError(error)) throw error;
        resetGatewayConnection(gateway);
        gateway = await ensureGateway();
        return operation(gateway);
    }
}

export function getPilotDeckRepoRoot() {
    return REPO_ROOT;
}

/**
 * Per-session bookkeeping kept locally so abort + permission flows can
 * find their target without round-tripping to the gateway just to
 * resolve a sessionId. The gateway is still the source of truth for
 * the transcript and the agent state machine.
 */
const sessionState = new Map();
const deletingProjects = new Set();
const deletingSessions = new Set();
let sessionInputNotificationSink = null;

export function registerSessionInputNotificationForwarding(forward) {
    sessionInputNotificationSink = typeof forward === 'function' ? forward : null;
}

function queueSidecarPath(state) {
    if (!state?.projectKey || !state?.sessionKey) return null;
    const projectId = resolveProjectStorageId(state.projectKey, GENERAL_HOME);
    return path.join(
        GENERAL_HOME,
        'projects',
        projectId,
        'pending-inputs',
        `${sanitizeSessionIdForPath(state.sessionKey)}.json`,
    );
}

function loadQueueState(state) {
    if (state.queueLoaded) return;
    state.queueLoaded = true;
    const filePath = queueSidecarPath(state);
    if (!filePath) return;
    try {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        state.lastAcceptedModelSelection = parsed.lastAcceptedModelSelection;
        state.acceptedInputIds = new Set((Array.isArray(parsed.acceptedInputIds) ? parsed.acceptedInputIds : []).filter(id => typeof id === 'string'));
        if (Array.isArray(parsed.items)) {
            state.inputQueue = parsed.items
                .filter((item) => item && typeof item.id === 'string' && typeof item.command === 'string')
                .map(restoreQueuedInputFromStorage);
            for (const item of state.inputQueue) state.acceptedInputIds.add(item.id);
        }
        if (parsed.version !== 2 && !state.lastAcceptedModelSelection) {
            const last = [...state.inputQueue].reverse().find(item => item.options?.modelSelection);
            if (last) captureAcceptedModel(state, last.options.modelSelection, last.id);
        }
        if (state.inputQueue.length > 0) {
            state.queuePaused = true;
            state.queuePauseReason = 'restart_recovery';
        }
        state.queueRevision = Number.isFinite(parsed.revision) ? parsed.revision : state.queueRevision;
    } catch (error) {
        if (error?.code !== 'ENOENT') {
            console.warn('[pilotdeck-bridge] failed to restore queued inputs:', error?.message || error);
        }
    }
}

export function restoreQueuedInputFromStorage(item) {
    return {
        ...item,
        status: item?.status === 'delivery_uncertain' ? 'delivery_uncertain' : 'queued',
    };
}

export function serializeQueuedInputForStorage(item) {
    const options = item?.options && typeof item.options === 'object' ? item.options : {};
    const images = Array.isArray(options.images)
        ? options.images.map((image) => {
            if (!image || typeof image !== 'object') return image;
            if (typeof image.path !== 'string' || !image.path) return image;
            const { data: _data, ...metadata } = image;
            return metadata;
        })
        : options.images;
    const inFlight = item?.status === 'dispatching' || item?.status === 'steering';
    const alreadyUncertain = item?.status === 'delivery_uncertain';
    const deliveryKind = item?.status === 'steering' || (alreadyUncertain && item?.deliveryKind === 'steer')
        ? 'steer'
        : 'dispatch';
    const deliveryRunId = item?.status === 'steering'
        ? item.steerTargetRunId
        : (alreadyUncertain ? item?.deliveryRunId : (item?.runId || item?.id));
    const {
        steerTargetRunId: _steerTargetRunId,
        deliveryKind: _deliveryKind,
        deliveryRunId: _deliveryRunId,
        ...persistedItem
    } = item || {};
    return {
        ...persistedItem,
        status: inFlight || alreadyUncertain ? 'delivery_uncertain' : 'queued',
        ...(inFlight || alreadyUncertain ? { deliveryKind, deliveryRunId } : {}),
        options: {
            ...options,
            ...(Array.isArray(images) ? { images } : {}),
        },
    };
}

export function reconcileRecoveredQueueItems(items, evidence = {}) {
    const activeRunId = typeof evidence.activeRunId === 'string' ? evidence.activeRunId : undefined;
    const recordedRunIds = new Set(
        (evidence.messages || [])
            .filter((message) => message?.role === 'user' || message?.role === 'assistant')
            .map((message) => message?.turnId)
            .filter((turnId) => typeof turnId === 'string' && turnId.length > 0),
    );
    const acceptedActiveRunIds = new Set(
        (evidence.activeEvents || [])
            .filter((event) => event?.type === 'input_accepted')
            .map((event) => event?.runId)
            .filter((runId) => typeof runId === 'string' && runId.length > 0),
    );
    const recordedQueueItemIds = new Set(
        (evidence.messages || [])
            .map((message) => message?.queueItemId || message?.payload?.queueItemId)
            .filter((itemId) => typeof itemId === 'string' && itemId.length > 0),
    );
    const appliedSteerItemIds = new Set(
        (evidence.activeEvents || [])
            .filter((event) => event?.type === 'steer_applied')
            .map((event) => event.itemId)
            .filter((itemId) => typeof itemId === 'string' && itemId.length > 0),
    );
    const unappliedSteerItemIds = new Set(
        (evidence.activeEvents || [])
            .filter((event) => event?.type === 'steer_unapplied')
            .map((event) => event.itemId)
            .filter((itemId) => typeof itemId === 'string' && itemId.length > 0),
    );

    return (items || []).flatMap((item) => {
        if (item?.status !== 'delivery_uncertain') return [item];
        const deliveryKind = item.deliveryKind === 'steer' ? 'steer' : 'dispatch';
        const deliveryRunId = typeof item.deliveryRunId === 'string'
            ? item.deliveryRunId
            : (item.runId || item.id);
        const observed = deliveryKind === 'steer'
            ? recordedQueueItemIds.has(item.id) || appliedSteerItemIds.has(item.id)
            : recordedRunIds.has(deliveryRunId) || acceptedActiveRunIds.has(deliveryRunId);
        if (observed) return [];
        if (deliveryKind === 'steer' && unappliedSteerItemIds.has(item.id)) {
            const {
                deliveryKind: _kind,
                deliveryRunId: _runId,
                ...queuedItem
            } = item;
            return [{ ...queuedItem, status: 'queued' }];
        }

        // Reserving an active run happens before the gateway finishes input
        // preflight and transcript acceptance. Likewise, a steer can wait in
        // the active mailbox before a model boundary. Keep either delivery
        // uncertain until an explicit event or durable message proves it was
        // accepted/applied.
        if (activeRunId === deliveryRunId) return [item];
        if (evidence.complete !== true) return [item];

        const {
            deliveryKind: _kind,
            deliveryRunId: _runId,
            ...queuedItem
        } = item;
        return [{ ...queuedItem, status: 'queued' }];
    });
}

export function hydrateQueuedInputOptions(options = {}) {
    if (!Array.isArray(options.images)) return options;
    return {
        ...options,
        images: options.images.map((image) => {
            if (!image || typeof image !== 'object' || typeof image.data === 'string') return image;
            if (typeof image.path !== 'string' || !image.path) return image;
            try {
                const mimeType = String(image.mimeType || 'image/png');
                const data = fs.readFileSync(image.path).toString('base64');
                return { ...image, data: `data:${mimeType};base64,${data}` };
            } catch (error) {
                console.warn('[pilotdeck-bridge] failed to restore queued image:', image.path, error?.message || error);
                return image;
            }
        }),
    };
}

function persistQueueState(state, strict = false) {
    if (state.deleted || state.deleting) return;
    const filePath = queueSidecarPath(state);
    if (!filePath) return;
    let tempPath;
    try {
        if (state.inputQueue.length === 0 && !state.lastAcceptedModelSelection && !state.acceptedInputIds?.size) {
            fs.rmSync(filePath, { force: true });
            return;
        }
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        tempPath = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
        fs.writeFileSync(tempPath, JSON.stringify({
            version: 2,
            lastAcceptedModelSelection: state.lastAcceptedModelSelection,
            acceptedInputIds: [...(state.acceptedInputIds || [])],
            revision: state.queueRevision,
            paused: state.queuePaused,
            pauseReason: state.queuePauseReason,
            items: state.inputQueue.map(serializeQueuedInputForStorage),
        }, null, 2), { mode: 0o600 });
        fs.renameSync(tempPath, filePath);
        tempPath = undefined;
    } catch (error) {
        console.warn('[pilotdeck-bridge] failed to persist queued inputs:', error?.message || error);
        if (strict) throw error;
    } finally {
        if (tempPath) { try { fs.rmSync(tempPath, {force: true}); } catch { /* Preserve the write error. */ } }
    }
}

function publicQueueItem(item) {
    const uploadedAttachmentCount = Array.isArray(item.options?.uploadedAttachments)
        ? item.options.uploadedAttachments.reduce((count, upload) => (
            count + (Array.isArray(upload?.attachmentIds) ? upload.attachmentIds.length : 0)
        ), 0)
        : 0;
    return {
        id: item.id,
        displayText: item.displayText,
        createdAt: item.createdAt,
        status: item.status,
        attachmentCount: [
            ...(Array.isArray(item.options?.images) ? item.options.images : []),
            ...(Array.isArray(item.options?.attachments) ? item.options.attachments : []),
        ].length + uploadedAttachmentCount,
    };
}

function inputQueueSnapshot(state) {
    return {
        type: 'input-queue-state',
        sessionId: state.sessionKey,
        revision: state.queueRevision,
        paused: state.queuePaused && state.inputQueue.length > 0,
        ...(state.queuePauseReason ? { pauseReason: state.queuePauseReason } : {}),
        ...(state.active && state.runId ? { activeRunId: state.runId } : {}),
        items: state.inputQueue.map(publicQueueItem),
    };
}

function emitInputQueueState(state, writer) {
    const snapshot = inputQueueSnapshot(state);
    if (writer?.send) writer.send(snapshot);
    else sessionInputNotificationSink?.(state.sessionKey, snapshot);
    return snapshot;
}

function mutateInputQueue(state, writer, strict = false) {
    state.queueRevision += 1;
    if (state.inputQueue.length === 0) {
        state.queuePaused = false;
        state.queuePauseReason = undefined;
    }
    persistQueueState(state, strict);
    return emitInputQueueState(state, writer);
}

function isPilotDeckSessionKey(value) {
    if (typeof value !== 'string' || !value.trim()) return false;
    if (value.startsWith('new-session-')) return false;
    if (/^web[:_-]s_/.test(value)) return true;
    if (/^[a-z]+:/.test(value)) return true;
    return false;
}

function newSessionKey() {
    // On Windows, colons are illegal in filenames. The on-disk session file
    // is named after the key via sanitizeSessionIdForPath which replaces ':'
    // with '-'. Using '-' from the start avoids a mismatch between the key
    // the frontend holds (from session_created) and the key the session
    // listing returns (from the filename).
    const sep = process.platform === 'win32' ? '-' : ':';
    return `web${sep}s_${randomUUID()}`;
}

export function beginProjectDeletion(projectKey) { return beginDeletion(projectKey); }
export function beginSessionDeletion(projectKey, sessionKey) { return beginDeletion(projectKey, sessionKey); }

function beginDeletion(projectKey, sessionKey) {
    const key = path.resolve(projectKey);
    const scope = sessionKey ? JSON.stringify([key, sessionKey]) : key;
    const blocked = sessionKey ? deletingSessions : deletingProjects;
    if (deletingProjects.has(key) || blocked.has(scope)) throw new Error('Deletion is already in progress.');
    blocked.add(scope);
    const states = [...sessionState.values()].filter(state => path.resolve(state.projectKey || GENERAL_HOME) === key && (!sessionKey || state.sessionKey === sessionKey));
    for (const state of states) state.deleting = true;
    return (deleted) => {
        for (const state of states) {
            state.deleting = false;
            if (deleted) {
                state.deleted = true;
                state.inputQueue = [];
                sessionState.delete(state.sessionKey);
            }
        }
        blocked.delete(scope);
    };
}

/** The queue sidecar also retains the last accepted send after the queue drains. */
export function getAcceptedModelSelection(projectKey, sessionKey) {
    const state = ensureSessionState(sessionKey, projectKey, 'web');
    return state.lastAcceptedModelSelection?.selection ?? null;
}

function captureAcceptedModel(state, selection, requestId) {
    if (!selection || !['auto', 'model'].includes(selection.mode)) return;
    state.lastAcceptedModelSelection = {selection: {...selection}, requestId, acceptedAt: new Date().toISOString()};
}

export function recordAcceptedModelSelection(projectKey, sessionKey, selection, requestId) {
    const state = ensureSessionState(sessionKey, projectKey, 'web');
    const previous = state.lastAcceptedModelSelection;
    if (selection === null) state.lastAcceptedModelSelection = undefined;
    else captureAcceptedModel(state, selection, requestId);
    try { persistQueueState(state, true); }
    catch (error) { state.lastAcceptedModelSelection = previous; throw error; }
}

function ensureSessionState(sessionKey, projectKey, channelKey) {
    const resolvedProject = path.resolve(projectKey || GENERAL_HOME);
    if (deletingProjects.has(resolvedProject) || deletingSessions.has(JSON.stringify([resolvedProject, sessionKey]))) throw new Error('Project or session is being deleted.');
    let state = sessionState.get(sessionKey);
    if (!state) {
        state = {
            sessionKey,
            projectKey,
            channelKey,
            runId: undefined,
            active: false,
            tokenBudget: null,
            hasVisibleFailureStatus: false,
            inputQueue: [],
            acceptedInputIds: new Set(),
            queuePaused: false,
            queuePauseReason: undefined,
            queueRevision: 0,
            queueLoaded: false,
            queueDispatching: false,
            queueDispatchCheckPromise: null,
            activityRevision: 0,
            activitySnapshotSequence: 0,
            pendingGatewayRunId: undefined,
        };
        sessionState.set(sessionKey, state);
    } else {
        if (projectKey && state.projectKey !== projectKey && state.inputQueue.length === 0) {
            state.queueLoaded = false;
            state.acceptedInputIds = new Set();
            state.lastAcceptedModelSelection = undefined;
            state.projectKey = projectKey;
        }
        state.channelKey = channelKey;
    }
    loadQueueState(state);
    return state;
}

function clearActiveRunIfCurrent(state, runId) {
    if (!state || state.runId !== runId) return;
    setLocalActiveRun(state, undefined);
}

export function setLocalActiveRun(state, activeRunId) {
    if (!state) return false;
    const normalizedRunId = typeof activeRunId === 'string' && activeRunId
        ? activeRunId
        : undefined;
    const nextActive = Boolean(normalizedRunId);
    const activeChanged = state.active !== nextActive || state.runId !== normalizedRunId;
    const pendingChanged = !nextActive && Boolean(state.pendingGatewayRunId);
    if (!activeChanged && !pendingChanged) return false;
    state.active = nextActive;
    state.runId = normalizedRunId;
    if (pendingChanged) state.pendingGatewayRunId = undefined;
    state.activityRevision = (Number.isSafeInteger(state.activityRevision) ? state.activityRevision : 0) + 1;
    return activeChanged;
}

function setPendingGatewayRun(state, runId) {
    if (!state) return false;
    const normalizedRunId = typeof runId === 'string' && runId ? runId : undefined;
    if (state.pendingGatewayRunId === normalizedRunId) return false;
    state.pendingGatewayRunId = normalizedRunId;
    state.activityRevision = (Number.isSafeInteger(state.activityRevision) ? state.activityRevision : 0) + 1;
    return true;
}

export function beginActivitySnapshotRead(state) {
    const sequence = (Number.isSafeInteger(state?.activitySnapshotSequence)
        ? state.activitySnapshotSequence
        : 0) + 1;
    state.activitySnapshotSequence = sequence;
    return {
        sequence,
        activityRevision: Number.isSafeInteger(state.activityRevision) ? state.activityRevision : 0,
    };
}

export function syncLocalActiveRunFromSnapshot(state, snapshot, guard, { emit = true } = {}) {
    if (!state || !snapshot || typeof snapshot.active !== 'boolean') {
        return { applied: false, changed: false, reason: 'invalid_snapshot' };
    }
    if (guard) {
        if (state.activitySnapshotSequence !== guard.sequence) {
            return { applied: false, changed: false, reason: 'stale_request' };
        }
        const currentRevision = Number.isSafeInteger(state.activityRevision) ? state.activityRevision : 0;
        if (currentRevision !== guard.activityRevision) {
            return { applied: false, changed: false, reason: 'local_state_changed' };
        }
    }
    if (
        state.pendingGatewayRunId
        && (!snapshot.active || snapshot.runId !== state.pendingGatewayRunId)
    ) {
        return { applied: false, changed: false, reason: 'pending_local_run' };
    }
    if (state.pendingGatewayRunId && snapshot.runId === state.pendingGatewayRunId) {
        setPendingGatewayRun(state, undefined);
    }
    const activeRunId = snapshot.active && typeof snapshot.runId === 'string'
        ? snapshot.runId
        : undefined;
    const changed = setLocalActiveRun(state, activeRunId);
    if (changed && emit) emitInputQueueState(state);
    return { applied: true, changed };
}

function isActivitySnapshotGuardCurrent(state, snapshot, guard) {
    if (!state || !snapshot || !guard) return false;
    const currentRevision = Number.isSafeInteger(state.activityRevision) ? state.activityRevision : 0;
    if (
        state.activitySnapshotSequence !== guard.sequence
        || currentRevision !== guard.activityRevision
    ) return false;
    return !state.pendingGatewayRunId
        || (snapshot.active && snapshot.runId === state.pendingGatewayRunId);
}

export function getSessionTokenBudget(sessionKey) {
    const state = sessionState.get(sessionKey);
    return state?.tokenBudget || {
        used: 0,
        total: 0,
        unknown: true,
    };
}

function finitePositiveNumber(value) {
    return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;
}

function contextBudgetState(ratio) {
    if (!Number.isFinite(ratio)) return 'unknown';
    if (ratio >= 0.95) return 'blocking';
    if (ratio >= 0.8) return 'warning';
    return 'ok';
}

function tokenBudgetFromCompact(previousBudget, detail) {
    const postTokens = finitePositiveNumber(detail?.postTokens);
    if (!postTokens) return null;
    const used = Math.ceil(postTokens);
    const total = finitePositiveNumber(previousBudget?.total) ?? finitePositiveNumber(detail?.total);
    const effectiveTotal = finitePositiveNumber(previousBudget?.effectiveTotal)
        ?? finitePositiveNumber(detail?.effectiveTotal)
        ?? total;
    if (!total || !effectiveTotal) return null;
    const reservedOutputTokens = finitePositiveNumber(previousBudget?.reservedOutputTokens)
        ?? finitePositiveNumber(detail?.reservedOutputTokens)
        ?? 0;
    const ratio = used / effectiveTotal;
    return {
        used,
        displayUsed: used,
        budgetUsed: used,
        total,
        effectiveTotal,
        reservedOutputTokens,
        ratio,
        state: contextBudgetState(ratio),
        source: 'compact',
        compacted: true,
        ...(finitePositiveNumber(detail?.preTokens) ? { preCompactUsed: finitePositiveNumber(detail.preTokens) } : {}),
        ...(finitePositiveNumber(detail?.messagesSummarized) ? { messagesSummarized: finitePositiveNumber(detail.messagesSummarized) } : {}),
    };
}

/**
 * Convert UI-shape image attachments into Gateway-shape ChannelAttachment[].
 *
 * UI sends:
 *   { name, data: 'data:image/png;base64,XXX', path, size, mimeType }
 *
 * Gateway expects ChannelAttachment:
 *   { type: 'image', name, path, mimeType, content: <raw base64, no data: prefix>, bytes }
 *
 * The bare-base64 form matches how `CanonicalImageBlock` and the
 * AttachmentResolver store the payload elsewhere in the codebase.
 *
 * Returns undefined when there's nothing to forward — so callers can
 * spread it conditionally without injecting an empty array.
 *
 * @param {unknown} images
 * @returns {Array<{type:'image',name?:string,path?:string,mimeType:string,content:string,bytes?:number}>|undefined}
 */
function uiImagesToAttachments(images) {
    if (!Array.isArray(images) || images.length === 0) return undefined;
    const out = [];
    for (const img of images) {
        if (!img || typeof img !== 'object') continue;
        const raw = typeof img.data === 'string' ? img.data : '';
        if (!raw) continue;
        // Accept both bare base64 and full data URLs. We pluck the
        // declared mime out of the data URL when the caller did not
        // pass one explicitly, since we can't reliably guess otherwise.
        const dataUrlMatch = raw.match(/^data:([^;]+);base64,(.*)$/);
        const mimeType = String(img.mimeType || dataUrlMatch?.[1] || 'image/png');
        const base64 = dataUrlMatch ? dataUrlMatch[2] : raw;
        if (!base64) continue;
        out.push({
            type: 'image',
            name: typeof img.name === 'string' ? img.name : undefined,
            ...(typeof img.path === 'string' && img.path ? { path: img.path } : {}),
            mimeType,
            content: base64,
            ...(typeof img.size === 'number' ? { bytes: img.size } : {}),
        });
    }
    return out.length > 0 ? out : undefined;
}

export function uiFilesToAttachments(files) {
    if (!Array.isArray(files) || files.length === 0) return undefined;
    const out = [];
    for (const file of files) {
        if (!file || typeof file !== 'object') continue;
        if (file.kind === 'document-selection' || file.kind === 'content-reference') continue;
        const filePath = typeof file.path === 'string' ? file.path : '';
        if (!filePath) continue;
        out.push({
            type: 'file',
            name: typeof file.name === 'string' ? file.name : undefined,
            path: filePath,
            mimeType: typeof file.mimeType === 'string' ? file.mimeType : undefined,
            ...(typeof file.size === 'number' ? { bytes: file.size } : {}),
            metadata: { channelKey: 'web' },
        });
    }
    return out.length > 0 ? out : undefined;
}

function normalizePermissionMode(value) {
    if (value === undefined || value === null || value === '') return undefined;
    if (value === 'default' || value === 'autoReview' || value === 'plan' || value === 'bypassPermissions') return value;
    return undefined;
}

function normalizeRunMode(value) {
    if (value === undefined || value === null || value === '') return undefined;
    if (value === 'agent' || value === 'plan' || value === 'ask') return value;
    return 'agent';
}

export function resolvePermissionMode(options, readPersisted = readPermissionSettings) {
    const explicit = normalizePermissionMode(options?.permissionMode || options?.mode);
    // The composer sends a snapshot of the global preference (or a plan
    // override). Later preference changes must not alter an already submitted turn.
    if (explicit) return explicit;
    const persisted = readPersisted();
    if (persisted.mode === 'autoReview') return 'autoReview';
    if (persisted.skipPermissions === true) {
        return 'bypassPermissions';
    }
    return explicit || normalizePermissionMode(WEB_DEFAULT_PERMISSION_MODE) || 'default';
}

/**
 * Map a `GatewayEvent` to one or more legacy `NormalizedMessage` frames.
 *
 * @param {object} event Gateway event payload.
 * @param {string} sessionId UI-facing session id.
 * @param {string} provider Provider hint (pilotdeck).
 * @returns {object[]} NormalizedMessage frames.
 */
export function gatewayEventToFrames(event, sessionId, provider) {
    const base = { sessionId, provider, ...(event.runId ? { runId: event.runId } : {}), ...(event.timeline ? { timeline: event.timeline, streamState: event.streamState } : {}), ...(event.streamBoundary ? { streamBoundary: event.streamBoundary } : {}) };
    switch (event.type) {
        case 'input_accepted':
            return event.modelSelection ? [{ type: 'model-selection-saved', ...base, selection: { ...event.modelSelection } }] : [];
        case 'steer_unapplied':
            return [];
        case 'steer_applied': {
            const text = typeof event.displayText === 'string'
                ? event.displayText
                : (event.message?.content || [])
                    .filter((block) => block?.type === 'text')
                    .map((block) => block.text)
                    .join('\n')
                    .trim();
            return [
                createNormalizedMessage({
                    ...base,
                    kind: 'text',
                    role: 'user',
                    content: text,
                    queueItemId: event.itemId,
                    isSteer: true,
                    ...(Array.isArray(event.images) ? {
                        images: event.images
                            .map((image) => typeof image === 'string' ? image : image?.data)
                            .filter((image) => typeof image === 'string' && image.length > 0),
                    } : {}),
                    ...(Array.isArray(event.attachments) ? { attachments: event.attachments } : {}),
                }),
            ];
        }
        case 'turn_started':
            return [
                createNormalizedMessage({
                    ...base,
                    kind: 'status',
                    text: 'started',
                }),
            ];
        case 'model_selection_changed':
            return [{
                type: 'model-selection-changed',
                sessionId: base.sessionId,
                runId: event.runId,
                modelProvider: event.provider,
                model: event.model,
                source: event.source,
            }];
        case 'model_request_started':
            return [
                createNormalizedMessage({
                    ...base,
                    kind: 'status',
                    text: 'model_request_started',
                    model: event.model,
                    provider: event.provider,
                }),
            ];
        case 'assistant_stream_end':
            return [createNormalizedMessage({ ...base, kind: 'stream_end' })];
        case 'assistant_block':
            return [createNormalizedMessage({ ...base, kind: event.kind === 'text' ? 'text' : 'thinking',
                role: 'assistant', blockId: event.blockId, content: event.text, isFinal: true,
                ...(event.model ? { model: event.model } : {}),
            })];
        case 'assistant_text_delta':
            return [
                createNormalizedMessage({
                    ...base,
                    kind: 'stream_delta',
                    content: event.text,
                    ...(event.blockId ? { blockId: event.blockId } : {}),
                    ...(event.model ? { model: event.model } : {}),
                }),
            ];
        case 'assistant_thinking_delta':
            return [
                createNormalizedMessage({
                    ...base,
                    kind: 'thinking',
                    content: event.text,
                    ...(event.blockId ? { blockId: event.blockId } : {}),
                }),
            ];
        case 'file_artifacts':
            return [
                createNormalizedMessage({
                    ...base,
                    kind: 'file_artifacts',
                    artifacts: Array.isArray(event.artifacts) ? event.artifacts : [],
                }),
            ];
        case 'tool_call_started': {
            const displayName = normalizeToolDisplayName(event.name);
            const rawName = String(event.name || '').toLowerCase();
            if (rawName === 'agent' || rawName === 'task') {
                const pending = pendingAgentToolCalls.get(base.sessionId) || [];
                pending.push(event.toolCallId);
                pendingAgentToolCalls.set(base.sessionId, pending);
            }
            return [
                createNormalizedMessage({
                    ...base,
                    kind: 'tool_use',
                    toolId: event.toolCallId,
                    toolName: displayName,
                    toolInput: tryParseJson(event.argsPreview),
                }),
            ];
        }
        case 'tool_call_finished': {
            const normalizedErrorCode = normalizeToolErrorCode(event.errorCode, event.resultPreview);
            return [
                createNormalizedMessage({
                    ...base,
                    kind: 'tool_result',
                    toolId: event.toolCallId,
                    content: limitToolResultPreview(event.resultPreview),
                    isError: !event.ok,
                    ...(event.autoApproved ? { autoApproved: true } : {}),
                    // errorCode lets the UI distinguish permission denials
                    // (`permission_denied` / `permission_required`) from
                    // ordinary execution failures (`tool_execution_failed`,
                    // `file_not_found`, …) so the "Add to Allowed Tools"
                    // affordance only fires for the former.
                    ...(normalizedErrorCode && { errorCode: normalizedErrorCode }),
                    // Inline tool-result images (e.g. read_file on a PNG).
                    // The wire shape uses raw base64; we wrap as data URLs
                    // here so the UI can drop them straight into <img src>.
                    ...(Array.isArray(event.images) && event.images.length > 0
                        ? {
                              toolResultImages: event.images.map((image) => ({
                                  data: `data:${image.mimeType};base64,${image.data}`,
                                  mimeType: image.mimeType,
                              })),
                          }
                        : {}),
                    ...(event.toolName === 'exit_plan_mode' && event.data?.planFilePath
                        ? {
                              planFilePath: event.data.planFilePath,
                              planTitle: event.data.planTitle,
                              planSummary: event.data.planSummary,
                          }
                        : {}),
                    ...toolPresentationFields(event.toolName, event.data),
                }),
            ];
        }
        case 'tool_result_detail_available': {
            const detailText = event.resultPath ? `Full tool result persisted at ${event.resultPath}` : 'Full tool result is available.';
            return [
                createNormalizedMessage({
                    ...base,
                    kind: 'tool_result',
                    toolId: event.toolCallId,
                    content: detailText,
                    isError: false,
                    ...(event.resultPath ? { resultPath: event.resultPath } : {}),
                }),
            ];
        }
        case 'permission_request':
            return [
                createNormalizedMessage({
                    ...base,
                    kind: 'permission_request',
                    requestId: event.requestId,
                    toolName: event.toolName,
                    input: event.payload,
                    context: { provider, ...(event.reviewReason ? { reviewReason: event.reviewReason } : {}) },
                }),
            ];
        case 'elicitation_request':
            // Route structured elicitation through the same `permission_request`
            // shape the UI already uses for the permission banner, so the
            // registered `AskUserQuestion` PermissionPanel (rich multi-step
            // multi-select dialog) renders inline in the chat instead of the
            // legacy "wait in CLI" yellow box. We force `toolName` to the
            // PascalCase alias that matches `registerPermissionPanel('AskUserQuestion', ...)`
            // and tag the frame with `isElicitation: true` so the composer can
            // route the user's answer back through `elicitation-response`
            // (GatewayPermissionBus).
            if (event.toolName === 'exit_plan_mode') {
                return [
                    createNormalizedMessage({
                        ...base,
                        kind: 'permission_request',
                        requestId: event.requestId,
                        toolCallId: event.toolCallId,
                        toolName: 'ExitPlanModeV2',
                        input: {
                            plan: event.metadata?.plan,
                            planFilePath: event.metadata?.planFilePath,
                            questions: event.questions,
                            metadata: event.metadata,
                        },
                        context: { provider, originalToolName: event.toolName },
                        isElicitation: true,
                    }),
                ];
            }
            return [
                createNormalizedMessage({
                    ...base,
                    kind: 'permission_request',
                    requestId: event.requestId,
                    toolCallId: event.toolCallId,
                    toolName: 'AskUserQuestion',
                    input: {
                        questions: event.questions,
                        metadata: event.metadata,
                    },
                    context: { provider, originalToolName: event.toolName },
                    isElicitation: true,
                }),
            ];
        case 'elicitation_cancelled':
            return [
                createNormalizedMessage({
                    ...base,
                    kind: 'permission_cancelled',
                    requestId: event.requestId,
                }),
            ];
        case 'structured_output':
            return [
                createNormalizedMessage({
                    ...base,
                    kind: 'status',
                    text: 'structured',
                    payload: event.payload,
                }),
            ];
        case 'plan_mode_changed':
            return [
                createNormalizedMessage({
                    ...base,
                    kind: 'status',
                    text: `mode:${event.mode}`,
                }),
            ];
        case 'turn_completed':
            return [
                createNormalizedMessage({
                    ...base,
                    kind: 'complete',
                    ...(event.startedAt && event.completedAt ? { turnTiming: { startedAt: event.startedAt, completedAt: event.completedAt, finishReason: event.finishReason } } : {}),
                    exitCode: 0,
                    success: true,
                    finishReason: event.finishReason,
                    usage: event.usage,
                    turns: event.turns,
                }),
            ];
        case 'context_budget':
            return [
                createNormalizedMessage({
                    ...base,
                    kind: 'status',
                    text: 'token_budget',
                    tokenBudget: {
                        used: event.used,
                        displayUsed: event.displayUsed,
                        budgetUsed: event.budgetUsed,
                        total: event.total,
                        effectiveTotal: event.effectiveTotal,
                        reservedOutputTokens: event.reservedOutputTokens,
                        ratio: event.ratio,
                        state: event.state,
                    },
                }),
            ];
        case 'error':
            return [
                createNormalizedMessage({
                    ...base,
                    kind: 'error',
                    terminal: isTerminalParentError(event.code),
                    content: event.message,
                    code: event.code,
                    recoverable: event.recoverable,
                    userHint: event.userHint,
                }),
            ];
        case 'agent_status': {
            if (event.event === 'cron_input' && typeof event.detail?.message === 'string') {
                return [createNormalizedMessage({ ...base, id: `cron-input:${event.runId}`, turnId: event.runId, kind: 'text', role: 'user',
                    content: event.detail.message, isFinal: true })];
            }
            if (event.event === 'cron_result' && typeof event.detail?.message === 'string' && typeof event.detail?.runId === 'string') {
                const resultId = `cron-result:${event.detail.runId}`;
                return [createNormalizedMessage({ ...base, id: resultId, turnId: resultId, runId: resultId,
                    kind: 'text', role: 'assistant', content: event.detail.message, isFinal: true })];
            }
            if (event.event === 'file_input_progress') {
                const detail = event.detail || {};
                return [createNormalizedMessage({ ...base, kind: 'agent_activity',
                    id: detail.activityId, activityId: detail.activityId, phase: 'file_input', state: detail.state,
                    toolId: detail.toolCallId, toolName: detail.toolName,
                    fileInputProgress: { receivedBytes: detail.receivedBytes, filePath: detail.filePath },
                    ...(detail.subagentId ? { subagentId: detail.subagentId, isSubagentDetail: true } : {}),
                })];
            }
            const subagentFrames = createSubagentStatusFrames(event, base);
            if (subagentFrames && subagentFrames.length > 0) return subagentFrames;

            const detail = event.detail || {};
            if (event.event === 'model_images_omitted' && detail.visible !== false) {
                return [createNormalizedMessage({
                    ...base,
                    ...(event.runId ? { id: `model-images-omitted:${event.runId}` } : {}),
                    kind: 'agent_notice',
                    content: detail.message,
                    contentI18n: detail.messageI18n,
                })];
            }
            if (event.event === 'compact_started') {
                const compactProgress = {
                    compaction_id: detail.compactionId,
                    level: detail.level || 1,
                    stage: detail.stage || 'compacting',
                    label: detail.label || detail.stage || 'Compacting',
                    state: 'running',
                    pre_tokens: detail.preTokens,
                    reason: detail.trigger,
                };
                return [
                    createNormalizedMessage({
                        ...base,
                        kind: 'status',
                        text: 'compacting',
                        tokens: 0,
                        canInterrupt: true,
                        compactProgress,
                    }),
                ];
            }
            if (event.event === 'compact_completed') {
                const compactionId = typeof detail.compactionId === 'string' && detail.compactionId.trim()
                    ? detail.compactionId.trim()
                    : null;
                const compactBoundaryId = compactionId
                    ? `compact_boundary:${sessionId}:${event.runId || 'unknown-run'}:${compactionId}`
                    : undefined;
                return [
                    createNormalizedMessage({
                        ...base,
                        ...(compactBoundaryId ? { id: compactBoundaryId } : {}),
                        kind: 'compact_boundary',
                        compactionId: compactionId || undefined,
                        trigger: detail.trigger || 'auto',
                        preTokens: detail.preTokens,
                        postTokens: detail.postTokens,
                        messagesSummarized: detail.messagesSummarized,
                        compactLevel: detail.level,
                        compactStage: detail.stage,
                        compactStageLabel: detail.stageLabel || detail.stage,
                        compactMetadata: detail,
                        ...(detail.tokenBudget ? { tokenBudget: detail.tokenBudget } : {}),
                    }),
                ];
            }
            if (event.event === 'retry_progress') {
                const retryText = detail.reason === 'continuation'
                    ? 'Continuing response'
                    : detail.reason === 'rate_limit' || detail.reason === 'overloaded'
                        ? 'Switching model'
                        : 'Reconnecting';
                return [
                    createNormalizedMessage({
                        ...base,
                        kind: 'status',
                        text: `${retryText}... ${detail.attempt}/${detail.maxAttempts}`,
                        tokens: 0,
                        canInterrupt: true,
                        retryProgress: {
                            attempt: detail.attempt,
                            maxAttempts: detail.maxAttempts,
                            delayMs: detail.delayMs,
                            reason: detail.reason,
                            provider: detail.provider,
                            model: detail.model,
                        },
                    }),
                ];
            }
            if (event.event === 'model_empty_response_exhausted') {
                return [
                    createNormalizedMessage({
                        ...base,
                        kind: 'error',
                        terminal: isTerminalParentError(event.event),
                        content: detail.message || 'The model returned empty content repeatedly, so this turn has stopped. Try again later or increase max output tokens.',
                        contentI18n: detail.messageI18n,
                        code: event.event,
                        recoverable: false,
                        userHint: detail.userHint,
                        userHintI18n: detail.userHintI18n,
                    }),
                ];
            }
            if (event.event === 'max_turns_reached') {
                return [
                    createNormalizedMessage({
                        ...base,
                        kind: 'error',
                        terminal: isTerminalParentError(event.event),
                        content: detail.message || 'Reached the maximum number of turns, so this turn has stopped. Increase maxTurns or split the task into smaller steps and try again.',
                        contentI18n: detail.messageI18n,
                        code: event.event,
                        recoverable: false,
                        userHint: detail.userHint,
                        userHintI18n: detail.userHintI18n,
                    }),
                ];
            }
            if (visibleFailureAgentStatusEvents.has(event.event) || isVisibleFailureStatusDetail(detail)) {
                return [
                    createNormalizedMessage({
                        ...base,
                        kind: 'error',
                        terminal: isTerminalParentError(event.event),
                        content: detail.message || 'Agent execution stopped before producing a complete response. Please retry or adjust the task.',
                        contentI18n: detail.messageI18n,
                        code: event.event,
                        recoverable: false,
                        userHint: detail.userHint,
                        userHintI18n: detail.userHintI18n,
                    }),
                ];
            }
            if (event.event === 'structured_output_completed' || event.event === 'turn_aborted') {
                return [
                    createNormalizedMessage({
                        ...base,
                        kind: 'status',
                        content: detail.message || 'This turn ended before producing a standard assistant response.',
                        contentI18n: detail.messageI18n,
                        code: event.event,
                        recoverable: false,
                        userHint: detail.userHint,
                        userHintI18n: detail.userHintI18n,
                    }),
                ];
            }
            return [];
        }
        default:
            return [];
    }
}

function createSubagentStatusFrames(event, base) {
    const detail = event?.detail || {};
    const detailFrames = createSubagentDetailFrames(event, base, detail);
    if (detailFrames) return detailFrames;

    const visibleEvents = [
        'subagent_started',
        'subagent_completed',
        'subagent_status',
    ];
    if (!visibleEvents.includes(event?.event)) return null;

    const subagentId = String(detail.subagentId || 'unknown');
    const status = normalizeSubagentStatus(event.event, detail);
    const subagentType = detail.subagentType || 'agent';
    const activityKey = `${base.sessionId || ''}:${subagentId}`;
    const nowMs = Date.now();
    const reportedDurationMs = Number(detail.durationMs);
    let startedAtMs = subagentActivityStarts.get(activityKey);
    if (event.event === 'subagent_started' || !startedAtMs) {
        startedAtMs = Number.isFinite(reportedDurationMs) && reportedDurationMs > 0
            ? nowMs - reportedDurationMs
            : nowMs;
        subagentActivityStarts.set(activityKey, startedAtMs);
    }

    const durationMs = Number.isFinite(reportedDurationMs) && reportedDurationMs >= 0
        ? reportedDurationMs
        : Math.max(0, nowMs - startedAtMs);
    const isDone = status === 'completed' || status === 'failed' || status === 'cancelled';
    const title = formatSubagentActivityTitle(subagentType, status);
    const activityDetail = formatSubagentActivityDetail(event.event, detail, status);
    const activity = createNormalizedMessage({
        ...base,
        id: `subagent_activity_${sanitizeMessageId(base.sessionId)}_${sanitizeMessageId(subagentId)}`,
        kind: 'agent_activity',
        activityId: `subagent:${subagentId}`,
        parentRunId: base.runId,
        runId: `subagent:${subagentId}`,
        phase: 'subagent',
        state: status,
        title,
        detail: activityDetail,
        subagentId,
        startedAt: new Date(startedAtMs).toISOString(),
        endedAt: isDone ? new Date(nowMs).toISOString() : null,
        durationMs,
        severity: status === 'failed' ? 'error' : undefined,
        toolName: 'agent',
    });
    if (isDone) {
        subagentActivityStarts.delete(activityKey);
    }

    const frames = [activity];

    if (event.event === 'subagent_started') {
        let toolCallId = detail.toolCallId;
        if (!toolCallId) {
            const pending = pendingAgentToolCalls.get(base.sessionId) || [];
            toolCallId = pending.shift();
            if (pending.length === 0) {
                pendingAgentToolCalls.delete(base.sessionId);
            } else {
                pendingAgentToolCalls.set(base.sessionId, pending);
            }
        } else {
            const pending = pendingAgentToolCalls.get(base.sessionId);
            if (pending) {
                const idx = pending.indexOf(toolCallId);
                if (idx !== -1) pending.splice(idx, 1);
                if (pending.length === 0) pendingAgentToolCalls.delete(base.sessionId);
            }
        }
        frames.push(createNormalizedMessage({
            ...base,
            id: `subagent_link_${sanitizeMessageId(base.sessionId)}_${sanitizeMessageId(subagentId)}`,
            kind: 'subagent_link',
            subagentId,
            subagentType,
            toolCallId: toolCallId || undefined,
        }));
    }

    return frames;
}

function toolPresentationFields(toolName, data) {
    // Only a successful tool's resulting list includes unchanged items in a
    // merged update. Never infer a denominator from partial tool arguments.
    if (toolName === 'todo_write' && Array.isArray(data?.todos)) {
        const active = data.todos.filter(item => ['pending', 'in_progress', 'completed'].includes(item?.status));
        return { checklist: active.length
            ? { done: active.filter(item => item.status === 'completed').length, total: active.length }
            : null };
    }
    return data && (isSearchToolName(toolName) || ['ask_user_question', 'AskUserQuestion', 'generate_image', 'edit_image', 'save_generated_image', 'generate_video', 'save_generated_video'].includes(toolName))
        ? { toolUseResult: data }
        : {};
}

function createSubagentDetailFrames(event, base, detail) {
    const subagentId = String(detail.subagentId || '');
    if (!subagentId) return null;
    const detailSessionId = `${base.sessionId}::sub::${subagentId}`;
    const detailBase = {
        ...base,
        sessionId: base.sessionId,
        subagentId,
        isSubagentDetail: true,
        ...(detail.blockId ? { blockId: detail.blockId } : {}),
    };

    switch (event?.event) {
        case 'subagent_compact_started':
        case 'subagent_compact_completed':
            return [createNormalizedMessage({ ...detailBase, kind: 'compact_boundary',
                compactionId: detail.compactionId,
                compactState: event.event === 'subagent_compact_started' ? 'running' : detail.status === 'failed' ? 'failed' : 'completed',
                trigger: detail.trigger, preTokens: detail.preTokens, postTokens: detail.postTokens,
                messagesSummarized: detail.messagesSummarized,
            })];
        case 'subagent_stream_end':
            return [createNormalizedMessage({ ...detailBase, kind: 'stream_end' })];
        case 'subagent_assistant_block':
            return [createNormalizedMessage({ ...detailBase, kind: detail.kind, content: detail.text,
                role: 'assistant', isFinal: true, streamState: 'closed' })];
        case 'subagent_text_delta':
            return [createNormalizedMessage({
                ...detailBase,
                id: `subagent_detail_delta_${sanitizeMessageId(detailSessionId)}_${Date.now()}`,
                kind: 'stream_delta',
                content: detail.text || '',
            })];
        case 'subagent_thinking_delta':
            return [createNormalizedMessage({
                ...detailBase,
                id: `subagent_detail_thinking_${sanitizeMessageId(detailSessionId)}_${Date.now()}`,
                kind: 'thinking',
                content: detail.text || '',
            })];
        case 'subagent_tool_call_started': {
            const toolCallId = String(detail.toolCallId || randomUUID());
            return [createNormalizedMessage({
                ...detailBase,
                id: `${detailSessionId}-tool-${toolCallId}`,
                kind: 'tool_use',
                toolName: normalizeToolDisplayName(detail.toolName || ''),
                toolInput: detail.input || {},
                toolId: toolCallId,
            })];
        }
        case 'subagent_tool_result': {
            const toolCallId = String(detail.toolCallId || randomUUID());
            return [createNormalizedMessage({
                ...detailBase,
                id: `${detailSessionId}-tool-${toolCallId}-result`,
                kind: 'tool_result',
                toolId: toolCallId,
                content: detail.content || detail.preview || '',
                isError: detail.ok === false,
                ...(detail.errorCode ? { errorCode: detail.errorCode } : {}),
                ...toolPresentationFields(detail.toolName, detail.data),
            })];
        }
        case 'subagent_model_error':
            return [createNormalizedMessage({
                ...detailBase,
                id: `subagent_detail_error_${sanitizeMessageId(detailSessionId)}_${detail.errorId || randomUUID()}`,
                kind: 'error',
                content: detail.message || detail.error || 'Subagent model error',
            })];
        default:
            return null;
    }
}

function formatSubagentActivityDetail(eventName, detail, status) {
    const toolName = typeof detail?.toolName === 'string' ? detail.toolName : '';
    const rawStatus = String(detail?.status || '');
    if (status === 'failed') {
        return '执行失败';
    }
    if (status === 'cancelled') {
        return '已停止';
    }
    if (status === 'completed') {
        return '已完成';
    }
    if ((rawStatus === 'tool_started' || rawStatus === 'running') && toolName) {
        return `正在执行 ${toolName}`;
    }
    if (rawStatus === 'tool_completed' && toolName) {
        return `已完成 ${toolName}`;
    }
    if (eventName === 'subagent_started' || rawStatus === 'waiting_model' || !toolName) {
        return '思考中';
    }
    return `正在执行 ${toolName}`;
}

function formatSubagentActivityTitle(subagentType, status) {
    if (status === 'completed') {
        return `Subagent ${subagentType} completed`;
    }
    if (status === 'failed') {
        return `Subagent ${subagentType} failed`;
    }
    if (status === 'cancelled') {
        return `Subagent ${subagentType} stopped`;
    }
    return `Subagent ${subagentType} running`;
}

function normalizeSubagentStatus(eventName, detail) {
    if (eventName === 'subagent_completed') {
        if (detail.aborted === true) return 'cancelled';
        return detail.success === false ? 'failed' : 'completed';
    }
    return 'running';
}

function sanitizeMessageId(value) {
    return String(value || 'unknown').replace(/[^a-zA-Z0-9_.:-]/g, '_');
}

function tryParseJson(value) {
    if (typeof value !== 'string' || !value) return undefined;
    try {
        return JSON.parse(value);
    } catch {
        return value;
    }
}

function createBridgeFailureStatusEvent({ event, message, userHint, scope = 'turn', detail = {} }) {
    return {
        type: 'agent_status',
        event,
        detail: createVisibleErrorStatusDetail({
            message,
            code: event,
            userHint,
            scope,
            source: 'web_bridge',
            detail,
        }),
    };
}

function sendBridgeStatusEvent(writer, statusEvent, sessionKey, provider, runId) {
    for (const frame of gatewayEventToFrames({ ...statusEvent, runId }, sessionKey, provider)) {
        writer.send(frame);
    }
}

/**
 * Run a chat command through the PilotDeck gateway.
 *
 * The frontend addresses sessions by the PilotDeck `sessionKey` itself
 * (`web:s_<uuid>`). On the first turn we mint a key and announce it via
 * a `session_created` frame; the frontend stores that and uses it on
 * every subsequent turn (and after page refresh, since the URL embeds
 * it). The transcript on disk is named after the same key, so
 * `/api/sessions/<sessionKey>/messages` resolves cleanly.
 *
 * Permission grants accumulated via the in-banner "Allow + remember"
 * action are stored server-side for the duration of the agent session
 * (see `createGatewayPermissionHook`) — `toolsSettings.allowedTools`
 * pre-population from the legacy settings panel is currently NOT
 * re-played here because the override map lives in another process.
 * That feature can be restored by extending `submitTurn` to carry an
 * optional `permissionAllow[]` payload; not needed for the common
 * banner-driven flow.
 *
 * @param {string} command User prompt text.
 * @param {object} options Legacy options blob from the WS frame.
 * @param {{send: (msg: object) => void}} writer Existing writer.
 * @param {string} provider Provider hint (kept for legacy frame branding).
 * @param {{onInputAccepted?: (input: {sessionKey: string, runId: string}) => void | Promise<void>, fromQueue?: boolean, getGateway?: () => Promise<object>}} hooks
 */
export async function runChatViaGateway(
    command,
    options = {},
    writer,
    provider = 'pilotdeck',
    hooks = {},
) {
    // HTTP handlers carry authenticated attribution in ALS; queued WebSocket
    // messages carry their own snapshot. Never mix a queued sender with the
    // request that happened to trigger dispatch, and only serialize wire fields.
    const sourceContext = options.requestContext ?? currentRequestContext();
    const requestContext = Object.fromEntries(
        ['userId', 'deviceId', 'clientVersion', 'parentRequestId']
            .filter(key => sourceContext[key] !== undefined)
            .map(key => [key, sourceContext[key]]),
    );
    const projectKey = options.projectPath || options.cwd || GENERAL_HOME;
    const isGeneralConversation = path.resolve(projectKey) === path.resolve(GENERAL_HOME);
    const channelKey = 'web';

    const incoming = options.sessionId || options.sessionKey;
    const sessionKey = isPilotDeckSessionKey(incoming) ? incoming : newSessionKey();
    const isNewSession = sessionKey !== incoming;

    const state = ensureSessionState(sessionKey, projectKey, channelKey);
    const staleRunId = state.active ? state.runId : undefined;
    const runId = resolveTurnRunId(options?.runId);

    if (isNewSession) {
        writer.send(
            createNormalizedMessage({
                provider,
                sessionId: sessionKey,
                kind: 'session_created',
                newSessionId: sessionKey,
                sessionKey,
                projectKey,
                runId,
            }),
        );
    }

    if (!staleRunId) {
        setLocalActiveRun(state, runId);
        setPendingGatewayRun(state, runId);
        state.hasVisibleFailureStatus = false;
    }

    const attachments = [
        ...(uiImagesToAttachments(options?.images) || []),
        ...(uiFilesToAttachments(options?.attachments) || []),
    ];
    const resolvedMode = resolvePermissionMode(options);
    const basePermissionMode = normalizePermissionMode(options?.basePermissionMode);
    const runMode = normalizeRunMode(options?.runMode) || (resolvedMode === 'plan' ? 'plan' : 'agent');
    console.log(`[pilotdeck-bridge] submitTurn runMode=${runMode} mode=${resolvedMode} (options.permissionMode=${options?.permissionMode}, options.mode=${options?.mode})`);

    let gw = null;
    let inputAccepted = false;
    let sawTurnCompleted = false;
    let sawGatewayError = false;
    let turnFinishReason = null;
    try {
        gw = await (hooks.getGateway ? hooks.getGateway() : ensureGateway());
        if (state.deleted || state.deleting) throw new Error('Project is being deleted.');

        if (staleRunId) {
            const message = 'This session already has an active turn. Queue the message or stop the current response first.';
            writer.send(createNormalizedMessage({
                provider,
                sessionId: sessionKey,
                kind: 'error',
                code: 'session_busy',
                terminal: false,
                content: message,
                userHint: message,
            }));
            return { sessionKey, runId, inputAccepted, sawTurnCompleted, sawGatewayError: true };
        }

        // Resolve preflight resources after announcing the session and inside
        // the terminal-error boundary, so a workspace failure cannot leave a
        // new conversation permanently waiting for input acceptance.
        // General always executes in its managed workspace, ignoring browser cwd.
        const workspaceCwd = isGeneralConversation
            ? await ensureGeneralWorkspaceDirectory(process.env)
            : options.workspaceCwd;

        // Stop may have completed while this submission was still in preflight.
        if (state.runId !== runId) {
            return { sessionKey, runId, inputAccepted, sawTurnCompleted, sawGatewayError };
        }
        const stream = gw.submitTurn({
            sessionKey,
            channelKey,
            projectKey,
            message: command ?? '',
            runMode,
            mode: resolvedMode,
            runId,
            ...(Array.isArray(options?.uploadedAttachments) ? { uploadedAttachments: options.uploadedAttachments } : {}),
            ...(Object.keys(requestContext).length > 0 ? { requestContext } : {}),
            ...(options?.modelOverride ? { modelOverride: options.modelOverride } : {}),
            ...(options?.modelSelection ? { modelSelection: options.modelSelection } : {}),
            ...(basePermissionMode ? { basePermissionMode } : {}),
            ...(attachments.length > 0 ? { attachments } : {}),
            ...(workspaceCwd ? { workspaceCwd } : {}),
            ...(Array.isArray(options?.syntheticMessages) ? { syntheticMessages: options.syntheticMessages } : {}),
        });

        for await (const event of stream) {
            if (event && event.type === 'input_accepted') {
                inputAccepted = true;
                writer.send({ type: 'session-input-accepted', sessionId: sessionKey, runId });
                // Queue acceptance already recorded this choice; execution must
                // never replace a newer accepted message's model preference.
                if (!hooks.fromQueue && options.modelSelection && !state.deleted && !state.deleting) {
                    recordAcceptedModelSelection(projectKey, sessionKey, options.modelSelection, runId);
                }
                if (state.pendingGatewayRunId === runId) {
                    setPendingGatewayRun(state, undefined);
                }
                try {
                    await hooks.onInputAccepted?.({ sessionKey, runId });
                } catch (error) {
                    console.error('[pilotdeck-bridge] input accepted callback failed:', error);
                }
            }
            if (isVisibleFailureAgentStatus(event)) {
                state.hasVisibleFailureStatus = true;
            }
            if (event && event.type === 'error') {
                sawGatewayError = true;
                console.error(
                    '[pilotdeck-bridge] gateway error event:',
                    JSON.stringify(
                        {
                            sessionKey,
                            projectKey,
                            runId,
                            code: event.code,
                            message: event.message,
                            recoverable: event.recoverable,
                        },
                        null,
                        2,
                    ),
                );
            }
            if (event && event.type === 'context_budget') {
                state.tokenBudget = {
                    used: event.used,
                    displayUsed: event.displayUsed,
                    budgetUsed: event.budgetUsed,
                    total: event.total,
                    effectiveTotal: event.effectiveTotal,
                    reservedOutputTokens: event.reservedOutputTokens,
                    ratio: event.ratio,
                    state: event.state,
                };
            }
            const compactTokenBudget = event && event.type === 'agent_status' && event.event === 'compact_completed'
                ? tokenBudgetFromCompact(state.tokenBudget, event.detail)
                : null;
            let eventForFrames = compactTokenBudget
                ? {
                    ...event,
                    detail: {
                        ...(event.detail || {}),
                        tokenBudget: compactTokenBudget,
                    },
                }
                : event;
            if (event?.type === 'steer_applied') eventForFrames = consumeQueuedSteer(state, eventForFrames);
            if (event?.type === 'steer_unapplied') {
                resetSteeringItemForRun(state, event.itemId, runId, writer);
            }
            if (compactTokenBudget) {
                state.tokenBudget = compactTokenBudget;
            }
            // Clear active flag as soon as we see turn_completed so that
            // a subsequent submitTurn from the user (who already sees the
            // input box) does NOT trigger the stale-abort path while we
            // wait for the async generator to fully close.
            if (event && event.type === 'turn_completed') {
                sawTurnCompleted = true;
                turnFinishReason = event.finishReason || null;
                clearActiveRunIfCurrent(state, runId);
            }
            const suppressDuplicateError = eventForFrames?.type === 'error' && state.hasVisibleFailureStatus;
            if (!suppressDuplicateError) {
                for (const frame of gatewayEventToFrames(eventForFrames, sessionKey, provider)) {
                    writer.send(frame);
                }
            }
        }

        if (!sawTurnCompleted && sawGatewayError) {
            turnFinishReason = 'gateway_error';
        } else if (!sawTurnCompleted) {
            turnFinishReason = 'gateway_stream_ended';
            const message = 'Gateway stream ended before turn_completed; no final assistant response was received.';
            const userHint = 'The model stream ended before PilotDeck received a final turn result. Please retry this message; if it repeats, check the gateway/model provider logs.';
            const statusEvent = createBridgeFailureStatusEvent({
                event: 'gateway_stream_ended_without_completion',
                message,
                userHint,
            });
            console.warn(`[pilotdeck-bridge] ${message}`, { sessionKey, projectKey, runId });
            await recordGatewayStatusMessage(gw, {
                sessionKey,
                turnId: runId,
                projectKey,
                event: statusEvent.event,
                text: message,
                detail: statusEvent.detail,
            });
            state.hasVisibleFailureStatus = true;
            sendBridgeStatusEvent(writer, statusEvent, sessionKey, provider, runId);
        }
    } catch (error) {
        turnFinishReason = 'gateway_bridge_error';
        const rawMessage = error instanceof Error ? error.message : String(error);
        const gatewayUnavailable = !gw || isGatewayUnavailableError(error);
        if (gatewayUnavailable && gw) {
            resetGatewayConnection(gw);
        }
        const message = gatewayUnavailable ? 'PilotDeck gateway is unavailable.' : rawMessage;
        const statusEvent = gatewayUnavailable
            ? createBridgeFailureStatusEvent({
                event: 'gateway_unavailable',
                message,
                userHint: 'Start or restart the PilotDeck gateway, then retry this message.',
                scope: 'preflight',
                detail: {
                    gatewayUrl: GATEWAY_URL,
                },
            })
            : createBridgeFailureStatusEvent({
                event: 'gateway_bridge_error',
                message,
                userHint: 'The Web bridge failed while streaming this turn. Retry this message; if it repeats, check the UI server and gateway logs.',
            });

        console.error(
            '[pilotdeck-bridge] runChatViaGateway threw:',
            error instanceof Error ? (error.stack || error.message) : error,
        );
        if (gw) {
            await recordGatewayStatusMessage(gw, {
                sessionKey,
                turnId: runId,
                projectKey,
                event: statusEvent.event,
                text: message,
                detail: statusEvent.detail,
            });
        }
        state.hasVisibleFailureStatus = true;
        sendBridgeStatusEvent(writer, statusEvent, sessionKey, provider, runId);
    } finally {
        if (state.pendingGatewayRunId === runId) {
            setPendingGatewayRun(state, undefined);
        }
        clearActiveRunIfCurrent(state, runId);
    }
    let releasedSteeringItem = false;
    for (const item of state.inputQueue) {
        if (
            item.status === 'steering'
            && (!item.steerTargetRunId || item.steerTargetRunId === runId)
        ) {
            item.status = 'queued';
            delete item.steerTargetRunId;
            releasedSteeringItem = true;
        }
    }
    if (releasedSteeringItem) mutateInputQueue(state, writer);
    if (state.inputQueue.length > 0) {
        const disposition = queuedInputDispositionAfterTurn(turnFinishReason, state.queuePaused);
        if (disposition === 'dispatch') {
            await dispatchNextQueuedInput(state, writer, provider);
        } else if (disposition === 'pause') {
            state.queuePaused = true;
            state.queuePauseReason = turnFinishReason.startsWith('aborted')
                ? 'user_stopped'
                : 'previous_turn_failed';
            mutateInputQueue(state, writer);
        }
    }
    return { sessionKey, runId, inputAccepted, sawTurnCompleted, sawGatewayError };
}

export function queuedInputDispositionAfterTurn(finishReason, queuePaused) {
    if (finishReason === 'completed') return queuePaused ? 'keep' : 'dispatch';
    if (finishReason) return 'pause';
    return 'keep';
}

export function queuedUserFrame(item, sessionKey, runId, provider) {
    return createNormalizedMessage({
        provider,
        sessionId: sessionKey,
        runId,
        kind: 'text',
        role: 'user',
        content: item.displayText,
        queueItemId: item.id,
        images: (item.options?.images || []).map((image) => image?.data).filter(Boolean),
        attachments: item.options?.displayAttachments ?? item.options?.attachments ?? [],
    });
}

function consumeQueuedSteer(state, event, writer) {
    const queuedItem = state.inputQueue.find(item => item.id === event.itemId);
    if (!queuedItem) return event;
    const options = hydrateQueuedInputOptions(queuedItem.options);
    state.inputQueue = state.inputQueue.filter(item => item.id !== event.itemId);
    mutateInputQueue(state, writer);
    return { ...event, displayText: queuedItem.displayText, images: options.images,
        attachments: options.displayAttachments ?? options.attachments };
}

async function dispatchNextQueuedInput(state, writer, provider = 'pilotdeck') {
    if (state.deleted || state.deleting || state.active || state.queuePaused || state.queueDispatching) return false;
    const item = state.inputQueue[0];
    if (!item) return false;
    if (item.status === 'delivery_uncertain') {
        state.queuePaused = true;
        state.queuePauseReason = 'restart_recovery';
        mutateInputQueue(state, writer);
        return false;
    }
    state.queueDispatching = true;
    item.status = 'dispatching';
    mutateInputQueue(state, writer);
    const runId = resolveTurnRunId(item.runId || item.id);
    const hydratedItem = { ...item, options: hydrateQueuedInputOptions(item.options) };
    let accepted = false;
    try {
        const result = await runChatViaGateway(
            hydratedItem.command,
            {
                ...(hydratedItem.options || {}),
                sessionId: state.sessionKey,
                sessionKey: state.sessionKey,
                runId,
            },
            writer,
            provider,
            {
                fromQueue: true,
                onInputAccepted: async () => {
                    accepted = true;
                    state.inputQueue = state.inputQueue.filter((entry) => entry.id !== item.id);
                    mutateInputQueue(state, writer);
                    writer.send(queuedUserFrame(hydratedItem, state.sessionKey, runId, provider));
                },
            },
        );
        if (!accepted && !result?.inputAccepted) {
            const current = state.inputQueue.find((entry) => entry.id === item.id);
            if (current) current.status = 'failed';
            state.queuePaused = true;
            state.queuePauseReason = 'previous_turn_failed';
            mutateInputQueue(state, writer);
        }
        return accepted || result?.inputAccepted === true;
    } finally {
        state.queueDispatching = false;
        if (!state.active && !state.queuePaused && state.inputQueue.length > 0) {
            void dispatchNextQueuedInput(state, writer, provider);
        }
    }
}

async function reconcileRecoveredQueueStateViaGateway(state, gateway, activeSnapshot, snapshotGuard) {
    if (!state?.inputQueue.some((item) => item.status === 'delivery_uncertain')) {
        return inputQueueSnapshot(state);
    }
    if (state.queueRecoveryPromise) return state.queueRecoveryPromise;

    const pending = (async () => {
        let messages = [];
        let historyComplete = false;
        try {
            try {
                const history = await gateway.readSessionMessages({
                    sessionKey: state.sessionKey,
                    projectKey: state.projectKey,
                });
                messages = Array.isArray(history?.messages) ? history.messages : [];
                historyComplete = history?.nextCursor === undefined || history?.nextCursor === null;
            } catch (error) {
                console.warn('[pilotdeck-bridge] failed to read history while reconciling queued inputs:', error?.message || error);
            }

            const previousItems = state.inputQueue;
            const snapshotIsCurrent = isActivitySnapshotGuardCurrent(state, activeSnapshot, snapshotGuard);
            const nextItems = reconcileRecoveredQueueItems(previousItems, {
                activeRunId: activeSnapshot?.active ? activeSnapshot.runId : undefined,
                activeEvents: Array.isArray(activeSnapshot?.events) ? activeSnapshot.events : [],
                messages,
                // Positive evidence from an old snapshot is still safe, but
                // absence is only conclusive while that snapshot remains the
                // newest view of an otherwise unchanged local run.
                complete: historyComplete && snapshotIsCurrent,
            });
            const itemsChanged = nextItems.length !== previousItems.length
                || nextItems.some((item, index) => (
                    item !== previousItems[index]
                    || item.status !== previousItems[index]?.status
                ));
            state.inputQueue = nextItems;
            if (itemsChanged) return mutateInputQueue(state);
        } catch (error) {
            console.warn('[pilotdeck-bridge] failed to reconcile recovered queued inputs:', error?.message || error);
        }
        return inputQueueSnapshot(state);
    })().finally(() => {
        if (state.queueRecoveryPromise === pending) state.queueRecoveryPromise = null;
    });
    state.queueRecoveryPromise = pending;
    return pending;
}

export async function getInputQueueStateViaGateway(sessionId, options = {}) {
    if (!isPilotDeckSessionKey(sessionId)) return null;
    const existing = sessionState.get(sessionId);
    const state = ensureSessionState(
        sessionId,
        resolveInputQueueProjectKey(existing, options),
        'web',
    );
    if (state.inputQueue.some((item) => item.status === 'delivery_uncertain')) {
        try {
            const gw = await ensureGateway();
            const snapshotGuard = beginActivitySnapshotRead(state);
            const activeSnapshot = await gw.getActiveTurnSnapshot({
                sessionKey: state.sessionKey,
                includeEvents: true,
            });
            await reconcileRecoveredQueueStateViaGateway(state, gw, activeSnapshot, snapshotGuard);
            syncLocalActiveRunFromSnapshot(state, activeSnapshot, snapshotGuard);
        } catch (error) {
            console.warn('[pilotdeck-bridge] failed to reconcile recovered queued inputs:', error?.message || error);
        }
    }
    return inputQueueSnapshot(state);
}

export function resolveInputQueueProjectKey(existing, options = {}, fallback = GENERAL_HOME) {
    return options.projectPath || options.cwd || existing?.projectKey || fallback;
}

export function scheduleQueuedDispatchAfterActivityCheck(
    state,
    writer,
    provider,
    {
        getGateway = ensureGateway,
        dispatch = dispatchNextQueuedInput,
    } = {},
) {
    if (!state || state.queueDispatchCheckPromise) return;

    let retryAfterNewerSnapshot = false;
    const pending = (async () => {
        try {
            const gw = await getGateway();
            const snapshotGuard = beginActivitySnapshotRead(state);
            const activeSnapshot = await gw.getActiveTurnSnapshot({
                sessionKey: state.sessionKey,
                includeEvents: false,
            });
            const syncResult = syncLocalActiveRunFromSnapshot(state, activeSnapshot, snapshotGuard);
            retryAfterNewerSnapshot = !syncResult.applied && syncResult.reason === 'stale_request';
            if (retryAfterNewerSnapshot) return;
            // A fresh connection may discover a turn owned by another client.
            // Only then is the provisional send actually waiting in a queue.
            if (state.active) {
                let changed = false;
                for (const item of state.inputQueue || []) {
                    if (item.status === 'submitting') {
                        item.status = 'queued';
                        changed = true;
                    }
                }
                if (changed) mutateInputQueue(state, writer);
            }
        } catch (error) {
            console.warn('[pilotdeck-bridge] failed to verify activity before queued dispatch:', error?.message || error);
        }

        // If the snapshot was rejected because a local run started or ended,
        // the local state is newer and authoritative for this decision.
        if (!state.active && !state.queuePaused) {
            void dispatch(state, writer, provider);
        }
    })().finally(() => {
        if (state.queueDispatchCheckPromise === pending) {
            state.queueDispatchCheckPromise = null;
        }
        if (retryAfterNewerSnapshot && !state.active && !state.queuePaused) {
            scheduleQueuedDispatchAfterActivityCheck(state, writer, provider, { getGateway, dispatch });
        }
    });
    state.queueDispatchCheckPromise = pending;
}

export async function enqueueInputViaGateway(sessionId, item, writer, provider = 'pilotdeck') {
    if (!isPilotDeckSessionKey(sessionId)) {
        return { ok: false, error: 'A concrete PilotDeck session is required.' };
    }
    const state = ensureSessionState(
        sessionId,
        item?.options?.projectPath || item?.options?.cwd || GENERAL_HOME,
        'web',
    );
    if (!item || typeof item.id !== 'string' || typeof item.command !== 'string') {
        return { ok: false, error: 'Invalid queued input.' };
    }
    if (state.acceptedInputIds.has(item.id) || state.inputQueue.some((entry) => entry.id === item.id)) {
        return { ok: true, state: inputQueueSnapshot(state) };
    }
    if (state.inputQueue.length >= 20) {
        return { ok: false, error: 'The message queue is full.' };
    }
    const submitting = !state.active && !state.queuePaused && !state.queueDispatching && state.inputQueue.length === 0;
    const previousSelection = state.lastAcceptedModelSelection;
    const previousRevision = state.queueRevision;
    state.acceptedInputIds.add(item.id);
    state.inputQueue.push({
        id: item.id,
        runId: item.runId,
        command: item.command,
        displayText: String(item.displayText || item.command).trim(),
        createdAt: item.createdAt || new Date().toISOString(),
        options: item.options || {},
        status: submitting ? 'submitting' : 'queued',
    });
    captureAcceptedModel(state, item.options?.modelSelection, item.id);
    state.queueRevision += 1;
    try { persistQueueState(state, true); }
    catch (error) {
        state.acceptedInputIds.delete(item.id);
        state.inputQueue = state.inputQueue.filter(entry => entry.id !== item.id);
        state.lastAcceptedModelSelection = previousSelection;
        state.queueRevision = previousRevision;
        return {ok: false, error: error?.message || 'Failed to persist queued input.'};
    }
    emitInputQueueState(state, writer);
    if (item.options?.modelSelection) writer?.send?.({
        type: 'model-selection-saved', sessionId, runId: item.runId || item.id,
        selection: item.options.modelSelection,
    });
    if (!state.active && !state.queuePaused) {
        // Acknowledge persistence immediately. Gateway startup/snapshot reads
        // can exceed the UI operation timeout, so verification and dispatch
        // must continue in the background after the enqueue result is sent.
        scheduleQueuedDispatchAfterActivityCheck(state, writer, provider);
    }
    return { ok: true, state: inputQueueSnapshot(state) };
}

export async function deleteQueuedInputViaGateway(sessionId, itemId, writer) {
    const state = sessionState.get(sessionId);
    if (!state) return { ok: false, error: 'Session queue was not found.' };
    const item = state.inputQueue.find((entry) => entry.id === itemId);
    if (!item) return { ok: false, error: 'Queued message was not found.' };
    if (item.status === 'dispatching') {
        return { ok: false, error: 'This message is already being sent.' };
    }

    if (item.status === 'steering') {
        const targetRunId = item.steerTargetRunId || state.runId;
        if (!targetRunId) {
            state.inputQueue = state.inputQueue.filter((entry) => entry.id !== itemId);
            return { ok: true, state: mutateInputQueue(state, writer) };
        }
        try {
            const gw = await ensureGateway();
            const currentBeforeCancel = state.inputQueue.find((entry) => entry.id === itemId);
            if (!currentBeforeCancel) return { ok: true, state: inputQueueSnapshot(state) };
            if (
                currentBeforeCancel.status !== 'steering'
                || currentBeforeCancel.steerTargetRunId !== targetRunId
            ) {
                if (currentBeforeCancel.status === 'dispatching') {
                    return { ok: false, error: 'This message is already being sent.' };
                }
                state.inputQueue = state.inputQueue.filter((entry) => entry.id !== itemId);
                return { ok: true, state: mutateInputQueue(state, writer) };
            }
            const result = await gw.cancelSteer({
                sessionKey: state.sessionKey,
                runId: targetRunId,
                itemId,
            });
            const currentAfterCancel = state.inputQueue.find((entry) => entry.id === itemId);
            if (!currentAfterCancel) return { ok: true, state: inputQueueSnapshot(state) };
            if (currentAfterCancel.status === 'dispatching') {
                return { ok: false, error: 'This message is already being sent.' };
            }
            if (
                currentAfterCancel.status === 'steering'
                && currentAfterCancel.steerTargetRunId !== targetRunId
            ) {
                return { ok: false, error: 'This message is now guiding a newer active turn.' };
            }
            if (!result?.cancelled && result?.reason === 'too_late') {
                return {
                    ok: false,
                    error: 'This guidance has already been added to the model context and can no longer be retracted.',
                    state: inputQueueSnapshot(state),
                };
            }
        } catch (error) {
            return { ok: false, error: error instanceof Error ? error.message : String(error) };
        }
    }

    state.inputQueue = state.inputQueue.filter((entry) => entry.id !== itemId);
    return { ok: true, state: mutateInputQueue(state, writer) };
}

export function moveQueuedInputToFrontViaGateway(sessionId, itemId, writer) {
    const state = sessionState.get(sessionId);
    if (!state) return { ok: false, error: 'Session queue was not found.' };
    const index = state.inputQueue.findIndex((item) => item.id === itemId && item.status !== 'dispatching');
    if (index < 0) return { ok: false, error: 'Queued message was not found.' };
    const [item] = state.inputQueue.splice(index, 1);
    state.inputQueue.unshift(item);
    return { ok: true, state: mutateInputQueue(state, writer) };
}

export function pauseInputQueueViaGateway(sessionId, writer, reason = 'user_stopped') {
    const state = sessionState.get(sessionId);
    if (!state || state.inputQueue.length === 0) return null;
    state.queuePaused = true;
    state.queuePauseReason = reason;
    for (const item of state.inputQueue) {
        if (item.status === 'submitting') item.status = 'queued';
    }
    return mutateInputQueue(state, writer);
}

export async function resumeInputQueueViaGateway(sessionId, writer, provider = 'pilotdeck') {
    const state = sessionState.get(sessionId);
    if (!state) return { ok: false, error: 'Session queue was not found.' };
    return resumeInputQueueState(state, writer, provider);
}

export function resumeInputQueueState(
    state,
    writer,
    provider = 'pilotdeck',
    { scheduleDispatch = scheduleQueuedDispatchAfterActivityCheck } = {},
) {
    for (const item of state.inputQueue) {
        if (item.status !== 'delivery_uncertain') continue;
        item.status = 'queued';
        delete item.deliveryKind;
        delete item.deliveryRunId;
    }
    state.queuePaused = false;
    state.queuePauseReason = undefined;
    const snapshot = mutateInputQueue(state, writer);
    if (!state.active) {
        // The bridge may have restarted while the gateway still owns an
        // active turn. Resume must verify the authoritative activity state
        // before dispatching just like a newly enqueued message does.
        scheduleDispatch(state, writer, provider);
    }
    return { ok: true, state: snapshot };
}

export function getQueuedInputSteerError(state, item) {
    if (state?.queuePaused) return 'The queue is paused; resume it before adjusting direction.';
    if (item?.status === 'queued') return null;
    if (item?.status === 'dispatching') return 'This message is already being sent.';
    if (item?.status === 'steering') return 'This message is already being added to the active turn.';
    if (item?.status === 'delivery_uncertain') return 'This message has an uncertain delivery state after restart.';
    return 'This message is no longer waiting in the queue.';
}

export async function steerQueuedInputViaGateway(sessionId, itemId, writer, provider = 'pilotdeck') {
    const state = sessionState.get(sessionId);
    const item = state?.inputQueue.find((entry) => entry.id === itemId);
    if (!state || !item) return { ok: false, error: 'Queued message was not found.' };
    const stateError = getQueuedInputSteerError(state, item);
    if (stateError) return { ok: false, error: stateError, state: inputQueueSnapshot(state) };
    if (!state.active || !state.runId) {
        return { ok: false, error: 'The active turn has already ended; the message remains queued.' };
    }
    const targetRunId = state.runId;
    item.status = 'steering';
    item.steerTargetRunId = targetRunId;
    mutateInputQueue(state, writer);
    try {
        const gw = await ensureGateway();
        const currentBeforeSteer = state.inputQueue.find((entry) => entry.id === itemId);
        if (
            !currentBeforeSteer
            || currentBeforeSteer.status !== 'steering'
            || currentBeforeSteer.steerTargetRunId !== targetRunId
        ) {
            return { ok: true, state: inputQueueSnapshot(state) };
        }
        const hydratedOptions = hydrateQueuedInputOptions(item.options);
        const attachments = [
            ...(uiImagesToAttachments(hydratedOptions.images) || []),
            ...(uiFilesToAttachments(hydratedOptions.attachments) || []),
        ];
        const result = await gw.steerTurn({
            sessionKey: state.sessionKey,
            runId: targetRunId,
            itemId: item.id,
            message: item.command,
            projectKey: state.projectKey,
            ...(attachments.length > 0 ? { attachments } : {}),
            ...(Array.isArray(hydratedOptions.uploadedAttachments)
                ? { uploadedAttachments: hydratedOptions.uploadedAttachments }
                : {}),
        });
        if (!result?.accepted) {
            if (result?.reason === 'cancelled') {
                return { ok: true, state: inputQueueSnapshot(state) };
            }
            resetSteeringItemForRun(state, itemId, targetRunId, writer);
            return { ok: false, error: 'The active turn ended before this message could be added.' };
        }
        return { ok: true, state: inputQueueSnapshot(state) };
    } catch (error) {
        resetSteeringItemForRun(state, itemId, targetRunId, writer);
        return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
}

export function resetSteeringItemForRun(state, itemId, targetRunId, writer) {
    const current = state?.inputQueue.find((entry) => entry.id === itemId);
    if (
        !current
        || current.status !== 'steering'
        || current.steerTargetRunId !== targetRunId
    ) return false;
    current.status = 'queued';
    delete current.steerTargetRunId;
    mutateInputQueue(state, writer);
    return true;
}

export function resolveTurnRunId(value) {
    const requestedRunId = typeof value === 'string' ? value.trim() : '';
    return requestedRunId || randomUUID();
}

async function recordGatewayStatusMessage(gateway, { sessionKey, turnId, projectKey, event, text, detail }) {
    if (!gateway?.recordAgentStatusMessage) return;
    try {
        await gateway.recordAgentStatusMessage({
            sessionKey,
            turnId,
            projectKey,
            status: {
                event,
                kind: 'error',
                text,
                detail,
            },
        });
    } catch (error) {
        console.warn('[pilotdeck-bridge] failed to record gateway status message:', error?.message || error);
    }
}

export async function abortViaGateway(sessionId, requestedRunId, writer) {
    const sessionKey = isPilotDeckSessionKey(sessionId) ? sessionId : null;
    if (!sessionKey) return { status: 'failed', runId: requestedRunId };
    const state = sessionState.get(sessionKey);
    const runId = requestedRunId || state?.runId;
    // A late Stop must not pause a newer turn's queue, even while connecting.
    if (state?.runId && state.runId !== runId) return { status: 'stale', runId };
    pauseInputQueueViaGateway(sessionKey, writer, 'user_stopped');
    try {
        const gw = await ensureGateway();
        await gw.abortTurn({ sessionKey, runId });
        clearActiveRunIfCurrent(state, runId);
        return { status: 'completed', runId };
    } catch (error) {
        if (error?.code === 'STOP_PENDING') return { status: 'pending', runId };
        console.warn('[pilotdeck-bridge] abortTurn failed:', error);
        return { status: 'failed', runId };
    }
}

/**
 * Stop the active run (if any), remove the latest transcript turn, and evict
 * the cached gateway session. The caller can then submit the edited prompt to
 * the same session key without racing the old transcript writer.
 */
export async function replaceLastTurnViaGateway(sessionId, expectedTurnId, options = {}) {
    const gw = await ensureGateway();
    const sessionKey = isPilotDeckSessionKey(sessionId) ? sessionId : null;
    if (!sessionKey) throw new Error('A normal PilotDeck session is required to edit a message.');

    const projectKey = options.projectPath || options.cwd || GENERAL_HOME;
    const result = await gw.replaceLastTurn({
        sessionKey,
        projectKey,
        expectedTurnId,
        replacementTurnId: options.runId,
    });
    const state = sessionState.get(sessionKey);
    if (state) {
        setLocalActiveRun(state, undefined);
        state.hasVisibleFailureStatus = false;
    }
    return result;
}

export async function finalizeLastTurnReplacementViaGateway(
    sessionId,
    transactionId,
    action,
    options = {},
) {
    const gw = await ensureGateway();
    const sessionKey = isPilotDeckSessionKey(sessionId) ? sessionId : null;
    if (!sessionKey) throw new Error('A normal PilotDeck session is required to finalize a message edit.');

    const projectKey = options.projectPath || options.cwd || GENERAL_HOME;
    const result = await gw.finalizeLastTurnReplacement({
        sessionKey,
        projectKey,
        transactionId,
        action,
    });
    if (action === 'rollback') {
        const state = sessionState.get(sessionKey);
        if (state) {
            setLocalActiveRun(state, undefined);
            state.hasVisibleFailureStatus = false;
        }
    }
    return result;
}

export async function decidePermissionViaGateway(requestId, decision, options = {}) {
    const gw = await ensureGateway();
    // PermissionBus is keyed by sessionKey + requestId. We don't know
    // which session owns the request, so try each known session.
    for (const state of sessionState.values()) {
        try {
            const result = await gw.permissionDecide({
                sessionKey: state.sessionKey,
                requestId,
                decision: decision === 'allow' || decision === true ? 'allow' : 'deny',
                remember: options.remember,
                reason: options.reason,
            });
            if (result?.delivered) return true;
        } catch (error) {
            console.warn('[pilotdeck-bridge] permissionDecide failed:', error);
        }
    }
    return false;
}

export async function grantSessionPermissionViaGateway(sessionId, entry) {
    if (!isPilotDeckSessionKey(sessionId) || typeof entry !== 'string' || !entry.trim()) {
        return { granted: false };
    }
    try {
        const gw = await ensureGateway();
        return await gw.grantSessionPermission({
            sessionKey: sessionId,
            entry,
        });
    } catch (error) {
        console.warn('[pilotdeck-bridge] grantSessionPermission failed:', error);
        return { granted: false };
    }
}

export function isSessionActiveViaGateway(sessionId) {
    if (!isPilotDeckSessionKey(sessionId)) return false;
    return Boolean(sessionState.get(sessionId)?.active);
}

export function getFallbackSessionActivity(localState) {
    return {
        isProcessing: null,
        activeRunId: localState?.active === true && typeof localState?.runId === 'string'
            ? localState.runId
            : null,
        activeTurnMessages: [],
    };
}

export async function getSessionActivityViaGateway(
    sessionId,
    provider = 'pilotdeck',
    includeActiveTurnMessages = true,
    writer,
) {
    if (!isPilotDeckSessionKey(sessionId)) {
        return { isProcessing: false, activeRunId: null, activeTurnMessages: [] };
    }

    const localState = sessionState.get(sessionId);
    let gw = null;
    try {
        gw = await ensureGateway();
        if (typeof gw.getActiveTurnSnapshot !== 'function') {
            return getFallbackSessionActivity(localState);
        }
        const snapshotGuard = localState ? beginActivitySnapshotRead(localState) : undefined;
        const snapshot = await gw.getActiveTurnSnapshot({ sessionKey: sessionId, includeEvents: includeActiveTurnMessages });
        if (!snapshot || typeof snapshot.active !== 'boolean') {
            return getFallbackSessionActivity(localState);
        }
        if (localState?.inputQueue.some((item) => item.status === 'delivery_uncertain')) {
            await reconcileRecoveredQueueStateViaGateway(localState, gw, snapshot, snapshotGuard);
        }
        const syncResult = localState
            ? syncLocalActiveRunFromSnapshot(localState, snapshot, snapshotGuard)
            : { applied: true, changed: false };
        if (!syncResult.applied) {
            if (syncResult.reason === 'local_state_changed' && localState) {
                return {
                    isProcessing: localState.active === true,
                    activeRunId: localState.active === true && typeof localState.runId === 'string'
                        ? localState.runId
                        : null,
                    activeTurnMessages: [],
                };
            }
            return getFallbackSessionActivity(localState);
        }
        if (
            localState
            && !localState.active
            && !localState.queuePaused
            && localState.inputQueue.length > 0
            && writer?.send
        ) {
            void dispatchNextQueuedInput(localState, writer, provider);
            if (localState.active && localState.runId) {
                return {
                    isProcessing: true,
                    activeRunId: localState.runId,
                    activeTurnMessages: [],
                };
            }
        }
        return {
            isProcessing: snapshot.active,
            activeRunId: snapshot.active && typeof snapshot.runId === 'string'
                ? snapshot.runId
                : null,
            activeTurnMessages: includeActiveTurnMessages && snapshot.active && Array.isArray(snapshot.events)
                ? snapshot.events.flatMap((event) => gatewayEventToFrames(event, sessionId, provider) || [])
                : [],
        };
    } catch (error) {
        console.warn('[pilotdeck-bridge] failed to read active turn snapshot:', error?.message || error);
        if (gw && isGatewayUnavailableError(error)) {
            resetGatewayConnection(gw);
        }
        return getFallbackSessionActivity(localState);
    }
}

export function getActiveSessionIdsViaGateway() {
    return [...sessionState.values()]
        .filter((state) => state.active)
        .map((state) => state.sessionKey);
}

export const { getRouterDashboardData, getRouterSessionStats, getRouterStatsSummary } =
    createRouterDashboard({ pilotHome: GENERAL_HOME, repoRoot: REPO_ROOT });

export function isTerminalAlwaysOnTurnEvent(event) {
    return event?.type === 'turn_completed'
        || (event?.type === 'error' && isTerminalParentError(event.code));
}

/**
 * Creates the notification callback used by the UI server for Always-On
 * runs. Kept separate so terminal notification handling can be tested
 * without opening a Gateway socket.
 *
 * @param {(sessionId: string, frame: object) => void} forwardFrame
 */
export function createAlwaysOnTurnEventForwarder(forwardFrame) {
    const knownSessions = new Set();

    return (name, payload) => {
        if (name !== 'always-on:turn-event') return;
        const { sessionKey, channelKey } = payload ?? {};
        let event = payload?.event;
        if (!sessionKey || !event) return;

        const provider = 'pilotdeck';
        const aoState = ensureSessionState(sessionKey, event.detail?.projectKey || '', channelKey || 'web');
        const writer = { send: frame => forwardFrame(sessionKey, frame) };
        if (sessionKey.startsWith('cron:')) {
            if (event.type === 'agent_status' && event.event === 'cron_settled') {
                if (aoState.active && aoState.runId !== event.runId) return;
                clearActiveRunIfCurrent(aoState, event.runId);
                for (const item of aoState.inputQueue) {
                    if (item.status === 'steering' && item.steerTargetRunId === event.runId) {
                        item.status = 'queued'; delete item.steerTargetRunId;
                    }
                }
                const disposition = queuedInputDispositionAfterTurn(event.detail?.finishReason, aoState.queuePaused);
                if (disposition === 'pause' && aoState.inputQueue.length) {
                    aoState.queuePaused = true; aoState.queuePauseReason = 'previous_turn_failed';
                }
                mutateInputQueue(aoState, writer);
                if (disposition === 'dispatch') scheduleQueuedDispatchAfterActivityCheck(aoState, writer, provider);
                return;
            }
            if (event.type === 'input_accepted' || event.type === 'agent_status' && event.event === 'cron_input') {
                setLocalActiveRun(aoState, event.runId);
            }
            if (event.type === 'steer_applied') {
                event = consumeQueuedSteer(aoState, event, writer);
            }
            if (event.type === 'steer_unapplied') resetSteeringItemForRun(aoState, event.itemId, event.runId, writer);
        }

        if (!knownSessions.has(sessionKey)) {
            knownSessions.add(sessionKey);
            const createdFrame = createNormalizedMessage({
                provider,
                sessionId: sessionKey,
                kind: 'session_created',
                newSessionId: sessionKey,
                sessionKey,
                channelKey,
            });
            forwardFrame(sessionKey, createdFrame);
        }

        if (event.type === 'context_budget') {
            const aoState = ensureSessionState(sessionKey, '', channelKey || 'web');
            aoState.tokenBudget = {
                used: event.used,
                displayUsed: event.displayUsed,
                budgetUsed: event.budgetUsed,
                total: event.total,
                effectiveTotal: event.effectiveTotal,
                reservedOutputTokens: event.reservedOutputTokens,
                ratio: event.ratio,
                state: event.state,
            };
        }
        const compactTokenBudget = event.type === 'agent_status' && event.event === 'compact_completed'
            ? tokenBudgetFromCompact(aoState.tokenBudget, event.detail)
            : null;
        const eventForFrames = compactTokenBudget
            ? {
                ...event,
                detail: {
                    ...(event.detail || {}),
                    tokenBudget: compactTokenBudget,
                },
            }
            : event;
        if (compactTokenBudget) {
            aoState.tokenBudget = compactTokenBudget;
        }
        for (const frame of gatewayEventToFrames(eventForFrames, sessionKey, provider)) {
            forwardFrame(sessionKey, frame);
        }

        if (isTerminalAlwaysOnTurnEvent(event)) {
            knownSessions.delete(sessionKey);
        }
    };
}

/**
 * Register a notification handler that forwards Always-On turn events as
 * NormalizedMessage frames. The UI server can provide a session-scoped
 * delivery callback so an event is sent only to tabs watching that session.
 *
 * Called once from `index.js` after the WebSocket server is ready, passing
 * the shared `connectedClients` set.
 *
 * @param {Set<import('ws').WebSocket>} clients
 * @param {(sessionId: string, frame: object) => void} [forwardToSessionWatchers]
 */
export function registerAlwaysOnNotificationForwarding(clients, forwardToSessionWatchers) {
    const forwardFrame = (sessionId, frame) => {
        if (typeof forwardToSessionWatchers === 'function') {
            forwardToSessionWatchers(sessionId, frame);
            return;
        }

        // Compatibility fallback for embedders that have not supplied a
        // watcher registry yet. The main UI server always uses the scoped path.
        const msg = JSON.stringify(frame);
        for (const client of clients) {
            if (client.readyState === 1) client.send(msg);
        }
    };
    const onNotification = createAlwaysOnTurnEventForwarder(forwardFrame);
    gatewayNotificationHandlers.add(onNotification);

    const gateway = gatewayConnections.current();
    if (gateway) {
        gateway.onNotification(onNotification);
    }
    ensureGateway().catch((err) => {
        console.warn('[pilotdeck-bridge] failed to register always-on notification forwarding:', err?.message || err);
    });
}

export async function elicitationRespondViaGateway(requestId, answer) {
    const gw = await ensureGateway();
    for (const state of sessionState.values()) {
        try {
            const result = await gw.respondElicitation({
                sessionKey: state.sessionKey,
                requestId,
                answer,
            });
            if (result?.delivered) return true;
        } catch (error) {
            console.warn('[pilotdeck-bridge] respondElicitation failed:', error);
        }
    }
    return false;
}

/** Task lifecycle changes use the existing Gateway connection and browser socket. */
export function registerCronNotificationForwarding(onChange) {
    const handler = (name, payload) => { if (name === 'cron:task-changed') onChange(payload); };
    gatewayNotificationHandlers.add(handler);
    const gateway = gatewayConnections.current();
    if (gateway) gateway.onNotification(handler);
    ensureGateway().catch(error => console.warn('[cron] notification connection unavailable:', error.message));
}

export function registerCronReminderForwarding(onChange) {
    const handler = (name, payload) => { if (name === 'cron:reminder-changed') onChange(payload); };
    gatewayNotificationHandlers.add(handler);
    const gateway = gatewayConnections.current();
    if (gateway) gateway.onNotification(handler);
    ensureGateway().catch(error => console.warn('[cron] reminder connection unavailable:', error.message));
}
