import { logUiServerCatch } from "./utils/catchLog.js";
import {createWebChatRequestOwner} from './services/webChatRequestOwner.js';
import {createWebGatewayTransportOwner} from './services/webGatewayTransportOwner.js';

const gatewayChatOperations = createWebChatRequestOwner();
const gatewayTransports = createWebGatewayTransportOwner();
const activeReplayStates = new Set();
const activeGatewayTurns = new Set();
let gatewayChatDisposal;

export function disposeGatewayChatOperations({beforeTransportClose = Promise.resolve()} = {}) {
    if (gatewayChatDisposal) return gatewayChatDisposal;
    const draining = gatewayChatOperations.disposeAsync();
    for (const state of activeReplayStates) clearActiveTurnReplayPolling(state);
    const cancellations = [...activeGatewayTurns]
        .filter(turn => !turn.completed && typeof turn.gateway.abortTurn === 'function')
        .map(async turn => turn.gateway.abortTurn({
            sessionKey: turn.sessionKey, runId: turn.runId, reason: 'web_shutdown',
        }));
    gatewayChatDisposal = Promise.allSettled([draining, beforeTransportClose, gatewayConnections.stopReconnecting(), ...cancellations])
        .then(async results => {
            const closed = await Promise.allSettled([gatewayTransports.disposeAsync()]);
            results.push(...closed);
            const failures = results.filter(result => result.status === 'rejected').map(result => result.reason);
            if (failures.length) throw new AggregateError(failures, 'Web Gateway cancellation or drain is unconfirmed');
        });
    return gatewayChatDisposal;
}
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
import { createSopInteractionBindingStore } from './sop-interaction-binding.mjs';
import { ensureGeneralWorkspaceDirectory } from './utils/generalWorkspace.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const GENERAL_HOME = resolvePilotHome(process.env);
const sopInteractionBindings = createSopInteractionBindingStore(sessionKey =>
    path.join(GENERAL_HOME, 'sop', 'interaction-bindings', `${sanitizeSessionIdForPath(sessionKey)}.json`));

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
const ACTIVE_TURN_REPLAY_POLL_INTERVAL_MS =
    Number.parseInt(process.env.PILOTDECK_ACTIVE_TURN_REPLAY_POLL_MS ?? '', 10) || 750;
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

function projectAssistantAttachment(attachment) {
    if (!attachment || typeof attachment !== 'object') {
        return { content: 'Attachment unavailable: Gateway supplied no attachment details.', attachmentStatus: 'unavailable' };
    }
    const name = attachment.name || attachment.path?.split(/[\\/]/).pop() || attachment.type || 'attachment';
    const projected = {
        ...attachment,
        ...(attachment.metadata ? { metadata: { ...attachment.metadata } } : {}),
    };
    if (attachment.type === 'text' && typeof attachment.content === 'string' && attachment.content) {
        return { attachment: projected, attachmentStatus: 'inline-text', content: `Attachment: ${name}\n\n${attachment.content}` };
    }
    const hasReference = Boolean(attachment.path || attachment.content);
    return {
        attachment: projected,
        attachmentStatus: hasReference ? 'reference-only' : 'unavailable',
        content: `Attachment: ${name}\n\nPreview unavailable in this Web view.${attachment.path ? `\nSource path: ${attachment.path}` : ''}`,
    };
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
        && (event.kind === 'error' || visibleFailureAgentStatusEvents.has(event.event) || isVisibleFailureStatusDetail(event.detail))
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
// The bridge, not the browser, owns the Gateway WebSocket in the current Web
// deployment. Keep the retired binding only long enough to prove ownership on
// the replacement connection; the Gateway remains the pending-request owner.
let disconnectedInteractionBinding = null;
let reconnectingInteractionsPromise = null;
/** @type {Set<(name: string, payload: unknown) => void>} */
const gatewayNotificationHandlers = new Set();

async function readGatewayToken() {
    try {
        const raw = await fsPromises.readFile(GATEWAY_TOKEN_PATH, 'utf8');
        const trimmed = raw.trim();
        return trimmed || null;
    } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/pilotdeck-bridge.js:209", __pilotdeckCaught);
        return null;
    }
}

