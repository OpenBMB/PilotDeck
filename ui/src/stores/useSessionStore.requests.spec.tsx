// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NormalizedMessage } from './useSessionStore';
import { useSessionStore } from './useSessionStore';

const mocks = vi.hoisted(() => ({
  authenticatedFetch: vi.fn(),
  readAgentStatusErrorFromResponse: vi.fn(),
}));

vi.mock('../utils/api', () => ({
  authenticatedFetch: mocks.authenticatedFetch,
  readAgentStatusErrorFromResponse: mocks.readAgentStatusErrorFromResponse,
}));

type TestResponse = {
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
};

function response(body: unknown, ok = true, status = ok ? 200 : 503): TestResponse {
  return {
    ok,
    status,
    json: async () => body,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((next) => {
    resolve = next;
  });
  return { promise, resolve };
}

function serverMessage(id: string, content: string): NormalizedMessage {
  return {
    id,
    sessionId: 'session-1',
    timestamp: '2026-08-04T00:00:00.000Z',
    provider: 'pilotdeck',
    kind: 'text',
    role: 'assistant',
    content,
  };
}

function userMessage(
  id: string,
  content: string,
  timestamp: string,
  overrides: Partial<NormalizedMessage> = {},
): NormalizedMessage {
  return {
    ...serverMessage(id, content),
    timestamp,
    role: 'user',
    ...overrides,
  };
}

describe('useSessionStore last-turn replacement', () => {
  afterEach(cleanup);

  it('accepts an authoritative empty restore history and clears stale realtime/activity rows', async () => {
    mocks.authenticatedFetch.mockResolvedValue(response({ messages: [], total: 0, hasMore: false }));
    const { result } = renderHook(() => useSessionStore());
    const slot = result.current.getSlot('session-1');
    slot.serverMessages = [serverMessage('abandoned-answer', 'old answer')];
    slot.realtimeMessages = [serverMessage('live-answer', 'old live answer')];
    slot.activityMessages = [serverMessage('activity', 'old activity')];
    await act(async () => { await result.current.refreshFromServer('session-1', { afterRestore: true }); });
    expect(result.current.getMessages('session-1')).toEqual([]);
    expect(result.current.getSessionSlot('session-1')?.activityMessages).toEqual([]);
  });

  it('drops the discarded tail and inserts the edited user message', () => {
    const { result } = renderHook(() => useSessionStore());
    const slot = result.current.getSlot('session-1');
    slot.serverMessages = [
      userMessage('first-user', 'First request', '2026-08-04T00:00:00.000Z', { turnId: 'turn-1' }),
      serverMessage('first-answer', 'First answer'),
      userMessage('old-user', 'Old request', '2026-08-04T00:01:00.000Z', { turnId: 'turn-2' }),
      { ...serverMessage('old-answer', 'Old answer'), turnId: 'turn-2' },
    ];
    slot.serverMessages[1] = { ...slot.serverMessages[1], turnId: 'turn-1' };
    slot.realtimeMessages = [{
      ...serverMessage('old-tool', 'tool output'),
      kind: 'tool_result',
      turnId: 'turn-2',
    }];
    slot.activityMessages = [{
      ...serverMessage('old-activity', 'working'),
      kind: 'agent_activity',
      parentRunId: 'turn-2',
    }];

    act(() => {
      result.current.replaceLastTurn('session-1', 'turn-2', {
        ...userMessage('local-new-turn', 'Corrected request', '2026-08-04T00:02:00.000Z'),
        runId: 'turn-3',
        turnId: 'turn-3',
      });
    });

    const updated = result.current.getSessionSlot('session-1');
    expect(updated?.serverMessages.map((message) => message.id)).toEqual(['first-user', 'first-answer']);
    expect(updated?.realtimeMessages.map((message) => message.id)).toEqual(['local-new-turn']);
    expect(updated?.activityMessages).toEqual([]);
    expect(updated?.merged.at(-1)).toMatchObject({
      role: 'user',
      content: 'Corrected request',
      turnId: 'turn-3',
    });
  });

  it('keeps the previous response when a discarded-turn status row is ordered early', () => {
    const { result } = renderHook(() => useSessionStore());
    const slot = result.current.getSlot('session-1');
    slot.serverMessages = [
      userMessage('first-user', 'First request', '2026-08-04T00:00:00.000Z', { turnId: 'turn-1' }),
      {
        ...serverMessage('early-status', 'Working'),
        kind: 'status',
        turnId: 'turn-2',
      },
      { ...serverMessage('first-thinking', 'First reasoning'), kind: 'thinking', turnId: 'turn-1' },
      { ...serverMessage('first-answer', 'First answer'), turnId: 'turn-1' },
      userMessage('old-user', 'Old request', '2026-08-04T00:01:00.000Z', { turnId: 'turn-2' }),
      { ...serverMessage('old-answer', 'Old answer'), turnId: 'turn-2' },
    ];

    act(() => {
      result.current.replaceLastTurn('session-1', 'turn-2', {
        ...userMessage('local-new-turn', 'Corrected request', '2026-08-04T00:02:00.000Z'),
        runId: 'turn-3',
        turnId: 'turn-3',
      });
    });

    const updated = result.current.getSessionSlot('session-1');
    expect(updated?.serverMessages.map((message) => message.id)).toEqual([
      'first-user',
      'first-thinking',
      'first-answer',
    ]);
    expect(updated?.realtimeMessages.map((message) => message.id)).toEqual(['local-new-turn']);
    expect(updated?.merged.map((message) => message.id)).toEqual([
      'first-user',
      'first-thinking',
      'first-answer',
      'local-new-turn',
    ]);
  });
});

describe('useSessionStore server request ordering', () => {
  beforeEach(() => {
    mocks.authenticatedFetch.mockReset();
    mocks.readAgentStatusErrorFromResponse.mockReset();
    mocks.readAgentStatusErrorFromResponse.mockResolvedValue({
      message: 'refresh failed',
    });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('keeps a successful initial load when a later background refresh fails', async () => {
    const initial = deferred<TestResponse>();
    const refresh = deferred<TestResponse>();
    mocks.authenticatedFetch
      .mockImplementationOnce(() => initial.promise)
      .mockImplementationOnce(() => refresh.promise);

    const { result } = renderHook(() => useSessionStore());
    let initialRequest!: ReturnType<typeof result.current.fetchFromServer>;
    let refreshRequest!: ReturnType<typeof result.current.refreshFromServer>;
    act(() => {
      initialRequest = result.current.fetchFromServer('session-1');
      refreshRequest = result.current.refreshFromServer('session-1');
    });

    await act(async () => {
      refresh.resolve(response({}, false));
      await refreshRequest;
    });
    await act(async () => {
      initial.resolve(response({
        messages: [serverMessage('initial-message', 'Loaded history')],
        total: 1,
      }));
      await initialRequest;
    });

    const slot = result.current.getSessionSlot('session-1');
    expect(slot?.serverMessages.map((message) => message.id)).toEqual([
      'initial-message',
    ]);
    expect(slot?.status).toBe('idle');
    expect(slot?.lastError).toBeNull();
  });

  it('keeps the current history error when an earlier successful refresh arrives late', async () => {
    const oldRefresh = deferred<TestResponse>();
    mocks.authenticatedFetch.mockReturnValueOnce(oldRefresh.promise).mockResolvedValueOnce(response({}, false, 401));
    mocks.readAgentStatusErrorFromResponse.mockResolvedValueOnce({ message: 'Current request unauthorized' });
    const { result } = renderHook(useSessionStore);
    const refresh = result.current.refreshFromServer('session-1');
    await act(async () => { await result.current.fetchFromServer('session-1'); });
    await act(async () => {
      oldRefresh.resolve(response({ messages: [serverMessage('early', 'Earlier history')] }));
      await refresh;
    });
    expect(result.current.getMessages('session-1')).toEqual([]);
    expect(result.current.getSessionSlot('session-1')).toMatchObject({ status: 'error', lastError: 'Current request unauthorized' });
  });

  it.each(['fetchFromServer', 'refreshFromServer', 'fetchMore'] as const)(
    'rejects a pre-edit %s response after the last turn is replaced',
    async method => {
      const oldUser = userMessage('old-user', 'Original', '2026-08-04', { turnId: 'discarded' });
      const initialHistory = { messages: [oldUser], total: 5, hasMore: true, nextCursor: 'before:old-user' };
      const pending = deferred<TestResponse>();
      mocks.authenticatedFetch.mockResolvedValueOnce(response(initialHistory)).mockReturnValueOnce(pending.promise);
      const { result } = renderHook(useSessionStore);
      await act(async () => { await result.current.fetchFromServer('session-1', { direction: 'backward' }); });
      const stale = result.current[method]('session-1');
      act(() => {
        result.current.replaceLastTurn('session-1', 'discarded',
          userMessage('new-user', 'Revised', '2026-08-05', { turnId: 'replacement' }));
      });
      await act(async () => {
        pending.resolve(response({ ...initialHistory, historyReset: true }));
        expect(await stale).toBeUndefined();
      });
      expect(result.current.getMessages('session-1').map(message => message.content)).toEqual(['Revised']);
      expect(result.current.getSessionSlot('session-1')).toMatchObject({ status: 'streaming', _serverLoadingGeneration: null });
    },
  );

  it('accepts empty restored history while a pre-restore read is pending and preserves new live input', async () => {
    const oldRead = deferred<TestResponse>(), restored = deferred<TestResponse>();
    mocks.authenticatedFetch.mockReturnValueOnce(oldRead.promise).mockReturnValueOnce(restored.promise);
    const { result } = renderHook(useSessionStore);
    const stale = result.current.fetchFromServer('session-1');
    const current = result.current.refreshFromServer('session-1', { afterRestore: true });
    act(() => result.current.appendRealtime('session-1', userMessage('new-input', 'New input', '2026-08-05')));
    await act(async () => {
      restored.resolve(response({ messages: [], total: 0 }));
      await current;
      oldRead.resolve(response({ messages: [serverMessage('abandoned', 'Abandoned answer')], total: 1 }));
      await stale;
    });
    expect(result.current.getMessages('session-1').map(message => message.content)).toEqual(['New input']);
    expect(result.current.getSessionSlot('session-1')).toMatchObject({ total: 0, status: 'idle' });
  });

  it('keeps the history cursor and its pending page across an empty commit-race refresh', async () => {
    const page = deferred<TestResponse>();
    mocks.authenticatedFetch
      .mockResolvedValueOnce(response({ messages: [serverMessage('latest', 'Latest')], total: 9, hasMore: true, nextCursor: 'before:latest' }))
      .mockReturnValueOnce(page.promise)
      .mockResolvedValueOnce(response({ messages: [], total: 0, hasMore: false }));
    const { result } = renderHook(useSessionStore);
    await act(async () => { await result.current.fetchFromServer('session-1', { direction: 'backward' }); });
    const older = result.current.fetchMore('session-1');
    await act(async () => { await result.current.refreshFromServer('session-1'); });
    expect(result.current.getSessionSlot('session-1')).toMatchObject({ total: 9, hasMore: true, historyCursor: 'before:latest' });
    await act(async () => {
      page.resolve(response({ messages: [serverMessage('earlier', 'Earlier')], hasMore: true, nextCursor: 'before:earlier' }));
      await older;
    });
    expect(result.current.getMessages('session-1').map(message => message.id)).toEqual(['earlier', 'latest']);
  });

  it('does not let an empty commit-race refresh supersede an initial load', async () => {
    const initial = deferred<TestResponse>();
    const refresh = deferred<TestResponse>();
    mocks.authenticatedFetch
      .mockImplementationOnce(() => initial.promise)
      .mockImplementationOnce(() => refresh.promise);

    const { result } = renderHook(() => useSessionStore());
    let initialRequest!: ReturnType<typeof result.current.fetchFromServer>;
    let refreshRequest!: ReturnType<typeof result.current.refreshFromServer>;
    act(() => {
      initialRequest = result.current.fetchFromServer('session-1');
      refreshRequest = result.current.refreshFromServer('session-1');
    });

    await act(async () => {
      refresh.resolve(response({ messages: [], total: 0 }));
      await refreshRequest;
    });
    expect(result.current.getSessionSlot('session-1')?.status).toBe('loading');

    await act(async () => {
      initial.resolve(response({
        messages: [serverMessage('initial-message', 'Loaded history')],
        total: 1,
      }));
      await initialRequest;
    });

    expect(result.current.getSessionSlot('session-1')?.serverMessages.map(
      (message) => message.id,
    )).toEqual(['initial-message']);
    expect(result.current.getSessionSlot('session-1')?.status).toBe('idle');
  });

  it('still prevents an older initial response from replacing a newer successful refresh', async () => {
    const initial = deferred<TestResponse>();
    const refresh = deferred<TestResponse>();
    mocks.authenticatedFetch
      .mockImplementationOnce(() => initial.promise)
      .mockImplementationOnce(() => refresh.promise);

    const { result } = renderHook(() => useSessionStore());
    let initialRequest!: ReturnType<typeof result.current.fetchFromServer>;
    let refreshRequest!: ReturnType<typeof result.current.refreshFromServer>;
    act(() => {
      initialRequest = result.current.fetchFromServer('session-1');
      refreshRequest = result.current.refreshFromServer('session-1');
    });

    await act(async () => {
      refresh.resolve(response({
        messages: [serverMessage('refreshed-message', 'Newest history')],
        total: 1,
      }));
      await refreshRequest;
    });
    await act(async () => {
      initial.resolve(response({
        messages: [serverMessage('stale-message', 'Stale history')],
        total: 1,
      }));
      await initialRequest;
    });

    const slot = result.current.getSessionSlot('session-1');
    expect(slot?.serverMessages.map((message) => message.id)).toEqual([
      'refreshed-message',
    ]);
    expect(slot?.status).toBe('idle');
  });

  it('clears a superseded load without resetting an active streaming status', async () => {
    const initial = deferred<TestResponse>();
    const refresh = deferred<TestResponse>();
    mocks.authenticatedFetch
      .mockImplementationOnce(() => initial.promise)
      .mockImplementationOnce(() => refresh.promise);

    const { result } = renderHook(() => useSessionStore());
    let initialRequest!: ReturnType<typeof result.current.fetchFromServer>;
    let refreshRequest!: ReturnType<typeof result.current.refreshFromServer>;
    act(() => {
      initialRequest = result.current.fetchFromServer('session-1');
      result.current.setStatus('session-1', 'streaming');
      refreshRequest = result.current.refreshFromServer('session-1');
    });

    await act(async () => {
      refresh.resolve(response({
        messages: [serverMessage('refreshed-message', 'Newest history')],
        total: 1,
      }));
      await refreshRequest;
    });

    let slot = result.current.getSessionSlot('session-1');
    expect(slot?.status).toBe('streaming');
    expect(slot?._serverLoadingGeneration).toBeNull();

    await act(async () => {
      initial.resolve(response({
        messages: [serverMessage('stale-message', 'Stale history')],
        total: 1,
      }));
      await initialRequest;
    });

    slot = result.current.getSessionSlot('session-1');
    expect(slot?.serverMessages.map((message) => message.id)).toEqual([
      'refreshed-message',
    ]);
    expect(slot?.status).toBe('streaming');
  });

  it('does not reset streaming status when its own initial load completes', async () => {
    const initial = deferred<TestResponse>();
    mocks.authenticatedFetch.mockImplementationOnce(() => initial.promise);

    const { result } = renderHook(() => useSessionStore());
    let initialRequest!: ReturnType<typeof result.current.fetchFromServer>;
    act(() => {
      initialRequest = result.current.fetchFromServer('session-1');
      result.current.setStatus('session-1', 'streaming');
    });

    await act(async () => {
      initial.resolve(response({
        messages: [serverMessage('initial-message', 'Loaded history')],
        total: 1,
      }));
      await initialRequest;
    });

    const slot = result.current.getSessionSlot('session-1');
    expect(slot?._serverLoadingGeneration).toBeNull();
    expect(slot?.status).toBe('streaming');
  });

  it('does not confirm an optimistic send from older history loaded after it', async () => {
    const initial = deferred<TestResponse>();
    mocks.authenticatedFetch.mockImplementationOnce(() => initial.promise);

    const { result } = renderHook(() => useSessionStore());
    let initialRequest!: ReturnType<typeof result.current.fetchFromServer>;
    act(() => {
      initialRequest = result.current.fetchFromServer('session-1');
      result.current.appendRealtime(
        'session-1',
        userMessage('local_new_send', 'Continue.', '2026-08-04T00:00:05.000Z'),
      );
    });

    expect(result.current.getSessionSlot('session-1')?.realtimeMessages[0]).toMatchObject({
      id: 'local_new_send',
      serverTailIdAtStart: null,
      serverHistoryPendingAtStart: true,
    });

    await act(async () => {
      initial.resolve(response({
        messages: [userMessage('persisted-old-send', 'Continue.', '2026-08-04T00:00:00.000Z')],
        total: 1,
      }));
      await initialRequest;
    });

    expect(result.current.getSessionSlot('session-1')?.realtimeMessages).toEqual([
      expect.objectContaining({
        id: 'local_new_send',
        serverTailIdAtStart: 'persisted-old-send',
        serverHistoryPendingAtStart: false,
      }),
    ]);
  });

  it('treats a sibling optimistic send as pending before history loading starts', async () => {
    const initial = deferred<TestResponse>();
    mocks.authenticatedFetch.mockImplementationOnce(() => initial.promise);

    const { result } = renderHook(() => useSessionStore());
    act(() => {
      result.current.appendRealtime(
        'session-1',
        userMessage('local_ws_user_new_send', 'Continue.', '2026-08-04T00:00:05.000Z'),
      );
    });

    expect(result.current.getSessionSlot('session-1')?.realtimeMessages[0]).toMatchObject({
      id: 'local_ws_user_new_send',
      serverTailIdAtStart: null,
      serverHistoryPendingAtStart: true,
    });

    let initialRequest!: ReturnType<typeof result.current.fetchFromServer>;
    act(() => {
      initialRequest = result.current.fetchFromServer('session-1');
    });
    await act(async () => {
      initial.resolve(response({
        messages: [userMessage('persisted-old-send', 'Continue.', '2026-08-04T00:00:00.000Z')],
        total: 1,
      }));
      await initialRequest;
    });

    expect(result.current.getSessionSlot('session-1')?.realtimeMessages).toEqual([
      expect.objectContaining({
        id: 'local_ws_user_new_send',
        serverTailIdAtStart: 'persisted-old-send',
        serverHistoryPendingAtStart: false,
      }),
    ]);
  });

  it('keeps optimistic history pending across an empty initial response', async () => {
    const initial = deferred<TestResponse>();
    const refresh = deferred<TestResponse>();
    mocks.authenticatedFetch
      .mockImplementationOnce(() => initial.promise)
      .mockImplementationOnce(() => refresh.promise);

    const { result } = renderHook(() => useSessionStore());
    let initialRequest!: ReturnType<typeof result.current.fetchFromServer>;
    act(() => {
      initialRequest = result.current.fetchFromServer('session-1');
      result.current.appendRealtime(
        'session-1',
        userMessage('local_new_send', 'Continue.', '2026-08-04T00:00:05.000Z'),
      );
    });
    await act(async () => {
      initial.resolve(response({ messages: [], total: 0 }));
      await initialRequest;
    });

    expect(result.current.getSessionSlot('session-1')?.realtimeMessages[0]).toMatchObject({
      id: 'local_new_send',
      serverTailIdAtStart: null,
      serverHistoryPendingAtStart: true,
    });
    act(() => {
      result.current.appendRealtime(
        'session-1',
        userMessage('local_after_empty', 'Another message', '2026-08-04T00:00:06.000Z'),
      );
    });
    expect(result.current.getSessionSlot('session-1')?.realtimeMessages[1]).toMatchObject({
      id: 'local_after_empty',
      serverHistoryPendingAtStart: true,
    });

    let refreshRequest!: ReturnType<typeof result.current.refreshFromServer>;
    act(() => {
      refreshRequest = result.current.refreshFromServer('session-1');
    });
    await act(async () => {
      refresh.resolve(response({
        messages: [userMessage('persisted-old-send', 'Continue.', '2026-08-04T00:00:00.000Z')],
        total: 1,
      }));
      await refreshRequest;
    });

    expect(result.current.getSessionSlot('session-1')?.realtimeMessages).toEqual([
      expect.objectContaining({
        id: 'local_new_send',
        serverTailIdAtStart: 'persisted-old-send',
        serverHistoryPendingAtStart: false,
      }),
      expect.objectContaining({
        id: 'local_after_empty',
        serverTailIdAtStart: 'persisted-old-send',
        serverHistoryPendingAtStart: false,
      }),
    ]);
  });

  it('confirms an id-bearing optimistic send during the initial fetch', async () => {
    const initial = deferred<TestResponse>();
    mocks.authenticatedFetch.mockImplementationOnce(() => initial.promise);

    const { result } = renderHook(() => useSessionStore());
    let initialRequest!: ReturnType<typeof result.current.fetchFromServer>;
    act(() => {
      initialRequest = result.current.fetchFromServer('session-1');
      result.current.appendRealtime(
        'session-1',
        userMessage('local_user', 'Continue.', '2026-08-04T00:00:05.000Z', {
          runId: 'run-user-1',
        }),
      );
    });

    expect(result.current.getSessionSlot('session-1')?.realtimeMessages[0]).toMatchObject({
      serverTailIdAtStart: null,
      serverHistoryPendingAtStart: true,
    });

    await act(async () => {
      initial.resolve(response({
        messages: [userMessage('persisted-user', 'Continue.', '2026-08-04T00:00:00.000Z', {
          turnId: 'run-user-1',
          runId: 'run-user-1',
        })],
        total: 1,
      }));
      await initialRequest;
    });

    expect(result.current.getSessionSlot('session-1')?.realtimeMessages).toEqual([]);
  });

  it('keeps a different id-bearing optimistic send during refresh cleanup', async () => {
    const refresh = deferred<TestResponse>();
    mocks.authenticatedFetch.mockImplementationOnce(() => refresh.promise);

    const { result } = renderHook(() => useSessionStore());
    act(() => {
      result.current.appendRealtime(
        'session-1',
        userMessage('local_new_user', 'Continue.', '2026-08-04T00:00:05.000Z', {
          runId: 'run-new',
        }),
      );
    });

    let refreshRequest!: ReturnType<typeof result.current.refreshFromServer>;
    act(() => {
      refreshRequest = result.current.refreshFromServer('session-1');
    });
    await act(async () => {
      refresh.resolve(response({
        messages: [userMessage('persisted-old-user', 'Continue.', '2026-08-04T00:00:00.000Z', {
          turnId: 'run-old',
          runId: 'run-old',
        })],
        total: 1,
      }));
      await refreshRequest;
    });

    expect(result.current.getSessionSlot('session-1')?.realtimeMessages).toEqual([
      expect.objectContaining({
        id: 'local_new_user',
        runId: 'run-new',
        serverTailIdAtStart: 'persisted-old-user',
        serverHistoryPendingAtStart: false,
      }),
    ]);
  });
});
