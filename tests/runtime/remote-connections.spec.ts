import assert from 'node:assert/strict';
import test from 'node:test';
import childProcess from 'node:child_process';
import { EventEmitter, once } from 'node:events';
import { syncBuiltinESMExports } from 'node:module';
import { PassThrough } from 'node:stream';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { ConnectionInUseError, connectionProjects, deleteConnection, readConnection, registerRemoteProject, saveConnection, unregisterRemoteProject, validateConnection, withConnectionMutation } from '../../src/runtime/workspace/registry.js';
import { changedRemoteProjects, connectionFor, remoteWorkspaceFor, SshConnection } from '../../src/runtime/workspace/SshWorkspace.js';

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

test('late data and write errors from a disconnected SSH transport cannot interrupt its replacement', async t => {
  const hello = { protocol: 1, platform: 'linux', epoch: 'fixture' };
  function transport() {
    const child = Object.assign(new EventEmitter(), {
      stdout: new PassThrough(), stderr: new PassThrough(), kill: () => true,
      stdin: Object.assign(new EventEmitter(), {
        write(line: string, done: (err?: Error) => void) {
          const { id, method } = JSON.parse(line);
          if (method === 'hello') {
            queueMicrotask(() => { child.stdout.write(JSON.stringify({ id, result: hello }) + '\n'); done(); });
          } else {
            child.emit('request', id, done);
          }
        },
      }),
    });
    return child;
  }
  const old = transport(), next = transport();
  const transports = [old, next];
  const spawn = t.mock.method(childProcess, 'spawn', () => transports.shift()!);
  syncBuiltinESMExports();
  t.after(() => { spawn.mock.restore(); syncBuiltinESMExports(); });
  const connection = new SshConnection({ id: 'fixture', host: 'example.test', name: 'Fixture' });
  Object.assign(connection, { install: async () => 'synthetic worker' });
  t.after(() => connection.dispose());

  connection.preconnect();
  connection.preconnect();
  const oldRequest = once(old, 'request');
  const interrupted = assert.rejects(connection.call('process.list', {}), /SSH disconnected/);
  const [, lateWriteError] = await oldRequest;
  assert.equal(spawn.mock.callCount(), 1, "preconnect and the first operation must share the handshake");
  connection.disconnect();
  await interrupted;

  connection.preconnect();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(spawn.mock.callCount(), 1, "only a foreground operation may reconnect an established worker");
  const nextRequest = once(next, 'request');
  const resumed = connection.call('process.list', {});
  const [id, acknowledge] = await nextRequest;
  old.stderr.write('old transport diagnostic');
  lateWriteError(new Error('old pipe closed'));
  old.stdout.write('old partial line');
  next.stdout.write(JSON.stringify({ id, result: { processes: [] } }) + '\n');
  acknowledge();
  assert.deepEqual(await resumed, { processes: [] });
  assert.equal(connection.getStatus().state, 'connected');
  next.emit('close');
  assert.equal(connection.getStatus().error, 'SSH disconnected');
});
