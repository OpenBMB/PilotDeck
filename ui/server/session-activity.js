import { sessionAttention } from './session-notifications.js';

// Keep progress safe for all of the owner's windows, including a desktop
// overlay. No free-form model output, tool arguments, filenames or commands.
const toolPhases = new Map(Object.entries({
    web_search: 'searching', web_fetch: 'browsing', read: 'reading', read_skill: 'reading',
    grep: 'finding', glob: 'finding', edit: 'editing', edit_notebook: 'editing', write: 'writing',
    bash: 'executing', execute_code: 'executing', todowrite: 'planning', todoread: 'planning',
    task: 'delegating', generate_image: 'image', edit_image: 'image', generate_video: 'video',
}));

function progressPhase(frame) {
    if (frame.kind === 'tool_use') return toolPhases.get(String(frame.toolName).toLowerCase()) || 'tool';
    if (frame.kind === 'agent_activity' && frame.phase === 'file_input') return 'writing';
    if (frame.kind === 'status' && frame.retryProgress) return 'retrying';
    if (frame.kind === 'status' && frame.text === 'compacting') return 'compacting';
    if (frame.kind === 'status' && frame.text === 'model_request_started') return 'analyzing';
}

function progressFor(previous, frame, phase) {
    let checklist = previous?.checklist;
    if (frame.kind === 'tool_result' && !frame.isError && frame.checklist !== undefined) {
        const { done, total } = frame.checklist ?? {};
        if (frame.checklist === null) checklist = undefined;
        else if (Number.isSafeInteger(done) && Number.isSafeInteger(total) && done >= 0 && total > 0 && done <= total) {
            checklist = { done, total };
        }
    }
    phase ||= previous?.phase || 'starting';
    if (previous?.phase === phase && previous.checklist?.total === checklist?.total &&
        previous.checklist?.done === checklist?.done) return previous;
    const now = Date.now();
    return { phase, startedAt: previous?.startedAt ?? now, updatedAt: now, ...(checklist ? { checklist } : {}) };
}

/** Background quick chat is submitted by an authenticated socket. Keep its
 * own model receipt, but send chat content only to watchers of the new session. */
export function backgroundChatWriter(userId, origin, broadcastActivity, forwardToWatchers) {
    return {
        send(frame) {
            if (frame.type === 'model-selection-saved' || !frame.sessionId) {
                origin.send(frame);
                return;
            }
            broadcastActivity(frame, userId);
            forwardToWatchers(frame.sessionId, frame, userId);
        },
    };
}

/** Lightweight sidebar metadata; never broadcast chat content to unrelated views. */
export function createSessionActivityRegistry() {
    const users = new Map();
    const pendingRequests = new Map();
    let revision = 0;
    return {
        remove(userId, sessionId) { users.get(userId)?.delete(sessionId); pendingRequests.delete(JSON.stringify([userId, sessionId])); },
        snapshot(userId) {
            return [...(users.get(userId)?.values() || [])];
        },
        receive(userId, frame) {
            const sessionId = frame?.sessionId;
            if (typeof sessionId !== 'string' || !sessionId || frame.isSubagentDetail || frame.parentToolUseId ||
                frame.isSubagentContainer || sessionId.includes('::sub::')) return null;
            const sessions = users.get(userId) || new Map();
            const previous = sessions.get(sessionId);
            const startsRun = (frame.kind === 'status' && frame.text === 'started') || (frame.kind === 'text' && frame.role === 'user');
            const phase = previous?.processing && progressPhase(frame);
            if (!previous && frame.kind === 'permission_cancelled') return null;
            if (previous?.runId && frame.runId && previous.runId !== frame.runId && !startsRun) return null;
            const key = JSON.stringify([userId, sessionId]);
            const pending = new Map(pendingRequests.get(key) || []);
            if (startsRun && frame.runId !== previous?.runId) pending.clear();
            let runId = frame.runId;
            let processing;
            let completedRunId = previous?.completedRunId;
            const attention = sessionAttention(frame);
            if (frame.kind === 'status' && frame.text === 'started') processing = true;
            else if (frame.kind === 'text' && frame.role === 'user') processing = true;
            else if (frame.kind === 'complete') {
                if (previous?.processing && runId && previous.runId && runId !== previous.runId) return null;
                processing = false;
                if (frame.finishReason === 'completed' && frame.success !== false) completedRunId = runId || frame.id;
            } else if (frame.kind === 'interrupted' || (frame.kind === 'error' && frame.terminal !== false)) {
                if (previous?.runId && runId && previous.runId !== runId) return null;
                processing = false;
            } else if (frame.type === 'input-queue-state') {
                const sending = frame.items?.find(item => ['submitting', 'dispatching'].includes(item.status));
                if (sending) { processing = true; runId = sending.runId || sending.id; }
                else if (frame.items?.some(item => ['failed', 'delivery_uncertain'].includes(item.status) && item.id === previous?.runId)) processing = false;
                else return null;
            } else if (phase || attention || frame.kind === 'permission_cancelled' ||
                (frame.kind === 'tool_result' && (pending.size || (previous?.processing && frame.checklist !== undefined)))) {
                processing = previous?.processing ?? true;
            }
            else return null;
            // Replayed start/user frames must not resurrect a completed turn.
            runId ||= previous?.runId;
            if (processing && previous && !previous.processing && runId === previous.runId) return null;
            if (attention && ['question', 'approval'].includes(attention.kind)) {
                pending.set(frame.requestId || frame.toolCallId || frame.id, { kind: attention.kind, toolId: frame.toolCallId });
            }
            if (frame.kind === 'permission_cancelled') pending.delete(frame.requestId);
            if (frame.kind === 'tool_result' && frame.toolId) {
                for (const [id, request] of pending) if (request.toolId === frame.toolId) pending.delete(id);
            }
            if (!processing) pending.clear();
            if (pending.size) pendingRequests.set(key, pending); else pendingRequests.delete(key);
            const waitingFor = [...pending.values()].some(request => request.kind === 'question') ? 'question' : pending.size ? 'approval' : null;
            const attentionId = attention?.id || previous?.attentionId;
            const progress = processing ? progressFor(previous?.runId === runId ? previous?.progress : undefined, frame, phase) : undefined;
            if (previous && previous.processing === processing && previous.runId === runId && previous.completedRunId === completedRunId && previous.attentionId === attentionId && previous.waitingFor === waitingFor && previous.progress === progress) return null;
            const attentionAt = attention && attention.id !== previous?.attentionId ? frame.timestamp || new Date().toISOString() : previous?.attentionAt;
            const activity = {sessionId, runId, processing, waitingFor, completedRunId, attentionId, attentionAt, progress, revision: ++revision};
            sessions.delete(sessionId);
            sessions.set(sessionId, activity);
            if (sessions.size > 2048) {
                // Never evict running tasks; terminal records are only reconnect hints.
                const oldest = [...sessions].find(([, item]) => !item.processing);
                if (oldest) sessions.delete(oldest[0]);
            }
            users.set(userId, sessions);
            return activity;
        },
    };
}

/** Background turns have no originating socket; resolve the instance owner,
 * record activity even with no watchers, and keep full frames session-scoped. */
export function createBackgroundSessionForwarder({ getUserId, broadcastActivity, forwardToWatchers }) {
    return (sessionId, frame) => {
        const userId = getUserId();
        if (userId === undefined || userId === null) return;
        broadcastActivity(frame, userId);
        forwardToWatchers(sessionId, frame, userId);
    };
}
