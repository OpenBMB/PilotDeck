import express from 'express';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ release: vi.fn(), reconnect: vi.fn(), project: vi.fn(), list: vi.fn(), read: vi.fn(), stat: vi.fn(), call: vi.fn() }));
vi.mock('../../../src/runtime/workspace/SshWorkspace.js', () => ({
  reconnectProject: mocks.reconnect,
  connectionFor: () => ({ retain: () => mocks.release, connect: async () => ({ home: '/home/test' }) }),
  SshWorkspace: class { constructor() { Object.assign(this, mocks); } },
}));
vi.mock('../services/projectRegistration.js', () => ({ resolveRegisteredProject: async () => '/registered' }));
vi.mock('../../../src/runtime/workspace/registry.js', async importOriginal => ({
  ...await importOriginal(), readRemoteProject: mocks.project,
}));
vi.mock('../projects.js', () => ({ addProjectManually: vi.fn() }));
import router from './remoteWorkspaces.js';
const servers = [];
async function fixture() {
  const app = express(); app.use(express.json()); app.use(router);
  const server = app.listen(0, '127.0.0.1'); servers.push(server); await new Promise(r => server.once('listening', r));
  return `http://127.0.0.1:${server.address().port}/connections/test`;
}
beforeEach(() => {
  mocks.call.mockImplementation(async (_method, { path }) => ({ path }));
  mocks.stat.mockResolvedValue({ type: 'file', size: 25 });
  mocks.read.mockResolvedValue({ bytes: Buffer.from('<script>inert text</script>') });
});
afterEach(async () => { for (const server of servers.splice(0)) { server.closeAllConnections(); await new Promise(r => server.close(r)); } vi.clearAllMocks(); });
describe('SSH project connection actions', () => {
  it('probes the registered root and opens a replacement only on explicit reconnect', async () => {
    const base = new URL('/projects/demo/', await fixture());
    mocks.project.mockReturnValue({ location: { connectionId: 'host', rootPath: '/srv/project' } });
    mocks.stat.mockResolvedValue({ type: 'directory' });
    const check = await fetch(new URL('check', base), { method: 'POST' });
    expect(await check.json()).toEqual({ elapsedMs: expect.any(Number) });
    expect(mocks.stat).toHaveBeenCalledWith('.', expect.any(AbortSignal));
    expect(mocks.reconnect).not.toHaveBeenCalled();
    const reconnect = await fetch(new URL('reconnect', base), {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ connectionId: 'ignored', rootPath: '/ignored' }),
    });
    expect(reconnect.ok).toBe(true);
    expect(mocks.reconnect).toHaveBeenCalledWith(expect.any(String), 'host', '/srv/project');
  });

  it('rejects unavailable roots and local projects before reconnecting', async () => {
    const base = new URL('/projects/demo/', await fixture());
    mocks.project.mockReturnValueOnce({ location: { connectionId: 'host', rootPath: '/srv/project' } })
      .mockReturnValueOnce(undefined);
    expect((await fetch(new URL('check', base), { method: 'POST' })).status).toBe(400);
    expect((await fetch(new URL('reconnect', base), { method: 'POST' })).status).toBe(400);
    expect(mocks.reconnect).not.toHaveBeenCalled();
  });
});

