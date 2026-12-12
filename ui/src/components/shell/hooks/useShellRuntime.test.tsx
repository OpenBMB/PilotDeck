// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useShellRuntime } from './useShellRuntime';

vi.mock('@xterm/xterm', () => ({ Terminal: class {
  cols = 80; rows = 24;
  open() {} loadAddon() {} clear() {} write() {} dispose() {} focus() {}
  attachCustomKeyEventHandler() {} onData() { return { dispose() {} }; }
} }));
vi.mock('@xterm/addon-fit', () => ({ FitAddon: class { fit() {} } }));
vi.mock('@xterm/addon-web-links', () => ({ WebLinksAddon: class {} }));
vi.mock('@xterm/addon-webgl', () => ({ WebglAddon: class {} }));
vi.mock('../utils/socket', () => ({ getShellWebSocketUrl: () => 'ws://fixture/shell', parseShellMessage: JSON.parse, sendSocketMessage: (socket:any, message:unknown) => socket?.send(JSON.stringify(message)) }));
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });
it.each(['local', 'ssh'])('reconnects after switching %s projects without a conversation and ignores stale socket events', async (kind) => {
  vi.useFakeTimers();
  const sockets:any[] = [];
  class Socket {
    static OPEN = 1; static CONNECTING = 0;
    readyState = 1; sent:any[] = []; onopen?: () => void; onclose?: () => void;
    constructor() { sockets.push(this); }
    send(data:string) { this.sent.push(JSON.parse(data)); }
    close() { this.readyState = 3; setTimeout(() => this.onclose?.(), 0); }
  }
  vi.stubGlobal('WebSocket', Socket);
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  let latest:any;
  function Harness({ project }:any) {
    latest = useShellRuntime({ selectedProject:project, selectedSession:null, initialCommand:null, isPlainShell:true, minimal:false, autoConnect:true, isRestarting:false });
    return <div ref={latest.terminalContainerRef} />;
  }
  const view = render(<Harness project={{ name:'a', fullPath:'/synthetic/a', location: { kind } }} />);
  await act(() => vi.advanceTimersByTimeAsync(10));
  act(() => sockets[0].onopen());
  await act(() => vi.advanceTimersByTimeAsync(200));
  expect(latest.isConnected).toBe(true);
  expect(sockets[0].sent.find((m:any) => m.type === 'init').projectPath).toBe('/synthetic/a');
  view.rerender(<Harness project={{ name:'b', fullPath:'/synthetic/b', location: { kind } }} />);
  await act(() => vi.advanceTimersByTimeAsync(2000));
  expect(sockets).toHaveLength(2);
  act(() => sockets[1].onopen());
  await act(() => vi.advanceTimersByTimeAsync(200));
  expect(sockets[1].sent.find((m:any) => m.type === 'init')).toMatchObject({ projectPath: '/synthetic/b' });
  expect(sockets[1].sent.find((m:any) => m.type === 'init').remoteTerminalId).toBeUndefined();
  act(() => { sockets[0].onopen(); sockets[0].onclose(); });
  expect(latest.wsRef.current).toBe(sockets[1]);
  expect(latest.isConnected).toBe(true);
});
