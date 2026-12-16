import { afterAll, expect, it, vi } from 'vitest';
const mock = await vi.hoisted(async () => {
    const { mkdtempSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const previousHome = process.env.PILOT_HOME;
    const home = mkdtempSync(join(tmpdir(), 'pilotdeck-sending-'));
    process.env.PILOT_HOME = home;
    return { gateway: null, home, previousHome };
});
vi.mock('./services/gatewayConnectionCache.js', () => ({ createGatewayConnectionCache: () => ({ get: async () => mock.gateway, invalidate: () => {} }) }));
import { abortViaGateway, enqueueInputViaGateway, gatewayEventToFrames, getInputQueueStateViaGateway, serializeQueuedInputForStorage, runChatViaGateway, createAlwaysOnTurnEventForwarder, grantSessionPermissionViaGateway, steerQueuedInputViaGateway } from './pilotdeck-bridge.js';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { randomUUID } from 'node:crypto';
import { createRequestContextMiddleware, withAuthenticatedRequest } from './middleware/requestContext.js';
import { anonymousRequestId, withRequestContext } from '../../src/network/requestContext.js';
import { requestLimiters } from './middleware/rateLimits.js';
import { backgroundChatWriter, createSessionActivityRegistry } from './session-activity.js';
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
const item = id => ({ id, runId: id, command: 'fixture', displayText: id, options: { projectPath: '/tmp/sending-project' } });

it('does not acknowledge a stop deadline as a successful completion', async () => {
    const abortTurn = vi.fn().mockRejectedValueOnce(Object.assign(new Error('Still stopping'), { code: 'STOP_PENDING' }));
    mock.gateway = { abortTurn };
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
        expect(await abortViaGateway('web:s_stop', 'target')).toEqual({ status: 'pending', runId: 'target' });
        abortTurn.mockRejectedValueOnce(new Error('Gateway disconnected'));
        expect(await abortViaGateway('web:s_stop', 'target')).toEqual({ status: 'failed', runId: 'target' });
        expect(abortTurn).toHaveBeenCalledWith({ sessionKey: 'web:s_stop', runId: 'target' });
    } finally { warn.mockRestore(); }
});

it('does not submit a stopped turn when preflight finishes later', async () => {
    const ready = deferred(), sid = 'web:s_preflight';
    mock.gateway = { abortTurn: vi.fn(), submitTurn: vi.fn() };
    const writer = { send() {} };
    const submission = runChatViaGateway('send', { sessionId: sid, projectPath: '/tmp/fixture', runId: 'early' },
        writer, 'pilotdeck', { getGateway: () => ready.promise });
    const result = await abortViaGateway(sid, 'early', writer);
    ready.resolve(mock.gateway);
    await submission;
    expect(result.status).toBe('completed');
    expect(mock.gateway.submitTurn).not.toHaveBeenCalled();
});

it('preserves the Gateway grant acknowledgement for a scheduled task conversation', async () => {
    const entry = 'bash:printf:*';
    const grantSessionPermission = vi.fn().mockResolvedValue({ granted: true, entry });
    mock.gateway = { grantSessionPermission };

    expect(await grantSessionPermissionViaGateway('cron:fixture', entry)).toEqual({ granted: true, entry });
    expect(grantSessionPermission).toHaveBeenCalledWith({ sessionKey: 'cron:fixture', entry });
    expect(await grantSessionPermissionViaGateway('new-session-fixture', entry)).toEqual({ granted: false });
    grantSessionPermission.mockResolvedValueOnce({ granted: false });
    expect(await grantSessionPermissionViaGateway('cron:fixture', entry)).toEqual({ granted: false });
});

