import express from 'express';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const probes = vi.hoisted(() => ({ connect: vi.fn(), dispose: vi.fn(), stat: vi.fn() }));
vi.mock('../../../src/runtime/workspace/SshWorkspace.js', () => ({
  connectionFor: vi.fn(),
  disposeConnections: vi.fn(),
  SshConnection: class { constructor(profile) { this.profile = profile; this.connect = probes.connect; this.dispose = probes.dispose; } },
  SshWorkspace: class { constructor() { this.stat = probes.stat; } },
}));
vi.mock('../projects.js', () => ({ addProjectManually: vi.fn() }));
import { readConnection, registerRemoteProject, saveConnection, unregisterRemoteProject } from '../../../src/runtime/workspace/registry.js';
import router from './remoteWorkspaces.js';
let home, server, base, profile;
beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), 'pilotdeck-host-api-')); vi.stubEnv('PILOT_HOME', home);
  profile = await saveConnection(home, { name: 'Fixture', host: 'dev.example.test', identityFile: join(home, 'key') });
  const app = express(); app.use(express.json()); app.use(router);
  server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}/connections`;
  probes.connect.mockResolvedValue({ platform: 'linux' }); probes.stat.mockResolvedValue({ type: 'directory' });
});
afterEach(async () => {
  server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
  vi.unstubAllEnvs(); vi.resetAllMocks(); await rm(home, { recursive: true, force: true });
});
const edit = input => fetch(`${base}/${profile.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
it('port routes require a saved connection and reject malformed destinations before opening SSH', async () => {
  expect(await (await fetch(`${base}/${profile.id}/ports`)).json()).toEqual({ ports: [] });
  const invalid = await fetch(`${base}/${profile.id}/ports`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ remotePort: '3000:example.test:22' }) });
  expect(invalid.status).toBe(400); expect(probes.connect).not.toHaveBeenCalled();
  expect((await fetch(`${base}/unknown/ports`)).status).toBe(400);
  expect((await fetch(`${base}/${profile.id}/ports/unknown`, { method: 'DELETE' })).status).toBe(400);
});
it('renames by stable ID without connecting and never accepts POST as an update bypass', async () => {
  const response = await edit({ ...profile, name: 'Renamed', id: 'ignored' });
  expect(await response.json()).toMatchObject({ id: profile.id, name: 'Renamed' });
  expect(probes.connect).not.toHaveBeenCalled();
  expect((await fetch(base, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(profile) })).status).toBe(400);
  expect(readConnection(home, profile.id).name).toBe('Renamed');
});
it('validates edited transport and every project directory before replacing the saved profile', async () => {
  await registerRemoteProject(home, profile.id, '/srv/app', 'Application');
  probes.stat.mockRejectedValueOnce(new Error('Project directory unavailable'));
  expect((await edit({ ...profile, port: 2222 })).status).toBe(400);
  expect(readConnection(home, profile.id).port).toBeUndefined();
  expect(probes.dispose).toHaveBeenCalledTimes(1);
  const result = await edit({ name: 'Fixture', host: profile.host, port: 2222 });
  expect(result.status).toBe(200);
  expect(readConnection(home, profile.id).identityFile).toBeUndefined();
  expect(probes.stat).toHaveBeenCalledWith('.');
  expect((await edit({ name: 'Other user', host: 'other@dev.example.test' })).status).toBe(400);
  expect(readConnection(home, profile.id).host).toBe(profile.host);
});
it('lists referencing projects, retains their identity and allows deletion after project removal', async () => {
  const { projectKey } = await registerRemoteProject(home, profile.id, '/srv/app', 'Application');
  const blocked = await fetch(`${base}/${profile.id}`, { method: 'DELETE' });
  expect(blocked.status).toBe(409);
  expect(await blocked.json()).toMatchObject({ code: 'CONNECTION_IN_USE', projects: [{ name: 'Application', rootPath: '/srv/app' }] });
  expect(readConnection(home, profile.id).id).toBe(profile.id);
  await unregisterRemoteProject(projectKey, home);
  expect((await fetch(`${base}/${profile.id}`, { method: 'DELETE' })).status).toBe(200);
});
