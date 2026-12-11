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