it('serializes authenticated HTTP attribution before crossing the gateway boundary', async () => {
    const calls = [];
    const gateway = {
        async *submitTurn(input) {
            // JSON serialization models the separate gateway process: only explicit
            // wire fields survive, regardless of the caller's AsyncLocalStorage.
            calls.push(JSON.parse(JSON.stringify(input)));
            yield { type: 'input_accepted', runId: input.runId };
            yield { type: 'turn_completed', runId: input.runId, finishReason: 'completed', usage: {} };
        },
    };
    const app = express();
    app.use(requestLimiters.ingress);
    app.use(express.json());
    app.use(createRequestContextMiddleware());
    app.use((req, res, next) => {
        req.user = { id: req.headers['test-auth-user'] };
        return withAuthenticatedRequest(req, res, next);
    });
    app.post('/generate', async (req, res) => {
        await runChatViaGateway('Generate a commit message', { projectPath: '/tmp/http-project', runId: req.body.runId },
            { send() {} }, 'pilotdeck', { getGateway: async () => { await new Promise(r => setTimeout(r, 5)); return gateway; } });
        res.end();
    });
    const server = await new Promise(resolve => { const server = app.listen(0, '127.0.0.1', () => resolve(server)); });
    const requests = ['alice', 'bob'].map(user => ({ user, runId: randomUUID(), requestId: randomUUID(), deviceId: randomUUID() }));
    try {
        await Promise.all(requests.map(async request => {
            const response = await fetch(`http://127.0.0.1:${server.address().port}/generate`, { method: 'POST', headers: {
                'content-type': 'application/json', 'test-auth-user': request.user,
                'x-pilotdeck-user-id': 'f'.repeat(32), 'x-pilotdeck-request-id': request.requestId,
                'x-pilotdeck-device-id': request.deviceId, 'x-pilotdeck-version': '2026.10.29',
            }, body: JSON.stringify({ runId: request.runId, requestContext: { userId: 'attacker' } }) });
            expect(response.status).toBe(200);
        }));
        for (const request of requests) expect(calls.find(call => call.runId === request.runId)?.requestContext).toEqual({
            userId: anonymousRequestId('user', request.user), deviceId: request.deviceId,
            clientVersion: '2026.10.29', parentRequestId: request.requestId,
        });
    } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});

