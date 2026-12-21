import { expect, it, vi } from 'vitest';
import { observeRemoteProject } from './remoteWorkspaceEvents.js';

// Vitest's clock replaces global timers, not node:timers/promises.
vi.mock('node:timers/promises', async importOriginal => {
  const timers = await importOriginal();
  return { ...timers, setTimeout: (ms, value, options) => vi.isFakeTimers()
    ? new Promise(resolve => setTimeout(resolve, ms))
    : timers.setTimeout(ms, value, options) };
});

it('shares a watch, publishes external changes, and releases the connection after the last subscriber leaves', async () => {
  let resolveWatch;
  const release = vi.fn();
  const workspace = { connection: { retain: () => release, connect: async () => ({}) }, call: vi.fn(() => new Promise(resolve => { resolveWatch = resolve; })) };
  const first = [], second = [], resolve = () => workspace;
  const stop1 = observeRemoteProject('/synthetic', '/synthetic/home', event => first.push(event), resolve);
  const stop2 = observeRemoteProject('/synthetic', '/synthetic/home', event => second.push(event), resolve);
  try {
    await vi.waitFor(() => expect(workspace.call).toHaveBeenCalledOnce());
    resolveWatch({ cursor: 'generation:1', changed: true });
    await vi.waitFor(() => expect(first.some(e => e.type === 'files')).toBe(true));
    expect(second.some(e => e.type === 'files')).toBe(true);
    stop1(); expect(release).not.toHaveBeenCalled();
  } finally { stop1(); stop2(); }
  await vi.waitFor(() => expect(release).toHaveBeenCalledOnce());
});

it('does not start a watch after the last subscriber leaves during connection', async () => {
  let connected;
  const release = vi.fn();
  const workspace = {
    connection: { retain: () => release, connect: () => new Promise(resolve => { connected = resolve; }) },
    call: vi.fn(async () => ({ cursor: '1' })),
  };
  const stop = observeRemoteProject('/connecting', '/synthetic/home', vi.fn(), () => workspace);
  stop();
  connected();
  await vi.waitFor(() => expect(release).toHaveBeenCalledOnce());
  expect(workspace.call).not.toHaveBeenCalled();
});

it('keeps the shared watch alive when one subscriber stops accepting events', async () => {
  const release = vi.fn();
  const workspace = {
    connection: { retain: () => release, connect: async () => ({}) },
    call: vi.fn(async () => ({ cursor: 'first', changed: true })),
  };
  const events = [];
  const remove = observeRemoteProject('/shared', '/synthetic/home', event => {
    if (event.state === 'connected') throw new Error('writer closed');
  }, () => workspace);
  const stop = observeRemoteProject('/shared', '/synthetic/home', event => events.push(event), () => workspace);
  try {
    await vi.waitFor(() => expect(events).toContainEqual({ type: 'files', revision: 'first' }));
    expect(events.some(event => event.state === 'reconnecting')).toBe(false);
  } finally { remove(); stop(); }
  await vi.waitFor(() => expect(release).toHaveBeenCalledOnce());
});

it('a repeated cleanup cannot detach the replacement monitor for the same project', async () => {
  const release = vi.fn();
  const workspace = {
    connection: { retain: vi.fn(() => release), connect: async () => ({}) },
    call: vi.fn(async () => ({ cursor: '1', changed: true })),
  };
  const listen = () => observeRemoteProject('/reopen', '/synthetic/home', vi.fn(), () => workspace);
  const stale = listen();
  stale();
  const closeFirst = listen();
  stale();
  const closeSecond = listen();
  try {
    expect(workspace.connection.retain).toHaveBeenCalledTimes(2);
  } finally {
    closeFirst();
    closeSecond();
  }
  await vi.waitFor(() => expect(release).toHaveBeenCalledTimes(2));
});

