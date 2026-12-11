import assert from 'node:assert/strict';
import test from 'node:test';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, mkdir, realpath, readFile, writeFile, rm } from 'node:fs/promises';
import { createConnection } from 'node:net';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { connectionFor, SshWorkspace } from '../../src/runtime/workspace/SshWorkspace.js';
import { saveConnection, registerRemoteProject, readRemoteProject } from '../../src/runtime/workspace/registry.js';
import { prepareRemoteAttachments } from '../../src/runtime/workspace/remoteAttachments.js';
import { createTaskCreateTool, createTaskWaitTool } from '../../src/tool/builtin/taskTools.js';
import { bindRemoteTools } from '../../src/runtime/workspace/remoteTools.js';
import { createBuiltinRegistry } from '../../src/tool/registry/createBuiltinRegistry.js';
import { PersistentTerminalRuntime } from '../../src/runtime/terminal/PersistentTerminalRuntime.js';
import { createTerminalTool } from '../../src/tool/builtin/terminal.js';
import { WorkspaceCheckpoints, getCheckpointStore } from '../../src/session/checkpoints/WorkspaceCheckpoints.js';
import { runWorkspaceFileOperation } from '../../src/session/checkpoints/workspaceFileOperation.js';
import { runRepositoryOperation } from '../../src/session/checkpoints/repositoryOperation.js';
import { remoteGit, remoteFileFingerprint } from '../../src/runtime/workspace/remoteGit.js';
import { RemoteInstructionDiscovery } from '../../src/runtime/workspace/RemoteInstructionDiscovery.js';
import type { PilotDeckToolRuntimeContext } from '../../src/tool/protocol/types.js';