it('preserves per-message attribution through delayed queue dispatch', async () => {
    const calls = [];
    mock.gateway = {
        getActiveTurnSnapshot: async () => ({ active: false, events: [] }),
        async *submitTurn(input) {
            calls.push(input.requestContext);
            yield { type: 'input_accepted', runId: input.runId };
            yield { type: 'turn_completed', runId: input.runId, finishReason: 'completed', usage: {} };
        },
    };
    const requestContext = { userId: 'a'.repeat(32), deviceId: 'device-a', parentRequestId: 'request-a' };
    const queued = item('context');
    queued.options.requestContext = requestContext;
    await withRequestContext({ userId: 'b'.repeat(32), parentRequestId: 'unrelated-request', clientVersion: 'unrelated-version' },
        () => enqueueInputViaGateway('web:context-queue', queued, { send() {} }));
    await vi.waitFor(() => expect(calls).toEqual([requestContext]));
});
afterAll(async () => {
    if (mock.previousHome === undefined) delete process.env.PILOT_HOME;
    else process.env.PILOT_HOME = mock.previousHome;
    await rm(mock.home, { recursive: true, force: true });
});
it('shows idle input as sending, preserves concurrent input order, and removes each send only on acceptance', async () => {
    const acceptance = deferred(), completion = deferred(); const calls = [], frames = [];
    mock.gateway = {
        getActiveTurnSnapshot: async () => ({ active: false, events: [] }),
        async *submitTurn(input) {
            calls.push(input.runId);
            if (calls.length === 1) await acceptance.promise;
            yield { type: 'input_accepted', runId: input.runId };
            if (calls.length === 1) await completion.promise;
            yield { type: 'turn_completed', runId: input.runId, finishReason: 'completed', usage: {} };
        },
    };
    const sid = 'web:s_sending', writer = { send: frame => frames.push(structuredClone(frame)) };
    const first = await enqueueInputViaGateway(sid, item('first'), writer);
    expect(first.state.items[0].status).toBe('submitting');
    await vi.waitFor(() => expect(calls).toEqual(['first']));
    expect((await getInputQueueStateViaGateway(sid)).items[0].status).toBe('dispatching');
    const second = await enqueueInputViaGateway(sid, item('second'), writer);
    expect(second.state.items[1].status).toBe('queued');
    mock.gateway.abortTurn = vi.fn();
    expect((await abortViaGateway(sid, 'previous', writer)).status).toBe('stale');
    expect(mock.gateway.abortTurn).not.toHaveBeenCalled();
    expect((await getInputQueueStateViaGateway(sid)).paused).toBe(false);
    acceptance.resolve();
    await vi.waitFor(async () => expect((await getInputQueueStateViaGateway(sid)).items.map(x => x.id)).toEqual(['second']));
    expect(calls).toEqual(['first']);
    completion.resolve();
    await vi.waitFor(async () => expect((await getInputQueueStateViaGateway(sid)).items).toEqual([]));
    expect(calls).toEqual(['first', 'second']);
    expect(frames.filter(x => x.type === 'session-input-accepted').map(x => x.runId)).toEqual(['first', 'second']);
    expect(frames.filter(x => x.role === 'user').map(x => x.queueItemId)).toEqual(['first', 'second']);
});
it('converts a provisional send to a real queue item if the gateway discovers another active client', async () => {
    const snapshot = deferred();
    mock.gateway = { getActiveTurnSnapshot: () => snapshot.promise, submitTurn: vi.fn() };
    const sid = 'web:s_remote_busy';
    expect((await enqueueInputViaGateway(sid, item('remote'), { send() {} })).state.items[0].status).toBe('submitting');
    snapshot.resolve({ active: true, runId: 'other-client', events: [] });
    await vi.waitFor(async () => expect((await getInputQueueStateViaGateway(sid)).items[0].status).toBe('queued'));
    expect(mock.gateway.submitTurn).not.toHaveBeenCalled();
});
it('retains failed sends for recovery and treats only actually dispatched inputs as uncertain on restart', async () => {
    mock.gateway = {
        getActiveTurnSnapshot: async () => ({ active: false, events: [] }),
        async *submitTurn() { yield { type: 'error', message: 'Rejected before acceptance' }; },
    };
    const sid = 'web:s_rejected';
    await enqueueInputViaGateway(sid, item('rejected'), { send() {} });
    await vi.waitFor(async () => expect(await getInputQueueStateViaGateway(sid)).toMatchObject({ paused: true, items: [{ id: 'rejected', status: 'failed' }] }));
    expect(serializeQueuedInputForStorage({ ...item('checking'), status: 'submitting' }).status).toBe('queued');
    expect(serializeQueuedInputForStorage({ ...item('sent'), status: 'dispatching' }).status).toBe('delivery_uncertain');
});

it.each([false, true])('acknowledges a retry after execution without dispatching again (restart=%s)', async restart => {
    const calls = [], frames = [];
    mock.gateway = {
        getActiveTurnSnapshot: async () => ({ active: false, events: [] }),
        async *submitTurn(input) {
            calls.push(input.runId);
            yield { type: 'input_accepted', runId: input.runId };
            yield { type: 'turn_completed', runId: input.runId, finishReason: 'completed', usage: {} };
        },
    };
    const sid = `web:s_retry_${restart}`, writer = {send: frame => frames.push(frame)};
    const first = item(`accepted-${restart}`);
    await enqueueInputViaGateway(sid, first, writer);
    await vi.waitFor(() => expect(frames.some(frame => frame.kind === 'complete')).toBe(true));
    let enqueue = enqueueInputViaGateway;
    if (restart) {
        vi.resetModules();
        enqueue = (await import('./pilotdeck-bridge.js')).enqueueInputViaGateway;
    }
    const retry = await enqueue(sid, first, writer);
    expect(retry).toMatchObject({ok: true, state: {items: []}});
    expect(calls).toEqual([first.id]);
    await enqueue(sid, {...first, id: first.id + '-new', runId: first.id + '-new'}, writer);
    await vi.waitFor(() => expect(calls).toEqual([first.id, first.id + '-new']));
});


