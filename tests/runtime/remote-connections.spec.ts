import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { ConnectionInUseError, connectionProjects, deleteConnection, readConnection, registerRemoteProject, saveConnection, unregisterRemoteProject, validateConnection, withConnectionMutation } from '../../src/runtime/workspace/registry.js';
import { changedRemoteProjects, connectionFor, remoteWorkspaceFor } from '../../src/runtime/workspace/SshWorkspace.js';

test('connection identity survives rename, edits apply to future owners, and references prevent deletion', async t => {
  const home = await mkdtemp(join(tmpdir(), 'pilotdeck-connections-'));
  t.after(() => rm(home, { recursive: true, force: true }));
  const original = await saveConnection(home, { name: 'Development', host: 'dev.example.test' });
  const { projectKey } = await registerRemoteProject(home, original.id, '/srv/app', 'SSH application');
  const running = remoteWorkspaceFor(projectKey, home)!;
  const release = running.connection.retain();
  const disconnect = t.mock.method(running.connection, 'disconnect');
  await saveConnection(home, { ...original, name: 'Renamed' });
  assert.equal(connectionFor(home, original.id), running.connection, 'rename does not reconnect');
  assert.deepEqual(changedRemoteProjects(home), []);
  await assert.rejects(deleteConnection(home, original.id), error => {
    assert.ok(error instanceof ConnectionInUseError);
    assert.deepEqual(error.projects, [{ name: 'SSH application', rootPath: '/srv/app' }]);
    return true;
  });
  await saveConnection(home, { ...original, port: 2222, identityFile: resolve('synthetic-key') });
  assert.deepEqual(changedRemoteProjects(home, () => false), [], 'background writers defer session refresh');
  assert.deepEqual(changedRemoteProjects(home), [projectKey]);
  assert.deepEqual(changedRemoteProjects(home), []);
  assert.notEqual(connectionFor(home, original.id), running.connection);
  assert.equal(running.connection.profile.port, undefined, 'active owners keep their original transport');
  assert.equal(disconnect.mock.callCount(), 0);
  release();
  assert.equal(disconnect.mock.callCount(), 1, 'obsolete stream closes after its final owner releases');
  assert.throws(() => running.connection.retain(), /disposed/);
  await unregisterRemoteProject(projectKey, home);
  assert.deepEqual(await connectionProjects(home, original.id), []);
  await deleteConnection(home, original.id);
  assert.throws(() => readConnection(home, original.id));
  assert.throws(() => remoteWorkspaceFor(projectKey, home), /refusing local fallback/);
});

test('deletion and project registration serialize on the connection identity', async t => {
  const home = await mkdtemp(join(tmpdir(), 'pilotdeck-connection-race-'));
  t.after(() => rm(home, { recursive: true, force: true }));
  const profile = await saveConnection(home, { name: 'Fixture', host: 'example.test' });
  let release!: () => void;
  const held = withConnectionMutation(home, profile.id, () => new Promise<void>(resolve => { release = resolve; }));
  await Promise.resolve(); await Promise.resolve();
  const deletion = deleteConnection(home, profile.id);
  const registration = registerRemoteProject(home, profile.id, '/srv/app');
  const rejected = assert.rejects(registration, /ENOENT/);
  release(); await held; await deletion; await rejected;
  assert.deepEqual(await connectionProjects(home, profile.id), []);
});

test('identity paths use the executing platform and reject relative paths and control characters', () => {
  const profile = { id: 'fixture', name: 'Fixture', host: 'example.test' };
  assert.equal(validateConnection({ ...profile, identityFile: resolve('key without extension') }).identityFile, resolve('key without extension'));
  for (const identityFile of ['relative/key', '~/key', resolve('key') + '\n', resolve('key') + '\0']) assert.throws(() => validateConnection({ ...profile, identityFile }), /absolute local path/);
  if (process.platform === 'win32') assert.equal(validateConnection({ ...profile, identityFile: 'C:\\Users\\test\\.ssh\\id_ed25519' }).identityFile, 'C:\\Users\\test\\.ssh\\id_ed25519');
});