describe('remote folder picker API', () => {
  it('returns files and directories in one listing, with the canonical directory', async () => {
    const url = await fixture();
    mocks.call.mockResolvedValueOnce({ path: '/srv/canonical' }).mockResolvedValueOnce({
      entries: [{ name: 'a.md', type: 'file' }, { name: 'z-dir', type: 'directory' }], nextOffset: 500,
    });
    const result = await (await fetch(url + '/browse?path=~/project')).json();
    expect(mocks.release).toHaveBeenCalledOnce();
    expect(mocks.release.mock.invocationCallOrder[0]).toBeGreaterThan(mocks.call.mock.invocationCallOrder[1]);
    expect(mocks.call).toHaveBeenCalledWith('fs.realpath', { path: '/home/test/project' });
    expect(mocks.call).toHaveBeenCalledWith('fs.list', { path: '/srv/canonical', offset: 0, limit: 500 });
    expect(result).toEqual({ path: '/srv/canonical', nextOffset: 500, entries: [{ name: 'z-dir', type: 'directory', path: '/srv/canonical/z-dir' }, { name: 'a.md', type: 'file', path: '/srv/canonical/a.md' }] });
  });
  it('requests a bounded page and rejects invalid offsets', async () => {
    const url = await fixture();
    mocks.call.mockResolvedValueOnce({ path: '/srv' }).mockResolvedValueOnce({ entries: [] });
    expect((await fetch(url + '/browse?path=/srv&offset=500')).status).toBe(200);
    expect(mocks.call).toHaveBeenCalledWith('fs.list', { path: '/srv', offset: 500, limit: 500 });
    expect((await fetch(url + '/browse?path=/srv&offset=-1')).status).toBe(400);
  });
  it('returns HTML as inert text and bounds text and image previews', async () => {
    const url = await fixture();
    const result = await (await fetch(url + '/preview?path=/srv/example.html')).json();
    expect(result.kind).toBe('text'); expect(result.content).toBe('<script>inert text</script>');
    mocks.read.mockResolvedValue({ bytes: Buffer.alloc(150_000, 65) });
    const large = await (await fetch(url + '/preview?path=/srv/large.txt')).json();
    expect(large.truncated).toBe(true); expect(large.content.length).toBe(128 * 1024);
    mocks.read.mockResolvedValue({ bytes: Buffer.from([137,80,78,71]) });
    expect((await (await fetch(url + '/preview?path=/srv/image.png')).json()).content).toMatch(/^data:image\/png;base64,/);
    mocks.stat.mockResolvedValue({ type: 'file', size: 11 * 1024 * 1024 }); mocks.read.mockClear();
    expect((await (await fetch(url + '/preview?path=/srv/huge.bin')).json()).kind).toBe('unavailable');
    expect(mocks.read).not.toHaveBeenCalled();
  });
  it('creates a child folder and rejects invalid names before any mutation', async () => {
    const url = await fixture(); mocks.stat.mockResolvedValue({ type: 'directory' });
    const create = name => fetch(url + '/folders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ parentPath: '/srv', name }) });
    expect((await create('../escape')).status).toBe(400); expect(mocks.call).not.toHaveBeenCalled();
    expect(mocks.release).toHaveBeenCalledOnce();
    mocks.call.mockResolvedValueOnce({ created: true });
    const response = await create('new folder');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ path: '/srv/new folder' });
    expect(mocks.call).toHaveBeenCalledWith('fs.mkdir', { path: '/srv/new folder', exclusive: true });
    mocks.call.mockResolvedValueOnce({ created: false });
    expect((await create('new folder')).status).toBe(409);
    mocks.call.mockResolvedValueOnce({ path: '/srv/unconfirmed' });
    expect((await create('unconfirmed')).status).toBe(400);
  });
});

it('switches a shared watch immediately after reconnect even with a pending long poll', async () => {
  const { observeRemoteProject } = await import('../services/remoteWorkspaceEvents.js');
  const { resolvePilotHome } = await import('../utils/pilotPaths.js');
  const base = new URL('/projects/demo/', await fixture());
  const location = { connectionId: 'host', rootPath: '/srv/project' };
  mocks.project.mockReturnValue({ location });
  const release = vi.fn();
  const old = {
    location, connection: { retain: () => release, connect: async () => ({ epoch: 'first' }) },
    call: vi.fn((_method, _params, { signal }) => new Promise((_, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    })),
  };
  const next = {
    location, connection: { retain: () => vi.fn(), connect: async () => ({ epoch: 'next' }) },
    call: vi.fn(async () => ({ cursor: 'new:1', changed: true })),
  };
  let current = old;
  mocks.reconnect.mockImplementationOnce(async () => { current = next; });
  const first = [], second = [];
  const observe = events => observeRemoteProject('/registered', resolvePilotHome(process.env), e => events.push(e), () => current);
  const stop = observe(first), stopSecond = observe(second);
  try {
    await vi.waitFor(() => expect(old.call).toHaveBeenCalledOnce());
    expect((await fetch(new URL('reconnect', base), { method: 'POST' })).ok).toBe(true);
    await vi.waitFor(() => expect(release).toHaveBeenCalledOnce());
    for (const events of [first, second]) expect(events).toContainEqual({ type: 'files', revision: 'new:1' });
  } finally { stop(); stopSecond(); }
});