it('uses the resulting plan from Gateway, excluding cancelled steps and private todo text', () => {
    const activity = createSessionActivityRegistry();
    const forward = event => {
        const [frame] = gatewayEventToFrames({ ...event, runId: 'run' }, 'session', 'pilotdeck');
        return activity.receive('owner', frame);
    };
    forward({ type: 'turn_started' });
    const start = forward({ type: 'tool_call_started', name: 'todo_write', toolCallId: 't1',
        argsPreview: JSON.stringify({ todos: [{ status: 'completed' }] }) });
    expect(start.progress.phase).toBe('planning');
    expect(start.progress.checklist).toBeUndefined();
    const todos = ['completed', 'in_progress', 'pending', 'cancelled'].map(status => ({ status, content: 'private' }));
    const result = forward({ type: 'tool_call_finished', ok: true, toolName: 'todo_write', toolCallId: 't1',
        data: { todos }, resultPreview: 'private' });
    expect(result.progress.checklist).toEqual({ done: 1, total: 3 });
    expect(JSON.stringify(result)).not.toContain('private');
    const read = forward({ type: 'tool_call_started', name: 'read_file', toolCallId: 't2' });
    expect(read.progress).toMatchObject({ phase: 'reading', checklist: { done: 1, total: 3 } });
});

it.each([true, false])('routes background chat results without taking over the foreground session (accepted: %s)', async accepted => {
    const activity = createSessionActivityRegistry();
    const foreground = [], watched = [];
    const writer = backgroundChatWriter('owner', { send: frame => foreground.push(frame) },
        (frame, owner) => activity.receive(owner, frame),
        (id, frame, owner) => watched.push({ id, frame, owner }));
    const runId = randomUUID();
    const gateway = {
        async *submitTurn() {
            yield { type: 'input_accepted', runId };
            yield { type: 'turn_completed', runId, finishReason: 'completed', usage: {} };
        },
    };
    const result = await runChatViaGateway('Background test', { projectPath: '/tmp/sending-project', runId },
        writer, 'pilotdeck', { getGateway: async () => {
            if (!accepted) throw new Error('Gateway unavailable');
            return gateway;
        } });
    expect(result.inputAccepted).toBe(accepted);
    expect(foreground).toEqual([]);
    expect(watched[0]).toMatchObject({ id: result.sessionKey, owner: 'owner', frame: { kind: 'session_created' } });
    expect(activity.snapshot('owner')).toMatchObject([{
        sessionId: result.sessionKey, processing: false, attentionId: accepted ? runId : `error:${runId}`,
    }]);
});

it('assigns a real ID before startup failure without acknowledging the input', async () => {
    const frames = [];
    const result = await runChatViaGateway('fixture', { projectPath: '/tmp/sending-project', runId: 'failed-start' },
        { send: frame => frames.push(frame) }, 'pilotdeck', {
            getGateway: async () => { throw new Error('Gateway unavailable'); },
        });
    expect(frames.find(frame => frame.kind === 'session_created')?.newSessionId).toBe(result.sessionKey);
    expect(frames.some(frame => frame.kind === 'error' && frame.terminal === true && frame.sessionId === result.sessionKey)).toBe(true);
    expect(frames.some(frame => frame.type === 'session-input-accepted')).toBe(false);
});