async function connectWithRetry() {
    const deadline = Date.now() + GATEWAY_CONNECT_TIMEOUT_MS;
    let lastError;
    while (Date.now() < deadline) {
        if (gatewayChatOperations.isDisposed) throw new Error('Web Gateway connection recovery is shutting down.');
        const token = await readGatewayToken();
        if (gatewayChatOperations.isDisposed) throw new Error('Web Gateway connection recovery is shutting down.');
        if (token) {
            try {
                const gateway = await gatewayTransports.connect({
                    url: GATEWAY_URL,
                    token,
                    clientName: 'web',
                });
                console.log(
                    `[pilotdeck-bridge] connected → ${GATEWAY_URL}`,
                );
                return gateway;
            } catch (error) {
      logUiServerCatch("ui.ui/server/pilotdeck-bridge.js:230", error);
                lastError = error;
            }
        }
        if (gatewayChatOperations.isDisposed) throw new Error('Web Gateway connection recovery is shutting down.');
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
    shouldReconnect: () => !gatewayChatOperations.isDisposed && gatewayNotificationHandlers.size > 0,
    onConnected(gateway) {
        for (const handler of gatewayNotificationHandlers) {
            gateway.onNotification(handler);
        }
        void reconnectActiveInteractionsAfterGatewayReconnect(gateway).catch((error) => {
            console.warn('[pilotdeck-bridge] failed to restore Gateway interactions:', error?.message || error);
        });
    },
    onInvalidated(gateway) {
        const binding = interactionBindingFromGateway(gateway);
        if (binding) disconnectedInteractionBinding = binding;
    },
    onDisconnected(error, gateway) {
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

function interactionBindingFromGateway(gateway) {
    const binding = gateway?.interactionBinding;
    if (
        !binding
        || typeof binding.connectionId !== 'string'
        || !binding.connectionId
        || !Number.isSafeInteger(binding.generation)
        || binding.generation < 0
    ) {
        return null;
    }
    return Object.freeze({
        connectionId: binding.connectionId,
        generation: binding.generation,
    });
}

/**
 * Convert a Gateway-owned replay DTO into the existing UI event shape. This
 * is intentionally a view conversion: it cannot register, settle, or audit a
 * request, and it never carries the original AbortSignal.
 */
export function interactionReplayRequestToGatewayEvent(request) {
    if (!request || typeof request.requestId !== 'string' || !request.requestId) return null;
    const payload = request.payload && typeof request.payload === 'object' ? request.payload : {};
    const toolCallId = typeof request.toolCallId === 'string'
        ? request.toolCallId
        : typeof payload.toolCallId === 'string'
            ? payload.toolCallId
            : undefined;
    const toolName = typeof request.toolName === 'string'
        ? request.toolName
        : typeof payload.toolName === 'string'
            ? payload.toolName
            : undefined;
    if (request.kind === 'permission') {
        return {
            type: 'permission_request',
            requestId: request.requestId,
            ...(toolName ? { toolName } : {}),
            ...(toolCallId ? { toolCallId } : {}),
            payload: payload.payload ?? payload,
        };
    }
    if (request.kind === 'question') {
        return {
            type: 'elicitation_request',
            requestId: request.requestId,
            ...(toolName ? { toolName } : {}),
            ...(toolCallId ? { toolCallId } : {}),
            ...(payload.previewFormat !== undefined ? { previewFormat: payload.previewFormat } : {}),
            questions: Array.isArray(payload.questions) ? payload.questions : [],
            ...(payload.metadata !== undefined ? { metadata: payload.metadata } : {}),
        };
    }
    return null;
}

function clearActiveTurnReplayPolling(state) {
    if (!state) return;
    activeReplayStates.delete(state);
    state.activeTurnReplayGeneration = (state.activeTurnReplayGeneration ?? 0) + 1;
    if (state.activeTurnReplayPollTimer) clearTimeout(state.activeTurnReplayPollTimer);
    state.activeTurnReplayPollTimer = null;
    state.activeTurnReplayPollPromise = null;
    state.activeTurnReplayGateway = null;
}

function emitReplayFrames(
    writer,
    events,
    sessionKey,
    provider,
    runId,
    startIndex,
    replayedRequestIds = new Set(),
    suppressSnapshotInteractions = false,
) {
    if (!writer?.send) return;
    for (let index = 0; index < events.length; index += 1) {
        const event = events[index];
        // Generic waits come from listUserDialogs; suggestions are live-only.
        // Historical snapshots cannot reopen waits or restore stale guidance.
        if (event?.type === 'user_dialog_request' || event?.type === 'user_dialog_cancelled'
            || event?.type === 'prompt_suggestion') continue;
        const isInteractionRequest = event?.type === 'permission_request' || event?.type === 'elicitation_request';
        if (isInteractionRequest && (suppressSnapshotInteractions || replayedRequestIds.has(event.requestId))) {
            continue;
        }
        const frames = gatewayEventToFrames(event, sessionKey, provider);
        for (let frameIndex = 0; frameIndex < frames.length; frameIndex += 1) {
            writer.send({
                ...frames[frameIndex],
                id: `gateway_replay:${sessionKey}:${runId || 'unknown'}:${startIndex + index}:${frameIndex}`,
            });
        }
    }
}

function createIncompleteReplayFrame(sessionId, runId, provider) {
    return createNormalizedMessage({
        id: `gateway_replay_gap:${sessionId}:${runId || 'unknown'}`,
        sessionId,
        provider,
        ...(runId ? { runId } : {}),
        kind: 'error',
        terminal: false,
        recoverable: true,
        code: 'gateway_replay_incomplete',
        replayIncomplete: true,
        content: 'Live replay is incomplete because its original event prefix is unavailable. Partial replay has been withheld.',
        userHint: 'Refresh the saved conversation after this turn finishes. The current run has not been stopped.',
    });
}

function applyActiveTurnSnapshotReplay(
    state,
    snapshot,
    writer,
    provider,
    replayedRequestIds,
    options = {},
) {
    if (!state || !snapshot || (snapshot.active !== true && snapshot.terminal !== true)) return false;
    const runId = typeof snapshot.runId === 'string' ? snapshot.runId : undefined;
    const events = Array.isArray(snapshot.events) ? snapshot.events : [];
    const sameRun = state.activeTurnReplayRunId === runId;
    const previousCount = sameRun && Number.isSafeInteger(state.activeTurnReplayEventCount)
        ? state.activeTurnReplayEventCount
        : 0;
    const lostPrefix = snapshot.truncated === true || (sameRun && previousCount > events.length);
    const unresolvedGap = state.activeTurnReplayIncomplete === true && state.activeTurnReplayGapRunId === runId;
    if (lostPrefix || unresolvedGap) {
        if (!unresolvedGap && writer?.send) {
            writer.send(createIncompleteReplayFrame(state.sessionKey, runId, provider));
        }
        state.activeTurnReplayIncomplete = true;
        state.activeTurnReplayGapRunId = runId;
        state.activeTurnReplayRunId = runId;
        state.activeTurnReplayEventCount = events.length;
        state.activeTurnReplayTruncated = snapshot.truncated === true;
        if (runId && snapshot.active === true) setLocalActiveRun(state, runId);
        return false;
    }
    state.activeTurnReplayIncomplete = false;
    state.activeTurnReplayGapRunId = undefined;
    const start = previousCount;
    emitReplayFrames(
        writer,
        events.slice(start),
        state.sessionKey,
        provider,
        runId,
        start,
        replayedRequestIds,
        options.suppressSnapshotInteractions === true,
    );
    state.activeTurnReplayRunId = runId;
    state.activeTurnReplayEventCount = events.length;
    state.activeTurnReplayTruncated = snapshot.truncated === true;
    if (runId && snapshot.active === true) setLocalActiveRun(state, runId);
    return true;
}

function scheduleActiveTurnReplayPolling(state, gateway, writer, provider) {
    if (gatewayChatOperations.isDisposed || !state || !gateway?.getActiveTurnSnapshot || !writer?.send) return;
    if (state.activeTurnReplayGateway === gateway && state.activeTurnReplayPollTimer) return;
    clearActiveTurnReplayPolling(state);
    activeReplayStates.add(state);
    state.activeTurnReplayGateway = gateway;
    const generation = state.activeTurnReplayGeneration;

    const poll = async () => {
        if (state.activeTurnReplayGateway !== gateway || state.activeTurnReplayGeneration !== generation) return;
        const release = gatewayChatOperations.admit();
        if (!release) return;
        try {
            const snapshot = await gateway.getActiveTurnSnapshot({
                sessionKey: state.sessionKey,
                includeEvents: true,
            });
            if (state.activeTurnReplayGateway !== gateway || state.activeTurnReplayGeneration !== generation) return;
            if (!snapshot?.active) {
                if (snapshot?.terminal === true) {
                    applyActiveTurnSnapshotReplay(
                        state,
                        snapshot,
                        writer,
                        provider,
                        state.activeTurnReplayRequestIds ?? new Set(),
                    );
                }
                state.awaitingGatewayReconnect = false;
                clearActiveRunIfCurrent(state, state.runId);
                clearActiveTurnReplayPolling(state);
                return;
            }
            applyActiveTurnSnapshotReplay(
                state,
                snapshot,
                writer,
                provider,
                state.activeTurnReplayRequestIds ?? new Set(),
            );
        } catch (error) { logUiServerCatch("ui/server/pilotdeck-bridge.js:442", error);
            if (state.activeTurnReplayGateway !== gateway || state.activeTurnReplayGeneration !== generation) return;
            if (isGatewayUnavailableError(error)) {
                resetGatewayConnection(gateway);
                return;
            }
            console.warn('[pilotdeck-bridge] failed to replay active turn:', error?.message || error);
        } finally {
            release();
        }
        if (state.activeTurnReplayGateway !== gateway || state.activeTurnReplayGeneration !== generation) return;
        const timer = setTimeout(() => {
            state.activeTurnReplayPollTimer = null;
            void poll();
        }, ACTIVE_TURN_REPLAY_POLL_INTERVAL_MS);
        timer.unref?.();
        state.activeTurnReplayPollTimer = timer;
    };

    void poll();
}

/**
 * Reattach the bridge's existing UI view to one Gateway-owned interaction.
 * The caller supplies the exact retired binding; without it this function
 * refuses to replay, which preserves stale-answer rejection.
 */
export async function reconnectBridgeInteraction({
    gateway,
    state,
    previousBinding,
    writer,
    provider = 'pilotdeck',
    schedulePolling = true,
}) {
    const release = gatewayChatOperations.admit();
    if (!release) return {outcome: 'skipped', requests: []};
    try {
        return await reconnectBridgeInteractionOperation({gateway, state, previousBinding, writer, provider, schedulePolling});
    } finally {release();}
}

async function reconnectBridgeInteractionOperation({
    gateway,
    state,
    previousBinding,
    writer,
    provider = 'pilotdeck',
    schedulePolling = true,
}) {
    if (!gateway?.reconnectInteraction || !state?.sessionKey || !previousBinding) {
        return { outcome: 'skipped', requests: [] };
    }
    const reconnectOperation = claimInteractionReconnectOperation(state, gateway, previousBinding);
    const replay = await gateway.reconnectInteraction({
        sessionKey: state.sessionKey,
        previousBinding,
    });
    if (!isCurrentInteractionReconnectOperation(state, reconnectOperation)) {
        return { outcome: 'skipped', requests: [] };
    }
    if (gatewayChatOperations.isDisposed) return {outcome: 'skipped', requests: []};
    if (replay?.outcome === 'stale_binding') {
        state.awaitingGatewayReconnect = false;
        clearActiveRunIfCurrent(state, state.runId);
        clearActiveTurnReplayPolling(state);
        return replay;
    }

    const replayedRequestIds = new Set();
    for (const request of Array.isArray(replay?.requests) ? replay.requests : []) {
        const event = interactionReplayRequestToGatewayEvent(request);
        if (!event) continue;
        replayedRequestIds.add(event.requestId);
        const frames = gatewayEventToFrames(event, state.sessionKey, provider);
        for (let frameIndex = 0; frameIndex < frames.length; frameIndex += 1) {
            writer?.send?.({
                ...frames[frameIndex],
                id: `interaction_replay:${state.sessionKey}:${event.requestId}:${frameIndex}`,
            });
        }
    }
    state.activeTurnReplayRequestIds = replayedRequestIds;
    state.activeTurnReplayRunId = undefined;
    state.activeTurnReplayEventCount = undefined;

    if (gateway.getActiveTurnSnapshot) {
        const snapshot = await gateway.getActiveTurnSnapshot({
            sessionKey: state.sessionKey,
            includeEvents: true,
        });
        if (!isCurrentInteractionReconnectOperation(state, reconnectOperation)) {
            return { outcome: 'skipped', requests: [] };
        }
        if (gatewayChatOperations.isDisposed) return {outcome: 'skipped', requests: []};
        if (snapshot?.active) {
            state.awaitingGatewayReconnect = false;
            applyActiveTurnSnapshotReplay(state, snapshot, writer, provider, replayedRequestIds, {
                suppressSnapshotInteractions: true,
            });
            if (schedulePolling) scheduleActiveTurnReplayPolling(state, gateway, writer, provider);
        } else {
            if (snapshot?.terminal === true) {
                applyActiveTurnSnapshotReplay(state, snapshot, writer, provider, replayedRequestIds);
            }
            state.awaitingGatewayReconnect = false;
            clearActiveRunIfCurrent(state, state.runId);
            clearActiveTurnReplayPolling(state);
        }
    }
    return replay;
}

function claimInteractionReconnectOperation(state, gateway, previousBinding) {
    const generation = (state.interactionReconnectGeneration ?? 0) + 1;
    const operation = {
        generation,
        gateway,
        previousBinding,
        binding: interactionBindingFromGateway(gateway),
    };
    state.interactionReconnectGeneration = generation;
    state.interactionReconnectOperation = operation;
    return operation;
}

function isCurrentInteractionReconnectOperation(state, operation) {
    return state?.interactionReconnectOperation === operation
        && state.interactionReconnectGeneration === operation.generation
        && (operation.binding === null
            || sameInteractionBinding(interactionBindingFromGateway(operation.gateway), operation.binding));
}

function sameInteractionBinding(left, right) {
    return left?.connectionId === right?.connectionId && left?.generation === right?.generation;
}

async function reconnectActiveInteractionsAfterGatewayReconnect(gateway) {
    if (gatewayChatOperations.isDisposed) return;
    const previousBinding = disconnectedInteractionBinding;
    if (!previousBinding || reconnectingInteractionsPromise) return reconnectingInteractionsPromise;
    const pending = (async () => {
        const candidates = [...sessionState.values()].filter((state) =>
            state.active === true || state.awaitingGatewayReconnect === true,
        );
        const results = await Promise.allSettled(candidates.map(async (state) => {
            if (state.interactionReconnectPromise) return state.interactionReconnectPromise;
            const work = reconnectBridgeInteraction({
                gateway,
                state,
                previousBinding,
                writer: state.interactionWriter,
                provider: state.interactionProvider || 'pilotdeck',
            }).finally(() => {
                if (state.interactionReconnectPromise === work) state.interactionReconnectPromise = null;
            });
            state.interactionReconnectPromise = work;
            return work;
        }));
        results.forEach((result, index) => {
            if (result.status === 'rejected') {
                logUiServerCatch('ui.server.bridge.reconnect_interaction', result.reason, { sessionId: candidates[index]?.sessionKey });
            }
        });
        if (results.every((result) => result.status === 'fulfilled')) {
            disconnectedInteractionBinding = null;
        }
    })().finally(() => {
        if (reconnectingInteractionsPromise === pending) reconnectingInteractionsPromise = null;
    });
    reconnectingInteractionsPromise = pending;
    return pending;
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

export async function getPilotDeckHostCapabilities({ principal, signal }) {
    const { createRemoteHostCapabilities } = await import('./pilotdeck-host-remote-transport.mjs');
    return createRemoteHostCapabilities({ url: GATEWAY_URL, token: await readGatewayToken(), principal, signal });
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
      logUiServerCatch("ui.ui/server/pilotdeck-bridge.js:591", error);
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
    } catch (error) { logUiServerCatch("ui/server/pilotdeck-bridge.js:658", error);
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
        if (tempPath) { try { fs.rmSync(tempPath, {force: true}); } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/pilotdeck-bridge.js:817", __pilotdeckCaught); /* Preserve the write error. */ } }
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
    catch (error) {
      logUiServerCatch("ui.ui/server/pilotdeck-bridge.js:927", error); state.lastAcceptedModelSelection = previous; throw error; }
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
            interactionWriter: undefined,
            interactionProvider: undefined,
            awaitingGatewayReconnect: false,
            interactionReconnectPromise: null,
            interactionReconnectGeneration: 0,
            interactionReconnectOperation: null,
            activeTurnReplayGateway: null,
            activeTurnReplayPollTimer: null,
            activeTurnReplayPollPromise: null,
            activeTurnReplayRunId: undefined,
            activeTurnReplayEventCount: undefined,
            activeTurnReplayRequestIds: undefined,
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

function tokenBudgetFromEvent(event) {
    const fields = [
        'used', 'displayUsed', 'budgetUsed', 'localEstimateTokens', 'displayTokens', 'estimateSource', 'usageTokens',
        'calibrationActualInputTokens', 'calibrationEstimatedInputTokens', 'total', 'totalContextTokens',
        'maxContextTokens', 'effectiveTotal', 'effectiveContextTokens', 'maxOutputTokens', 'reservedOutputTokens',
        'warningRatio', 'blockingRatio', 'ratio', 'state', 'source', 'exact', 'estimatorError', 'breakdown',
    ];
    return Object.fromEntries(fields.filter(field => event[field] !== undefined)
        .map(field => [field, structuredClone(event[field])]));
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
    if (value === 'default' || value === 'plan' || value === 'bypassPermissions') return value;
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
    const base = { sessionId, provider, ...(event.runId ? { runId: event.runId } : {}), ...(typeof event.moduleId === 'string' && event.moduleId ? { moduleId: event.moduleId } : {}), ...(event.timeline ? { timeline: event.timeline, streamState: event.streamState } : {}), ...(event.streamBoundary ? { streamBoundary: event.streamBoundary } : {}) };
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
                ...base,
                type: 'model-selection-changed',
                modelProvider: event.provider,
                model: event.model,
                source: event.source,
                ...(event.reasoning !== undefined ? { reasoning: event.reasoning } : {}),
                ...(event.temperature !== undefined ? { temperature: event.temperature } : {}),
                ...(event.speed !== undefined ? { speed: event.speed } : {}),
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
        case 'prompt_suggestion':
            return [{...base, type: 'prompt-suggestion', suggestion: event.suggestion}];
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
        case 'subagent_text_delta':
            return createSubagentDetailFrames({ event: 'subagent_text_delta' }, base, event) || [];
        case 'assistant_attachment':
            return [createNormalizedMessage({
                ...base,
                kind: 'text',
                role: 'assistant',
                ...projectAssistantAttachment(event.attachment),
            })];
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
        case 'tool_progress':
            return [createNormalizedMessage({
                ...base,
                kind: 'status',
                text: event.message,
                toolId: event.toolCallId,
                toolName: event.toolName,
                toolProgress: {
                    message: event.message,
                    ...(event.metadata !== undefined ? { metadata: structuredClone(event.metadata) } : {}),
                    createdAt: event.createdAt,
                },
                timestamp: event.createdAt,
                canInterrupt: true,
            })];
        case 'tool_call_finished': {
            const normalizedErrorCode = normalizeToolErrorCode(event.errorCode, event.resultPreview);
            return [
                createNormalizedMessage({
                    ...base,
                    kind: 'tool_result',
                    toolId: event.toolCallId,
                    content: limitToolResultPreview(event.resultPreview),
                    isError: !event.ok,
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
                    ...(event.toolName === 'ask_user_question' && event.data
                        ? { toolUseResult: event.data }
                        : {}),
                    ...(isSearchToolName(event.toolName) && event.data
                        ? { toolUseResult: event.data }
                        : {}),
                }),
            ];
        }
        case 'tool_result_detail_available': {
            const detailText = event.resultPath
                ? `Full tool result persisted at ${event.resultPath}`
                : typeof event.fullText === 'string' ? limitToolResultPreview(event.fullText) : 'Full tool result is available.';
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
        case 'hook_started':
        case 'hook_response':
            return [createHookExecutionStatusFrame(event.type, {
                hookName: event.hookName,
                hookEvent: event.hookEvent,
                ...(event.type === 'hook_response' ? {
                    stdout: event.stdout,
                    stderr: event.stderr,
                    ...(event.exitCode !== undefined ? { exitCode: event.exitCode } : {}),
                    outcome: event.outcome,
                    ...(event.asyncInvocationId !== undefined ? { asyncInvocationId: event.asyncInvocationId } : {}),
                    ...(event.asyncTimeoutMs !== undefined ? { asyncTimeoutMs: event.asyncTimeoutMs } : {}),
                } : {}),
            }, base)];
        case 'hook_async_result':
            return [createNormalizedMessage({
                ...base,
                kind: 'status',
                text: `Hook ${event.hookName} (${event.hookEvent}): ${event.status}`,
                hookExecution: {
                    event: event.type,
                    invocationId: event.invocationId,
                    hookName: event.hookName,
                    hookEvent: event.hookEvent,
                    status: event.status,
                },
                canInterrupt: true,
            })];
        case 'permission_denied':
            return [createNormalizedMessage({
                ...base,
                kind: 'status',
                text: `Permission denied for ${event.toolName}: ${event.reason}`,
                toolName: event.toolName,
                permissionDenied: { toolName: event.toolName, reason: event.reason },
                canInterrupt: true,
            })];
        case 'permission_request':
            return [
                createNormalizedMessage({
                    ...base,
                    kind: 'permission_request',
                    requestId: event.requestId,
                    toolName: event.toolName,
                    input: event.payload,
                    context: { provider },
                }),
            ];
        case 'user_dialog_request':
            return [{...base, type: 'user-dialog-request', request: structuredClone(event)}];
        case 'user_dialog_cancelled':
            return [{...base, type: 'user-dialog-cancelled', cancellation: structuredClone(event)}];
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
        case 'turn_completed': {
            const success = event.finishReason === 'completed'
                && (event.resultType === undefined || event.resultType === 'success');
            const aborted = event.resultType === 'aborted'
                || (event.resultType === undefined
                    && (event.finishReason === 'aborted_streaming' || event.finishReason === 'aborted_tools'));
            return [
                createNormalizedMessage({
                    ...base,
                    kind: 'complete',
                    exitCode: success ? 0 : 1,
                    success,
                    ...(aborted ? { aborted: true } : {}),
                    ...(event.resultType !== undefined ? { resultType: event.resultType } : {}),
                    ...(event.errors !== undefined ? { errors: event.errors } : {}),
                    finishReason: event.finishReason,
                    usage: event.usage,
                }),
            ];
        }
        case 'context_budget':
            return [
                createNormalizedMessage({
                    ...base,
                    kind: 'status',
                    text: 'token_budget',
                    tokenBudget: tokenBudgetFromEvent(event),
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
                    ...(event.providerError !== undefined ? { providerError: structuredClone(event.providerError) } : {}),
                }),
            ];
        case 'agent_status': {
            const subagentFrames = createSubagentStatusFrames(event, base);
            if (subagentFrames && subagentFrames.length > 0) return subagentFrames;

            const detail = event.detail || {};
            if (['warning', 'token_cap_adjusted', 'empty_output_recovery', 'turn_continued', 'model_recovery_failed'].includes(event.event)) {
                return [createNormalizedMessage({
                    ...base,
                    kind: 'status',
                    text: detail.message ?? event.event,
                    agentStatus: { event: event.event, detail: structuredClone(detail) },
                })];
            }
            if (event.event === 'hook_execution_started' || event.event === 'hook_execution_completed') {
                return [createHookExecutionStatusFrame(event.event, detail, base)];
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
            if (event.kind === 'status' || event.kind === 'error') {
                return [createNormalizedMessage({
                    ...base,
                    kind: event.kind,
                    content: event.text ?? detail.message,
                    contentI18n: detail.messageI18n,
                    code: event.event,
                    userHint: detail.userHint,
                    userHintI18n: detail.userHintI18n,
                    agentStatus: {
                        event: event.event, kind: event.kind,
                        ...(event.text !== undefined ? { text: event.text } : {}),
                        ...(event.detail !== undefined ? { detail: structuredClone(event.detail) } : {}),
                    },
                    ...(event.kind === 'error' ? { terminal: isTerminalParentError(event.event), recoverable: false } : {}),
                })];
            }
            return [];
        }
        default:
            return [];
    }
}

function createHookExecutionStatusFrame(event, detail, base) {
    const started = event === 'hook_started' || event === 'hook_execution_started';
    return createNormalizedMessage({
        ...base,
        kind: 'status',
        text: started
            ? `Hook ${detail.hookName} started (${detail.hookEvent})`
            : `Hook ${detail.hookName} (${detail.hookEvent}): ${detail.outcome}`,
        hookExecution: { event, ...structuredClone(detail) },
        canInterrupt: true,
    });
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
                ...(detail.toolName !== undefined ? { toolName: detail.toolName } : {}),
                content: detail.content || detail.preview || '',
                isError: detail.ok === false,
                ...(detail.errorCode ? { errorCode: detail.errorCode } : {}),
                ...(detail.resultLineCount !== undefined ? { resultLineCount: detail.resultLineCount } : {}),
                ...(detail.resultBytes !== undefined ? { resultBytes: detail.resultBytes } : {}),
            })];
        }
        case 'subagent_model_error':
            return [createNormalizedMessage({
                ...detailBase,
                id: `subagent_detail_error_${sanitizeMessageId(detailSessionId)}_${detail.errorId || randomUUID()}`,
                kind: 'error',
                ...(detail.code !== undefined ? { code: detail.code } : {}),
                terminal: false,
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
    } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/pilotdeck-bridge.js:1849", __pilotdeckCaught);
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

function sendBridgeStatusEvent(writer, statusEvent, sessionKey, provider) {
    for (const frame of gatewayEventToFrames(statusEvent, sessionKey, provider)) {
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
    const release = gatewayChatOperations.admit();
    if (!release) throw new Error('Web Gateway chat operations are shutting down.');
    try { return await runChatOperation(command, options, writer, provider, hooks); }
    finally { release(); }
}

async function runChatOperation(
    command,
    options = {},
    writer,
    provider = 'pilotdeck',
    hooks = {},
) {
    const projectKey = options.projectPath || options.cwd || GENERAL_HOME;
    const isGeneralConversation = path.resolve(projectKey) === path.resolve(GENERAL_HOME);
    // Never trust a browser-provided cwd for General. Its transcript identity
    // stays under PILOT_HOME, but every turn executes in the managed workspace.
    const workspaceCwd = isGeneralConversation
        ? await ensureGeneralWorkspaceDirectory(process.env)
        : options.workspaceCwd;
    const channelKey = 'web';

    const incoming = options.sessionId || options.sessionKey;
    const sessionKey = isPilotDeckSessionKey(incoming) ? incoming : newSessionKey();
    const isNewSession = sessionKey !== incoming;

    const state = ensureSessionState(sessionKey, projectKey, channelKey);
    state.interactionWriter = writer;
    state.interactionProvider = provider;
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
        clearActiveTurnReplayPolling(state);
        state.awaitingGatewayReconnect = false;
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
    let ownedTurn;
    try {
        gw = await (hooks.getGateway ? hooks.getGateway() : ensureGateway());
        if (state.deleted || state.deleting) throw new Error('Project is being deleted.');
        if (gatewayChatOperations.isDisposed) {
            return { sessionKey, runId, inputAccepted, sawTurnCompleted, sawGatewayError };
        }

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

        ownedTurn = { gateway: gw, sessionKey, runId, completed: false };
        activeGatewayTurns.add(ownedTurn);
        const stream = gw.submitTurn({
            sessionKey,
            channelKey,
            projectKey,
            message: command ?? '',
            runMode,
            mode: resolvedMode,
            runId,
            ...(Array.isArray(options?.uploadedAttachments) ? { uploadedAttachments: options.uploadedAttachments } : {}),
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
                await sopInteractionBindings.remember(sessionKey, gw);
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
                state.tokenBudget = tokenBudgetFromEvent(event);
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
            if (event?.type === 'steer_applied') {
                const queuedItem = state.inputQueue.find((item) => item.id === event.itemId);
                if (queuedItem) {
                    const hydratedOptions = hydrateQueuedInputOptions(queuedItem.options);
                    eventForFrames = {
                        ...eventForFrames,
                        displayText: queuedItem.displayText,
                        images: hydratedOptions.images,
                        attachments: hydratedOptions.displayAttachments ?? hydratedOptions.attachments,
                    };
                    state.inputQueue = state.inputQueue.filter((item) => item.id !== event.itemId);
                    mutateInputQueue(state);
                }
            }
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
                ownedTurn.completed = true;
                sawTurnCompleted = true;
                turnFinishReason = event.finishReason || null;
                clearActiveRunIfCurrent(state, runId);
                clearActiveTurnReplayPolling(state);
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
            sendBridgeStatusEvent(writer, statusEvent, sessionKey, provider);
        }
    } catch (error) {
        logUiServerCatch('ui.server.bridge.run_chat', error, { sessionId: sessionKey, runId });
        turnFinishReason = 'gateway_bridge_error';
        const rawMessage = error instanceof Error ? error.message : String(error);
        const gatewayUnavailable = !gw || isGatewayUnavailableError(error);
        if (gatewayUnavailable && gw) {
            // A Gateway socket may close while a permission/question is
            // pending. Keep the local turn active until the replacement
            // binding proves whether the Gateway preserved it.
            state.awaitingGatewayReconnect = Boolean(interactionBindingFromGateway(gw));
            resetGatewayConnection(gw);
            if (state.awaitingGatewayReconnect) {
                void ensureGateway().catch((reconnectError) => {
                    console.warn('[pilotdeck-bridge] failed to reconnect Gateway after stream loss:', reconnectError?.message || reconnectError);
                });
            }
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
        sendBridgeStatusEvent(writer, statusEvent, sessionKey, provider);
    } finally {
        if (ownedTurn) activeGatewayTurns.delete(ownedTurn);
        if (state.pendingGatewayRunId === runId) {
            setPendingGatewayRun(state, undefined);
        }
        if (!state.awaitingGatewayReconnect) {
            clearActiveRunIfCurrent(state, runId);
            clearActiveTurnReplayPolling(state);
        }
    }
    if (state.awaitingGatewayReconnect) {
        return { sessionKey, runId, inputAccepted, sawTurnCompleted, sawGatewayError, reconnecting: true };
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

/** Continue through the same Web connection and interaction binding as normal chat. */
export async function continueSopViaGateway(input, onInputAccepted) {
    const projectKey = input.projectKey || GENERAL_HOME;
    const state = ensureSessionState(input.sessionKey, projectKey, 'web');
    const previousWriter = state.interactionWriter;
    const writer = previousWriter || { send() {}, isConnected() { return false; } };
    const gateway = await ensureGateway();
    await sopInteractionBindings.restore(input.sessionKey, gateway);
    return runChatViaGateway(input.message, { sessionId: input.sessionKey, projectPath: projectKey,
        runId: input.runId }, writer, 'pilotdeck', { onInputAccepted });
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

async function dispatchNextQueuedInput(state, writer, provider = 'pilotdeck') {
    const release = gatewayChatOperations.admit();
    if (!release) return false;
    try { return await dispatchQueuedInputOperation(state, writer, provider); }
    finally { release(); }
}

async function dispatchQueuedInputOperation(state, writer, provider = 'pilotdeck') {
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
    const release = gatewayChatOperations.admit();
    if (!release) return;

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
        if (!gatewayChatOperations.isDisposed && !state.active && !state.queuePaused) {
            void dispatch(state, writer, provider);
        }
    })().finally(() => {
        if (state.queueDispatchCheckPromise === pending) {
            state.queueDispatchCheckPromise = null;
        }
        release();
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
      logUiServerCatch("ui.ui/server/pilotdeck-bridge.js:2450", error);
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
      logUiServerCatch("ui.ui/server/pilotdeck-bridge.js:2523", error);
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
    if (state.inputQueue.some((item) => item.status === 'delivery_uncertain')) {
        return {
            ok: false,
            error: 'Delivery is still uncertain; refresh the queue before resuming.',
            state: inputQueueSnapshot(state),
        };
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
      logUiServerCatch("ui.ui/server/pilotdeck-bridge.js:2639", error);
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

export async function abortViaGateway(sessionId, _provider = 'pilotdeck') {
    const gw = await ensureGateway();
    const sessionKey = isPilotDeckSessionKey(sessionId) ? sessionId : null;
    if (!sessionKey) return false;
    const state = sessionState.get(sessionKey);
    try {
        const runId = state?.runId;
        await gw.abortTurn({ sessionKey, runId });
        if (state && (!runId || state.runId === runId)) {
            setLocalActiveRun(state, undefined);
        }
        return true;
    } catch (error) {
        console.warn('[pilotdeck-bridge] abortTurn failed:', error);
        return false;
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
    await reconnectActiveInteractionsAfterGatewayReconnect(gw);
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
    const gw = await ensureGateway();
    if (!isPilotDeckSessionKey(sessionId) || typeof entry !== 'string' || !entry.trim()) {
        return false;
    }
    try {
        const result = await gw.grantSessionPermission({
            sessionKey: sessionId,
            entry,
        });
        return Boolean(result?.granted);
    } catch (error) {
        console.warn('[pilotdeck-bridge] grantSessionPermission failed:', error);
        return false;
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
    if (localState && writer?.send) {
        localState.interactionWriter = writer;
        localState.interactionProvider = provider;
    }
    let gw = null;
    try {
        gw = await ensureGateway();
        await reconnectActiveInteractionsAfterGatewayReconnect(gw);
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
                ? snapshot.truncated === true || (localState?.activeTurnReplayIncomplete === true && localState.activeTurnReplayGapRunId === snapshot.runId)
                    ? [{ ...createIncompleteReplayFrame(sessionId, snapshot.runId, provider), kind: 'text', role: 'assistant' }]
                    : snapshot.events.flatMap((event) => event?.type === 'prompt_suggestion'
                        || event?.type === 'user_dialog_request' || event?.type === 'user_dialog_cancelled'
                        ? []
                        : gatewayEventToFrames(event, sessionId, provider) || [])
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

/**
 * Read persisted router stats from `~/.pilotdeck/router/stats.json`.
 * Falls back to the legacy `~/.pilotdeck/router-stats.json` path.
 *
 * Both the gateway server and this bridge run in different processes;
 * we no longer have an in-memory accessor (`getLocalGatewayRouterStats`
 * was tied to the bridge owning the gateway). The gateway server's
 * `TokenStatsCollector` periodically flushes to disk — this function
 * is the bridge's read-only window into that file.
 *
 * @returns {Map<string, {aggregate: object, records: object[]}>}
 */
/**
 * Build a sessionId->projectPath lookup from the filesystem.
 * Scans project chat directories under ~/.pilotdeck/projects/ and maps
 * each session filename back to the actual project path (resolved via
 * the .cwd marker or well-known directory names).
 *
 * @returns {{ sessionIndex: Map<string,string>, dirToPath: Map<string,string> }}
 */
function _buildSessionProjectIndex() {
    const sessionIndex = new Map();
    const dirToPath = new Map();
    try {
        const projectsDir = path.join(GENERAL_HOME, 'projects');
        const dirs = fs.readdirSync(projectsDir, { withFileTypes: true });
        for (const d of dirs) {
            if (!d.isDirectory()) continue;
            // Resolve actual project path from .cwd marker (handles lossy encoding)
            const cwdFile = path.join(projectsDir, d.name, '.cwd');
            try {
                const realPath = fs.readFileSync(cwdFile, 'utf-8').trim();
                if (realPath) dirToPath.set(d.name, realPath);
            } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/pilotdeck-bridge.js:2924", __pilotdeckCaught); /* no .cwd — will use fallback below */ }

            const chatsDir = path.join(projectsDir, d.name, 'chats');
            let files;
            try { files = fs.readdirSync(chatsDir); } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/pilotdeck-bridge.js:2928", __pilotdeckCaught); continue; }
            for (const f of files) {
                if (!f.endsWith('.jsonl')) continue;
                const sessionId = f.slice(0, -6);
                sessionIndex.set(sessionId, d.name);
            }
        }
    } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/pilotdeck-bridge.js:2935", __pilotdeckCaught); /* projects dir may not exist yet */ }
    return { sessionIndex, dirToPath };
}

function loadPersistedStatsFromDisk() {
    const result = new Map();
    try {
        // Prefer new JSONL format, fall back to legacy JSON.
        const jsonlPath = path.join(GENERAL_HOME, 'router', 'stats.jsonl');
        const jsonPath = path.join(GENERAL_HOME, 'router', 'stats.json');
        const legacyPath = path.join(GENERAL_HOME, 'router-stats.json');

        let records;
        if (fs.existsSync(jsonlPath)) {
            records = _loadRecordsFromJsonl(jsonlPath);
        } else {
            records = _loadRecordsFromJson(jsonPath, legacyPath);
        }
        if (!records || records.length === 0) return result;

        // Build a filesystem-based sessionId→projectDirName index for
        // backward compatibility (records written before projectPath existed).
        const { sessionIndex: fsIndex, dirToPath } = _buildSessionProjectIndex();
        const generalProjectDirName = createProjectId(GENERAL_HOME);

        const resolveProjectPath = (dirName) => {
            if (dirName === generalProjectDirName) return GENERAL_HOME;
            const fromCwd = dirToPath.get(dirName);
            if (fromCwd) return fromCwd;
            const repoProjectDirName = createProjectId(REPO_ROOT);
            if (dirName === repoProjectDirName) return REPO_ROOT;
            return GENERAL_HOME;
        };

        const byProject = new Map();

        for (const rec of records) {
            let projectKey = rec.projectPath;
            if (!projectKey) {
                const sessionId = rec.sessionId;
                if (sessionId) {
                    const safeId = sanitizeSessionIdForPath(sessionId);
                    const dirName = fsIndex.get(safeId) || fsIndex.get(sessionId);
                    if (dirName) {
                        projectKey = resolveProjectPath(dirName);
                    }
                }
            }
            if (!projectKey) projectKey = GENERAL_HOME;

            if (!byProject.has(projectKey)) {
                byProject.set(projectKey, []);
            }
            byProject.get(projectKey).push(rec);
        }

        for (const [projectKey, projRecords] of byProject.entries()) {
            projRecords.sort((a, b) => (a.startedAt || '').localeCompare(b.startedAt || ''));
            result.set(projectKey, {
                aggregate: {},
                records: projRecords.slice(-1000),
            });
        }
    } catch (err) { logUiServerCatch("ui/server/pilotdeck-bridge.js:3011", err);
        if (err?.code !== 'ENOENT') {
            console.warn('[router-dashboard] failed to load router stats:', err?.message || err);
        }
    }
    return result;
}

function _loadRecordsFromJsonl(filePath) {
    const raw = fs.readFileSync(filePath, 'utf-8');
    const records = [];
    for (const line of raw.split('\n')) {
        if (!line) continue;
        try {
            const rec = JSON.parse(line);
            if (rec?.sessionId && rec?.startedAt) records.push(rec);
        } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/pilotdeck-bridge.js:3014", __pilotdeckCaught); /* skip malformed */ }
    }
    return records;
}

function _loadRecordsFromJson(jsonPath, legacyPath) {
    const statsPath = fs.existsSync(jsonPath) ? jsonPath : legacyPath;
    const raw = fs.readFileSync(statsPath, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!parsed?.sessions || typeof parsed.sessions !== 'object') return [];
    const records = [];
    for (const sess of Object.values(parsed.sessions)) {
        if (!sess || !Array.isArray(sess.requestLog)) continue;
        for (const rec of sess.requestLog) {
            if (rec?.sessionId && rec?.startedAt) records.push(rec);
        }
    }
    return records;
}

/**
 * Read the first user prompt from a session transcript file to use as
 * a human-readable title. Cached for the lifetime of the process.
 */
const _sessionTitleCache = new Map();
const DOCUMENT_SELECTION_PROMPT_MARKER = '[Document selections quoted by user:]';

function _stripDocumentSelectionPromptBlock(text) {
    if (typeof text !== 'string') return '';
    const markerIndex = text.indexOf(DOCUMENT_SELECTION_PROMPT_MARKER);
    return markerIndex >= 0 ? text.slice(0, markerIndex).trimEnd() : text;
}

function _formatPromptTitle(text) {
    const trimmed = _stripDocumentSelectionPromptBlock(text).trim();
    if (!trimmed) return null;
    return trimmed.length > 80 ? trimmed.slice(0, 77) + '…' : trimmed;
}

function lookupSessionTitle(sessionId, projectKey) {
    const cacheKey = JSON.stringify([projectKey ?? null, sessionId]);
    if (_sessionTitleCache.has(cacheKey)) return _sessionTitleCache.get(cacheKey);
    const title = _readFirstPrompt(sessionId, projectKey);
    if (title) _sessionTitleCache.set(cacheKey, title);
    return title;
}

function _readFirstPrompt(sessionId, projectKey) {
    const pilotHome = GENERAL_HOME;
    // Sessions are stored on disk under a sanitized filename (raw sessionId
    // may contain /, :, = which would split into nested dirs). We try
    // both the sanitized and raw form so this also resolves any legacy files
    // that pre-date the sanitize fix.
    const safeId = sanitizeSessionIdForPath(sessionId);
    const fileVariants = safeId === sessionId ? [sessionId] : [safeId, sessionId];
    const candidates = [];
    if (projectKey) {
        for (const id of fileVariants) {
            candidates.push(path.join(pilotHome, 'projects', createProjectId(projectKey), 'chats', `${id}.jsonl`));
        }
    }
    // Also check the general workspace (sessions may live there)
    for (const id of fileVariants) {
        const generalChatPath = path.join(pilotHome, 'projects', createProjectId(pilotHome), 'chats', `${id}.jsonl`);
        if (!candidates.includes(generalChatPath)) candidates.push(generalChatPath);
    }
    try {
        const projectsDir = path.join(pilotHome, 'projects');
        const dirs = fs.readdirSync(projectsDir, { withFileTypes: true });
        for (const d of dirs) {
            if (!d.isDirectory()) continue;
            for (const id of fileVariants) {
                const p = path.join(projectsDir, d.name, 'chats', `${id}.jsonl`);
                if (!candidates.includes(p)) candidates.push(p);
            }
        }
    } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/pilotdeck-bridge.js:3089", __pilotdeckCaught); /* ignore */ }

    for (const filePath of candidates) {
        try {
            const fd = fs.openSync(filePath, 'r');
            try {
                const buf = Buffer.alloc(16384);
                const bytesRead = fs.readSync(fd, buf, 0, 16384, 0);
                const head = buf.toString('utf-8', 0, bytesRead);
                const firstLine = head.split('\n').find(l => l.includes('"type":"accepted_input"'));
                if (firstLine) {
                    const parsed = JSON.parse(firstLine);
                    const text = parsed.messages
                        ?.flatMap(m => m.content ?? [])
                        .find(b => b.type === 'text')?.text;
                    if (text?.trim()) {
                        const title = _formatPromptTitle(text);
                        if (title) return title;
                    }
                }
            } finally {
                fs.closeSync(fd);
            }
        } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/pilotdeck-bridge.js:3112", __pilotdeckCaught); /* file not found or parse error — try next */ }
    }
    return null;
}

/**
 * Extract all user queries from a session's transcript JSONL file.
 * Returns up to `limit` trimmed strings (truncated at 120 chars).
 * Cache follows the metadata of every possible transcript source.
 */
const _userQueriesCache = new Map();

function extractUserQueries(sessionId, projectKey, limit = 20) {
    const cacheKey = JSON.stringify([sessionId, projectKey ?? null, limit]);
    const revision = _getTranscriptRevision(sessionId, projectKey);
    const cached = _userQueriesCache.get(cacheKey);
    if (revision !== null && cached?.revision === revision) return cached.queries;

    const queries = _readUserQueriesFromTranscript(sessionId, projectKey, limit);
    if (revision !== null && revision === _getTranscriptRevision(sessionId, projectKey)) {
        _userQueriesCache.set(cacheKey, { queries, revision });
    } else _userQueriesCache.delete(cacheKey);
    return queries;
}

function _getTranscriptRevision(sessionId, projectKey) {
    const pilotHome = GENERAL_HOME;
    const safeId = sanitizeSessionIdForPath(sessionId);
    const fileVariants = safeId === sessionId ? [sessionId] : [safeId, sessionId];
    const candidates = [];
    if (projectKey) {
        for (const id of fileVariants) {
            candidates.push(path.join(pilotHome, 'projects', createProjectId(projectKey), 'chats', `${id}.jsonl`));
        }
    }
    for (const id of fileVariants) {
        const generalChatPath = path.join(pilotHome, 'projects', createProjectId(pilotHome), 'chats', `${id}.jsonl`);
        if (!candidates.includes(generalChatPath)) candidates.push(generalChatPath);
    }
    try {
        const projectsDir = path.join(pilotHome, 'projects');
        const dirs = fs.readdirSync(projectsDir, { withFileTypes: true });
        for (const d of dirs) {
            if (!d.isDirectory()) continue;
            for (const id of fileVariants) {
                const p = path.join(projectsDir, d.name, 'chats', `${id}.jsonl`);
                if (!candidates.includes(p)) candidates.push(p);
            }
        }
    } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/pilotdeck-bridge.js:3158", __pilotdeckCaught); /* ignore */ }
    // Readers may skip an empty selected transcript and use a fallback. Track
    // every candidate so that replacement or fallback changes invalidate it.
    const revisions = [];
    for (const filePath of candidates) {
        try {
            const stats = fs.statSync(filePath, { bigint: true });
            revisions.push([filePath, ...[stats.dev, stats.ino, stats.size, stats.mtimeNs, stats.ctimeNs].map(String)]);
        } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/pilotdeck-bridge.js:3162", __pilotdeckCaught); /* next */ }
    }
    return revisions.length ? JSON.stringify(revisions) : null;
}

function _readUserQueriesFromTranscript(sessionId, projectKey, limit) {
    const pilotHome = GENERAL_HOME;
    const safeId = sanitizeSessionIdForPath(sessionId);
    const fileVariants = safeId === sessionId ? [sessionId] : [safeId, sessionId];
    const candidates = [];
    if (projectKey) {
        for (const id of fileVariants) {
            candidates.push(path.join(pilotHome, 'projects', createProjectId(projectKey), 'chats', `${id}.jsonl`));
        }
    }
    for (const id of fileVariants) {
        const generalChatPath = path.join(pilotHome, 'projects', createProjectId(pilotHome), 'chats', `${id}.jsonl`);
        if (!candidates.includes(generalChatPath)) candidates.push(generalChatPath);
    }
    try {
        const projectsDir = path.join(pilotHome, 'projects');
        const dirs = fs.readdirSync(projectsDir, { withFileTypes: true });
        for (const d of dirs) {
            if (!d.isDirectory()) continue;
            for (const id of fileVariants) {
                const p = path.join(projectsDir, d.name, 'chats', `${id}.jsonl`);
                if (!candidates.includes(p)) candidates.push(p);
            }
        }
    } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/pilotdeck-bridge.js:3191", __pilotdeckCaught); /* ignore */ }

    for (const filePath of candidates) {
        try {
            const raw = fs.readFileSync(filePath, 'utf-8');
            const queries = [];
            for (const line of raw.split('\n')) {
                if (!line.trim()) continue;
                try {
                    const entry = JSON.parse(line);
                    if (entry.type !== 'accepted_input') continue;
                    const text = entry.messages
                        ?.flatMap(m => m.content ?? [])
                        .find(b => b.type === 'text')?.text;
                    if (!text?.trim()) continue;
                    const trimmed = text.trim();
                    if (trimmed.length < 2) continue;
                    queries.push(trimmed.length > 120 ? trimmed.slice(0, 117) + '…' : trimmed);
                    if (queries.length >= limit) break;
                } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/pilotdeck-bridge.js:3210", __pilotdeckCaught); /* skip malformed lines */ }
            }
            if (queries.length > 0) return queries;
        } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/pilotdeck-bridge.js:3213", __pilotdeckCaught); /* file not found — try next */ }
    }
    return [];
}

/**
 * Extract per-turn structure from a session transcript.
 * Returns an array of turn objects:
 *   { tools: string[][], modelCalls: number }
 *
 * - tools: one entry per assistant_message that has tool_call blocks
 *   e.g. [["glob"], ["read_file", "read_file"], ["edit_file"]]
 * - modelCalls: total assistant_messages in the turn (including the
 *   final text-only response)
 *
 * Continuation #N shows the tools from model call #N-1 that triggered it.
 */
const _toolSequenceCache = new Map();

function _extractToolSequence(sessionId, projectKey) {
    const cacheKey = JSON.stringify([sessionId, projectKey ?? null]);
    const revision = _getTranscriptRevision(sessionId, projectKey);
    const cached = _toolSequenceCache.get(cacheKey);
    if (revision !== null && cached?.revision === revision) return cached.result;

    const result = _readToolSequenceFromTranscript(sessionId, projectKey);
    if (revision !== null && revision === _getTranscriptRevision(sessionId, projectKey)) {
        _toolSequenceCache.set(cacheKey, { result, revision });
    } else _toolSequenceCache.delete(cacheKey);
    return result;
}

function _readToolSequenceFromTranscript(sessionId, projectKey) {
    const pilotHome = GENERAL_HOME;
    const safeId = sanitizeSessionIdForPath(sessionId);
    const fileVariants = safeId === sessionId ? [sessionId] : [safeId, sessionId];
    const candidates = [];
    if (projectKey) {
        for (const id of fileVariants) {
            candidates.push(path.join(pilotHome, 'projects', createProjectId(projectKey), 'chats', `${id}.jsonl`));
        }
    }
    for (const id of fileVariants) {
        const generalChatPath = path.join(pilotHome, 'projects', createProjectId(pilotHome), 'chats', `${id}.jsonl`);
        if (!candidates.includes(generalChatPath)) candidates.push(generalChatPath);
    }
    try {
        const projectsDir = path.join(pilotHome, 'projects');
        const dirs = fs.readdirSync(projectsDir, { withFileTypes: true });
        for (const d of dirs) {
            if (!d.isDirectory()) continue;
            for (const id of fileVariants) {
                const p = path.join(projectsDir, d.name, 'chats', `${id}.jsonl`);
                if (!candidates.includes(p)) candidates.push(p);
            }
        }
    } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/pilotdeck-bridge.js:3270", __pilotdeckCaught); /* ignore */ }

    for (const filePath of candidates) {
        try {
            const raw = fs.readFileSync(filePath, 'utf-8');
            const turns = [];
            let currentTurn = null;

            for (const line of raw.split('\n')) {
                if (!line.trim()) continue;
                try {
                    const entry = JSON.parse(line);
                    if (entry.type === 'accepted_input') {
                        currentTurn = { tools: [], modelCalls: 0 };
                        turns.push(currentTurn);
                    } else if (entry.type === 'assistant_message' && currentTurn) {
                        currentTurn.modelCalls++;
                        const content = entry.message?.content ?? [];
                        const toolNames = content
                            .filter(b => b.type === 'tool_call' || b.type === 'tool_use')
                            .map(b => b.name)
                            .filter(Boolean);
                        if (toolNames.length > 0) {
                            currentTurn.tools.push(toolNames);
                        }
                    }
                } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/pilotdeck-bridge.js:3296", __pilotdeckCaught); /* skip */ }
            }
            if (turns.length > 0) return turns;
        } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/pilotdeck-bridge.js:3299", __pilotdeckCaught); /* file not found */ }
    }
    return [];
}

/**
 * Assign user queries and tool names to requestLog entries.
 *
 * Primary method: group by `turnId` from router stats (each user turn
 * shares one turnId; all continuations within that turn have the same
 * turnId). The first request per turnId gets the user query; subsequent
 * requests become tool continuations with tool names from the transcript.
 *
 * Fallback: when turnId is absent (older stats without the field), uses
 * transcript model-call counts to partition entries.
 */
/**
 * Extract subagent prompts from a session transcript.
 * Returns a Map<turnId, promptPreview[]> for assigning prompts to subagent entries.
 */
const _subagentPromptCache = new Map();

function _extractSubagentPrompts(sessionId, projectKey) {
    const cacheKey = JSON.stringify([sessionId, projectKey ?? null]);
    const revision = _getTranscriptRevision(sessionId, projectKey);
    const cached = _subagentPromptCache.get(cacheKey);
    if (revision !== null && cached?.revision === revision) return cached.result;
    const result = _readSubagentPromptsFromTranscript(sessionId, projectKey);
    if (revision !== null && revision === _getTranscriptRevision(sessionId, projectKey)) {
        _subagentPromptCache.set(cacheKey, { result, revision });
    } else _subagentPromptCache.delete(cacheKey);
    return result;
}

function _readSubagentPromptsFromTranscript(sessionId, projectKey) {
    const pilotHome = GENERAL_HOME;
    const safeId = sanitizeSessionIdForPath(sessionId);
    const fileVariants = safeId === sessionId ? [sessionId] : [safeId, sessionId];
    const candidates = [];
    if (projectKey) {
        for (const id of fileVariants) {
            candidates.push(path.join(pilotHome, 'projects', createProjectId(projectKey), 'chats', `${id}.jsonl`));
        }
    }
    for (const id of fileVariants) {
        const generalChatPath = path.join(pilotHome, 'projects', createProjectId(pilotHome), 'chats', `${id}.jsonl`);
        if (!candidates.includes(generalChatPath)) candidates.push(generalChatPath);
    }
    try {
        const projectsDir = path.join(pilotHome, 'projects');
        const dirs = fs.readdirSync(projectsDir, { withFileTypes: true });
        for (const d of dirs) {
            if (!d.isDirectory()) continue;
            for (const id of fileVariants) {
                const p = path.join(projectsDir, d.name, 'chats', `${id}.jsonl`);
                if (!candidates.includes(p)) candidates.push(p);
            }
        }
    } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/pilotdeck-bridge.js:3358", __pilotdeckCaught); /* ignore */ }

    const promptsByTurn = new Map();
    for (const filePath of candidates) {
        try {
            const raw = fs.readFileSync(filePath, 'utf-8');
            for (const line of raw.split('\n')) {
                if (!line.trim()) continue;
                try {
                    const entry = JSON.parse(line);
                    if (entry.type === 'subagent_started' && entry.turnId && entry.promptPreview) {
                        const list = promptsByTurn.get(entry.turnId) || [];
                        const preview = entry.promptPreview.length > 80
                            ? entry.promptPreview.slice(0, 80) + '…'
                            : entry.promptPreview;
                        list.push(preview);
                        promptsByTurn.set(entry.turnId, list);
                    }
                } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/pilotdeck-bridge.js:3376", __pilotdeckCaught); /* skip */ }
            }
            if (promptsByTurn.size > 0) return promptsByTurn;
        } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/pilotdeck-bridge.js:3379", __pilotdeckCaught); /* file not found */ }
    }
    return promptsByTurn;
}

function _assignQueriesToRequestLog(sessionEntry) {
    const log = sessionEntry.routing?.requestLog;
    const queries = sessionEntry.userQueries;
    if (!log || log.length === 0 || !queries || queries.length === 0) return;

    const turnStructure = _extractToolSequence(sessionEntry.sessionId, sessionEntry._projectKey);
    const subagentPrompts = _extractSubagentPrompts(sessionEntry.sessionId, sessionEntry._projectKey);
    const hasTurnIds = log.some(e => e.turnId);

    if (hasTurnIds) {
        _assignByTurnId(log, queries, turnStructure, subagentPrompts);
    } else {
        const mainEntries = log.filter(e => e.role === 'main');
        if (mainEntries.length === 0) return;
        _assignByModelCallCount(mainEntries, queries, turnStructure);
    }
}

function _assignByTurnId(allEntries, queries, turnStructure, subagentPrompts) {
    let turnIndex = 0;
    let currentTurnId = null;

    for (let i = 0; i < allEntries.length; i++) {
        const entry = allEntries[i];
        if (entry.turnId !== currentTurnId) {
            currentTurnId = entry.turnId;
            if (entry.role === 'main') {
                entry.query = queries[Math.min(turnIndex, queries.length - 1)];
            }
            turnIndex++;
        } else {
            if (entry.role === 'main') {
                entry._savedTier = entry.tier;
                entry.role = 'sub';
                delete entry.tier;
            }
        }
    }

    const turnIds = [...new Set(allEntries.map(e => e.turnId).filter(Boolean))];
    for (let tIdx = 0; tIdx < turnIds.length; tIdx++) {
        const turnId = turnIds[tIdx];
        const turnEntries = allEntries.filter(e => e.turnId === turnId);
        const turnTools = turnStructure[tIdx]?.tools || [];
        const prompts = subagentPrompts?.get(turnId);
        let toolIdx = 0;
        let promptIdx = 0;

        for (let j = 1; j < turnEntries.length; j++) {
            const entry = turnEntries[j];
            if (entry.query === 'sub-agent') {
                if (prompts && promptIdx < prompts.length) {
                    entry.query = prompts[promptIdx];
                    entry.isSubagentDispatch = true;
                    if (entry._savedTier) { entry.tier = entry._savedTier; }
                    delete entry._savedTier;
                    promptIdx++;
                }
            } else if (!entry.query) {
                if (toolIdx < turnTools.length) {
                    const names = turnTools[toolIdx];
                    const isAgentCall = names.some(n => n === 'agent' || n === 'sessions_spawn' || n === 'dispatch_agent');
                    if (isAgentCall && prompts && promptIdx < prompts.length) {
                        entry.query = prompts[promptIdx];
                        entry.isSubagentDispatch = true;
                        if (entry._savedTier) { entry.tier = entry._savedTier; }
                        delete entry._savedTier;
                        promptIdx++;
                    } else {
                        entry.query = '→ ' + [...new Set(names)].join(', ');
                    }
                }
                toolIdx++;
            }
            delete entry._savedTier;
        }
    }
}

function _assignByModelCallCount(mainEntries, queries, turnStructure) {
    let turnIndex = 0;
    let posInTurn = 0;

    for (let i = 0; i < mainEntries.length; i++) {
        const turnInfo = turnStructure[turnIndex];
        const turnModelCalls = turnInfo ? turnInfo.modelCalls : 0;

        if (posInTurn === 0) {
            mainEntries[i].query = queries[Math.min(turnIndex, queries.length - 1)];
            posInTurn++;
        } else {
            mainEntries[i].role = 'sub';
            delete mainEntries[i].tier;
            const continuationIdx = posInTurn - 1;
            const turnTools = turnInfo?.tools;
            if (turnTools && continuationIdx < turnTools.length) {
                const names = turnTools[continuationIdx];
                mainEntries[i].query = '→ ' + [...new Set(names)].join(', ');
            }
            posInTurn++;
        }

        if (turnModelCalls > 0 && posInTurn >= turnModelCalls) {
            turnIndex++;
            posInTurn = 0;
        }
    }
}

/**
 * Build a `DashboardData` payload from persisted router stats. Shape
 * mirrors what `ui/src/hooks/useRoutingDashboard.ts` expects so the V2
 * Dashboard tab renders without changing any frontend code.
 */
export function getRouterDashboardData() {
    const statsByProject = loadPersistedStatsFromDisk();

    const projects = [];
    const overall = makeBucket();
    const overallByTier = {};
    const overallByRole = {};
    let overallSessionCount = 0;

    for (const [projectKey, snapshot] of statsByProject.entries()) {
        const records = Array.isArray(snapshot.records) ? snapshot.records : [];
        const sessionMap = new Map();
        for (const record of records) {
            if (record.sessionId && record.sessionId.includes('::sub::')) continue;
            let sessionEntry = sessionMap.get(record.sessionId);
            if (!sessionEntry) {
                sessionEntry = {
                    sessionId: record.sessionId,
                    _projectKey: projectKey,
                    title: lookupSessionTitle(record.sessionId, projectKey) || record.sessionId,
                    provider: record.provider || 'pilotdeck',
                    lastActivity: record.endedAt,
                    userQueries: extractUserQueries(record.sessionId, projectKey),
                    routing: {
                        total: makeBucket(),
                        byTier: {},
                        byScenario: {},
                        byRole: {},
                        byModel: {},
                        requestLog: [],
                        firstSeenAt: Date.parse(record.startedAt) || 0,
                        lastActiveAt: Date.parse(record.endedAt) || 0,
                    },
                };
                sessionMap.set(record.sessionId, sessionEntry);
            }
            const logRole = record.role === 'subagent' ? 'sub' : 'main';
            sessionEntry.routing.requestLog.push({
                ts: Date.parse(record.startedAt) || 0,
                turnId: record.turnId || undefined,
                role: logRole,
                tier: record.tier || record.scenarioType || undefined,
                model: `${record.provider || 'unknown'}/${record.model || 'unknown'}`,
                ...(record.role === 'subagent' ? { query: 'sub-agent' } : {}),
                tokens: (record.usage?.totalTokens ?? (record.usage?.inputTokens || 0) + (record.usage?.outputTokens || 0)),
                cost: record.cost?.total || 0,
                baselineCost: record.baselineCost ?? (record.cost?.total || 0),
                savedCost: (record.baselineCost ?? (record.cost?.total || 0)) - (record.cost?.total || 0),
            });
            mergeRecordIntoSession(sessionEntry.routing, record);
            const ended = Date.parse(record.endedAt) || 0;
            if (ended > (sessionEntry.routing.lastActiveAt || 0)) {
                sessionEntry.routing.lastActiveAt = ended;
                sessionEntry.lastActivity = record.endedAt;
            }
        }

        for (const sessionEntry of sessionMap.values()) {
            _assignQueriesToRequestLog(sessionEntry);
            delete sessionEntry._projectKey;
        }

        const sessions = [...sessionMap.values()];
        const aggregated = {
            total: makeBucket(),
            byTier: {},
            byRole: {},
            sessionCount: sessions.length,
            routedSessionCount: sessions.length,
        };
        for (const session of sessions) {
            addBuckets(aggregated.total, session.routing.total);
            for (const [tier, bucket] of Object.entries(session.routing.byTier)) {
                aggregated.byTier[tier] = aggregated.byTier[tier] || makeBucket();
                addBuckets(aggregated.byTier[tier], bucket);
            }
            for (const [role, bucket] of Object.entries(session.routing.byRole)) {
                aggregated.byRole[role] = aggregated.byRole[role] || makeBucket();
                addBuckets(aggregated.byRole[role], bucket);
            }
        }

        addBuckets(overall, aggregated.total);
        for (const [tier, bucket] of Object.entries(aggregated.byTier)) {
            overallByTier[tier] = overallByTier[tier] || makeBucket();
            addBuckets(overallByTier[tier], bucket);
        }
        for (const [role, bucket] of Object.entries(aggregated.byRole)) {
            overallByRole[role] = overallByRole[role] || makeBucket();
            addBuckets(overallByRole[role], bucket);
        }
        overallSessionCount += sessions.length;

        projects.push({
            name: deriveProjectName(projectKey),
            displayName: deriveProjectDisplayName(projectKey),
            fullPath: projectKey,
            sessions,
            aggregated,
        });
    }

    return {
        projects,
        overall: {
            total: overall,
            byTier: overallByTier,
            byRole: overallByRole,
            projectCount: projects.length,
            sessionCount: overallSessionCount,
        },
        unmatchedSessions: [],
    };
}

function makeBucket() {
    return {
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        totalTokens: 0,
        requestCount: 0,
        estimatedCost: 0,
        baselineCost: 0,
        savedCost: 0,
    };
}

function addBuckets(target, source) {
    target.inputTokens += source.inputTokens || 0;
    target.outputTokens += source.outputTokens || 0;
    target.cacheReadTokens += source.cacheReadTokens || 0;
    target.totalTokens += source.totalTokens || 0;
    target.requestCount += source.requestCount || 0;
    target.estimatedCost += source.estimatedCost || 0;
    if (typeof target.baselineCost !== 'number') target.baselineCost = 0;
    if (typeof target.savedCost !== 'number') target.savedCost = 0;
    target.baselineCost += source.baselineCost || 0;
    target.savedCost += source.savedCost || 0;
}

function mergeRecordIntoSession(routing, record) {
    const usage = record.usage || {};
    const cost = record.cost || {};
    const actualCost = cost.total || 0;
    const baseline = record.baselineCost ?? actualCost;
    const bucket = {
        inputTokens: usage.inputTokens || 0,
        outputTokens: usage.outputTokens || 0,
        cacheReadTokens: usage.cacheReadTokens || 0,
        totalTokens:
            usage.totalTokens ??
            (usage.inputTokens || 0) + (usage.outputTokens || 0),
        requestCount: 1,
        estimatedCost: actualCost,
        baselineCost: baseline,
        savedCost: baseline - actualCost,
    };
    addBuckets(routing.total, bucket);

    const tierKey = record.tier || record.scenarioType || 'default';
    routing.byTier[tierKey] = routing.byTier[tierKey] || makeBucket();
    addBuckets(routing.byTier[tierKey], bucket);

    const scenarioKey = record.scenarioType || 'default';
    routing.byScenario[scenarioKey] = routing.byScenario[scenarioKey] || makeBucket();
    addBuckets(routing.byScenario[scenarioKey], bucket);

    const roleKey = record.resolvedFrom === 'subagent' ? 'sub' : 'main';
    routing.byRole[roleKey] = routing.byRole[roleKey] || makeBucket();
    addBuckets(routing.byRole[roleKey], bucket);

    const modelKey = `${record.provider || 'unknown'}/${record.model || 'unknown'}`;
    routing.byModel[modelKey] = routing.byModel[modelKey] || makeBucket();
    addBuckets(routing.byModel[modelKey], bucket);
}

function isGeneralProject(projectKey) {
    return path.resolve(projectKey) === path.resolve(GENERAL_HOME);
}

function deriveProjectName(projectKey) {
    if (isGeneralProject(projectKey)) return 'general';
    return projectKey
        .replace(/^\/+/, '')
        .replace(/[^A-Za-z0-9._-]+/g, '-');
}

function deriveProjectDisplayName(projectKey) {
    if (isGeneralProject(projectKey)) return 'general';
    const parts = projectKey.split('/').filter(Boolean);
    return parts.length > 0 ? parts[parts.length - 1] : projectKey;
}

/**
 * Per-session stats payload for `/api/ccr/stats/sessions/:id`. Returns
 * `null` when no router activity has been observed for the session yet.
 */
export function getRouterSessionStats(sessionId) {
    const dashboard = getRouterDashboardData();
    for (const project of dashboard.projects) {
        const session = project.sessions.find((s) => s.sessionId === sessionId);
        if (session) {
            return {
                sessionId,
                projectName: project.name,
                routing: session.routing,
            };
        }
    }
    return null;
}

/**
 * Lifetime aggregate suitable for `/api/ccr/stats/summary`.
 */
export function getRouterStatsSummary() {
    const data = getRouterDashboardData();
    const byScenario = {};
    const byProvider = {};
    const byTier = data.overall.byTier;
    for (const project of data.projects) {
        for (const session of project.sessions) {
            for (const [scenario, bucket] of Object.entries(session.routing.byScenario)) {
                byScenario[scenario] = byScenario[scenario] || makeBucket();
                addBuckets(byScenario[scenario], bucket);
            }
            for (const [model, bucket] of Object.entries(session.routing.byModel)) {
                const provider = model.includes('/') ? model.split('/', 1)[0] : model;
                byProvider[provider] = byProvider[provider] || makeBucket();
                addBuckets(byProvider[provider], bucket);
            }
        }
    }
    return {
        lifetime: {
            total: data.overall.total,
            byScenario,
            byProvider,
            byTier,
        },
        lastUpdatedAt: new Date().toISOString(),
    };
}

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
 * @param {(name: string, payload: unknown) => void} [forwardGlobalNotification]
 */
export function createAlwaysOnTurnEventForwarder(forwardFrame, forwardGlobalNotification) {
    const knownSessions = new Set();

    return (name, payload) => {
        if (name === 'config_changed' || name === 'worktree_created' || name === 'worktree_removed') {
            forwardGlobalNotification?.(name, payload);
            return;
        }
        if (name !== 'always-on:turn-event') return;
        const { sessionKey, channelKey, event } = payload ?? {};
        if (!sessionKey || !event) return;

        const provider = 'pilotdeck';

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
            aoState.tokenBudget = tokenBudgetFromEvent(event);
        }
        const aoState = ensureSessionState(sessionKey, '', channelKey || 'web');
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
 * @param {(name: string, payload: unknown) => void} [forwardGlobalNotification]
 */
export function registerAlwaysOnNotificationForwarding(clients, forwardToSessionWatchers, forwardGlobalNotification) {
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
    const onNotification = createAlwaysOnTurnEventForwarder(forwardFrame, forwardGlobalNotification);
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
    await reconnectActiveInteractionsAfterGatewayReconnect(gw);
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

/** Pass the original generic-dialog protocol through without settling it locally. */
export async function userDialogCommandViaGateway(data, {getGateway = ensureGateway} = {}) {
    const method = {
        'user-dialog-list': 'listUserDialogs',
        'user-dialog-claim': 'claimUserDialog',
        'user-dialog-release': 'releaseUserDialog',
        'user-dialog-respond': 'respondUserDialog',
    }[data.type];
    if (!method || typeof data.sessionId !== 'string' || !data.sessionId.trim()) {
        throw Object.assign(new Error('A dialog command and sessionId are required.'), {code: 'INVALID_USER_DIALOG_COMMAND'});
    }
    const release = gatewayChatOperations.admit();
    if (!release) throw Object.assign(new Error('Web Gateway operations are shutting down.'), {code: 'WEB_SHUTTING_DOWN'});
    try {
        const gateway = await getGateway();
        if (typeof gateway[method] !== 'function') {
            throw Object.assign(new Error('Gateway does not support generic dialogs.'), {code: 'USER_DIALOG_UNAVAILABLE'});
        }
        return await gateway[method]({
            sessionKey: data.sessionId,
            ...(data.projectKey !== undefined ? {projectKey: data.projectKey} : {}),
            ...(method !== 'listUserDialogs' ? {requestId: data.requestId} : {}),
            ...(method === 'claimUserDialog' && data.ttlMs !== undefined ? {ttlMs: data.ttlMs} : {}),
            ...(data.leaseId !== undefined && method !== 'listUserDialogs' ? {leaseId: data.leaseId} : {}),
            ...(method === 'respondUserDialog' ? {wait: data.wait, result: data.result} : {}),
        });
    } finally {release();}
}
