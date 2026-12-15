import { expect, it, vi } from 'vitest';
import { observeRemoteProject } from './remoteWorkspaceEvents.js';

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