it('announces a first conversation while startup is delayed and acknowledges only accepted input', async () => {
    const startup = deferred();
    const frames = [];
    const gateway = {
        async *submitTurn(input) {
            yield { type: 'input_accepted', runId: input.runId };
            yield { type: 'turn_completed', runId: input.runId, finishReason: 'completed', usage: {} };
        },
    };
    const turn = runChatViaGateway('First message', { projectPath: '/tmp/sending-project', runId: 'delayed-start' },
        { send: frame => frames.push(frame) }, 'pilotdeck', { getGateway: () => startup.promise });
    const announcedSession = frames.find(frame => frame.kind === 'session_created')?.newSessionId;
    expect(announcedSession).toMatch(/^web[:-]s_/);
    expect(frames.some(frame => frame.type === 'session-input-accepted')).toBe(false);
    startup.resolve(gateway);
    const result = await turn;
    expect(result.sessionKey).toBe(announcedSession);
    expect(result.inputAccepted).toBe(true);
    expect(frames.filter(frame => frame.type === 'session-input-accepted')).toHaveLength(1);
});

it('ends a General send when workspace preflight fails before input acceptance', async () => {
    const previousRoot = process.env.WORKSPACES_ROOT;
    process.env.WORKSPACES_ROOT = mock.home;
    const frames = [];
    const gateway = { submitTurn: vi.fn() };
    try {
        const result = await runChatViaGateway('fixture', { projectPath: mock.home, runId: 'workspace-failed-start' },
            { send: frame => frames.push(frame) }, 'pilotdeck', { getGateway: async () => gateway });
        expect(frames.find(frame => frame.kind === 'session_created')?.newSessionId).toBe(result.sessionKey);
        expect(frames.find(frame => frame.kind === 'error')).toMatchObject({
            terminal: true, sessionId: result.sessionKey, runId: 'workspace-failed-start',
            content: 'General workspace must be separate from PILOT_HOME.',
        });
        expect(frames.some(frame => frame.type === 'session-input-accepted')).toBe(false);
        expect(gateway.submitTurn).not.toHaveBeenCalled();
    } finally {
        if (previousRoot === undefined) delete process.env.WORKSPACES_ROOT;
        else process.env.WORKSPACES_ROOT = previousRoot;
    }
});

it.each(['general', 'PilotDeck'])('uses the new cwd for existing and new General conversations after migrating %s', async legacyName => {
    const previousRoot = process.env.WORKSPACES_ROOT;
    const root = await mkdtemp(path.join(os.tmpdir(), 'pilotdeck-general-turn-'));
    const legacy = path.join(root, legacyName);
    const current = path.join(root, 'PilotDeckGeneral');
    const sessionId = `web:general-migration-${randomUUID()}`;
    const reads = [], frames = [];
    await mkdir(legacy);
    if (legacyName === 'PilotDeck') await writeFile(path.join(legacy, '.pilotdeck-workspace'), JSON.stringify({ product: 'PilotDeck', version: 1, id: 'old-workspace' }));
    await writeFile(path.join(legacy, 'report.md'), 'report from an earlier conversation');
    process.env.WORKSPACES_ROOT = root;
    const gateway = {
        async *submitTurn(input) {
            reads.push({ cwd: input.workspaceCwd, report: await readFile(path.join(input.workspaceCwd, 'report.md'), 'utf8') });
            yield { type: 'input_accepted', runId: input.runId };
            yield { type: 'turn_completed', runId: input.runId, finishReason: 'completed', usage: {} };
        },
    };
    try {
        const result = await runChatViaGateway('Read report.md', {
            projectPath: mock.home, sessionId, workspaceCwd: legacy,
        }, { send: frame => frames.push(frame) }, 'pilotdeck', { getGateway: async () => gateway });
        expect(result).toMatchObject({ sessionKey: sessionId, inputAccepted: true, sawTurnCompleted: true });
        expect(reads).toEqual([{ cwd: current, report: 'report from an earlier conversation' }]);
        const newConversation = await runChatViaGateway('Read report.md again', {
            projectPath: mock.home, workspaceCwd: legacy,
        }, { send: frame => frames.push(frame) }, 'pilotdeck', { getGateway: async () => gateway });
        expect(newConversation).toMatchObject({ inputAccepted: true, sawTurnCompleted: true });
        expect(reads).toHaveLength(2);
        expect(reads[1]).toEqual({ cwd: current, report: 'report from an earlier conversation' });
        expect(frames.some(frame => frame.kind === 'error')).toBe(false);
        expect(await readFile(path.join(legacy, 'report.md'), 'utf8')).toBe('report from an earlier conversation');
    } finally {
        if (previousRoot === undefined) delete process.env.WORKSPACES_ROOT;
        else process.env.WORKSPACES_ROOT = previousRoot;
        expect(path.dirname(root)).toBe(path.resolve(os.tmpdir()));
        await rm(root, { recursive: true, force: true });
    }
});

