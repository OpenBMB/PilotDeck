import { EventEmitter } from 'node:events';
import { afterEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ workspace: {} }));
vi.mock('../../../src/runtime/workspace/SshWorkspace.js', () => ({ remoteWorkspaceFor: () => mocks.workspace }));
vi.mock('./projectRegistration.js', () => ({ resolveRegisteredProject: async () => '/synthetic/project' }));
import { connectRemoteShell } from './remoteShell.js';
const sockets = [];
afterEach(() => { for (const ws of sockets.splice(0)) ws.emit('close'); vi.restoreAllMocks(); });
function fixture() {
  const frames = [], release = vi.fn();
  const ws = Object.assign(new EventEmitter(), { readyState: 1, send: frame => frames.push(JSON.parse(frame)) }); sockets.push(ws);
  const workspace = { connection: { profile: { name: 'Fixture' }, retain: () => release }, location: { rootPath: '/srv/app' },
    call: vi.fn(async method => method === 'process.list' ? { processes: [{ id: 'original', status: 'running' }] } : {}),
    spawn: vi.fn(), observe: vi.fn() };
  mocks.workspace = workspace;
  return { ws, frames, workspace, release };
}
it('resumes output from the same terminal and offsets after transport loss, without replaying input', async () => {
  const { ws, frames, workspace, release } = fixture();
  workspace.observe.mockRejectedValueOnce(new Error('SSH disconnected'))
    .mockResolvedValueOnce({ status: 'running', stdout: { data: Buffer.from('resumed').toString('base64'), nextOffset: 7 }, stderr: { data: '', nextOffset: 0 } })
    .mockResolvedValueOnce({ status: 'exited', exitCode: 0, stdout: { data: '', nextOffset: 7 }, stderr: { data: '', nextOffset: 0 } });
  const handle = await connectRemoteShell(ws, { projectPath: 'project', rows: 24, cols: 80 });
  await handle({ type: 'input', data: 'must not replay\n' });
  await vi.waitFor(() => expect(release).toHaveBeenCalledOnce(), { timeout: 3000 });
  expect(workspace.spawn).not.toHaveBeenCalled();
  expect(workspace.call.mock.calls.some(([method]) => method === 'process.input')).toBe(false);
  expect(workspace.observe.mock.calls.map(call => call[1])).toEqual(['original', 'original', 'original']);
  expect(workspace.observe.mock.calls.at(-1).slice(2, 4)).toEqual([7, 0]);
  expect(frames.some(f => f.type === 'remote_status' && f.state === 'reconnecting')).toBe(true);
  expect(frames.some(f => f.type === 'output' && f.data === 'resumed')).toBe(true);
});
it('a missing terminal is reported and never silently replaced', async () => {
  const { ws, frames, workspace, release } = fixture();
  workspace.observe.mockRejectedValue(new Error('PROCESS_GONE: expired'));
  await connectRemoteShell(ws, { projectPath: 'project' });
  await vi.waitFor(() => expect(release).toHaveBeenCalledOnce());
  expect(frames.some(f => f.type === 'remote_status' && f.state === 'gone')).toBe(true);
  expect(workspace.spawn).not.toHaveBeenCalled();
});
it('WebSocket reconnect refuses to replay an initial command when its remembered terminal disappeared', async () => {
  const { ws, frames, workspace, release } = fixture();
  workspace.call.mockResolvedValue({ processes: [] });
  await connectRemoteShell(ws, { projectPath: 'project', remoteTerminalId: 'original', initialCommand: 'synthetic migration' });
  expect(workspace.spawn).not.toHaveBeenCalled(); expect(workspace.observe).not.toHaveBeenCalled();
  expect(frames.some(f => f.type === 'remote_status' && f.state === 'gone')).toBe(true);
  expect(release).toHaveBeenCalledOnce();
});
it('WebSocket reconnect resumes the remembered terminal from its output cursors', async () => {
  const { ws, workspace, release } = fixture();
  workspace.observe.mockResolvedValue({ status: 'exited', exitCode: 0, stdout: { data: '', nextOffset: 42 }, stderr: { data: '', nextOffset: 7 } });
  await connectRemoteShell(ws, { projectPath: 'project', remoteTerminalId: 'original', stdoutOffset: 42, stderrOffset: 7 });
  await vi.waitFor(() => expect(release).toHaveBeenCalledOnce());
  expect(workspace.observe).toHaveBeenCalledWith(expect.any(String), 'original', 42, 7, 1000);
  expect(workspace.spawn).not.toHaveBeenCalled();
});

it('saves only displayed byte offsets and resumes split UTF-8 independently on each pipe', async () => {
  const page = (bytes, nextOffset) => ({ data: Buffer.from(bytes).toString('base64'), nextOffset });
  const first = fixture();
  first.workspace.observe.mockResolvedValueOnce({
    status: 'running', stdout: page([0x41, 0xf0, 0x9f], 3), stderr: page([0xe4, 0xb8], 2),
  }).mockImplementationOnce(async () => { first.ws.emit('close'); });
  await connectRemoteShell(first.ws, { projectPath: 'project' });
  await vi.waitFor(() => expect(first.release).toHaveBeenCalledOnce());
  const saved = first.frames.find(f => 'stdoutOffset' in f);
  expect(saved).toMatchObject({ data: 'A', stdoutOffset: 1, stderrOffset: 0 });
  expect(first.workspace.observe.mock.calls[1].slice(2, 4)).toEqual([3, 2]);

  const resumed = fixture();
  resumed.workspace.observe.mockResolvedValueOnce({
    status: 'running', stdout: page([0xf0, 0x9f], 3), stderr: page([0xe4, 0xb8], 2),
  }).mockResolvedValueOnce({
    status: 'exited', exitCode: 0, stdout: page([0x98, 0x80, 0xe4], 6), stderr: page([0xad], 3),
  });
  await connectRemoteShell(resumed.ws, { projectPath: 'project', remoteTerminalId: 'original',
    stdoutOffset: saved.stdoutOffset, stderrOffset: saved.stderrOffset });
  await vi.waitFor(() => expect(resumed.release).toHaveBeenCalledOnce());
  expect(resumed.workspace.observe.mock.calls.map(call => call.slice(2, 4))).toEqual([[1, 0], [3, 2]]);
  const outputs = resumed.frames.filter(f => 'stdoutOffset' in f);
  expect(outputs.map(f => f.data).join('')).toBe('😀�中');
  expect(outputs.at(-1)).toMatchObject({ stdoutOffset: 6, stderrOffset: 3 });
});