const binary = process.env.PILOTDECK_TEST_WORKER_BINARY ?? resolve('packages/remote-worker/target/release/pilotdeck-worker');
test('remote tools, user edits, checkpoint restore, Git and finite terminal leases use the registered server directory', { skip: !existsSync(binary), timeout: 30_000 }, async t => {
  const base = await realpath(await mkdtemp('/tmp/pdws-'));
  const generation = 'b'.repeat(64), server = join(base, 'worker');
  const root = join(base, 'server'), home = join(base, 'home'), state = join(server, 'run', generation.slice(0, 20));
  await mkdir(root); await mkdir(home);
  const worker = spawn(binary, ['serve', server, generation], { stdio: 'ignore' });
  let socket: ReturnType<typeof createConnection> | undefined;
  for (let n = 0; n < 100; n++) {
    const candidate = createConnection(join(state, 'worker.sock'));
    if (await new Promise<boolean>(r => { candidate.once('connect', () => r(true)); candidate.once('error', () => r(false)); })) { socket = candidate; break; }
    candidate.destroy(); await delay(20);
  }
  assert.ok(socket);
  const pending = new Map<string, { resolve(value: any): void; reject(error: Error): void }>();
  let buffer = '', epoch: string | undefined;
  socket.on('data', chunk => {
    buffer += chunk;
    for (;;) {
      const end = buffer.indexOf('\n'); if (end < 0) break;
      const response = JSON.parse(buffer.slice(0, end)); buffer = buffer.slice(end + 1);
      const job = pending.get(response.id); pending.delete(response.id);
      if (response.error) job?.reject(new Error(response.error.message)); else job?.resolve(response.result);
    }
  });
  const call = (method: string, params = {}) => new Promise<any>((resolve, reject) => {
    const id = randomUUID(); const timer = setTimeout(() => reject(new Error(`Timeout: ${method}`)), 5000);
    pending.set(id, { resolve: value => { clearTimeout(timer); resolve(value); }, reject: error => { clearTimeout(timer); reject(error); } });
    socket!.write(JSON.stringify({ id, epoch, method, params }) + '\n');
  });
  const hello = await call('hello'); epoch = hello.epoch;
  const profile = await saveConnection(home, { name: 'Synthetic Linux', host: 'example.test' });
  const connection = connectionFor(home, profile.id);
  connection.connect = async () => hello;
  connection.call = call;
  const { projectKey } = await registerRemoteProject(home, profile.id, root, 'Remote fixture');
  const workspace = new SshWorkspace(connection, root);
  const watched = await workspace.call('fs.watch', { waitMs: 0 });
  await mkdir(join(root, 'external'));
  await writeFile(join(root, 'external', 'outside.txt'), 'external writer');
  const changed = await workspace.call('fs.watch', { cursor: watched.cursor, waitMs: 4000 });
  assert.notEqual(changed.cursor, watched.cursor, 'external filesystem mutations wake the remote watcher');
  assert.equal(changed.changed, true);

  const registry = createBuiltinRegistry({ agent: false, webSearch: false, webFetch: false }); registry.register(createTerminalTool(new PersistentTerminalRuntime()));
  registry.register(createTaskCreateTool()); registry.register(createTaskWaitTool());
  const dispose = bindRemoteTools(registry, workspace, projectKey);
  const history = new WorkspaceCheckpoints(projectKey, home), store = await getCheckpointStore(projectKey, home);
  t.after(async () => {
    dispose(); socket!.destroy(); connection.dispose(); worker.kill();
    await new Promise<void>(r => { if (worker.exitCode !== null || worker.signalCode) r(); else worker.once('exit', () => r()); });
    await rm(base, { recursive: true, force: true });
  });
  const context: PilotDeckToolRuntimeContext = { cwd: root, projectKey, sessionId: 'session', turnId: 'turn', fileHistory: history,
    permissionMode: 'bypassPermissions', permissionContext: { cwd: root, mode: 'bypassPermissions', additionalWorkingDirectories: [], canPrompt: false, bypassAvailable: true, rules: { allow: [], deny: [], ask: [] } } };
  const invoke = (name: string, input: unknown) => registry.get(name)!.execute(input, context);
  await writeFile(join(root, 'a.txt'), 'before\n');
  await history.beginTurn('session', 'turn', []);
  await assert.rejects(invoke('write_file', { file_path: 'a.txt', content: 'unsafe' }), /Read the current/);
  await invoke('read_file', { file_path: 'a.txt' });
  await invoke('edit_file', { file_path: 'a.txt', old_string: 'before', new_string: 'after' });
  const summary = (await history.finishTurn('complete'))!;
  assert.equal(await readFile(join(root, 'a.txt'), 'utf8'), 'after\n');
  assert.equal(existsSync(join(projectKey, 'a.txt')), false, 'workspace writes never reach the local metadata directory');
  assert.equal((await store.diff('session', summary.id, 'a.txt')).oldContent, 'before\n');
  await store.restore('session', (await store.preview('session', summary.id)).id);
  assert.equal(await readFile(join(root, 'a.txt'), 'utf8'), 'before\n');
  const uploadedPath = join(projectKey, 'uploaded.txt'); await writeFile(uploadedPath, 'attachment bytes');
  const attachments = await prepareRemoteAttachments(workspace, [{ type: 'file', path: uploadedPath, name: 'example.txt' }], new Set([uploadedPath]));
  assert.equal(attachments[0].type, 'text');
  assert.ok(attachments[0].path?.startsWith(root + '/.tmp/chat-attachments/'));
  assert.equal((await workspace.read(attachments[0].path!)).bytes.toString(), 'attachment bytes');
  await assert.rejects(prepareRemoteAttachments(workspace, [{ type: 'file', path: '/not-this-workspace/private' }], new Set()), /outside/);
  assert.equal(registry.has('execute_code'), false, 'local code execution cannot interpret a remote cwd');
  await mkdir(join(projectKey, '.tmp/workspace-upload-fixture'), { recursive: true });
  const stagedPath = join(projectKey, '.tmp/workspace-upload-fixture/data'); await writeFile(stagedPath, Buffer.from([0, 1, 2]));
  await runWorkspaceFileOperation(projectKey, home, { operation: 'upload', path: join(projectKey, 'uploaded.bin'), stagedPath });
  assert.deepEqual((await workspace.read('uploaded.bin')).bytes, Buffer.from([0, 1, 2]));
  const file = await workspace.read('a.txt');
  await runWorkspaceFileOperation(projectKey, home, { operation: 'save', path: 'a.txt', content: 'user\n', expectedHash: file.version });
  await assert.rejects(runWorkspaceFileOperation(projectKey, home, { operation: 'save', path: 'a.txt', content: 'stale', expectedHash: file.version }), /CONFLICT/);
  assert.equal(await readFile(join(root, 'a.txt'), 'utf8'), 'user\n');
  await writeFile(join(root, 'PILOTDECK.md'), 'Synthetic remote instruction');
  assert.ok((await new RemoteInstructionDiscovery(projectKey, home, workspace).discover()).some(layer => layer.content.includes('Synthetic remote instruction')));
  await runRepositoryOperation(projectKey, { operation: 'init' }, workspace);
  await runRepositoryOperation(projectKey, { operation: 'stage', files: ['a.txt'], expectedFiles: { 'a.txt': await remoteFileFingerprint(workspace, 'a.txt') } }, workspace);
  assert.match((await remoteGit(workspace, ['diff', '--cached', '--', 'a.txt'])).stdout, /\+user/);
  const largePath = 'asset.bin';
  await writeFile(join(root, largePath), Buffer.alloc(11 * 1024 * 1024, 65));
  const largeBefore = await remoteFileFingerprint(workspace, largePath);
  await writeFile(join(root, largePath), Buffer.alloc(11 * 1024 * 1024, 66));
  assert.notEqual(await remoteFileFingerprint(workspace, largePath), largeBefore);
  await assert.rejects(runRepositoryOperation(projectKey, { operation: 'stage', files: [largePath], expectedFiles: { [largePath]: largeBefore } }, workspace), /changed after review/);
  await remoteGit(workspace, ['init', 'module']);
  await writeFile(join(root, 'module', 'a.txt'), 'submodule');
  await remoteGit(workspace, ['-C', 'module', 'add', 'a.txt']);
  await remoteGit(workspace, ['-C', 'module', '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test', 'commit', '-m', 'initial']);
  await remoteGit(workspace, ['add', 'module']);
  const moduleBefore = await remoteFileFingerprint(workspace, 'module');
  await writeFile(join(root, 'module', 'a.txt'), 'dirty submodule');
  assert.notEqual(await remoteFileFingerprint(workspace, 'module'), moduleBefore);
  await rm(join(root, largePath));

  await history.beginTurn('session', 'disconnected-command', []);
  const observe = workspace.observe.bind(workspace);
  workspace.observe = async () => { throw new Error('synthetic SSH disconnect after dispatch'); };
  await assert.rejects(invoke('bash', { command: 'sleep 0.3; printf delayed > disconnected.txt' }), /SSH disconnect/);
  workspace.observe = observe;
  assert.equal(store.busy, true, 'lost observation must not release the writer');
  const reconnectDeadline = Date.now() + 8000;
  while (store.busy) { assert.ok(Date.now() < reconnectDeadline); await delay(50); }
  const disconnectedSummary = (await history.finishTurn('complete'))!;
  assert.equal((await store.diff('session', disconnectedSummary.id, 'disconnected.txt')).newContent, 'delayed');

  const task = (await invoke('task_create', { command: 'printf start; sleep 0.2; printf finished' })).data as any;
  const waited = (await invoke('task_wait', { taskId: task.taskId, timeoutMs: 5000 })).data as any;
  assert.equal(waited.status, 'completed'); assert.equal(waited.content, 'startfinished');
  await assert.rejects(invoke('bash', { command: 'printf diagnostic >&2; exit 7' }), (error: any) => error.code === 'tool_execution_failed' && error.details.exitCode === 7);
  await history.beginTurn('session', 'finite', []);
  const started = await invoke('terminal', { command: "sleep 0.1; printf terminal > final.txt", lifecycle: 'finite', wait_ms: 0 });
  assert.equal(store.busy, true);
  const deadline = Date.now() + 8000;
  while (store.busy) { assert.ok(Date.now() < deadline, 'lease settles without another tool poll'); await delay(50); }
  assert.equal(await readFile(join(root, 'final.txt'), 'utf8'), 'terminal');
  assert.equal(((await invoke('terminal', { command: '', terminal_id: (started.data as any).terminal_id })).data as any)?.status, 'exited');
  await history.finishTurn('complete');
  await history.beginTurn('session', 'retired', []);
  const service = await invoke('terminal', { command: 'sleep 60', lifecycle: 'service', wait_ms: 0 });
  await invoke('terminal', { command: 'sleep 60', lifecycle: 'finite', wait_ms: 0 });
  assert.equal(store.busy, true);
  dispose();
  const retiredDeadline = Date.now() + 8000;
  while (store.busy) { assert.ok(Date.now() < retiredDeadline, 'retired finite writers release checkpoints after stopping'); await delay(50); }
  assert.equal((await workspace.observe(`${projectKey}:session`, (service.data as any).terminal_id, 0, 0, 0)).status, 'running', 'retiring a session detaches services');
  await workspace.close(`${projectKey}:session`, (service.data as any).terminal_id);
  await history.finishTurn('complete');
  await rm(join(projectKey, 'remote-project.json'));
  assert.throws(() => readRemoteProject(projectKey, home), /refusing local fallback/);
});