it('applies task guidance exactly once and dispatches queued replies after a background run has released admission', async () => {
    let active = true;
    const calls = [], frames = [];
    mock.gateway = {
        getActiveTurnSnapshot: async () => ({ active, runId: active ? 'scheduled-run' : undefined, events: [] }),
        steerTurn: vi.fn(async () => ({ accepted: true })),
        async *submitTurn(input) {
            calls.push(input);
            yield { type: 'input_accepted', runId: input.runId };
            yield { type: 'turn_completed', runId: input.runId, finishReason: 'completed', usage: {} };
        },
    };
    const sid = 'cron:dialog-guidance';
    const forward = createAlwaysOnTurnEventForwarder((_session, frame) => frames.push(frame));
    const emit = event => forward('always-on:turn-event', { sessionKey: sid, channelKey: 'cron', event: { runId: 'scheduled-run', ...event } });
    emit({ type: 'agent_status', event: 'cron_input', detail: { projectKey: '/tmp/sending-project', message: 'Scheduled work' } });
    await enqueueInputViaGateway(sid, item('guidance'), { send: frame => frames.push(frame) });
    expect((await steerQueuedInputViaGateway(sid, 'guidance', { send: frame => frames.push(frame) })).ok).toBe(true);
    expect(mock.gateway.steerTurn).toHaveBeenCalledWith(expect.objectContaining({ sessionKey: sid, runId: 'scheduled-run' }));
    emit({ type: 'steer_applied', itemId: 'guidance', text: 'Use verified sources' });
    expect((await getInputQueueStateViaGateway(sid)).items).toEqual([]);
    await enqueueInputViaGateway(sid, item('followup'), { send: frame => frames.push(frame) });
    emit({ type: 'turn_completed', finishReason: 'completed', usage: {} });
    expect(calls).toHaveLength(0);
    active = false;
    emit({ type: 'agent_status', event: 'cron_settled', detail: { finishReason: 'completed' } });
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({ sessionKey: sid, runId: 'followup' });
    expect((await getInputQueueStateViaGateway(sid)).items).toEqual([]);
    expect(frames.filter(frame => frame.role === 'user' && frame.queueItemId === 'guidance')).toHaveLength(1);
});

it('retains unapplied task guidance in a paused queue when background execution fails', async () => {
    mock.gateway = { getActiveTurnSnapshot: async () => ({ active: false, events: [] }), submitTurn: vi.fn() };
    const sid = 'cron:failed-guidance';
    const forward = createAlwaysOnTurnEventForwarder(() => {});
    const emit = event => forward('always-on:turn-event', { sessionKey: sid, channelKey: 'cron', event: { runId: 'failed-run', ...event } });
    emit({ type: 'agent_status', event: 'cron_input', detail: { projectKey: '/tmp/sending-project', message: 'Scheduled work' } });
    await enqueueInputViaGateway(sid, item('retained-guidance'), { send() {} });
    emit({ type: 'agent_status', event: 'cron_settled', detail: { finishReason: 'error' } });
    const queue = await getInputQueueStateViaGateway(sid);
    expect(queue).toMatchObject({ paused: true, pauseReason: 'previous_turn_failed' });
    expect(queue.items.map(item => item.id)).toEqual(['retained-guidance']);
    expect(mock.gateway.submitTurn).not.toHaveBeenCalled();
});
