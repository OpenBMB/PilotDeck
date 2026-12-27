import { describe, it, expect, vi, afterEach } from 'vitest';
import express from 'express';
import { SshConnection } from '../../../src/runtime/workspace/SshWorkspace.js';
import { handleRemoteProjectFiles } from './remoteProjectFiles.js';
const { manage } = vi.hoisted(() => ({ manage: vi.fn(async () => ({ success: true, hash: 'new' })) }));
vi.mock('../pilotdeck-bridge.js', () => ({ getPilotDeckGateway: async () => ({ manageCheckpoints: manage }) }));
const servers = [];
afterEach(async () => { for (const server of servers.splice(0)) { server.closeAllConnections(); await new Promise(r => server.close(r)); } manage.mockClear(); });
async function fixture() {
  const files = new Map([['a.txt', Buffer.from('server bytes')]]);
  const workspace = {
    connection: new SshConnection({ name: 'Fixture', id: '11111111-1111-4111-8111-111111111111', host: 'fixture.test' }),
    location: { rootPath: '/srv/project' },
    read: vi.fn(async path => { if (!files.has(path)) throw new Error('No such file or directory'); return { bytes: files.get(path), version: 'original' }; }),
    stat: vi.fn(async () => ({ type: 'file' })),
    call: vi.fn(async () => ({ entries: [{ path: 'empty', type: 'directory', size: 0, mtimeMs: 0 }, { path: 'a.txt', type: 'file', size: 12, mtimeMs: 0 }] })),
  };
  const app = express(); app.use(express.json());
  app.use((req, res, next) => handleRemoteProjectFiles(req, res, workspace, '/local/metadata', next));
  app.use((_req, res) => res.status(500).send('Unexpected local handler'));
  const server = app.listen(0, '127.0.0.1'); servers.push(server); await new Promise(r => server.once('listening', r));
  return { workspace, url: `http://127.0.0.1:${server.address().port}` };
}
describe('remote project file routes', () => {
  it('renders empty directories and serves remote bytes with range/hash metadata', async () => {
    const f = await fixture();
    const entries = await (await fetch(f.url + '/files')).json();
    expect(entries).toContainEqual(expect.objectContaining({ name: 'empty', type: 'directory', children: [] }));
    const response = await fetch(f.url + '/files/content?path=a.txt', { headers: { Range: 'bytes=0-5' } });
    expect(response.status).toBe(206); expect(await response.text()).toBe('server');
    expect(response.headers.get('X-PilotDeck-Content-SHA256')).toBe('original');
  });
  it('rejects path escape and forwards saves through the Gateway journal with the expected hash', async () => {
    const f = await fixture();
    expect((await fetch(f.url + '/file?filePath=../../private')).status).toBe(400);
    expect(f.workspace.read).not.toHaveBeenCalled();
    const result = await fetch(f.url + '/file', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ filePath: '/srv/project/a.txt', content: 'edited', expectedHash: 'original' }) });
    expect(result.status).toBe(200);
    expect(manage).toHaveBeenCalledWith(expect.objectContaining({ projectKey: '/local/metadata', action: 'filesystem', fileOperation: expect.objectContaining({ path: 'a.txt', expectedHash: 'original' }) }));
  });
});

it('finishes a project download when reconnect retires its stream between the scan and read', async () => {
  const { workspace, url } = await fixture();
  const retired = vi.fn();
  workspace.call.mockImplementationOnce(async () => {
    workspace.connection.retire(retired);
    return { entries: [{ path: 'a.txt', size: 12 }] };
  });
  workspace.read.mockImplementationOnce(async () => {
    const release = workspace.connection.retain();
    release();
    return { bytes: Buffer.from('server bytes') };
  });
  const response = await fetch(url + '/download');
  expect(response.status).toBe(200);
  expect(response.headers.get('content-type')).toContain('application/zip');
  expect(retired).toHaveBeenCalledOnce();
});