it('waits for a Worker reply before showing connected and exposes delayed replies', async () => {
  vi.useFakeTimers();
  let resolveWatch;
  const workspace = {
    connection: { retain: () => vi.fn(), connect: async () => ({}) },
    call: vi.fn(() => new Promise(resolve => { resolveWatch = resolve; })),
  };
  const states = [];
  const stop = observeRemoteProject('/slow', '/synthetic/home', e => { if (e.state) states.push(e.state); }, () => workspace);
  try {
    await vi.advanceTimersByTimeAsync(3001);
    expect(states).toEqual(['connecting', 'slow']);
    resolveWatch({ cursor: '1', changed: true });
    await vi.advanceTimersByTimeAsync(1);
    expect(states.at(-1)).toBe('connected');
  } finally { stop(); vi.useRealTimers(); }
});

it('refreshes once when a new subtree forces an active watch into manual mode', async () => {
  vi.useFakeTimers();
  const workspace = {
    connection: { retain: () => vi.fn(), connect: async () => ({ epoch: 'a' }) },
    call: vi.fn().mockResolvedValueOnce({ cursor: 'a:1', changed: true })
      .mockResolvedValueOnce({ manual: true }).mockResolvedValue({ type: 'directory' }),
  };
  const events = [];
  const stop = observeRemoteProject('/growing', '/home/test', e => events.push(e), () => workspace);
  try {
    await vi.advanceTimersByTimeAsync(300);
    expect(events.slice(-2).map(e => e.type)).toEqual(['status', 'files']);
    expect(events.at(-2).manual).toBe(true);
    await vi.advanceTimersByTimeAsync(30000);
    expect(events.filter(e => e.type === 'files')).toHaveLength(2);
  } finally { stop(); vi.useRealTimers(); }
});

it('keeps an oversized project online without repeating scans and detects subsequent disconnects', async () => {
  vi.useFakeTimers();
  let online = true;
  const workspace = {
    connection: { retain: () => vi.fn(), connect: async () => ({ epoch: 'a' }) },
    call: vi.fn(async method => {
      if (method === 'fs.watch') return { manual: true };
      if (!online) throw new Error('SSH disconnected');
      return { type: 'directory' };
    }),
  };
  const events = [];
  const stop = observeRemoteProject('/large', '/home/test', e => events.push(e), () => workspace);
  try {
    await vi.advanceTimersByTimeAsync(30001);
    expect(events.at(-1)).toEqual({ type: 'status', state: 'connected', manual: true });
    expect(workspace.call.mock.calls.map(([method]) => method)).toEqual(['fs.watch', 'fs.stat', 'fs.stat', 'fs.stat']);
    online = false;
    await vi.advanceTimersByTimeAsync(15000);
    expect(events.at(-1).state).toBe('reconnecting');
    online = true;
    await vi.advanceTimersByTimeAsync(1000);
    expect(events.at(-2)).toEqual({ type: 'status', state: 'connected', manual: true });
    expect(events.at(-1).type).toBe('files');
    expect(workspace.call.mock.calls.filter(([method]) => method === 'fs.watch')).toHaveLength(1);
  } finally { stop(); vi.useRealTimers(); }
});

it('keeps manual monitoring on the same Worker when a profile reconnects', async () => {
  const { restartRemoteWatches } = await import('./remoteWorkspaceEvents.js');
  const workspace = () => ({
    location: { connectionId: 'large-host' },
    connection: { retain: () => vi.fn(), connect: async () => ({ epoch: 'unchanged' }) },
    call: vi.fn(async method => method === 'fs.watch' ? { manual: true } : { type: 'directory' }),
  });
  let current = workspace();
  const events = [];
  const stop = observeRemoteProject('/manual', '/synthetic', event => events.push(event), () => current);
  try {
    await vi.waitFor(() => expect(events.at(-1)?.manual).toBe(true));
    current = workspace();
    restartRemoteWatches('/synthetic', 'large-host');
    await vi.waitFor(() => expect(current.call).toHaveBeenCalledOnce());
    expect(current.call.mock.calls[0][0]).toBe('fs.stat');
    expect(events.at(-1)).toEqual({ type: 'status', state: 'connected', manual: true });
  } finally { stop(); }
});
