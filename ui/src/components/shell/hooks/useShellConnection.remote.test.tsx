// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useShellConnection } from './useShellConnection';
vi.mock('../utils/socket', () => ({ getShellWebSocketUrl: () => 'ws://fixture/shell', parseShellMessage: JSON.parse, sendSocketMessage: (socket: any, message: unknown) => socket.send(JSON.stringify(message)) }));
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });
it('reconnects with the same terminal/cursors and respects an explicit disconnect', async () => {
  vi.useFakeTimers();
  const sockets: any[] = [];
  class Socket {
    sent: any[] = []; onopen?: () => void; onclose?: () => void; onmessage?: (event: any) => void;
    constructor() { sockets.push(this); }
    send(data: string) { this.sent.push(JSON.parse(data)); }
    close() { this.onclose?.(); }
  }
  vi.stubGlobal('WebSocket', Socket);
  const ref = (current: any) => ({ current });
  const wsRef = ref(null), clearTerminalScreen = vi.fn();
  const { result } = renderHook(() => useShellConnection({
    wsRef, terminalRef: ref({ cols: 80, rows: 24, write: vi.fn() }), fitAddonRef: ref({ fit: vi.fn() }),
    selectedProjectRef: ref({ fullPath: '/local/metadata', location: { kind: 'ssh' } }), selectedSessionRef: ref(null), initialCommandRef: ref(null),
    isPlainShellRef: ref(false), onProcessCompleteRef: ref(null), isInitialized: true, autoConnect: true,
    closeSocket: () => wsRef.current?.close(), clearTerminalScreen, setAuthUrl: vi.fn(),
  }));
  await act(() => vi.advanceTimersByTimeAsync(1));
  act(() => sockets[0].onopen());
  await act(() => vi.advanceTimersByTimeAsync(500));
  act(() => {
    sockets[0].onmessage({ data: JSON.stringify({ type: 'remote_terminal', processId: 'retained' }) });
    sockets[0].onmessage({ data: JSON.stringify({ type: 'output', data: 'buffered', stdoutOffset: 8, stderrOffset: 0 }) });
    sockets[0].close();
  });
  expect(clearTerminalScreen).not.toHaveBeenCalled();
  await act(() => vi.advanceTimersByTimeAsync(999)); expect(sockets).toHaveLength(1);
  await act(() => vi.advanceTimersByTimeAsync(1)); expect(sockets).toHaveLength(2);
  act(() => sockets[1].onopen());
  await act(() => vi.advanceTimersByTimeAsync(500));
  expect(sockets[1].sent.find((message: any) => message.type === 'init')).toMatchObject({ remoteTerminalId: 'retained', stdoutOffset: 8, stderrOffset: 0 });
  act(() => result.current.disconnectFromShell(true));
  expect(result.current.remoteState).toBe('disconnected');
  await act(() => vi.advanceTimersByTimeAsync(60000)); expect(sockets).toHaveLength(2);
});
